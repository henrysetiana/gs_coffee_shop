// Shophouse rows that open footprint data misses or blurs together.
// `line` is the BACK of the row, west to east, as [lat, lon]; shops face right of travel (south side).
// Units are only placed where the measured height raster shows a building.
import { ORIGIN, M_LAT, M_LON } from './config.mjs';
// Row lines were read off OSM's "Ruko Alicante" areas (ways 553805306, 553805314), in metres from the Alicante entrance.
const at = (x, z) => [-6.26645 - z / 110574, 106.6252 + x / (111320 * Math.cos(6.26645 * Math.PI / 180))];
export const ROWS = [
  { name: 'Ruko Alicante', width: 4.5, depth: 15, levels: 3, floor: 4.2, style: 10, line: [at(-403, 3), at(-298, 7), at(-230, 34), at(-138, 78), at(-94, 90)] },
  { name: 'Ruko Alicante', width: 4.5, depth: 15, levels: 3, floor: 4.2, style: 10, line: [at(42, 41), at(69, 4)] },
  { name: 'Ruko Alicante', width: 4.5, depth: 15, levels: 3, floor: 4.2, style: 10, line: [at(91, -25), at(129, -72), at(195, -135), at(275, -167), at(363, -170), at(441, -158)] },
  { name: 'Ruko Alicante', width: 4.5, depth: 15, levels: 3, floor: 4.2, style: 10, line: [at(442, -154), at(491, -158)] },
].map(r => ({ ...r, line: r.line.map(([la, lo]) => [(lo - ORIGIN[1]) * M_LON, (ORIGIN[0] - la) * M_LAT]) }));
