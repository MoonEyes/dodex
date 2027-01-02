import { SectionNav } from './EclipseNav';
import {Desk,Entry,Details,pages,Mode} from './Desk';
import {Star,PanelsTopLeft,ArrowRight} from 'lucide-react';
import {searchEquipmentItems,LiveItemDetail} from '../services/dofusdb';
const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe');
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {


  Loader2,

  Search,
  X,
} from 'lucide-react';
import { DOFUS_ROADMAPS } from '../data/roadmaps';
import { PROGRESSION_GUIDES } from '../data/progressionGuides';
import { DUNGEON_BOSSES } from '../data/dungeons';
import { META_STUFFS, requiredLevel } from '../data/metaStuffs';
import { DOFUS_ZAAPS } from '../data/zaaps';
import { DOFUS_UI_ICONS } from '../data/uiIcons';
import { WANTED_MONSTERS } from '../data/wantedAndJobs';
import { DREAM_MODIFIERS } from '../data/dreamsData';
import { LiveQuestSummary } from '../types/dofus';
import { searchQuests } from '../services/dofusdb';

interface CommandPaletteProps {
  desk:Desk; onPage:(id:string)=>void;
  open: boolean;
  onClose: () => void;
  onTravel: (x: number, y: number, label?: string) => void;
  onSelectGuide: (guideId: string) => void;
  onSelectBoss: (bossId: string) => void;
  onSelectStuff: (stuffId: string) => void;
  onOpenHunt?: () => void;
  onOpenOcre?: () => void;
  onOpenWanted?: () => void;
  onOpenDreams?: () => void;
  onOpenBeginner?: () => void;
  onOpenCart?: () => void;
  onOpenLiveQuest: (questId: number) => void;
}

interface PaletteItem extends Entry {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  badge?: string;
  iconUrl?: string;
  isCoord?: boolean;
  onSelect: () => void;
}

