// Room heights in the 3D build — does a per-room height_ft actually raise
// the room's top, or does the storey ceiling (z[1]) always win?
// Extracts the JARVIS3D IIFE from jarvis-panel.js (module.exports under Node
// needs a DOM for the panel class below it, so eval just the geometry).
// Run: node tests/unit/room-height.test.js
'use strict';
const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
const start = src.indexOf('const JARVIS3D = (function () {');
const end = src.indexOf('})();', start);
if (start < 0 || end < 0) throw new Error('JARVIS3D IIFE not found');
const JARVIS3D = eval(src.slice(start, end + 5) + '\n;JARVIS3D;');

let fails = 0;
function check(label, ok, extra) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!ok) fails++;
}

// Plan in FEET (as _planToFeet produces: plan units x 0.2, height_ft in ft).
// Garage footprint x 67..115 -> 13.4..23 ft, y 37..150 -> 7.4..30 ft.
function planWith(garageHeightFt) {
  const garage = { name: 'Garage', label: 'GARAGE', x: 13.4, y: 7.4, w: 9.6, d: 22.6, type: 'room' };
  if (garageHeightFt != null) garage.height_ft = garageHeightFt;
  return {
    '1f': [
      garage,
      { name: 'Kueche', label: 'KUECHE', x: 47.6, y: 0, w: 12.4, d: 17.2, type: 'room' },
    ],
    '2f': [
      { name: 'Sascha', label: 'SASCHA', x: 47.6, y: 0, w: 12.4, d: 17.2, type: 'room' },
    ],
  };
}
// roomBox draws floor + 4 walls (no ceiling face) — the room top is the
// max z of its wall quads. Collect the wall-top z values for faces inside
// the garage footprint. (The 2F floor slab at 8.6 covers the whole bbox,
// so this checks the garage's own walls, not a plain global max.)
function garageWallTops(plan) {
  const built = JARVIS3D.build({ plan, floor: 'all', lit: {}, openings: {}, hideRoof: true });
  const zs = new Set();
  for (const f of built.faces) {
    if (f.p.length < 3) continue;
    const maxZ = Math.max(...f.p.map(p => p[2]));
    if (maxZ <= 0.41) continue;                                   // skip floor faces
    const inside = f.p.some(p => p[0] >= 13.4 && p[0] <= 23 && p[1] >= 7.4 && p[1] <= 30);
    if (inside) zs.add(Math.round(maxZ * 100) / 100);
  }
  return [...zs].sort((a, b) => a - b);
}

const noHeight = garageWallTops(planWith(null));
check('no height_ft: garage wall tops at storey ceiling 8.6 ft', noHeight.includes(8.6), JSON.stringify(noHeight));
const withHeight = garageWallTops(planWith(9.84));   // 3 m
check('height_ft 9.84 (3 m): garage wall tops at 0.4 + 9.84 = 10.24 ft', withHeight.includes(10.24), JSON.stringify(withHeight));
check('height_ft raises the garage above the storey ceiling', withHeight.some(z => z > 8.6));
const lowHeight = garageWallTops(planWith(6.0));    // 1.83 m
check('height_ft 6.0: garage wall tops at 0.4 + 6.0 = 6.4 ft', lowHeight.includes(6.4), JSON.stringify(lowHeight));
check('height_ft 6.0: garage wall top is 6.4, not the 8.6 default (slab stays at 8.6)', lowHeight.includes(6.4) && !noHeight.includes(6.4), JSON.stringify({ lowHeight, noHeight }));

console.log(fails ? '\n' + fails + ' FAILURE(S)' : '\nALL PASS');
process.exit(fails ? 1 : 0);
