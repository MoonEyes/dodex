import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ClipboardPaste, Crosshair, Footprints, RotateCcw, Search, Trophy, Undo2, Zap } from 'lucide-react';
import { CheckCircle2, Compass, Loader2, Navigation, Sparkles } from './DofusGlyphs';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { findNearestZaap } from '../data/zaaps';
import {
  fetchTreasureHuntClues,
  TreasureClueCandidate,
  TreasureDirection,
  TreasureHuntLineResult,
} from '../services/dofusdb';
import { CoordChip } from './CoordChip';

interface TreasureHuntViewProps {
  onTravel: (x: number, y: number, label?: string) => void;
  compact?: boolean;
  onEnterHud?: () => void;
}

interface HuntHistoryStep {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  direction: TreasureDirection;
  clueName: string;
  distance: number;
  isPhorreur?: boolean;
}

interface PersistedHuntState {
  x: number;
  y: number;
  direction: TreasureDirection;
  autoTravel: boolean;
  history: HuntHistoryStep[];
}

type HuntScan =
  | { epoch: symbol; status: 'pending' | 'unavailable' }
  | { epoch: symbol; status: 'ready'; result: TreasureHuntLineResult };

// La réponse doit appartenir au rayon demandé, et contenir les champs
// réellement lus par l'écran. Ne pas réinterpréter un ancien rayon.
function usableScan(result: TreasureHuntLineResult, x: number, y: number, direction: TreasureDirection): boolean {
  const point = (p: { x: number; y: number; distance: number } | null) =>
    p !== null && typeof p === 'object' && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.distance);
  return !!result && result.x === x && result.y === y && result.direction === direction
    && Array.isArray(result.clues) && result.clues.every(c =>
      point(c) && Number.isFinite(c.poiId) && typeof c.name === 'string'
      && Array.isArray(c.allMatches) && c.allMatches.every(point))
    && !!result.mapsByDistance && typeof result.mapsByDistance === 'object' && !Array.isArray(result.mapsByDistance)
    && Object.values(result.mapsByDistance).every(m => m && Number.isFinite(m.poiCount));
}

const STORAGE_HUNT_STATE = 'dodex_treasure_hunt_v1';
const PHORREUR_TYPES = [
  'Phorreur sournois',
  'Phorreur baveux',
  'Phorreur chafouin',
  'Phorreur fourbe',
  'Phorreur malveillant',
  'Phorreur rusé',
];

const DIRECTIONS: Array<{
  code: TreasureDirection;
  label: string;
  short: string;
  dx: number;
  dy: number;
}> = [
  { code: 6, label: 'Nord', short: '↑', dx: 0, dy: -1 },
  { code: 4, label: 'Ouest', short: '←', dx: -1, dy: 0 },
  { code: 0, label: 'Est', short: '→', dx: 1, dy: 0 },
  { code: 2, label: 'Sud', short: '↓', dx: 0, dy: 1 },
];

function getDirMeta(code: TreasureDirection) {
  return DIRECTIONS.find((d) => d.code === code) || DIRECTIONS[0];
}

