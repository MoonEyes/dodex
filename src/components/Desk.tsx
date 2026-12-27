import { NavRailCrest } from './NavRailCrest';
import {ChoicePanel} from './EclipseNav';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import { House, BookOpen, Shield, Wrench, Users, Settings, Trophy, History, Ellipsis, Minus, PanelsTopLeft, Plus, Star, X, ArrowDownLeft, Maximize2, Minimize2 } from 'lucide-react';
import { ChevronLeft, ChevronRight, Coins, Compass, Sparkles, Swords } from './DofusGlyphs';
import {guides,workshop} from './NavigationItems';
import {fetchQuestById,fetchItemDetail} from '../services/dofusdb';
import {DUNGEON_BOSSES} from '../data/dungeons';
import {META_STUFFS} from '../data/metaStuffs';
import {DOFUS_ROADMAPS} from '../data/roadmaps';
import {PROGRESSION_GUIDES} from '../data/progressionGuides';
import './Desk.css';

export const names={hub:'Accueil',progress:'Progression',dofus:'Guides & Quêtes',dungeons:'Donjons & Boss',stuffs:'Équipements',hunt:'Chasse au trésor',wanted:'Avis de recherche',fm:'Forgemagie',ai:'Oracle IA',profiles:'Personnages',settings:'Paramètres'};
type Page=keyof typeof names;
export type Entry={id:string;title:string;subtitle:string;group:string;iconUrl?:string;badge?:string;lines?:string[];time?:number};
export type Mode='Recherche'|'Favoris'|'Historique';
const page=(id:string,title:string,subtitle:string):Entry=>({id:'page-'+id,title,subtitle,group:'Navigation'});
export const pages=[...Object.entries(names).map(([id,title])=>page(id,title,'Rubrique')),
 ...guides.map(g=>page('dofus/'+g.id,g.label,names.dofus)),...workshop.map(g=>page('stuffs/'+g.id,g.label,names.stuffs))];
