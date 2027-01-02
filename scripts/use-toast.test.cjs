// Regression: execute the exact useToast.ts source under a controlled hook/timer clock.
// Same no-browser pattern as scripts/shopping-list-sync.test.cjs (TypeScript + node:test).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/hooks/useToast.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

function createWorld() {
  const slots = [];
  let cursor = 0;
  let time = 0;
  let wall = 100;
  let nextTimer = 0;
  let mounted = true;
  let writesAfterUnmount = 0;
  const timers = new Map();
  let pending = [];

  const equalDeps = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, (next) => {
        if (!mounted) { writesAfterUnmount++; return; }
        slots[i].value = typeof next === 'function' ? next(slots[i].value) : next;
      }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!slots[i]) slots[i] = { value: { current: initial } };
      return slots[i].value;
    },
    useCallback(fn, deps) {
      const i = cursor++;
      if (!slots[i] || !equalDeps(slots[i].deps, deps)) slots[i] = { value: fn, deps };
      return slots[i].value;
    },
    useEffect(effect, deps) {
      const i = cursor++;
      if (!slots[i] || !equalDeps(slots[i].deps, deps)) pending.push({ i, effect, deps });
    },
  };
  const mod = { exports: {} };
  const load = (name) => {
    assert.equal(name, 'react', 'unexpected hook dependency');
    return react;
  };
  const schedule = (callback, delay) => {
    const id = ++nextTimer;
    timers.set(id, { callback, due: time + delay });
    return id;
  };
  const cancel = (id) => timers.delete(id);
  new Function('module', 'exports', 'require', 'Date', 'setTimeout', 'clearTimeout', compiled)(
    mod, mod.exports, load, { now: () => wall }, schedule, cancel,
  );
  const { useToast } = mod.exports;

  function render() {
    cursor = 0;
    pending = [];
    const result = useToast();
    for (const { i, effect, deps } of pending) {
      slots[i]?.cleanup?.();
      slots[i] = { deps, cleanup: effect() };
    }
    return result;
  }

  function advance(ms) {
    if (mounted) render();
    const end = time + ms;
    while (true) {
      const next = [...timers.entries()]
        .filter(([, timer]) => timer.due <= end)
        .sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
      if (!next) break;
      const [id, timer] = next;
      time = timer.due;
      timers.delete(id);
      timer.callback();
      if (mounted) render();
    }
    time = end;
  }

  function say(...args) {
    render().showToast(...args);
    render();
  }

  function unmount() {
    for (const slot of slots) slot?.cleanup?.();
    mounted = false;
  }

  return { render, say, advance, unmount, setWall: (v) => { wall = v; },
    pendingTimers: () => timers.size, writesAfterUnmount: () => writesAfterUnmount };
}

test('repeated wall clock cannot let an old toast timer clear the replacement', () => {
  const w = createWorld();
  w.say('first');
  w.advance(1500);
  w.setWall(100); // wall clock repeats; timer time is monotonic
  w.say('second');
  w.advance(1500);
  assert.equal(w.render().toast?.title, 'second');
  w.advance(1500);
  assert.equal(w.render().toast, null);
});

test('unmount cancels the outstanding toast timer', () => {
  const w = createWorld();
  w.say('first');
  w.unmount();
  w.advance(3000);
  assert.equal(w.pendingTimers(), 0);
  assert.equal(w.writesAfterUnmount(), 0);
});

test('a burst retains only the latest toast timer after commit', () => {
  const w = createWorld();
  const { showToast } = w.render();
  for (let i = 0; i < 50; i++) showToast('toast-' + i);
  assert.equal(w.render().toast?.title, 'toast-49');
  assert.equal(w.pendingTimers(), 1);
});

test('ordinary toast retains title, subtitle, tone and three-second lifetime', () => {
  const w = createWorld();
  assert.equal(w.render().toast, null);
  const show = w.render().showToast;
  w.say('hello', 'caption', 'warn');
  assert.equal(w.render().showToast, show);
  assert.equal(w.render().toast?.title, 'hello');
  assert.equal(w.render().toast?.subtitle, 'caption');
  assert.equal(w.render().toast?.tone, 'warn');
  w.advance(2999);
  assert.equal(w.render().toast?.title, 'hello');
  w.advance(1);
  assert.equal(w.render().toast, null);
});
