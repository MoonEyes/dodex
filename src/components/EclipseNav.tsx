import { NavRailCrest } from './NavRailCrest';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGrid, X } from 'lucide-react';
import { Check, ChevronDown, ChevronRight } from './DofusGlyphs';
import './EclipseNav.css';

export type Choice<T extends string | number> = {
  id: T; label: string; icon?: React.ReactNode; detail?: string; badge?: React.ReactNode;
};

type MenuProps<T extends string | number> = {
  label: string; value?: T; options: readonly Choice<T>[]; onSelect: (id: T) => void;
  mode?: 'filter' | 'tools' | 'rail'; columns?: number; compact?: boolean; triggerIcon?: React.ReactNode;
};

// Render outside the scrolling surfaces and animated content containers.
export function ChoicePanel<T extends string | number>({
  label, value, options, onSelect, mode = 'filter', columns = 2, compact, triggerIcon,
}: MenuProps<T>) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const selected = options.find(o => o.id === value);
  const side = mode === 'rail';
  const restore = () => { setOpen(false); trigger.current?.focus({preventScroll:true}); };

  useEffect(() => {
    if (!side || !compact) return;
    const row = trigger.current!.parentElement!;
    let timer: number;
    const cancel = () => clearTimeout(timer);
    const enter = () => {
      cancel();
      timer = window.setTimeout(() => {
        if (!document.querySelector('.ec-popup')) setOpen(true);
      }, 220);
    };
    const leave = () => {
      cancel();
      timer = window.setTimeout(() => {
        if (!panel.current?.matches(':hover,:focus-within')) setOpen(false);
      }, 160);
    };
    row.addEventListener('mouseenter', enter);
    row.addEventListener('mouseleave', leave);
    row.addEventListener('pointerdown', cancel);
    return () => {
      cancel();
      row.removeEventListener('mouseenter', enter);
      row.removeEventListener('mouseleave', leave);
      row.removeEventListener('pointerdown', cancel);
    };
  }, [side, compact]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = panel.current!, button = trigger.current!;
    const place = () => {
      const r = button.getBoundingClientRect();
      const w = window.innerWidth, h = window.innerHeight;
      const below = h - r.bottom - 16, above = r.top - 16;
      const up = !side && below < 265 && above > below;
      el.style.maxHeight = (side ? h - 24 : Math.max(100, up ? above : below)) + 'px';
      el.style.left = Math.max(8, Math.min(w - el.offsetWidth - 8, side ? r.right + 12 : r.left)) + 'px';
      el.style.top = Math.max(8, Math.min(h - el.offsetHeight - 8,
        side ? r.top - 12 : up ? r.top - el.offsetHeight - 7 : r.bottom + 7)) + 'px';
    };
    place();
    const outside = (e: Event) => {
      if (!el.contains(e.target as Node) && !button.contains(e.target as Node)) setOpen(false);
    };
    const scroll = (e: Event) => { if (!el.contains(e.target as Node)) setOpen(false); };
    const keys = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) { setOpen(false); return; }
      if (e.key === 'Escape') { e.preventDefault(); restore(); return; }
      if (e.key === 'Tab') { if (el.contains(document.activeElement)) restore(); else setOpen(false); return; }
      if (!el.contains(document.activeElement) && document.activeElement !== button) return;
      if (!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(e.key)) return;
      e.preventDefault();
      const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('.ec-option'));
      const current = buttons.findIndex(b => b === document.activeElement);
      const step = getComputedStyle(el.querySelector('.ec-grid')!).gridTemplateColumns.split(' ').length;
      const delta = ({ArrowDown:step, ArrowUp:-step, ArrowRight:1, ArrowLeft:-1} as Record<string,number>)[e.key];
      if (!buttons.length) return;
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length-1 :
        current < 0 ? 0 : (current + delta + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    if (document.activeElement === button) {
      (el.querySelector<HTMLButtonElement>('.ec-option[aria-pressed=true]') ?? el.querySelector<HTMLButtonElement>('.ec-option'))?.focus({preventScroll:true});
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', scroll, true);
    document.addEventListener('keydown', keys);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('scroll', scroll, true);
      document.removeEventListener('keydown', keys);
      window.removeEventListener('resize', place);
    };
  }, [open, side]);

  return <>
    <button title={triggerIcon ? label : undefined} ref={trigger} type="button" className={'ec-trigger ec-' + mode + (selected && mode === 'tools' ? ' active' : '')}
      aria-label={side ? `Sous-sections : ${label}` : label + (selected ? ' · ' + selected.label : '')}
      aria-haspopup="dialog" aria-controls={open ? id : undefined} aria-expanded={open}
      onClick={() => setOpen(v => !v)}>
      {side ? <ChevronRight size={14}/> : triggerIcon ?? <>
        {selected?.icon ?? (mode === 'tools' && <LayoutGrid size={15}/>)}
        <span>{mode === 'filter' && <small>{label}</small>}{selected?.label ?? label}</span>
        <ChevronDown size={13}/>
      </>}
    </button>
    {open && createPortal(<div id={id} role="dialog" aria-label={label} ref={panel}
      onMouseLeave={() => {
        if (side && compact && !panel.current?.contains(document.activeElement)) setOpen(false);
      }}
      className={'ec-popup ec-popup-' + mode} style={{width: columns >= 4 ? 580 : columns === 3 ? 425 : 365}}>
      <div className="ec-head">{label}<button type="button" aria-label="Fermer" onClick={restore}><X size={14}/></button></div>
      <div className="ec-grid crest-nav filter-rail filter-mini" style={{gridTemplateColumns:'repeat(' + columns + ',minmax(0,1fr))'}}>
        {options.map((o,i) => <button key={o.id} type="button" className="ec-option" aria-pressed={o.id === value}
          style={{animationDelay:Math.min(i,8)*14+'ms'}} onClick={() => {restore(); onSelect(o.id);}}>
          {o.icon}<span>{o.label}{o.detail && <small>{o.detail}</small>}</span>
          {o.badge !== undefined && <b>{o.badge}</b>}{o.id === value && <Check size={12}/>}
        </button>)}
        {value !== undefined && <SlidingCrest pressed/>}
      </div>
    </div>,document.body)}
  </>;
}

