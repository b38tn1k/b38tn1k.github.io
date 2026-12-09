// Headless verification harness (round 1 fixes):
//  - stubs DOM + Canvas2D (incl. fillRect, destination-out, nearest-neighbor
//    drawImage, putImageData with dims, and a REAL pixel-encoding toDataURL)
//  - asserts actual pixel values, canvas dimensions across history transitions,
//    and decoded PNG export content.
'use strict';
const fs = require('fs');

// ---------------- Canvas 2D stub ----------------
function makeCtx(canvas) {
  const W = () => canvas.width, H = () => canvas.height;
  return {
    canvas,
    imageSmoothingEnabled: false,
    fillStyle: '#000000',
    globalCompositeOperation: 'source-over',
    save() {}, restore() {},
    beginPath() {}, closePath() {}, arc() {},
    fill() {},
    clearRect() {
      const d = canvas._data;
      for (let i = 0; i < W() * H(); i++) { d[i*4]=d[i*4+1]=d[i*4+2]=d[i*4+3]=0; }
    },
    fillRect(x, y, w, h) {
      const cw = W(), ch = H();
      const erasing = this.globalCompositeOperation === 'destination-out';
      const c = String(this.fillStyle);
      const r = parseInt(c.slice(1,3),16), g = parseInt(c.slice(3,5),16), b = parseInt(c.slice(5,7),16);
      for (let yy = Math.max(0, y); yy < Math.min(ch, y + h); yy++) {
        for (let xx = Math.max(0, x); xx < Math.min(cw, x + w); xx++) {
          const i = (yy * cw + xx) * 4;
          if (erasing) { canvas._data[i]=canvas._data[i+1]=canvas._data[i+2]=canvas._data[i+3]=0; }
          else { canvas._data[i]=r; canvas._data[i+1]=g; canvas._data[i+2]=b; canvas._data[i+3]=255; }
        }
      }
      this.globalCompositeOperation = 'source-over';
    },
    drawImage(src, ...args) {
      if (src === canvas) return;
      const sw = src.width, sh = src.height;
      const dx = args[0]||0, dy = args[1]||0;
      const dw = args[2]!==undefined?args[2]:sw, dh = args[3]!==undefined?args[3]:sh;
      for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
        const di = ((dy+y)*dw + (dx+x))*4;
        if (di + 3 >= canvas._data.length || dx+x < 0 || dy+y < 0) continue;
        // Center-sampled nearest neighbor (matches browsers with smoothing off)
        const sx = Math.min(sw-1, Math.floor((x + 0.5) * sw / dw));
        const sy = Math.min(sh-1, Math.floor((y + 0.5) * sh / dh));
        const si = (sy*sw+sx)*4;
        for (let k = 0; k < 4; k++) canvas._data[di+k] = src._data[si+k];
      }
    },
    getImageData(x, y, w, h) {
      return { data: new Uint8ClampedArray(canvas._data), width: W(), height: H() };
    },
    putImageData(img) {
      const cw = W(), ch = H();
      for (let y = 0; y < Math.min(img.height, ch); y++) {
        for (let x = 0; x < Math.min(img.width, cw); x++) {
          const si = (y * img.width + x) * 4, di = (y * cw + x) * 4;
          for (let k = 0; k < 4; k++) canvas._data[di + k] = img.data[si + k];
        }
      }
    }
  };
}

let createdCanvases = [];
let lastAnchor = null;

function makeCanvas() {
  const c = {
    _w: 300, _h: 150, _data: new Uint8ClampedArray(300*150*4),
    style: {}, listeners: {},
    get width() { return this._w; },
    set width(v) { this._w = v; this._data = new Uint8ClampedArray(v * this._h * 4); },
    get height() { return this._h; },
    set height(v) { this._h = v; this._data = new Uint8ClampedArray(this._w * v * 4); },
    // Real content encoding: dimensions + raw RGBA buffer (harness decodes it).
    toDataURL() {
      const payload = Buffer.from(this._data.buffer, 0, this._w * this._h * 4).toString('base64');
      return 'data:image/png;base64,' + payload + '#DIMS=' + this._w + 'x' + this._h;
    },
    getContext() { if (!this._ctx) this._ctx = makeCtx(this); return this._ctx; },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width * 4, height: this.height * 4 }; },
    dispatch(t, e) { (this.listeners[t] || []).forEach(f => f(e)); },
    appendChild() {}, removeChild() {}, setAttribute() {},
    getAttribute() { return null; }, classList: { toggle() {}, add() {}, remove() {} },
    clientWidth: 800, clientHeight: 600
  };
  createdCanvases.push(c);
  return c;
}

