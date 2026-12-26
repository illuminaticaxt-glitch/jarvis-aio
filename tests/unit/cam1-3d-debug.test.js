// Debug: camera 1 (Hikvision, outdoor, angle 359, fov 85, range 820 plan units)
// against the real live plan — where do the footprint (fp), far face (base)
// and apex land in feet? Extracts the real 3D cone code.
// Run: node tests/unit/cam1-3d-debug.test.js
'use strict';
const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
// JARVIS3D IIFE (planZ + geometry)
const start = src.indexOf('const JARVIS3D = (function () {');
const end = src.indexOf('})();', start);
const JARVIS3D = eval(src.slice(start, end + 5) + '\n;JARVIS3D;');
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
for (const k of ['_segIntersect', '_rayCast3d', '_house3dWalls3d', '_house3dCameraCones', '_camVfov', '_planGeometrySaved']) {
  eval('S.' + k + ' = ' + grab(k).replace(/^  (\w+)\(/, 'function $1(') + ';');
}
// Live plan (plan units) — exact values from the HA config.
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
  bsmt: { rooms: [
    { name: 'Basement', x: 172, y: 0, w: 128, h: 151, type: 'room' },
  ] },
};
const CAMS = { '1f': [{ id: 'c1', x: -40, y: 210, angle: 359, fov: 85, range: 820, entity: 'camera.kamera_1', indoor: false }] };
const ctx = {
  _segIntersect: S._segIntersect, _rayCast3d: S._rayCast3d, _house3dWalls3d: S._house3dWalls3d,
  _house3dCameraCones: S._house3dCameraCones, _camVfov: S._camVfov,
  _getFloorCameras: () => CAMS,
  _getFloorPlan: () => LIVE_PLAN,
  _getFloorElements: () => ({}),
  _getEditingPlan: () => LIVE_PLAN,
  _planGeometrySaved(floor) {
    // rect walls only, no openings (live plan has none saved)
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
// _house3dWalls3d references the global JARVIS3D — bind it.
global.JARVIS3D = JARVIS3D;
const res = S._house3dCameraCones.call(ctx, 'all');
console.log('cones:', res ? res.length : 0);
if (res && res[0]) {
  const c = res[0];
  console.log('apex:', c.apex.map(v => +v.toFixed(2)).join(', '));
  console.log('color:', c.color, 'idx:', c.idx);
  console.log('fp points:', c.fp.length, 'first 4:', c.fp.slice(0, 4).map(p => p.map(v => +v.toFixed(2)).join(',')).join(' | '));
  const fpR = Math.max(...c.fp.map(p => Math.hypot(p[0] - c.apex[0], p[1] - c.apex[1])));
  console.log('fp max horizontal radius from apex (ft):', +fpR.toFixed(2));
  console.log('fp z values:', [...new Set(c.fp.map(p => +p[2].toFixed(2)))].join(', '));
  console.log('base points:', c.base.length, 'base z range:', Math.min(...c.base.map(p => p[2])).toFixed(2), '..', Math.max(...c.base.map(p => p[2])).toFixed(2));
  console.log('base max horizontal radius (ft):', +Math.max(...c.base.map(p => Math.hypot(p[0] - c.apex[0], p[1] - c.apex[1]))).toFixed(2));
  console.log('surf tris:', c.surf.length); console.log('edges:', c.edges ? c.edges.length : 'MISSING', c.edges ? c.edges.map(e => e.length).join(',') : '');
}
