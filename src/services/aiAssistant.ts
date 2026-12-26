import { AppSettings, CharacterProfile, ChatMessage, DofusRoadmap, LiveQuestDetail } from '../types/dofus';
import { getClassById } from '../data/classes';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { findNearestZaap } from '../data/zaaps';

export interface AiContext {
  profile: CharacterProfile;
  activeRoadmap?: DofusRoadmap;
  activeQuest?: LiveQuestDetail | null;
}

function buildSystemPrompt(ctx: AiContext): string {
  const cls = getClassById(ctx.profile.classId);
  const completedCount = ctx.profile.completedQuestIds.length;
  const roadmapInfo = ctx.activeRoadmap
    ? `Guide Dofus actif : ${ctx.activeRoadmap.name} (Niv. ${ctx.activeRoadmap.level}) — ${ctx.activeRoadmap.bonusText}.`
    : 'Aucun guide Dofus sélectionné.';
  const questInfo = ctx.activeQuest
    ? `Quête actuellement ouverte : "${ctx.activeQuest.name}" (ID #${ctx.activeQuest.id}, Niv. ${ctx.activeQuest.levelMin}) avec ${ctx.activeQuest.steps.length} étapes.`
    : '';

  return `Tu es l'Oracle DODEX, l'assistant IA intégré dans DODEX (un overlay compagnon pour Dofus 3 Unity).
Tu réponds en français clair, structuré, concis et ultra-optimisé pour les joueurs de Dofus 3 Unity.
Contexte du personnage actif :
- Nom : ${ctx.profile.name} (${cls.name}, Niveau ${ctx.profile.level}, Serveur ${ctx.profile.server})
- Quêtes complétées dans le profil : ${completedCount}
- ${roadmapInfo}
- ${questInfo}

Règles importantes :
1. Quand tu donnes une position sur la carte, écris TOUJOURS les coordonnées au format exact [x,y] (ex: [-83,-15], [-6,-3], [5,-18]) car l'overlay les transforme automatiquement en boutons cliquables d'auto-travel !
2. Donne toujours le Zaap le plus proche et des conseils adaptés à la classe ${cls.name}.
3. Sois concis, utilise des puces claires, et mets en avant les optimisations (quêtes à faire en parallèle, ressources à acheter avant, pièges de combats tactiques).`;
}

