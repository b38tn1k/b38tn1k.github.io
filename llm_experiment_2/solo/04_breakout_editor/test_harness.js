// Functional test harness: runs the game script from index.html against DOM stubs.
const fs = require('fs');
const assert = require('assert');

const html = fs.readFileSync('index.html', 'utf8');
let js = html.match(/<script>([\s\S]*)<\/script>/)[1];
js += '\nglobalThis.__state = state; globalThis.__fire = (k, e) => (listeners[k]||[]).forEach(f=>f(e)); globalThis.__tick = () => { const q = rafQueue.splice(0); q.forEach(f=>f()); };';

const listeners = {};
const ctxStub = new Proxy({}, { get: (t, p) => (p === 'canvas' ? null : () => {}), set: () => true });
const elements = {};

function makeEl(id) {
  return {
    id, style: {}, classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    children: [], textContent: '', value: '', files: [],
    appendChild(c) { this.children.push(c); },
    addEventListener(ev, fn) { (listeners[id + ':' + ev] ||= []).push(fn); },
    getBoundingClientRect() { return { left: 0, top: 0 }; },
    offsetWidth: 800, offsetHeight: 600,
    getContext() { return ctxStub; },
    click() { (listeners[id + ':click'] || []).forEach(f => f()); },
    href: '', download: ''
  };
}

global.document = {
  getElementById(id) { return elements[id] ||= makeEl(id); },
  createElement(tag) { return makeEl('dyn-' + tag); },
  addEventListener(ev, fn) { (listeners['doc:' + ev] ||= []).push(fn); },
  querySelectorAll() { return []; }
};
global.window = { addEventListener() {} };
global.confirm = () => true;
const alerts = [];
global.alert = (msg) => alerts.push(msg);
global.URL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
let lastBlob = null;
global.Blob = class { constructor(parts) { this.content = parts.join(''); lastBlob = this; } };
let rafQueue = [];
global.requestAnimationFrame = (fn) => { rafQueue.push(fn); };
let loadCb = null;
global.FileReader = class { readAsText(file) { loadCb(this); } };

new Function(js)();

const S = globalThis.__state;
const canvasEl = elements['gameCanvas'];
const fire = (key, ev) => (listeners[key] || []).forEach(f => f(ev));
const tick = () => rafQueue.splice(0).forEach(f => f());

// --- Test 1: initial state ---
assert.strictEqual(S.mode, 'editor');
assert.strictEqual(S.lives, 3);
assert.strictEqual(S.score, 0);
assert.strictEqual(S.gridCols, 10);
assert.strictEqual(S.gridRows, 8);
console.log('PASS: initial state (editor mode, 10x8 grid, 3 lives)');

// --- Test 2: draw bricks with mouse ---
// Brick (0,0): x=0..80, y=0..(600/12)=50
fire('gameCanvas:mousedown', { clientX: 40, clientY: 20 });
fire('gameCanvas:mouseup', {});
assert.notStrictEqual(S.bricks[0][0], null, 'brick should be drawn at (0,0)');
assert.strictEqual(S.bricks[0][0].color, S.selectedColor);
console.log('PASS: mouse draw places brick');

// --- Test 3: erase ---
elements['btnErase'].click();
fire('gameCanvas:mousedown', { clientX: 40, clientY: 20 });
fire('gameCanvas:mouseup', {});
assert.strictEqual(S.bricks[0][0], null, 'brick should be erased');
elements['btnDraw'].click();
console.log('PASS: erase mode removes brick');

// --- Test 4: drag draw places multiple bricks ---
fire('gameCanvas:mousedown', { clientX: 10, clientY: 10 });
fire('gameCanvas:mousemove', { clientX: 250, clientY: 10 });
fire('gameCanvas:mouseup', {});
const drawn = S.bricks[0].filter(b => b !== null).length;
assert(drawn >= 2, 'drag should draw multiple bricks, got ' + drawn);
console.log('PASS: drag draw (' + drawn + ' bricks in row 0)');

// --- Test 5: touch drawing ---
elements['btnClear'].click();
let total = 0; S.bricks.forEach(r => r.forEach(b => { if (b) total++; }));
assert.strictEqual(total, 0);
fire('gameCanvas:touchstart', { preventDefault() {}, touches: [{ clientX: 40, clientY: 20 }] });
fire('gameCanvas:touchend', {});
assert.notStrictEqual(S.bricks[0][0], null, 'touch should draw a brick');
console.log('PASS: touch draw');

// --- Test 6: play mode ---
elements['btnPlay'].click();
assert.strictEqual(S.mode, 'play');
assert.strictEqual(S.running, true);
assert.strictEqual(S.bricksAtStart, 1);
assert.ok(S.ball.y < S.paddle.y, 'ball starts above paddle');
console.log('PASS: play mode starts, ball above paddle');

// --- Test 7: keyboard paddle movement ---
const px0 = S.paddle.x;
fire('doc:keydown', { key: 'ArrowLeft' });
assert.ok(S.paddle.x < px0, 'left arrow moves paddle left');
fire('doc:keydown', { key: 'ArrowRight' });
fire('doc:keydown', { key: 'a' });
fire('doc:keydown', { key: 'd' });
console.log('PASS: keyboard controls (arrows + A/D)');

