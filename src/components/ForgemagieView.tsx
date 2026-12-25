import { FilterGroup } from './EclipseNav';
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, History, Info, Loader2, RotateCcw, Search, Wrench } from 'lucide-react';
import { Flame, Sparkles } from './DofusGlyphs';
import { LiveItemDetail, searchEquipmentItems } from '../services/dofusdb';
import { RUNE_WEIGHT_MAP } from '../data/wantedAndJobs';
import { DOFUS_UI_ICONS } from '../data/uiIcons';

interface FmLogEntry {
  id: number;
  label: string;
  outcome: 'sc' | 'sn' | 'ec';
  deltaPuits: number;
  resultingPuits: number;
}

interface QuickRuneBtn {
  id: string;
  label: string;
  weight: number;
  color: string;
  category: 'major' | 'combat' | 'elem';
}

const QUICK_RUNES: QuickRuneBtn[] = [
  { id: 'pa', label: 'Ga Pa (PA)', weight: 100, color: '#38bdf8', category: 'major' },
  { id: 'pm', label: 'Ga Pme (PM)', weight: 90, color: '#34d399', category: 'major' },
  { id: 'po', label: 'Po (Portée)', weight: 51, color: '#fbbf24', category: 'major' },
  { id: 'invo', label: 'Invo', weight: 30, color: '#fb923c', category: 'major' },
  { id: 'do', label: 'Do (+1)', weight: 20, color: '#f472b6', category: 'combat' },
  { id: 'cri', label: 'Cri (1%)', weight: 10, color: '#f43f5e', category: 'combat' },
  { id: 'ra-vi', label: 'Ra Vi (+50)', weight: 10, color: '#ef4444', category: 'combat' },
  { id: 'ra-elem', label: 'Ra Élém (+10)', weight: 10, color: '#a855f7', category: 'elem' },
  { id: 'ret', label: 'Ret/Esq (+1)', weight: 7, color: '#818cf8', category: 'combat' },
  { id: 'reper', label: 'Ré Per (1%)', weight: 6, color: '#2dd4bf', category: 'combat' },
  { id: 'docri', label: 'Do Cri / Élém', weight: 5, color: '#fb7185', category: 'combat' },
  { id: 'tac', label: 'Tac / Fui (+1)', weight: 4, color: '#94a3b8', category: 'combat' },
  { id: 'pa-vi', label: 'Pa Vi (+15)', weight: 3, color: '#f87171', category: 'elem' },
  { id: 'pa-elem', label: 'Pa Élém (+3)', weight: 3, color: '#c084fc', category: 'elem' },
  { id: 'sa', label: 'Sa (+1)', weight: 3, color: '#a78bfa', category: 'elem' },
  { id: 'pui', label: 'Pui (+1)', weight: 2, color: '#facc15', category: 'elem' },
  { id: 'vi', label: 'Vi (+5)', weight: 1, color: '#fca5a5', category: 'elem' },
];

