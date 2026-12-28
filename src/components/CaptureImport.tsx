import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, ScanLine, X } from 'lucide-react';
import type { CharacterProfile, DofusWindowInfo } from '../types/dofus';
import {
  type CaptureCatalog, type CaptureFindings, type DraftKey, NO_FINDINGS, createNameSpotter, createReader, draftToPatch, showsForeignItems, settleAchievements, settlePending, toDraft,
  storageGridRole, checkDofusWindow, loweredItems, lowerKey, mergeItems, normalize, pickDofusWindow, windowKey,
} from '../services/captureImport';
import {
  type IconStack, type GridView, createGridReader, emptyGridRead, interruptGridRead, resolveRepeatPage, resolveOptionalRepeat, resolveReviewOverlap, resolveReviewPair, canResolveOverlap, dismissReviewOverlap, hasPreview, unprovenPiles, learnIcons, loadIconMemory, saveIconMemory, stacksToItems, askedItems,
} from '../services/iconMemory';
import { IconStacks } from './IconStacks';

interface CaptureImportProps {
  profile: CharacterProfile;
  dofusWindows: DofusWindowInfo[];
  onValidate: (id: string, patch: Partial<CharacterProfile>) => void;
  onClose: () => void;
}

type Status = 'loading' | 'searching' | 'ambiguous' | 'reading' | 'blank' | 'error';

const STATUS_TEXT: Record<Status, string> = {
  loading: 'Préparation de la lecture…',
  searching: 'Fenêtre Dofus introuvable. Lance le jeu et connecte ton personnage.',
  ambiguous: 'Deux fenêtres Dofus portent le même nom : impossible de savoir laquelle lire. Garde une seule des deux ouverte.',
  reading: 'Lecture en cours. Ouvre ces panneaux dans le jeu et attends que le nombre monte avant de défiler.',
  blank: 'La fenêtre Dofus est réduite ou en plein écran exclusif. Passe-la en mode fenêtré.',
  error: 'La lecture a échoué. Nouvel essai en cours.',
};

const ROW: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', borderRadius: 8, background: 'rgba(0,0,0,0.32)' };
const HELP: React.CSSProperties = { display: 'block', fontSize: 11, color: 'var(--kg-text-muted)', marginTop: 2 };
const markStyle = (found: boolean): React.CSSProperties => ({ flexShrink: 0, color: found ? 'var(--kg-secondary)' : 'var(--kg-text-dim)' });

