// Plaza coordinates: `s` metres along the row of shops, `d` metres from the shop fronts towards the street.
// Everything that walks plans in these, because the whole row is turned 233.2 degrees on the map.
const R = 233.2 * Math.PI / 180, F = [Math.sin(R), Math.cos(R)], A = [Math.cos(R), -Math.sin(R)], O = [148.271, 20.868];
export const ROW = R;
export const at = (s, d) => [O[0] + s * A[0] + d * F[0], O[1] + s * A[1] + d * F[1]];
export const sd = (x, z) => { const X = x - O[0], Z = z - O[1]; return [X * A[0] + Z * A[1], X * F[0] + Z * F[1]]; };
/** Heading on the map of a direction given along the row and towards the street. */
export const way = (s, d) => Math.atan2(s * A[0] + d * F[0], s * A[1] + d * F[1]);

/** Zebra crossings: middle, half width of the stripes, and the edges of each road they cross. */
export const ZEBRA = { s: 2.5, half: 1.45, roads: [[18.05, 24.45], [31.15, 37.5]] };
/** Is this spot on the road (1), or waiting beside a crossing (2)? 0 for anywhere else. */
export const onRoad = d => ZEBRA.roads.some(([a, b]) => d > a && d < b);

/** The shops, left to right as `s`: opening hours, where the queue stands, which seats belong to it. */
export const SHOPS = {
  alfa: { s: 0, half: 2.4, hours: [0, 24] }, laundry: { s: 5, half: 2.4, hours: [7, 21] }, kopi: { s: 10, half: 2.5, hours: [7, 22] },
  indo: { s: 17.5, half: 5, hours: [0, 24] }, bakmi: { s: 25, half: 2.5, hours: [9, 21.5] }, fotokopi: { s: 30, half: 2.5, hours: [8, 20] }, klinik: { s: 35, half: 2.5, hours: [9, 20] },
};
export const isOpen = (k, h) => h >= SHOPS[k].hours[0] && h < SHOPS[k].hours[1];
