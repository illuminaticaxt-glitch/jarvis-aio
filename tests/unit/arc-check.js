const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
const start = src.indexOf('const JARVIS3D = (function () {'); const end = src.indexOf('})();', start);
global.JARVIS3D = eval(src.slice(start, end + 5) + '\n;JARVIS3D;');
function grab(name) { const m = new RegExp('^  ' + name + '\\(.*$', 'm').exec(src); const rest = src.slice(m.index); return rest.slice(0, rest.indexOf('\n  }') + 4); }
const S = {};
for (const k of ['_segIntersect', '_rayCast3d', '_house3dWalls3d', '_house3dCameraCones', '_camVfov']) eval('S.' + k + ' = ' + grab(k).replace(/^  (\w+)\(/, 'function $1(') + ';');
const LIVE = JSON.parse(fs.readFileSync('live.json', 'utf8'));
const ctx = { _segIntersect: S._segIntersect, _rayCast3d: S._rayCast3d, _house3dWalls3d: S._house3dWalls3d, _house3dCameraCones: S._house3dCameraCones, _camVfov: S._camVfov, _getFloorCameras: () => LIVE.cameras, _getFloorPlan: () => LIVE.rooms, _getFloorElements: () => ({}), _planGeometrySaved(f) { const rooms = (LIVE.rooms[f] || {}).rooms || []; const walls = [], gaps = []; rooms.forEach(r => { if (r.type === 'stairs' || r.type === 'door' || r.type === 'outdoor') return; const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]; for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; walls.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1] }); } }); return { walls, gaps }; } };
const cones = S._house3dCameraCones.call(ctx, 'all');
const flat = Object.values(LIVE.cameras).flat();
cones.forEach(c => { const ent = flat.find(x => x.x * 0.2 === c.apex[0] && x.y * 0.2 === c.apex[1]) || {}; if (!c.arc) { console.log(ent.entity, 'NO ARC'); return; } const rs = c.arc.map(p => Math.hypot(p[0] - c.apex[0], p[1] - c.apex[1])); console.log((ent.entity || '?').padEnd(18), 'arc r', Math.min(...rs).toFixed(1), '..', Math.max(...rs).toFixed(1), 'range ft', (ent.range * 0.2).toFixed(1), 'pts', c.arc.length); });
const c7 = cones.find(c => Math.abs(c.apex[0] + 14.4) < 0.01 && Math.abs(c.apex[1] - 23.4) < 0.01 && c.color === '#ff9d2e');
const c1 = cones.find(c => Math.abs(c.apex[0] + 8) < 0.01 && Math.abs(c.apex[1] - 42) < 0.01);
const d = Math.hypot(c1.apex[0] - c7.apex[0], c1.apex[1] - c7.apex[1]);
console.log('cam1 in cam7 FOV: dist', d.toFixed(1), 'ft, angle', (Math.atan2(c1.apex[1] - c7.apex[1], c1.apex[0] - c7.apex[0]) * 180 / Math.PI).toFixed(1), 'deg (FOV 28..118), range 98.4 ft ->', d <= 98.4 ? 'INSIDE' : 'OUTSIDE');