export const ForgemagieView: React.FC = () => {
  const [puits, setPuits] = useState<number>(0);
  const [logs, setLogs] = useState<FmLogEntry[]>([]);
  const [itemQuery, setItemQuery] = useState('Anneau');
  const [itemResults, setItemResults] = useState<LiveItemDetail[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedItem, setSelectedItem] = useState<LiveItemDetail | null>(null);
  const [exoTarget, setExoTarget] = useState<'PA' | 'PM' | 'PO' | 'Vita' | 'Trans'>('PA');
  const [customDelta, setCustomDelta] = useState<string>('');

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      setSearching(true);
      searchEquipmentItems(itemQuery.trim() || 'Anneau', [], { maxLevel: 200, limit: 12 })
        .then(({ items: res }) => {
          if (!active) return;
          setItemResults(res);
          if (!selectedItem && res.length > 0) setSelectedItem(res[0]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 260);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [itemQuery]);

  const applyEvent = (label: string, delta: number, outcome: FmLogEntry['outcome']) => {
    setPuits((prev) => {
      const next = Math.max(0, Math.round((prev + delta) * 10) / 10);
      setLogs((old) => [
        { id: Date.now() + Math.random(), label, outcome, deltaPuits: delta, resultingPuits: next },
        ...old.slice(0, 29),
      ]);
      return next;
    });
  };

  const handleReset = () => {
    setPuits(0);
    setLogs([]);
  };

  const undoLast = () => {
    if (logs.length === 0) return;
    const [, ...rest] = logs;
    setLogs(rest);
    setPuits(rest.length > 0 ? rest[0].resultingPuits : 0);
  };

  const itemRunesBreakdown = useMemo(() => {
    if (!selectedItem) return [];
    return Object.entries(selectedItem.numericStats || {})
      .map(([cidStr, val]) => {
        const cid = Number(cidStr);
        const spec = RUNE_WEIGHT_MAP[cid];
        if (!spec || val <= 0) return null;
        return {
          cid,
          label: spec.label,
          maxRoll: val,
          unitWeight: spec.weight,
          lineWeight: Math.round(val * spec.weight * 10) / 10,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.unitWeight - a.unitWeight);
  }, [selectedItem]);

  const puitsColor = puits >= 50 ? '#34d399' : puits >= 15 ? '#fbbf24' : puits > 0 ? '#fb923c' : '#71717a';
  const maxSinkGauge = Math.min(100, Math.round((puits / 100) * 100));

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header */}
      <div
        className="dodex-page-header"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '2px 2px 12px',
        }}
      >
        <div>
          <h3 className="font-dofus" style={{ fontSize: 18, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src={DOFUS_UI_ICONS.runeGaPa} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
            Forgemagie · Calcul du puits
          </h3>
          <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
            Suis ton puits en direct à la rune près pendant tes sessions FM / Over Vita / Exo PA-PM.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <button type="button" className="dofus-btn" onClick={undoLast} disabled={logs.length === 0}>
            Annuler dernière rune
          </button>
          <button type="button" className="dofus-btn" onClick={handleReset} style={{ color: '#fda4af' }}>
            <RotateCcw size={12} /> Remettre puits à 0
          </button>
        </div>
      </div>

      {/* Main 2-Column FM Workbench */}
      <div className="forge-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(270px, 0.9fr)', gap: 14 }}>
        {/* LEFT: LIVE PUITS GAUGE + RUNE CONSOLE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Live Puits Meter */}
          <div
            className="dodex-surface-quiet forge-meter"
            style={{
              padding: 15,
              borderColor: puits > 0 ? `${puitsColor}55` : undefined,
              display: 'flex',
              flexDirection: 'column',
              gap: 11,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--kg-text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Puits disponible
                </div>
                <div key={puits} className="tabular-nums" style={{ fontSize: 32, fontWeight: 900, color: puitsColor, lineHeight: 1.1, marginTop: 2 }}>
                  {puits.toFixed(1)} <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--kg-text-muted)' }}>pts de poids</span>
                </div>
              </div>

              {/* Quick Sink Drop Triggers (when a major line drops in-game!) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--kg-text-muted)' }}>
                  Une grosse ligne vient de sauter ? (+Puits)
                </span>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="dofus-btn dofus-btn-accent"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => applyEvent('Chute PA (+100)', 100, 'sn')}
                  >
                    +100 PA
                  </button>
                  <button
                    type="button"
                    className="dofus-btn dofus-btn-accent"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => applyEvent('Chute PM (+90)', 90, 'sn')}
                  >
                    +90 PM
                  </button>
                  <button
                    type="button"
                    className="dofus-btn dofus-btn-accent"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => applyEvent('Chute PO (+51)', 51, 'sn')}
                  >
                    +51 PO
                  </button>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '4px 9px', fontSize: 11, color: 'var(--kg-bright)' }}
                    onClick={() => applyEvent('Chute Invo (+30)', 30, 'sn')}
                  >
                    +30 Invo
                  </button>
                </div>
              </div>
            </div>

            {/* Visual Sink Bar */}
            <div style={{ height: 8, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${maxSinkGauge}%`,
                  height: '100%',
                  borderRadius: 99,
                  background: `linear-gradient(90deg, ${puitsColor} 0%, var(--kg-accent) 100%)`,
                  transition: 'width 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--kg-text-muted)' }}>
              <span>
                {puits === 0 ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <AlertTriangle size={12} style={{ color: '#fbbf24' }} /> Puits vide — la prochaine rune neutre/échec fera sauter des stats.
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#a7f3d0' }}>
                    <CheckCircle2 size={12} style={{ color: '#34d399' }} /> Tu peux passer jusqu'à ~{Math.floor(puits / 10)} Ra Vi (ou {Math.floor(puits / 3)} Pa Vi) en sécurité !
                  </span>
                )}
              </span>
              <span className="tabular-nums" style={{ fontSize: 10.5 }}>
                {logs.length} actions
              </span>
            </div>
          </div>

          {/* Interactive Rune Console (Consume Puits on SN / EC) */}
          <div className="dodex-surface-quiet" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Flame size={14} style={{ color: 'var(--kg-accent)' }} />
                Runes · Clic pour déduire le poids, Maj + clic pour un succès critique
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <input
                  type="number"
                  step="0.5"
                  placeholder="± pts"
                  className="dofus-input tabular-nums"
                  style={{ width: 64, padding: '2.5px 6px', fontSize: 10.5, textAlign: 'center' }}
                  value={customDelta}
                  onChange={(e) => setCustomDelta(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customDelta.trim()) {
                      const val = Number(customDelta);
                      if (Number.isFinite(val) && val !== 0) {
                        applyEvent(`Ajustement manuel (${val > 0 ? `+${val}` : val})`, val, 'sn');
                        setCustomDelta('');
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  className="dofus-btn"
                  style={{ padding: '2.5px 7px', fontSize: 10 }}
                  onClick={() => {
                    const val = Number(customDelta);
                    if (Number.isFinite(val) && val !== 0) {
                      applyEvent(`Ajustement manuel (${val > 0 ? `+${val}` : val})`, val, 'sn');
                      setCustomDelta('');
                    }
                  }}
                >
                  Appliquer
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 7 }}>
              {QUICK_RUNES.map((r) => {
                const safe = puits >= r.weight;
                return (
                  <button
                    key={r.id} className="forge-rune" data-covered={safe}
                    type="button"
                    onClick={(e) => {
                      if (e.shiftKey) {
                        applyEvent(`${r.label} (SC)`, 0, 'sc');
                      } else {
                        applyEvent(`${r.label} (-${r.weight})`, -r.weight, 'sn');
                      }
                    }}
                    style={{
                      padding: '8px 9px',
                      borderRadius: 9,
                      textAlign: 'left',
                      cursor: 'pointer',
                      border: safe
                        ? `1px solid ${r.color}55`
                        : '1px solid rgba(255,255,255,0.065)',
                      background: safe ? `${r.color}12` : 'rgba(255,255,255,0.02)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 5,
                      transition: 'transform 0.12s ease',
                    }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#fff' }}>{r.label}</span>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        color: r.color,
                        background: `${r.color}1a`,
                        padding: '1px 5px',
                        borderRadius: 5,
                      }}
                    >
                      -{r.weight}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live FM Log */}
          <div className="dodex-surface-quiet" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
              <History size={13} style={{ color: 'var(--kg-accent)' }} />
              Historique de la session FM
            </div>
            {logs.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--kg-text-dim)', padding: '6px 0' }}>
                Clique sur « +100 PA / +90 PM / +51 PO » quand une grosse stat tombe, puis clique tes runes pour suivre le reliquat.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 155, overflowY: 'auto' }}>
                {logs.map((lg) => (
                  <div
                    key={lg.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4.5px 8px',
                      borderRadius: 7,
                      background: 'rgba(255,255,255,0.025)',
                      fontSize: 11,
                    }}
                  >
                    <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{lg.label}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        className="tabular-nums"
                        style={{
                          fontWeight: 700,
                          color: lg.deltaPuits > 0 ? '#34d399' : lg.deltaPuits === 0 ? '#c4b5fd' : '#fb7185',
                        }}
                      >
                        {lg.deltaPuits > 0 ? `+${lg.deltaPuits}` : lg.deltaPuits}
                      </span>
                      <span className="tabular-nums" style={{ color: 'var(--kg-text-muted)', minWidth: 52, textAlign: 'right' }}>
                        → {lg.resultingPuits.toFixed(1)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: ITEM WEIGHT INSPECTOR + EXO STRATEGY GUIDE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* DofusDB Item Weight Inspector */}
          <div className="dodex-surface-quiet" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={13} style={{ color: 'var(--kg-accent)' }} />
              Inspecteur de Poids d'Item (DofusDB)
            </div>
            <div style={{ position: 'relative' }}>
              <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--kg-text-dim)' }} />
              <input
                type="text"
                className="dofus-input"
                style={{ paddingLeft: 28, fontSize: 11 }}
                placeholder="Ex: Alliance Gloursonne, Anneau Padgref…"
                value={itemQuery}
                onChange={(e) => setItemQuery(e.target.value)}
              />
            </div>

            {searching ? (
              <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', padding: 10, textAlign: 'center' }}>
                <Loader2 size={13} style={{ animation: 'spin 1s linear infinite', display: 'inline', marginRight: 5 }} />
                Chargement…
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 3 }}>
                {itemResults.slice(0, 6).map((it) => {
                  const active = selectedItem?.id === it.id;
                  return (
                    <button
                      key={it.id} className="forge-item"
                      type="button"
                      onClick={() => setSelectedItem(it)}
                      title={`${it.name} (Niv. ${it.level})`}
                      style={{
                        padding: 5,
                        borderRadius: 8,
                        cursor: 'pointer',
                        flexShrink: 0,
                        border: active ? '1.5px solid var(--kg-accent)' : '1px solid rgba(255,255,255,0.07)',
                        background: active ? 'color-mix(in srgb, var(--kg-accent) 18%, transparent)' : 'rgba(255,255,255,0.025)',
                      }}
                    >
                      <img src={it.iconUrl} alt={it.name} style={{ width: 28, height: 28, objectFit: 'contain' }} />
                    </button>
                  );
                })}
              </div>
            )}

            {selectedItem && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
                  {selectedItem.name} <span style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>Niv. {selectedItem.level}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 195, overflowY: 'auto' }}>
                  {itemRunesBreakdown.map((b) => (
                    <div
                      key={b.cid}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '4px 8px',
                        borderRadius: 7,
                        background: 'rgba(255,255,255,0.025)',
                        fontSize: 10.5,
                      }}
                    >
                      <span style={{ color: '#e2e8f0' }}>
                        <strong>{b.maxRoll}</strong> {b.label}
                      </span>
                      <span className="tabular-nums" style={{ color: 'var(--kg-accent)', fontWeight: 700 }}>
                        {b.unitWeight}/u • {b.lineWeight} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Exo Cheat Sheet */}
          <div className="dodex-surface-quiet" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Info size={13} style={{ color: 'var(--kg-accent)' }} />
                Méthode Pro Exo / Over
              </span>
              <FilterGroup label="Objectif de forgemagie" mini style={{ display: 'flex', gap: 3 }}>
                {(['PA', 'PM', 'PO', 'Vita', 'Trans'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={exoTarget === t} onClick={() => setExoTarget(t)}
                    style={{
                      padding: '2.5px 7px',
                      borderRadius: 6,
                      fontSize: 10,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: exoTarget === t ? '1px solid var(--kg-accent)' : '1px solid rgba(255,255,255,0.08)',
                      background: exoTarget === t ? 'color-mix(in srgb, var(--kg-accent) 22%, transparent)' : 'transparent',
                      color: exoTarget === t ? '#fff' : 'var(--kg-text-muted)',
                    }}
                  >
                    {t}
                  </button>
                ))}
              </FilterGroup>
            </div>

            <div style={{ fontSize: 11, color: 'var(--kg-text-muted)', lineHeight: 1.48, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {exoTarget === 'Trans' ? (
                <>
                  <div>• <strong style={{ color: '#fff' }}>Runes de Transcendance (100 %) :</strong> passent à coup sûr si l'objet n'a aucun over/exo, mais <strong style={{ color: '#fda4af' }}>verrouillent définitivement</strong> la forgemagie de l'item.</div>
                  <div>• <strong style={{ color: '#fff' }}>Meilleurs choix monocompte :</strong> <span style={{ color: '#c4b5fd' }}>Ta Ré Per (+2 % Rés)</span>, <span style={{ color: '#c4b5fd' }}>Ta Do Cri (+5)</span>, <span style={{ color: '#c4b5fd' }}>Ta Vi (+150 Vita)</span> sur les pièces sans exo PA/PM !</div>
                </>
              ) : exoTarget === 'PA' || exoTarget === 'PM' ? (
                <>
                  <div>• <strong style={{ color: '#fff' }}>Chance fixe :</strong> 1 % de Succès Critique (1 sur 100 en moyenne). Le puits n'augmente PAS le taux d'exo PA/PM.</div>
                  <div>• <strong style={{ color: '#fff' }}>Avant la tentative :</strong> remonte un jet propre (95 %+ sur les lignes clés) et laisse les petites lignes à la fin.</div>
                  <div>• <strong style={{ color: '#fff' }}>Après un échec :</strong> le jet perd jusqu'à 100 pts de poids. Remonte toujours les lignes chères (Crit, Do, %Rés) avant la Vitalité.</div>
                </>
              ) : exoTarget === 'PO' ? (
                <>
                  <div>• <strong style={{ color: '#fff' }}>Poids 51 :</strong> passe facilement si tu as un puits PA/PM, ou ~2 % sans puits sur un anneau propre.</div>
                  <div>• <strong style={{ color: '#fff' }}>Astuce :</strong> utilise le puits d'un PO qui saute (+51) pour remonter Crit / Do Crit / %Rés gratuitement avant de repasser le PO.</div>
                </>
              ) : (
                <>
                  <div>• <strong style={{ color: '#fff' }}>Over Vita optimal :</strong> fais volontairement sauter un PO (+51) ou une Invo (+30), passe tes Ra Vi (+50 = 10 pts) puis remets la ligne !</div>
                  <div>• <strong style={{ color: '#fff' }}>Limite d'over :</strong> maximum 101 pts de poids total en over/exo sur un objet (soit ~+505 Vita théorique max sur un item sans Vita).</div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
