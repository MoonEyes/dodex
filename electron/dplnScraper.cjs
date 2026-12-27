'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');

const DPLN_BASE = 'https://www.dofuspourlesnoobs.com';
const SITEMAP_URL = `${DPLN_BASE}/sitemap.xml`;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

let sitemapMemory = null; // { fetchedAt: number, entries: Array<{ url, slug, norm, normNoArt, tokens }> }
let sitemapPromise = null;
const guideMemory = new Map(); // cacheKey -> { fetchedAt, data }

const HTML_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  euro: '€',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  ccedil: 'ç',
  icirc: 'î',
  iuml: 'ï',
  igrave: 'ì',
  iacute: 'í',
  ocirc: 'ô',
  ouml: 'ö',
  ograve: 'ò',
  oacute: 'ó',
  ugrave: 'ù',
  ucirc: 'û',
  uuml: 'ü',
  uacute: 'ú',
  oelig: 'œ',
  OElig: 'Œ',
  aelig: 'æ',
  AElig: 'Æ',
  Eacute: 'É',
  Egrave: 'È',
  Ecirc: 'Ê',
  Agrave: 'À',
  Acirc: 'Â',
  Ccedil: 'Ç',
  Icirc: 'Î',
  Ocirc: 'Ô',
  Ugrave: 'Ù',
  Ucirc: 'Û',
};

function decodeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      if (code === 8203 || code === 65279) return '';
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => (name in HTML_ENTITIES ? HTML_ENTITIES[name] : full));
}

/**
 * Weebly URL slugs sometimes encode accented chars as entity names without & or ;
 * e.g. "sources-eacutetranges.html" -> "sources-etranges", "a-l-oeligil" -> "a-l-oeil"
 */
function normalizeDplnSlug(raw) {
  let s = String(raw || '')
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+\//, '')
    .replace(/\.html?$/i, '');

  // Decode Weebly-mangled entity sequences inside slugs
  s = s
    .replace(/eacute/g, 'e')
    .replace(/egrave/g, 'e')
    .replace(/ecirc/g, 'e')
    .replace(/euml/g, 'e')
    .replace(/agrave/g, 'a')
    .replace(/acirc/g, 'a')
    .replace(/auml/g, 'a')
    .replace(/ccedil/g, 'c')
    .replace(/icirc/g, 'i')
    .replace(/iuml/g, 'i')
    .replace(/ocirc/g, 'o')
    .replace(/ouml/g, 'o')
    .replace(/ugrave/g, 'u')
    .replace(/ucirc/g, 'u')
    .replace(/uuml/g, 'u')
    .replace(/oelig/g, 'oe')
    .replace(/aelig/g, 'ae')
    .replace(/rsquo|lsquo|apos/g, '');

  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/['’`]/g, '-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeQuestName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/['’`]/g, '-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function stripLeadingArticle(norm) {
  return norm.replace(/^(le|la|les|l|un|une|des|du|de|d|au|aux)-/, '');
}

function toTokens(norm) {
  const stop = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'a', 'au', 'aux', 'et', 'en']);
  return norm
    .split('-')
    .filter((t) => t.length > 0 && !stop.has(t));
}

function httpGetText(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Too many redirects'));
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'fr-FR,fr;q=0.9',
        },
        timeout: 15000,
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          const next = res.headers.location.startsWith('http')
            ? res.headers.location
            : `${DPLN_BASE}${res.headers.location.startsWith('/') ? '' : '/'}${res.headers.location}`;
          return resolve(httpGetText(next, redirects + 1));
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('timeout', () => req.destroy(new Error('Timeout')));
    req.on('error', reject);
  });
}

