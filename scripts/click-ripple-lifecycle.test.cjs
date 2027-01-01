// Le hook réel est transpilé avec le TypeScript du dépôt. Le navigateur,
// la boucle d'animation et le montage de l'effet sont remplacés localement.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const file = path.join(__dirname, '../src/hooks/useClickRipple.ts');
const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;

class Element extends EventTarget {
  constructor(parent, classes = []) {
    super();
    this.parent = parent;
    this.classes = new Set(classes);
    this.children = new Set();
    this.style = {};
    this.rect = { width: 40, height: 20, left: 10, top: 20 };
  }
  closest(selectors) {
    for (let el = this; el; el = el.parent) {
      if (selectors.split(',').some(s => el.classes.has(s.trim().slice(1)))) return el;
    }
    return null;
  }
  getBoundingClientRect() { return this.rect; }
  appendChild(el) { el.parent = this; this.children.add(el); return el; }
  remove() { this.parent?.children.delete(this); this.parent = null; }
}

function mount() {
  let now = 0, id = 0, created = 0, unmount;
  const timers = new Map(), reduced = { matches: false }, rootClasses = new Set();
  const document = Object.assign(new EventTarget(), {
    documentElement: { classList: { contains: cls => rootClasses.has(cls) } },
    createElement() { created++; return new Element(null); }
  });
  const window = {
    matchMedia: () => reduced,
    setTimeout(fn, delay) { const key = ++id; timers.set(key, { due: now + delay, fn }); return key; },
    clearTimeout(key) { timers.delete(key); }
  };
  const mod = { exports: {} };
  vm.runInNewContext(js, {
    exports: mod.exports, module: mod, document, window,
    require(name) {
      assert.equal(name, 'react');
      return { useEffect(effect) { unmount = effect(); } };
    }
  }, { filename: file });
  const start = () => mod.exports.useClickRipple();
  start();
  function press(target, button = 0, clientX = 25, clientY = 37) {
    const event = new Event('pointerdown');
    Object.defineProperties(event, {
      target: { value: target }, button: { value: button },
      clientX: { value: clientX }, clientY: { value: clientY }
    });
    document.dispatchEvent(event);
  }
  function advance(ms) {
    const until = now + ms;
    while (true) {
      const first = [...timers.entries()].sort((a, b) => a[1].due - b[1].due)[0];
      if (!first || first[1].due > until) break;
      const [key, timer] = first;
      now = timer.due; timers.delete(key); timer.fn();
    }
    now = until;
  }
  return {
    btn: new Element(null, ['dofus-btn']), press, reduced, rootClasses, advance,
    created: () => created, pending: () => timers.size, stop: () => unmount(), start
  };
}

function dot(h, target = h.btn) {
  h.press(target);
  const el = [...h.btn.children].at(-1);
  assert.ok(el, 'clic principal sur le bouton : une onde apparaît');
  return el;
}
const end = el => el.dispatchEvent(new Event('animationend'));
const cancel = el => el.dispatchEvent(new Event('animationcancel'));

for (const cls of ['dofus-btn', 'hud-cta-btn', 'xs-confirm']) {
  test('clic via un enfant de .' + cls, () => {
    const h = mount(), btn = new Element(null, [cls]);
    h.press(new Element(btn));
    assert.deepEqual([...btn.children].map(c => c.className), ['fx-ripple']);
    h.stop();
  });
}

test('géométrie du point de départ relative au bouton', () => {
  const h = mount(), el = dot(h);
  assert.deepEqual(el.style, { width: '80px', height: '80px', left: '-25px', top: '-23px' });
  h.stop();
});

for (const [label, attempt] of [
  ['clic secondaire', h => h.press(h.btn, 2)],
  ['bouton désactivé', h => { h.btn.disabled = true; h.press(new Element(h.btn)); }],
  ['cible hors bouton', h => h.press(new Element(null))],
  ['mouvement réduit', h => { h.reduced.matches = true; h.press(h.btn); }],
  ['mode allégé', h => { h.rootClasses.add('ec-lite'); h.press(h.btn); }]
]) {
  test('pas de création : ' + label, () => {
    const h = mount();
    attempt(h);
    assert.equal(h.created(), 0);
    assert.equal(h.btn.children.size, 0); assert.equal(h.pending(), 0);
    h.stop();
  });
}

