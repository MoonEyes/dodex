const fs = require('node:fs');
const path = require('node:path');

function selectAsset(assets, version, runtime) {
  const available = assets.filter(a => a && a.browser_download_url && a.size > 0 && (!a.state || a.state === 'uploaded'));
  const patch = runtime && available.find(a => a.name === 'dodex-web-' + runtime + '.zip');
  const installer = available.find(a => a.name === 'DODEX-Setup-' + version + '.exe');
  return { chosen: patch || installer, updateMode: patch ? 'delta' : 'installer' };
}

// Counts remain the legacy manifest contract. They are necessary but not
// sufficient: a missing generated chunk can be replaced by an unrelated entry.
function nonEmptyFile(file) {
  const stat = fs.lstatSync(file);
  return stat.isFile() && stat.size > 0;
}

function completeDirectory(dir, count) {
  if (!fs.lstatSync(dir).isDirectory()) return false; // no links/junctions
  const entries = fs.readdirSync(dir);
  if (count !== undefined && entries.length !== count) return false;
  return entries.every(name => {
    const child = path.join(dir, name);
    const stat = fs.lstatSync(child);
    if (stat.isDirectory()) return completeDirectory(child);
    // A non-startup regular file can legitimately be empty. Only the
    // referenced startup resources need the stronger non-empty check.
    return stat.isFile();
  });
}

// A Vite patch uses relative local entry points/assets. Resolve the filename
// (not the query or fragment) without following a symlink or interpreting a
// URL as a filesystem path. Reject ambiguous Windows paths on every platform.
function localResource(dir, reference, kind) {
  if (typeof reference !== 'string') return false;
  const value = reference.trim();
  if (/^https:\/\//i.test(value)) {
    // The historical index imports its fonts through an HTTPS stylesheet.
    // That resource is not a local patch asset; this check makes no request.
    if (kind !== 'style') return false;
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname;
  }
  if (!value || /^[a-z][a-z0-9+.-]*:|^[\\/]/i.test(value)) return false;
  const raw = value.split(/[?#]/, 1)[0];
  // The generated index has plain relative names. Do not let HTML entities or
  // encoded separators create a different path in the browser than in Node.
  if (!raw || /[&\\]|%2f|%5c/i.test(raw)) return false;
  let decoded = decodeURIComponent(raw);
  if (decoded.startsWith('./')) decoded = decoded.slice(2);
  const parts = decoded.split('/');
  if (parts.some(part => !part || part === '.' || part === '..'
      || /[\u0000-\u001f<>:"\\|?*#]/.test(part) || /[. ]$/.test(part)
      || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) return false;
  if (!(kind === 'style' ? /\.css$/i : /\.(?:js|mjs|cjs)$/i).test(parts[parts.length - 1])) return false;
  let current = dir;
  for (const part of parts.slice(0, -1)) {
    current = path.join(current, part);
    if (!fs.lstatSync(current).isDirectory()) return false;
  }
  return nonEmptyFile(path.join(current, parts[parts.length - 1]));
}

// Read only the small startup-tag subset emitted by Vite. Keep attributes
// case-insensitive, order-independent and support quoted/unquoted values.
// A duplicate/malformed attribute is ambiguous rather than a usable entry.
function tagAttributes(source) {
  const attrs = new Map();
  const token = /\s*([^\s=<>\/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/y;
  let index = 0;
  while (index < source.length) {
    if (/^\s*\/?\s*$/.test(source.slice(index))) break;
    token.lastIndex = index;
    const match = token.exec(source);
    if (!match) return null;
    const name = match[1].toLowerCase();
    if (attrs.has(name)) return null;
    attrs.set(name, match[2] ?? match[3] ?? match[4] ?? '');
    index = token.lastIndex;
  }
  return attrs;
}

function validStartup(dir, html) {
  const tag = /<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^"'<>])*)>/iy;
  let index = 0, templateDepth = 0, scripts = 0;
  while (index < html.length) {
    const start = html.indexOf('<', index);
    if (start < 0) break;
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      if (end < 0) return false;
      index = end + 3;
      continue;
    }
    tag.lastIndex = start;
    const match = tag.exec(html);
    if (!match) {
      // A broken startup tag cannot be rescued by a later unrelated match.
      if (/^<(?:script|link|base)\b/i.test(html.slice(start, start + 16))) return false;
      index = start + 1;
      continue;
    }
    index = tag.lastIndex;
    const name = match[2].toLowerCase(), closing = match[1] === '/';
    if (name === 'template') {
      templateDepth = Math.max(0, templateDepth + (closing ? -1 : 1));
      continue;
    }
    if (closing) continue;
    if (name === 'plaintext') return false;
    if (templateDepth === 0 && name === 'base') return false; // changes relative URL resolution
    if (templateDepth === 0 && (name === 'script' || name === 'link')) {
      const attrs = tagAttributes(match[3]);
      if (!attrs) return false;
      // Vite emits literal classification tokens. An HTML entity in these
      // tokens may change a browser's script/style classification; do not
      // silently ignore an ambiguous resource. URL queries are separate.
      const structural = name === 'script' ? ['type'] : ['rel', 'as'];
      if (structural.some(attr => attrs.get(attr)?.includes('&'))) return false;
      if (name === 'script') {
        const type = (attrs.get('type') || '').trim().toLowerCase();
        const executable = !type || type === 'module' || /^(?:text|application)\/(?:java|ecma)script$/.test(type);
        if (executable && attrs.has('src')) {
          if (!localResource(dir, attrs.get('src'), 'script')) return false;
          scripts++;
        }
      } else {
        const rel = (attrs.get('rel') || '').toLowerCase().split(/\s+/);
        const as = (attrs.get('as') || '').toLowerCase();
        const script = rel.includes('modulepreload') || (rel.includes('preload') && as === 'script');
        const style = rel.includes('stylesheet') || (rel.includes('preload') && as === 'style');
        if (script && style) return false;
        if ((script || style) && !localResource(dir, attrs.get('href'), script ? 'script' : 'style')) return false;
      }
    }
    // Tags inside comments, inactive templates or a raw-text element are not
    // real startup references (nor may an inline string stand in for the entry).
    if (['script', 'style', 'title', 'textarea', 'noscript', 'xmp', 'iframe', 'noembed', 'noframes'].includes(name)) {
      const end = new RegExp('</' + name + '\\s*>', 'ig');
      end.lastIndex = index;
      if (!end.exec(html)) return false;
      index = end.lastIndex;
    }
  }
  return templateDepth === 0 && scripts > 0;
}

function readPatch(dir, runtime) {
  if (!runtime) return null;
  try {
    if (!fs.lstatSync(dir).isDirectory()) return null;
    const manifest = path.join(dir, 'manifest.json');
    const index = path.join(dir, 'index.html');
    if (!nonEmptyFile(manifest) || !nonEmptyFile(index)) return null;
    const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if (m.runtime !== runtime || typeof m.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(m.version)) return null;
    for (const name of ['assets', 'unity-avatars', 'unity-cosmetics']) {
      const count = m.counts?.[name];
      if (!Number.isSafeInteger(count) || count <= 0 || !completeDirectory(path.join(dir, name), count)) return null;
    }
    if (!validStartup(dir, fs.readFileSync(index, 'utf8'))) return null;
    return m.version;
  } catch { return null; }
}

module.exports = { selectAsset, readPatch };
