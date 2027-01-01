// Dev-server helpers for the asset library: save scenes to disk and add Polyfork models. Not part of the built game.
import { defineConfig } from 'vite';
import { mkdir } from 'node:fs/promises';
import { download, record, validId, writeSafe } from './tools/polyfork.mjs';

const FILES = { scene: new URL('./public/data/scene.json', import.meta.url), assets: new URL('./public/data/my-assets.json', import.meta.url) }, LIMIT = 8e6;
const body = req => new Promise((ok, no) => { let s = '', n = 0; req.setEncoding('utf8'); req.on('data', d => { n += d.length; if (n > LIMIT) { no(new Error('Too large')); req.destroy(); } else s += d; }); req.on('end', () => ok(s)); req.on('error', no); });

const studio = {
  name: 'asset-studio',
  configureServer(server) {
    server.middlewares.use('/__studio', async (req, res) => {
      const send = (code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
      try {
        // Only this page may write: other websites open in the browser cannot send this header combination.
        if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '') || req.headers.origin !== `http://${req.headers.host}`) return send(403, { error: 'Not allowed' });
        const [, what, name] = req.url.split('/'), data = JSON.parse(await body(req));
        if (what === 'save' && Object.hasOwn(FILES, name)) {
          if (!Array.isArray(data)) return send(400, { error: 'Expected a list' });
          await mkdir(new URL('.', FILES[name]), { recursive: true });
          await writeSafe(FILES[name], '[\n' + data.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); return send(200, { ok: true });
        }
        if (what === 'polyfork') {
          if (!validId(data.id)) return send(400, { error: 'Not a Polyfork id' });
          const a = await download(data.id); await record([a]); await new Promise(r => setTimeout(r, 400)); // let the file watcher notice the new model
          return send(200, a);
        }
        send(404, { error: 'Unknown' });
      } catch (e) { send(500, { error: e.message }); }
    });
  },
};
export default defineConfig({ plugins: [studio] });
