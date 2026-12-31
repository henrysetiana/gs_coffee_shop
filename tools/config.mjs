// The map is a circle: centre (lat, lon) and radius in metres.
// Centre = Alicante entrance, midway between the two Ruko Alicante rows.
export const CENTER = [-6.26645, 106.6252];
export const RADIUS = 2000;

// World origin (0,0) = centre. +x = east, +z = south, 1 unit = 1 metre.
export const ORIGIN = CENTER;
export const M_LAT = 110574, M_LON = 111320 * Math.cos(CENTER[0] * Math.PI / 180);
// Download area: south, west, north, east.
export const BBOX = [CENTER[0] - RADIUS / M_LAT, CENTER[1] - RADIUS / M_LON, CENTER[0] + RADIUS / M_LAT, CENTER[1] + RADIUS / M_LON].map(v => +v.toFixed(6));
