import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { AiModel, AiStatus, AppSettings } from '../types/dofus';
import { CHATGPT_USAGE_URL, pickModel } from '../services/aiAssistant';
import { LocalAiCard } from './LocalAiCard';

const note: React.CSSProperties = { margin: 0, fontSize: 11.5, color: 'var(--kg-text-muted)', lineHeight: 1.5 };
const label: React.CSSProperties = { fontSize: 11, color: 'var(--kg-text-muted)', display: 'block', marginBottom: 4 };
const row: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' };

interface OracleSettingsProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export const OracleSettings: React.FC<OracleSettingsProps> = ({ settings, onUpdateSettings }) => {
  const ai = window.krosmoAPI?.ai;
  const provider = settings.aiProvider;
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [models, setModels] = useState<AiModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const [modelError, setModelError] = useState('');
  const [key, setKey] = useState('');
  const open = (url: string) => window.krosmoAPI?.openExternal(url);

  useEffect(() => {
    ai?.status().then((r) => r.ok && setStatus(r.data));
  }, [ai]);
  useEffect(() => {
    setKey('');
    setError('');
  }, [provider]);

  const usable =
    provider === 'ollama' ||
    (provider === 'chatgpt' && Boolean(status?.chatgpt.planEnabled)) ||
    ((provider === 'openai' || provider === 'gemini') && Boolean(status?.keys[provider]));

  const account = status?.chatgpt.accounts.find((a) => a.active)?.clientId;

  const loadModels = useCallback(async () => {
    setModels([]);
    setModelError('');
    if (!ai || !usable) return;
    setLoadingModels(true);
    const res = await ai.models({ provider, ollamaUrl: settings.ollamaUrl });
    setLoadingModels(false);
    if (res.ok) setModels(res.data);
    else setModelError(res.error);
  }, [ai, usable, provider, settings.ollamaUrl, account]);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  useEffect(() => {
    if (models.length && !models.some((m) => m.id === settings.aiModel)) onUpdateSettings({ aiModel: pickModel(provider, models) });
  }, [models]);

  const signIn = async (options: { another?: boolean; consent?: boolean } = {}) => {
    if (!ai) return;
    setError('');
    setSigningIn(true);
    const res = await ai.signIn(options);
    setSigningIn(false);
    if (res.ok) setStatus(res.data);
    else if (res.code !== 'cancelled') setError(res.error);
  };

  const signOut = async () => {
    const res = await ai?.signOut();
    if (!res?.ok) return setError(res?.error || '');
    setStatus(res.data.status);
    setError(res.data.revoked ? '' : 'Déconnecté de ce PC, mais ChatGPT n’a pas confirmé. Tu peux retirer DODEX dans les réglages de ChatGPT.');
  };

  const saveKey = async (value: string) => {
    if (provider !== 'openai' && provider !== 'gemini') return;
    const res = await ai?.setKey(provider, value);
    if (res?.ok) {
      setStatus(res.data);
      setKey('');
      setError('');
    } else setError(res?.error || '');
  };

  const chatgpt = status?.chatgpt;