const ALL_GUIDES = [...DOFUS_ROADMAPS, ...PROGRESSION_GUIDES];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,desk,onPage,
  onClose,
  onTravel,
  onSelectGuide,
  onSelectBoss,
  onSelectStuff,
  onOpenHunt,
  onOpenOcre,
  onOpenWanted,
  onOpenDreams,
  onOpenBeginner,
  onOpenCart,
  onOpenLiveQuest,
}) => {
  const composing = React.useRef(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [liveQuests, setLiveQuests] = useState<LiveQuestSummary[]>([]);
  const [searchingLive, setSearchingLive] = useState(false);

  useEffect(() => {
    if (!open) {
      composing.current = false;
      setQuery('');
      setActiveIndex(0);
      setLiveQuests([]);
      return;
    }
  }, [open]);

  const [items,setItems]=useState<LiveItemDetail[]>([]);
  const [offline,setOffline]=useState(false);
  const {mode}=desk;
  const q=norm(query.trim());
  useEffect(()=>{
    setLiveQuests([]);setItems([]);setSearchingLive(false);setOffline(false);
    if(!open||mode!=='Recherche'||q.length<2||!/[a-z]/.test(q))return;
    let stale=false;
    const timer=setTimeout(()=>{
      setSearchingLive(true);
      const term=q.split(/\s+/).sort((a,b)=>b.length-a.length)[0];
      Promise.allSettled([
        searchQuests({query:query.trim(),limit:8}).then(r=>{if(!stale)setLiveQuests(r.quests)}),
        searchEquipmentItems(term,undefined,{limit:48}).then(r=>{if(!stale)setItems(r.items.filter(it=>q.split(/\s+/).every(t=>norm(it.name).includes(t))).slice(0,12))})
      ]).then(res=>{if(!stale){setSearchingLive(false);setOffline(res.some(x=>x.status==='rejected'))}});
    },260);
    return ()=>{stale=true;clearTimeout(timer)};
  },[query,open,mode]);

  const results = useMemo<PaletteItem[]>(() => {
    if(!open)return [];
    const list: PaletteItem[] = [];
    function revive(e:Entry):PaletteItem{
      const id=e.id.slice(e.id.indexOf('-')+1);
      return {...e,onSelect:()=>{
        if(e.id.startsWith('atlas-')){const m=id.match(/^(-?\d+)-(-?\d+)$/);if(m)window.dispatchEvent(new CustomEvent('dodex-atlas',{detail:{x:+m[1],y:+m[2]}}))}
        else if(e.id.startsWith('page-'))onPage(id);
        else if(e.id.startsWith('boss-'))onSelectBoss(id);
        else if(e.id.startsWith('stuff-'))onSelectStuff(id);
        else if(e.id.startsWith('guide-'))onSelectGuide(id);
        else if(e.id.startsWith('liveq-'))onOpenLiveQuest(+id);
        else if(e.id.startsWith('wanted-')){
          const w=WANTED_MONSTERS.find(w=>String(w.id)===id);if(w)onTravel(w.spawnCoord.x,w.spawnCoord.y,w.name);
        }else if(e.id.startsWith('zaap-')||e.id.startsWith('coord-')){
          const m=id.match(/^(-?\d+)-(-?\d+)$/);if(m)onTravel(+m[1],+m[2],e.title);
        }else if(e.id.startsWith('dream-'))onOpenDreams?.();
        else if(e.id.startsWith('tool-')){
          const tools:Record<string,(()=>void)|undefined>={'treasure-hunt':onOpenHunt,'ocre-tracker':onOpenOcre,'wanted-jobs':onOpenWanted,dreams:onOpenDreams,beginner:onOpenBeginner,'shopping-cart':onOpenCart};
          tools[id]?.();
        }else desk.floating(e);
        onClose();
      }};
    }
    const matches=(e:Entry)=>norm(e.title+' '+e.subtitle+' '+e.group).includes(q);
    if(mode!=='Recherche')return (mode==='Favoris'?desk.favorites:desk.history).filter(matches).map(revive);
    const nav=pages.filter(matches).map(revive);
    if(!q){
      const safe=(e:Entry)=>!/^(coord|wanted|zaap)-/.test(e.id);
      list.push(...desk.favorites.filter(safe).slice(0,4).map(revive),...desk.history.filter(safe).slice(0,4).map(revive));
    }
    if(q)list.push(...nav);
    // 1. Direct coordinate auto-travel detection!
    const coordMatch = query.trim().match(/^\[?\s*(-?\d+)\s*[,; ]\s*(-?\d+)\s*\]?$/);
    if (coordMatch) {
      const x = Number(coordMatch[1]);
      const y = Number(coordMatch[2]);
      list.push(revive({id:'atlas-'+x+'-'+y,group:'Monde des Douze',title:'Voir sur la carte ['+x+', '+y+']',subtitle:'Centrer la carte sur ces coordonnées'}));
      list.push({
        id: `coord-${x}-${y}`,
        group: 'Auto-Travel Instantané',
        title: `Aller en [${x}, ${y}]`,
        subtitle: `Envoyer /travel ${x} ${y} vers Dofus`,
        badge: 'Entrée',
        isCoord: true,
        onSelect: () => {
          onTravel(x, y, 'Commande rapide');
          onClose();
        },
      });
    }

    // 1b. Quick Treasure Hunt Assistant Shortcut
    if (
      onOpenHunt &&
      (!q || ['chasse', 'tresor', 'trésor', 'phorreur', 'indice', 'malle'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-treasure-hunt',
        group: 'Outils Rapides',
        title: 'Assistant Chasse au Trésor & Phorreurs',
        subtitle: 'Indices DofusDB live + flèches ↑↓←→ + Auto-Travel instantané',
        badge: 'Live',
        iconUrl: DOFUS_UI_ICONS.treasureChest,
        onSelect: () => {
          onOpenHunt();
          onClose();
        },
      });
    }

    if (
      onOpenOcre &&
      (!q || ['ocre', 'archi', 'archimonstre', 'moisson', 'otomai', 'capture'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-ocre-tracker',
        group: 'Outils Rapides',
        title: 'Éternelle Moisson — 286 Archimonstres (Dofus Ocre)',
        subtitle: 'Suivi par perso, doublons échangeables, étapes Otomaï et auto-travel de zone',
        badge: 'Ocre',
        iconUrl: DOFUS_UI_ICONS.dofusOcre,
        onSelect: () => {
          onOpenOcre();
          onClose();
        },
      });
    }

    if (
      onOpenWanted &&
      (!q || ['avis', 'recherche', 'brisage', 'rune', 'kamas', 'doplon', 'aviton'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-wanted-jobs',
        group: 'Outils Rapides',
        title: 'Avis de Recherche & Brisage Runes',
        subtitle: '32 avis officiels (Doplons & zones de spawn) et calculateur de rentabilité brisage',
        badge: 'Doplons',
        iconUrl: DOFUS_UI_ICONS.doplon,
        onSelect: () => {
          onOpenWanted();
          onClose();
        },
      });
    }

    if (
      onOpenDreams &&
      (!q || ['songe', 'songes', 'infini', 'cauchemar', 'paradoxe', 'reve', 'rêve', 'reflet'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-dreams',
        group: 'Outils Rapides',
        title: 'Assistant Songes Infinis (PvM 200)',
        subtitle: 'Modificateurs Rêves/Paradoxes/Cauchemars, tier-list Boss et priorités de bonus',
        badge: 'Songes',
        iconUrl: DOFUS_UI_ICONS.songesInfinis,
        onSelect: () => {
          onOpenDreams();
          onClose();
        },
      });
    }

    if (
      onOpenBeginner &&
      (!q || ['debutant', 'débutant', 'apprendre', 'academie', 'académie', 'tuto', 'commencer', 'incarnam', 'base'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-beginner',
        group: 'Outils Rapides',
        title: 'Académie Débutant — Apprendre & Faire le jeu (1 → 200)',
        subtitle: '6 fiches illustrées (PA/PM, éléments, classes, stuff, kamas) + parcours complet pas à pas',
        badge: 'Débutant',
        iconUrl: DOFUS_UI_ICONS.beginnerManual,
        onSelect: () => {
          onOpenBeginner();
          onClose();
        },
      });
    }

    if (
      onOpenCart &&
      (!q || ['panier', 'hdv', 'course', 'shopping', 'ressource', 'craft'].some((kw) => kw.includes(q) || q.includes(kw)))
    ) {
      list.push({
        id: 'tool-shopping-cart',
        group: 'Outils Rapides',
        title: 'Panier Ressources HDV Global',
        subtitle: 'Toutes tes ressources de crafts, clés & Almanax fusionnées avec Auto-Travel HDV',
        badge: 'HDV',
        iconUrl: DOFUS_UI_ICONS.hdvBourse,
        onSelect: () => {
          onOpenCart();
          onClose();
        },
      });
    }

    // 2. Guides (Dofus & Parcours)
    const matchedGuides = (q
      ? ALL_GUIDES.filter((g) => norm(g.name).includes(q) || norm(g.subtitle).includes(q))
      : ALL_GUIDES.slice(0, 4)
    ).slice(0, 5);

    for (const g of matchedGuides) {
      list.push({
        id: `guide-${g.id}`,
        group: 'Guides & Dofus',
        title: g.name,
        subtitle: g.subtitle,
        badge: `Niv. ${g.level}`,
        iconUrl: g.iconUrl,
        onSelect: () => {
          onSelectGuide(g.id);
          onClose();
        },
      });
    }

    // 3. Boss & Donjons
    const matchedBosses = (q
      ? DUNGEON_BOSSES.filter(
          (b) =>
            norm(b.name).includes(q) ||
            norm(b.zone).includes(q) ||
            norm(b.dungeonName).includes(q)
        )
      : DUNGEON_BOSSES.slice(0, 3)
    ).slice(0, 5);

    for (const b of matchedBosses) {
      list.push({
        id: `boss-${b.id}`,
        group: 'Donjons & Boss',
        title: b.name,
        subtitle: `${b.dungeonName} • [${b.entrance.x},${b.entrance.y}]`,
        badge: `Niv. ${b.level}`,
        iconUrl: b.imgUrl,
        onSelect: () => {
          onSelectBoss(b.id);
          onClose();
        },
      });
    }

    // 4. Meta Stuffs
    if (q) {
      const matchedStuffs = META_STUFFS.filter(
        (s) =>
          norm(s.name).includes(q) ||
          norm(s.element).includes(q) ||
          String(s.levelBracket).includes(q)
      ).slice(0, 4);
      for (const s of matchedStuffs) {
        list.push({
          id: `stuff-${s.id}`,
          group: 'Équipements & Builds',
          title: s.name,
          subtitle: `${s.element} • ${s.budget}`,
          badge: `Niv. ${requiredLevel(s)}`,
          iconUrl: s.items[0]?.iconUrl,
          onSelect: () => {
            onSelectStuff(s.id);
            onClose();
          },
        });
      }

      // 4b. Avis de Recherche (Auto-Travel direct vers zone de spawn!)
      const matchedWanted = WANTED_MONSTERS.filter(
        (w) =>
          norm(w.name).includes(q) ||
          norm(w.region).includes(q) ||
          norm(w.subarea).includes(q)
      ).slice(0, 4);
      for (const w of matchedWanted) {
        list.push({
          id: `wanted-${w.id}`,
          group: 'Avis de Recherche (Auto-Travel)',
          title: w.name,
          subtitle: `${w.region} · ${w.subarea} [${w.spawnCoord.x},${w.spawnCoord.y}] • ${w.doplons} doplons`,
          badge: `Niv. ${w.level}`,
          isCoord: true,
          onSelect: () => {
            onTravel(w.spawnCoord.x, w.spawnCoord.y, w.name);
            onClose();
          },
        });
      }

      // 4c. Modificateurs Songes Infinis
      const matchedDreams = DREAM_MODIFIERS.filter(
        (m) => norm(m.name).includes(q) || norm(m.effect).includes(q)
      ).slice(0, 3);
      for (const m of matchedDreams) {
        list.push({
          id: `dream-${m.id}`,
          group: 'Songes Infinis',
          title: m.name,
          subtitle: `${m.effect} — Contre : ${m.counter}`,
          badge: `${m.tier} · ${m.danger}`,
          iconUrl: DOFUS_UI_ICONS.songesInfinis,
          onSelect: () => {
            onOpenDreams?.();
            onClose();
          },
        });
      }
    }

    // 5. Zaaps 1-clic
    const matchedZaaps = (q
      ? DOFUS_ZAAPS.filter(
          (z) => norm(z.name).includes(q) || norm(z.region).includes(q)
        )
      : DOFUS_ZAAPS.slice(0, 3)
    ).slice(0, 5);

    for (const z of matchedZaaps) {
      list.push({
        id: `zaap-${z.x}-${z.y}`,
        group: 'Zaaps (Auto-Travel 1-Clic)',
        title: z.name,
        subtitle: `${z.region} — /travel ${z.x} ${z.y}`,
        badge: `[${z.x},${z.y}]`,
        iconUrl: DOFUS_UI_ICONS.zaapPortal,
        onSelect: () => {
          onTravel(z.x, z.y, z.name);
          onClose();
        },
      });
    }

    // 6. Live 1,998 DofusDB Quests
    for (const lq of liveQuests) {
      list.push({
        id: `liveq-${lq.id}`,
        group: 'Quêtes DofusDB (Base Live)',
        title: lq.name,
        subtitle: `Quête officielle #${lq.id} — Ouvrir les étapes & maps`,
        badge: `Niv. ${lq.levelMin}`,
        iconUrl: DOFUS_UI_ICONS.questsScroll,
        onSelect: () => {
          onOpenLiveQuest(lq.id);
          onClose();
        },
      });
    }

    if(!q)list.push(...nav);
    if(q.length>=2){
      for(const it of items)list.push(revive({id:'item-'+it.id,title:it.name,iconUrl:it.iconUrl,group:'Objets & ressources',badge:'Niv. '+it.level,subtitle:'DofusDB · Objet '+it.id,lines:[...it.stats,it.description]}));
      for(const it of META_STUFFS.flatMap(b=>b.items)){
        if(norm(it.name).includes(q))list.push(revive({id:'item-'+it.dofusdbId,title:it.name,iconUrl:it.iconUrl,group:'Objets & ressources',badge:'Niv. '+it.level,subtitle:it.slot}));
      }
      for(const g of ALL_GUIDES)for(const step of g.phases.flatMap(p=>p.quests)){
        if(norm(step.name).includes(q))list.push(revive({id:'liveq-'+step.dofusdbId,title:step.name,group:'Quêtes des guides',subtitle:g.name,iconUrl:g.iconUrl}));
      }
    }
    const seen=new Set<string>();
    return list.filter(e=>!seen.has(e.id)&&seen.add(e.id));
  },[open,query,mode,items,liveQuests,desk,onPage,onClose,onTravel,onSelectGuide,onSelectBoss,onSelectStuff,onOpenHunt,onOpenOcre,onOpenWanted,onOpenDreams,onOpenBeginner,onOpenCart,onOpenLiveQuest]);

  const input=React.useRef<HTMLInputElement>(null);
  const rail=React.useRef<HTMLDivElement>(null);
  const [confirm,setConfirm]=useState(false);
  useEffect(()=>{rail.current?.scrollTo(0,0)},[mode,query]);
  useEffect(()=>{setActiveIndex(0);setConfirm(false);if(open)input.current?.focus()},[mode,open,query]);
  const index=Math.min(activeIndex,Math.max(0,results.length-1));
  const selected=results[index];
  const clean=({onSelect,...entry}:PaletteItem)=>entry;
  function launch(item:PaletteItem,float=false){
    const e=clean(item);
    desk.visit(e);
    if(float&&!/^(page|tool)-/.test(e.id)){desk.floating(e);onClose()}
    else item.onSelect();
  }
  useEffect(()=>{
    if(!open)return;
    const keys=(event:KeyboardEvent)=>{
      // Laisser l'IME traiter ses touches, y compris le keydown de validation (229).
      if(event.isComposing||event.keyCode===229||(event.target===input.current&&composing.current))return;
      if(event.key==='Escape'){event.preventDefault();onClose()}
      if(event.target!==input.current)return;
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        event.preventDefault();
        const n=results.length;if(!n)return;
        const next=(index+(event.key==='ArrowDown'?1:-1)+n)%n;
        setActiveIndex(next);rail.current?.children[next]?.scrollIntoView({block:'nearest'});
      }
      if(event.key==='Enter'&&selected){event.preventDefault();launch(selected,event.shiftKey)}
    };
    window.addEventListener('keydown',keys);
    return ()=>window.removeEventListener('keydown',keys);
  },[open,selected,index,results]);
  if(!open)return null;
  return createPortal(<div className="dodex-glass-backdrop ds-back" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-label="Recherche universelle" className="ds-search" onClick={e=>e.stopPropagation()}>
      <header><Search/><input autoFocus ref={input} placeholder={mode==='Recherche'?'Quête, objet, boss, outil, coordonnées…':'Filtrer les résultats…'}
        value={query} onChange={e=>setQuery(e.target.value)}
        onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}}
        onBlur={()=>{composing.current=false}}/>
        {searchingLive&&<Loader2 style={{animation:'spin 1s linear infinite'}}/>}
        <button title="Fermer (Échap)" onClick={onClose}><X/></button>
      </header>
      <SectionNav variant="plain" label="Recherche et favoris">{(['Recherche','Favoris','Historique'] as Mode[]).map(m=>
        <button key={m} aria-pressed={mode===m} onClick={()=>{desk.show(m);setQuery('')}}>{m} {m==='Favoris'?desk.favorites.length:m==='Historique'?desk.history.length:''}</button>)}
        {mode==='Historique'&&desk.history.length>0&&<button style={{marginLeft:'auto'}} onClick={()=>{if(confirm)desk.clear();setConfirm(!confirm)}}>{confirm?'Confirmer la suppression':'Effacer'}</button>}
      </SectionNav>
      <div className="ds-grid">
        <div className="ds-rail" ref={rail}>
         {results.map((r,i)=><div className="ds-row" key={r.id} aria-current={index===i?'true':undefined}
            onMouseMove={()=>{if(i!==index)setActiveIndex(i)}} onFocus={()=>setActiveIndex(i)}>
            <button onClick={()=>launch(r)}>
              {r.iconUrl?<img alt="" src={r.iconUrl}/>:<span className="ds-gem">◇</span>}
              <span><b>{r.title}</b><small>{r.group}{mode==='Historique'&&r.time?' · '+new Date(r.time).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):''}</small></span>
            </button>
            <button title={desk.marked(r)?'Retirer des favoris':'Ajouter aux favoris'} aria-pressed={desk.marked(r)} onClick={()=>desk.star(clean(r))}><Star fill={desk.marked(r)?'currentColor':'none'}/></button>
            {!r.id.startsWith('page-')&&!r.id.startsWith('tool-')&&<button title="Ouvrir en fenêtre" onClick={()=>launch(r,true)}><PanelsTopLeft/></button>}
          </div>)}
          {!results.length&&<p>{searchingLive?'Recherche en cours…':query?'Aucun résultat':mode==='Favoris'?'Clique sur une étoile pour enregistrer un favori.':'Aucune visite enregistrée.'}</p>}
        </div>
        {selected&&<aside>
          <Details key={selected.id} e={selected}/>
          <button onClick={()=>launch(selected)}>{/^(coord|wanted|zaap)-/.test(selected.id)?'Envoyer /travel':'Ouvrir'}<ArrowRight/></button>
        </aside>}
      </div>
      <footer>{offline?'DofusDB partiellement indisponible · résultats locaux':results.length+' résultat'+(results.length>1?'s':'')}<span>↑ ↓ Parcourir　 Entrée Ouvrir　 Échap Fermer</span></footer>
    </section>
  </div>,document.body);
};
