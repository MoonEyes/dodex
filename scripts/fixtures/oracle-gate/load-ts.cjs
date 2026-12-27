// Charge un module TypeScript et ses imports relatifs sans build ni dépendance ajoutée.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

module.exports = function loadTs(file, stubs = {}) {
  const cache = new Map();
  const load = (f) => {
    if (cache.has(f)) return cache.get(f).exports;
    const { outputText } = ts.transpileModule(fs.readFileSync(f, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const mod = new Module(f, module);
    mod.filename = f;
    mod.require = (id) => {
      if (id in stubs) return stubs[id];
      if (!id.startsWith('.')) throw new Error(`Import non prévu dans le banc : ${id}`);
      return load(`${path.resolve(path.dirname(f), id)}.ts`);
    };
    cache.set(f, mod);
    mod._compile(outputText, f);
    return mod.exports;
  };
  return load(path.resolve(file));
};
