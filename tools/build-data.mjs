// Generates data/geo.js (map shapes and country facts), assets/flags and assets/fonts.
// Run with: cd tools && npm install && npm run build
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { geoArea, geoPath, geoProjection } from 'd3-geo';
import { feature, mergeArcs, neighbors } from 'topojson-client';
import { presimplify, simplify, sphericalTriangleArea } from 'topojson-simplify';
import { INFO, NAMES } from './country-info.mjs';

const require = createRequire(import.meta.url);
const out = (p) => fileURLToPath(new URL('../' + p, import.meta.url));
const pkg = (p) => fileURLToPath(new URL('./node_modules/' + p, import.meta.url));

const countries = require('world-countries');
const territories = (lang) =>
  require(`cldr-localenames-full/main/${lang}/territories.json`).main[lang].localeDisplayNames.territories;
const el = territories('el');
const en = territories('en');

// ---- Who is in the game: the 193 UN members and the two observer states ----
const inGame = countries.filter((c) => c.unMember || c.cca2 === 'VA' || c.cca2 === 'PS');
const continentOf = (c) => {
  if (c.region !== 'Americas') return { Europe: 'EU', Asia: 'AS', Africa: 'AF', Oceania: 'OC' }[c.region];
  return c.subregion === 'South America' ? 'SA' : 'NA';
};

// ---- Shapes ----
const world = JSON.parse(readFileSync(pkg('world-atlas/countries-50m.json'), 'utf8'));
let geoms = world.objects.countries.geometries;
const byName = (n) => geoms.find((g) => g.properties.name === n);

// Natural Earth draws de facto lines. The game follows UN recognition instead.
const polygonsOf = (g) => (g.type === 'Polygon' ? [g.arcs] : g.arcs);
const absorb = (target, extra) => {
  const merged = mergeArcs(world, [target, extra]);
  target.type = merged.type;
  target.arcs = merged.arcs;
};
for (const [host, part] of [['Cyprus', 'N. Cyprus'], ['Somalia', 'Somaliland']]) {
  const partGeom = byName(part);
  absorb(byName(host), partGeom);
  geoms = geoms.filter((g) => g !== partGeom);
}
const russia = byName('Russia');
const crimea = polygonsOf(russia).filter((arcs) => {
  const [[x0, y0], [x1, y1]] = geoPath().bounds(feature(world, { type: 'Polygon', arcs }));
  return x0 > 32 && x1 < 37 && y0 > 44 && y1 < 46.5;
});
if (crimea.length !== 1) throw new Error('Expected exactly one Crimea polygon, found ' + crimea.length);
russia.arcs = russia.arcs.filter((p) => p !== crimea[0]);
absorb(byName('Ukraine'), { type: 'Polygon', arcs: crimea[0] });
// Ashmore and Cartier Islands carry Australia's code and would overwrite it.
geoms = geoms.filter((g) => !['Antarctica', 'Ashmore and Cartier Is.'].includes(g.properties.name));
const codes = geoms.map((g) => g.id).filter(Boolean);
if (new Set(codes).size !== codes.length) throw new Error('Two shapes share a country code');
world.objects.countries.geometries = geoms;

const topo = simplify(presimplify(world, sphericalTriangleArea), 1.2e-7);

// Miller projection, 10 units per degree, cut in the Bering Strait so Russia stays whole.
const millerRaw = (l, p) => [l, 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p))];
const projection = geoProjection(millerRaw)
  .scale(1800 / Math.PI).translate([1800, 1100]).rotate([-11, 0]).precision(0.3);
const path = geoPath(projection).digits(1);

const byId = new Map(inGame.map((c) => [c.ccn3, c]));
const shapes = {};
const other = [];
const boxes = {};
const adjacency = neighbors(topo.objects.countries.geometries);
const colour = [];
{
  // Neighbouring countries never share a land colour. Most constrained first.
  const todo = new Set(topo.objects.countries.geometries.map((g, i) => (byId.has(g.id) ? i : -1)).filter((i) => i >= 0));
  const usedBy = (i) => new Set(adjacency[i].map((n) => colour[n]).filter((k) => k !== undefined));
  while (todo.size) {
    const i = [...todo].sort((a, b) => usedBy(b).size - usedBy(a).size || adjacency[b].length - adjacency[a].length)[0];
    const used = usedBy(i);
    const free = [0, 1, 2, 3, 4].filter((k) => !used.has(k));
    if (!free.length) throw new Error('Five colours were not enough');
    colour[i] = free[i % free.length];
    todo.delete(i);
  }
}

