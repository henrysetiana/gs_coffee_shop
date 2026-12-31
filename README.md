# Coffee shop game – Gading Serpong map

A stylised 3D clone of Gading Serpong generated from OpenStreetMap data.

    npm install
    npm run dev          # http://localhost:5178

The map is a circle of 2 km around Ruko Alicante. Change `CENTER` / `RADIUS` in `tools/config.mjs`, then rebuild:

    npm run map:fetch    # download raw data -> data/osm-raw.json
    npm run map:build    # convert           -> public/data/map.json

Buildings missing from OpenStreetMap come from Overture Maps (`data/extra-buildings.json`). To refresh them, use the
official `overturemaps` Python tool with the west,south,east,north bounds of the area:

    overturemaps download --bbox=106.607126,-6.284537,106.643274,-6.248363 -f geojson --type=building -o buildings.geojson
    node tools/import-overture.mjs buildings.geojson

Heights come from Google Open Buildings 2.5D (2023), stored in `data/heights.bin` (needs `pip install rasterio`):

    python tools/import-heights.py -6.26645 106.6252 2000    # lat lon radius, same as config.mjs

- `tools/rows.mjs` – shophouse rows placed unit by unit (Ruko Alicante). Add other rows here.
- `tools/build-map.mjs` – classifies buildings, estimates missing heights, plants trees. Output has no engine-specific content.
- `src/city.js` – geometry. `src/style.js` – hand-drawn shaders. `src/traffic.js` – cars. `src/main.js` – cameras, labels, input.

Units: 1 = 1 metre, +x east, +z south. Coordinates in map.json are decimetres.
Building styles `s`: 0 house, 1 shophouse, 2 apartment, 3 office, 4 mall, 5 warehouse, 6 civic, 7 louvred tower, 8 canopy, 9 mosque, 10 Mediterranean arcade shophouse.

Map data © OpenStreetMap contributors, Overture Maps Foundation (Google Open Buildings, Microsoft), ODbL 1.0. Heights: Google Open Buildings 2.5D Temporal, CC BY 4.0. The credit must stay visible in the game,
and a published modified version of the map database must be offered under the same licence.
