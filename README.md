# Coffee shop game – Gading Serpong map

A stylised 3D clone of Gading Serpong generated from OpenStreetMap data.

    npm install
    npm run dev          # http://localhost:5178

## Art style and focus area

The look is a hand-drawn picture book: gouache dabs, coloured-pencil lines, watercolour sky and paper edges, with semi-chibi people who have painted anime faces.

- `src/focus.js` – the small area being polished now. Raise `r` (metres) or move `x`, `z` to open more of the city. Placed objects outside it are hidden but stay in `scene.json`.
- `src/style.js` – `sketchMaterial` (paint, shade, pencil strokes) and `inkPass` (dabs, lines, sky, paper).
- `src/chibi.js` – the people. Four lists mix freely: `SHAPES` (face shapes: oval, round, square, pear), `OUTFITS` (each with a female and a male cut), `HAIR` and `EXTRAS`. `CAST` combines them into the people in the library; add a line there for a new person. `posture: 'slouch'` makes someone hunch forward; without it they stand upright.
- `src/face.js` – painted eyes and mouths, the list of `MOODS`, and how people react to you. Keys 1–9 in Play mode set your own expression; C switches your own posture.
- `src/clock.js` – game time (`SPEED`: one game minute per real second). An action stops the clock with `clock.begin('name')`; `clock.done('name')` starts it again and skips ahead by the minutes listed in `ACTIONS`.
- `src/sky.js` – the colours and light of every hour (`HOURS`), the kinds of `WEATHER`, and when lamps switch on and off; shops follow their opening hours in `src/plaza.js`. Lamps of a model are listed in `MODEL_LAMPS` in `src/assets.js`; workshop parts painted `#fff3cf` (ceiling lamp), `#ffe2a0` or `#ffe0a0` (bulb; the second goes out when the café closes) or `#f0c778` (window) light up by themselves.
- `src/shadows.js` – soft shadows for the 6 lamps nearest to you; two are redrawn per frame. A lamp in `MODEL_LAMPS` has a place, direction and cone angle, and `cast: true` if it throws shadows.
- `src/people.js` – people who walk about: who is out at which hour (`BUSY`, `KIND`, `SHIFT`), what they do (`VISITS`, `QUEUE`) and umbrellas. `src/nav.js` finds their way, `src/plaza.js` has the shops, opening hours and zebra crossings, `src/props.js` the things they carry.
- `tools/shops.mjs` – fits out the shops (two minimarkets with a coffee corner, laundry, noodles, copies, dentist): `node tools/shops.mjs` writes them to `my-assets.json`. Shelves are parts of kind `goods`; the products are drawn in `src/goods.js`.
- Back rooms and second floors – `rear()` in `tools/shops.mjs` builds the store room, restroom, stairs and upper floor of a shop. Part names matter: `Belakang: anak tangga` can be climbed, `Atas: lantai` can be stood on. Stairs sit at the same place in each narrow shop (`STAIRS`, `UPSTAIRS` in `src/plaza.js`), and collisions are checked per floor.
- `src/critters.js` – cats (`COATS`, `POSE`; press E to pet one) and sparrows. `src/fx.js` – steam, splashes, leaves, moths, hearts.
- `src/settings.js` – the Settings panel (key O): quality, sound and the list of switchable `EFFECTS`. `src/post.js` – camera effects and colour `LOOKS`, skipped when all are off. P saves a photo, H hides the buttons.
- `src/doors.js` – shop doors and roller shutters: open for whoever comes in, locked outside opening hours (`SHOPS` in `src/plaza.js`), shut once everyone has left.
- `src/audio.js` – all sounds, made in code: rain, traffic, birds, crickets, chatter, steps, cats, café music. Your own steps follow the feet in the animation; `FLOORS` holds the sound of stone, tile, wood and grass.
- `src/cafe.js` – working in Kopi Serpong: `MENU`, `PARTS`, patience, money and the day summary (press E at its counter).
- `src/rain.js` – raindrops and splashes, kept out from under roofs.
- Chairs and benches: place a person on one in Build and they sit down; in Play, press E next to one. Sizes that fit the characters are in `FIT`, and places to sit in `SEATS`, both in `src/assets.js`.
- `/cast.html` on the dev server – everyone up close with every expression, and a mixer to try any outfit, hair, colours, extra and posture together.
- `src/plants.js` – trees, grass and flowers.

## Play

Press **Play**. `W A S D` walk, `Shift` run, `Space` jump, `E` get on or off a vehicle, `V` first person, drag to look, scroll to zoom.
While riding: `W S` drive, `A D` steer, `Space` brake. Any vehicle placed on the map can be used.

## Build

Press **Build** to open the asset library.

- Click an asset, then the map, to place it. `R` turns it, `Shift`+click places several, `Ctrl+Z` / `Ctrl+Y` undo and redo.
- Click a placed object to move, turn, resize, duplicate or delete it.
- **+ New asset** opens the workshop: combine shapes, text signs and library models, and recolour, resize and turn each part.
- **Edit copy** starts from an existing model. Saving an asset of your own updates every copy on the map.
- **Get more** searches the Polyfork catalogue and saves a model in this project (or: `npm run assets:add -- <polyfork-id> [category]`).

- In assets made of parts, each part blocks separately, so a shop with a doorway can be walked into. Boxes that end below 30 cm (paving, kerbs, terraces) are floors to walk and drive on, and trees of the map are hidden underneath.

The first scene, **Ruko Serpong**, stands on Jalan Gatot Subroto south of Ruko Alicante. It is made of `my-…` assets (ruko, parking bays, pavement, road, signs), all editable in the workshop.
Its name in the “Go to…” list is set at the top of `places` in `src/main.js`.

While `npm run dev` is running, everything is saved to `public/data/scene.json` and `public/data/my-assets.json`; commit them to keep your scene.
In a built game there is no server to write files, so changes stay in that browser only.
Keep Build open in one tab at a time: the last tab to save wins.

People and shade trees are drawn by this project (their movements come from the Polyfork rigs). Other models are by [Polyfork](https://polyfork.dev), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), recoloured and merged at load time; `public/assets/library.json` links each one to its page.
Riding animations are CC0, from Quaternius' Universal Animation Library.

- `src/player.js` – person, vehicles, camera. `src/assets.js` – loading, recolouring, thumbnails. `src/world.js` – placed objects.
- `src/build.js` – library and placing. `src/workshop.js` – asset editor. `vite.config.js` – saving while developing.
- Optional vehicle settings in `library.json`: `seat` (driver's hips, metres) and `top` (top speed, m/s).

## Map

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
- `src/city.js` – geometry. `src/style.js` – hand-drawn shaders. `src/drive.js` – how traffic behaves (lanes, distance, giving way, overtaking, zebra, rush hours; no drawing in it). `src/vehicles.js` – the cars, motorcycles and riders on the road. `src/traffic.js` – puts the two together. `src/main.js` – cameras, labels, input.

Units: 1 = 1 metre, +x east, +z south. Coordinates in map.json are decimetres.
Building styles `s`: 0 house, 1 shophouse, 2 apartment, 3 office, 4 mall, 5 warehouse, 6 civic, 7 louvred tower, 8 canopy, 9 mosque, 10 Mediterranean arcade shophouse.

Map data © OpenStreetMap contributors, Overture Maps Foundation (Google Open Buildings, Microsoft), ODbL 1.0. Heights: Google Open Buildings 2.5D Temporal, CC BY 4.0. The credit must stay visible in the game,
and a published modified version of the map database must be offered under the same licence.
