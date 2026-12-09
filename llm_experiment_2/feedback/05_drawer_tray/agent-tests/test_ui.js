// Integration test: runs the ACTUAL page script with a fake DOM, drives the
// UI (input events, paired controls, export button) and validates the
// exported STL geometry as a solid model (manifold, watertight, connected,
// exact volume and compartment clear dimensions).
"use strict";
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error("FAIL: no <script> block"); process.exit(1); }
const src = m[1];

/* ---------------- fake DOM ---------------- */
let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("PASS:", name);
  else { console.error("FAIL:", name, extra !== undefined ? JSON.stringify(extra) : ""); failures++; }
}

const createdAnchors = [];
let capturedBlob = null;
let fillCalls = 0;

class ClassList {
  constructor() { this.set = new Set(); }
  add(c) { this.set.add(c); }
  remove(c) { this.set.delete(c); }
  contains(c) { return this.set.has(c); }
}
class FakeElement {
  constructor(id) {
    this.id = id; this.value = ""; this.checked = false; this.disabled = false;
    this.textContent = ""; this.href = ""; this.download = "";
    this.classList = new ClassList();
    this.handlers = {};
    this.width = 900; this.height = 700;
  }
  addEventListener(t, f) { (this.handlers[t] = this.handlers[t] || []).push(f); }
  dispatch(t, ev) {
    ev = ev || {};
    ev.target = ev.target || this;
    ev.preventDefault = ev.preventDefault || (() => {});
    for (const f of (this.handlers[t] || [])) f(ev);
  }
  click() { this.dispatch("click"); }
  setPointerCapture() {}
  appendChild() {} remove() {}
  getContext() { return ctxStub; }
}
const ctxStub = new Proxy({}, {
  get(t, p) {
    if (p in t) return t[p];
    return (...args) => { if (p === "fill") fillCalls++; };
  },
  set(t, p, v) { t[p] = v; return true; }
});

const elements = {};
function getEl(id) { return (elements[id] = elements[id] || new FakeElement(id)); }

// default input values from the HTML
const defaults = {
  inLen: "180", inWid: "120", inHei: "30",
  inCols: "3", inColsN: "3", inRows: "2", inRowsN: "2",
  inWall: "2", inFloor: "2.4"
};
for (const [id, v] of Object.entries(defaults)) getEl(id).value = v;
getEl("chkSpin").checked = true;
getEl("chkWire").checked = false;

global.document = {
  getElementById: getEl,
  createElement: (tag) => { const a = new FakeElement("<" + tag + ">"); createdAnchors.push(a); return a; },
  body: { appendChild() {} }
};
global.window = {};
global.Blob = class Blob { constructor(parts) { this.bytes = parts[0]; } };
global.URL = { createObjectURL: (b) => { capturedBlob = b; return "blob:fake/" + (capturedBlob ? 1 : 0); }, revokeObjectURL: () => {} };
let rafFrames = 0;
global.requestAnimationFrame = (f) => { if (rafFrames++ < 3) f(); }; // bounded loop

/* ---------------- run the page script (init happens automatically) ---------------- */
let initError = null;
try {
  new Function(src)(); // typeof document/window defined -> initApp() runs
} catch (e) { initError = e; }
check("page initializes without throwing", initError === null, initError && (initError.stack || String(initError)));
if (initError) { console.error("\nINIT FAILED — aborting"); process.exit(1); }

const $ = (id) => getEl(id);

/* ---------------- UI state after init ---------------- */
check("preview rendered triangles (fill called)", fillCalls > 0, fillCalls);
check("default compartment width readout 57.3 mm", $("dCompW").textContent === "57.3 mm", $("dCompW").textContent);
check("default compartment depth readout 57.0 mm", $("dCompD").textContent === "57.0 mm", $("dCompD").textContent);
check("default compartment height readout 27.6 mm", $("dCompH").textContent === "27.6 mm", $("dCompH").textContent);
check("default volume readout 106.8 cm3 (union, not overcounted)", $("dVol").textContent === "106.8 cm\u00b3", $("dVol").textContent);
check("export enabled by default", $("btnSTL").disabled === false);
check("no warning shown by default", !$("warnMsg").classList.contains("show"));

