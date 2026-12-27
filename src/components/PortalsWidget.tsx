import React, { useEffect, useRef, useState } from 'react';
import { Edit3, ExternalLink } from 'lucide-react';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { CoordChip } from './CoordChip';

interface PortalEntry {
  id: 'enutrosor' | 'srambad' | 'xelorium' | 'ecaflipus';
  name: string;
  accent: string;
  x: number;
  y: number;
  uses: number;
  modifier: string;
}

const PORTAL_ICONS: Record<PortalEntry['id'], string> = {
  enutrosor: DOFUS_UI_ICONS.dimEnutrosor,
  srambad: DOFUS_UI_ICONS.dimSrambad,
  xelorium: DOFUS_UI_ICONS.dimXelorium,
  ecaflipus: DOFUS_UI_ICONS.dimEcaflipus,
};

const DEFAULT_PORTALS: PortalEntry[] = [
  { id: 'enutrosor', name: 'Enutrosor', accent: '#f59e0b', x: -5, y: -8, uses: 64, modifier: 'Coffre Dimensionnel' },
  { id: 'srambad', name: 'Srambad', accent: '#a855f7', x: -16, y: 24, uses: 42, modifier: 'Ombre & Pièges' },
  { id: 'xelorium', name: 'Xélorium', accent: '#38bdf8', x: -21, y: -33, uses: 51, modifier: 'Écho Temporel' },
  { id: 'ecaflipus', name: 'Ecaflipus', accent: '#ec4899', x: 10, y: 15, uses: 38, modifier: 'Coup de Chance' },
];

interface PortalsWidgetProps {
  server: string;
  onTravel: (x: number, y: number, label?: string) => void;
  onOpenExternal?: (url: string) => void;
}

type PortalStorage = Pick<Storage, 'getItem' | 'setItem'>;
type PortalPatch = Partial<Pick<PortalEntry, 'x' | 'y' | 'uses'>>;
interface PortalsState {
  portals: PortalEntry[] | null;
  error: string | null;
  raw?: string | null;
  corruptRaw?: string;
}
type PortalField = 'x' | 'y' | 'uses';
type PortalDraft = { id: PortalEntry['id'] } & Record<PortalField, string>;

const PORTAL_FIELDS = ['id', 'name', 'accent', 'x', 'y', 'uses', 'modifier'] as const;

function validPortal(value: unknown): value is PortalEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  const definition = DEFAULT_PORTALS.find(d => d.id === p.id);
  return !!definition && Object.keys(p).length === PORTAL_FIELDS.length
    && PORTAL_FIELDS.every(field => Object.prototype.hasOwnProperty.call(p, field))
    && p.name === definition.name && p.accent === definition.accent && p.modifier === definition.modifier
    && typeof p.x === 'number' && Number.isSafeInteger(p.x)
    && typeof p.y === 'number' && Number.isSafeInteger(p.y)
    && typeof p.uses === 'number' && Number.isSafeInteger(p.uses) && p.uses >= 0;
}

function validPortals(saved: unknown): saved is PortalEntry[] {
  return Array.isArray(saved) && saved.length === DEFAULT_PORTALS.length
    && Array.from(saved).every(validPortal) && new Set(saved.map(p => p.id)).size === DEFAULT_PORTALS.length;
}

/**
 * Le stockage produit par le widget est un tableau de quatre objets plats,
 * chacun avec les sept champs PortalEntry. Avant JSON.parse, contrôler les
 * jetons numériques et les clés : JSON.parse peut arrondir un nombre ou
 * accepter le dernier d'une clé répétée. Les chaînes sont décodées par
 * JSON.parse, jamais inspectées par une regex numérique globale.
 */
function validStoredTokens(raw: string): boolean {
  const keys = new Set<string>(PORTAL_FIELDS);
  const stringToken = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const numberToken = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  let index = 0;
  const whitespace = () => {
    while (index < raw.length && /[ \t\r\n]/.test(raw[index])) index++;
  };
  const take = (char: string) => {
    whitespace();
    if (raw[index] !== char) return false;
    index++;
    return true;
  };
  const stringValue = (): string | null => {
    whitespace();
    stringToken.lastIndex = index;
    const match = stringToken.exec(raw);
    if (!match) return null;
    index = stringToken.lastIndex;
    return JSON.parse(match[0]) as string;
  };
  const numberValue = (field: 'x' | 'y' | 'uses') => {
    whitespace();
    numberToken.lastIndex = index;
    const match = numberToken.exec(raw);
    if (!match || parsePortalNumber(match[0], field) === null) return false;
    index = numberToken.lastIndex;
    return true;
  };
  if (!take('[')) return false;
  for (let row = 0; row < DEFAULT_PORTALS.length; row++) {
    if ((row > 0 && !take(',')) || !take('{')) return false;
    const seen = new Set<string>();
    for (let i = 0; i < keys.size; i++) {
      if (i > 0 && !take(',')) return false;
      const key = stringValue();
      if (key === null || !keys.has(key) || seen.has(key) || !take(':')) return false;
      seen.add(key);
      if (key === 'x' || key === 'y' || key === 'uses') {
        if (!numberValue(key)) return false;
      } else if (stringValue() === null) return false;
    }
    if (!take('}')) return false;
  }
  if (!take(']')) return false;
  whitespace();
  return index === raw.length;
}

