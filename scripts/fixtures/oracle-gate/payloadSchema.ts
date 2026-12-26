// Liste fermée des corps acceptés. S'applique au JSON relu depuis la chaîne envoyée, jamais à l'objet d'origine.
type Rule = (value: unknown) => boolean;

const text: Rule = (v) => typeof v === 'string';
const exactly = (...values: unknown[]): Rule => (v) => values.includes(v);
const listOf = (item: Rule): Rule => (v) => Array.isArray(v) && v.length > 0 && v.every(item);
const shape = (required: Record<string, Rule>, optional: Record<string, Rule> = {}): Rule => (v) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const rules = new Map(Object.entries({ ...required, ...optional }));
  return Object.keys(required).every((k) => Object.hasOwn(v, k))
    && Object.entries(v).every(([k, item]) => rules.get(k)?.(item) === true);
};

const parts = listOf(shape({ text }));
const chat = (model: string) => shape(
  { model: exactly(model), messages: listOf(shape({ role: exactly('system', 'user', 'assistant'), content: text })) },
  { stream: exactly(false) },
);
const gemini = shape(
  { contents: listOf(shape({ role: exactly('user', 'model'), parts })) },
  { systemInstruction: shape({ parts }) },
);

export function matchesFormat(payload: unknown, target: { providerId: string; model: string }, url: URL): boolean {
  switch (target.providerId) {
    case 'ollama':
    case 'openai':
      return chat(target.model)(payload);
    case 'gemini':
      return url.pathname === `/v1beta/models/${encodeURIComponent(target.model)}:generateContent` && gemini(payload);
    default:
      return false;
  }
}
