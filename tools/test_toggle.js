// Runs the actual pre-paint and theme-control scripts with simulated device
// preferences and storage. Run: node tools/test_toggle.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const scriptFrom = path => fs.readFileSync(path, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const headScript = scriptFrom('_includes/head.html');
const toggleScript = scriptFrom('_layouts/default.html');

function setup({ systemLight = false, savedTheme, storageBlocked = false } = {}) {
  const store = savedTheme === undefined ? {} : { theme: savedTheme };
  const element = () => ({
    hidden: true, textContent: '', attrs: {}, listeners: {}, focused: false,
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] ?? null; },
    hasAttribute(k) { return Object.hasOwn(this.attrs, k); },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(event, listener) { this.listeners[event] = listener; },
    click() { this.listeners.click(); },
    focus() { this.focused = true; }
  });
  const root = element(), button = element();
  const label = element(), icon = element();
  button.querySelector = selector => selector === '.theme-toggle-label' ? label : icon;
  const changes = [];
  const media = { matches: systemLight, addEventListener(event, listener) {
    assert.equal(event, 'change');
    changes.push(listener);
  } };
  const context = vm.createContext({
    document: { documentElement: root, querySelector: () => button },
    window: { matchMedia: () => media },
    localStorage: {
      getItem(k) { if (storageBlocked) throw Error('blocked'); return store[k] ?? null; },
      setItem(k, v) { if (storageBlocked) throw Error('blocked'); store[k] = v; },
      removeItem(k) { if (storageBlocked) throw Error('blocked'); delete store[k]; }
    }
  });
  vm.runInContext(headScript, context);
  vm.runInContext(toggleScript, context);
  return { root, button, label, icon, store,
    changeSystem(light) { media.matches = light; changes.forEach(listener => listener()); }
  };
}

const automatic = setup();
assert.equal(automatic.root.getAttribute('data-theme'), null);
assert.equal(automatic.button.hidden, false);
assert.equal(automatic.label.textContent, 'light');
automatic.changeSystem(true);
assert.equal(automatic.label.textContent, 'dark');
assert.equal(automatic.button.getAttribute('aria-label'), 'Switch to dark mode');
assert.equal(automatic.root.getAttribute('data-theme'), null);
console.log('PASS: default follows the device and updates the toggle when the device changes');

automatic.button.click();
assert.equal(automatic.root.getAttribute('data-theme'), 'dark');
assert.equal(automatic.store.theme, 'dark');
automatic.changeSystem(false);
assert.equal(automatic.root.getAttribute('data-theme'), 'dark');
assert.equal(automatic.label.textContent, 'light');
automatic.button.click();
assert.equal(automatic.root.getAttribute('data-theme'), 'light');
assert.equal(automatic.store.theme, 'light');
assert.equal(automatic.icon.textContent, '◑');
console.log('PASS: manual light/dark choices persist and override subsequent device changes');

for (const theme of ['light', 'dark']) {
  const saved = setup({ savedTheme: theme, systemLight: theme === 'dark' });
  assert.equal(saved.root.getAttribute('data-theme'), theme);
  saved.changeSystem(theme === 'light');
  assert.equal(saved.root.getAttribute('data-theme'), theme);
}
const invalid = setup({ savedTheme: 'invalid', systemLight: true });
assert.equal(invalid.root.getAttribute('data-theme'), null);
assert.equal(invalid.label.textContent, 'dark');
console.log('PASS: reload restores valid choices before paint and ignores invalid saved values');

const blocked = setup({ storageBlocked: true });
blocked.button.click();
assert.equal(blocked.root.getAttribute('data-theme'), 'light');
blocked.changeSystem(true);
assert.equal(blocked.root.getAttribute('data-theme'), 'light');
assert.equal(blocked.label.textContent, 'dark');
console.log('PASS: the toggle works when browser storage is unavailable');
