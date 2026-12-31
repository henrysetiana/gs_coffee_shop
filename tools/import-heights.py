"""Google Open Buildings 2.5D Temporal (2023, CC BY 4.0) -> data/heights.bin
Usage: pip install rasterio, then: python tools/import-heights.py LAT LON RADIUS   (values from config.mjs)
Output: one byte per 2 m map cell, height in half metres, row 0 = north. Only the needed window is downloaded."""
import json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, rasterio
from rasterio.warp import transform
from rasterio.windows import from_bounds
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif')
LAT, LON, RAD = map(float, sys.argv[1:4])
MANIFEST = '2f_EPSG_32748_2023_06_30.json'; CRS = 'EPSG:32748'  # UTM 48S, western Java
SHIFT = (1.5, 6)  # metres east/south that line the raster up with OSM footprints (best overlap, all quadrants agree)
BASE = 'https://storage.googleapis.com/'
d = json.load(urllib.request.urlopen(BASE + 'open-buildings-temporal-data/v1/manifests/' + MANIFEST, timeout=60))
(cx,), (cy,) = transform('EPSG:4326', CRS, [LON], [LAT]); R = RAD + 100; N = int(2 * R)
tiles = [d['uriPrefix'] + s['uris'][0] for t in d['tilesets'] for s in t['sources'] for a in [s['affineTransform']]
         if a['translateX'] < cx + R and a['translateX'] + s['dimensions']['width'] / 2 > cx - R
         and a['translateY'] > cy - R and a['translateY'] - s['dimensions']['height'] / 2 < cy + R]
def read(u):
    with rasterio.open('/vsicurl/' + BASE + u[5:]) as f:
        return f.read([2, 3], window=from_bounds(cx - R, cy - R, cx + R, cy + R, f.transform), boundless=True, fill_value=0, out_shape=(2, N, N))
with ThreadPoolExecutor(4) as ex: h, p = np.max(np.nan_to_num(np.stack(list(ex.map(read, tiles)))), 0)
g = np.arange(-RAD, RAD, 2) + 1; X, Z = np.meshgrid(g - SHIFT[0], g - SHIFT[1])
x, y = transform('EPSG:4326', CRS, (LON + X / (111320 * math.cos(math.radians(LAT)))).ravel().tolist(), (LAT - Z / 110574).ravel().tolist())
c = np.clip(np.array(x) - cx + R, 0, N - 1).astype(int); r = np.clip(cy + R - np.array(y), 0, N - 1).astype(int)
out = np.where(p[r, c] > .3, h[r, c], 0)
np.clip(np.round(out * 2), 0, 255).astype('uint8').tofile(os.path.join(os.path.dirname(__file__), '../data/heights.bin'))
print('tiles', len(tiles), 'tallest', out.max(), 'covered', round(float((out > 0).mean()), 3))