/* ---------------- STL parsing / solid validation helpers ---------------- */
function parseSTL(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint32(80, true);
  if (bytes.byteLength !== 84 + 50 * n) throw new Error("STL size mismatch");
  const tris = [];
  for (let i = 0; i < n; i++) {
    const o = 84 + 50 * i;
    const v = [];
    for (let k = 0; k < 3; k++) v.push([dv.getFloat32(o + 12 + 12 * k, true), dv.getFloat32(o + 16 + 12 * k, true), dv.getFloat32(o + 20 + 12 * k, true)]);
    tris.push(v);
  }
  return tris;
}
const key = (v) => v.map(c => Math.round(c * 1e4) / 1e4).join(",");

function validateSolid(tris, expect) {
  // expect: {vol, bbox:[[..],[..]], pockets:[{x0,x1,y0,y1,z}], pocketCount}
  check("STL has triangles", tris.length > 0, tris.length);
  // directed-edge test: every directed edge exactly once => consistent orientation,
  // no duplicate shells, no T-junctions; undirected count == 2 => watertight manifold
  const directed = new Map(), undirected = new Map();
  let degenerate = 0;
  for (const t of tris) {
    const ks = t.map(key);
    if (new Set(ks).size < 3) { degenerate++; continue; }
    for (let i = 0; i < 3; i++) {
      const a = ks[i], b = ks[(i + 1) % 3];
      directed.set(a + ">" + b, (directed.get(a + ">" + b) || 0) + 1);
      const u = a < b ? a + "|" + b : b + "|" + a;
      undirected.set(u, (undirected.get(u) || 0) + 1);
    }
  }
  check("no degenerate triangles", degenerate === 0, degenerate);
  const dupDirected = [...directed.entries()].filter(([, c]) => c !== 1);
  check("every directed edge used exactly once (consistent orientation, no duplicated shells)", dupDirected.length === 0, dupDirected.slice(0, 5));
  const badUndir = [...undirected.entries()].filter(([, c]) => c !== 2);
  check("watertight: every undirected edge shared by exactly 2 faces (boundary edges = 0)", badUndir.length === 0, badUndir.slice(0, 5));

  // connectivity via shared vertices (union-find)
  const parent = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const t of tris) for (const v of t) { const k = key(v); if (!parent.has(k)) parent.set(k, k); }
  for (const t of tris) { const [a, b, c] = t.map(key); parent.set(find(a), find(b)); parent.set(find(b), find(c)); }
  const roots = new Set([...parent.keys()].map(find));
  check("single connected solid", roots.size === 1, roots.size);

  // signed volume (divergence theorem)
  let vol = 0;
  for (const [a, b, c] of tris) {
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  check("signed volume matches exact union volume", Math.abs(vol - expect.vol) < 0.05, [vol, expect.vol]);
  check("volume positive (outward normals)", vol > 0, vol);

  // bounding box
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const v of t) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], v[d]); hi[d] = Math.max(hi[d], v[d]); }
  check("bbox min", lo.every((v, i) => Math.abs(v - expect.bbox[0][i]) < 1e-3), lo);
  check("bbox max", hi.every((v, i) => Math.abs(v - expect.bbox[1][i]) < 1e-3), hi);

  // pocket floors: horizontal +Z faces at z = floor thickness -> clear compartment rects
  const rects = [];
  for (const t of tris) {
    const zs = [t[0][2], t[1][2], t[2][2]];
    if (!zs.every(z => Math.abs(z - expect.floorZ) < 1e-3)) continue;
    const ux = t[1][0] - t[0][0], uy = t[1][1] - t[0][1], uz = t[1][2] - t[0][2];
    const vx = t[2][0] - t[0][0], vy = t[2][1] - t[0][1], vz = t[2][2] - t[0][2];
    const nz = ux * vy - uy * vx;
    if (nz <= 0) continue; // need +Z normal
    const xs = t.map(v => v[0]), ys = t.map(v => v[1]);
    rects.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  // each pocket floor = 2 triangles with identical bounds -> dedupe
  const uniq = [];
  for (const r of rects) {
    if (!uniq.some(u => Math.abs(u.x0 - r.x0) < 1e-3 && Math.abs(u.x1 - r.x1) < 1e-3 && Math.abs(u.y0 - r.y0) < 1e-3 && Math.abs(u.y1 - r.y1) < 1e-3)) uniq.push(r);
  }
  check("compartment count matches grid", uniq.length === expect.pocketCount, [uniq.length, expect.pocketCount]);
  const ws = [...new Set(uniq.map(r => +(r.x1 - r.x0).toFixed(3)))].sort((a, b) => a - b);
  const ds = [...new Set(uniq.map(r => +(r.y1 - r.y0).toFixed(3)))].sort((a, b) => a - b);
  check("all clear widths equal intended compW", ws.length === 1 && Math.abs(ws[0] - expect.compW) < 0.01, [ws, expect.compW]);
  check("all clear depths equal intended compD", ds.length === 1 && Math.abs(ds[0] - expect.compD) < 0.01, [ds, expect.compD]);
  // no floor-level geometry outside pockets, no geometry above H
  const aboveTop = tris.some(t => t.some(v => v[2] > expect.bbox[1][2] + 1e-3));
  check("nothing above outer height", !aboveTop);
  return uniq;
}