function read<T,>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(key) || 'null')??fallback}catch{return fallback}}
function write(key:string,data:unknown){try{localStorage.setItem(key,JSON.stringify(data))}catch{/* Session only when storage is full. */}}
type Pane={entry:Entry;mini:boolean;detached?:boolean};
function loadBook(key:string) {
 const saved=read(key,{favorites:[] as Entry[],history:[] as Entry[]});
 const clean=(entries:Entry[])=>entries.flatMap(entry=>{
   if (['page-atlas','page-dreams','tool-dreams'].includes(entry.id) || /^(atlas|dream)-/.test(entry.id)) return [];
   const id=entry.id==='page-ocre'?'page-dofus/ocre':entry.id==='page-stuffs/fm'?'page-fm':entry.id;
   const page=pages.find(p=>p.id===id);
   if(page)return [{...entry,...page}];
   if(id==='tool-wanted-jobs')return [{...entry,title:names.wanted,subtitle:'Zones et doplons'}];
   return [entry];
 });
 return {favorites:clean(saved.favorites),history:clean(saved.history)};
}
export function initialPage(profile:string):Page {
 const saved=read<Page>('dodex.desk.1.'+profile+'.current','hub');
 return Object.prototype.hasOwnProperty.call(names,saved)?saved:'hub';
}
export function useDesk(profile:string,current:Page,go:(p:Page)=>void,sub:string){
 const key='dodex.desk.1.'+profile;
 const [book,setBook]=useState(()=>loadBook(key));
 const scroll=useRef(new Map<string,number>());
 const tabsKey=key+'.tabs';
 const previous=useRef(current);
 const loadTabs=()=>Array.from(new Set<Page>([...read<Page[]>(tabsKey,[]).filter(t=>Object.prototype.hasOwnProperty.call(names,t)),current]));
 const [tabs,tab]=useState<Page[]>(loadTabs);
 const [panes,set]=useState<Pane[]>([]);
 const [mode,show]=useState<Mode>('Recherche');
 const path=useRef<Page[]>([current]), index=useRef(0);
 const route=pages.find(p=>p.id==='page-'+current+(sub?'/'+sub:''))!;
 useLayoutEffect(()=>{scroll.current.clear();setBook(loadBook(key));tab(loadTabs());set([]);path.current=[current];index.current=0},[key]);
 function visit(entry:Entry){
   setBook(b=>({...b,history:[{...entry,time:Date.now()},...b.history.filter(x=>x.id!==entry.id)].slice(0,100)}));
 }
 useLayoutEffect(()=>{
   const prior=previous.current;
   previous.current=current;
   tab(old=>old.includes(current)?old:old.includes(prior)
     ?old.map(t=>t===prior?current:t):[...old,current]);
   set(old=>old.filter(w=>w.entry.id!=='page-'+current));
   if(path.current[index.current]!==current){
     path.current=[...path.current.slice(0,index.current+1),current].slice(-100);
     index.current=path.current.length-1;
   }
 },[current,key]);
 useLayoutEffect(()=>{visit(route)},[route.id,key]);
 const owner=useRef(key);
 useEffect(()=>{if(owner.current===key){write(key,book);write(tabsKey,tabs);write(key+".current",current)}owner.current=key},[book,key,tabs,current]);
 const star=(e:Entry)=>setBook(b=>({...b,favorites:b.favorites.some(f=>f.id===e.id)?b.favorites.filter(f=>f.id!==e.id):[e,...b.favorites]}));
 const marked=(e:Entry)=>book.favorites.some(f=>f.id===e.id);
 const remove=(id:string)=>set(old=>old.filter(p=>p.entry.id!==id));
 const raise=(id:string)=>set(old=>{const w=old.find(p=>p.entry.id===id);return w?[...old.filter(p=>p!==w),{...w,mini:false}]:old});
 const minimize=(id:string)=>set(old=>old.map(p=>p.entry.id===id?{...p,mini:true}:p));
 const floating=(e:Entry)=>set(old=>[...old.filter(w=>w.entry.id!==e.id),{entry:e,mini:false,detached:true}]);
 function openTab(p:Page,background=false){
   const pane=panes.find(w=>w.entry.id==='page-'+p);
   if(pane){raise(pane.entry.id);return}
   tab(old=>old.includes(p)?old:[...old,p]);
   if(!background)go(p);
 }
 const close=(p:Page)=>{
   scroll.current.delete('page-'+p);
   const rest=tabs.filter(t=>t!==p);
   if(p===current){
     const idx=tabs.indexOf(p);
     const neighbors=[...rest.slice(idx),...rest.slice(0,idx).reverse()];
     go(neighbors.find(t=>!panes.some(w=>w.entry.id==='page-'+t))??'hub');
   }
   tab(rest.length?rest:['hub']);
   remove('page-'+p);
 };
 const detach=()=>{
   floating(pages.find(e=>e.id==='page-'+current)!);
   openTab(tabs.find(t=>t!==current&&!panes.some(w=>w.entry.id==='page-'+t))??'hub');
 };
 const step=(d:number)=>{
   const p=path.current[index.current+d];
   if(p){index.current+=d;go(p)}
 };
 return {scroll,tabs,route,current,go,openTab,close,detach,step,back:index.current>0,forward:index.current<path.current.length-1,
   panes,remove,raise,minimize,floating,mode,show,marked,star,visit,...book,key,clear:()=>setBook(b=>({...b,history:[]}))};
}
export type Desk=ReturnType<typeof useDesk>;
const tabIcons={hub:House,dofus:BookOpen,dungeons:Swords,stuffs:Shield,hunt:Compass,wanted:Coins,fm:Wrench,ai:Sparkles,profiles:Users,settings:Settings,progress:Trophy};
export function Strip({d,open}:{d:Desk;open:(m:Mode)=>void}){
 const ref=useRef<HTMLDivElement>(null);
 const [overflow,edges]=useState({left:false,right:false});
 useLayoutEffect(()=>{
   const el=ref.current!;
   function sync(){
    const left=el.scrollLeft>1,right=el.scrollWidth-el.clientWidth-el.scrollLeft>1;
    edges(prev=>prev.left===left&&prev.right===right?prev:{left,right});
   }
   function reveal(){
    const slots=Math.max(1,Math.floor((el.clientWidth+4)/151));
    el.style.setProperty('--tab-size',(el.clientWidth+4)/slots-4+'px');
    el.classList.toggle('ds-full',el.children.length-1>slots);
    const active=el.querySelector<HTMLElement>('[aria-current]');
    if(active){
      el.style.setProperty('--beam-left',active.offsetLeft+'px');
      el.style.setProperty('--beam-width',active.offsetWidth+'px');
      const a=active.getBoundingClientRect(),r=el.getBoundingClientRect();
      if(a.right>r.right)el.scrollLeft+=a.right-r.right+3;
      else if(a.left<r.left)el.scrollLeft-=r.left-a.left+3;
    }
    sync();
   }
   reveal();
   const observer=new ResizeObserver(reveal);observer.observe(el);
   el.querySelectorAll(':scope > div,:scope > button').forEach(child=>observer.observe(child));
   el.addEventListener('scroll',sync);
   return ()=>{observer.disconnect();el.removeEventListener('scroll',sync)};
 },[d.current,d.tabs,d.panes]);
 const shift=(by:number)=>{
  const el=ref.current;
  if(!el)return;
  const step=(el.firstElementChild?.getBoundingClientRect().width??130)+4;
  el.scrollBy({left:Math.sign(by)*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 };
 const options=(Object.keys(names) as Page[]).map(id=>{
   const Icon=tabIcons[id];
   const detail=d.panes.some(w=>w.entry.id==='page-'+id)?'Fenêtre':d.tabs.includes(id)?'Déjà ouvert':undefined;
   return {id,label:names[id],icon:<Icon size={16}/>,detail};
 });
 return <div className="ds-strip">
  <button title="Précédent" disabled={!d.back} onClick={()=>d.step(-1)}><ChevronLeft/></button>
  <button title="Suivant" disabled={!d.forward} onClick={()=>d.step(1)}><ChevronRight/></button>
  <button className="ds-scroll" disabled={!overflow.left} title="Défiler vers la gauche" onClick={()=>shift(-230)}><ChevronLeft/></button>
  <div ref={ref} className="ds-tabs"  onWheel={e=>{if(e.deltaY)shift(e.deltaY)}}>
   {d.tabs.map(t=>{
     const pane=d.panes.find(w=>w.entry.id==='page-'+t);
     const Icon=pane?PanelsTopLeft:tabIcons[t];
     return <div key={t} onAuxClick={e=>{if(e.button===1&&d.tabs.length>1)d.close(t)}} className={pane?.mini?"ds-folded":undefined} aria-current={d.current===t?'page':undefined}>
       <button title={pane?'Restaurer '+names[t]:names[t]} onClick={()=>pane?d.raise(pane.entry.id):d.go(t)}>
         <Icon aria-hidden="true"/><span>{names[t]}</span>
       </button>
       {d.tabs.length>1&&<button title={'Fermer '+names[t]} onClick={()=>d.close(t)}><X/></button>}
     </div>
   })}
   {d.panes.filter(w=>w.mini&&!w.entry.id.startsWith('page-')).map(({entry:e})=><button className="ds-mini" key={e.id} onClick={()=>d.raise(e.id)} title={'Restaurer '+e.title}><PanelsTopLeft/>{e.title}</button>)}
   <i className="ds-beam crest-beam" aria-hidden="true"><NavRailCrest/></i>
  </div>
  <button className="ds-scroll" disabled={!overflow.right} title="Défiler vers la droite" onClick={()=>shift(230)}><ChevronRight/></button>
  <ChoicePanel mode="tools" label="Nouvel onglet" triggerIcon={<Plus/>} options={options} onSelect={id=>d.openTab(id)}/>
  <button title={d.marked(d.route)?'Retirer la page des favoris':'Ajouter cette page aux favoris'} aria-pressed={d.marked(d.route)} onClick={()=>d.star(d.route)}><Star fill={d.marked(d.route)?'currentColor':'none'}/></button>
  <ChoicePanel mode="tools" label="Plus d’actions" triggerIcon={<Ellipsis/>} columns={1}
    options={[
      ...(d.current==='hub'?[]:[{id:'detach',label:'Détacher cet onglet',icon:<PanelsTopLeft/>}]),
      {id:'favorites',label:'Favoris',icon:<Star/>},
      {id:'history',label:'Historique',icon:<History/>}
    ]} onSelect={id=>id==='detach'?d.detach():open(id==='favorites'?'Favoris':'Historique')}/>
 </div>
}

export function Frame({d,entry,children,attach}:{d:Desk;entry:Entry;children:React.ReactNode;attach?:()=>void}){
 const i=d.panes.findIndex(w=>w.entry.id===entry.id);
 const pane=d.panes[i];
 const ref=useRef<HTMLDivElement>(null);
 const [max,expand]=useState(false);
 const drag=useRef<number[]>();
 const key=d.key+'.rect.'+entry.id;
 useLayoutEffect(()=>{
   if(!attach)return;
   const main=ref.current?.querySelector('main');
   if(!main)return;
   main.scrollTop=d.scroll.current.get(entry.id)??0;
   const saveScroll=()=>d.scroll.current.set(entry.id,main.scrollTop);
   main.addEventListener('scroll',saveScroll);
   return ()=>main.removeEventListener('scroll',saveScroll);
 },[entry.id,d.key]);
 const offset=26*(i%6);
 const column=attach?0:i%Math.max(1,Math.floor((innerWidth-32)/382));
 const save=()=>{const el=ref.current;if(!el||max||!pane||pane.mini)return;
   const {left,top,width,height}=el.getBoundingClientRect();if(width)write(key,{left,top,width,height})};
 useLayoutEffect(()=>{
  const el=ref.current;if(!el||!pane||pane.mini||max)return;
  const place=()=>{
   const r=read(key,{left:Math.max(14,innerWidth-(attach?920+offset:396+column*382)),top:125+offset,width:attach?890:365,height:attach?610:455});
   const width=Math.min(r.width,innerWidth-16),height=Math.min(r.height,innerHeight-62);
   Object.assign(el.style,{width:width+'px',height:height+'px',left:Math.max(8,Math.min(innerWidth-width-8,r.left))+'px',top:Math.max(48,Math.min(innerHeight-height-8,r.top))+'px'});
  };
  place();window.addEventListener('resize',place);
  const observer=new ResizeObserver(save);observer.observe(el);
  return ()=>{observer.disconnect();window.removeEventListener('resize',place)};
 },[!!pane,pane?.mini,max,d.key]);
 useLayoutEffect(()=>{if(!pane){ref.current?.removeAttribute('style');expand(false)}},[!!pane]);
 const active=!attach||entry.id==='page-'+d.current;
 return <div data-desk-page={attach?entry.id.slice(5):undefined} ref={ref} className={pane?'ds-window'+(max?' ds-max':''):'ds-page'} hidden={pane?pane.mini:!active}
   style={pane?{zIndex:130+i}:undefined} onPointerDownCapture={()=>{if(pane&&i!==d.panes.length-1)d.raise(entry.id)}}>
   {pane&&<div className="ds-grip" onPointerDown={e=>{
    if(max||(e.target as Element).closest('button'))return;
    const r=ref.current!.getBoundingClientRect();drag.current=[e.clientX-r.left,e.clientY-r.top];e.currentTarget.setPointerCapture(e.pointerId)
   }} onPointerMove={e=>{if(!drag.current)return;const el=ref.current!;
     el.style.left=Math.max(0,Math.min(innerWidth-el.offsetWidth,e.clientX-drag.current[0]))+'px';
     el.style.top=Math.max(46,Math.min(innerHeight-el.offsetHeight,e.clientY-drag.current[1]))+'px';
   }} onLostPointerCapture={()=>{drag.current=undefined;save()}}>
    <b>{entry.title}</b>
    <button title="Favori" aria-pressed={d.marked(entry)} onClick={()=>d.star(entry)}><Star fill={d.marked(entry)?'currentColor':'none'}/></button>
    <button title="Réduire" onClick={()=>d.minimize(entry.id)}><Minus/></button>
    <button title={max?'Restaurer':'Agrandir'} onClick={()=>expand(!max)}>{max?<Minimize2/>:<Maximize2/>}</button>
    {attach&&<button title="Rattacher" onClick={attach}><ArrowDownLeft/></button>}
    <button title="Fermer" onClick={()=>attach?d.close(entry.id.slice(5) as Page):d.remove(entry.id)}><X/></button>
   </div>}
   {children}
 </div>
}
export function Details({e}:{e:Entry}){
 const [remote,set]=useState<string[]>([]);
 useEffect(()=>{
   let stale=false;
   const load=e.id.startsWith('liveq-')?fetchQuestById(+e.id.slice(6)).then(q=>q.steps.flatMap(s=>[s.name,...s.objectives.map(o=>o.text)])):
    e.id.startsWith('item-')&&!e.lines?.length?fetchItemDetail(+e.id.slice(5)).then(it=>[...it.stats,it.description]):null;
   if(load){set(['Chargement…']);load.then(lines=>{if(!stale)set(lines)}).catch(()=>{if(!stale)set(['Données indisponibles hors ligne.'])})}
   return ()=>{stale=true};
 },[e.id]);
 const boss=DUNGEON_BOSSES.find(b=>'boss-'+b.id===e.id);
 const build=META_STUFFS.find(b=>'stuff-'+b.id===e.id);
 const guide=[...DOFUS_ROADMAPS,...PROGRESSION_GUIDES].find(g=>'guide-'+g.id===e.id);
 const lines=boss?[boss.dungeonName+' · '+boss.zone,...boss.achievements.map(a=>a.name+' · '+a.tip)]:build?build.items.map(it=>it.slot+' · '+it.name):guide?guide.phases.flatMap(p=>p.quests.map(q=>q.name)):remote.length?remote:e.lines;
 return <article className="ds-detail">
  {e.iconUrl&&<img src={e.iconUrl} alt=""/>}
  <small>{e.group} {e.badge}</small><h3>{e.title}</h3><p>{e.subtitle}</p>
  {lines?.filter(Boolean).map((text,i)=><div key={i}>{text}</div>)}
 </article>
}
