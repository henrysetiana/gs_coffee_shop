// Keeps only the footprints OpenStreetMap lacks (Google / Microsoft, detected from satellite images).
// Usage: node tools/import-overture.mjs <overture-buildings.geojson>  ->  data/extra-buildings.json
import { readFileSync, writeFileSync } from 'node:fs';
const { features } = JSON.parse(readFileSync(process.argv[2], 'utf8')), out = [];
for (const { geometry: g, properties: p } of features) {
  const src = typeof p.sources === 'string' ? JSON.parse(p.sources) : p.sources;
  if (!src?.length || src[0].dataset === 'OpenStreetMap') continue;
  for (const poly of g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]) out.push(poly[0].flatMap(([lon, lat]) => [+lat.toFixed(6), +lon.toFixed(6)]));
}
writeFileSync(new URL('../data/extra-buildings.json', import.meta.url), JSON.stringify(out));
console.log(out.length, 'extra footprints');