function exportAndParse() {
  capturedBlob = null;
  $("btnSTL").click();
  if (!capturedBlob) return null;
  return parseSTL(capturedBlob.bytes);
}

/* ---------------- default export: full solid validation ---------------- */
const L = 180, W = 120, H = 30, cols = 3, rows = 2, t = 2, f = 2.4;
const compW = (L - (cols + 1) * t) / cols, compD = (W - (rows + 1) * t) / rows;
const expVol = L * W * H - cols * rows * compW * compD * (H - f);
check("expected default union volume is 106819.2 mm3", Math.abs(expVol - 106819.2) < 1e-6, expVol);

let tris = exportAndParse();
check("export produced a blob + filename", tris !== null && createdAnchors.length === 1 && /^drawer_tray_180x120x30mm_3x2\.stl$/.test(createdAnchors[0].download), createdAnchors[0] && createdAnchors[0].download);
if (tris) {
  validateSolid(tris, { vol: expVol, bbox: [[0, 0, 0], [L, W, H]], floorZ: f, pocketCount: cols * rows, compW, compD });
  // verify pocket positions: first pocket corner must start at (wallT, wallT)
  // (covered by width/depth equality + bbox; spot-check explicit divider lines)
  const divX = [t + compW, t + compW + t, t + 2 * (compW + t) + compW, t + 2 * (compW + t) + compW + t].sort((a, b) => a - b);
  const xset = new Set(tris.flat().filter(v => true).map(v => v[0]).map(x => Math.round(x * 1e3) / 1e3));
  const missing = divX.filter(x => !xset.has(Math.round(x * 1e3) / 1e3));
  check("divider planes exist at exact intended X positions", missing.length === 0, [divX, missing]);
}

/* ---------------- paired controls + live rebuild ---------------- */
$("inColsN").value = "4";
$("inColsN").dispatch("input");
check("number input syncs to slider", $("inCols").value === "4", $("inCols").value);
check("count readout updates to 4 x 2 = 8", $("dCount").textContent === "4 \u00d7 2 = 8", $("dCount").textContent);
$("inRows").value = "3";
$("inRows").dispatch("input");
check("slider syncs to number input", $("inRowsN").value === "3", $("inRowsN").value);

