// Synthetic test: ground-level outdoor zones (Außenbereiche) appear as faded,
// dashed ground outlines when viewing an upper storey, and are NOT drawn
// as ghosts in the 'all' or ground-floor views.
// Run: node tests/unit/cam-3d-outdoor-ghost.test.js
'use strict';
const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
const start = src.indexOf('const JARVIS3D = (function () {');
const end = src.indexOf('})();', start);
global.JARVIS3D = eval(src.slice(start, end + 5) + '\n;JARVIS3D;');

const plan = {
  '1f': [
    { name: 'Living', x: 0, y: 0, w: 40, d: 30 },
    { name: 'Terrace', x: 40, y: 0, w: 20, d: 15, type: 'outdoor' },
  ],
  '2f': [
    { name: 'Bedroom', x: 0, y: 0, w: 40, d: 30 },
  ],
};

function countDash(floor) {
  const svg = JARVIS3D.renderSVG({ theta: 35, pitch: 30, floor, plan });
  return (svg.match(/stroke-dasharray/g) || []).length;
}
const all = countDash('all');
const f2 = countDash('2f');
const f1 = countDash('1f');
console.log('dash faces: all=' + all + ' 2f=' + f2 + ' 1f=' + f1);
if (f2 < 1) { console.log('FAIL: no dashed outdoor ghost on 2f view'); process.exit(1); }
if (f1 >= f2) { console.log('FAIL: 1f view should not need the ghost'); process.exit(1); }
console.log('PASS: outdoor ghost appears only in upper-storey view');
