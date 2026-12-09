// Node test harness: extracts the <script> from index.html and validates it.
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error("FAIL: no <script> block found"); process.exit(1); }
const src = m[1];

// 1) Syntax check by evaluating in a DOM-less context.
const mod = { exports: {} };
const fn = new Function("module", "window", src + "\n;return module.exports;");
const api = fn(mod, undefined); // window undefined -> initApp not called

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("PASS:", name);
  else { console.error("FAIL:", name, extra || ""); failures++; }
}

const { clamp, computeLayout, buildBoxes, boxesToTris, triNormal, buildBinarySTL } = api;
check("API exported", typeof computeLayout === "function" && typeof buildBinarySTL === "function");

// 2) Default layout: 180 x 120 x 30, 3 cols x 2 rows, wall 2, floor 2.4
const l = computeLayout({ length: 180, width: 120, height: 30, cols: 3, rows: 2, wallT: 2, floorT: 2.4 });
check("compW = (180-4*2)/3 = 57.333", Math.abs(l.compW - (180 - 8) / 3) < 1e-9, l.compW);
check("compD = (120-3*2)/2 = 57", Math.abs(l.compD - 57) < 1e-9, l.compD);
check("compH = 30-2.4 = 27.6", Math.abs(l.compH - 27.6) < 1e-9, l.compH);
check("layout ok flag", l.ok === true);
const bboxVol = 180 * 120 * 30;
check("volume sane (0 < v < bbox)", l.volumeMM3 > 0 && l.volumeMM3 < bboxVol, l.volumeMM3);
// expected: floor + 4 perimeter walls + 2 col dividers + 1 row divider
const expected = 180*120*2.4 + 2*2*120*27.6 + 2*2*176*27.6 + 2*(2*116*27.6) + 1*(2*176*27.6);
check("volume matches hand calculation", Math.abs(l.volumeMM3 - expected) < 1e-6, [l.volumeMM3, expected]);

// 3) Invalid grid warns instead of crashing
const bad = computeLayout({ length: 40, width: 120, height: 30, cols: 8, rows: 8, wallT: 6, floorT: 8 });
check("over-packed grid flagged not-ok", bad.ok === false);
const tight = computeLayout({ length: 180, width: 120, height: 30, cols: 8, rows: 8, wallT: 6, floorT: 8 });
check("feasible dense grid stays ok", tight.ok === true && tight.compW > 1);

// 4) Boxes: floor + 4 walls + (cols-1)+(rows-1) dividers = 1+4+2+1 = 8
const boxes = buildBoxes(l);
check("8 boxes for 3x2 grid", boxes.length === 8, boxes.length);
check("floor spans full footprint", boxes[0].x0 === 0 && boxes[0].x1 === 180 && boxes[0].z1 === 2.4);
const inside = boxes.every(b => b.x0 >= 0 && b.x1 <= 180 && b.y0 >= 0 && b.y1 <= 120 && b.z0 >= 0 && b.z1 <= 30);
check("all boxes within outer bounds", inside);

// 5) Triangles + outward normals
const tris = boxesToTris(boxes);
check("96 triangles (8 boxes x 12)", tris.length === 96, tris.length);
let outward = true;
for (let i = 0; i < boxes.length * 12; i++) {
  const t = tris[i];
  const b = boxes[Math.floor(i / 12)]; // owning box (tris generated 12 per box, in order)
  const c = [(b.x0+b.x1)/2, (b.y0+b.y1)/2, (b.z0+b.z1)/2];
  const tc = [(t[0][0]+t[1][0]+t[2][0])/3, (t[0][1]+t[1][1]+t[2][1])/3, (t[0][2]+t[1][2]+t[2][2])/3];
  const n = triNormal(t);
  const d = n[0]*(tc[0]-c[0]) + n[1]*(tc[1]-c[1]) + n[2]*(tc[2]-c[2]);
  if (d <= 0) outward = false;
}
check("all face normals point outward", outward);

// 6) Screen-space backface culling mirrors renderer logic: ~half of a box's tris visible
function visibleCount(tris, yaw, pitch) {
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw), cosP = Math.cos(pitch), sinP = Math.sin(pitch);
  let vis = 0;
  for (const t of tris) {
    const pr = t.map(v => {
      const x = v[0], y = v[1], z = v[2];
      const x1 = x*cosY - y*sinY, y1 = x*sinY + y*cosY;
      const y2 = y1*cosP - z*sinP;
      return { sx: x1, sy: -y2 }; // y-down screen
    });
    const cross = (pr[1].sx-pr[0].sx)*(pr[2].sy-pr[0].sy) - (pr[2].sx-pr[0].sx)*(pr[1].sy-pr[0].sy);
    if (cross < 0) vis++;
  }
  return vis;
}
const oneBoxTris = boxesToTris([boxes[0]]);
const vis = visibleCount(oneBoxTris, -0.65, 0.42);
check("single box: 6 of 12 tris culled (3 visible faces)", vis === 6, vis);
check("second viewpoint also yields 6 visible", visibleCount(oneBoxTris, 2.0, -0.3) === 6);

// 7) Binary STL structure
const stl = buildBinarySTL(tris);
check("STL byte length = 84 + 50*96", stl.length === 84 + 50 * 96, stl.length);
const dv = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
check("STL triangle count field", dv.getUint32(80, true) === 96);
check("STL header text", String.fromCharCode(...stl.slice(0, 11)).startsWith("Drawer tray"), String.fromCharCode(...stl.slice(0, 11)));
// parse one triangle back out
const n = [dv.getFloat32(84, true), dv.getFloat32(88, true), dv.getFloat32(92, true)];
const nlen = Math.hypot(...n);
check("first normal is unit length", Math.abs(nlen - 1) < 1e-6, nlen);

console.log(failures === 0 ? "\nALL TESTS PASSED" : "\n" + failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);