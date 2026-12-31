// Downloads raw OpenStreetMap data for the area -> data/osm-raw.json
import { writeFileSync } from 'node:fs';
import { BBOX } from './config.mjs';
const b = BBOX.join(',');
const kinds = ['way["building"]', 'relation["building"]', 'way["highway"]', 'way["waterway"]', 'nwr["amenity"]', 'nwr["shop"]',
  ...['natural', 'leisure', 'landuse', 'golf'].flatMap(k => [`way["${k}"]`, `relation["${k}"]["type"="multipolygon"]`]), 'node["natural"="tree"]'];
const query = `[out:json][timeout:150];(${kinds.map(k => `${k}(${b});`).join('')});out body geom;`;
const servers = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
for (const url of servers) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'User-Agent': 'city-map-prototype/0.1' }, body: new URLSearchParams({ data: query }) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    const n = JSON.parse(text).elements.length;
    writeFileSync(new URL('../data/osm-raw.json', import.meta.url), text);
    console.log(`${n} elements from ${url}`);
    process.exit(0);
  } catch (e) { console.error(url, e.message); }
}
process.exit(1);
