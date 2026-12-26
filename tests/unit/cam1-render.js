// Render just the 3D cones (camera 1 + 7 + 8) on a top-down-ish axonometric
// grid, using the REAL _house3dCameraCones + JARVIS3D.project.
// Run: node tests/unit/cam1-render.js > /tmp/cones.html
'use strict';
const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
const start = src.indexOf('const JARVIS3D = (function () {');
const end = src.indexOf('})();', start);
const JARVIS3D = eval(src.slice(start, end + 5) + '\n;JARVIS3D;');
global.JARVIS3D = JARVIS3D;
function grab(name) {
  const m = new RegExp('^  ' + name + '\\(.*$', 'm').exec(src);
  const rest = src.slice(m.index);
  const j = rest.indexOf('\n  }');
  return rest.slice(0, j + 4);
}
const S = {};
for (const k of ['_segIntersect', '_rayCast3d', '_house3dWalls3d', '_house3dCameraCones', '_camVfov']) {
  eval('S.' + k + ' = ' + grab(k).replace(/^  (\w+)\(/, 'function $1(') + ';');
}
const LIVE = JSON.parse(fs.readFileSync('live.json', 'utf8'));
const ctx = {
  _segIntersect: S._segIntersect, _rayCast3d: S._rayCast3d, _house3dWalls3d: S._house3dWalls3d,
  _house3dCameraCones: S._house3dCameraCones, _camVfov: S._camVfov,
  _getFloorCameras: () => LIVE.cameras,
  _getFloorPlan: () => LIVE.rooms,
  _getFloorElements: () => ({}),
  _planGeometrySaved(floor) {
    const rooms = (LIVE.rooms[floor] || {}).rooms || [];
    const walls = [], gaps = [];
    rooms.forEach(r => {
      if (r.type === 'stairs' || r.type === 'door' || r.type === 'outdoor') return;
      const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
      for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; walls.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1] }); }
    });
    return { walls, gaps };
  }
};
const cones = S._house3dCameraCones.call(ctx, 'all');
const THETA = 0; // top view-ish, as in the user's screenshot
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const P = p => JARVIS3D.project(p, THETA);
const pp = pts => pts.map(p => { const s = P(p); return s[0].toFixed(1) + ',' + s[1].toFixed(1); }).join(' ');
// Only cameras 1, 7, 8 (red, orange, mint) — the ones the user talked about.
const wanted = new Set(['camera.kamera_1', 'camera.kamera_7', 'camera.kamera_8']);
const flat = Object.values(LIVE.cameras).flat();
let body = '';
// house walls (1f, feet) as thin grey quads on the ground plane
(LIVE.rooms['1f'].rooms || []).forEach(r => {
  if (r.type === 'outdoor') return;
  const c = [[r.x * 0.2, r.y * 0.2], [(r.x + r.w) * 0.2, r.y * 0.2], [(r.x + r.w) * 0.2, (r.y + r.h) * 0.2], [r.x * 0.2, (r.y + r.h) * 0.2]];
  body += `<polygon points="${c.map(p => { const s = P([p[0], p[1], 0]); return s[0].toFixed(1) + ',' + s[1].toFixed(1); }).join(' ')}" fill="none" stroke="#335" stroke-width="0.6"/>`;
});
(cones || []).forEach(ov => {
  const ent = flat.find(x => x.x * 0.2 === ov.apex[0] && x.y * 0.2 === ov.apex[1]) || {};
  if (!wanted.has(ent.entity)) return;
  if (ov.surf) body += `<path d="${ov.surf.map(poly => 'M' + poly.map(p => { const s = P(p); return s[0].toFixed(1) + ',' + s[1].toFixed(1); }).join(' L') + ' Z').join(' ')} fill="${hexA(ov.color, 0.12)}" stroke="none"/>`;
  if (ov.base) body += `<polygon points="${pp(ov.base)}" fill="${hexA(ov.color, 0.15)}" stroke="${hexA(ov.color, 0.85)}" stroke-width="0.8" stroke-dasharray="4 3"/>`;
  body += `<polygon points="${pp(ov.fp)}" fill="${hexA(ov.color, 0.22)}" stroke="${hexA(ov.color, 0.9)}" stroke-width="1.0"/>`;
  if (ov.arc) body += `<polyline points="${pp(ov.arc)}" fill="none" stroke="${hexA(ov.color, 0.9)}" stroke-width="1.0"/>`;
  (ov.edges || []).forEach(pts => { body += `<polyline points="${pp(pts)}" fill="none" stroke="${hexA(ov.color, 0.8)}" stroke-width="0.8"/>`; });
  const a = P(ov.apex);
  body += `<circle cx="${a[0]}" cy="${a[1]}" r="3.4" fill="${ov.color}"/>`;
  body += `<text x="${a[0]}" y="${a[1] - 6}" text-anchor="middle" font-family="monospace" font-size="7" fill="${ov.color}">${ent.entity}</text>`;
});
// bbox from the projected points themselves (not from the markup)
const ptsAll = [];
(cones || []).forEach(ov => { (ov.fp || []).concat(ov.base || [], (ov.surf || []).flat(), (ov.edges || []).flat()).forEach(p => ptsAll.push(P(p))); });
const minX = Math.min(...ptsAll.map(p => p[0])), maxX = Math.max(...ptsAll.map(p => p[0]));
const minY = Math.min(...ptsAll.map(p => p[1])), maxY = Math.max(...ptsAll.map(p => p[1]));
const pad = 40;
const W = 1400, H = Math.round(W * (maxY - minY) / (maxX - minX));
console.log(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${minX - pad} ${minY - pad} ${maxX - minX + 2 * pad} ${maxY - minY + 2 * pad}" style="background:#04080c">`);
console.log(body);
console.log('</svg>');