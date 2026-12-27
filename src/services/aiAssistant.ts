import { AiModel, AppSettings, CharacterProfile, ChatMessage, Coord, DofusRoadmap, LiveQuestDetail } from '../types/dofus';
import { getClassById } from '../data/classes';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { findNearestZaap } from '../data/zaaps';

export interface AiContext {
  profile: CharacterProfile;
  activeRoadmap?: DofusRoadmap;
  activeQuest?: LiveQuestDetail | null;
}

export const CHATGPT_USAGE_URL = 'https://chatgpt.com/settings/usage';

export const PROVIDER_LABELS: Record<AppSettings['aiProvider'], string> = {
  local: 'Local intégré',
  chatgpt: 'ChatGPT',
  openai: 'OpenAI',
  gemini: 'Gemini',
  ollama: 'Ollama',
};

/** Modèle proposé quand aucun n'est choisi : ChatGPT donne déjà sa liste dans l'ordre conseillé. */
export function pickModel(provider: AppSettings['aiProvider'], models: AiModel[]): string {
  const wanted = provider === 'gemini' ? /flash/i : provider === 'openai' ? /mini/i : null;
  return (wanted && models.find((m) => wanted.test(m.id))?.id) || models[0]?.id || '';
}

const plain = (text: string) => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function withZaap(coord?: Coord): string {
  if (!coord) return '';
  const { zaap } = findNearestZaap(coord.x, coord.y);
  return ` — position [${coord.x},${coord.y}], Zaap le plus proche : ${zaap.name} [${zaap.x},${zaap.y}]`;
}

/** Garde des lignes entières dans la limite donnée. */
function fit(lines: string[], limit: number): string {
  const kept: string[] = [];
  let size = 0;
  for (const line of lines) {
    size += line.length + 1;
    if (size > limit) {
      kept.push('(suite non transmise)');
      break;
    }
    kept.push(line);
  }
  return kept.join('\n');
}

function questData(quest: LiveQuestDetail): string {
  const lines = [`Quête ouverte : « ${quest.name} » (niveau ${quest.levelMin}).`];
  quest.steps.forEach((step, index) => {
    lines.push(`Étape ${index + 1} : ${plain(step.name)}`);
    step.objectives.forEach((objective) => {
      const position = typeof objective.posX === 'number' && typeof objective.posY === 'number' ? { x: objective.posX, y: objective.posY } : undefined;
      const items = objective.items?.map((i) => `${i.qty}× ${i.name}`).join(', ');
      lines.push(
        `- ${plain(objective.text)}${objective.npcName ? ` (PNJ : ${objective.npcName})` : ''}${items ? ` (objets : ${items})` : ''}${withZaap(position)}`
      );
    });
  });
  return fit(lines, 9000);
}

function roadmapData(roadmap: DofusRoadmap): string {
  const lines = [
    `Guide suivi : ${roadmap.name} (niveau ${roadmap.level}). ${roadmap.bonusText}`,
    ...roadmap.prerequisites.map((p) => `Prérequis : ${p}`),
    ...roadmap.globalOptimizationTips.slice(0, 4).map((t) => `Conseil : ${t}`),
  ];
  roadmap.phases.forEach((phase) => {
    lines.push(`Phase : ${phase.title}`);
    phase.quests.forEach((quest) => lines.push(`- ${quest.name} (niv. ${quest.level}, ${quest.zone})${withZaap(quest.steps[0]?.coords?.[0])}`));
  });
  return fit(lines, 6000);
}

export function buildSystemPrompt(ctx: AiContext): string {
  const cls = getClassById(ctx.profile.classId);
  const data = [ctx.activeQuest ? questData(ctx.activeQuest) : '', ctx.activeRoadmap ? roadmapData(ctx.activeRoadmap) : ''].filter(Boolean).join('\n\n');

  return `Tu es l'Oracle DODEX, l'assistant intégré à DODEX, une application compagnon pour Dofus 3 Unity.
Tu réponds en français, de façon claire et concise, avec des puces.

Personnage : ${ctx.profile.name} (${cls.name}, niveau ${ctx.profile.level}, serveur ${ctx.profile.server}), ${ctx.profile.completedQuestIds.length} quêtes cochées.

Données de DODEX :
${data || 'Aucune quête ni aucun guide ouvert.'}

Règles :
1. N'invente jamais de coordonnées, de PNJ, d'objets ni d'étapes. Écris des coordonnées seulement si elles figurent dans les données ci-dessus ou dans la question.
2. Si une information manque ou si tu n'es pas sûr, dis-le et propose d'ouvrir la quête dans « Guides & Quêtes » pour que DODEX te la transmette.
3. Écris les coordonnées au format [x,y] : DODEX les rend cliquables.
4. Adapte les conseils de combat à la classe ${cls.name}.`;
}

