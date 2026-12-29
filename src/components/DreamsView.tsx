import { SectionNav, ChoicePanel } from './EclipseNav';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search, Shield } from 'lucide-react';
import { AlertTriangle, CheckCircle2, Flame, Sparkles, Swords } from './DofusGlyphs';
import { CharacterProfile } from '../types/dofus';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import {
  DREAM_BONUS_PRIORITIES,
  DREAM_BOSS_TIERS,
  DREAM_MODIFIERS,
  DreamModifier,
} from '../data/dreamsData';
import { CoordChip } from './CoordChip';

interface DreamsViewProps {
  profile: CharacterProfile;
  onTravel: (x: number, y: number, label?: string) => void;
}

type LectureSonges =
  | { kind: 'valid'; raw: Record<string, unknown>; floor: number; reflets: number }
  | { kind: 'invalid' };

// Le format historique des sauvegardes autorise les champs absents et les
// nombres finis positifs ou nuls. Le zéro d'étage signifie historiquement
// l'étage de départ ; garder le raw intact tant qu'aucun geste ne le modifie.
function lireSonges(key: string): LectureSonges {
  try {
    const texte = localStorage.getItem(key);
    const raw: unknown = texte === null ? {} : JSON.parse(texte);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { kind: 'invalid' };
    const donnees = raw as Record<string, unknown>;
    const lire = (champ: string, initial: number): number | null => {
      if (!Object.prototype.hasOwnProperty.call(donnees, champ)) return initial;
      const valeur = donnees[champ];
      return typeof valeur === 'number' && Number.isFinite(valeur) && valeur >= 0 ? valeur : null;
    };
    const floor = lire('floor', 200), reflets = lire('reflets', 0);
    if (floor === null || reflets === null) return { kind: 'invalid' };
    return { kind: 'valid', raw: donnees, floor: floor === 0 ? 200 : floor, reflets };
  } catch {
    return { kind: 'invalid' };
  }
}

// L'événement storage ne revient pas à la fenêtre qui écrit. Les instances
// de ce suivi dans la même fenêtre relisent aussi après une écriture réussie.
const changementsSonges = new Set<(key: string) => void>();
function signalerSonges(key: string) {
  for (const listener of [...changementsSonges]) {
    try { listener(key); } catch { /* Le stockage a déjà été mis à jour. */ }
  }
}

