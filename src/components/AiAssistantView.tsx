import React, { useEffect, useRef, useState } from 'react';
import { Bot, ExternalLink, Loader2, Send, Square, Trash2 } from 'lucide-react';
import { AppSettings, CharacterProfile, ChatMessage, DofusRoadmap, LiveQuestDetail } from '../types/dofus';
import { askDofusAI, CHATGPT_USAGE_URL, PROVIDER_LABELS } from '../services/aiAssistant';
import { getClassById } from '../data/classes';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { CoordChip } from './CoordChip';
import { LocalAiCard } from './LocalAiCard';

interface AiAssistantViewProps {
  profile: CharacterProfile;
  settings: AppSettings;
  activeRoadmap?: DofusRoadmap;
  activeQuest?: LiveQuestDetail | null;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onTravel: (x: number, y: number, label?: string) => void;
}

const QUICK_PROMPTS = [
  'Comment battre le Comte Harebourg ?',
  'Par quoi commencer pour le Dofus Vulbis ?',
  'Dans quel ordre faire tous les Dofus ?',
  'Quels avis de recherche rapportent le plus d’Avitons ?',
  'Quels donjons faire à mon niveau ?',
];

/** Le texte vient d'une IA : tout HTML est neutralisé avant la mise en forme. */
function formatSegment(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#fff">$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em style="color:var(--kg-accent)">$1</em>');
}

