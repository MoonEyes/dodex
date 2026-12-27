import { AiModel, AppSettings, CharacterProfile, ChatMessage, DofusRoadmap, LiveQuestDetail } from '../types/dofus';
import { getClassById } from '../data/classes';
import { Fact, factsText, gatherFacts, markUnknownCoords } from './oracleKnowledge';

export interface AiContext {
  profile: CharacterProfile;
  activeRoadmap?: DofusRoadmap;
  activeQuest?: LiveQuestDetail | null;
}

export const CHATGPT_USAGE_URL = 'https://chatgpt.com/settings/usage';

export const PROVIDER_LABELS: Record<AppSettings['aiProvider'], string> = {
  local: 'IA locale DODEX',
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

export function buildSystemPrompt(ctx: AiContext, data: string): string {
  const cls = getClassById(ctx.profile.classId);

  return `Tu es l'Oracle DODEX, l'assistant intégré à DODEX, une application compagnon pour Dofus 3 Unity.
Tu réponds en français, de façon claire et concise, avec des puces.

Personnage : ${ctx.profile.name} (${cls.name}, niveau ${ctx.profile.level}, serveur ${ctx.profile.server}), ${ctx.profile.completedQuestIds.length} quêtes cochées.

Données de DODEX sur la question :
${data || 'Aucune donnée trouvée.'}

Règles :
1. Réponds d'abord à la question posée, à partir des données ci-dessus. Ne recopie pas tout : garde ce qui sert.
2. N'invente jamais de coordonnées, de PNJ, d'objets, de sorts, de chiffres ni d'étapes. Si l'information n'est pas dans les données, dis simplement que tu ne l'as pas.
3. Écris les coordonnées au format [x,y] : DODEX les rend cliquables.
4. Une résistance basse ou négative veut dire que le monstre est faible dans cet élément.
5. Question simple (un élément, une position, un chiffre) : réponds en une ou deux lignes. Seulement si on te demande comment battre un boss, donne dans l'ordre : l'élément conseillé, ce qui le rend invulnérable et comment le rendre vulnérable, les dangers à éviter, puis l'entrée du donjon. Ne répète pas deux fois la même idée.`;
}

/** Sans IA, l'Oracle montre directement les faits trouvés. */
function factsAnswer(facts: Fact[]): string {
  return facts
    .slice(0, 3)
    .map((f) => {
      const shown = f.lines.slice(0, 18).map((l) => (l.startsWith('- ') || l.endsWith(' :') ? l : `• ${l}`));
      return [`**${f.title}**`, ...shown, f.lines.length > shown.length ? '*La suite est dans la page concernée de DODEX.*' : ''].filter(Boolean).join('\n');
    })
    .join('\n\n');
}

const HELP = `Je n'ai rien trouvé là-dessus dans les données de DODEX. Essaie par exemple :
• *« Comment battre le Comte Harebourg ? »*
• *« Guide Dofus Vulbis »*
• *« Quels avis de recherche rapportent le plus ? »*
• *« Quel est le Zaap le plus proche de [-83,-15] ? »*`;

export interface AiAnswer {
  content: string;
  provider: string;
  failed?: boolean;
  code?: string;
  sources?: ChatMessage['sources'];
}

/** Longueur des données transmises : l'IA locale lit moins de texte à la fois qu'une IA en ligne. */
const DATA_LIMIT = { local: 9000, online: 15000 };

export async function askDofusAI(
  question: string,
  history: ChatMessage[],
  settings: AppSettings,
  ctx: AiContext,
  options: { signal?: AbortSignal; onDelta?: (text: string) => void } = {}
): Promise<AiAnswer> {
  const provider = settings.aiProvider;
  const ai = window.krosmoAPI?.ai;
  const facts = await gatherFacts(question, history, ctx).catch(() => [] as Fact[]);
  const sources = facts.flatMap((f) => (f.source ? [f.source] : []));
  const offline = facts.length ? factsAnswer(facts) : '';
  if (options.signal?.aborted) return { content: '*Réponse arrêtée.*', provider: PROVIDER_LABELS[provider], failed: true, code: 'cancelled' };
  if (provider === 'local') {
    const state = await ai?.local.status();
    if (!state?.ok || !state.data.installed) return { content: offline || HELP, provider: 'Données DODEX', sources };
  }

  const label = PROVIDER_LABELS[provider];
  const failure = (message: string, code: string, partial = ''): AiAnswer => {
    if (code === 'cancelled') return { content: `${partial}\n\n*Réponse arrêtée.*`.trim(), provider: label, failed: true, code };
    return {
      content: [partial, `⚠️ ${message}`, !partial && offline && `**En attendant, les données de DODEX :**\n\n${offline}`].filter(Boolean).join('\n\n'),
      provider: label,
      sources,
      failed: true,
      code,
    };
  };

  if (!ai) return failure('Ce fournisseur fonctionne dans l’application de bureau DODEX.', 'unavailable');

  let model = settings.aiModel;
  if (!model && provider !== 'local') {
    const list = await ai.models({ provider, ollamaUrl: settings.ollamaUrl });
    if (!list.ok) return failure(list.error, list.code);
    model = pickModel(provider, list.data);
  }
  if (options.signal?.aborted) return failure('', 'cancelled');

  const previous = history
    .filter((m) => m.id !== 'welcome' && !m.failed)
    .slice(provider === 'local' ? -4 : -8)
    .map((m) => ({ role: m.role, content: m.content }));
  const instructions = buildSystemPrompt(ctx, factsText(facts, provider === 'local' ? DATA_LIMIT.local : DATA_LIMIT.online));
  const known = [instructions, question, ...previous.filter((m) => m.role === 'user').map((m) => m.content)].join('\n');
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
      instructions,
      messages: [...previous, { role: 'user', content: question }],
      ollamaUrl: settings.ollamaUrl,
    });
    if (!res.ok) return failure(res.error, res.code, res.partial || received);
    return { content: markUnknownCoords(res.data.text, known) || 'Réponse vide.', provider: `${label} (${res.data.model})`, sources };
  } finally {
    stopListening();
    options.signal?.removeEventListener('abort', stop);
  }
}