/** Le repli initial n'est utilisé que pour une clé absente. Une sauvegarde
 * illisible n'est ni remplacée ni présentée comme une position connue. */
export function readPortals(storage: PortalStorage | undefined, key: string): PortalsState {
  let raw: string | null | undefined;
  try {
    if (!storage) throw new Error('stockage indisponible');
    raw = storage.getItem(key);
    if (raw === null) return { portals: DEFAULT_PORTALS.map(p => ({ ...p })), error: null, raw };
    if (validStoredTokens(raw)) {
      const saved: unknown = JSON.parse(raw);
      if (validPortals(saved)) return { portals: saved, error: null, raw };
    }
  } catch {
    // Une lecture interdite ou une sauvegarde non interprétable reste inconnue.
  }
  return invalidStorage(typeof raw === 'string' ? raw : undefined);
}

function invalidStorage(corruptRaw?: string): PortalsState {
  return { portals: null, error: 'Données locales des portails illisibles. Aucune position fiable affichée ; sauvegarde laissée intacte.', corruptRaw };
}

/** Appelé UNIQUEMENT après confirmation explicite, sur le brut réellement lu.
 * Si la clé a changé depuis cet affichage, demander une nouvelle décision. */
function resetPortals(storage: PortalStorage | undefined, key: string, expectedRaw: string): PortalsState {
  try {
    if (!storage) throw new Error('stockage indisponible');
    if (storage.getItem(key) !== expectedRaw) {
      return { ...readPortals(storage, key), error: 'La sauvegarde a changé. Aucun remplacement effectué ; vérifiez les données avant de confirmer à nouveau.' };
    }
    const portals = DEFAULT_PORTALS.map(p => ({ ...p }));
    const raw = JSON.stringify(portals);
    storage.setItem(key, raw);
    return { portals, error: null, raw };
  } catch {
    return { ...invalidStorage(expectedRaw), error: 'Réinitialisation locale impossible. Aucun remplacement confirmé ; la sauvegarde reste à vérifier.' };
  }
}

/** N'écrire que des chiffres réellement saisis : effacer un champ ne signifie pas zéro. */
export function parsePortalNumber(raw: string, field: 'x' | 'y' | 'uses'): number | null {
  const text = raw.trim();
  const match = /^[+-]?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i.exec(text);
  if (!match) return null;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || (field === 'uses' && value < 0)) return null;
  // Number() arrondit les fractions minuscules et peut les transformer en entier
  // (voire zéro). Vérifier que les chiffres réellement saisis forment un entier.
  const fraction = match[2] ?? match[3] ?? '';
  const digits = (match[1] ?? '') + fraction;
  const exponent = Number(match[4] ?? '0');
  if (!Number.isSafeInteger(exponent)) return null;
  const decimalPlaces = fraction.length - exponent;
  if (decimalPlaces > 0 && /[1-9]/.test(digits.slice(Math.max(0, digits.length - decimalPlaces)))) return null;
  return value;
}

/** La valeur confirmée ne change qu'une fois l'écriture locale réussie. */
export function savePortal(storage: PortalStorage | undefined, key: string, portals: PortalEntry[], id: PortalEntry['id'], patch: PortalPatch, expectedRaw?: string | null): PortalsState {
  if (!validPortals(portals) || !portals.some(p => p.id === id)) return { portals, error: 'Valeur de portail invalide.', raw: expectedRaw };
  const next = portals.map(p => p.id === id ? {
    ...p,
    ...('x' in patch ? { x: patch.x } : {}),
    ...('y' in patch ? { y: patch.y } : {}),
    ...('uses' in patch ? { uses: patch.uses } : {}),
  } : p);
  if (!validPortals(next)) return { portals, error: 'Valeur de portail invalide.', raw: expectedRaw };
  if (next.every((p, i) => p.x === portals[i].x && p.y === portals[i].y && p.uses === portals[i].uses)) return { portals, error: null, raw: expectedRaw };
  try {
    if (!storage) throw new Error('stockage indisponible');
    if (expectedRaw !== undefined && storage.getItem(key) !== expectedRaw) {
      return { portals, error: 'La sauvegarde a changé. Aucune écriture effectuée ; rechargez les données avant de modifier.', raw: expectedRaw };
    }
    const raw = JSON.stringify(next);
    storage.setItem(key, raw);
    return { portals: next, error: null, raw };
  } catch {
    return { portals, error: 'Enregistrement local impossible. La dernière valeur confirmée est conservée.', raw: expectedRaw };
  }
}