function normalizeFr(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadHuntState(): PersistedHuntState {
  try {
    const raw = localStorage.getItem(STORAGE_HUNT_STATE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return {
          x: parsed.x,
          y: parsed.y,
          direction: [0, 2, 4, 6].includes(parsed.direction) ? parsed.direction : 6,
          autoTravel: parsed.autoTravel !== false,
          history: Array.isArray(parsed.history) ? parsed.history : [],
        };
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return {
    x: -25,
    y: -36,
    direction: 6,
    autoTravel: true,
    history: [],
  };
}

function getTodayCountKey(): string {
  return `dodex_hunts_done_${new Date().toISOString().slice(0, 10)}`;
}

export const TreasureHuntView: React.FC<TreasureHuntViewProps> = ({
  onTravel,
  compact = false,
  onEnterHud,
}) => {
  const initial = useMemo(() => loadHuntState(), []);
  const [posX, setPosX] = useState<number>(initial.x);
  const [posY, setPosY] = useState<number>(initial.y);
  const [rawX, setRawX] = useState<string>(String(initial.x));
  const [rawY, setRawY] = useState<string>(String(initial.y));
  const [direction, setDirection] = useState<TreasureDirection>(initial.direction);
  const [autoTravel, setAutoTravel] = useState<boolean>(initial.autoTravel);
  const [history, setHistory] = useState<HuntHistoryStep[]>(initial.history);

  const [clueQuery, setClueQuery] = useState('');
  const [phorreurMode, setPhorreurMode] = useState(false);
  const scanEpoch = useMemo(() => Symbol('rayon'), [posX, posY, direction]);
  const [hoveredDistance, setHoveredDistance] = useState<{ epoch: symbol; distance: number } | null>(null);
  const [scan, setScan] = useState<HuntScan | null>(null);
  // Un changement de rayon retire les anciennes données dès le rendu, avant
  // même le démarrage de l'effet de lecture. A→B→A est un nouveau scan.
  const currentScan = scan?.epoch === scanEpoch ? scan : null;
  const loading = !currentScan || currentScan.status === 'pending';
  const scanUnavailable = currentScan?.status === 'unavailable';
  const lineResult = currentScan?.status === 'ready' ? currentScan.result : null;
  const committedScan = useRef<{ epoch: symbol; result: TreasureHuntLineResult | null; autoTravel: boolean; selected: boolean } | null>(null);
  useLayoutEffect(() => {
    const committed = { epoch: scanEpoch, result: lineResult, autoTravel, selected: false };
    committedScan.current = committed;
    return () => { if (committedScan.current === committed) committedScan.current = null; };
  }, [scanEpoch, lineResult, autoTravel]);
  const [completedToday, setCompletedToday] = useState<number>(() => {
    const n = Number(localStorage.getItem(getTodayCountKey()) || '0');
    return Number.isFinite(n) ? n : 0;
  });
  const [finishBanner, setFinishBanner] = useState(false);

  const clueInputRef = useRef<HTMLInputElement>(null);

  // Sync persisted hunt state cleanly between Full Mode and Compact HUD
  useEffect(() => {
    const state: PersistedHuntState = {
      x: posX,
      y: posY,
      direction,
      autoTravel,
      history: history.slice(-25),
    };
    localStorage.setItem(STORAGE_HUNT_STATE, JSON.stringify(state));
  }, [posX, posY, direction, autoTravel, history]);

  // Fetch the clues for this scan only. A late response cannot become the
  // visible result under another committed origin or direction.
  useEffect(() => {
    let active = true;
    const current = () => active && committedScan.current?.epoch === scanEpoch;
    const unavailable = () => {
      if (current()) setScan({ epoch: scanEpoch, status: 'unavailable' });
    };
    if (current()) setScan({ epoch: scanEpoch, status: 'pending' });
    try {
      void fetchTreasureHuntClues(posX, posY, direction, 1).then(res => {
        if (!current()) return;
        if (!usableScan(res, posX, posY, direction)) { unavailable(); return; }
        setScan({ epoch: scanEpoch, status: 'ready', result: res });
      }).catch(unavailable);
    } catch { unavailable(); }
    return () => { active = false; };
  }, [scanEpoch, posX, posY, direction]);

  const setCoordinates = useCallback((nx: number, ny: number) => {
    const clampedX = Math.max(-100, Math.min(100, Math.round(nx)));
    const clampedY = Math.max(-100, Math.min(100, Math.round(ny)));
    setPosX(clampedX);
    setPosY(clampedY);
    setRawX(String(clampedX));
    setRawY(String(clampedY));
  }, []);

  const handleSmartCoordInput = (axis: 'x' | 'y', val: string) => {
    // Support pasting "[-25, -36]", "-25,-36", "/travel -25 -36", etc.
    const pairMatch = val.match(/(-?\d+)\s*[,; /\s]+\s*(-?\d+)/);
    if (pairMatch) {
      const nx = Number(pairMatch[1]);
      const ny = Number(pairMatch[2]);
      if (!Number.isNaN(nx) && !Number.isNaN(ny)) {
        setCoordinates(nx, ny);
        return;
      }
    }

    if (axis === 'x') {
      setRawX(val);
      const n = Number(val.trim());
      if (val.trim() !== '' && val.trim() !== '-' && !Number.isNaN(n)) {
        setPosX(Math.max(-100, Math.min(100, Math.round(n))));
      }
    } else {
      setRawY(val);
      const n = Number(val.trim());
      if (val.trim() !== '' && val.trim() !== '-' && !Number.isNaN(n)) {
        setPosY(Math.max(-100, Math.min(100, Math.round(n))));
      }
    }
  };

  // Keyboard arrow shortcuts for rapid direction switching!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (!document.querySelector('[data-desk-page="hunt"]:not([hidden])') || document.querySelector('.ds-search, dialog[open]')) return;
      const isCoordInput = activeEl?.dataset?.huntCoord === '1';
      if (isCoordInput) return;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDirection(6);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDirection(2);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setDirection(4);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setDirection(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredClues = useMemo<TreasureClueCandidate[]>(() => {
    const list = lineResult?.clues || [];
    const normQ = normalizeFr(clueQuery);
    if (!normQ) return list;

    const tokens = normQ.split(' ').filter(Boolean);
    return list
      .filter((c) => {
        const hay = normalizeFr(c.name);
        return tokens.every((t) => hay.includes(t));
      })
      .sort((a, b) => {
        const aNorm = normalizeFr(a.name);
        const bNorm = normalizeFr(b.name);
        const aStarts = aNorm.startsWith(normQ) ? 0 : 1;
        const bStarts = bNorm.startsWith(normQ) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.distance - b.distance;
      });
  }, [lineResult, clueQuery]);

  const nearestZaap = useMemo(() => findNearestZaap(posX, posY), [posX, posY]);
  const dirMeta = getDirMeta(direction);

  const handleSelectClue = (clue: TreasureClueCandidate, overrideCoord?: { x: number; y: number; distance: number }) => {
    const committed = committedScan.current;
    if (!lineResult || !committed || committed.epoch !== scanEpoch || committed.result !== lineResult
      || committed.autoTravel !== autoTravel || committed.selected || !lineResult.clues.includes(clue)
      || (overrideCoord && !clue.allMatches.includes(overrideCoord))) return;
    // Deux activations du même résultat avant le prochain commit ne doivent
    // pas produire deux jalons/actions à partir de la même origine.
    committed.selected = true;
    const targetX = overrideCoord ? overrideCoord.x : clue.x;
    const targetY = overrideCoord ? overrideCoord.y : clue.y;
    const dist = overrideCoord ? overrideCoord.distance : clue.distance;

    const step: HuntHistoryStep = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fromX: posX,
      fromY: posY,
      toX: targetX,
      toY: targetY,
      direction,
      clueName: clue.name,
      distance: dist,
    };

    setHistory((prev) => [...prev, step]);
    setCoordinates(targetX, targetY);
    setClueQuery('');
    setHoveredDistance(null);

    if (autoTravel) {
      onTravel(targetX, targetY, clue.name);
    }
    setTimeout(() => clueInputRef.current?.focus(), 40);
  };

  const handlePhorreurJump = (steps: number, lockAsFound: boolean) => {
    const tx = posX + dirMeta.dx * steps;
    const ty = posY + dirMeta.dy * steps;

    if (lockAsFound) {
      const step: HuntHistoryStep = {
        id: `${Date.now()}-phor`,
        fromX: posX,
        fromY: posY,
        toX: tx,
        toY: ty,
        direction,
        clueName: `Phorreur (+${steps})`,
        distance: steps,
        isPhorreur: true,
      };
      setHistory((prev) => [...prev, step]);
      setCoordinates(tx, ty);
      setPhorreurMode(false);
    }

    onTravel(tx, ty, `Phorreur ${dirMeta.label} (+${steps})`);
  };

  const handleUndo = () => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCoordinates(last.fromX, last.fromY);
      setDirection(last.direction);
      return prev.slice(0, -1);
    });
  };

  const handleCompleteHunt = () => {
    const nextCount = completedToday + 1;
    setCompletedToday(nextCount);
    localStorage.setItem(getTodayCountKey(), String(nextCount));
    setHistory([]);
    setClueQuery('');
    setPhorreurMode(false);
    setFinishBanner(true);
    setTimeout(() => setFinishBanner(false), 2600);
  };

  const handleResetToMalle = () => {
    setCoordinates(-25, -36);
    setHistory([]);
    setClueQuery('');
    setPhorreurMode(false);
    if (autoTravel) {
      onTravel(-25, -36, 'Malle aux Trésors');
    }
  };

  const topMatch = filteredClues[0] || null;
  const activeRadarDist = lineResult && hoveredDistance?.epoch === scanEpoch ? hoveredDistance.distance
    : (clueQuery.trim() && topMatch ? topMatch.distance : null);

  return (
    <div
      className="anim-fade-up"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 8 : 16,
        paddingBottom: compact ? 8 : 26,
      }}
    >
      {/* OPEN EDITORIAL HEADER IN FULL MODE (compact panel in HUD/Split-View) */}
      <div
        className={compact ? 'dofus-panel-accent' : 'dodex-page-header'}
        style={{
          padding: compact ? '9px 10px' : '2px 2px 15px',
          display: 'flex',
          flexDirection: 'column',
          gap: compact ? 7 : 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 8 : 11 }}>
            <img
              src={DOFUS_UI_ICONS.treasureChest}
              alt=""
              style={{
                width: compact ? 22 : 36,
                height: compact ? 22 : 36,
                objectFit: 'contain',
                filter: 'drop-shadow(0 0 10px color-mix(in srgb, var(--kg-accent) 42%, transparent))',
              }}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <h2
                  className="font-dofus"
                  style={{ fontSize: compact ? 13.5 : 21, fontWeight: 800, color: '#faf9fd', lineHeight: 1.1, letterSpacing: '-0.025em' }}
                >
                  Chasse au Trésor
                </h2>
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: 'rgba(16, 185, 129, 0.14)',
                    border: '1px solid rgba(16, 185, 129, 0.32)',
                    color: '#6ee7b7',
                  }}
                >
                  DofusDB Live
                </span>
                {completedToday > 0 && (
                  <span
                    className="tabular-nums"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: 999,
                      background: 'color-mix(in srgb, var(--kg-accent) 16%, transparent)',
                      border: '1px solid color-mix(in srgb, var(--kg-accent) 36%, transparent)',
                      color: '#fff',
                    }}
                  >
                    <Trophy size={10} style={{ color: 'var(--kg-accent)' }} />
                    {completedToday} auj.
                  </span>
                )}
              </div>
              {!compact && (
                <p style={{ fontSize: 11.5, color: 'var(--kg-text-muted)', marginTop: 2 }}>
                  Entre ta position, choisis une direction (ou flèches clavier ↑↓←→), clique l’indice → auto-travel immédiat.
                </p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {/* Auto-Travel Toggle */}
            <button
              type="button"
              className={`dofus-btn ${autoTravel ? 'dofus-btn-emerald' : ''}`}
              style={{ padding: compact ? '4px 8px' : '5px 10px', fontSize: compact ? 10 : 11 }}
              onClick={() => setAutoTravel((v) => !v)}
              title="Envoie automatiquement /travel X Y dans Dofus dès que tu cliques sur un indice"
            >
              <Zap size={11} />
              {autoTravel ? 'Auto-Travel ON' : 'Auto-Travel OFF'}
            </button>

            <button
              type="button"
              className="dofus-btn"
              style={{ padding: compact ? '4px 8px' : '5px 10px', fontSize: compact ? 10 : 11 }}
              onClick={handleResetToMalle}
              title="Aller à la Malle aux Trésors [-25,-36] pour lancer une chasse"
            >
              <Compass size={11} style={{ color: 'var(--kg-accent)' }} />
              Malle [-25,-36]
            </button>

            {!compact && onEnterHud && (
              <button
                type="button"
                className="dofus-btn dofus-btn-primary"
                style={{ padding: '5px 10px', fontSize: 11 }}
                onClick={onEnterHud}
                title="Passer en mode HUD compact flottant pour chasser à côté du jeu"
              >
                <Sparkles size={11} /> Mode Overlay
              </button>
            )}
          </div>
        </div>

        {/* COORDINATE INPUT BAR + NEAREST ZAAP */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: compact ? '7px 8px' : '9px 12px',
            borderRadius: 10,
            background: 'rgba(0,0,0,0.42)',
            border: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: 'var(--kg-text-dim)',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              Position
            </span>

            {/* X Control */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 8,
                padding: '2px 4px',
              }}
            >
              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--kg-accent)', padding: '0 4px' }}>X</span>
              <input
                data-hunt-coord="1"
                type="text"
                value={rawX}
                onChange={(e) => handleSmartCoordInput('x', e.target.value)}
                onBlur={() => setRawX(String(posX))}
                placeholder="-25"
                style={{
                  width: compact ? 44 : 52,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: '#fff',
                  fontSize: 12.5,
                  fontWeight: 700,
                  textAlign: 'center',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </div>

            <span style={{ color: 'var(--kg-text-dim)', fontWeight: 700 }}>,</span>

            {/* Y Control */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 8,
                padding: '2px 4px',
              }}
            >
              <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--kg-secondary)', padding: '0 4px' }}>Y</span>
              <input
                data-hunt-coord="1"
                type="text"
                value={rawY}
                onChange={(e) => handleSmartCoordInput('y', e.target.value)}
                onBlur={() => setRawY(String(posY))}
                placeholder="-36"
                style={{
                  width: compact ? 44 : 52,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: '#fff',
                  fontSize: 12.5,
                  fontWeight: 700,
                  textAlign: 'center',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </div>

            <CoordChip
              x={posX}
              y={posY}
              label="Départ Chasse"
              compact
              onTravel={onTravel}
            />
            <button
              type="button"
              className="dofus-btn"
              style={{ padding: '3.5px 7px', fontSize: 10 }}
              title="Coller des coordonnées [x,y] ou /travel depuis le presse-papiers"
              onClick={async () => {
                try {
                  const txt = await navigator.clipboard.readText();
                  const m = txt.match(/(-?\d{1,3})\s*[,;\s]+\s*(-?\d{1,3})/);
                  if (m) {
                    const nx = Math.max(-100, Math.min(100, Number(m[1])));
                    const ny = Math.max(-100, Math.min(100, Number(m[2])));
                    setPosX(nx);
                    setPosY(ny);
                    setRawX(String(nx));
                    setRawY(String(ny));
                  }
                } catch {
                  // ignore clipboard permission errors
                }
              }}
            >
              <ClipboardPaste size={11} /> Coller
            </button>
          </div>

          {/* Nearest Zaap Suggestion */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 10.5, color: 'var(--kg-text-muted)' }}>
              Zaap proche :{' '}
              <strong style={{ color: '#e4e6ee' }}>{nearestZaap.zaap.name}</strong>{' '}
              <span className="tabular-nums" style={{ color: 'var(--kg-text-dim)' }}>
                ({nearestZaap.distance} maps)
              </span>
            </span>
            <CoordChip
              x={nearestZaap.zaap.x}
              y={nearestZaap.zaap.y}
              label={`Zaap ${nearestZaap.zaap.name}`}
              compact
              onTravel={onTravel}
            />
          </div>
        </div>
      </div>

      {/* FINISH TOAST BANNER */}
      {finishBanner && (
        <div
          className="dofus-panel anim-fade-up"
          style={{
            padding: '9px 12px',
            borderColor: 'rgba(16, 185, 129, 0.45)',
            background: 'rgba(16, 185, 129, 0.12)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            color: '#6ee7b7',
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          <CheckCircle2 size={15} />
          Chasse validée ! Total aujourd'hui : {completedToday} coffre{completedToday > 1 ? 's' : ''} (~{(completedToday * 65).toLocaleString('fr-FR')} Roses des Sables est.).
        </div>
      )}

      {/* MAIN INTERACTIVE WORKSPACE: COMPASS + RADAR + CLUE PICKER */}
      <div
        className={compact ? undefined : 'hunt-workspace-grid'}
        style={
          compact
            ? {
                display: 'grid',
                gridTemplateColumns: '1fr',
                gap: 8,
                alignItems: 'start',
              }
            : undefined
        }
      >
        {/* LEFT COLUMN: COMPASS D-PAD + 10-MAP RADAR + TRAIL */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 8 : 11 }}>
          {/* Direction Compass Panel */}
          <div className="dofus-panel" style={{ padding: compact ? 9 : 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: 'var(--kg-text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                Direction ({dirMeta.label})
              </span>
              <span className="tabular-nums" style={{ fontSize: 10, color: 'var(--kg-text-dim)' }}>
                {loading ? 'Scan...' : scanUnavailable ? 'Scan indisponible' : lineResult?.clues.length ? `${lineResult.clues.length} indices` : 'Aucun indice reçu'}
              </span>
            </div>

            {/* Compass Cross inside Sculpted Obsidian Instrument Housing */}
            <div className="hunt-compass-well" style={{ maxWidth: compact ? 236 : 246, margin: '0 auto' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gridTemplateRows: compact ? '34px 34px 34px' : '42px 42px 42px',
                  gap: 6,
                }}
              >
                <div />
                {/* NORTH (6) */}
                <button
                  type="button"
                  className={`dofus-btn hunt-dir-key ${direction === 6 ? 'dofus-btn-primary' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => setDirection(6)}
                  title="Haut / Nord (Flèche Haut)"
                >
                  <ArrowUp size={16} />
                </button>
                <div />

                {/* WEST (4) */}
                <button
                  type="button"
                  className={`dofus-btn hunt-dir-key ${direction === 4 ? 'dofus-btn-primary' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => setDirection(4)}
                  title="Gauche / Ouest (Flèche Gauche)"
                >
                  <ArrowLeft size={16} />
                </button>

                {/* CENTER BADGE */}
                <div className="hunt-compass-core tabular-nums" style={{ fontSize: compact ? 10 : 11 }}>
                  <span style={{ fontSize: 8, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--kg-accent)', lineHeight: 1 }}>
                    POS
                  </span>
                  <span style={{ marginTop: 1 }}>{posX},{posY}</span>
                </div>

                {/* EAST (0) */}
                <button
                  type="button"
                  className={`dofus-btn hunt-dir-key ${direction === 0 ? 'dofus-btn-primary' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => setDirection(0)}
                  title="Droite / Est (Flèche Droite)"
                >
                  <ArrowRight size={16} />
                </button>

                <div />
                {/* SOUTH (2) */}
                <button
                  type="button"
                  className={`dofus-btn hunt-dir-key ${direction === 2 ? 'dofus-btn-primary' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => setDirection(2)}
                  title="Bas / Sud (Flèche Bas)"
                >
                  <ArrowDown size={16} />
                </button>
                <div />
              </div>
            </div>

            {/* 10-MAP VISUAL RADAR STRIP */}
            <div style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'var(--kg-text-dim)', marginBottom: 4 }}>
                <span>Radar 1 → 10 maps ({dirMeta.short} {dirMeta.label})</span>
                {activeRadarDist && (
                  <span style={{ color: 'var(--kg-accent)', fontWeight: 700 }}>
                    +{activeRadarDist} [{posX + dirMeta.dx * activeRadarDist},{posY + dirMeta.dy * activeRadarDist}]
                  </span>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 3 }}>
                {Array.from({ length: 10 }, (_, idx) => {
                  const dist = idx + 1;
                  const mapInfo = lineResult?.mapsByDistance[dist];
                  const isHighlighted = activeRadarDist === dist;
                  const tx = posX + dirMeta.dx * dist;
                  const ty = posY + dirMeta.dy * dist;
                  return (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => { if (committedScan.current?.epoch === scanEpoch) onTravel(tx, ty, `${dirMeta.label} +${dist}`); }}
                      title={`[${tx}, ${ty}] — +${dist} map${dist > 1 ? 's' : ''}${mapInfo ? ` (${mapInfo.poiCount} indices)` : ''}`}
                      style={{
                        height: 22,
                        borderRadius: 5,
                        border: isHighlighted
                          ? '1.5px solid var(--kg-accent)'
                          : mapInfo
                            ? '1px solid rgba(255,255,255,0.14)'
                            : '1px solid rgba(255,255,255,0.05)',
                        background: isHighlighted
                          ? 'color-mix(in srgb, var(--kg-accent) 34%, #09090d)'
                          : mapInfo
                            ? 'rgba(255,255,255,0.07)'
                            : 'rgba(0,0,0,0.35)',
                        color: isHighlighted ? '#fff' : mapInfo ? '#d4d4dc' : '#52525b',
                        fontSize: 9.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0,
                        fontVariantNumeric: 'tabular-nums',
                        transition: 'all 0.12s ease',
                      }}
                    >
                      {dist}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* HISTORY / TRAIL CARD (shown in full mode, or compact when history > 0) */}
          {(!compact || history.length > 0) && (
            <div className="dofus-panel" style={{ padding: compact ? 9 : 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 7 }}>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: 'var(--kg-text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Parcours ({history.length})
                </span>
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="dofus-btn"
                    disabled={history.length === 0}
                    style={{ padding: '3px 7px', fontSize: 10, whiteSpace: 'nowrap' }}
                    onClick={handleUndo}
                    title="Revenir à l'étape précédente"
                  >
                    <Undo2 size={10} /> Annuler
                  </button>
                  <button
                    type="button"
                    className="dofus-btn dofus-btn-accent"
                    style={{ padding: '3px 7px', fontSize: 10, whiteSpace: 'nowrap' }}
                    onClick={handleCompleteHunt}
                    title="Marquer cette chasse comme terminée"
                  >
                    <CheckCircle2 size={10} /> Coffre !
                  </button>
                </div>
              </div>

              {history.length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--kg-text-dim)', padding: '6px 2px' }}>
                  Clique un indice à droite pour enregistrer tes jalons automatiquement.
                </div>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    maxHeight: compact ? 115 : 210,
                    overflowY: 'auto',
                  }}
                >
                  {[...history].reverse().map((st, rIdx) => {
                    const dm = getDirMeta(st.direction);
                    const stepNum = history.length - rIdx;
                    return (
                      <div
                        key={st.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '5px 7px',
                          borderRadius: 7,
                          background: 'rgba(255,255,255,0.03)',
                          border: '1px solid rgba(255,255,255,0.055)',
                          fontSize: 11,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span
                            className="tabular-nums"
                            style={{
                              fontSize: 9.5,
                              fontWeight: 800,
                              color: st.isPhorreur ? '#fbbf24' : 'var(--kg-accent)',
                              flexShrink: 0,
                            }}
                          >
                            #{stepNum} {dm.short}
                          </span>
                          <span
                            style={{
                              color: '#e4e6ee',
                              fontWeight: 600,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {st.clueName}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="tabular-nums"
                          onClick={() => onTravel(st.toX, st.toY, st.clueName)}
                          style={{
                            background: 'rgba(255,255,255,0.05)',
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: 6,
                            color: '#d4d4dc',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '2px 6px',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                          title="Renvoyer /travel vers ce jalon"
                        >
                          [{st.toX},{st.toY}]
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: LIVE CLUE SEARCH + PHORREUR MODE */}
        <div className="dofus-panel" style={{ padding: compact ? 9 : 13, display: 'flex', flexDirection: 'column', gap: 9 }}>
          {/* Mode Switcher: Indices vs Phorreur */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
              <Search
                size={13}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--kg-text-dim)',
                }}
              />
              <input
                ref={clueInputRef}
                type="text"
                className="dofus-input"
                style={{ paddingLeft: 30, fontSize: compact ? 11.5 : 12.5, paddingTop: 7, paddingBottom: 7 }}
                placeholder={`Indice vers ${dirMeta.label}… (ex: crâne, ancre, fleurs)`}
                value={clueQuery}
                onFocus={() => setPhorreurMode(false)}
                onChange={(e) => {
                  setPhorreurMode(false);
                  setClueQuery(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && topMatch) {
                    e.preventDefault();
                    handleSelectClue(topMatch);
                  } else if (e.key === 'Escape') {
                    setClueQuery('');
                  }
                }}
              />
            </div>

            <button
              type="button"
              className={`dofus-btn ${phorreurMode ? 'dofus-btn-primary' : ''}`}
              style={{ padding: '7px 11px', fontSize: 11.5, whiteSpace: 'nowrap' }}
              onClick={() => setPhorreurMode((v) => !v)}
            >
              <Footprints size={13} />
              Phorreur
            </button>
          </div>

          {/* PHORREUR ASSISTANT MODE */}
          {phorreurMode ? (
            <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'color-mix(in srgb, var(--kg-accent) 10%, rgba(0,0,0,0.4))',
                  border: '1px solid color-mix(in srgb, var(--kg-accent) 30%, transparent)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Crosshair size={13} style={{ color: 'var(--kg-accent)' }} />
                    Traque de Phorreur vers {dirMeta.label} ({dirMeta.short})
                  </span>
                  <button
                    type="button"
                    className="dofus-btn"
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => handlePhorreurJump(10, false)}
                  >
                    <Navigation size={10} /> Balayer +10 maps
                  </button>
                </div>
                <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', lineHeight: 1.4 }}>
                  Un Phorreur apparaît entre <strong>1 et 10 maps</strong> dans la direction. Clique <strong>Voyager</strong> pour avancer ou <strong>Trouvé !</strong> dès que tu le repères pour caler ta position.
                </p>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(215px, 1fr))',
                  gap: 6,
                }}
              >
                {Array.from({ length: 10 }, (_, idx) => {
                  const step = idx + 1;
                  const tx = posX + dirMeta.dx * step;
                  const ty = posY + dirMeta.dy * step;
                  return (
                    <div
                      key={step}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        padding: '6px 9px',
                        borderRadius: 8,
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.07)',
                      }}
                    >
                      <div className="tabular-nums" style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap' }}>
                        <span style={{ color: 'var(--kg-accent)', marginRight: 5 }}>+{step}</span>
                        [{tx}, {ty}]
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="dofus-btn"
                          style={{ padding: '3px 7px', fontSize: 10 }}
                          onClick={() => handlePhorreurJump(step, false)}
                          title={`Envoyer /travel ${tx} ${ty}`}
                        >
                          <Navigation size={10} /> Go
                        </button>
                        <button
                          type="button"
                          className="dofus-btn dofus-btn-accent"
                          style={{ padding: '3px 7px', fontSize: 10 }}
                          onClick={() => handlePhorreurJump(step, true)}
                          title="Valider que le Phorreur est sur cette map"
                        >
                          Trouvé
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', paddingTop: 2 }}>
                {PHORREUR_TYPES.map((p) => (
                  <span
                    key={p}
                    style={{
                      fontSize: 10,
                      padding: '2px 7px',
                      borderRadius: 999,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      color: 'var(--kg-text-muted)',
                    }}
                  >
                    {p}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            /* LIVE CLUES LIST */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--kg-text-dim)' }}>
                <span>
                  {loading
                    ? 'Recherche des indices DofusDB...'
                    : scanUnavailable ? 'Recherche des indices non confirmée.'
                    : !lineResult?.clues.length ? 'Aucun indice reçu pour cette direction.'
                    : `${filteredClues.length} indice${filteredClues.length > 1 ? 's' : ''} trouvé${filteredClues.length > 1 ? 's' : ''} vers ${dirMeta.label}`}
                </span>
                {topMatch && clueQuery.trim() && (
                  <span style={{ color: 'var(--kg-accent)', fontWeight: 700 }}>
                    Entrée ↵ → [{topMatch.x}, {topMatch.y}]
                  </span>
                )}
              </div>

              {loading ? (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fill, minmax(235px, 1fr))',
                    gap: 6,
                  }}
                >
                  {Array.from({ length: compact ? 5 : 8 }, (_, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '9px 10px',
                        borderRadius: 9,
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid rgba(255,255,255,0.055)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <div className="dodex-skeleton" style={{ height: 12, width: '64%' }} />
                        <div className="dodex-skeleton" style={{ height: 14, width: 54, borderRadius: 6 }} />
                      </div>
                      <div className="dodex-skeleton" style={{ height: 9, width: '44%' }} />
                    </div>
                  ))}
                </div>
              ) : filteredClues.length === 0 ? (
                <div
                  style={{
                    padding: '24px 14px',
                    textAlign: 'center',
                    borderRadius: 10,
                    background: 'rgba(0,0,0,0.32)',
                    border: '1px dashed rgba(255,255,255,0.1)',
                    color: 'var(--kg-text-muted)',
                    fontSize: 11.5,
                  }}
                >
                  {scanUnavailable ? (
                    <>Indices indisponibles pour ce scan.</>
                  ) : !lineResult?.clues.length ? (
                    <>Aucun indice reçu à 1–10 maps vers <strong style={{ color: '#fff' }}>{dirMeta.label}</strong> depuis{' '}
                      <strong style={{ color: '#fff' }}>[{posX}, {posY}]</strong>. Vérifie la coordonnée ou change de direction.</>
                  ) : clueQuery.trim() ? (
                    <>
                      Aucun indice ne correspond à <strong style={{ color: '#fff' }}>"{clueQuery}"</strong> dans cette direction.
                      <div style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="dofus-btn"
                          style={{ padding: '4px 10px', fontSize: 11 }}
                          onClick={() => setClueQuery('')}
                        >
                          <RotateCcw size={11} /> Afficher tous les indices
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      Aucun indice à afficher dans ce scan.
                    </>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fill, minmax(235px, 1fr))',
                    gap: 6,
                    maxHeight: compact ? 290 : 410,
                    overflowY: 'auto',
                    paddingRight: 2,
                  }}
                >
                  {filteredClues.map((clue, idx) => {
                    const isTop = idx === 0 && clueQuery.trim().length > 0;
                    return (
                      <div
                        key={clue.poiId}
                        onMouseEnter={() => { if (committedScan.current?.epoch === scanEpoch && committedScan.current.result === lineResult) setHoveredDistance({ epoch: scanEpoch, distance: clue.distance }); }}
                        onMouseLeave={() => { if (committedScan.current?.epoch === scanEpoch && committedScan.current.result === lineResult) setHoveredDistance(null); }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          padding: compact ? '7px 9px' : '8px 10px',
                          borderRadius: 9,
                          background: isTop
                            ? 'color-mix(in srgb, var(--kg-accent) 18%, rgba(10,10,16,0.9))'
                            : 'rgba(255,255,255,0.03)',
                          border: isTop
                            ? '1.5px solid var(--kg-accent)'
                            : '1px solid rgba(255,255,255,0.075)',
                          cursor: 'pointer',
                          transition: 'border-color 0.14s ease, background 0.14s ease',
                        }}
                        onClick={() => handleSelectClue(clue)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span
                            style={{
                              fontSize: compact ? 11.5 : 12,
                              fontWeight: 700,
                              color: '#fff',
                              lineHeight: 1.25,
                            }}
                          >
                            {clue.name}
                          </span>
                          <span
                            className="tabular-nums"
                            style={{
                              fontSize: 10.5,
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: 6,
                              background: 'color-mix(in srgb, var(--kg-accent) 16%, rgba(0,0,0,0.45))',
                              border: '1px solid color-mix(in srgb, var(--kg-accent) 40%, transparent)',
                              color: '#fff',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            [{clue.x}, {clue.y}]
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span className="tabular-nums" style={{ fontSize: 10, color: 'var(--kg-text-muted)' }}>
                            {dirMeta.short} +{clue.distance} map{clue.distance > 1 ? 's' : ''}
                            {autoTravel ? ' • clic = /travel' : ' • clic = avancer'}
                          </span>
                          {clue.allMatches.length > 1 && (
                            <div style={{ display: 'flex', gap: 4 }}>
                              {clue.allMatches.slice(1, 3).map((alt) => (
                                <button
                                  key={`${alt.x},${alt.y}`}
                                  type="button"
                                  className="tabular-nums"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectClue(clue, alt);
                                  }}
                                  style={{
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                    padding: '1px 5px',
                                    borderRadius: 5,
                                    background: 'rgba(255,255,255,0.06)',
                                    border: '1px solid rgba(255,255,255,0.12)',
                                    color: '#cbd5e1',
                                    cursor: 'pointer',
                                  }}
                                  title={`Autre occurrence plus loin (+${alt.distance} maps)`}
                                >
                                  ou [{alt.x},{alt.y}]
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