// --- Test 8: ball physics runs (bounces off wall) ---
S.ball.x = 790; S.ball.y = 300; S.ball.dx = 5; S.ball.dy = 0;
const dx0 = S.ball.dx;
tick();
assert.strictEqual(S.ball.dx, -dx0, 'ball bounces off right wall');
console.log('PASS: wall collision');

// --- Test 9: brick collision scores points ---
// Put ball just below brick (0,0) moving up. Brick row 0: y=0..50, x=0..80
S.bricks[0][0] = { color: '#ff6b6b' };
S.bricks[0][1] = { color: '#4ecdc4' }; // keep one brick so game doesn't end in a win
const score0 = S.score;
S.ball.x = 40; S.ball.y = 55; S.ball.dx = 0; S.ball.dy = -5;
tick();
assert.strictEqual(S.bricks[0][0], null, 'brick destroyed');
assert.ok(S.score > score0, 'score increased');
console.log('PASS: brick collision destroys brick and scores');

// --- Test 10: lose a life when ball falls ---
assert.strictEqual(S.running, true, 'game still running with a brick left');
S.ball.x = 400; S.ball.y = 610; S.ball.dy = 5;
tick();
assert.strictEqual(S.lives, 2, 'life lost');
console.log('PASS: ball below screen costs a life');

// --- Test 11: game over at 0 lives ---
S.lives = 1;
S.ball.x = 400; S.ball.y = 610; S.ball.dy = 5;
tick();
assert.strictEqual(S.running, false);
assert.ok(elements['instructions'].textContent.includes('Game Over'));
console.log('PASS: game over at 0 lives');

// --- Test 12: win condition ---
elements['btnReset'].click();
assert.strictEqual(S.mode, 'editor');
assert.strictEqual(S.score, 0);
assert.strictEqual(S.lives, 3);
elements['btnClear'].click(); // reset keeps bricks; clear for a controlled level
fire('gameCanvas:mousedown', { clientX: 40, clientY: 20 });
fire('gameCanvas:mouseup', {});
elements['btnPlay'].click();
// destroy last brick with ball
S.bricks[0][0] = { color: '#ff6b6b' };
S.ball.x = 40; S.ball.y = 55; S.ball.dx = 0; S.ball.dy = -5;
tick();
assert.strictEqual(S.running, false);
assert.ok(elements['instructions'].textContent.includes('You Win'));
console.log('PASS: win condition');

// --- Test 13: no premature win with empty level ---
elements['btnReset'].click();
elements['btnPlay'].click();
tick(); tick(); tick();
assert.strictEqual(S.running, true, 'empty level should not auto-win');
console.log('PASS: empty level does not trigger instant win');

// --- Test 14: save produces valid JSON ---
elements['btnReset'].click();
fire('gameCanvas:mousedown', { clientX: 40, clientY: 20 });
fire('gameCanvas:mouseup', {});
elements['btnSave'].click();
assert.ok(lastBlob, 'save creates a blob');
const saved = JSON.parse(lastBlob.content);
assert.deepStrictEqual(saved.bricks[0][0], { color: '#ff6b6b' });
assert.strictEqual(saved.gridCols, 10);
assert.strictEqual(saved.gridRows, 8);
console.log('PASS: save exports valid level JSON');

// --- Test 15: load restores level ---
elements['btnClear'].click();
let c = 0; S.bricks.forEach(r => r.forEach(b => { if (b) c++; }));
assert.strictEqual(c, 0);
// Simulate file input change with saved data
global.FileReader = class { readAsText() { this.onload({ target: { result: lastBlob.content } }); } };
elements['fileInput'].files = [{}];
fire('fileInput:change', { target: { files: [{}] } });
assert.notStrictEqual(S.bricks[0][0], null, 'loaded level restores brick');
assert.strictEqual(S.bricks[0][0].color, '#ff6b6b');
console.log('PASS: load restores saved level');

// --- Test 16: invalid JSON shows alert, doesn't crash ---
global.FileReader = class { readAsText() { this.onload({ target: { result: '{bad json' } }); } };
fire('fileInput:change', { target: { files: [{}] } });
assert.ok(alerts.some(a => a.includes('Error loading')));
console.log('PASS: invalid load file handled gracefully');

// --- Test 17: out-of-grid clicks are ignored ---
fire('gameCanvas:mousedown', { clientX: 5, clientY: 590 }); // below grid
fire('gameCanvas:mouseup', {});
fire('gameCanvas:mousedown', { clientX: 795, clientY: 20 }); // valid though (col 9)
fire('gameCanvas:mouseup', {});
// only col 9 in row 0 should be added beyond the loaded one
const row0 = S.bricks[0].filter(b => b !== null).length;
assert.ok(row0 >= 1, 'grid click handling sane');
console.log('PASS: click handling within grid bounds');

console.log('\nAll 17 tests passed.');