const NameChips: React.FC<{ entries: { id: number; name: string }[]; title: string; onRemove: (id: number) => void }> = ({ entries, title, onRemove }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 130, overflowY: 'auto', marginTop: entries.length ? 8 : 0 }}>
    {entries.map(({ id, name }) => (
      <button key={id} type="button" className="dofus-btn" title={title} style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => onRemove(id)}>
        {name} <X size={10} />
      </button>
    ))}
  </div>
);

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const CaptureImport: React.FC<CaptureImportProps> = ({ profile, dofusWindows, onValidate, onClose }) => {
  const [catalog, setCatalog] = useState<CaptureCatalog | null>(null);
  const [findings, setFindings] = useState<CaptureFindings>(NO_FINDINGS);
  const [status, setStatus] = useState<Status>('loading');
  const [chosenKey, setChosenKey] = useState('');
  const [rejected, setRejected] = useState<ReadonlySet<DraftKey>>(new Set());
  const [captured, setCaptured] = useState(emptyGridRead);
  const stacks = captured.stacks;
  const [hovering, setHovering] = useState(false);
  const [tooSmall, setTooSmall] = useState(false);
  const [skippedGrid, setSkippedGrid] = useState(false);
  const [dim, setDim] = useState(0);
  const [typed, setTyped] = useState<{ level?: string; kamas?: string }>({});
  const [confirmed, setConfirmed] = useState(false);
  const [lowered, setLowered] = useState<ReadonlySet<string>>(new Set());
  const dialog = useRef<HTMLDialogElement>(null);
  const lastKey = useRef('');
  // Change à chaque passage d'une fenêtre à l'autre, même si la première revient ensuite
  const generation = useRef(0);
  const validating = useRef(false);

  // Lire un autre personnage mélangerait leurs progressions : sans certitude, c'est au joueur de choisir
  const source = pickDofusWindow(dofusWindows, profile, chosenKey);
  const sourceKey = source ? windowKey(source) : '';
  const title = source?.MainWindowTitle ?? '';
  const id = source?.Id ?? 0;
  const handle = source?.Handle ?? 0;
  const owner = title.split(' - ')[0].trim();
  const stranger = Boolean(source) && normalize(owner) !== normalize(profile.name);

  useEffect(() => {
    let active = true;
    import('../data/captureCatalog.json')
      .then((m) => { if (active) setCatalog(m.default as unknown as CaptureCatalog); })
      .catch(() => { if (active) setStatus('error'); });
    return () => {
      active = false;
      window.krosmoAPI?.stopDofusReading?.();
    };
  }, []);

  // Fenêtre modale du navigateur : elle garde le clavier, rend le reste inactif et répond à Échap
  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  // Avant l'affichage, pour qu'aucun clic ni aucune lecture en retard ne touche au brouillon d'une autre fenêtre
  useLayoutEffect(() => {
    generation.current += 1;
    // Autre fenêtre, ou jeu relancé : ce qui a été lu avant n'appartient peut-être pas au même personnage
    if (sourceKey && lastKey.current && lastKey.current !== sourceKey) {
      setFindings(NO_FINDINGS);
      setCaptured(emptyGridRead());
      setRejected(new Set());
      setTyped({});
      setConfirmed(false);
      setLowered(new Set());
      setHovering(false);
      setTooSmall(false);
      setSkippedGrid(false);
      setDim(0);
    }
    if (sourceKey) lastKey.current = sourceKey;
    // Même fenêtre revenue après une interruption : aucune preuve de continuité avec une ancienne vue.
    setCaptured(interruptGridRead);
    return () => { generation.current += 1; };
  }, [sourceKey]);

  useEffect(() => {
    if (!catalog) return;
    if (!title) {
      setStatus('searching');
      return;
    }
    let active = true;
    let fresh = true;
    const started = generation.current;
    const readLines = createReader(catalog);
    const showsItemName = createNameSpotter(catalog);
    const readGrids = createGridReader(loadIconMemory(), askedItems(catalog));
    (async () => {
      while (active) {
        const reading = await window.krosmoAPI?.readDofusWindow?.({ title, id, handle, fresh }).catch(() => null);
        if (!active || generation.current !== started) return;
        if (reading?.status === 'read') {
          fresh = false;
          const lines = reading.lines ?? [];
          setFindings((previous) => readLines(lines, previous, profile.name, reading.questTab, reading.grids?.map((g) => g.area)));
          // Une infobulle cache des cases : tant qu'un nom d'objet est affiché, la grille n'est pas relue
          const grids = reading.grids ?? [];
          const owned: GridView[] = grids.flatMap((g) => {
            const role = storageGridRole(lines, g.area, grids.filter((o) => o !== g).map((o) => o.area));
            return role ? [{ ...g, role }] : [];
          });
          const hasSlots = owned.some((g) => g.slots.length > 0);
          const covered = hasSlots && showsItemName(lines);
          setHovering(covered);
          setDim(owned.reduce((sum, g) => sum + g.dim, 0));
          setSkippedGrid(owned.length > 0 && owned.length < grids.length);
          setTooSmall(hasSlots && !!reading.tooSmall);
          if (hasSlots && !covered && !showsForeignItems(lines)) setCaptured((previous) => readGrids(previous, owned));
          else setCaptured(interruptGridRead);
        } else if (reading?.status !== 'unchanged') {
          setCaptured(interruptGridRead);
        }
        if (reading?.status === 'blank' || reading?.status === 'ambiguous') setStatus(reading.status);
        else if (reading?.status === 'not-found') setStatus('searching');
        else setStatus(reading && reading.status !== 'error' ? 'reading' : 'error');
        await pause(reading?.status === 'read' || reading?.status === 'unchanged' ? 500 : 2500);
      }
    })();
    return () => { active = false; };
  }, [catalog, sourceKey, title, id, handle, profile.name]);

  const read = catalog ? toDraft(findings, catalog, rejected) : null;
  // Une valeur corrigée à la main l'emporte sur les lectures suivantes
  const numberOf = (text: string | undefined, max: number, fallback: number | null) => {
    if (text === undefined) return fallback;
    return text === '' ? null : Math.min(max, Number(text));
  };
  // Un objet retiré de la liste l'est aussi parmi les icônes, même lues plus tard
  const shown = stacks.map((s) => (s.itemId !== null && rejected.has(`items:${s.itemId}`) ? { ...s, removed: true } : s));
  const unproven = unprovenPiles(shown);
  const changeStacks = (next: IconStack[]) => {
    // Nommer soi-même une icône annule le retrait de cet objet
    const before = new Map(shown.map((s) => [s.key, s.itemId]));
    const named = next.filter((s) => s.itemId !== null && s.itemId !== before.get(s.key)).map((s): DraftKey => `items:${s.itemId!}`);
    if (named.length) setRejected((set) => new Set([...set].filter((key) => !named.includes(key))));
    setCaptured((previous) => ({ ...previous, stacks: next }));
  };
  const draft = read && {
    ...read,
    level: numberOf(typed.level, 200, read.level) || null,
    kamas: numberOf(typed.kamas, 1e12, read.kamas),
    items: mergeItems(read.items, stacksToItems(shown, catalog!), rejected),
  };
  const isEmpty = !draft || (draft.level === null && draft.kamas === null && !draft.quests.length && !draft.achievements.length && !draft.items.length);

  // Une quantité écrite à la main répond pour une case, pas pour le total : une baisse se confirme comme les autres
  const lower = loweredItems(profile.ownedItems, draft?.items ?? []);

  const nameOf = (entries: readonly (readonly [number, string, ...unknown[]])[] = [], ids: number[]) => {
    const wanted = new Set(ids);
    return entries.filter(([id]) => wanted.has(id)).map(([id, name]) => ({ id, name }));
  };
  const lists = [
    { key: 'quests' as const, label: 'Quêtes terminées', entries: nameOf(catalog?.quests, draft?.quests ?? []), help: 'Ouvre ton journal de quêtes, onglet « Terminées », puis fais défiler. Le Dofusdex (menu Aventure / Guide) marche aussi : décoche « Masquer les objectifs atteints », puis ouvre chaque Dofus, les coches vertes sont lues' },
    { key: 'achievements' as const, label: 'Succès', entries: nameOf(catalog?.achievements, draft?.achievements ?? []), help: 'Ouvre les succès, choisis « Personnage », décoche « Masquer les succès déverrouillés », puis fais défiler chaque catégorie' },
    { key: 'items' as const, label: 'Objets', entries: read?.items ?? [], help: "Dans l'inventaire, passe la souris sur tes objets pour afficher leur nom" },
  ];
  const fields = [
    { key: 'level' as const, label: 'Niveau', value: draft?.level ?? null, help: 'Ouvre la fiche du personnage' },
    { key: 'kamas' as const, label: 'Kamas', value: draft?.kamas ?? null, help: "Ouvre l'inventaire" },
  ];
  const unprovenNames = nameOf(catalog?.achievements, findings.unprovenAchievements.filter((id) => !rejected.has(`achievements:${id}`)));
  // Fenêtre fermée ou remplacée : le brouillon n'est plus rattaché à rien, il ne revient que si la même fenêtre revient
  const isGone = !source || status === 'searching' || status === 'ambiguous';
  const blocked = isGone ? 'La fenêtre lue n\'est plus ouverte' : stranger && !confirmed ? 'Confirme d\'abord le personnage' : '';
  const validate = async () => {
    if (!source || validating.current) return;
    validating.current = true;
    try {
      await saveDraft(source);
    } finally {
      validating.current = false;
    }
  };
  const saveDraft = async (from: DofusWindowInfo) => {
    const started = generation.current;
    const list = async () => await window.krosmoAPI?.listDofusWindows().catch(() => []) ?? [];
    // Sur un PC chargé, la première réponse peut arriver trop tard et la liste être vide
    let open = await list();
    if (!open.length) open = await list();
    // Fermé, ou passé à une autre fenêtre pendant la vérification : ce brouillon ne vaut plus
    if (generation.current !== started) return;
    const found = checkDofusWindow(open, from);
    if (found !== 'same') {
      setStatus(found);
      return;
    }
    if (shown.some((s) => s.itemId !== null)) saveIconMemory(learnIcons(loadIconMemory(), shown));
    if (draft) onValidate(profile.id, draftToPatch(profile, draft, lowered));
    onClose();
  };
  const pendingNames = nameOf(catalog?.quests, findings.pendingQuests);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="capture-import-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', margin: 0, border: 0, color: 'inherit', display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(0,0,0,0.62)' }}
    >
      <div className="dofus-panel-accent" style={{ width: 'min(520px, 100%)', maxHeight: '100%', overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <ScanLine size={18} style={{ color: 'var(--kg-accent)' }} />
          <h2 id="capture-import-title" className="font-dofus" style={{ flex: 1, fontSize: 17, color: '#fff' }}>
            Récupérer la progression de {profile.name}
          </h2>
          <button type="button" className="dofus-btn-icon" onClick={onClose} aria-label="Fermer">
            <X size={14} />
          </button>
        </div>

        <p role="status" style={{ fontSize: 12.5, color: status === 'reading' ? 'var(--kg-secondary)' : 'var(--kg-text-muted)', lineHeight: 1.5 }}>
          {!source && dofusWindows.length > 0 ? `Aucune fenêtre ouverte n'est reconnue comme celle de ${profile.name}. Clique celle à lire.` : STATUS_TEXT[status]}
          {unproven > 0 && ` ${unproven} ${unproven === 1 ? 'pile ressemblante' : 'piles ressemblantes'} à vérifier ; total minimal pour les objets concernés tant que le doute subsiste.`}
        </p>

        {stranger && (
          <label role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#fbbf24' }}>
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            Tu lis la fenêtre « {owner} ». Je confirme : enregistrer ce qu'elle affiche pour {profile.name}.
          </label>
        )}

        {(dofusWindows.length > 1 || (!source && dofusWindows.length > 0)) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {dofusWindows.map((w) => (
              <button key={`${w.Id}|${w.MainWindowTitle}`} type="button" title={w.MainWindowTitle} aria-pressed={w === source} className={w === source ? 'dofus-btn dofus-btn-primary' : 'dofus-btn'} onClick={() => setChosenKey(windowKey(w))}>
                {w.MainWindowTitle.split(' - ')[0]}
              </button>
            ))}
          </div>
        )}

        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {fields.map((field) => (
            <li key={field.key} style={ROW}>
              <CheckCircle2 size={15} style={markStyle(field.value !== null)} />
              <label htmlFor={`capture-${field.key}`} style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: 12.5, color: '#fff' }}>{field.label}</strong>
                <span style={HELP}>{field.help}</span>
              </label>
              <input
                id={`capture-${field.key}`}
                className="dofus-input"
                inputMode="numeric"
                placeholder="…"
                value={typed[field.key] ?? field.value ?? ''}
                onChange={(e) => setTyped((t) => ({ ...t, [field.key]: e.target.value.replace(/\D/g, '') }))}
                style={{ width: 130, textAlign: 'right' }}
              />
            </li>
          ))}
          {lists.map((list) => (
            <li key={list.key} style={{ ...ROW, display: 'block' }}>
              <details>
                <summary style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                  <CheckCircle2 size={15} style={markStyle(list.entries.length > 0)} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ fontSize: 12.5, color: '#fff' }}>{list.label}</strong>
                    <span style={HELP}>{list.entries.length ? 'Clique pour relire la liste' : list.help}</span>
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>{list.entries.length || '…'}</span>
                </summary>
                <NameChips
                  entries={list.entries}
                  title="Retirer de la liste"
                  onRemove={(id) => setRejected((set) => new Set(set).add(`${list.key}:${id}`))}
                />
              </details>
            </li>
          ))}
        </ul>

        {hovering && (
          <p style={{ fontSize: 11.5, color: '#fbbf24' }}>Un nom d'objet est affiché : écarte la souris des cases pour que DODEX lise les icônes.</p>
        )}

        {tooSmall && (
          <p style={{ fontSize: 11.5, color: '#fbbf24' }}>Les cases sont trop petites pour lire les quantités : agrandis l'interface dans les options de Dofus, ou écris-les à la main.</p>
        )}

        {skippedGrid && (
          <p style={{ fontSize: 11.5, color: '#fbbf24' }}>Une seconde fenêtre d'objets est ouverte, mais son titre est illisible : elle n'est pas lue. Dégage son titre ou déplace-la un peu.</p>
        )}
        {dim > 0 && (
          <p style={{ fontSize: 11.5, color: '#fbbf24' }}>{dim > 1 ? `${dim} objets affichés sont trop sombres pour être reconnus : survole-les pour faire lire leur nom.` : 'Un objet affiché est trop sombre pour être reconnu : survole-le pour faire lire son nom.'}</p>
        )}

        {(captured.optionalRepeats?.length || 0) > 0 && (
          <details style={{ margin: 0, padding: 9, borderRadius: 8, border: '1px solid var(--kg-border)', fontSize: 11.5 }}>
            <summary style={{ cursor: 'pointer' }}>Page strictement identique réellement nouvelle ? (facultatif)</summary>
            <p style={HELP}>La lecture ordinaire suit les piles dans la même fenêtre. Deux pages physiquement distinctes mais indiscernables ne peuvent pas être séparées automatiquement. Utilise cette option seulement si tu sais que c'était une nouvelle page.</p>
            {captured.optionalRepeats!.map(group => (
              <div key={group.id} style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                <span>{group.view.grid.role} · {group.view.keys.length} cases{group.count > 1 ? ` · ${group.count} relectures` : ''}</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, maxHeight: 100, overflowY: 'auto' }}>
                  {group.view.grid.slots.map((slot, i) => hasPreview(slot.icon) && <img key={i} src={slot.icon} width={30} height={30} alt={`Case observée ${slot.rank === undefined ? i + 1 : slot.rank + 1}, quantité ${slot.qty ?? '?'}`} />)}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  <button type="button" className="dofus-btn" onClick={() => setCaptured(s => resolveOptionalRepeat(s, group.id, true, group.count))}>Compter une page supplémentaire</button>
                  <button type="button" className="dofus-btn" onClick={() => setCaptured(s => resolveOptionalRepeat(s, group.id, false, group.count))}>Ignorer</button>
                </div>
              </div>
            ))}
          </details>
        )}

        {(captured.repeatPages?.length || 0) > 0 && (
          <fieldset style={{ margin: 0, padding: 11, borderRadius: 8, border: '1px solid var(--kg-accent)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 12.5, color: '#fff' }}>Page ou cases identiques revues</strong>
            <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>Les cases proposées correspondent exactement à une page déjà lue. Elles restent un minimum tant que leur identité physique n'est pas confirmée. Les éventuels sosies exclus restent à traiter séparément.</span>
            {captured.repeatPages!.map(group => (
              <div key={group.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 11, flex: '1 1 100%' }}>{group.view.grid.role} · {group.view.keys.length} cases{group.count > 1 ? ` · ${group.count} relectures` : ''}</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, flex: '1 1 100%', maxHeight: 100, overflowY: 'auto' }}>
                  {group.view.grid.slots.map((slot, i) => hasPreview(slot.icon) && <img key={i} src={slot.icon} width={30} height={30} alt={`Case observée ${slot.rank === undefined ? i + 1 : slot.rank + 1}, quantité ${slot.qty ?? '?'}`} />)}
                </div>
                <button type="button" className="dofus-btn" onClick={() => setCaptured(s => resolveRepeatPage(s, group.id, false, group.count))}>{group.partial ? 'Ces cases déjà comptées' : 'Même page déjà comptée'}</button>
                <button type="button" className="dofus-btn" onClick={() => setCaptured(s => resolveRepeatPage(s, group.id, true, group.count))}>{group.partial ? 'Toutes ces cases en plus' : 'Une page différente en plus'}</button>
              </div>
            ))}
          </fieldset>
        )}

        {(captured.reviewOverlaps?.length || 0) > 0 && (
          <fieldset style={{ margin: 0, padding: 11, borderRadius: 8, border: '1px solid var(--kg-accent)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 12.5, color: '#fff' }}>Cases communes à confirmer</strong>
            <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>Ces cases pourraient correspondre à des piles déjà lues, mais leur identité n'est pas attestée. N'arbitre le groupe que si tu sais que toutes ces piles sont restées identiques, ou que toutes sont distinctes. Si seules certaines ont changé, réponds individuellement.</span>
            {captured.reviewOverlaps!.map(group => (
              <div key={group.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 11, flex: '1 1 100%' }}>{group.pairs.length === 1 ? 'Cette case pourrait être déjà comptée' : `${group.pairs.length} cases à vérifier ensemble`}{group.strict ? ' · aucune pile fusionnée sans ta réponse' : ''}</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, flex: '1 1 100%', maxHeight: 120, overflowY: 'auto' }}>
                  {group.pairs.map(([key, old]) => {
                    const a = stacks.find(s => s.key === old), b = stacks.find(s => s.key === key);
                    return <span key={key} style={{ display: 'inline-flex', gap: 2, alignItems: 'center', fontSize: 10 }}>
                      {a && hasPreview(a.icon) ? <img src={a.icon} width={28} height={28} alt={`Ancienne case ${a.key}, quantité ${a.qty ?? '?'}`} /> : <span>Ancienne case {old}</span>}
                      <span aria-hidden="true">→</span>
                      {b && hasPreview(b.icon) ? <img src={b.icon} width={28} height={28} alt={`Nouvelle case ${b.key}, quantité ${b.qty ?? '?'}`} /> : <span>Nouvelle case {key}</span>}
                    </span>;
                  })}
                </div>
                {(group.pairs.length === 1 || group.pairs.every(([key, old]) => {
                  const a = stacks.find(s => s.key === old), b = stacks.find(s => s.key === key);
                  return a && b && hasPreview(a.icon) && hasPreview(b.icon);
                })) && <>
                  <button type="button" className="dofus-btn" disabled={!canResolveOverlap(captured, group.pairs, true, group)} onClick={() => setCaptured(s => resolveReviewOverlap(s, group.id, true, group))}>{group.pairs.length === 1 ? 'Même pile' : 'Mêmes piles, contenu inchangé'}</button>
                  <button type="button" className="dofus-btn" disabled={!canResolveOverlap(captured, group.pairs, false, group)} onClick={() => setCaptured(s => resolveReviewOverlap(s, group.id, false, group))}>{group.pairs.length === 1 ? 'Pile différente' : 'Toutes des piles différentes'}</button>
                </>}
                {group.pairs.length > 1 && <details style={{ flex: '1 1 100%', fontSize: 11 }}>
                  <summary>Répondre case par case</summary>
                  {group.pairs.map(([key, old]) => <div key={key} style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', marginTop: 4 }}>
                    <span style={{ flex: 1 }}>Case {old} → {key}</span>
                    <button type="button" className="dofus-btn" disabled={!canResolveOverlap(captured, [[key,old]], true, group)} onClick={() => setCaptured(s => resolveReviewPair(s, group.id, key, old, true, group))}>Même pile</button>
                    <button type="button" className="dofus-btn" disabled={!canResolveOverlap(captured, [[key,old]], false, group)} onClick={() => setCaptured(s => resolveReviewPair(s, group.id, key, old, false, group))}>Pile différente</button>
                  </div>)}
                </details>}
                {!canResolveOverlap(captured, group.pairs, false, group) && <button type="button" className="dofus-btn" onClick={() => setCaptured(s => dismissReviewOverlap(s, group.id, group))}>Retirer la proposition obsolète (doutes conservés)</button>}
              </div>
            ))}
          </fieldset>
        )}

        {catalog && shown.some((s) => !s.removed) && <IconStacks stacks={shown} catalog={catalog} readItems={read?.items ?? []} onChange={changeStacks} />}

        {lower.length > 0 && (
          <fieldset style={{ margin: 0, padding: 11, borderRadius: 8, border: '1px solid var(--kg-accent)', display: 'flex', flexDirection: 'column', gap: 7 }}>
            <strong style={{ fontSize: 12.5, color: '#fff' }}>
              {lower.length === 1 ? 'Un total enregistré est plus grand que cette lecture' : `${lower.length} totaux enregistrés sont plus grands que cette lecture`}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>Le coffre était peut-être fermé : sans réponse, l'ancien total est gardé. Coche ceux qui ont vraiment baissé.</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 130, overflowY: 'auto' }}>
              {lower.map((item) => (
                <label key={lowerKey(item)} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={lowered.has(lowerKey(item))}
                    onChange={(e) => setLowered((set) => new Set(e.target.checked ? [...set, lowerKey(item)] : [...set].filter((key) => key !== lowerKey(item))))}
                  />
                  {item.name} : {item.before} enregistrés, {item.now} lus. Garder {item.now}.
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {pendingNames.length > 0 && (
          <div style={{ padding: 11, borderRadius: 8, border: '1px solid var(--kg-accent)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 12.5, color: '#fff' }}>
              {pendingNames.length === 1 ? 'Cette quête est-elle terminée ?' : `Ces ${pendingNames.length} quêtes sont-elles terminées ?`}
            </strong>
            <NameChips
              entries={pendingNames}
              title="Encore en cours : la retirer"
              onRemove={(id) => setFindings((f) => ({
                ...f,
                pendingQuests: f.pendingQuests.filter((q) => q !== id),
                activeQuests: [...f.activeQuests, id],
              }))}
            />
            <div style={{ display: 'flex', gap: 7 }}>
              <button type="button" className="dofus-btn dofus-btn-primary" onClick={() => setFindings((f) => settlePending(f, true))}>
                Toutes terminées
              </button>
              <button type="button" className="dofus-btn" onClick={() => setFindings((f) => settlePending(f, false))}>
                Encore en cours
              </button>
            </div>
          </div>
        )}

        {unprovenNames.length > 0 && (
          <div style={{ padding: 11, borderRadius: 8, border: '1px solid var(--kg-border-accent)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 12.5, color: '#fff' }}>
              {unprovenNames.length === 1 ? 'Ce succès est-il obtenu ?' : `Ces ${unprovenNames.length} succès sont-ils obtenus ?`}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--kg-text-muted)' }}>Dofus ne marque pas toujours un succès non obtenu : retire ceux qui te manquent avant de répondre. Sans réponse, ils ne sont pas enregistrés.</span>
            <NameChips
              entries={unprovenNames}
              title="Pas obtenu : le retirer"
              onRemove={(id) => setRejected((set) => new Set(set).add(`achievements:${id}`))}
            />
            <div>
              <button type="button" className="dofus-btn" onClick={() => setFindings(settleAchievements)}>Tous obtenus</button>
            </div>
          </div>
        )}

        <p style={{ fontSize: 11, color: 'var(--kg-text-muted)', lineHeight: 1.5 }}>
          Rien n'est enregistré avant ta validation. DODEX regarde seulement l'image de la fenêtre, sur ton ordinateur : il n'envoie rien et n'agit pas dans le jeu.
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="dofus-btn" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="dofus-btn dofus-btn-primary"
            disabled={isEmpty || pendingNames.length > 0 || blocked !== ''}
            style={isEmpty || pendingNames.length > 0 || blocked ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
            title={blocked || (pendingNames.length > 0 ? 'Réponds d\'abord à la question sur les quêtes' : undefined)}
            onClick={validate}
          >
            <Check size={13} /> Valider
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default CaptureImport;