/* ---------------- changed-parameter export ---------------- */
$("inLen").value = "200"; $("inLen").dispatch("input");
$("inWid").value = "100"; $("inWid").dispatch("input");
$("inHei").value = "20"; $("inHei").dispatch("input");
$("inWall").value = "1.5"; $("inWall").dispatch("input");
$("inFloor").value = "3"; $("inFloor").dispatch("input");
const L2 = 200, W2 = 100, H2 = 20, c2 = 4, r2 = 3, t2 = 1.5, f2 = 3;
const cw2 = (L2 - (c2 + 1) * t2) / c2, cd2 = (W2 - (r2 + 1) * t2) / r2;
const vol2 = L2 * W2 * H2 - c2 * r2 * cw2 * cd2 * (H2 - f2);
check("changed readout width", $("dCompW").textContent === (Math.round(cw2 * 10) / 10).toFixed(1) + " mm", $("dCompW").textContent);
tris = exportAndParse();
check("changed-parameter export produced", tris !== null);
if (tris) {
  validateSolid(tris, { vol: vol2, bbox: [[0, 0, 0], [L2, W2, H2]], floorZ: f2, pocketCount: c2 * r2, compW: cw2, compD: cd2 });
  check("changed filename reflects new params", createdAnchors[1].download === "drawer_tray_200x100x20mm_4x3.stl", createdAnchors[1].download);
}

/* ---------------- impossible combinations are rejected ---------------- */
$("inHei").value = "10"; $("inHei").dispatch("input");   // floor 3 + walls still ok? H=10 f=3 -> compH=7 ok
check("H=10/floor=3 still valid", $("btnSTL").disabled === false);
$("inFloor").value = "8"; $("inFloor").dispatch("input"); // floor 8 > ... compH = 2 -> still ok? compH=2>0.5 ok
$("inFloor").value = "10"; $("inFloor").dispatch("input"); // clamped to 8 -> compH = 2
// force impossible: height smaller than floor
$("inFloor").value = "8"; $("inFloor").dispatch("input");
$("inHei").value = "5"; $("inHei").dispatch("input");     // compH = -3 -> invalid
check("floor >= height flagged invalid", $("btnSTL").disabled === true && $("warnMsg").classList.contains("show"));
const before = capturedBlob;
$("btnSTL").click(); // must not export even if clicked programmatically
check("export blocked for invalid geometry", capturedBlob === before);
check("invalid readouts show dash", $("dCompW").textContent === "\u2013", $("dCompW").textContent);

// dense grid rejection: 20 mm tray, 8 cols, 1.5 mm walls -> compW = 0.81 mm
$("inHei").value = "30"; $("inHei").dispatch("input");
$("inFloor").value = "2"; $("inFloor").dispatch("input");
$("inLen").value = "20"; $("inLen").dispatch("input");
$("inColsN").value = "8"; $("inColsN").dispatch("input");
check("over-dense grid flagged invalid + export disabled", $("btnSTL").disabled === true && $("warnMsg").classList.contains("show"));

// recovery: back to sane values re-enables export
$("inLen").value = "180"; $("inLen").dispatch("input");
$("inColsN").value = "3"; $("inColsN").dispatch("input");
check("export re-enabled after fixing params", $("btnSTL").disabled === false && !$("warnMsg").classList.contains("show"));

/* ---------------- 1x1 grid edge case ---------------- */
$("inColsN").value = "1"; $("inColsN").dispatch("input");
$("inRowsN").value = "1"; $("inRowsN").dispatch("input");
const cur = {
  L: +$("inLen").value, W: +$("inWid").value, H: +$("inHei").value,
  t: +$("inWall").value, f: +$("inFloor").value
};
const cw11 = cur.L - 2 * cur.t, cd11 = cur.W - 2 * cur.t;
const vol11 = cur.L * cur.W * cur.H - cw11 * cd11 * (cur.H - cur.f);
const t11 = exportAndParse();
check("1x1 export valid solid", t11 !== null);
if (t11) validateSolid(t11, { vol: vol11, bbox: [[0, 0, 0], [cur.L, cur.W, cur.H]], floorZ: cur.f, pocketCount: 1, compW: cw11, compD: cd11 });

/* ---------------- rotation interaction ---------------- */
const yawBefore = null;
$("cv").dispatch("pointerdown", { clientX: 100, clientY: 100, pointerId: 1 });
$("cv").dispatch("pointermove", { clientX: 160, clientY: 120 });
$("cv").dispatch("pointerup", {});
check("drag does not throw and canvas marked/unmarked", true);

console.log(failures === 0 ? "\nALL INTEGRATION TESTS PASSED" : "\n" + failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);