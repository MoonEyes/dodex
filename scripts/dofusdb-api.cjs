// Lecture complète et polie de DofusDB, partagée par les scripts qui régénèrent les données embarquées.
const API = 'https://api.dofusdb.fr';
async function getPage(url) {
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (attempt === 3) throw new Error(`HTTP ${res.status} : ${url}`);
    await new Promise((r) => setTimeout(r, attempt * 600));
  }
}

async function all(resource, fields) {
  const select = fields.map((f) => `$select[]=${f}`).join('&');
  // Une fiche cassée fait échouer toute sa page : on divise jusqu'à l'isoler
  const page = async (skip, limit = 50) => {
    try {
      return await getPage(`${API}/${resource}?$limit=${limit}&$skip=${skip}&$sort[id]=1&${select}`);
    } catch (error) {
      if (limit === 1) {
        console.warn(`Fiche ignorée, position ${skip} : ${error.message}`);
        broken += 1;
        return { data: [] };
      }
      const half = Math.floor(limit / 2);
      const parts = [await page(skip, half), await page(skip + half, limit - half)];
      return { total: parts[0].total ?? parts[1].total, data: parts.flatMap((p) => p.data) };
    }
  };
  let broken = 0;
  const first = await page(0);
  const rows = [...first.data];
  const offsets = [];
  for (let skip = 50; skip < first.total; skip += 50) offsets.push(skip);
  // Cinq pages à la fois : assez rapide sans peser sur l'API communautaire
  while (offsets.length) rows.push(...(await Promise.all(offsets.splice(0, 5).map((skip) => page(skip)))).flatMap((p) => p.data));
  if (new Set(rows.map((r) => r.id)).size !== first.total - broken || broken > 5) throw new Error(`${resource} : ${new Set(rows.map((r) => r.id)).size} fiches sur ${first.total}, ${broken} cassées`);
  return rows;
}

// Seules les conditions simples reliées par « et » prouvent qu'une quête préalable est terminée
function requiredQuests(criterion) {
  if (typeof criterion !== 'string' || /[|()]/.test(criterion)) return [];
  return criterion.split('&').map((c) => /^Qf=(\d+)$/.exec(c.trim())).filter(Boolean).map((m) => Number(m[1]));
}

module.exports = { all, requiredQuests };
