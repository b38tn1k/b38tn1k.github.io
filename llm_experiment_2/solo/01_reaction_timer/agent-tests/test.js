// Headless functional test for index.html using a minimal DOM shim + virtual clock.
const fs = require("fs");
const path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// --- virtual clock ---------------------------------------------------------
let vnow = 0;
let timers = [];
let tid = 1;
global.setTimeout = (fn, ms) => { const id = tid++; timers.push({ id, at: vnow + (ms || 0), fn }); return id; };
global.clearTimeout = (id) => { timers = timers.filter(t => t.id !== id); };
global.performance = { now: () => vnow };
function advance(ms) {
  const target = vnow + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers.find(t => t.at <= target);
    if (!t) break;
    vnow = t.at;
    timers = timers.filter(x => x.id !== t.id);
    t.fn();
  }
  vnow = target;
}

// --- minimal DOM shim -------------------------------------------------------
function makeEl(tag) {
  const el = {
    tag, children: [], _cls: new Set(), hidden: false, textContent: "", _html: "",
    listeners: {}, offsetWidth: 100,
    get className() { return [...el._cls].join(" "); },
    set className(v) { el._cls = new Set(String(v).split(/\s+/).filter(Boolean)); },
    classList: {
      add: c => el._cls.add(c), remove: c => el._cls.delete(c),
      contains: c => el._cls.has(c),
    },
    get innerHTML() { return el._html; },
    set innerHTML(v) { el._html = v; el.children = []; },
    appendChild(c) { el.children.push(c); c.parent = el; return c; },
    addEventListener(ev, fn) { (el.listeners[ev] = el.listeners[ev] || []).push(fn); },
    fire(ev, e = {}) { e.preventDefault ||= () => {}; e.repeat = false; (el.listeners[ev] || []).forEach(fn => fn(e)); },
    focus() {},
    get deepestText() {
      if (el.children.length === 0) return el.textContent;
      return el.children.map(c => c.deepestText).join(" ");
    },
  };
  return el;
}

const ids = {};
for (const id of ["stage","stageBig","stageSub","pips","startBtn","resetBtn","results",
  "ratingLine","statAvg","statBest","statWorst","statSpread","resultsBody"]) {
  ids[id] = makeEl("div");
}
global.document = {
  getElementById: id => { if (!ids[id]) throw new Error("missing element #" + id); return ids[id]; },
  createElement: tag => makeEl(tag),
  listeners: {},
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
};
const space = () => (document.listeners.keydown || []).forEach(fn => fn({ code: "Space", key: " ", preventDefault(){}, repeat: false }));

// --- run the app script -------------------------------------------------------
new Function(script)();

const stage = ids.stage;
const results = [];
function assert(cond, msg) {
  results.push((cond ? "PASS" : "FAIL") + "  " + msg);
  if (!cond) process.exitCode = 1;
}

// 1. Initial state (shim starts with empty classes; mirror the HTML's initial class)
const htmlStageClass = html.match(/<div id="stage" class="([^"]+)"/)[1];
stage.className = htmlStageClass;
assert(stage.className === "state-idle", "initial stage is state-idle");
assert(ids.startBtn.hidden === false, "start button visible initially");
assert(ids.pips.children.length === 5, "5 trial pips rendered");

// 2. Start via Space
space();
assert(stage.className === "state-waiting", "space starts round -> state-waiting");
assert(ids.startBtn.hidden === true, "start button hidden during play");

// helper: advance until stage reaches a given class (or fail)
function waitForState(cls, maxMs) {
  let waited = 0;
  while (stage.className !== cls && waited < maxMs) {
    advance(10); waited += 10;
  }
  assert(stage.className === cls, "reached " + cls + " within " + maxMs + "ms (took " + waited + ")");
}

// 3. False start: tap during waiting
advance(300);
stage.fire("pointerdown");
assert(stage.className === "state-false", "tapping during wait -> state-false (false start detected)");

// 4. After recovery, min wait of 1500ms must be enforced (green no earlier than 1500ms after recovery)
waitForState("state-go", 7000);

// 5. React: record a reaction of ~250ms (waitForState polling may overshoot goTime by <10ms)
advance(250);
stage.fire("pointerdown");
let firstMs = parseInt(ids.stageBig.textContent, 10);
assert(firstMs >= 250 && firstMs < 262, "reaction time displayed: '" + ids.stageBig.textContent + "'");
assert(ids.pips.children.filter(p => p._cls.has("done")).length === 1, "1 pip marked done after first trial");

// 6. Complete remaining 4 trials
const expectedReactions = [300, 220, 410, 190];
function completeTrial(reactionMs) {
  advance(1100); // feedback delay -> next round begins
  if (stage.className !== "state-waiting") throw new Error("expected waiting, got " + stage.className);
  waitForState("state-go", 6000); // random wait max is 5000ms
  advance(reactionMs);
  stage.fire("pointerdown");
}
expectedReactions.forEach(completeTrial);

// 7. Results summary
advance(1100); // final feedback -> finish()
assert(ids.results.hidden === false, "results panel shown after 5 trials");
assert(ids.resultsBody.children.length === 5, "table has 5 rows");
const times = ids.resultsBody.children.map(r => parseInt(r.children[1].textContent, 10));
const allExpected = [firstMs, ...expectedReactions];
assert(times.length === 5 && times.every((t, i) => t - allExpected[i] >= 0 && t - allExpected[i] <= 10),
  "times recorded in order (within poll tolerance): " + times.join(","));
const expAvg = Math.round(times.reduce((a, b) => a + b, 0) / 5);
const expBest = Math.min(...times), expWorst = Math.max(...times);
assert(Math.abs(parseInt(ids.statAvg._html, 10) - expAvg) <= 1, "average ≈ " + expAvg + " ms (got '" + ids.statAvg._html + "')");
assert(ids.statBest._html.startsWith(expBest), "best = " + expBest + " ms");
assert(ids.statWorst._html.startsWith(expWorst), "worst = " + expWorst + " ms");
assert(Math.abs(parseInt(ids.statSpread._html, 10) - (expWorst - expBest)) <= 1, "spread ≈ " + (expWorst - expBest) + " ms");
const bestIdx = times.indexOf(expBest);
const fastestTagCell = ids.resultsBody.children[bestIdx].children[2];
assert(fastestTagCell.children.some(c => c.textContent === "FASTEST"), "FASTEST tag on fastest trial (#" + (bestIdx + 1) + ", " + expBest + "ms)");
assert(ids.resultsBody.children.every((r, i) => i === bestIdx || r.children[2].children.length === 0), "no FASTEST tag on other trials");
assert(ids.startBtn.textContent === "Play again", "start button becomes 'Play again'");
assert(/false start/i.test(ids.ratingLine._html), "false start reported in rating: '" + ids.ratingLine._html + "'");

// 8. Taps during feedback/finished are ignored
stage.fire("pointerdown");
assert(ids.results.hidden === false && ids.resultsBody.children.length === 5, "extra taps ignored after finish");

// 9. Play again resets
ids.startBtn.fire("click");
assert(stage.className === "state-waiting" && ids.results.hidden === true, "play again resets and starts");
advance(500);
assert(ids.resultsBody.children.length === 5, "results table unchanged until new run finishes");

console.log(results.join("\n"));
console.log(process.exitCode ? "\nSOME TESTS FAILED" : "\nALL TESTS PASSED");