function buildSitemapEntries(urls) {
  return urls.map((url) => {
    const slug = url.replace(/^https?:\/\/[^/]+\//, '').replace(/\.html?$/i, '');
    const norm = normalizeDplnSlug(slug);
    return {
      url,
      slug,
      norm,
      normCompact: norm.replace(/-/g, ''),
      normNoArt: stripLeadingArticle(norm),
      tokens: toTokens(norm),
    };
  });
}

async function getSitemapEntries(cacheDir) {
  if (sitemapMemory && Date.now() - sitemapMemory.fetchedAt < CACHE_TTL_MS) {
    return sitemapMemory.entries;
  }

  // Try disk cache first
  if (cacheDir) {
    try {
      const p = path.join(cacheDir, 'dpln-sitemap.json');
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (parsed && Array.isArray(parsed.urls) && Date.now() - Number(parsed.fetchedAt || 0) < CACHE_TTL_MS) {
          const entries = buildSitemapEntries(parsed.urls);
          sitemapMemory = { fetchedAt: parsed.fetchedAt, entries };
          return entries;
        }
      }
    } catch {
      // ignore corrupt cache
    }
  }

  if (!sitemapPromise) {
    sitemapPromise = (async () => {
      const xml = await httpGetText(SITEMAP_URL);
      const urls = [...xml.matchAll(/<loc>(https?:\/\/www\.dofuspourlesnoobs\.com\/[^<]+)<\/loc>/gi)]
        .map((m) => m[1].trim())
        .filter((u) => u.endsWith('.html'));
      const entries = buildSitemapEntries(urls);
      sitemapMemory = { fetchedAt: Date.now(), entries };
      if (cacheDir) {
        try {
          fs.mkdirSync(cacheDir, { recursive: true });
          fs.writeFileSync(
            path.join(cacheDir, 'dpln-sitemap.json'),
            JSON.stringify({ fetchedAt: sitemapMemory.fetchedAt, urls }),
            'utf8'
          );
        } catch {
          // ignore disk error
        }
      }
      return entries;
    })().finally(() => {
      sitemapPromise = null;
    });
  }

  return sitemapPromise;
}

const HUB_SLUG_REGEX = /^(quetes?-d|liste-des-|toutes-les-|donjon-|tutoriel-|guide-|astuce-|succes-|monstres-|classement-|metier-)/i;

function resolveDplnEntry(entries, questName, dplnSlug) {
  const candidates = [];
  if (dplnSlug) {
    const cleanSlug = String(dplnSlug).replace(/\.html?$/i, '').replace(/^\/+/, '');
    const exactRaw = entries.find((e) => e.slug.toLowerCase() === cleanSlug.toLowerCase());
    if (exactRaw) return exactRaw;
    candidates.push(normalizeDplnSlug(cleanSlug));
  }

  const normName = normalizeQuestName(questName);
  if (normName) candidates.push(normName);

  // 1. Exact normalized slug match (with or without dashes — handles apostrophe variations like "l-oeuf" vs "loeuf")
  for (const cand of candidates) {
    if (!cand) continue;
    const candCompact = cand.replace(/-/g, '');
    const exact = entries.find((e) => e.norm === cand || e.normCompact === candCompact);
    if (exact) return exact;
  }

  // 2. Match without leading French article
  const nameNoArt = stripLeadingArticle(normName);
  if (nameNoArt.length >= 4) {
    const noArtCompact = nameNoArt.replace(/-/g, '');
    const m = entries.find(
      (e) =>
        !HUB_SLUG_REGEX.test(e.norm) &&
        (e.normNoArt === nameNoArt || e.normNoArt.replace(/-/g, '') === noArtCompact)
    );
    if (m) return m;
  }

  // 3. High-confidence token Jaccard match (handles slight spelling/punctuation differences or "-2" suffix on DPLN)
  const qTokens = toTokens(normName);
  if (qTokens.length >= 2) {
    const qSet = new Set(qTokens);
    let best = null;
    let bestScore = 0;

    for (const e of entries) {
      if (HUB_SLUG_REGEX.test(e.norm)) continue;
      if (e.tokens.length === 0) continue;
      let inter = 0;
      for (const t of e.tokens) {
        if (qSet.has(t)) inter++;
      }
      if (inter === 0) continue;
      const union = new Set([...qTokens, ...e.tokens]).size;
      const jaccard = inter / union;
      // Exact subset bonus if only a trailing numeric suffix like "-2" or "quest" differs
      const allQPresent = inter === qSet.size && Math.abs(e.tokens.length - qTokens.length) <= 1;
      const score = allQPresent ? Math.max(jaccard, 0.88) : jaccard;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }

    if (best && bestScore >= 0.78) {
      return best;
    }
  }

  // 4. Fallback: if explicit dplnSlug was provided, try direct URL even if not in sitemap
  if (dplnSlug) {
    const clean = String(dplnSlug).replace(/\.html?$/i, '').replace(/^\/+/, '');
    return {
      url: `${DPLN_BASE}/${clean}.html`,
      slug: clean,
      norm: normalizeDplnSlug(clean),
    };
  }

  return null;
}

