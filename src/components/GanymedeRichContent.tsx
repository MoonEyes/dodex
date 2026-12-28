import React, { useMemo } from 'react';
import { Check, Compass } from './DofusGlyphs';
import { RichInlineText } from './StepText';
import './GanymedeGuide.css';

interface GanymedeRichContentProps {
  html: string;
  stepId: number;
  checkedTasks: string[];
  compact?: boolean;
  onToggleTask: (taskKey: string) => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onJumpGuideStep: (guideId: number, stepNumber: number, guideName?: string, label?: string) => void;
  /** Numéro de quête Ganymède → numéro DofusDB. */
  questIds?: Map<number, number>;
  onCopy?: (text: string) => void;
  onOpenQuest?: (dofusdbId: number) => void;
  onClickItemTag?: (name: string, dofusdbId?: number, iconUrl?: string) => void;
  onOpenImage?: (url: string, alt?: string) => void;
}

const QUEST_STATUS_LABEL: Record<string, string> = {
  start: 'Lancer la quête',
  setup: 'Préparer la quête',
  in_progress: 'Quête en cours',
  end: 'Terminer la quête',
};

function sanitizeColor(styleAttr: string | null): string | undefined {
  if (!styleAttr) return undefined;
  const m = styleAttr.match(/color\s*:\s*([^;]+)/i);
  if (!m) return undefined;
  const raw = m[1].trim().toLowerCase();
  // Normalize bright Ganymede web colors for OLED contrast
  if (raw === 'rgb(255, 255, 0)' || raw === '#ffff00' || raw === 'yellow') return '#fde047';
  if (raw === 'rgb(98, 172, 255)') return '#7dd3fc';
  if (raw === 'rgb(250, 0, 0)' || raw === 'rgb(216, 27, 67)') return '#fb7185';
  if (raw === 'rgb(255, 255, 255)' || raw === '#ffffff') return '#f8fafc';
  if (/^(#[0-9a-f]{3,8}|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[\d.]+)?\s*\))$/.test(raw)) {
    return raw;
  }
  return undefined;
}

function sanitizeImageUrl(url: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  if (trimmed.startsWith('/')) return `https://ganymede-app.com${trimmed}`;
  return null;
}

export const GanymedeRichContent: React.FC<GanymedeRichContentProps> = ({
  html,
  stepId,
  checkedTasks,
  compact = false,
  onToggleTask,
  onTravel,
  onJumpGuideStep,
  questIds,
  onCopy,
  onOpenQuest,
  onClickItemTag,
  onOpenImage,
}) => {
  const checkedSet = useMemo(() => new Set(checkedTasks), [checkedTasks]);

  const parsedNodes = useMemo(() => {
    if (!html || !html.trim()) return [];
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(doc.body.childNodes);
  }, [html]);

  let taskCounter = 0;

  const renderNode = (node: ChildNode, key: string): React.ReactNode => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent || '';
      if (!txt) return null;
      return <RichInlineText key={key} text={txt} onTravel={onTravel} onCopy={onCopy} />;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const dataType = el.getAttribute('data-type') || '';

    // 1. Quest Block (Lancer / En cours / Préparer / Terminer)
    if (dataType === 'quest-block' || el.classList.contains('quest-block')) {
      const status = (el.getAttribute('status') || 'in_progress').toLowerCase();
      const questName = el.getAttribute('questname') || el.getAttribute('title') || '';
      const rawId = Number(el.getAttribute('dofusdbid') || 0) || questIds?.get(Number(el.getAttribute('questid'))) || 0;
      const children = Array.from(el.childNodes).map((c, i) => renderNode(c, `${key}-qb-${i}`));
      return (
        <div key={key} className={`gany-qblock gany-qblock--${status}`}>
          {(questName || QUEST_STATUS_LABEL[status]) && (
            <div className="gany-qblock-head">
              <span className="gany-qblock-pill">{QUEST_STATUS_LABEL[status] || 'Quête'}</span>
              {questName && (
                <button
                  type="button"
                  className="gany-qblock-title"
                  title={rawId > 0 && onOpenQuest ? 'Voir la fiche de la quête' : 'Copier le nom'}
                  onClick={() => (rawId > 0 && onOpenQuest ? onOpenQuest(rawId) : onCopy?.(questName))}
                >
                  {questName}
                </button>
              )}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>{children}</div>
        </div>
      );
    }

    // 2. Interactive Task List
    if (tag === 'ul' && dataType === 'taskList') {
      const items = Array.from(el.children).map((li, i) => renderNode(li, `${key}-tl-${i}`));
      return (
        <ul key={key} className="gany-tasklist">
          {items}
        </ul>
      );
    }

    if (tag === 'li' && dataType === 'taskItem') {
      const idx = taskCounter++;
      const taskKey = `${stepId}:${idx}`;
      const isChecked = checkedSet.has(taskKey);
      const contentNodes = Array.from(el.childNodes).filter((c) => {
        if (c.nodeType === Node.ELEMENT_NODE && (c as HTMLElement).tagName.toLowerCase() === 'label') {
          return false;
        }
        return true;
      });
      return (
        <li
          key={key}
          className={`gany-taskitem ${isChecked ? 'checked' : ''}`}
          onClick={() => onToggleTask(taskKey)}
        >
          <span className="gany-task-check" aria-checked={isChecked} role="checkbox">
            {isChecked && <Check size={11} />}
          </span>
          <div className="gany-task-body">
            {contentNodes.map((c, i) => renderNode(c, `${key}-ti-${i}`))}
          </div>
        </li>
      );
    }

    // 3. Inter-guide or intra-guide step jump button!
    if (dataType === 'guide-step' || el.classList.contains('guide-step')) {
      const guideId = Number(el.getAttribute('guideid') || 0);
      const stepNumber = Math.max(1, Number(el.getAttribute('stepnumber') || 1));
      const guideName = el.getAttribute('guidename') || el.getAttribute('label') || el.textContent?.trim() || '';
      const label = el.textContent?.trim() || (guideId > 0 ? `${guideName || `Guide #${guideId}`} · Étape ${stepNumber}` : `Aller à l'étape ${stepNumber}`);
      return (
        <button
          key={key}
          type="button"
          className="gany-jump-btn"
          title={guideId > 0 ? `Ouvrir ${guideName || `Guide #${guideId}`} à l'étape ${stepNumber}` : `Sauter à l'étape ${stepNumber}`}
          onClick={(e) => {
            e.stopPropagation();
            onJumpGuideStep(guideId, stepNumber, guideName || undefined, label);
          }}
        >
          <Compass size={12} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />
          <span>{label}</span>
        </button>
      );
    }

    // 4. Custom tags (quest, item, monster, dungeon)
    if (dataType === 'custom-tag') {
      const tType = (el.getAttribute('type') || 'quest').toLowerCase();
      const name = el.getAttribute('name') || el.textContent?.trim() || '';
      const dofusdbId = Number(el.getAttribute('dofusdbid') || el.getAttribute('data-id') || 0);
      const imgUrl = sanitizeImageUrl(el.getAttribute('imageurl'));
      return (
        <button
          key={key}
          type="button"
          className={`gany-tag gany-tag--${tType}`}
          title={
            tType === 'item'
              ? `${name} — cliquer pour ajouter au Panier HDV / copier`
              : tType === 'quest' && dofusdbId > 0 && onOpenQuest
                ? `${name} — voir la fiche DofusDB`
                : `${name} — copier le nom`
          }
          onClick={(e) => {
            e.stopPropagation();
            if (tType === 'quest' && dofusdbId > 0 && onOpenQuest) {
              onOpenQuest(dofusdbId);
            } else if (tType === 'item' && onClickItemTag) {
              onClickItemTag(name, dofusdbId || undefined, imgUrl || undefined);
            } else {
              onCopy?.(name);
            }
          }}
        >
          {imgUrl && <img src={imgUrl} alt="" loading="lazy" />}
          <span>{name}</span>
        </button>
      );
    }

    // 5. Embedded Images
    if (tag === 'img') {
      const src = sanitizeImageUrl(el.getAttribute('src'));
      if (!src) return null;
      const alt = el.getAttribute('alt') || 'Illustration étape';
      return (
        <img
          key={key}
          src={src}
          alt={alt}
          loading="lazy"
          className="gany-embed-img"
          onClick={(e) => {
            e.stopPropagation();
            onOpenImage?.(src, alt);
          }}
        />
      );
    }

    if (tag === 'br') return <br key={key} />;

    const children = Array.from(el.childNodes).map((c, i) => renderNode(c, `${key}-${i}`));
    const color = sanitizeColor(el.getAttribute('style'));
    const alignCenter = /text-align\s*:\s*center/i.test(el.getAttribute('style') || '');

    if (tag === 'p') {
      const textOnly = (el.textContent || '').trim();
      const hasMedia = el.querySelector('img, [data-type], button');
      if (!textOnly && !hasMedia) return null;
      return (
        <p key={key} style={{ color, textAlign: alignCenter ? 'center' : undefined }}>
          {children}
        </p>
      );
    }

    if (tag === 'strong' || tag === 'b') return <strong key={key} style={{ color }}>{children}</strong>;
    if (tag === 'em' || tag === 'i') return <em key={key} style={{ color }}>{children}</em>;
    if (tag === 'u') return <u key={key} style={{ color }}>{children}</u>;
    if (tag === 's' || tag === 'del') return <s key={key} style={{ color, opacity: 0.65 }}>{children}</s>;
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      return (
        <div key={key} style={{ fontWeight: 800, fontSize: compact ? 13 : 15, color: color || '#fff', marginTop: 2 }}>
          {children}
        </div>
      );
    }
    if (tag === 'ul') return <ul key={key} style={{ margin: '2px 0', paddingLeft: 18 }}>{children}</ul>;
    if (tag === 'ol') return <ol key={key} style={{ margin: '2px 0', paddingLeft: 18 }}>{children}</ol>;
    if (tag === 'li') return <li key={key}>{children}</li>;
    if (tag === 'a') {
      const href = el.getAttribute('href') || '';
      if (href.startsWith('https://') || href.startsWith('http://')) {
        return (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--kg-accent)', textDecoration: 'underline' }}
            onClick={(e) => {
              e.stopPropagation();
              if (window.krosmoAPI?.openExternal) {
                e.preventDefault();
                window.krosmoAPI.openExternal(href);
              }
            }}
          >
            {children}
          </a>
        );
      }
      return <span key={key}>{children}</span>;
    }

    if (tag === 'div') {
      return (
        <div key={key} style={{ color, textAlign: alignCenter ? 'center' : undefined }}>
          {children}
        </div>
      );
    }

    return <span key={key} style={{ color }}>{children}</span>;
  };

  return (
    <div className={`gany-rich ${compact ? 'compact' : ''}`}>
      {parsedNodes.map((n, idx) => renderNode(n, `n-${idx}`))}
    </div>
  );
};
