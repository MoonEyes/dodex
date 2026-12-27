import { FilterGroup, SectionNav } from './EclipseNav';
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import { Search, Plus, Minus, Maximize2, Grid3X3, MapPin, Radar, Star, X, Crosshair, Copy, Layers, ArrowRight } from 'lucide-react';
import { Compass, Navigation } from './DofusGlyphs';
import {coord,drawMap,key,norm,resources,Spot,tiles,View,XY,zones} from './atlasTerrain';
import {DOFUS_ZAAPS,findNearestZaap} from '../data/zaaps';
import {DUNGEON_BOSSES} from '../data/dungeons';
import {WANTED_MONSTERS} from '../data/wantedAndJobs';
import {DOFUS_ROADMAPS} from '../data/roadmaps';
import {PROGRESSION_GUIDES} from '../data/progressionGuides';
import {fetchOcreMonsters} from '../services/dofusdb';
import atlas from '../data/atlas.json';
import './WorldAtlas.css';

const categories:Record<string,[string,string]>={Zaaps:['✧','#70e7ee'],Donjons:['⚔','#ff9976'],Quêtes:['!','#ffe28c'],Avis:['◎','#ff86ab'],Archimonstres:['✦','#c49aff'],Repères:['★','#ffc15a']};
const base:Spot[]=[
 ...DOFUS_ZAAPS.map(p=>({...p,type:'Zaaps',detail:p.region})),
 ...atlas.dungeons.map(d=>{
   const boss=DUNGEON_BOSSES.find(b=>norm(d.name).includes(norm(b.name))||norm(b.dungeonName).includes(norm(d.name)));
   return {...d,type:'Donjons',boss:boss?.id??'live:'+d.id,detail:(boss?boss.name+' · ':'')+'Niv. '+d.level};
 }),
 ...WANTED_MONSTERS.flatMap(w=>[{...w.spawnCoord,type:'Avis',name:w.name,detail:'Zone indicative · '+w.subarea},{...w.questCoord,type:'Quêtes',name:w.questCoord.npc,detail:'Avis · '+w.name}]),
 ...[...DOFUS_ROADMAPS,...PROGRESSION_GUIDES].flatMap(g=>g.phases.flatMap(p=>p.quests.flatMap(q=>q.steps.flatMap(s=>(s.coords??[]).map(c=>({...c,type:'Quêtes',name:s.npcName||c.label||q.name,quest:q.dofusdbId>0?q.dofusdbId:undefined,detail:q.name+' · '+s.title})))))),
];
const labels:Spot[]=zones.map(z=>({x:z.x,y:z.y,type:'Zone',name:z.name,zone:z.id,detail:z.region+' · Niv. '+z.level}));
const dist=(a:XY,b:XY)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const home={x:-6,y:-17,scale:10};
function read<T,>(key:string,initial:T):T{try{return JSON.parse(localStorage.getItem(key)??'null')??initial}catch{return initial}}
type Props={character:import('../types/dofus').CharacterProfile;guide:typeof DOFUS_ROADMAPS[number];consume:()=>void;profile:string;target?:Spot;onTravel:(x:number,y:number,n:string)=>void;onBoss:(id:string)=>void;onQuest:(n:number)=>void};
export default function WorldAtlas({character,guide,consume,profile,target,onTravel,onBoss,onQuest}:Props){
 const store='dodex.atlas.v1.'+profile;
 const [pins,pin]=useState<Spot[]>(()=>read(store+'.pins',[]));
 const [activity,setActivity]=useState('Donjons');
 const [view,move]=useState<View>(()=>read(store+'.view',home));
 const [enabled,enable]=useState<string[]>(()=>read(store+'.layers',['Zaaps','Repères']));
 const [query,search]=useState('');
 const [selected,select]=useState<Spot>();
 const [hover,point]=useState<XY>();
 const [material,setMat]=useState('');
 const [arch,setArch]=useState<Spot[]>([]);
 const [notice,message]=useState('');
 const [panel,setPanel]=useState<'Calques'|'Autour'|'Lieu'>('Autour');
 const [grid,toggle]=useState(true);
 const [title,rename]=useState('');
 const [size,resize]=useState({w:0,h:0});
 const [copied,copy]=useState(false);
 const stage=useRef<HTMLDivElement>(null), canvas=useRef<HTMLCanvasElement>(null);
 const drag=useRef<{x:number;y:number;v:View;moved:boolean}>();
 const {w,h}=size;
 const persist=(k:string,data:unknown)=>{try{localStorage.setItem(store+k,JSON.stringify(data))}catch{message('Stockage local indisponible')}};
 useEffect(()=>persist('.pins',pins),[pins]);
 useEffect(()=>persist('.layers',enabled),[enabled]);
 useEffect(()=>{const t=setTimeout(()=>persist('.view',view),200);return ()=>clearTimeout(t)},[view]);
 useLayoutEffect(()=>{
   const el=stage.current!;const ro=new ResizeObserver(()=>resize({w:el.clientWidth,h:el.clientHeight}));ro.observe(el);
   const wheel=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect();zoom(e.deltaY<0?1.19:1/1.19,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)};
   el.addEventListener('wheel',wheel,{passive:false});
   return ()=>{ro.disconnect();el.removeEventListener('wheel',wheel)};
 },[]);
 useEffect(()=>{
  if(!enabled.includes('Archimonstres')||arch.length)return;
  let stop=false;message('Chargement du bestiaire…');
  fetchOcreMonsters().then(list=>{
   if(stop)return;
   const found=list.flatMap(m=>{
     const z=zones.find(z=>z.id===m.subareaId);
     return z&&m.kind==='archimonstre'?[{x:z.x,y:z.y,zone:z.id,name:m.name,type:'Archimonstres',detail:'Zone indicative · '+m.subareaName}]:[];
   });
   setArch(found);message(found.length?'Zones indicatives du monde principal':'Aucune zone disponible');
  }).catch(()=>{if(!stop)message('Bestiaire indisponible')});
  return ()=>{stop=true};
 },[enabled]);
 const all=useMemo(()=>[...pins,...base,...arch],[pins,arch]);
 const visible=useMemo(()=>all.filter(p=>enabled.includes(p.type)),[all,enabled]);
 const matches=useMemo(()=>{
   const q=norm(query.trim());if(!q)return [];
   const m=q.match(/^\[?\s*(-?\d{1,3})\s*[,; ]\s*(-?\d{1,3})\s*\]?$/);
   if(m)return [{x:+m[1],y:+m[2],name:'Coordonnées',type:'Lieu'} as Spot];
   return [...all,...labels].filter(p=>norm(p.name+' '+(p.detail??'')).includes(q)).sort((a,b)=>Number(norm(b.name).startsWith(q))-Number(norm(a.name).startsWith(q))).slice(0,20);
 },[all,query]);
 const highlights=useMemo(()=>new Set(material?zones.filter(z=>z.items.includes(+material)).map(z=>z.id):selected?.zone?[selected.zone]:[]),[material,selected]);
 useLayoutEffect(()=>{drawMap(canvas.current!,view,w,h,highlights,grid)},[view,size,highlights,grid]);
 const focus=(p:Spot,center=true)=>{
   setCluster([]);select(p);rename(p.name);setPanel('Lieu');search('');copy(false);
   if(center)move(v=>({x:p.x,y:p.y,scale:Math.max(v.scale,19)}));
 };
 useEffect(()=>{if(target){focus(target);consume()}},[target]);
 function zoom(factor:number,dx=0,dy=0){
   move(v=>{const scale=Math.min(56,Math.max(1.3,v.scale*factor)),d=1/v.scale-1/scale;
     return {scale,x:v.x+dx*d/1.52,y:v.y+dy*d}});
 }
 function fit(list:XY[]){
  const xs=list.map(p=>p.x),ys=list.map(p=>p.y);
  const a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
  move({x:(a+b)/2,y:(c+d)/2,scale:Math.max(1.3,Math.min(26,(w-88)/((b-a+2)*1.52),(h-80)/(d-c+2)))});
 }
 const project=(p:XY)=>({left:w/2+(p.x-view.x)*view.scale*1.52,top:h/2+(p.y-view.y)*view.scale});
 const cell=(e:React.PointerEvent)=>{
   const r=stage.current!.getBoundingClientRect();
   return {x:Math.round(view.x+(e.clientX-r.left-w/2)/view.scale/1.52),y:Math.round(view.y+(e.clientY-r.top-h/2)/view.scale)};
 };
 const groups=useMemo(()=>{
   const groups:{p:Spot;list:Spot[];left:number;top:number}[]=[];
   for(const p of visible){
    const {left,top}=project(p);if(left<0||left>w||top<0||top>h)continue;
    const g=groups.find(g=>Math.hypot(g.left-left,g.top-top)<29);
    if(g)g.list.push(p);else groups.push({p,list:[p],left,top});
   }
   return groups;
 },[visible,view,size]);
 const [cluster,setCluster]=useState<Spot[]>([]);
 const z=selected&&tiles.get(key(selected));
 const nearest=selected&&findNearestZaap(selected.x,selected.y);
 const here=selected?all.filter(p=>key(p)===key(selected)):[];
 const saved=selected&&pins.some(p=>key(p)===key(selected));
 const anchor=selected??{x:Math.round(view.x),y:Math.round(view.y)};
 const pending=useMemo(()=>guide.phases.flatMap(phase=>phase.quests)
   .filter(q=>!character.completedQuestIds.includes(q.dofusdbId))
   .flatMap(q=>q.steps.filter(step=>!character.completedStepIds.includes(step.id))
     .flatMap(step=>(step.coords??[]).map(c=>({...c,name:q.name,type:'Quêtes',quest:q.dofusdbId>0?q.dofusdbId:undefined,detail:step.title}))).slice(0,1))
   .slice(0,3),[guide,character.completedQuestIds,character.completedStepIds]);
 const nearby=useMemo(()=>{
   const seen=new Set<string>();
   return all.filter(p=>p.type===activity && !(p.quest && character.completedQuestIds.includes(p.quest)))
    .sort((a,b)=>dist(a,anchor)-dist(b,anchor)).filter(p=>{
      const id=p.quest?'quest'+p.quest:key(p)+p.name;
      if(seen.has(id))return false;
      seen.add(id);return true;
    }).slice(0,6).map(p=>({...p,detail:'~'+dist(p,anchor)+' cases · '+(p.detail||p.type)}));
 },[activity,anchor.x,anchor.y,all,character.completedQuestIds]);
 const layers=Object.keys(categories);
 const rows=(spots:Spot[])=><div className="atlas-rows">{spots.map((p,i)=><button key={i} onClick={()=>{setCluster([]);focus(p)}}><span>{p.name}<small>{p.detail||p.type}</small></span><b>{coord(p)}</b></button>)}</div>;
 return <section className="atlas">
  <header><h2><Compass/> Monde des Douze</h2>
   <div className="atlas-find"><Search size={15}/><input aria-label="Rechercher sur la carte" placeholder="Lieu, PNJ, boss ou [x, y]…" value={query} onChange={e=>search(e.target.value)}
    onKeyDown={e=>{if(e.key==='Escape')search('');if(e.key==='Enter'&&matches[0])focus(matches[0])}}/>
    {query&&<button onClick={()=>search('')} aria-label="Effacer"><X size={14}/></button>}
    {query&&<div>{matches.length?rows(matches):<p>Aucun lieu trouvé</p>}</div>}
   </div>
   <button onClick={()=>{fit([{x:-89,y:-93},{x:44,y:72}]);search('')}}><Maximize2 size={14}/> Vue globale</button>
  </header>
  <div className="atlas-body">
   <div ref={stage} className="atlas-sea" tabIndex={0} aria-label="Carte interactive, flèches pour déplacer, plus et moins pour zoomer"
    onKeyDown={e=>{if(e.target!==e.currentTarget)return;
      if(e.key==='+'||e.key==='=')zoom(1.25);if(e.key==='-')zoom(.8);
      if(e.key.startsWith('Arrow')){e.preventDefault();move(v=>({...v,x:v.x+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)*60/v.scale,y:v.y+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0)*60/v.scale}))}}}
    onPointerDown={e=>{if(e.button!==0||(e.target as Element).closest('button'))return;
      search('');setCluster([]);drag.current={x:e.clientX,y:e.clientY,v:view,moved:false};e.currentTarget.setPointerCapture(e.pointerId)}}
    onPointerMove={e=>{point(cell(e));const d=drag.current;if(!d)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(Math.hypot(dx,dy)>4)d.moved=true;
      if(d.moved)move({...d.v,x:d.v.x-dx/d.v.scale/1.52,y:d.v.y-dy/d.v.scale})}}
    onLostPointerCapture={()=>drag.current=undefined}
    onPointerLeave={()=>point(undefined)}
    onPointerUp={e=>{if(drag.current&&!drag.current.moved){const p=cell(e);focus({...p,name:tiles.get(key(p))?.name||'Repère',type:'Lieu'},false)}drag.current=undefined}}>
    <canvas ref={canvas}/>
    {groups.map(({p,list,left,top})=><button key={key(p)} title={p.name+' '+coord(p)+(list.length>1?' · '+list.length+' lieux':'')}
      className="atlas-dot" style={{left,top,'--tint':categories[p.type][1]} as React.CSSProperties}
      onClick={()=>{if(list.length>1){setCluster(list);setPanel('Lieu')}else{setCluster([]);focus(p,false)}}}>
      {list.length>1?list.length:categories[p.type][0]}</button>)}
    {selected&&<div className="atlas-target" style={project(selected)}/>}
    <div className="atlas-tools">
      <button title="Zoom avant" onClick={()=>zoom(1.3)}><Plus/></button><button title="Zoom arrière" onClick={()=>zoom(1/1.3)}><Minus/></button>
      <button title="Recentrer" onClick={()=>move(home)}><Crosshair/></button><button title="Grille" aria-pressed={grid} onClick={()=>toggle(!grid)}><Grid3X3/></button>
    </div>
    <div className="atlas-read">{hover?coord(hover)+'  '+(tiles.get(key(hover))?.name||''):'Glisse pour explorer · Molette pour zoomer'}</div>
    <div className="atlas-north">N<br/>✧</div>
   </div>
   <aside>
    <SectionNav variant="plain" label="Outils de la carte">{(['Calques','Lieu','Autour'] as const).map((t,i)=><button key={t} aria-pressed={t===panel} onClick={()=>{setPanel(t);setCluster([])}}>{[<Layers size={13}/>,<MapPin size={13}/>,<Radar size={13}/>][i]}{t}</button>)}</SectionNav>
    <div key={panel} className="atlas-pane">
     {panel==='Calques'&&<>
      <h4>Points d’intérêt</h4>
      {layers.map(t=><button key={t} className="atlas-filter" aria-pressed={enabled.includes(t)} onClick={()=>enable(enabled.includes(t)?enabled.filter(k=>k!==t):[...enabled,t])}>
       <i style={{color:categories[t][1]}}>{categories[t][0]}</i>{t}<small>{all.filter(p=>p.type===t).length}</small><em/>
      </button>)}
      {enabled.includes('Archimonstres')&&<p>{notice}</p>}
      <h4>Zones de récolte</h4>
      <select aria-label="Ressource à récolter" value={material} onChange={e=>{setMat(e.target.value);select(undefined);setCluster([])}}>
       <option value="">Toutes les ressources</option>
       {Object.entries(resources).sort((a,b)=>a[1].localeCompare(b[1],'fr')).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
      {material?<><p>{highlights.size} zones de présence potentielle</p>{rows(labels.filter(p=>highlights.has(p.zone!)))}</>:<p>Choisis une ressource pour éclairer ses zones de récolte.</p>}
      {pins.length>0&&<><h4>Mes repères</h4>{rows(pins)}</>}
      <p>Monde principal · {zones.length} zones<br/>Données locales Dofus et DofusDB</p>
     </>}
     {panel==='Lieu'&&(cluster.length?<><h4>{cluster.length} lieux proches</h4>{rows(cluster)}</>:!selected?<p>Clique sur la carte pour choisir un lieu.</p>:<>
       <h4>{selected.type} · {coord(selected)}</h4><h3>{selected.name}</h3>
       <p>{selected.detail}</p><p>{z?z.region+' · '+z.name+' · Niv. '+z.level:'Hors des zones cartographiées'}</p>
       {selected.boss&&<button className="atlas-wide" onClick={()=>onBoss(selected.boss!)}>Guide du boss <ArrowRight size={14}/></button>}
       {!!selected.quest&&<button className="atlas-wide" onClick={()=>onQuest(selected.quest!)}>Voir la quête <ArrowRight size={14}/></button>}
       <div className="atlas-actions">
        <button title="Copier les coordonnées" onClick={async()=>{try{await navigator.clipboard.writeText(coord(selected));copy(true)}catch{copy(false)}}}><Copy size={14}/>{copied?'Copié':coord(selected)}</button>
        <button className="atlas-gold" title="Envoyer la commande /travel à Dofus" onClick={()=>onTravel(selected.x,selected.y,selected.name)}><Navigation size={14}/> /travel</button>
       </div>
       {nearest&&<><h4>Zaap proche · ~{nearest.distance} cases</h4>{rows([{...nearest.zaap,type:'Zaaps'}])}</>}
       <h4>Repère personnel</h4>
       {!saved&&<input maxLength={54} value={title} aria-label="Nom du repère" onChange={e=>rename(e.target.value)}/>}
       <button className="atlas-wide" aria-pressed={saved} onClick={()=>{
         if(saved)pin(pins.filter(p=>key(p)!==key(selected)));
         else{pin([...pins,{...selected,name:title.trim()||selected.name,type:'Repères'}]);if(!enabled.includes('Repères'))enable([...enabled,'Repères'])}
       }}><Star size={15}/>{saved?'Retirer le repère':'Enregistrer le repère'}</button>
       <button className="atlas-wide" onClick={()=>setPanel('Autour')}><Radar size={15}/>Explorer les environs</button>
       {here.length>0&&<><h4>À ces coordonnées</h4>{rows(here)}</>}
       {z&&z.items.length>0&&<><h4>Ressources de la zone</h4><div className="atlas-tags">{z.items.map(id=><button key={id} onClick={()=>{setMat(String(id));setPanel('Calques')}}>{resources[id]}</button>)}</div></>}
     </>)}
     {panel==='Autour'&&<>
       {pending.length>0&&<div className="atlas-guide"><h4>Guide en cours · {guide.name}</h4>{rows(pending)}</div>}
       <h4>{selected?'Autour du lieu':'Centre de la carte'} · {coord(anchor)}</h4>
       {selected&&<button className="atlas-wide" onClick={()=>select(undefined)}><Crosshair size={14}/>Suivre le centre de la carte</button>}
       <FilterGroup label="Activités à proximité" className="atlas-activities">{['Donjons','Quêtes','Avis','Zaaps'].map(t=>
         <button key={t} aria-pressed={activity===t} onClick={()=>setActivity(t)}>{t}</button>)}</FilterGroup>
       {nearby.length?rows(nearby):<p>Aucun résultat disponible.</p>}
       <p>Distances en cases, sans tenir compte des obstacles. Les quêtes terminées sont masquées.</p>
     </>}
    </div>
   </aside>
  </div>
 </section>
}
