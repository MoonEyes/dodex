import React,{useState} from 'react';
import { Award, BookOpen, Crown, Egg, Lock, Medal, Shield, Star, Trophy } from 'lucide-react';
import { Check, ChevronRight, Swords } from './DofusGlyphs';
import type {CharacterProfile} from '../types/dofus';
import { FilterGroup, SectionNav } from './EclipseNav';
import { CinematicBackdrop } from './CinematicMedia';
import {challenges,challengeKinds,progress} from './progress';
import './ProgressView.css';

type Props={onWanted:()=>void;profile:CharacterProfile;update:(patch:Partial<CharacterProfile>)=>void;guide:(id:string)=>void;boss:(id:string)=>void;toggle:(id:string)=>void};
const icons=[BookOpen,Swords,Shield,Egg];
const sections=['Collection','Succès','Badges'] as const;
type Section=typeof sections[number];
const tint=(color:string)=>({'--jewel':color} as React.CSSProperties);
function Meter({value,total}:{value:number;total:number}){
 return <div className="pg-meter"><i style={{width:Math.min(100,100*value/Math.max(1,total))+'%'}}/></div>
}
export default function ProgressView({onWanted,profile,update,guide,boss,toggle}:Props){
 const p=progress(profile);
 const [section,change]=useState<Section>('Collection');
 const [filter,setFilter]=useState(0);
 const [query,search]=useState('');
 const [pick,choose]=useState(profile.activeRoadmapId);

 const [category,setCategory]=useState('Tous');
 const [shown,more]=useState(60);
 const egg=p.eggs.find(r=>r.id===pick)??p.eggs[0];
 const objective=p.badges.find(b=>b.id===profile.goalBadge&&!b.earned)??p.badges.filter(b=>!b.earned).sort((a,b)=>b.count/b.goal-a.count/a.goal)[0];
 const switchTo=(s:Section)=>{change(s);setFilter(0);search('');setCategory('Tous')};
 const accepts=(done:boolean)=>!filter||done===(filter===2);
 const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const list=challenges.filter(a=>accepts(p.wins.has(a.id))&&(category==='Tous'||a.kind===category)&&normalize(a.name+' '+a.boss.name+' '+a.boss.dungeonName).includes(normalize(query.trim())));
 const eggs=p.eggs.filter(r=>accepts(r.owned));
 const badges=p.badges.filter(b=>accepts(b.earned));
 const manual=profile.ownedEggs??[];
 return <div className="pg">
  <header>
   <CinematicBackdrop scene="banner-progress" fallbackImage="banner-quests" className="scene-progress" embers={22} />
   <div className="pg-seal" style={{'--angle':(p.xp%250)*1.44+'deg'} as React.CSSProperties}><span><Crown size={18}/>{p.rank}</span></div>
   <div className="pg-id"><small>Rang DODEX · {p.rank}</small><h2>{profile.name}</h2>
    <p>{p.title||'Aventurier du Monde des Douze'}</p>
    <div title="10 XP par quête · 25 XP par succès de boss · 100 XP par Dofus"><Meter value={p.xp%250} total={250}/><p>{p.xp.toLocaleString('fr-FR')} XP · {250-p.xp%250} XP avant le rang {p.rank+1}</p></div>
   </div>
   <div className="pg-summary">{sections.map((s,i)=>{
     const Icon=[Egg,Trophy,Medal][i];
     return <button key={s} onClick={()=>switchTo(s)} aria-pressed={section===s}><Icon size={18}/><strong>{[p.owned,p.wins.size,p.earned.length][i]}{i!==1&&<em> / {i? p.badges.length:p.eggs.length}</em>}</strong>{s}</button>
   })}</div>
   <button className="pg-goal" onClick={()=>switchTo('Badges')}>
    <small><Star size={12}/> {objective?'Objectif suivi':'Tous les badges obtenus'}</small>
    <strong>{objective?.title||'Collection complète'} <ChevronRight size={15}/></strong>
    {objective&&<><p>{objective.name} · {objective.count} / {objective.goal}</p><Meter value={objective.count} total={objective.goal}/></>}
   </button>
  </header>
  <div className="pg-tools">
   <SectionNav label="Progression">{sections.map(s=><button key={s} className={s===section?'active':''} aria-pressed={s===section} onClick={()=>switchTo(s)}>{s}</button>)}</SectionNav>
   <button type="button" className="dofus-btn" onClick={onWanted}>Avis de recherche <ChevronRight size={13}/></button>
   <FilterGroup label="État de progression"  className="pg-switch">{['Tout','À obtenir','Obtenus'].map((l,i)=><button key={l} aria-pressed={filter===i} onClick={()=>setFilter(i)}>{l}</button>)}</FilterGroup>
  </div>
  {section==='Collection'&&<div className="pg-shelf">
   <div>
    <div className="pg-grid">{eggs.map((r,i)=><button className={'pg-egg '+(r.owned?'pg-won':'')} key={r.id} aria-pressed={r.id===egg.id} style={{...tint(r.bannerAccent),animationDelay:Math.min(i,8)*28+'ms'}} onClick={()=>choose(r.id)}>
      <span>{r.owned?<Check size={14}/>:<Lock size={12}/>}</span>
      <div className="pg-orb"><img src={r.iconUrl} alt=""/></div>
      <strong>{r.name}</strong><p>{r.owned?'Obtenu':r.done+' / '+r.list.length+(r.list.length===1?' quête':' quêtes')}</p>
      <Meter value={r.owned?1:r.done} total={r.owned?1:r.list.length}/>
    </button>)}</div>
    {!eggs.length&&<p className="pg-empty">{filter===2?'Aucun Dofus enregistré. Choisis un Dofus puis « Déjà obtenu » pour compléter ta collection.':'Tous les Dofus sont réunis.'}</p>}
   </div>
   <aside key={egg.id} style={tint(egg.bannerAccent)}>
    <small>{egg.category} · Niv. {egg.level}</small>
    <div className="pg-orb"><img src={egg.iconUrl} alt={egg.name}/></div>
    <h2>{egg.name}</h2><p>{egg.bonusText}</p>
    <hr/><small>Parcours · {egg.done} / {egg.list.length}</small><Meter value={egg.done} total={egg.list.length}/>
    <p>{egg.next?'Prochaine quête':'Parcours terminé'}</p><strong>{egg.next?.name||'Toutes les quêtes sont validées'}</strong>
    <button className="dofus-btn dofus-btn-primary" onClick={()=>guide(egg.id)}><BookOpen size={14}/> {egg.complete?'Revoir le guide':egg.done?'Continuer le guide':'Ouvrir le guide'}</button>
    {(!egg.complete||egg.manual)&&<button className="dofus-btn" onClick={()=>update({ownedEggs:egg.manual?manual.filter(id=>id!==egg.id):[...manual,egg.id]})}>{egg.manual?'Annuler l’ajout manuel':'Déjà obtenu'}</button>}
    <p>{egg.complete?'Débloqué par le parcours.':'L’ajout manuel ne valide aucune quête.'}</p>
   </aside>
  </div>}
  {section==='Succès'&&<>
    <div className="pg-tools"><input value={query} onChange={e=>search(e.target.value)} placeholder="Rechercher un boss ou un succès…" aria-label="Filtrer les succès"/>
     <select value={category} aria-label="Type de défi" onChange={e=>setCategory(e.target.value)}>{['Tous',...challengeKinds].map(c=><option key={c}>{c}</option>)}</select></div>
    <p>{list.length} succès de donjon · Ceux validés dans Donjons comptent aussi ici.</p>
    <div className="pg-cards">{list.slice(0,shown).map(a=>{
     const done=p.wins.has(a.id);
     return <article key={a.id} className={done?'pg-won':''}>
      <button className="pg-boss" onClick={()=>boss(a.boss.id)}><img alt="" src={a.boss.imgUrl}/>{a.boss.name}<ChevronRight size={14}/></button>
      <small>Niv. {a.boss.level} · 25 XP</small><h3>{a.name}</h3><p>{a.tip}</p>
      <button className="dofus-btn" aria-pressed={done} onClick={()=>toggle(a.id)}>{done?<Check size={14}/>:<Trophy size={14}/>}{done?'Validé · Annuler':'Valider le succès'}</button>
     </article>
    })}</div>{list.length>shown&&<button className="dofus-btn" onClick={()=>more(shown+60)}>Afficher la suite ({list.length-shown})</button>}
    {!list.length&&<p className="pg-empty">Aucun défi pour ces filtres.</p>}
  </>}
  {section==='Badges'&&<>
    <p>Choisis un objectif à suivre ou porte le titre d’un badge obtenu sur ton accueil.</p>
    <div className="pg-cards">{badges.map(b=>{
     const Icon=icons[b.group],active=b.earned?profile.displayBadge===b.id:objective?.id===b.id;
     return <article key={b.id} className={'pg-badge '+(b.earned?'pg-won':'')} style={tint(b.color)}>
      <div className="pg-medal"><Icon size={27}/><b>{['Ⅰ','Ⅱ','Ⅲ','Ⅳ'][b.tier]}</b></div><small>{['Bronze','Argent','Or','Éclipse'][b.tier]} · {b.earned?'Débloqué':'À obtenir'}</small>
      <h3>{b.title}</h3><p>{b.name} · {Math.min(b.count,b.goal)} / {b.goal}</p><Meter value={b.count} total={b.goal}/>
      <button disabled={!b.earned&&active} aria-pressed={active} className="dofus-btn" onClick={()=>{
       if(b.earned)update({displayBadge:active?undefined:b.id});
       else{update({goalBadge:b.id})}
      }}>{b.earned?<Award size={14}/>:<Star size={14}/>}{b.earned?(active?'Retirer le titre':'Porter le titre'):(active?'Objectif suivi':'Suivre cet objectif')}</button>
     </article>
    })}</div>{!badges.length&&<p className="pg-empty">{filter===2?'Valide une quête ou un succès pour débloquer ton premier badge.':'Tous les badges sont débloqués.'}</p>}
  </>}
  <footer>Rang DODEX · 10 XP par quête, 25 XP par succès de boss et 100 XP par Dofus. Les points suivent tes validations.</footer>
 </div>
}
