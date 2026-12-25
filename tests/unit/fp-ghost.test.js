// Ghost floors in the 2D editor — neighbouring floor outlines drawn as dashed
// references while drawing walls. 'below' = red (legacy), 'above' = orange,
// 'both', 'off'. Tested against the REAL code in jarvis-panel.js: the two
// neighbour helpers plus the ghost-render block inside _renderEditableSVG,
// extracted verbatim and run against a stub plan.
// Run: node tests/unit/fp-ghost.test.js
'use strict';
const fs = require('fs');
const src = fs.readFileSync('custom_components/jarvis/frontend/jarvis-panel.js', 'utf8');
function grab(name) {
  const m = new RegExp('^  ' + name + '\\(.*$', 'm').exec(src);
  if (!m) throw new Error('method not found: ' + name);
  const rest = src.slice(m.index);
  const nl = rest.indexOf('\n');
  const firstLine = rest.slice(0, nl === -1 ? undefined : nl);
  if (firstLine.trimEnd().endsWith('}')) return firstLine;  // one-liner method
  const j = rest.indexOf('\n  }');
  if (j < 0) throw new Error('method end not found: ' + name);
  return rest.slice(0, j + 4);
}
const S = {};
for (const k of ['_floorBelow', '_floorAbove']) {
  eval('S.' + k + ' = ' + grab(k).replace(/^  (\w+)\(/, 'function $1(') + ';');
}
// Extract the ghost block: from its banner comment to the end of the forEach.
const gi = src.indexOf('// Ghosts of neighbouring floors');
if (gi < 0) throw new Error('ghost block not found');
const gj = src.indexOf('.bind(this));', gi);
if (gj < 0) throw new Error('ghost block end not found');
const ghostBlock = src.slice(gi, gj + '.bind(this));'.length);

function renderGhost(plan, floor, mode) {
  const ctx = {
    _fpGhost: mode,
    _floorAbove: S._floorAbove,
    _floorBelow: S._floorBelow,
    _getEditingPlan: () => plan,
  };
  // The block is a statement sequence using `svg`, `floor` and `this`.
  // It begins with comment lines; strip the first one, run the rest with
  // `this` bound to the stub context.
  const body = ghostBlock.replace(/^\/\/[^\n]*\n/, '') + '\nreturn svg;';
  const runner = new Function('svg', 'floor', body);
  return runner.call(ctx, '', floor);
}

const plan = {
  bsmt: { rooms: [
    { name: 'Cellar', x: 10, y: 10, w: 40, h: 30, type: 'room' },
    { name: 'Yard', x: 60, y: 10, w: 20, h: 20, type: 'outdoor' }, // excluded from ghosts
  ] },
  '1f': { rooms: [{ name: 'Hall', x: 12, y: 12, w: 36, h: 28, type: 'room' }] },
  '2f': { rooms: [{ name: 'Bed', x: 12, y: 12, w: 36, h: 28, type: 'room' }] },
  attic: { rooms: [{ name: 'Loft', x: 12, y: 12, w: 36, h: 28, type: 'room' }] },
};

let fails = 0;
function check(label, ok, extra) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!ok) fails++;
}
const has = (s, needle) => s.includes(needle);

// Neighbour mapping
check('_floorAbove(bsmt) = 1f', S._floorAbove('bsmt') === '1f');
check('_floorAbove(1f) = 2f', S._floorAbove('1f') === '2f');
check('_floorAbove(2f) = attic', S._floorAbove('2f') === 'attic');
check('_floorAbove(attic) = null', S._floorAbove('attic') === null);
check('_floorBelow(1f) = bsmt', S._floorBelow('1f') === 'bsmt');

// Default (below): red ghost of the floor below, no orange.
let out = renderGhost(plan, '1f', 'below');
check('below: red ghost drawn', has(out, 'rgba(255,90,90,0.45)'));
check('below: label BELOW', has(out, 'BSMT BELOW (stay within)'));
check('below: no orange ghost', !has(out, 'rgba(255,170,60,0.45)'));
check('below: outdoor room excluded', !has(out, '60 10')); // Yard rect corner not ghosted
check('below: room outline present', has(out, 'M10 10'));

// Above: orange ghost of the floor above, no red. (Keller case from the report.)
out = renderGhost(plan, 'bsmt', 'above');
check('above (bsmt): orange ghost drawn', has(out, 'rgba(255,170,60,0.45)'));
check('above (bsmt): label 1F ABOVE', has(out, '1F ABOVE'));
check('above (bsmt): no red ghost', !has(out, 'rgba(255,90,90,0.45)'));
check('above: longer dash 6 3', has(out, 'stroke-dasharray="6 3"'));

// Both on a middle floor.
out = renderGhost(plan, '1f', 'both');
check('both: red + orange ghosts', has(out, 'rgba(255,90,90,0.45)') && has(out, 'rgba(255,170,60,0.45)'));
check('both: above label before below label', out.indexOf('2F ABOVE') < out.indexOf('BSMT BELOW'));

// Off: nothing.
out = renderGhost(plan, '1f', 'off');
check('off: no ghost at all', !has(out, 'rgba(255,90,90') && !has(out, 'rgba(255,170,60') && !has(out, 'ABOVE') && !has(out, 'BELOW'));

// Top floor: 'above' has no neighbour -> empty, but 'below' still works.
out = renderGhost(plan, 'attic', 'above');
check('above on attic: no ghost (no floor above)', !has(out, 'rgba(255,170,60'));
out = renderGhost(plan, 'attic', 'below');
check('below on attic: red ghost of 2f', has(out, '2F BELOW'));

// Unknown mode falls back to 'below'.
out = renderGhost(plan, '1f', 'nonsense');
check('invalid mode -> below fallback', has(out, 'BSMT BELOW'));

console.log(fails ? '\n' + fails + ' FAILURE(S)' : '\nALL PASS');
process.exit(fails ? 1 : 0);
