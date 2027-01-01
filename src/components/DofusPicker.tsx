import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import { Check, ChevronDown } from './DofusGlyphs';

export interface PickerOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  iconUrl?: string;
  group?: string;
  accentColor?: string;
}

interface DofusPickerProps {
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  compact?: boolean;
  align?: 'left' | 'right';
  maxMenuHeight?: number;
  width?: number | string;
}

export const DofusPicker: React.FC<DofusPickerProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Sélectionner...',
  searchable = true,
  compact = false,
  align = 'left',
  maxMenuHeight = 290,
  width = '100%',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [computedMaxListH, setComputedMaxListH] = useState<number>(maxMenuHeight);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuWasOpen = useRef(false);
  const lastMenuFocus = useRef<HTMLElement | null>(null);

  const selected = options.find((o) => o.value === value) || options[0];

  const computeMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, compact ? 250 : 270);
    const spaceBelow = window.innerHeight - rect.bottom - 14;
    const spaceAbove = rect.top - 14;
    const needed = Math.min(maxMenuHeight + 60, 340);
    const openUpward = spaceBelow < needed && spaceAbove > spaceBelow;
    const avail = Math.max(130, (openUpward ? spaceAbove : spaceBelow) - 56);
    setComputedMaxListH(Math.min(maxMenuHeight, avail));

    let left = align === 'right' ? rect.right - menuWidth : rect.left;
    left = Math.max(10, Math.min(window.innerWidth - menuWidth - 10, left));

    setMenuStyle({
      position: 'fixed',
      left,
      width: Math.min(menuWidth, window.innerWidth - 20),
      top: openUpward ? undefined : rect.bottom + 5,
      bottom: openUpward ? window.innerHeight - rect.top + 5 : undefined,
      zIndex: 9990,
    });
  };

  useEffect(() => {
    if (!open) return;
    computeMenuPosition();
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Node | null;
      if (target && target !== document.body && target !== document.documentElement && !menuRef.current?.contains(target)) {
        lastMenuFocus.current = null;
      }
    };
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        setOpen(false);
      }
    };
    const onScrollOrResize = () => computeMenuPosition();

    document.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.group && o.group.toLowerCase().includes(q))
    );
  }, [options, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, PickerOption[]>();
    for (const opt of filtered) {
      const g = opt.group || '';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(opt);
    }
    return [...map.entries()];
  }, [filtered]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!open || !menu) {
      menuWasOpen.current = false;
      lastMenuFocus.current = null;
      return;
    }

    const opening = !menuWasOpen.current;
    menuWasOpen.current = true;
    const previous = lastMenuFocus.current;
    const active = document.activeElement;
    const focusLost = !active || active === document.body || active === document.documentElement || !active.isConnected;

    if (opening) {
      // Preserve the existing search-on-open behavior, not on subsequent field mounts.
      menu.querySelector<HTMLInputElement>('input')?.focus();
    } else if (previous && !menu.contains(previous) && focusLost) {
      // Restore only focus that belonged to a node removed from the open portal.
      const fallback = menu.querySelector<HTMLElement>('input, .dofus-picker-option.selected')
        ?? menu.querySelector<HTMLElement>('.dofus-picker-option') ?? menu;
      fallback.focus();
    }

    const current = document.activeElement;
    if (current && menu.contains(current)) {
      lastMenuFocus.current = current as HTMLElement;
    } else if (current && current !== document.body && current !== document.documentElement && current.isConnected) {
      lastMenuFocus.current = null;
    }
  }, [open, filtered, searchable, options.length]);

  return (
    <div className="no-drag" style={{ position: 'relative', width }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className="dofus-picker-trigger"
        style={{
          width: '100%',
          padding: compact ? '4px 8px' : '6px 10px',
          borderColor: open ? 'var(--kg-accent)' : 'var(--kg-border-accent)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
          {selected?.iconUrl && (
            <img
              src={selected.iconUrl}
              alt=""
              style={{
                width: compact ? 18 : 21,
                height: compact ? 18 : 21,
                objectFit: 'contain',
                borderRadius: 5,
                flexShrink: 0,
              }}
            />
          )}
          <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
            <div
              style={{
                fontSize: compact ? 11.5 : 12,
                fontWeight: 700,
                color: '#fff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {selected ? selected.label : placeholder}
            </div>
            {!compact && selected?.subtitle && (
              <div
                style={{
                  fontSize: 9.5,
                  color: 'var(--kg-text-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {selected.subtitle}
              </div>
            )}
          </div>
        </div>
        <ChevronDown
          size={13}
          style={{
            color: 'var(--kg-accent)',
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.18s ease',
          }}
        />
      </button>

      {open &&
        createPortal(
          <div ref={menuRef} tabIndex={-1} className="dofus-picker-menu no-drag" style={menuStyle}
            onFocusCapture={(e) => { lastMenuFocus.current = e.target as HTMLElement; }}
          >
            {searchable && options.length > 6 && (
              <div style={{ padding: '7px 7px 5px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={12}
                    style={{
                      position: 'absolute',
                      left: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--kg-text-muted)',
                    }}
                  />
                  <input
                    type="text"
                    className="dofus-input"
                    style={{ padding: '5px 8px 5px 26px', fontSize: 11 }}
                    placeholder="Filtrer..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div style={{ maxHeight: computedMaxListH, overflowY: 'auto', padding: 5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {grouped.length === 0 && (
                <div style={{ padding: '12px 8px', textAlign: 'center', fontSize: 11, color: 'var(--kg-text-dim)' }}>
                  Aucun résultat
                </div>
              )}

              {grouped.map(([groupName, items]) => (
                <div key={groupName || '_default'} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {groupName && (
                    <div
                      style={{
                        fontSize: 9.5,
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.07em',
                        color: 'var(--kg-accent)',
                        padding: '5px 7px 2px',
                      }}
                    >
                      {groupName}
                    </div>
                  )}
                  {items.map((opt) => {
                    const isSel = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className={`dofus-picker-option ${isSel ? 'selected' : ''}`}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
                      >
                        {opt.iconUrl && (
                          <img
                            src={opt.iconUrl}
                            alt=""
                            style={{
                              width: 22,
                              height: 22,
                              objectFit: 'contain',
                              borderRadius: 5,
                              background: 'rgba(0,0,0,0.35)',
                              padding: 1,
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: isSel ? 700 : 600,
                              color: isSel ? '#fff' : 'var(--kg-text)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {opt.label}
                          </div>
                          {opt.subtitle && (
                            <div style={{ fontSize: 10, color: 'var(--kg-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {opt.subtitle}
                            </div>
                          )}
                        </div>
                        {opt.badge && <span className="dofus-badge">{opt.badge}</span>}
                        {isSel && <Check size={13} style={{ color: 'var(--kg-accent)', flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
