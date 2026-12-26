const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
const start = src.indexOf('const JARVIS3D = (function () {');
const end = src.indexOf('})();', start);
const JARVIS3D = eval(src.slice(start, end + 5) + '\n;JARVIS3D;');
global.JARVIS3D = JARVIS3D;
function grab(name) {
  const m = new RegExp('^  ' + name + '\\(.*$', 'm').exec(src);
  const rest = src.slice(m.index);
  return rest.slice(0, rest.indexOf('\n  }') + 4);
}
const S = {};
for (const k of ['_segIntersect', '_rayCast3d', '_house3dWalls3d', '_house3dCameraCones', '_camVfov']) eval('S.' + k + ' = ' + grab(k).replace(/^  (\w+)\(/, 'function $1(') + ';');
const LIVE = JSON.parse(fs.readFileSync('live.json', 'utf8'));
const ctx = {
  _segIntersect: S._segIntersect, _rayCast3d: S._rayCast3d, _house3dWalls3d: S._house3dWalls3d,
  _house3dCameraCones: S._house3dCameraCones, _camVfov: S._camVfov,
  _getFloorCameras: () => LIVE.cameras, _getFloorPlan: () => LIVE.rooms, _getFloorElements: () => ({}),
  _planGeometrySaved(floor) {
    const rooms = (LIVE.rooms[floor] || {}).rooms || []; const walls = [], gaps = [];
    rooms.forEach(r => { if (r.type === 'stairs' || r.type === 'door' || r.type === 'outdoor') return;
      const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
      for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; walls.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1] }); } });
    return { walls, gaps };
  }
};
const cones = S._house3dCameraCones.call(ctx, 'all');
const flat = Object.values(LIVE.cameras).flat();
cones.forEach(c => {
  const ent = flat.find(x => x.x * 0.2 === c.apex[0] && x.y * 0.2 === c.apex[1]) || {};
  const half = Math.floor(c.fp.length / 2);
  const near = c.fp.slice(0, half), far = c.fp.slice(half).reverse();
  const mid = Math.floor(near.length / 2);
  const d = p => Math.hypot(p[0] - c.apex[0], p[1] - c.apex[1]).toFixed(1);
  console.log((ent.entity || '?').padEnd(18), 'range', ent.range, 'fov', ent.fov, 'ang', ent.angle, '| near mid:', near[mid].map(v => +v.toFixed(1)).join(','), 'r=' + d(near[mid]), '| far mid:', far[mid].map(v => +v.toFixed(1)).join(','), 'r=' + d(far[mid]), '| fp end r:', d(c.fp[0]), '/', d(c.fp[c.fp.length - 1]));
});