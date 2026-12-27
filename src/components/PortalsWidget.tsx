import React, { useRef, useState } from 'react';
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
interface PortalsState { portals: PortalEntry[] | null; error: string | null }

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
  try {
    if (!storage) throw new Error('stockage indisponible');
    const raw = storage.getItem(key);
    if (raw === null) return { portals: DEFAULT_PORTALS.map(p => ({ ...p })), error: null };
    if (!validStoredTokens(raw)) return invalidStorage();
    const saved: unknown = JSON.parse(raw);
    if (validPortals(saved)) {
      return { portals: saved, error: null };
    }
  } catch {
    // Une lecture interdite ou une sauvegarde non interprétable reste inconnue.
  }
  return invalidStorage();
}

function invalidStorage(): PortalsState {
  return { portals: null, error: 'Données locales des portails illisibles. Aucune position fiable affichée ; sauvegarde laissée intacte.' };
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
export function savePortal(storage: PortalStorage | undefined, key: string, portals: PortalEntry[], id: PortalEntry['id'], patch: PortalPatch): PortalsState {
  if (!validPortals(portals) || !portals.some(p => p.id === id)) return { portals, error: 'Valeur de portail invalide.' };
  const next = portals.map(p => p.id === id ? {
    ...p,
    ...('x' in patch ? { x: patch.x } : {}),
    ...('y' in patch ? { y: patch.y } : {}),
    ...('uses' in patch ? { uses: patch.uses } : {}),
  } : p);
  if (!validPortals(next)) return { portals, error: 'Valeur de portail invalide.' };
  if (next.every((p, i) => p.x === portals[i].x && p.y === portals[i].y && p.uses === portals[i].uses)) return { portals, error: null };
  try {
    if (!storage) throw new Error('stockage indisponible');
    storage.setItem(key, JSON.stringify(next));
    return { portals: next, error: null };
  } catch {
    return { portals, error: 'Enregistrement local impossible. La dernière valeur confirmée est conservée.' };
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

const PortalsEditor: React.FC<PortalsWidgetProps & { storageKey: string }> = ({ server, onTravel, onOpenExternal, storageKey }) => {
  const [state, setState] = useState<PortalsState>(() => readPortals(portalStorage(), storageKey));
  const confirmed = useRef(state.portals);
  const [editingId, setEditingId] = useState<PortalEntry['id'] | null>(null);
  const { portals, error } = state;

  const updatePortal = (id: PortalEntry['id'], field: 'x' | 'y' | 'uses', raw: string) => {
    const value = parsePortalNumber(raw, field);
    if (value === null || !confirmed.current) return;
    const result = savePortal(portalStorage(), storageKey, confirmed.current, id, { [field]: value });
    confirmed.current = result.portals;
    setState(result);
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
      {portals && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        {portals.map((p) => {
          const isEditing = editingId === p.id;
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
                  onClick={() => setEditingId(isEditing ? null : p.id)}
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

              {isEditing ? (
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <input
                    type="number"
                    className="dofus-input tabular-nums"
                    style={{ width: 46, padding: '2px 4px', fontSize: 10.5, textAlign: 'center' }}
                    value={p.x}
                    onChange={(e) => updatePortal(p.id, 'x', e.target.value)}
                    title="X"
                  />
                  <input
                    type="number"
                    className="dofus-input tabular-nums"
                    style={{ width: 46, padding: '2px 4px', fontSize: 10.5, textAlign: 'center' }}
                    value={p.y}
                    onChange={(e) => updatePortal(p.id, 'y', e.target.value)}
                    title="Y"
                  />
                  <input
                    type="number"
                    className="dofus-input tabular-nums"
                    style={{ width: 42, padding: '2px 4px', fontSize: 10.5, textAlign: 'center' }}
                    value={p.uses}
                    onChange={(e) => updatePortal(p.id, 'uses', e.target.value)}
                    title="Utilisations restantes"
                  />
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