function portalStorage(): PortalStorage | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage; }
  catch { return undefined; }
}

export const PortalsWidget: React.FC<PortalsWidgetProps> = props => {
  const storageKey = `dodex_portals_${(props.server || 'dakal').toLowerCase()}`;
  // Un changement de serveur remonte un éditeur neuf : aucune position ni édition
  // de l'ancien serveur ne peut être rendue ou enregistrée sous la nouvelle clé.
  return <PortalsEditor key={storageKey} {...props} storageKey={storageKey} />;
};

// Sans défilement : la page qui remonte mettrait un autre bouton sous le pointeur.
const focusInPlace = (node: HTMLButtonElement | null) => node?.focus({ preventScroll: true });

const PortalsEditor: React.FC<PortalsWidgetProps & { storageKey: string }> = ({ server, onTravel, onOpenExternal, storageKey }) => {
  const [state, setState] = useState<PortalsState>(() => readPortals(portalStorage(), storageKey));
  const confirmed = useRef(state.portals);
  const [draft, setDraft] = useState<PortalDraft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [readyReset, setReadyReset] = useState(false);
  const recoveryGate = useRef<{ ready: boolean; pointer: boolean; repeatedKey: boolean } | null>(null);
  useEffect(() => {
    if (!confirmReset) return;
    const gate = recoveryGate.current;
    const timeout = setTimeout(() => {
      if (!gate || recoveryGate.current !== gate) return;
      gate.ready = true;
      setReadyReset(true);
    }, 750);
    return () => clearTimeout(timeout);
  }, [confirmReset]);
  const { portals, error, corruptRaw } = state;

  const replaceState = (result: PortalsState) => {
    confirmed.current = result.portals;
    setState(result);
  };
  const cancelEdit = () => { setDraft(null); setDraftError(null); };
  const startEdit = (portal: PortalEntry) => {
    setDraft({ id: portal.id, x: String(portal.x), y: String(portal.y), uses: String(portal.uses) });
    setDraftError(null);
  };
  const changeDraft = (field: PortalField, text: string) => {
    // Le champ contrôlé reflète le texte, y compris « » et « - », jamais la
    // valeur précédente confirmée (qui pourrait se concaténer à la frappe).
    setDraft(current => current ? { ...current, [field]: text } : null);
    setDraftError(null);
  };
  const saveDraft = () => {
    if (!draft || !confirmed.current) return;
    const x = parsePortalNumber(draft.x, 'x');
    const y = parsePortalNumber(draft.y, 'y');
    const uses = parsePortalNumber(draft.uses, 'uses');
    if (x === null || y === null || uses === null) {
      setDraftError('Saisissez des entiers valides pour X, Y et les utilisations (positives ou nulles). Aucune écriture effectuée.');
      return;
    }
    setDraftError(null);
    replaceState(savePortal(portalStorage(), storageKey, confirmed.current, draft.id, { x, y, uses }, state.raw));
    // Ne pas remonter le formulaire ni remplacer son texte : le focus et le
    // brouillon restent disponibles, que la sauvegarde réussisse ou non.
  };
  const onDraftKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Enter') saveDraft(); else cancelEdit();
    }
  };
  const cancelRecovery = () => {
    recoveryGate.current = null;
    setReadyReset(false);
    setConfirmReset(false);
  };
  const startRecovery = () => {
    if (recoveryGate.current || corruptRaw === undefined) return;
    recoveryGate.current = { ready: false, pointer: false, repeatedKey: false };
    setReadyReset(false);
    setConfirmReset(true);
  };
  const retryReading = () => {
    cancelRecovery();
    cancelEdit();
    replaceState(readPortals(portalStorage(), storageKey));
  };
  const confirmRecovery = (event: React.MouseEvent<HTMLButtonElement>) => {
    const gate = recoveryGate.current;
    if (!confirmReset || !readyReset || !gate?.ready || corruptRaw === undefined) return;
    // Un clic retargeté n'est pas un nouveau geste de confirmation. Le clic
    // clavier / lecteur d'écran (detail=0) reste accessible après le délai.
    const freshPointer = gate.pointer;
    gate.pointer = false;
    if (event.detail > 1 || (event.detail !== 0 && !freshPointer) || (event.detail === 0 && gate.repeatedKey)) return;
    cancelRecovery();
    replaceState(resetPortals(portalStorage(), storageKey, corruptRaw));
  };
  const recoveryPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    const gate = recoveryGate.current;
    if (gate) gate.pointer = gate.ready && event.button === 0 && event.isPrimary;
  };
  const clearRecoveryPointer = () => { if (recoveryGate.current) recoveryGate.current.pointer = false; };
  const recoveryKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const gate = recoveryGate.current;
    if (!gate) return;
    gate.repeatedKey = event.repeat || !gate.ready;
    if (gate.repeatedKey) event.preventDefault();
  };

  return (
    <div className="dodex-surface-quiet" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <img src={DOFUS_UI_ICONS.orichor} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
          Portails Dimensionnels · {server}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 10, color: 'var(--kg-text-dim)' }}>Clique le crayon pour mettre à jour la pos</span>
          {onOpenExternal && (
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '2.5px 8px', fontSize: 10 }}
              onClick={() => onOpenExternal('https://dofus-portals.fr/')}
            >
              <ExternalLink size={10} /> Dofus-Portals
            </button>
          )}
        </div>
      </div>

      {error && <p role="alert" style={{ margin: 0, color: 'var(--kg-text-muted)', fontSize: 11 }}>{error}</p>}
      {!portals && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {corruptRaw !== undefined && (
            <details style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>
              <summary>Voir / conserver une copie des données brutes</summary>
              <textarea aria-label="Sauvegarde brute des portails" className="dofus-input" readOnly value={corruptRaw} rows={3}
                style={{ width: '100%', boxSizing: 'border-box', marginTop: 4 }} />
            </details>
          )}
          {/* Conserver exactement la ligne d'ouverture dans le flux. Un second clic
              au même point ne peut pas atteindre le bouton de destruction. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="dofus-btn" onClick={retryReading}>Réessayer la lecture</button>
            {corruptRaw !== undefined && <button type="button" className="dofus-btn" disabled={confirmReset} onClick={startRecovery}>Repartir des valeurs initiales</button>}
          </div>
          {confirmReset && (
            <div role="group" aria-label="Confirmation de réinitialisation" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--kg-border, #555)' }}
              onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelRecovery(); } }}>
              <p style={{ margin: 0, fontSize: 11 }}>Cette action remplace la sauvegarde locale de {server} par les valeurs initiales. Conservez une copie des anciennes données si vous le souhaitez.</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button type="button" className="dofus-btn" ref={focusInPlace} onClick={cancelRecovery}>Annuler</button>
                <button type="button" className="dofus-btn" disabled={!readyReset} onClick={confirmRecovery}
                  onPointerDown={recoveryPointerDown} onPointerCancel={clearRecoveryPointer} onBlur={clearRecoveryPointer}
                  onKeyDown={recoveryKeyDown}>Confirmer la réinitialisation</button>
              </div>
            </div>
          )}
        </div>
      )}
      {portals && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        {portals.map((p) => {
          const isEditing = draft?.id === p.id;
          return (
            <div
              key={p.id}
              style={{
                padding: '9px 10px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.025)',
                border: `1px solid ${p.accent}40`,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                minWidth: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: p.accent, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <img src={PORTAL_ICONS[p.id]} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                  {p.name}
                </span>
                <button
                  type="button"
                  onClick={() => isEditing ? cancelEdit() : startEdit(p)}
                  disabled={draft !== null && !isEditing}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: isEditing ? '#fff' : 'var(--kg-text-dim)',
                    padding: 2,
                    display: 'flex',
                  }}
                  title="Modifier position & utilisations"
                >
                  <Edit3 size={11} />
                </button>
              </div>

              {isEditing && draft ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                    {(['x', 'y', 'uses'] as const).map(field => (
                      <input
                        key={field}
                        type="text"
                        inputMode={field === 'uses' ? 'numeric' : 'text'}
                        className="dofus-input tabular-nums"
                        style={{ width: field === 'uses' ? 42 : 46, padding: '2px 4px', fontSize: 10.5, textAlign: 'center' }}
                        value={draft[field]}
                        onChange={event => changeDraft(field, event.target.value)}
                        onKeyDown={onDraftKeyDown}
                        aria-invalid={!!draftError && parsePortalNumber(draft[field], field) === null}
                        title={field === 'uses' ? 'Utilisations restantes' : field.toUpperCase()}
                      />
                    ))}
                  </div>
                  {draftError && <p role="alert" style={{ fontSize: 10.5, margin: 0, color: 'var(--kg-text-muted)' }}>{draftError}</p>}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    <button type="button" className="dofus-btn" onClick={saveDraft} style={{ padding: '2.5px 5px', fontSize: 10 }}>Enregistrer</button>
                    <button type="button" className="dofus-btn" onClick={cancelEdit} style={{ padding: '2.5px 5px', fontSize: 10 }}>Annuler</button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
                  <CoordChip x={p.x} y={p.y} label={`Portail ${p.name}`} onTravel={onTravel} compact />
                  <span className="tabular-nums" style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--kg-text-muted)' }}>
                    {p.uses} ut.
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>}
    </div>
  );
};
