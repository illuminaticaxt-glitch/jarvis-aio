// Frustum near-face anchoring + wall occlusion for the 3D camera cones.
// Verifies: (1) the near face sits at the focal-length-derived distance
// (_camNearDistFt), not at the apex; (2) every near/far perimeter point and
// every quad radial edge (apex->point) is wall-clipped — no ray through a
// wall; (3) camera 1's far face has no plane-pulled points near the apex.
'use strict';
const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
const start = src.indexOf('const JARVIS3D = (function () {');
const end = src.indexOf('})();', start);
global.JARVIS3D = eval(src.slice(start, end + 5) + '\n;JARVIS3D;');
function grab(name) {
  const m = new RegExp('^  ' + name + '\\(.*$', 'm').exec(src);
  if (!m) throw new Error('method not found: ' + name);
  const rest = src.slice(m.index);
  const nl = rest.indexOf('\n');
  const firstLine = rest.slice(0, nl === -1 ? undefined : nl);
  if (firstLine.trimEnd().endsWith('}')) return firstLine;
  const j = rest.indexOf('\n  }');
  if (j < 0) throw new Error('method end not found: ' + name);
  return rest.slice(0, j + 4);
}
const S = {};
for (const k of ['_segIntersect', '_rayCast3d', '_house3dWalls3d', '_house3dCameraCones', '_camVfov', '_camNearDistFt']) {
  eval('S.' + k + ' = ' + grab(k).replace(/^  (\w+)\(/, 'function $1(') + ';');
}
let fails = 0;
function check(label, ok, extra) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!ok) fails++;
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// --- near distance from focal length ---
check('nearDist 2.8mm -> 3.28 ft', near(S._camNearDistFt({ fov_lens: 2.8 }), 3.28, 0.01));
check('nearDist 6mm -> 7.03 ft', near(S._camNearDistFt({ fov_lens: 6 }), 7.03, 0.01));
check('nearDist 12mm clamps to 10 ft', near(S._camNearDistFt({ fov_lens: 12 }), 10, 0.01));
check('nearDist no lens -> 3.28 ft default', near(S._camNearDistFt({}), 3.28, 0.01));
check('nearDist invalid lens -> default', near(S._camNearDistFt({ fov_lens: -2 }), 3.28, 0.01));
const LIVE_PLAN = {
  '1f': { rooms: [
    { name: 'Garage', x: 67, y: 37, w: 48, h: 113, type: 'room' },
    { name: 'Werkstadt', x: 0, y: -32, w: 67, h: 182, type: 'room' },
    { name: 'Kueche', x: 238, y: 0, w: 62, h: 86, type: 'room' },
    { name: 'Wohnzimmer', x: 213, y: 86, w: 87, h: 64, type: 'room' },
    { name: 'Flur', x: 115, y: 0, w: 123, h: 86, type: 'room' },
    { name: 'Bad', x: 115, y: 0, w: 100, h: 37, type: 'bath' },
  ] },
  '2f': { rooms: [
    { name: 'Saschas Zimmer', x: 238, y: 0, w: 62, h: 86, type: 'room' },
    { name: 'Werkstadt Dachboden', x: -1, y: -32, w: 68, h: 182, type: 'room' },
  ] },
  bsmt: { rooms: [{ name: 'Basement', x: 172, y: 0, w: 128, h: 151, type: 'room' }] },
};
const CAMS = {
  '1f': [
    { id: 'c1', x: -40, y: 210, angle: 359, fov: 85, range: 820, entity: 'camera.kamera_1', indoor: false },
    { id: 'c2', x: 304, y: 154, angle: 29, fov: 105, range: 410, entity: 'camera.kamera_2', indoor: false },
    { id: 'c7', x: -72, y: 117, angle: 73, fov: 90, range: 492, entity: 'camera.kamera_7', indoor: false, fov_lens: 2.8 },
  ],
};
const ctx = {
  _segIntersect: S._segIntersect, _rayCast3d: S._rayCast3d, _house3dWalls3d: S._house3dWalls3d,
  _house3dCameraCones: S._house3dCameraCones, _camVfov: S._camVfov, _camNearDistFt: S._camNearDistFt,
  _getFloorCameras: () => CAMS, _getFloorPlan: () => LIVE_PLAN, _getFloorElements: () => ({}),
  _planGeometrySaved(floor) {
    const rooms = (LIVE_PLAN[floor] || {}).rooms || [];
    const walls = [], gaps = [];
    rooms.forEach(r => {
      if (r.type === 'stairs' || r.type === 'door' || r.type === 'outdoor') return;
      const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        walls.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1] });
      }
    });
    return { walls, gaps };
  },
};
const cones = S._house3dCameraCones.call(ctx, 'all');
check('cones computed', Array.isArray(cones) && cones.length === 3, cones && cones.length);
// --- near face anchored at dNear (2.8mm cam -> 3.28 ft; others default 3.28) ---
cones.forEach((c, ci) => {
  const hfov = CAMS['1f'][ci].fov;
  const maxCorner = 3.28 / Math.cos(hfov / 2 * Math.PI / 180); // corner horiz. radius at tilt 0
  const rs = c.near.map(p => Math.hypot(p[0] - c.apex[0], p[1] - c.apex[1]));
  check('cone ' + ci + ' near face anchored (not apex point)', Math.max(...rs) > 3.0 && Math.max(...rs) <= maxCorner + 0.01, 'maxR ' + Math.max(...rs).toFixed(2) + ' <= ' + maxCorner.toFixed(2));
  check('cone ' + ci + ' near face has points', c.near.length >= 4, c.near.length);
  check('cone ' + ci + ' far face has points', c.base.length >= 4, c.base.length);
  check('cone ' + ci + ' side quads built', c.surf.length > 0, c.surf.length);
});
// --- occlusion: no perimeter point behind a wall (apex->point ray) ---
const ORDER = ['b', '1f', '2f', 'attic'];
const walls3d = S._house3dWalls3d.call(ctx, ORDER);
function firstWallBefore(apex, P) {
  const dH = Math.hypot(P[0] - apex[0], P[1] - apex[1]);
  for (const w of walls3d.walls) {
    const ip = S._segIntersect(apex[0], apex[1], P[0], P[1], w.x0, w.y0, w.x1, w.y1);
    if (!ip) continue;
    const dh = Math.hypot(ip.x - apex[0], ip.y - apex[1]);
    if (dh >= dH - 0.05 || dh < 0.05) continue;
    const z = apex[2] + (P[2] - apex[2]) * (dh / dH);
    if (z < w.z0 || z > w.z1) continue;
    let inGap = false;
    for (const g of walls3d.gaps) {
      if (ip.x >= Math.min(g.x0, g.x1) - 0.5 && ip.x <= Math.max(g.x0, g.x1) + 0.5 &&
          ip.y >= Math.min(g.y0, g.y1) - 0.5 && ip.y <= Math.max(g.y0, g.y1) + 0.5 &&
          z >= g.z0 && z <= g.z1) { inGap = true; break; }
    }
    if (!inGap) return { dh, z };
  }
  return null;
}
let bad = 0;
cones.forEach((c, ci) => {
  let nBad = 0;
  [...c.near, ...c.base].forEach(P => { if (firstWallBefore(c.apex, P)) nBad++; });
  c.surf.forEach(q => q.forEach(P => { if (firstWallBefore(c.apex, P)) nBad++; }));
  console.log('cone', ci, '| near', c.near.length, '| far', c.base.length, '| quads', c.surf.length, '| through-wall:', nBad);
  bad += nBad;
});
check('no perimeter / quad point behind a wall', bad === 0, bad + ' bad');
// --- camera 1 regression: no plane-pulled far-face points near the apex ---
let okPlane = true;
cones.forEach(c => c.base.forEach(p => {
  const R = Math.hypot(p[0] - c.apex[0], p[1] - c.apex[1]);
  if ((Math.abs(p[2]) < 0.05 || Math.abs(p[2] - 19) < 0.05) && R < 100) okPlane = false;
}));
check('far faces not plane-pulled near apex (cam1 regression)', okPlane);
// --- render: cone elements appear in SVG ---
const FT = 0.2;
const feetPlan = {};
Object.keys(LIVE_PLAN).forEach(fk => {
  feetPlan[fk] = LIVE_PLAN[fk].rooms.filter(r => r.type !== 'outdoor').map(r => ({
    name: r.name.toLowerCase(), label: r.name.toUpperCase(),
    x: r.x * FT, y: r.y * FT, w: r.w * FT, d: r.h * FT, type: r.type,
  }));
});
const svg = global.JARVIS3D.renderSVG({ theta: 35, pitch: 30, floor: 'all', lit: {}, spec: {}, plan: feetPlan, elements: {}, garage: [], openings: {}, hideRoof: false, lights: {}, cameraCones: cones });
check('SVG renders cone elements', svg.split('iso-cam-cone').length - 1 >= 6);
console.log(fails ? '\n' + fails + ' FAILURE(S)' : '\nALL PASS');
process.exit(fails ? 1 : 0);
