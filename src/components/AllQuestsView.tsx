import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Compass, Loader2, Pin, Search, Layers } from 'lucide-react';
import { CharacterProfile, DofusCategory, LiveQuestSummary } from '../types/dofus';
import { fetchQuestCategories, searchQuests } from '../services/dofusdb';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { DofusPicker } from './DofusPicker';

interface AllQuestsViewProps {
  profile: CharacterProfile;
  onToggleQuest: (questId: number) => void;
  onTogglePin: (questId: number) => void;
  onOpenLiveQuest: (questId: number) => void;
}

export const AllQuestsView: React.FC<AllQuestsViewProps> = ({
  profile,
  onToggleQuest,
  onTogglePin,
  onOpenLiveQuest,
}) => {
  const [categories, setCategories] = useState<DofusCategory[]>([]);
  const [selectedCat, setSelectedCat] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [levelMax, setLevelMax] = useState(200);
  const [hideDone, setHideDone] = useState(false);
  const [quests, setQuests] = useState<LiveQuestSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const LIMIT = 30;

  useEffect(() => {
    fetchQuestCategories().then(setCategories);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      searchQuests({
        query,
        categoryId: selectedCat,
        levelMax,
        skip: page * LIMIT,
        limit: LIMIT,
      })
        .then((res) => {
          setQuests(res.quests);
          setTotal(res.total);
        })
        .catch((err) => setError(err?.message || 'Erreur de connexion à DofusDB'))
        .finally(() => setLoading(false));
    }, 240);

    return () => clearTimeout(timer);
  }, [query, selectedCat, levelMax, page]);

  const catName = (id: number) => categories.find((c) => c.id === id)?.name || `Zone #${id}`;
  const displayed = hideDone
    ? quests.filter((q) => !profile.completedQuestIds.includes(q.id))
    : quests;

  return (
    <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 15, paddingBottom: 22 }}>
      <div className="dodex-page-header" style={{ padding: '2px 2px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <img src={DOFUS_UI_ICONS.questsScroll} alt="" style={{ width: 34, height: 34, objectFit: 'contain' }} />
            <div>
              <h2 className="font-dofus" style={{ fontSize: 21, fontWeight: 800, color: '#faf9fd', letterSpacing: '-0.025em' }}>
                Quêtes — DofusDB Live
              </h2>
              <p style={{ fontSize: 12, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                {total.toLocaleString('fr-FR')} quêtes synchronisées en direct — étapes, PNJ, objets & captures de maps.
              </p>
            </div>
          </div>
          <span className="dofus-badge dofus-badge-green">
            {profile.completedQuestIds.length} validées sur {profile.name}
          </span>
        </div>

        {/* Search & Filters */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 8, marginTop: 12 }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--kg-text-muted)',
              }}
            />
            <input
              type="text"
              className="dofus-input"
              style={{ paddingLeft: 32 }}
              placeholder="Rechercher une quête (ex: dragon, wabbit, astrub, pandala, moisson...)"
              value={query}
              onChange={(e) => {
                setPage(0);
                setQuery(e.target.value);
              }}
            />
          </div>

          <div style={{ width: 210 }}>
            <DofusPicker
              compact
              value={selectedCat ? String(selectedCat) : ''}
              options={[
                { value: '', label: `Toutes les zones (${categories.length})`, iconUrl: DOFUS_UI_ICONS.questsScroll },
                ...categories.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
              onChange={(val) => {
                setPage(0);
                setSelectedCat(val ? Number(val) : null);
              }}
            />
          </div>

          <div style={{ width: 140 }}>
            <DofusPicker
              compact
              searchable={false}
              value={String(levelMax)}
              options={[
                { value: '200', label: 'Tous niveaux' },
                { value: '50', label: 'Niv. ≤ 50' },
                { value: '100', label: 'Niv. ≤ 100' },
                { value: '150', label: 'Niv. ≤ 150' },
                { value: '190', label: 'Niv. ≤ 190' },
              ]}
              onChange={(val) => {
                setPage(0);
                setLevelMax(Number(val));
              }}
            />
          </div>
        </div>

        <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--kg-text-muted)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={hideDone}
              onChange={(e) => setHideDone(e.target.checked)}
              style={{ accentColor: 'var(--kg-accent)' }}
            />
            Masquer les quêtes déjà complétées sur {profile.name}
          </label>
          <span style={{ fontSize: 11, color: 'var(--kg-text-dim)' }}>
            Page {page + 1} / {Math.max(1, Math.ceil(total / LIMIT))}
          </span>
        </div>
      </div>

      {error && (
        <div className="dofus-panel" style={{ padding: 12, color: '#fca5a5', fontSize: 12 }}>
          Erreur de synchronisation : {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 40, color: 'var(--kg-text-muted)' }}>
          <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
          <span>Chargement des quêtes officielles...</span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {displayed.map((q) => {
            const done = profile.completedQuestIds.includes(q.id);
            const pinned = profile.pinnedQuestIds.includes(q.id);
            return (
              <div
                key={q.id}
                className="dofus-panel"
                style={{
                  padding: '9px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  cursor: 'pointer',
                  opacity: done ? 0.62 : 1,
                  borderColor: done ? 'color-mix(in srgb, var(--kg-secondary) 40%, transparent)' : undefined,
                }}
                onClick={() => onOpenLiveQuest(q.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <button
                    type="button"
                    className="dofus-btn-icon"
                    style={{ color: done ? 'var(--kg-secondary)' : 'var(--kg-text-muted)' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleQuest(q.id);
                    }}
                    title="Cocher la quête"
                  >
                    {done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                  </button>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: '#fff',
                        textDecoration: done ? 'line-through' : 'none',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {q.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                      <span className="dofus-badge">{catName(q.categoryId)}</span>
                      <span className="dofus-badge dofus-badge-gold">Niv. {q.levelMin}</span>
                      {q.isDungeonQuest && <span className="dofus-badge">Donjon</span>}
                      {q.isPartyQuest && <span className="dofus-badge">Groupe</span>}
                      <span style={{ fontSize: 10.5, color: 'var(--kg-text-dim)' }}>#{q.id}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className={`dofus-btn-icon ${pinned ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePin(q.id);
                    }}
                    title="Épingler"
                  >
                    <Pin size={13} />
                  </button>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '5px 9px', fontSize: 11 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenLiveQuest(q.id);
                    }}
                  >
                    <Layers size={12} /> Guide
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {total > LIMIT && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 6 }}>
          <button
            type="button"
            className="dofus-btn"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Précédent
          </button>
          <button
            type="button"
            className="dofus-btn"
            disabled={(page + 1) * LIMIT >= total}
            onClick={() => setPage((p) => p + 1)}
          >
            Suivant
          </button>
        </div>
      )}
    </div>
  );
};
