'use strict';
// node --test scripts/sidebar-action-names.test.cjs (no network, no Electron).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const root = path.resolve(__dirname, '../src/components');
const noop = () => null;
const icons = new Proxy({}, { get: (_, k) => k === '__esModule' ? true : noop });
const ui = { DOFUS_UI_ICONS: {} };
function component(name, deps) {
  const src = fs.readFileSync(path.join(root, name), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: {
    target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true
  }}).outputText;
  const exports = {};
  // SSR has no layout phase. Replace only this hook to avoid React's SSR warning.
  const allowed = { react: { ...React, useLayoutEffect: React.useEffect }, 'react/jsx-runtime': require('react/jsx-runtime'), ...deps };
  Function('require', 'exports', js)(key => {
    if (!Object.hasOwn(allowed, key)) throw new Error('Unstubbed import: ' + key);
    return allowed[key];
  }, exports);
  return exports;
}
const nav = component('EclipseNav.tsx', {
  './NavRailCrest': { NavRailCrest: noop }, 'react-dom': { createPortal: noop },
  'lucide-react': icons, './DofusGlyphs': icons, './EclipseNav.css': {}
});
const items = component('NavigationItems.tsx', {
  'lucide-react': icons, './DofusGlyphs': icons, '../data/uiIcons': ui
});
const { Sidebar } = component('app/Sidebar.tsx', {
  'lucide-react': icons, '../../data/classes': {}, '../../data/uiIcons': ui,
  '../../data/themes': { THEME_PRESETS: [] }, '../NavRailCrest': { NavRailCrest: noop },
  '../EclipseNav': nav, '../NavigationItems': items, '../DodexEggLogo': { DodexEggLogo: noop },
  '../DofusPicker': { DofusPicker: noop }
});
for (const collapsed of [false, true]) {
  for (const [tab, title] of [['dofus', 'Guides &amp; Quêtes'], ['stuffs', 'Équipements']]) {
    test(`page and submenu have unambiguous names: ${tab}, collapsed=${collapsed}`, () => {
      const previous = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
      try {
        Object.defineProperty(globalThis, 'matchMedia', { value: () => ({ matches: false }), configurable: true });
        const markup = renderToStaticMarkup(React.createElement(Sidebar, {
          pageLink: () => ({}), activeTab: tab, guidesSection: 'active', studioTab: 'browse',
          sidebarCollapsed: collapsed, settings: {}, profiles: [], activeProfile: {
            id: 'fixture', completedQuestIds: []
          }, ambientMood: { primary: '#333' }
        }));
        const buttons = markup.match(/<button\b[^>]*>/g) ?? [];
        const named = name => buttons.filter(tag => tag.includes('aria-label="' + name + '"'));
        const page = named(title);
        const submenu = buttons.filter(tag => tag.includes('aria-haspopup="dialog"') &&
          tag.match(/aria-label="([^"]*)"/)?.[1].includes(title));
        assert.equal(page.length, 1, 'page name must resolve to one button');
        assert.equal(submenu.length, 1, 'submenu name must resolve to one button');
        assert.ok(!page[0].includes('aria-haspopup='));
        assert.match(submenu[0], /aria-haspopup="dialog"/);
        assert.match(submenu[0], /aria-expanded="false"/);
      } finally {
        if (previous) Object.defineProperty(globalThis, 'matchMedia', previous);
        else delete globalThis.matchMedia;
      }
    });
  }
}
