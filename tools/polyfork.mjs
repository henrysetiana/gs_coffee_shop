// Downloads free Polyfork models (GLB, CC BY 4.0) into public/assets/polyfork and lists them in public/assets/library.json.
//   npm run assets:add -- <polyfork-id> [category]
// The .mjs sources and HD editions may not be redistributed, so only the GLB is ever saved here.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const DIR = new URL('../public/assets/', import.meta.url), LIB = new URL('library.json', DIR);
const CAT = { vehicle: 'Vehicles', building: 'Buildings', animal: 'Animals', character: 'People', terrain: 'Nature' };
export const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{1,80}$/.test(id);
export const readLibrary = async () => { try { return JSON.parse(await readFile(LIB, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
/** Write beside the target and rename, so a crash never leaves half a file. */
export async function writeSafe(url, data) { const tmp = new URL(url.href + '.tmp'); await writeFile(tmp, data); await rename(tmp, url); }

async function get(url) { const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r; }

export async function download(id, cat) {
  if (!validId(id)) throw new Error(`Not a Polyfork id: ${id}`);
  const [info, glb] = await Promise.all([get(`https://polyfork.dev/api/assets/${id}`).then(r => r.json()), get(`https://polyfork.dev/cdn/${id}.glb`).then(r => r.arrayBuffer())]);
  if (Buffer.from(glb, 0, 4).toString() !== 'glTF') throw new Error(`${id}: not a GLB file`);
  await mkdir(new URL('polyfork/', DIR), { recursive: true }); await writeSafe(new URL(`polyfork/${id}.glb`, DIR), Buffer.from(glb));
  const s = info.size_m, pivots = info.preview_pivots || [], wheels = pivots.filter(p => /^wheel/.test(p)).length, person = info.has_skeleton && s.y > 1.2 && s.y < 2.2 && !/horse|cow|ox|deer/i.test(info.title);
  return { id, title: info.title, cat: cat || (person ? 'People' : CAT[info.class] || 'Props'), size: [s.x, s.y, s.z], tris: info.triangles, page: info.page,
    ...(info.class === 'vehicle' && wheels >= 2 ? { drive: wheels === 2 ? 'bike' : 'car' } : {}), ...(info.has_skeleton ? { rig: true } : {}) };
}
let queue = Promise.resolve();
/** Library updates run one at a time, so two adds cannot overwrite each other. */
export const record = items => queue = queue.catch(() => {}).then(async () => {
  const lib = new Map((await readLibrary()).map(a => [a.id, a])); items.forEach(a => lib.set(a.id, { ...lib.get(a.id), ...a })); // keeps hand-set seats and speeds
  await writeSafe(LIB, '[\n' + [...lib.values()].map(a => JSON.stringify(a)).join(',\n') + '\n]\n');
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [first, cat] = process.argv.slice(2);
  if (!first) { console.error('Usage: npm run assets:add -- <polyfork-id> [category]'); process.exit(1); }
  // "Cat=id,id Cat=id" adds many at once.
  const jobs = first.includes('=') ? process.argv.slice(2).flatMap(g => { const [c, l] = g.split('='); return l.split(',').map(id => [id, c]); }) : [[first, cat]], done = [];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let j; j = jobs.shift();) try { done.push(await download(...j)); } catch (e) { console.error('failed:', j[0], e.message); process.exitCode = 1; } }));
  await record(done.sort((a, b) => a.cat.localeCompare(b.cat) || a.title.localeCompare(b.title))); console.log(`added ${done.length}`);
}