function SlidingCrest({pressed}:{pressed:boolean}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = ref.current!.parentElement!;
    const move = () => {
      const current = nav.querySelector<HTMLElement>(pressed
        ? ':scope > button[aria-pressed=true]' : ':scope > button.active');
      if(!pressed) nav.querySelectorAll(':scope > button:not([aria-haspopup])').forEach(button => {
        button.setAttribute('aria-pressed', String(button === current));
      });
      ref.current!.hidden = !current;
      if (!current) return;
      nav.style.setProperty('--nx', current.offsetLeft + 'px');
      nav.style.setProperty('--ny', current.offsetTop + current.offsetHeight - 1 + 'px');
      nav.style.setProperty('--nw', current.offsetWidth + 'px');
    };
    move();
    const observer = new ResizeObserver(move);
    nav.querySelectorAll(':scope > button').forEach(el => observer.observe(el));
    observer.observe(nav);
    return () => observer.disconnect();
  });
  return <i ref={ref} className="crest-beam" aria-hidden="true"><NavRailCrest/></i>;
}

function focusSibling(e:React.KeyboardEvent<HTMLElement>) {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    if (!e.currentTarget.contains(e.target as Node)) return;
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(':scope > button:not(:disabled)'));
    const index = tabs.indexOf(e.target as HTMLButtonElement);
    if (index < 0) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 :
      (index + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    tabs[next].focus();
}

export function FilterGroup({label,children,mini=false,className='',...props}:
  React.HTMLAttributes<HTMLDivElement> & {label:string;mini?:boolean}) {
  return <div {...props} role="group" aria-label={label} onKeyDown={focusSibling}
    className={`crest-nav filter-rail ${mini?'filter-mini':''} ${className}`}>
    {children}<SlidingCrest pressed/>
  </div>;
}

export function SectionNav({label,children,variant="ec-nav"}:{label:string;children:React.ReactNode;variant?:"ec-nav"|"studio-seg-track"|"plain"}) {
  return <nav className={`crest-nav ${variant}`} aria-label={label} onKeyDown={focusSibling}>
    {children}<SlidingCrest pressed={variant==='plain'}/>
  </nav>;

}