function isIgnoredImage(src, alt) {
  const low = `${src} ${alt || ''}`.toLowerCase();
  if (!src.includes('/uploads/')) return true;
  if (/(logo|banniere|banner|discord|twitter|youtube|twitch|facebook|paypal|tipeee|patreon|kofi|pub_|header|footer|avatar|bouton|button|fleche_retour|retour_liste|signaler)/i.test(low)) {
    return true;
  }
  return false;
}

function cleanContextLabel(raw) {
  let s = String(raw || '')
    .replace(/[.,;:!?»"()]+$/g, '')
    .replace(/^(du|de|des|de la|de l['’]|d['’]|au|aux|à|en|pour|sur|dans|avec|par|qui|que|et|ou)\s+/i, '')
    .replace(/\s+(en|à|au|aux|qui|que|pour|et|ou|de|du|des|s['’]il|y|a|est|sont|vous|nous|dans|sur)+$/gi, '')
    .replace(/\s+(en|à|au|aux|qui|que|pour|et|ou|de|du|des)$/gi, '')
    .trim();
  if (s.length < 3) return '';
  if (/^(en|à|au|du|de|des|qui|que|s['’]il|y a|il|elle|ils|elles|vous|nous|un|une|le|la|les|ce|cet|cette)$/i.test(s)) {
    return '';
  }
  if (s.length > 32) s = `${s.slice(0, 30)}…`;
  return s;
}

function extractCoordsWithContext(text) {
  const coords = [];
  const seen = new Set();
  const re = /\[\s*(-?\d{1,2})\s*[,;]\s*(-?\d{1,2})\s*[!.]?\s*\]/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 99 || Math.abs(y) > 99) continue;
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    seen.add(key);

    // Derive a short contextual label from surrounding text (e.g. "MC Dimote", "Fresque", "Zaap Astrub")
    const before = text.slice(Math.max(0, m.index - 55), m.index).trim();
    const after = text.slice(m.index + m[0].length, Math.min(text.length, m.index + m[0].length + 65)).trim();
    let label = '';

    const zaapMatch = before.match(/zaap\s+(?:de\s+|du\s+|de\s+la\s+|d['’]\s*)?([A-ZÉÈÊÀÂÎÔÙÇ][A-Za-zÀ-ÿ'’\-\s]{2,28})$/i);
    if (zaapMatch) {
      const zClean = cleanContextLabel(zaapMatch[1]);
      label = zClean ? `Zaap ${zClean}` : 'Zaap';
    } else {
      const npcAfter = after.match(/(?:parlez|reparlez|discutez|interrogez|parler|voir|donnez|cliquez|examinez|inspectez|utilisez)\s+(?:à|au|aux|avec|sur|le|la|les|l['’])?\s*([A-ZÉÈÊÀÂÎÔÙÇ][A-Za-zÀ-ÿ'’\-]+(?:\s+[A-ZÉÈÊÀÂÎÔÙÇ][A-Za-zÀ-ÿ'’\-]+){0,2})/);
      const npcBefore = before.match(/(?:auprès de|auprès d['’]|voir|parler à|parlez à|reparlez à|chez|fresque|statue|coffre|entrée|donjon|tente|maison|atelier|tour|sanctuaire)\s*([A-ZÉÈÊÀÂÎÔÙÇ][A-Za-zÀ-ÿ'’\-]+(?:\s+[A-ZÉÈÊÀÂÎÔÙÇ][A-Za-zÀ-ÿ'’\-]+){0,2})?$/i);
      if (npcAfter && npcAfter[1]) {
        label = cleanContextLabel(npcAfter[1]);
      } else if (npcBefore) {
        label = cleanContextLabel(npcBefore[1] || npcBefore[0]);
      } else {
        const objMatch = `${before} ${after}`.match(/\b(fresque|stèle|statue|coffre|indice|livre|parchemin|autel|portail|zaap|donjon|grotte|entrée|passage|échelle|trappe|caisse|tonneau|cadavre|pierre|cristal|totem|nid|fleur|arbre|fontaine|puits|levier)\b/i);
        if (objMatch) {
          label = objMatch[1].charAt(0).toUpperCase() + objMatch[1].slice(1).toLowerCase();
        }
      }
    }

    coords.push(label ? { x, y, label } : { x, y });
  }
  return coords;
}

function extractDialogs(text) {
  const dialogs = [];
  const seen = new Set();
  const re = /«\s*([^»]{3,160})\s*»/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const d = m[1].replace(/\s+/g, ' ').trim();
    if (d && !seen.has(d)) {
      seen.add(d);
      dialogs.push(d);
    }
  }
  return dialogs;
}

function inferStepKind(text) {
  const low = text
    .toLowerCase()
    .replace(/(^|[.!?]\s+)une fois [^,.]{0,70}?(terminée?s?|gagnée?s?|finie?s?|vaincue?s?)\s*,?/g, '$1')
    .replace(/sur la page du donjon[^.]*/g, '');
  if (/\bun combat\b[^.]{0,40}\bse lance|\b(combattre|combattez)\b/.test(low)) return 'fight';
  if (/\b(donjon|gardien du donjon|boss|clefs?\s+du\s+donjon|trousseau)\b/.test(low)) return 'dungeon';
  if (/\b(combat|vagues?|vaincre|attaquer|affronter|battre|se lance seul|s'effectue seul|s’effectue seul|monstres?\s+de\s+la\s+zone|dropent|dropper|droper)\b/.test(low)) return 'fight';
  if (/\b(craft|fabriquer|forger|atelier|recette)\b/.test(low)) return 'craft';
  if (/\b(cliquer|cliquez|examiner|examinez|inspecter|inspectez|fresque|stèle|statue|coffre|fouiller|fouillez|utiliser|utilisez|activer|activez|interagir|en surbrillance)\b/.test(low)) return 'interact';
  if (/\b(escorter|accompagner|vous suit)\b/.test(low)) return 'escort';
  if (/\b(donner|donnez|ramener|ramenez|rapporter|rapportez|apporter|apportez|acheter|achetez|préparer)\b/.test(low)) return 'bring_item';
  if (/\b(parler|parlez|reparler|reparlez|discuter|discutez|interroger|interrogez|demander|demandez|voir|lance\s+en|auprès\s+de|auprès\s+d['’])\b/.test(low)) return 'talk';
  if (/\b(direction|rendez-vous|rejoignez|allez|retournez|entrez|pénétrez|descendez|montez|zaap)\b/.test(low)) return 'travel';
  return 'other';
}

function isSpellOrCombatBreakdown(text) {
  // Matches monster spell breakdowns like "Cri sauvage : Se boost..." or "Crokalcrolak est votre allié dans ce combat."
  if (/^[A-ZÉÈÊÀÂÎÔÙÇ][^:.!?]{2,48}\s*:\s*(Frappe|Se boost|Se donne|Se soigne|Met un|Pose un|Invoque|Retire|Attire|Pousse|Repousse|Inflige|Tape|Vole|Échange|Téléporte|Donne|Applique|Boost|Débuff|Lance|Se lance|Enlève)/i.test(text)) {
    return true;
  }
  if (/^(Vague \d|Tour \d|En mêlée|À distance|Attention :|Astuce :|Note :)/i.test(text) && !/\[\s*-?\d/.test(text)) {
    return true;
  }
  if (/(est votre allié dans ce combat|vous accompagne dans ce combat|vous aide dans ce combat|se lance seul|s['’]effectue seul|s['’]effectue à plusieurs|peut se faire à plusieurs)/i.test(text) && text.length < 180 && !/\[\s*-?\d/.test(text)) {
    return true;
  }
  return false;
}

// « Nom du sort : Frappe… / Dommages… » n'est pas une étape.
function isSpellLine(text) {
  return /^[A-ZÉÈÊÀÂÎÔÙÇ][^:.!?]{2,48}\s*:\s/.test(text) && !/\[\s*-?\d/.test(text)
    && /(Frappe du|Dommages?\b|\bPO\b|\bPA\b|\bPM\b|pendant \d+ tours?)/i.test(text);
}

// Intertitre ou annonce de plan : rien à faire, donc rien à valider.
function isHeading(text) {
  if (/\[\s*-?\d|«/.test(text)) return false;
  if (/^Il faut (maintenant )?effectuer (deux|trois|quatre|plusieurs) tâches/i.test(text)) return text.length < 260;
  return text.length <= 140 && /:\s*$/.test(text);
}

function isNoiseParagraph(text) {
  const low = text.toLowerCase();
  if (text.length < 6) return true;
  if (/^(mis en ligne le|dernière mise à jour|signaler un problème|pour retourner à la liste|retour à la liste|liste des quêtes|vous pouvez maintenant|partager sur|suivez-nous|rejoignez notre|n['’]hésitez pas à)/i.test(low)) {
    return true;
  }
  if (low.includes('signaler un problème') && text.length < 80) return true;
  if (low.includes('mise à jour le') && text.length < 110) return true;
  return false;
}

function isFooterBoundary(text) {
  const low = text.toLowerCase();
  return (
    low.startsWith('signaler un problème') ||
    low.startsWith('pour retourner à la liste') ||
    low.startsWith('retour à la liste des quêtes') ||
    low.includes('vous avez aimé ce guide') ||
    low.includes('soutenir le site')
  );
}

function makeShortTitle(detail, coords) {
  // Pick the first crisp sentence (up to ~115 chars) for a punchy step title
  const cleaned = detail.replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  if (firstSentence.length <= 260) return firstSentence;
  const head = firstSentence.slice(0, 240);
  const comma = head.lastIndexOf(', ');
  return `${comma > 100 ? head.slice(0, comma) : head.replace(/\s+\S*$/, '')}…`;
}

function parseDplnQuestHtml(html, url, slug) {
  // Isolate main content area
  let body = html;
  const startIdx = body.search(/id=["']wsite-content["']/i);
  if (startIdx >= 0) body = body.slice(startIdx);
  const endIdx = body.search(/id=["']footer-wrap["']|<footer\b/i);
  if (endIdx >= 0) body = body.slice(0, endIdx);

  // Page title from <h2> or <title>
  const h2Match = body.match(/<h2[^>]*class="[^"]*wsite-content-title[^"]*"[^>]*>([\s\S]*?)<\/h2>/i);
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const title = decodeHtml((h2Match ? h2Match[1] : titleMatch ? titleMatch[1] : slug).replace(/<[^>]+>/g, ''))
    .replace(/\s*[-|–]\s*Dofus pour les Noobs.*$/i, '')
    .trim();

  // Walk paragraphs AND images in exact document order
  const tokenRe = /<div class="paragraph"[^>]*>([\s\S]*?)<\/div>|<img([^>]+)>/gi;
  const rawTokens = [];
  let m;
  while ((m = tokenRe.exec(body)) !== null) {
    if (m[2]) {
      const attrs = m[2];
      const srcM = attrs.match(/src=["']([^"']+)["']/i);
      const altM = attrs.match(/alt=["']([^"']*)["']/i);
      const src = srcM ? srcM[1].trim() : '';
      const alt = altM ? decodeHtml(altM[1]).trim() : '';
      if (!src || isIgnoredImage(src, alt)) continue;
      const fullUrl = src.startsWith('http') ? src : `${DPLN_BASE}${src.startsWith('/') ? '' : '/'}${src}`;
      rawTokens.push({ type: 'img', url: fullUrl, alt });
    } else if (m[1]) {
      const rawHtml = m[1]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/li>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<[^>]+>/g, ' ');
      const text = decodeHtml(rawHtml)
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n');
      if (text.length > 0) {
        rawTokens.push({ type: 'txt', text });
      }
    }
  }

  let startPos = undefined;
  let prereqsText = undefined;
  let rewardsText = undefined;
  const prepLines = [];
  const steps = [];
  let inPrepHeader = false;
  let passedIntro = false;
  // La progression enregistrée désigne les étapes par leur numéro : il ne bouge pas quand une ligne est écartée.
  let ordinal = 0;
  let heading = '';

  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];

    if (tok.type === 'img') {
      // Skip leading banner image before any step has started
      if (steps.length === 0) continue;
      const prevStep = steps[steps.length - 1];
      if (!prevStep.images.some((im) => im.url === tok.url)) {
        prevStep.images.push({ url: tok.url, alt: tok.alt || prevStep.title });
      }
      continue;
    }

    const txt = tok.text.trim();
    if (!txt) continue;
    if (isFooterBoundary(txt)) break;

    const flat = txt.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();

    // Detect DPLN top metadata summary block (Prérequis / Position de lancement / Récompenses / À prévoir)
    if (
      !passedIntro &&
      steps.length === 0 &&
      /(?:^|\n)\s*(Pr[ée]requis|Position de lancement|R[ée]compenses|[ÀA]\s+(?:savoir\/)?pr[ée]voir)\s*:/i.test(txt)
    ) {
      inPrepHeader = true;
      const lines = txt.split('\n');
      let section = '';
      for (const line of lines) {
        if (/^pr[ée]requis\s*:/i.test(line)) {
          section = 'prereq';
          prereqsText = line.replace(/^pr[ée]requis\s*:\s*/i, '').trim();
        } else if (/^position de lancement\s*:/i.test(line)) {
          section = 'pos';
          const c = extractCoordsWithContext(line);
          if (c[0]) startPos = c[0];
        } else if (/^r[ée]compenses\s*:/i.test(line)) {
          section = 'reward';
          rewardsText = line.replace(/^r[ée]compenses\s*:\s*/i, '').trim();
        } else if (/^[àa]\s+(?:savoir\/)?pr[ée]voir\s*:/i.test(line)) {
          section = 'prep';
          const rest = line.replace(/^[àa]\s+(?:savoir\/)?pr[ée]voir\s*:\s*/i, '').trim();
          if (rest) prepLines.push(rest);
        } else if (section === 'prep') {
          const cleanLine = line.replace(/^[-•*]\s*/, '').trim();
          if (cleanLine) prepLines.push(cleanLine);
        } else if (section === 'prereq') {
          prereqsText = prereqsText ? `${prereqsText} ${line}` : line;
        } else if (section === 'reward') {
          rewardsText = rewardsText ? `${rewardsText} ${line}` : line;
        }
      }
      continue;
    }

    // Continuation bullet columns of "À prévoir" (some older DPLN pages split prep items into 2-3 side-by-side paragraph columns)
    if (inPrepHeader && steps.length === 0 && /^[-•*]\s*\d+\s*x\s+/i.test(txt)) {
      for (const line of txt.split('\n')) {
        const cleanLine = line.replace(/^[-•*]\s*/, '').trim();
        if (cleanLine) prepLines.push(cleanLine);
      }
      continue;
    }

    if (isNoiseParagraph(flat)) continue;

    inPrepHeader = false;
    passedIntro = true;

    // Roll monster spell breakdowns & combat notes into the active combat step instead of creating fake steps
    if (steps.length > 0 && (isSpellOrCombatBreakdown(flat) || isSpellLine(flat))) {
      const prev = steps[steps.length - 1];
      prev.isCombat = true;
      if (!isSpellOrCombatBreakdown(flat)) ordinal++;
      if (prev.combatNotes.length < 8) {
        prev.combatNotes.push(flat);
      }
      continue;
    }

    // Merge tiny orphan lines (< 35 chars without coords) into previous step
    if (steps.length > 0 && flat.length < 36 && !/\[\s*-?\d/.test(flat)) {
      steps[steps.length - 1].detail += ` ${flat}`;
      continue;
    }

    ordinal++;
    if (isHeading(flat)) {
      heading = flat.replace(/\s*[:.]\s*$/, '');
      continue;
    }

    const coords = extractCoordsWithContext(flat);
    const dialogs = extractDialogs(flat);
    const kind = inferStepKind(flat);
    const isCombat = kind === 'fight' || kind === 'dungeon';

    steps.push({
      index: ordinal,
      section: heading || undefined,
      title: makeShortTitle(flat, coords),
      detail: flat,
      coords,
      dialogs,
      combatNotes: [],
      images: [],
      isCombat,
      kind,
    });
    heading = '';
  }

  // If the first step had no coords but header had startPos, attach startPos
  if (steps.length > 0 && steps[0].coords.length === 0 && startPos) {
    steps[0].coords.push(startPos);
  }

  const totalImages = steps.reduce((acc, s) => acc + s.images.length, 0);

  return {
    url,
    slug,
    title: title || slug,
    startPos,
    prereqsText,
    rewardsText,
    prepLines,
    steps,
    totalImages,
  };
}

async function fetchDplnQuestGuide(questName, dplnSlug, cacheDir) {
  const key = `${normalizeQuestName(questName)}|${normalizeDplnSlug(dplnSlug || '')}`;
  if (!key || key === '|') return null;

  const mem = guideMemory.get(key);
  if (mem && Date.now() - mem.fetchedAt < CACHE_TTL_MS) {
    return mem.data;
  }

  // Check per-quest disk cache
  const safeFileKey = key.replace(/[^a-z0-9_-]/gi, '_').slice(0, 96);
  const diskPath = cacheDir ? path.join(cacheDir, 'dpln-quests', `${safeFileKey}.v2.json`) : null;
  if (diskPath) {
    try {
      if (fs.existsSync(diskPath)) {
        const parsed = JSON.parse(fs.readFileSync(diskPath, 'utf8'));
        if (parsed && Date.now() - Number(parsed.fetchedAt || 0) < CACHE_TTL_MS) {
          guideMemory.set(key, parsed);
          return parsed.data;
        }
      }
    } catch {
      // ignore
    }
  }

  try {
    const entries = await getSitemapEntries(cacheDir);
    const entry = resolveDplnEntry(entries, questName, dplnSlug);
    if (!entry) {
      guideMemory.set(key, { fetchedAt: Date.now(), data: null });
      return null;
    }

    const html = await httpGetText(entry.url);
    const parsed = parseDplnQuestHtml(html, entry.url, entry.slug);
    if (!parsed || parsed.steps.length === 0) {
      guideMemory.set(key, { fetchedAt: Date.now(), data: null });
      return null;
    }

    const record = { fetchedAt: Date.now(), data: parsed };
    guideMemory.set(key, record);

    if (diskPath) {
      try {
        fs.mkdirSync(path.dirname(diskPath), { recursive: true });
        fs.writeFileSync(diskPath, JSON.stringify(record), 'utf8');
      } catch {
        // ignore disk write issues
      }
    }

    return parsed;
  } catch {
    return null;
  }
}

const plainText = (html) => decodeHtml(
  String(html).replace(/<br\s*\/?>|<\/(li|p)>/gi, '\n').replace(/<[^>]+>/g, ' ')
).replace(/&deg;/g, '°').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&[lr]dquo;/g, '"').replace(/[\u200b\ufeff]/g, '')
  .split('\n').map((l) => l.replace(/\s+/g, ' ').replace(/\s+([.,)])/g, '$1').trim()).filter(Boolean).join('\n');

/** Rôle d'un titre : ce qui parle du combat est gardé, monstres, salles et expéditions de guilde sont écartés. */
function dungeonSectionKind(title) {
  const t = normalizeQuestName(title);
  if (/score-\d+/.test(t)) return null;
  if (/^tactique-pour-le-succes/.test(t)) return 'success';
  if (/expedition|^conseils$|^sorts$|^sorts-du-boss-et-des-monstres|recompense|familier|bouclier/.test(t)) return null;
  if (/sorts?-du-boss/.test(t)) return 'spells';
  if (/principe-du-combat|vulnerable|mecanique|fonctionnement|etats?-/.test(t)) return 'principle';
  if (/strategie|conseils|tactiques-pour-ce-combat/.test(t)) return 'strategy';
  if (/^(presentation-du-)?boss$/.test(t)) return 'boss';
  return null;
}

/**
 * Mécanique, stratégie et tactique de chaque succès d'une page de donjon.
 * @returns {{url:string, access?:string, sections:{kind:string,title:string,lines:string[]}[]}|null}
 */
function parseDplnDungeonHtml(html, url) {
  let body = String(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  const start = body.search(/id=["']wsite-content["']/i);
  if (start >= 0) body = body.slice(start);

  const sections = [];
  let access;
  let current = null;
  const open = (raw, allowed = true) => {
    const title = raw.replace(/\n/g, ' ').replace(/^[IVX]+\s*-\s*/, '').replace(/\s*:$/, '');
    const kind = allowed ? dungeonSectionKind(title) : null;
    current = kind ? { kind, title: title.replace(/^Tactique pour le succès\s*/i, 'Succès '), lines: [] } : null;
    if (current) sections.push(current);
  };
  let guild = false; // une expédition a ses propres monstres, sorts et conseils
  for (const m of body.matchAll(/<h([234])[^>]*>([\s\S]*?)<\/h\1>|<div class="paragraph"[^>]*>([\s\S]*?)<\/div>/gi)) {
    const text = plainText(m[2] ?? m[3]);
    if (!text) continue;
    if (isFooterBoundary(text)) break;
    if (m[1]) {
      if (/exp[ée]dition/i.test(text)) guild = true;
      else if (m[1] !== '4') guild = false;
      open(text, !guild);
      continue;
    }
    access ??= /(?:position du donjon|entrée du donjon)\s*:?\s*([^\n]+)/i.exec(text)?.[1]?.trim();
    // Les vieilles pages collent l'expédition au paragraphe du boss, sans titre.
    if (current && /cette expédition/i.test(text)) current = null;
    if (guild || /^(quêtes liées|recette de la clef|informations complémentaires)/i.test(text)) continue;
    for (const line of text.split('\n')) {
      // Certaines pages gardent leurs titres dans le texte (« Stratégie globale du donjon : »).
      if (line.length < 70 && /:$/.test(line) && (dungeonSectionKind(line.replace(/\s*:$/, '')) || /^tactique pour/i.test(line))) open(line);
      else current?.lines.push(line);
    }
  }
  const kept = sections.filter((s) => s.lines.join('').length > 30);
  return kept.length ? { url, ...(access && { access }), sections: kept } : null;
}

async function fetchDplnDungeonGuide(page, cacheDir) {
  const slug = String(page || '');
  if (!/^[a-z0-9-]{3,120}$/i.test(slug)) return null;
  const file = cacheDir ? path.join(cacheDir, 'dpln-dungeons', `${slug}.v1.json`) : null;
  let old = null;
  try {
    old = file && JSON.parse(fs.readFileSync(file, 'utf8'));
    if (old && Date.now() - old.fetchedAt < CACHE_TTL_MS) return old.data;
  } catch {
    // pas encore enregistré
  }
  try {
    const url = `${DPLN_BASE}/${slug}.html`;
    const data = parseDplnDungeonHtml(await httpGetText(url), url);
    if (data && file) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ fetchedAt: Date.now(), data }), 'utf8');
    }
    return data;
  } catch {
    return old?.data || null; // hors ligne : la dernière version lue
  }
}

module.exports = {
  fetchDplnQuestGuide,
  fetchDplnDungeonGuide,
  parseDplnDungeonHtml,
  parseDplnQuestHtml,
  normalizeDplnSlug,
  normalizeQuestName,
};