function renderMessageWithCoords(text: string, onTravel: (x: number, y: number) => void) {
  const regex = /\[(-?\d+)\s*,\s*(-?\d+)\]/g;
  const lines = text.split('\n');

  return lines.map((raw, lIdx) => {
    // Puces Markdown (« * », « - »), avec leur retrait.
    const bullet = /^(\s*)[*-]\s+/.exec(raw);
    const line = bullet ? `• ${raw.slice(bullet[0].length)}` : raw;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        parts.push(
          <span
            key={`t-${lIdx}-${lastIndex}`}
            dangerouslySetInnerHTML={{ __html: formatSegment(line.slice(lastIndex, match.index)) }}
          />
        );
      }
      const x = Number(match[1]);
      const y = Number(match[2]);
      parts.push(
        <span key={`c-${lIdx}-${match.index}`} style={{ display: 'inline-block', margin: '0 3px', verticalAlign: 'middle' }}>
          <CoordChip x={x} y={y} onTravel={onTravel} compact />
        </span>
      );
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < line.length) {
      parts.push(
        <span
          key={`e-${lIdx}-${lastIndex}`}
          dangerouslySetInnerHTML={{ __html: formatSegment(line.slice(lastIndex)) }}
        />
      );
    }

    return (
      <div key={lIdx} style={{ minHeight: line.trim() ? undefined : 6, lineHeight: 1.55, paddingLeft: bullet ? Math.min(3, Math.floor(bullet[1].length / 2)) * 9 : undefined }}>
        {parts}
      </div>
    );
  });
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  profile,
  settings,
  activeRoadmap,
  activeQuest,
  pendingPrompt,
  onConsumePendingPrompt,
  onTravel,
}) => {
  const cls = getClassById(profile.classId);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      provider: 'Oracle DODEX',
      timestamp: Date.now(),
      content: `Salut **${profile.name}** (${cls.name} · ${profile.server}) ! Je suis l'**Oracle DODEX**, ton assistant.\n\nDemande-moi un **boss**, une **quête**, un **Dofus**, un **avis de recherche** ou un **Zaap** : je cherche dans les données du jeu avant de répondre. Les positions comme [-83,-15] sont cliquables pour l'auto-travel.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState('');
  const [planActive, setPlanActive] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Quitter la page arrête la réponse en cours.
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    setPlanActive(false);
    if (settings.aiProvider !== 'chatgpt') return;
    window.krosmoAPI?.ai?.status().then((r) => r.ok && setPlanActive(r.data.chatgpt.planEnabled));
  }, [settings.aiProvider]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };
    const history = messages;
    setMessages([...history, userMsg]);
    setInput('');
    setBusy(true);
    setStreaming('');
    const controller = new AbortController();
    abortRef.current = controller;

    const res = await askDofusAI(
      trimmed,
      history,
      settings,
      { profile, activeRoadmap, activeQuest },
      { signal: controller.signal, onDelta: (piece) => setStreaming((current) => current + piece) }
    );
    // Conversation vidée ou page quittée entre-temps : la réponse n'a plus sa place.
    if (abortRef.current !== controller) return;
    abortRef.current = null;
    setStreaming('');

    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.content,
        provider: res.provider,
        failed: res.failed,
        sources: res.sources,
        code: res.code,
        timestamp: Date.now(),
      },
    ]);
    setBusy(false);
  };

  useEffect(() => {
    if (pendingPrompt) {
      const prompt = pendingPrompt;
      onConsumePendingPrompt();
      sendMessage(prompt);
    }
  }, [pendingPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy, streaming]);

  const clear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming('');
    setBusy(false);
    setMessages(messages.slice(0, 1));
  };

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 12 }}>
      {/* Open Editorial Oracle Header */}
      <div className="dodex-page-header" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '2px 2px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'rgba(0,0,0,0.45)',
              border: '1px solid color-mix(in srgb, var(--kg-accent) 55%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 16px color-mix(in srgb, var(--kg-accent) 30%, transparent)',
            }}
          >
            <img src={DOFUS_UI_ICONS.oracleMagic} alt="" style={{ width: 26, height: 26, objectFit: 'contain' }} />
          </div>
          <div>
            <h2 className="font-dofus" style={{ fontSize: 15, color: '#fff' }}>
              Oracle DODEX — Assistant IA
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
              <span className="dofus-badge dofus-badge-gold">
                Moteur : {PROVIDER_LABELS[settings.aiProvider]}
              </span>
              <span className="dofus-badge">
                Contexte : {profile.name} ({cls.name} {profile.level})
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="dofus-btn"
          style={{ padding: '5px 9px', fontSize: 11 }}
          onClick={clear}
        >
          <Trash2 size={12} /> Vider
        </button>
      </div>

      {/* Quick Prompts */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            className="dofus-btn"
            style={{ padding: '4px 9px', fontSize: 11, fontWeight: 500 }}
            onClick={() => sendMessage(qp)}
          >
            {qp}
          </button>
        ))}
      </div>

      {settings.aiProvider === 'local' && <LocalAiCard />}

      {/* Chat Messages */}
      <div
        className="dofus-panel selectable"
        style={{
          flex: 1,
          minHeight: 200,
          overflowY: 'auto',
          padding: 13,
          display: 'flex',
          flexDirection: 'column',
          gap: 11,
        }}
      >
        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '88%',
              padding: '10px 13px',
              borderRadius: m.role === 'user' ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
              background:
                m.role === 'user'
                  ? 'linear-gradient(135deg, color-mix(in srgb, var(--kg-accent) 28%, #1e212d), rgba(30,33,45,0.92))'
                  : 'rgba(10, 12, 18, 0.72)',
              border:
                m.role === 'user'
                  ? '1px solid color-mix(in srgb, var(--kg-accent) 50%, transparent)'
                  : '1px solid rgba(255,255,255,0.08)',
              fontSize: 12.5,
              color: 'var(--kg-text)',
            }}
          >
            {m.role === 'assistant' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5, fontSize: 10.5, color: 'var(--kg-accent)', fontWeight: 700 }}>
                <Bot size={12} /> {m.provider || 'Oracle DODEX'}
              </div>
            )}
            {renderMessageWithCoords(m.content, onTravel)}
            {Boolean(m.sources?.length) && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {m.sources!.map((s) => (
                  <button key={s.url} type="button" className="dofus-btn" style={{ padding: '2px 8px', fontSize: 10.5 }} title={s.url} onClick={() => window.krosmoAPI?.openExternal(s.url)}>
                    <ExternalLink size={11} /> Source : {s.label}
                  </button>
                ))}
              </div>
            )}
            {m.code === 'usage_limit' && (
              <button type="button" className="dofus-btn dofus-btn-primary" style={{ marginTop: 8 }} onClick={() => window.krosmoAPI?.openExternal(CHATGPT_USAGE_URL)}>
                <ExternalLink size={12} /> Gérer l’utilisation
              </button>
            )}
          </div>
        ))}

        {busy && streaming && (
          <div style={{ alignSelf: 'flex-start', maxWidth: '88%', padding: '10px 13px', borderRadius: '12px 12px 12px 2px', background: 'rgba(10, 12, 18, 0.72)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 12.5, color: 'var(--kg-text)' }}>
            {renderMessageWithCoords(streaming, onTravel)}
          </div>
        )}
        {busy && !streaming && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--kg-text-muted)' }}>
            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
            L’Oracle cherche dans les données du jeu…
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        style={{ display: 'flex', gap: 8 }}
      >
        <input
          type="text"
          className="dofus-input"
          placeholder="Pose une question sur une quête, un combat, un Dofus ou un Zaap..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        {busy ? (
          <button type="button" className="dofus-btn" onClick={() => abortRef.current?.abort()}>
            <Square size={13} /> Arrêter
          </button>
        ) : (
          <button type="submit" className="dofus-btn dofus-btn-primary" disabled={busy || !input.trim()}>
            <Send size={14} /> Envoyer
          </button>
        )}
      </form>
      {planActive && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--kg-text-muted)' }}>
          Using ChatGPT plan
          <button type="button" className="dofus-btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => window.krosmoAPI?.openExternal(CHATGPT_USAGE_URL)}>
            Manage usage
          </button>
        </div>
      )}
    </div>
  );
};