function runLocalDofusEngine(question: string, ctx: AiContext): string {
  const q = question.toLowerCase();
  const cls = getClassById(ctx.profile.classId);

  // Check if user asked for nearest Zaap to coords [x,y]
  const coordMatch = question.match(/\[?\s*(-?\d+)\s*[,; ]\s*(-?\d+)\s*\]?/);
  if (coordMatch && (q.includes('zaap') || q.includes('aller') || q.includes('trajet') || q.includes('proche'))) {
    const x = Number(coordMatch[1]);
    const y = Number(coordMatch[2]);
    const { zaap, distance } = findNearestZaap(x, y);
    return `🧭 **Itinéraire optimisé vers [${x},${y}]**\n\n• **Zaap le plus proche** : **${zaap.name}** (${zaap.region}) en [${zaap.x},${zaap.y}]\n• **Distance estimée** : ~${distance} maps\n• **Astuce** : Clique directement sur [${zaap.x},${zaap.y}] ou sur la destination [${x},${y}] ci-dessus pour lancer l'autopilotage immédiatement !`;
  }

  // Vulbis specific advice
  if (q.includes('vulbis') || q.includes('parangon') || q.includes('crocabulia') || q.includes('songes')) {
    return `🔥 **Optimisation Dofus Vulbis pour ${ctx.profile.name} (${cls.name} niv. ${ctx.profile.level})**\n\n1. **Archipel des Écailles (Crocuzko)** : Commence au Zaap [-83,-15] et accepte toutes les quêtes locales en parallèle pour tout boucler en 1 circuit.\n2. **Parangon de Puissance** : Lance *La mère des Dragoeufs* en [-3,24] AVANT de faire tes donjons 200 (Dantinéa, Merkator, Meno, Chalœil, ou tes donjons Ébène/Ivoire). Maximise ta Prospection et les challenges !\n3. **Combats tactiques & Songes** : En **${cls.name}**, privilégie un Dofus **Dokoko** + **Émeraude** ou **Ivoire** pour tenir les combats solo de *La Nuit-qui-rugit* et *Le temps des secrets*.\n4. **Raccourcis rapides** : Zaap Dragoeufs via Plaine des Scarafeuilles [-1,24] → Presqu'île [-3,24] • Mériana en [-6,-3].`;
  }

  // Check if asking about any specific Dofus in our roadmaps
  const matchedRoadmap = DOFUS_ROADMAPS.find(
    (r) => q.includes(r.name.toLowerCase().replace('dofus ', '')) || q.includes(r.id.replace('dofus-', ''))
  );
  if (matchedRoadmap) {
    const firstQuest = matchedRoadmap.phases[0]?.quests[0];
    const firstCoord = firstQuest?.steps[0]?.coords?.[0];
    const coordStr = firstCoord ? `[${firstCoord.x},${firstCoord.y}]` : '[-6,-3]';
    return `🥚 **Guide Rapide — ${matchedRoadmap.name}** (Niv. ${matchedRoadmap.level} • ${matchedRoadmap.estimatedHours})\n\n• **Bonus** : ${matchedRoadmap.bonusText}\n• **Départ conseillé** : *${firstQuest?.name || 'Première quête'}* en ${coordStr}\n• **Prérequis clés** :\n${matchedRoadmap.prerequisites.map((p) => `  - ${p}`).join('\n')}\n• **Conseil Pro** : ${matchedRoadmap.globalOptimizationTips[0] || 'Suis les phases dans l\'ordre du guide pour limiter les allers-retours.'}`;
  }

  // Active quest help
  if (ctx.activeQuest && (q.includes('étape') || q.includes('bloqué') || q.includes('aide') || q.includes('combat') || q.includes('quête'))) {
    const firstStep = ctx.activeQuest.steps[0];
    const firstPos = firstStep?.objectives.find((o) => typeof o.posX === 'number' && typeof o.posY === 'number');
    const posStr = firstPos ? `[${firstPos.posX},${firstPos.posY}]` : '[-6,-3]';
    const nearest = firstPos ? findNearestZaap(firstPos.posX!, firstPos.posY!) : null;
    return `📜 **Aide sur « ${ctx.activeQuest.name} »** (Niv. ${ctx.activeQuest.levelMin})\n\n• **Étapes totales** : ${ctx.activeQuest.steps.length}\n• **Prochaine position clé** : ${posStr}${nearest ? ` (Zaap proche : **${nearest.zaap.name}** [${nearest.zaap.x},${nearest.zaap.y}])` : ''}\n• **Conseil ${cls.name}** : Profite de tes points forts (${cls.roles.join(', ')}) et coche chaque objectif dans le guide pour garder ta progression synchronisée sur **${ctx.profile.name}**.\n• **Besoin d'une analyse IA cloud encore plus poussée ?** Configure une clé **Gemini / OpenAI** ou **Ollama local** dans ⚙️ *Personnalisation & IA* !`;
  }

  // Optimization / route advice
  if (q.includes('ordre') || q.includes('commencer') || q.includes('opti') || q.includes('parallèle') || q.includes('route')) {
    return `⚡ **Route Ultra-Optimisée Dofus 3 pour ${ctx.profile.name} (${cls.name} niv. ${ctx.profile.level})**\n\n1. **Niv. 20–60** : **Dofus Argenté** ([5,-18]) → **Dofus Cawotte** ([25,-4]) + lance *L'Éternelle Moisson* (Ocre) en [-55,15] dès le niv. 40 !\n2. **Niv. 80–110** : **Dokoko** ([35,12]) → **Dofus Émeraude** ([-6,-3]) → **Dofus des Veilleurs** ([-22,-24]) → **Dofus Pourpre** ([-42,-17]).\n3. **Niv. 150–180** : **Dofus Turquoise** ([-6,-3]) + monte ton alignement vers 100.\n4. **Niv. 180–200 (Combo Rentable)** : Lance **Vulbis** ([-83,-15] / [-3,24]) + **Abyssal** ([13,26]) + **Ébène** + **Ivoire** **EN PARALLÈLE** pour rentabiliser le drop du Parangon de Puissance sur tous tes donjons 200 !`;
  }

  return `✨ **Oracle DODEX — Prêt à t'aider, ${ctx.profile.name} (${cls.name} niv. ${ctx.profile.level}) !**\n\nJe fonctionne actuellement en **mode local intégré** (sans clé API). Tu peux me demander :\n• *« Comment optimiser le Dofus Vulbis ? »*\n• *« Quel ordre optimal pour faire tous les Dofus ? »*\n• *« Quel est le Zaap le plus proche de [-83,-15] ? »*\n• *« Guide rapide Dofus Émeraude / Pourpre / Turquoise / Ivoire / Ocre »*\n\n💡 *Astuce* : Tu peux aussi connecter **Gemini**, **OpenAI** ou **Ollama local** dans ⚙️ **Paramètres** pour des réponses IA génératives illimitées sur n'importe quelle quête, boss ou stuff !`;
}