  return (
    <div className="dofus-panel oracle-settings" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3 className="font-dofus" style={{ fontSize: 15, color: 'var(--kg-accent)', display: 'flex', alignItems: 'center', gap: 7, margin: 0 }}>
        <Bot size={16} /> Fournisseur et modèle
      </h3>
      <div style={{ maxWidth: 360 }}>
        <label style={label}>Fournisseur IA</label>
        <select
          className="dofus-select"
          style={{ width: '100%' }}
          value={provider}
          onChange={(e) => onUpdateSettings({ aiProvider: e.target.value as AppSettings['aiProvider'], aiModel: '' })}
        >
          <option value="local">IA locale DODEX (gratuite, sans compte)</option>
          <option value="chatgpt">ChatGPT (mon abonnement)</option>
          <option value="openai">OpenAI (clé API)</option>
          <option value="gemini">Google Gemini (clé API)</option>
          <option value="ollama">Ollama (sur mon PC)</option>
        </select>
      </div>

      {provider === 'local' && <LocalAiCard manage />}

      {provider !== 'local' && !ai && <p style={note}>Ce fournisseur fonctionne dans l’application de bureau DODEX.</p>}

      {provider === 'chatgpt' && ai && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {!chatgpt?.connected && (
            <p style={note}>
              L’Oracle répond avec ton abonnement ChatGPT (Go, Plus, Pro ou Business, pas le compte gratuit). DODEX ne coûte rien de plus : tes questions
              comptent dans les limites de ton abonnement.
            </p>
          )}
          {chatgpt?.connected && (
            <p style={{ ...note, color: '#fff' }}>
              Connecté : <strong>{chatgpt.email || 'compte ChatGPT'}</strong>
            </p>
          )}
          {chatgpt?.connected && !chatgpt.planEnabled && (
            <p style={note} role="alert">L’utilisation de ton abonnement n’est pas autorisée pour ce compte.</p>
          )}
          {chatgpt?.planEnabled && (
            <div style={row}>
              <span className="dofus-badge dofus-badge-gold">Using ChatGPT plan</span>
              <button type="button" className="dofus-btn" onClick={() => open(CHATGPT_USAGE_URL)}>
                <ExternalLink size={12} /> Gérer l’utilisation
              </button>
            </div>
          )}
          {chatgpt && chatgpt.accounts.length > 1 && (
            <div style={{ maxWidth: 360 }}>
              <label style={label}>Compte enregistré</label>
              <select
                className="dofus-select"
                style={{ width: '100%' }}
                value={account || ''}
                onChange={async (e) => {
                  const res = await ai.useAccount(e.target.value);
                  if (res.ok) setStatus(res.data);
                }}
              >
                {chatgpt.accounts.map((a, i) => (
                  <option key={a.clientId} value={a.clientId}>
                    {a.email || `Compte ${i + 1}`}{a.signedIn ? '' : ' (déconnecté)'}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div style={row}>
            {signingIn ? (
              <>
                <span style={{ ...note, display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Termine la connexion dans ton navigateur…
                </span>
                <button type="button" className="dofus-btn" onClick={() => ai.cancelSignIn()}>Annuler</button>
              </>
            ) : (
              <>
                {!chatgpt?.connected && (
                  <button type="button" className="dofus-btn dofus-btn-primary" onClick={() => signIn()}>Continue with ChatGPT</button>
                )}
                {chatgpt?.connected && !chatgpt.planEnabled && (
                  <button type="button" className="dofus-btn dofus-btn-primary" onClick={() => signIn({ consent: true })}>Autoriser mon abonnement</button>
                )}
                {chatgpt && chatgpt.accounts.length > 0 && (
                  <button type="button" className="dofus-btn" onClick={() => signIn({ another: true })}>Utiliser un autre compte</button>
                )}
                {chatgpt?.connected && (
                  <button type="button" className="dofus-btn" onClick={signOut}>Se déconnecter</button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {(provider === 'openai' || provider === 'gemini') && ai && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={note}>
            {provider === 'openai'
              ? 'La clé API OpenAI est facturée à part d’un abonnement ChatGPT.'
              : 'Google AI Studio propose une clé gratuite. Un abonnement Google AI Pro ne peut pas être branché ici.'}
          </p>
          {status?.keys[provider] && (
            <div style={row}>
              <span style={{ ...note, color: '#fff' }}>Clé enregistrée, chiffrée par Windows.</span>
              <button type="button" className="dofus-btn" onClick={() => saveKey('')}>Supprimer la clé</button>
            </div>
          )}
          <form
            style={row}
            onSubmit={(e) => {
              e.preventDefault();
              if (key.trim()) saveKey(key);
            }}
          >
            <input
              type="password"
              className="dofus-input"
              style={{ flex: '1 1 240px' }}
              placeholder={status?.keys[provider] ? 'Remplacer la clé' : 'Colle ta clé API ici'}
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <button type="submit" className="dofus-btn dofus-btn-primary" disabled={!key.trim()}>Enregistrer</button>
            <button
              type="button"
              className="dofus-btn"
              onClick={() => open(provider === 'openai' ? 'https://platform.openai.com/api-keys' : 'https://aistudio.google.com/apikey')}
            >
              <ExternalLink size={12} /> Obtenir une clé
            </button>
          </form>
        </div>
      )}

      {provider === 'ollama' && (
        <div style={{ maxWidth: 360 }}>
          <label style={label}>Adresse Ollama</label>
          <input type="text" className="dofus-input" style={{ width: '100%' }} value={settings.ollamaUrl} onChange={(e) => onUpdateSettings({ ollamaUrl: e.target.value })} />
        </div>
      )}

      {provider !== 'local' && ai && usable && (
        <div style={{ maxWidth: 440 }}>
          <label style={label}>Modèle</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {models.length > 0 ? (
              <select className="dofus-select" style={{ flex: 1 }} value={settings.aiModel} onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                className="dofus-input"
                style={{ flex: 1 }}
                placeholder={loadingModels ? 'Chargement de la liste…' : 'Nom du modèle'}
                value={settings.aiModel}
                onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}
              />
            )}
            <button type="button" className="dofus-btn" title="Actualiser la liste" aria-label="Actualiser la liste des modèles" onClick={loadModels} disabled={loadingModels}>
              <RefreshCw size={13} style={loadingModels ? { animation: 'spin 1s linear infinite' } : undefined} />
            </button>
          </div>
          {modelError && <p style={{ ...note, marginTop: 6, whiteSpace: 'pre-line' }} role="alert">{modelError}</p>}
        </div>
      )}

      {error && <p style={{ ...note, color: '#fca5a5', whiteSpace: 'pre-line' }} role="alert">{error}</p>}

      {chatgpt?.welcomePending &&
        createPortal(
          <div style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.7)', display: 'grid', placeItems: 'center', padding: 16 }}>
            <div className="dofus-panel oracle-welcome" role="dialog" aria-modal="true" aria-labelledby="oracle-welcome-title" style={{ padding: 20, maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--kg-bg-card, #10121a)' }}>
              <h3 id="oracle-welcome-title" className="font-dofus" style={{ margin: 0, fontSize: 16, color: '#fff' }}>Tu utilises ton abonnement ChatGPT</h3>
              <p style={note}>Les questions posées à l’Oracle sont prises sur ton abonnement ChatGPT. Tu gères cette utilisation dans les réglages de ChatGPT.</p>
              <button
                type="button"
                autoFocus
                className="dofus-btn dofus-btn-primary"
                style={{ alignSelf: 'flex-end' }}
                onClick={async () => {
                  const res = await ai?.ackWelcome();
                  if (res?.ok) setStatus(res.data);
                }}
              >
                Compris
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