// ---------------- DOM stub ----------------
const elements = {};
function makeEl(id) {
  return {
    id, value: '', textContent: '', disabled: false, title: '',
    className: '', children: [], style: {}, href: '', download: '',
    classList: {
      _set: new Set(),
      toggle(c, on) { on ? this._set.add(c) : this._set.delete(c); },
      add(c) { this._set.add(c); }, remove(c) { this._set.delete(c); },
      contains(c) { return this._set.has(c); }
    },
    listeners: {},
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    dispatch(t, e) { (this.listeners[t] || []).forEach(f => f.call(this, e || {})); },
    appendChild(ch) { this.children.push(ch); },
    removeChild(ch) { this.children = this.children.filter(c => c !== ch); },
    setAttribute() {}, getAttribute() { return null; },
    parentElement: { clientWidth: 300 },
    click() { this.dispatch('click'); }
  };
}

const theCanvas = makeCanvas();
const ids = ['palette','customColor','brushSize','sizeDisplay','canvasW','canvasH',
  'presetSize','btnResize','btnZoom','btnBrush','btnEraser','btnUndo','btnRedo',
  'btnClear','btnExport','status','canvasWrap'];
ids.forEach(id => { elements[id] = makeEl(id); });
elements['canvas'] = theCanvas;
elements['brushSize'].value = '8';
elements['canvasW'].value = '32';
elements['canvasH'].value = '32';
elements['customColor'].value = '#e64553';

global.document = {
  getElementById: id => elements[id] || (elements[id] = makeEl(id)),
  createElement(tag) {
    if (tag === 'canvas') return makeCanvas();
    if (tag === 'a') { lastAnchor = makeEl('a'); return lastAnchor; }
    return makeEl(tag);
  },
  body: { appendChild() {}, removeChild() {} },
  addEventListener(t, f) { (this._l = this._l || {})[t] = f; },
  activeElement: { tagName: 'BODY' }
};
global.window = { addEventListener() {} };

// ---------------- Run app ----------------
const html = fs.readFileSync('index.html', 'utf8');
eval(html.match(/<script>([\s\S]*?)<\/script>/)[1]);

// ---------------- Helpers ----------------
let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  [' + extra + ']' : '')); }
}
function px(x, y) { // pixel of the visible canvas at (x,y) -> [r,g,b,a]
  const i = (y * theCanvas.width + x) * 4;
  return [theCanvas._data[i], theCanvas._data[i+1], theCanvas._data[i+2], theCanvas._data[i+3]];
}
function countPainted() {
  let n = 0;
  for (let i = 3; i < theCanvas._data.length; i += 4) if (theCanvas._data[i] !== 0) n++;
  return n;
}
function countPartialAlpha() {
  let n = 0;
  for (let i = 3; i < theCanvas._data.length; i += 4) {
    const a = theCanvas._data[i];
    if (a !== 0 && a !== 255) n++;
  }
  return n;
}
const ev = (x, y) => ({
  clientX: x * 4, clientY: y * 4, pointerId: 1, pointerType: 'mouse',
  button: 0, preventDefault() {}, getCoalescedEvents: null
});
function click(x, y) { theCanvas.dispatch('pointerdown', ev(x, y)); theCanvas.dispatch('pointerup', ev(x, y)); }
function stroke(x0, y0, x1, y1) {
  theCanvas.dispatch('pointerdown', ev(x0, y0));
  theCanvas.dispatch('pointermove', ev(x1, y1));
  theCanvas.dispatch('pointerup', ev(x1, y1));
}
const RED = [230, 69, 83, 255], BLACK = [0, 0, 0, 255];
function setBrush(n) { elements['brushSize'].value = String(n); elements['brushSize'].dispatch('input'); }
function selectColor(c) { elements['customColor'].value = c; elements['customColor'].dispatch('input'); }

console.log('--- Pixel Painter round-1 verification ---');