export async function askDofusAI(
  question: string,
  history: ChatMessage[],
  settings: AppSettings,
  ctx: AiContext
): Promise<{ content: string; provider: string }> {
  if (settings.aiProvider === 'local') {
    return { content: runLocalDofusEngine(question, ctx), provider: 'Moteur Krosmoz Local' };
  }

  const systemPrompt = buildSystemPrompt(ctx);

  try {
    if (settings.aiProvider === 'gemini') {
      if (!settings.aiApiKeys.gemini.trim()) {
        return {
          content:
            '🔑 Aucune clé API Gemini configurée. Ajoute ta clé dans ⚙️ **Réglages → IA** ou bascule sur le **Moteur Local**.\n\n---\n' +
            runLocalDofusEngine(question, ctx),
          provider: 'Fallback Local',
        };
      }
      const model = settings.aiModel || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const contents = [
        ...history.slice(-6).map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: question }] },
      ];
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.aiApiKeys.gemini.trim() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Réponse vide.';
      return { content: text, provider: `Gemini (${model})` };
    }

    if (settings.aiProvider === 'openai') {
      if (!settings.aiApiKeys.openai.trim()) {
        return {
          content:
            '🔑 Aucune clé API OpenAI configurée. Ajoute ta clé dans ⚙️ **Réglages → IA**.\n\n---\n' +
            runLocalDofusEngine(question, ctx),
          provider: 'Fallback Local',
        };
      }
      const model = settings.aiModel || 'gpt-4o-mini';
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.aiApiKeys.openai.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
            { role: 'user', content: question },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content || 'Réponse vide.';
      return { content: text, provider: `OpenAI (${model})` };
    }

    if (settings.aiProvider === 'ollama') {
      const baseUrl = (settings.ollamaUrl || 'http://localhost:11434').replace(/\/$/, '');
      const model = settings.aiModel || 'llama3.1';
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
            { role: 'user', content: question },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const data = await res.json();
      const text = data.message?.content || 'Réponse vide.';
      return { content: text, provider: `Ollama (${model})` };
    }
  } catch (err: any) {
    return {
      content:
        `⚠️ Impossible de joindre le fournisseur IA (${err?.message || 'erreur réseau'}). Bascule automatique sur le moteur local :\n\n` +
        runLocalDofusEngine(question, ctx),
      provider: 'Fallback Local',
    };
  }

  return { content: runLocalDofusEngine(question, ctx), provider: 'Moteur Krosmoz Local' };
}