test('fin normale : supprime uniquement l’onde et libère son minuteur', () => {
  const h = mount(), sibling = new Element(null);
  h.btn.appendChild(sibling);
  end(dot(h));
  assert.deepEqual([...h.btn.children], [sibling]); assert.equal(h.pending(), 0); h.stop();
});

test('animation annulée : disparaît sans attendre la fin', () => {
  const h = mount(); cancel(dot(h));
  assert.equal(h.btn.children.size, 0); assert.equal(h.pending(), 0); h.stop();
});

test('aucun événement CSS : reste visible durant l’animation, puis expire', () => {
  const h = mount(); dot(h); h.advance(500);
  assert.equal(h.btn.children.size, 1);
  h.advance(1500); assert.equal(h.btn.children.size, 0); assert.equal(h.pending(), 0); h.stop();
});

test('démontage avant la fin : aucun nœud ni minuteur oublié', () => {
  const h = mount(); dot(h); h.stop();
  assert.equal(h.btn.children.size, 0); assert.equal(h.pending(), 0);
});

test('après démontage, un nouveau clic ne crée rien', () => {
  const h = mount(); h.stop(); h.press(h.btn);
  assert.equal(h.btn.children.size, 0); assert.equal(h.pending(), 0);
});

test('démontage/remontage : l’ancien clic ne survit pas et le suivant est unique', () => {
  const h = mount(), old = dot(h); h.stop(); h.start();
  const next = dot(h);
  assert.deepEqual([...h.btn.children], [next]);
  cancel(old); assert.deepEqual([...h.btn.children], [next]); h.stop();
});

test('clics rapprochés : annuler une onde ne touche pas les voisines', () => {
  const h = mount(), a = dot(h), b = dot(h), c = dot(h);
  cancel(b); assert.deepEqual([...h.btn.children], [a, c]);
  end(c); assert.deepEqual([...h.btn.children], [a]); h.stop();
});

test('clics espacés : chaque onde garde son propre délai', () => {
  const h = mount(), a = dot(h);
  // Exécuter uniquement l’échéance de la première onde, sans imposer sa valeur.
  h.advance(400); const b = dot(h);
  for (let i = 0; i < 160 && h.btn.children.has(a); i++) h.advance(10);
  assert.deepEqual([...h.btn.children], [b]);
  h.advance(2000); assert.equal(h.btn.children.size, 0); h.stop();
});

test('deux boutons : démonter nettoie les deux, sans enlever les boutons', () => {
  const h = mount(), other = new Element(null, ['xs-confirm']), sibling = new Element(null);
  other.appendChild(sibling); h.press(other); dot(h); h.stop();
  assert.equal(h.btn.children.size, 0); assert.deepEqual([...other.children], [sibling]);
});

test('détachement externe avant annulation : le minuteur est tout de même libéré', () => {
  const h = mount(), el = dot(h); el.remove(); cancel(el);
  assert.equal(h.pending(), 0); h.stop(); assert.equal(h.btn.children.size, 0);
});

test('rafale : fin, annulation et expiration se combinent sans fuite', () => {
  const h = mount(), dots = Array.from({ length: 60 }, () => dot(h));
  dots.forEach((el, i) => { if (i % 3 === 0) end(el); else if (i % 3 === 1) cancel(el); });
  assert.equal(h.btn.children.size, 20);
  h.advance(3000); assert.equal(h.btn.children.size, 0); assert.equal(h.pending(), 0); h.stop();
});

test('fin et annulation tardives ne touchent pas l’onde d’un clic ultérieur', () => {
  const h = mount(), old = dot(h); cancel(old); const next = dot(h);
  end(old); cancel(old);
  assert.deepEqual([...h.btn.children], [next]); h.stop();
});

test('un événement sans rapport ne termine pas prématurément l’onde', () => {
  const h = mount(), el = dot(h); el.dispatchEvent(new Event('animationstart'));
  assert.ok(h.btn.children.has(el)); end(el); assert.equal(h.btn.children.size, 0); h.stop();
});

test('la préférence de mouvement peut changer après le montage', () => {
  const h = mount(); h.reduced.matches = true; h.press(h.btn);
  h.reduced.matches = false; const el = dot(h);
  h.reduced.matches = true; h.press(h.btn);
  assert.deepEqual([...h.btn.children], [el]); end(el); h.stop();
});