// ===== Fix 2: crisp 1px brush =====
check('canvas initialized 32x32', theCanvas.width === 32 && theCanvas.height === 32);
setBrush(1);
selectColor('#e64553');
click(10, 10);
check('1px brush paints exactly ONE pixel', countPainted() === 1, 'painted=' + countPainted());
check('1px brush pixel is at click location with exact color, full alpha',
  JSON.stringify(px(10, 10)) === JSON.stringify(RED), JSON.stringify(px(10, 10)));
check('1px brush leaves orthogonal neighbors untouched',
  px(9,10)[3] === 0 && px(11,10)[3] === 0 && px(10,9)[3] === 0 && px(10,11)[3] === 0);
check('no antialiased (partial-alpha) pixels anywhere', countPartialAlpha() === 0);

// larger brush: solid square block, still zero partial alpha
setBrush(4);
click(20, 20);
check('4px brush paints a solid 4x4 block (16 px)', countPainted() === 1 + 16, 'painted=' + countPainted());
check('4px block all fully opaque exact red', (() => {
  for (let y = 19; y <= 22; y++) for (let x = 19; x <= 22; x++)
    if (JSON.stringify(px(x, y)) !== JSON.stringify(RED)) return false;
  return true;
})());
check('still no partial alpha with 4px brush', countPartialAlpha() === 0);

// eraser at 4px removes exactly its square
elements['btnEraser'].dispatch('click');
click(20, 20); // ox=1 -> covers (19..22, 19..22)
check('eraser removes exactly the 4x4 block', countPainted() === 1, 'painted=' + countPainted());
elements['btnBrush'].dispatch('click');

// stroke with 1px brush: crisp line, no AA
setBrush(1);
elements['btnClear'].dispatch('click');
check('clear wipes to blank 32x32', countPainted() === 0 && theCanvas.width === 32);
stroke(4, 6, 12, 6);
check('1px stroke paints exactly 9 pixels on one row', countPainted() === 9, 'painted=' + countPainted());
check('1px stroke has no partial alpha', countPartialAlpha() === 0);
check('1px stroke row fully red at y=6, x=4..12',
  [4,5,6,7,8,9,10,11,12].every(x => JSON.stringify(px(x,6)) === JSON.stringify(RED)) &&
  px(4,5)[3] === 0 && px(4,7)[3] === 0);

// ===== Fix 1: undo/redo restores resized dimensions =====
// Current state: 32x32, red line at y=6 x=4..12.
elements['canvasW'].value = '16';
elements['canvasH'].value = '8';
elements['btnResize'].dispatch('click');
check('resize to 16x8 changes canvas dimensions', theCanvas.width === 16 && theCanvas.height === 8,
  theCanvas.width + 'x' + theCanvas.height);
// center-sampled NN downscale: new(x,1) <- old(2x+1, 6); old odd cols 5,7,9,11 are red
check('resize keeps pixels (line scaled: y=6->1, x sampled -> 2..5)',
  [2,3,4,5].every(x => JSON.stringify(px(x,1)) === JSON.stringify(RED)) &&
  px(6,1)[3] === 0 && px(2,0)[3] === 0 && countPainted() === 4,
  'painted=' + countPainted());

// UNDO resize -> must return to 32x32 with original pixels
elements['btnUndo'].dispatch('click');
check('UNDO of resize restores 32x32 dimensions', theCanvas.width === 32 && theCanvas.height === 32,
  theCanvas.width + 'x' + theCanvas.height);
check('UNDO of resize restores original pixels (line y=6 x=4..12 intact)',
  [4,5,6,7,8,9,10,11,12].every(x => JSON.stringify(px(x,6)) === JSON.stringify(RED)) &&
  countPainted() === 9, 'painted=' + countPainted());
check('UNDO of resize syncs size inputs back to 32/32',
  elements['canvasW'].value == 32 && elements['canvasH'].value == 32,
  elements['canvasW'].value + '/' + elements['canvasH'].value);
check('redo still enabled after undoing resize', elements['btnRedo'].disabled === false);

// REDO resize -> back to 16x8 with resized pixels
elements['btnRedo'].dispatch('click');
check('REDO of resize returns to 16x8 dimensions', theCanvas.width === 16 && theCanvas.height === 8,
  theCanvas.width + 'x' + theCanvas.height);