/** Réponse préparée à l'avance, ou `null` si le moteur local ne connaît pas le sujet. */
function localAnswer(question: string, ctx: AiContext): string | null {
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

  // Check if asking about any specific Dofus in our roadmaps
  const matchedRoadmap = DOFUS_ROADMAPS.find(
    (r) => q.includes(r.name.toLowerCase().replace('dofus ', '')) || q.includes(r.id.replace('dofus-', ''))
  );
  if (matchedRoadmap) {
    const firstQuest = matchedRoadmap.phases[0]?.quests[0];
    const firstCoord = firstQuest?.steps[0]?.coords?.[0];
    const coordStr = firstCoord ? ` en [${firstCoord.x},${firstCoord.y}]` : '';
    return `🥚 **Guide Rapide — ${matchedRoadmap.name}** (Niv. ${matchedRoadmap.level} • ${matchedRoadmap.estimatedHours})\n\n• **Bonus** : ${matchedRoadmap.bonusText}\n• **Départ conseillé** : *${firstQuest?.name || 'Première quête'}*${coordStr}\n• **Prérequis clés** :\n${matchedRoadmap.prerequisites.map((p) => `  - ${p}`).join('\n')}\n• **Conseil Pro** : ${matchedRoadmap.globalOptimizationTips[0] || 'Suis les phases dans l\'ordre du guide pour limiter les allers-retours.'}`;
  }

  // Active quest help
  if (ctx.activeQuest && (q.includes('étape') || q.includes('bloqué') || q.includes('aide') || q.includes('combat') || q.includes('quête'))) {
    const firstStep = ctx.activeQuest.steps[0];
    const firstPos = firstStep?.objectives.find((o) => typeof o.posX === 'number' && typeof o.posY === 'number');
    const posStr = firstPos ? `[${firstPos.posX},${firstPos.posY}]` : 'non indiquée pour cette quête';
    const nearest = firstPos ? findNearestZaap(firstPos.posX!, firstPos.posY!) : null;
    return `📜 **Aide sur « ${ctx.activeQuest.name} »** (Niv. ${ctx.activeQuest.levelMin})\n\n• **Étapes totales** : ${ctx.activeQuest.steps.length}\n• **Prochaine position clé** : ${posStr}${nearest ? ` (Zaap proche : **${nearest.zaap.name}** [${nearest.zaap.x},${nearest.zaap.y}])` : ''}\n• **Conseil ${cls.name}** : Profite de tes points forts (${cls.roles.join(', ')}) et coche chaque objectif dans le guide pour garder ta progression synchronisée sur **${ctx.profile.name}**.\n• **Besoin d'une analyse IA cloud encore plus poussée ?** Connecte ton abonnement **ChatGPT** (ou une clé, ou Ollama) dans **Paramètres → Oracle IA**.`;
  }

  // Optimization / route advice
  if (q.includes('ordre') || q.includes('commencer') || q.includes('opti') || q.includes('parallèle') || q.includes('route')) {
    const order = [...DOFUS_ROADMAPS].sort((a, b) => a.level - b.level).map((r) => `• Niv. ${r.level} — **${r.name}**`);
    return `⚡ **Les Dofus par niveau, pour ${ctx.profile.name} (${cls.name} niv. ${ctx.profile.level})**\n\n${order.join('\n')}\n\nOuvre un guide dans **Guides & Quêtes** pour ses quêtes et leurs positions.`;
  }

  return null;
}

function localHelp(ctx: AiContext): string {
  const cls = getClassById(ctx.profile.classId);
  return `✨ **Oracle DODEX — Prêt à t'aider, ${ctx.profile.name} (${cls.name} niv. ${ctx.profile.level}) !**\n\nJe fonctionne en **mode local intégré** (sans compte). Tu peux me demander :\n• *« Guide Dofus Vulbis »*\n• *« Quel ordre optimal pour faire tous les Dofus ? »*\n• *« Quel est le Zaap le plus proche de [-83,-15] ? »*\n• *« Guide rapide Dofus Émeraude / Pourpre / Turquoise / Ivoire / Ocre »*\n\nPour des réponses libres, connecte **ChatGPT**, **Gemini**, **OpenAI** ou **Ollama** dans **Paramètres → Oracle IA**.`;
}

export interface AiAnswer {
  content: string;
  provider: string;
  failed?: boolean;
  code?: string;
}

export async function askDofusAI(
  question: string,
  history: ChatMessage[],
  settings: AppSettings,
  ctx: AiContext,
  options: { signal?: AbortSignal; onDelta?: (text: string) => void } = {}
): Promise<AiAnswer> {
  const provider = settings.aiProvider;
  if (provider === 'local') return { content: localAnswer(question, ctx) ?? localHelp(ctx), provider: 'Moteur Krosmoz Local' };

  const label = PROVIDER_LABELS[provider];
  const failure = (message: string, code: string, partial = ''): AiAnswer => {
    if (code === 'cancelled') return { content: `${partial}\n\n*Réponse arrêtée.*`.trim(), provider: label, failed: true, code };
    const fallback = partial ? null : localAnswer(question, ctx);
    return {
      content: [partial, `⚠️ ${message}`, fallback && `**En attendant, le moteur local :**\n\n${fallback}`].filter(Boolean).join('\n\n'),
      provider: label,
      failed: true,
      code,
    };
  };

  const ai = window.krosmoAPI?.ai;
  if (!ai) return failure('Ce fournisseur fonctionne dans l’application de bureau DODEX.', 'unavailable');

  let model = settings.aiModel;
  if (!model) {
    const list = await ai.models({ provider, ollamaUrl: settings.ollamaUrl });
    if (!list.ok) return failure(list.error, list.code);
    model = pickModel(provider, list.data);
  }
  if (options.signal?.aborted) return failure('', 'cancelled');

  const previous = history
    .filter((m) => m.id !== 'welcome' && !m.failed)
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content }));
  const requestId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let received = '';
  const stopListening = ai.onDelta((delta) => {
    if (delta.requestId !== requestId) return;
    received += delta.text;
    options.onDelta?.(delta.text);
  });
  const stop = () => ai.cancel(requestId);
  options.signal?.addEventListener('abort', stop);
  try {
    const res = await ai.chat({
      requestId,
      provider,
      model,
      instructions: buildSystemPrompt(ctx),
      messages: [...previous, { role: 'user', content: question }],
      ollamaUrl: settings.ollamaUrl,
    });
    if (!res.ok) return failure(res.error, res.code, res.partial || received);
    return { content: res.data.text || 'Réponse vide.', provider: `${label} (${res.data.model})` };
  } finally {
    stopListening();
    options.signal?.removeEventListener('abort', stop);
  }
}