topo.objects.countries.geometries.forEach((g, i) => {
  const f = feature(topo, g);
  const d = path(f);
  if (!d) return;
  const c = byId.get(g.id);
  if (!c) return void other.push(d);

  // Focus box: the main landmass plus any comparable islands, not far-off territories.
  const parts = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
    .map((coordinates) => ({ type: 'Polygon', coordinates }))
    .map((p) => ({ p, area: geoArea(p) }))
    // Simplifying can flip a tiny islet inside out, which then measures as the whole globe.
    .map(({ p, area }) => ({ p, area: Math.min(area, 4 * Math.PI - area) }));
  const largest = parts.reduce((a, b) => (b.area > a.area ? b : a));
  const main = parts.filter((q) => q.area >= largest.area * 0.2).map((q) => q.p);
  const [[x0, y0], [x1, y1]] = path.bounds({ type: 'MultiPolygon', coordinates: main.map((p) => p.coordinates) });
  const [cx, cy] = path.centroid(largest.p);
  shapes[c.cca2] = d;
  boxes[c.cca2] = [x0, y0, x1 - x0, y1 - y0, cx, cy, colour[i]];
});

const cca2 = Object.fromEntries(inGame.map((c) => [c.cca3, c.cca2]));
const round = (n) => Math.round(n * 10) / 10;
const list = inGame.map((c) => {
  const id = c.cca2;
  const info = INFO[id];
  if (!info) throw new Error('No info for ' + id);
  // Kiribati spans the whole central Pacific: focus on the capital, not the largest atoll.
  if (id === 'KI') {
    const [x, y] = projection([173, 1.4]);
    boxes.KI = [x, y, 0, 0, x, y, boxes.KI[6]];
  }
  if (!boxes[id]) {
    // Too small for the 1:50m map (Tuvalu): a point is enough, the game draws a marker.
    const [x, y] = projection([c.latlng[1], c.latlng[0]]);
    boxes[id] = [x, y, 0, 0, x, y, 0];
    console.log('point only:', id);
  }
  const [el_, en_] = NAMES[id] ?? [el[id], en[id]];
  const b = boxes[id];
  return {
    id, el: el_, en: en_, k: continentOf(c), sub: c.subregion, lv: info[0],
    cap: info[1] ? { el: info[1], en: info[2] } : null,
    nb: c.borders.map((x) => cca2[x]).filter(Boolean),
    box: b.slice(0, 4).map(round), at: b.slice(4, 6).map(round), col: b[6], d: shapes[id] ?? '',
  };
});
if (list.length !== 195) throw new Error('Expected 195 countries, got ' + list.length);

mkdirSync(out('data'), { recursive: true });
writeFileSync(out('data/geo.js'),
  '// Generated by tools/build-data.mjs. Do not edit by hand.\n' +
  'window.GEO = ' + JSON.stringify({ countries: list, other: other.join('') }) + ';\n');

// ---- Flags and fonts, served from this site so the game needs no other host ----
mkdirSync(out('assets/flags'), { recursive: true });
for (const { id } of list) {
  const f = id.toLowerCase() + '.svg';
  copyFileSync(pkg('flag-icons/flags/4x3/' + f), out('assets/flags/' + f));
}
mkdirSync(out('assets/fonts'), { recursive: true });
const fonts = [
  ['@fontsource-variable/commissioner', 'commissioner', 'wght-normal'],
  ['@fontsource/comfortaa', 'comfortaa', '700-normal'],
  ['@fontsource/dela-gothic-one', 'dela-gothic-one', '400-normal'],
  ['@fontsource/mynerve', 'mynerve', '400-normal'],
  ['@fontsource/press-start-2p', 'press-start-2p', '400-normal'],
  ['@fontsource/tektur', 'tektur', '700-normal'],
];
for (const [name, file, variant] of fonts) {
  for (const subset of ['greek', 'latin', 'latin-ext']) {
    copyFileSync(pkg(`${name}/files/${file}-${subset}-${variant}.woff2`), out(`assets/fonts/${file}-${subset}.woff2`));
  }
}
console.log('countries:', list.length);