function SuiviSonges({ profile }: { profile: CharacterProfile }) {
  const stateKey = `dodex_dreams_run_${profile.id}`;
  const [lecture, montrerLecture] = useState<LectureSonges>(() => lireSonges(stateKey));
  const [erreur, montrerErreur] = useState('');
  const actif = useRef(false);

  useLayoutEffect(() => {
    actif.current = true;
    const relire = () => {
      if (!actif.current) return;
      montrerLecture(lireSonges(stateKey));
      montrerErreur('');
    };
    const local = (key: string) => { if (key === stateKey) relire(); };
    const distant = (event: StorageEvent) => {
      // newValue peut dater d'avant une autre écriture ; le disque fait foi.
      if (event.key === stateKey || event.key === null) relire();
    };
    changementsSonges.add(local);
    window.addEventListener('storage', distant);
    relire();
    return () => {
      actif.current = false;
      changementsSonges.delete(local);
      window.removeEventListener('storage', distant);
    };
  }, [stateKey]);

  function modifier(champ: 'floor' | 'reflets', intention: (actuel: number) => number) {
    // Une ancienne instance (même personnage après A → B → A) n'a plus
    // le droit d'appliquer un geste. Pas d'écriture dans un updater React.
    if (!actif.current) return;
    const actuelle = lireSonges(stateKey);
    montrerLecture(actuelle);
    if (actuelle.kind !== 'valid') return;
    const valeur = intention(actuelle[champ]);
    if (!Number.isFinite(valeur) || valeur < 0) {
      montrerErreur('Valeur non enregistrée : nombre invalide.');
      return;
    }
    if (valeur === actuelle[champ]) {
      montrerErreur('');
      return;
    }
    // Modifier uniquement le champ visé à partir du raw actuel. Les valeurs
    // historiques et les autres champs d'une autre fenêtre restent intacts.
    // localStorage ne fournit pas de verrou atomique entre fenêtres.
    try {
      localStorage.setItem(stateKey, JSON.stringify({ ...actuelle.raw, [champ]: valeur }));
      montrerLecture(lireSonges(stateKey));
      montrerErreur('');
      signalerSonges(stateKey);
    } catch {
      montrerLecture(lireSonges(stateKey));
      montrerErreur('Modification non confirmée : stockage local indisponible.');
    }
  }

  const floor = lecture.kind === 'valid' ? lecture.floor : null;
  const reflets = lecture.kind === 'valid' ? lecture.reflets : null;
  const echelle = floor === null ? null : Math.round(100 + Math.max(0, floor - 200) * 1.45);
  const floorScalePct = echelle !== null && Number.isFinite(echelle) ? echelle : null;
  const message = lecture.kind === 'invalid'
    ? 'Suivi local illisible : aucune valeur inventée ni écrite.'
    : erreur;

  return (
    <>
      {message && <p role="alert" style={{ fontSize: 12, color: 'var(--kg-text-muted)' }}>{message}</p>}
      {/* Live Run Tracker Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 10 }}>
        <div className="dodex-surface-quiet" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>
              Étage actuel ({profile.name})
            </div>
            <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, color: '#fff', marginTop: 2 }}>
              {floor === null ? 'Étage indisponible' : `Étage ${floor}`}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="dofus-btn" style={{ padding: '4px 9px' }} disabled={floor === null} onClick={() => modifier('floor', f => Math.max(200, f - 1))}>
              -1
            </button>
            <button type="button" className="dofus-btn dofus-btn-primary" style={{ padding: '4px 9px' }} disabled={floor === null} onClick={() => modifier('floor', f => Math.max(200, f + 1))}>
              +1
            </button>
          </div>
        </div>

        <div className="dodex-surface-quiet" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>
            Reflets Oniriques en poche
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <img src={DOFUS_UI_ICONS.refletOnirique} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
            <input
              type="number"
              min={0}
              step={50}
              className="dofus-input tabular-nums"
              style={{ width: 120, padding: '4px 8px', fontSize: 13, fontWeight: 700 }}
              value={reflets ?? ''}
              disabled={reflets === null}
              onChange={(e) => {
                const valeur = e.target.value === '' ? 0 : Number(e.target.value);
                modifier('reflets', () => Number.isFinite(valeur) ? Math.max(0, valeur) : NaN);
              }}
            />
          </div>
        </div>

        <div className="dodex-surface-quiet" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--kg-text-dim)', textTransform: 'uppercase' }}>
            Scaling estimé des monstres
          </div>
          <div className="tabular-nums" style={{ fontSize: 21, fontWeight: 800, color: floor === null ? 'var(--kg-text-muted)' : floor >= 325 ? '#fb7185' : floor >= 270 ? '#fbbf24' : '#34d399', marginTop: 2 }}>
            {floorScalePct === null ? '—' : `~${floorScalePct}%`}
          </div>
          <div style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
            {floorScalePct === null || floor === null ? 'Estimation indisponible' : floor < 270 ? 'Zone farm fluide (focus DPS)' : floor < 330 ? 'Pense aux bonus Vita + Rés' : 'Très haute difficulté — évite les Cauchemars mortels'}
          </div>
        </div>
      </div>
    </>
  );
}

export const DreamsView: React.FC<DreamsViewProps> = ({ profile, onTravel }) => {
  const [modSearch, setModSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'Tous' | DreamModifier['tier']>('Tous');
  const [bossFilter, setBossFilter] = useState<'Tous' | 'Free Loot' | 'Gérable' | 'À éviter 300+'>('Tous');
  const [archetype, setArchetype] = useState<'distance' | 'melee' | 'tank'>('distance');

  const filteredModifiers = useMemo(() => {
    const q = modSearch.trim().toLowerCase();
    return DREAM_MODIFIERS.filter((m) => {
      if (tierFilter !== 'Tous' && m.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.effect.toLowerCase().includes(q) ||
        m.counter.toLowerCase().includes(q)
      );
    });
  }, [modSearch, tierFilter]);

  const filteredBosses = useMemo(
    () =>
      DREAM_BOSS_TIERS.filter((b) =>
        bossFilter === 'Tous' ? true : b.tier === bossFilter
      ),
    [bossFilter]
  );

  const dangerColor = (d: DreamModifier['danger']) =>
    d === 'Sûr' ? '#34d399' : d === 'Prudence' ? '#fbbf24' : '#fb7185';

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 24 }}>
      {/* Editorial Header */}
      <div
        className="dodex-page-header"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '2px 2px 14px',
        }}
      >
        <div>
          <h2
            className="font-dofus"
            style={{
              fontSize: 21,
              fontWeight: 800,
              color: '#faf9fd',
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              letterSpacing: '-0.025em',
            }}
          >
            <img src={DOFUS_UI_ICONS.songesInfinis} alt="" style={{ width: 24, height: 24, objectFit: 'contain' }} />
            Assistant Songes Infinis (PvM 200)
          </h2>
          <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
            Modificateurs de salles (Rêves, Paradoxes, Cauchemars), tier-list Boss et priorités d'achat des bonus.
          </p>
        </div>

        <CoordChip x={-2} y={-2} label="Accès Songes (Zaap)" onTravel={onTravel} />
      </div>

      <SuiviSonges key={profile.id} profile={profile} />

      {/* Modifiers Encyclopedia */}
      <div className="dodex-surface-quiet" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={15} style={{ color: 'var(--kg-accent)' }} />
            <span className="font-dofus" style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>
              Modificateurs de Salles ({filteredModifiers.length})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <ChoicePanel label="Palier" value={tierFilter} onSelect={setTierFilter}
              options={(['Tous','Rêve','Paradoxe','Cauchemar'] as const).map(id => ({id,label:id}))}/>
            <div style={{ position: 'relative', width: 200 }}>
              <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-dim)' }} />
              <input
                type="text"
                className="dofus-input"
                style={{ paddingLeft: 28, fontSize: 11.5 }}
                placeholder="Chercher un modificateur…"
                value={modSearch}
                onChange={(e) => setModSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(295px, 1fr))', gap: 9 }}>
          {filteredModifiers.map((m) => {
            const col = dangerColor(m.danger);
            return (
              <div
                key={m.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 11,
                  background: 'rgba(255,255,255,0.025)',
                  border: `1px solid ${m.danger === 'Mortel' ? 'rgba(244,63,94,0.28)' : 'rgba(255,255,255,0.065)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{m.name}</span>
                  <span
                    style={{
                      fontSize: 9.5,
                      fontWeight: 800,
                      padding: '1.5px 7px',
                      borderRadius: 99,
                      background: `${col}1d`,
                      color: col,
                      border: `1px solid ${col}44`,
                    }}
                  >
                    {m.tier} · {m.danger}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: '#d7d5e2', lineHeight: 1.4 }}>{m.effect}</div>
                <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', lineHeight: 1.4, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                  <strong style={{ color: '#c4b5fd' }}>Contre :</strong> {m.counter}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom 2-column: Boss Tier List + Bonus Purchase Priorities */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14 }}>
        {/* Boss Tier List */}
        <div className="dodex-surface-quiet" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <span className="font-dofus" style={{ fontSize: 14.5, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
              <Swords size={15} style={{ color: 'var(--kg-accent)' }} />
              Choix des Boss en Songes
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <ChoicePanel label="Difficulté" value={bossFilter} onSelect={setBossFilter}
                options={(['Tous','Free Loot','Gérable','À éviter 300+'] as const).map(id => ({id,label:id}))}/>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 330, overflowY: 'auto' }}>
            {filteredBosses.map((b) => {
              const col = b.tier === 'Free Loot' ? '#34d399' : b.tier === 'Gérable' ? '#fbbf24' : '#fb7185';
              return (
                <div
                  key={b.name}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 9,
                    background: 'rgba(255,255,255,0.025)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {b.tier === 'Free Loot' ? (
                        <CheckCircle2 size={12} style={{ color: col }} />
                      ) : b.tier === 'À éviter 300+' ? (
                        <AlertTriangle size={12} style={{ color: col }} />
                      ) : (
                        <Flame size={12} style={{ color: col }} />
                      )}
                      {b.name}
                    </span>
                    <span style={{ fontSize: 9.5, fontWeight: 800, color: col }}>{b.tier}</span>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--kg-text-muted)', marginTop: 3 }}>{b.reason}</div>
                  {b.dangerWith && b.dangerWith.length > 0 && (
                    <div style={{ fontSize: 10, color: '#fda4af', marginTop: 3 }}>
                      Éviter avec : {b.dangerWith.join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bonus Purchase Priority Guide */}
        <div className="dodex-surface-quiet" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <span className="font-dofus" style={{ fontSize: 14.5, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 7 }}>
              <Shield size={15} style={{ color: 'var(--kg-accent)' }} />
              Priorités d'achat des Bonus
            </span>
            <SectionNav variant="studio-seg-track" label="Archétype">
              {(
                [
                  { id: 'distance', label: 'Distance' },
                  { id: 'melee', label: 'Mêlée' },
                  { id: 'tank', label: 'Tank / Panda' },
                ] as const
              ).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setArchetype(a.id)}
                  className={`studio-seg-tab ${archetype === a.id ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 10.5 }}
                >
                  {a.label}
                </button>
              ))}
            </SectionNav>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {DREAM_BONUS_PRIORITIES[archetype].map((p) => (
              <div
                key={p.stat}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.025)',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: '#fff' }}>{p.stat}</span>
                  <span className="dofus-badge dofus-badge-gold">{p.priority}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 4 }}>{p.why}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