check('REDO of resize shows scaled pixels (4 px at y=1, x=2..5)',
  [2,3,4,5].every(x => JSON.stringify(px(x,1)) === JSON.stringify(RED)) && countPainted() === 4,
  'painted=' + countPainted());
check('REDO syncs size inputs to 16/8',
  elements['canvasW'].value == 16 && elements['canvasH'].value == 8);

// Paint on the resized canvas, then undo/redo across the mix
selectColor('#000000');
setBrush(1);
click(0, 0);
check('new pixel painted on 16x8', JSON.stringify(px(0,0)) === JSON.stringify(BLACK));
elements['btnUndo'].dispatch('click'); // undo the click (still 16x8)
check('undo of paint keeps 16x8 and removes pixel', theCanvas.width === 16 && countPainted() === 4,
  'painted=' + countPainted());
elements['btnUndo'].dispatch('click'); // undo the resize -> 32x32
check('undo across resize boundary returns 32x32', theCanvas.width === 32 && theCanvas.height === 32);
elements['btnRedo'].dispatch('click');
check('redo across resize boundary returns 16x8', theCanvas.width === 16 && theCanvas.height === 8);
elements['btnRedo'].dispatch('click');
check('redo of paint restores pixel at 16x8', JSON.stringify(px(0,0)) === JSON.stringify(BLACK));

// Clear + undo keeps current dimensions (16x8)
elements['btnClear'].dispatch('click');
check('clear wipes 16x8', countPainted() === 0 && theCanvas.width === 16);
elements['btnUndo'].dispatch('click');
check('undo of clear restores pixels AND keeps 16x8 dims',
  theCanvas.width === 16 && theCanvas.height === 8 && countPainted() === 5, 'painted=' + countPainted());

// ===== Export content verification (at 16x8) =====
elements['btnExport'].dispatch('click');
const scale = Math.max(1, Math.min(32, Math.floor(1024 / Math.max(16, 8)))); // = 32
check('export filename reflects 16x8', /16x8\.png$/.test(lastAnchor.download), lastAnchor.download);
check('export data URL present', /^data:image\/png;base64,/.test(lastAnchor.href));
const m = lastAnchor.href.match(/base64,([A-Za-z0-9+/=]+)#DIMS=(\d+)x(\d+)/);
check('export declares correct dimensions', m && +m[2] === 16 * scale && +m[3] === 8 * scale,
  m ? m[2] + 'x' + m[3] : 'no match');
const buf = Buffer.from(m[1], 'base64');
const EW = 16 * scale, EH = 8 * scale;
check('exported pixel buffer size matches dims', buf.length === EW * EH * 4, buf.length + ' vs ' + (EW*EH*4));
// Verify nearest-neighbor content: each source pixel -> solid scale x scale block,
// alpha strictly 0 or 255 (no antialiasing in export), colors match source.
let exportOk = true, aaOk = true, blockOk = true;
const srcAt = (x, y) => { const i = (y * EW + x) * 4; return [buf[i],buf[i+1],buf[i+2],buf[i+3]]; };
// sample expected from current canvas (which matches export source)
for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
  const i = (y * EW + x) * 4;
  const a = buf[i+3];
  if (a !== 0 && a !== 255) aaOk = false;
  const sx = Math.floor(x / scale), sy = Math.floor(y / scale);
  const e = px(sx, sy);
  if (buf[i] !== e[0] || buf[i+1] !== e[1] || buf[i+2] !== e[2] || a !== e[3]) blockOk = false;
}
check('export has NO antialiased pixels (alpha strictly 0/255)', aaOk);
check('export is nearest-neighbor: every block matches its source pixel', blockOk);
check('export contains the black pixel (0,0) as solid 32x32 block',
  srcAt(0,0)[0] === 0 && srcAt(0,0)[3] === 255 &&
  srcAt(31,31)[0] === 0 && srcAt(31,31)[3] === 255);
check('export contains red line pixels (scaled y=1 -> rows 32..63, x=2..5 red)',
  srcAt(2*scale, 1*scale)[0] === 230 && srcAt(2*scale, 1*scale)[3] === 255 &&
  srcAt(5*scale, 1*scale)[3] === 255 && srcAt(6*scale, 1*scale)[3] === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);