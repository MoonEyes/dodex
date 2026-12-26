import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { Loader2, Sparkles, Trash2 } from './DofusGlyphs';
import { AppSettings, CharacterProfile, ChatMessage, DofusRoadmap, LiveQuestDetail } from '../types/dofus';
import { askDofusAI } from '../services/aiAssistant';
import { getClassById } from '../data/classes';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { CoordChip } from './CoordChip';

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
  'Comment optimiser le Dofus Vulbis rapidement ?',
  "Quel est l'ordre optimal pour faire tous les Dofus en monocompte ?",
  'Quels avis de recherche rapporteront le plus de Doplons ?',
  'Comment gérer le puits pour un Over Vita ou Exo PA ?',
  'Meilleurs boss Free Loot et bonus en Songes Infinis 200',
];

function renderMessageWithCoords(text: string, onTravel: (x: number, y: number) => void) {
  const regex = /\[(-?\d+)\s*,\s*(-?\d+)\]/g;
  const lines = text.split('\n');

  return lines.map((line, lIdx) => {
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        parts.push(
          <span
            key={`t-${lIdx}-${lastIndex}`}
            dangerouslySetInnerHTML={{
              __html: line
                .slice(lastIndex, match.index)
                .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#fff">$1</strong>')
                .replace(/\*([^*]+)\*/g, '<em style="color:var(--kg-accent)">$1</em>'),
            }}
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
          dangerouslySetInnerHTML={{
            __html: line
              .slice(lastIndex)
              .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#fff">$1</strong>')
              .replace(/\*([^*]+)\*/g, '<em style="color:var(--kg-accent)">$1</em>'),
          }}
        />
      );
    }

    return (
      <div key={lIdx} style={{ minHeight: line.trim() ? undefined : 6, lineHeight: 1.55 }}>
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
      content: `Salut **${profile.name}** (${cls.name} · ${profile.server}) ! Je suis l'**Oracle DODEX**, ton stratège IA intégré.\n\nPose-moi n'importe quelle question sur le **Dofus Vulbis**, un **délock de Boss**, un **stuff ATM** ou un **Zaap**. Chaque coordonnée comme [-83,-15] ou [-6,-3] est cliquable pour l'auto-travel !`,
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setBusy(true);

    const res = await askDofusAI(trimmed, nextHistory, settings, {
      profile,
      activeRoadmap,
      activeQuest,
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.content,
        provider: res.provider,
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
  }, [messages, busy]);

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
                Moteur : {settings.aiProvider === 'local' ? 'Local Intégré' : settings.aiProvider.toUpperCase()}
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
          onClick={() => setMessages(messages.slice(0, 1))}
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
                <Bot size={12} /> {m.provider || 'Esprit du Krosmoz'}
              </div>
            )}
            {renderMessageWithCoords(m.content, onTravel)}
          </div>
        ))}

        {busy && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--kg-text-muted)' }}>
            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
            L'Esprit du Krosmoz consulte les archives d'Amakna...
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
        <button type="submit" className="dofus-btn dofus-btn-primary" disabled={busy || !input.trim()}>
          <Send size={14} /> Envoyer
        </button>
      </form>
    </div>
  );
};
