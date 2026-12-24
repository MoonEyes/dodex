import { FilterGroup } from './EclipseNav';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DofusUnityCanvas } from './DofusUnityCanvas';
import type { EquipmentSlot, StuffItem } from '../data/metaStuffs';
import catalog from '../data/unityCosmetics.json';
import { Eye, EyeOff, X, Pause, Play, RotateCcw, RotateCw } from 'lucide-react';

const slots = {Coiffe:'hat', Cape:'cape', Bouclier:'shield', Arme:'weapon'} as const;
type Slot = keyof typeof slots;
type Mode = 'stuff'|'apparat'|'base';
type Props = {
  close:()=>void;
  avatar:React.ComponentProps<typeof DofusUnityCanvas>;
  mode:Mode; change:(value:Mode)=>void;
  getItem:(s:EquipmentSlot)=>StuffItem|undefined;
  models:Record<number,number>; actual:(id:number)=>number;
  assign:(id:number,skin:number)=>void;
  hidden:string[]; hide:(value:string[])=>void;
  turn:React.Dispatch<React.SetStateAction<number>>;
  paused:boolean; pause:(v:boolean)=>void;
};

export function Inspection({close,avatar,mode,change,getItem,models,actual,assign,hidden,hide,turn,paused,pause}:Props) {
  const panel=useRef<HTMLDialogElement>(null);
  const x=useRef<number|null>(null);
  const [zoom,setZoom]=useState(100);
  const [slot,select]=useState<Slot>(()=>(Object.keys(slots) as Slot[]).find(s=>getItem(s)) ?? 'Coiffe');
  const [preview,previewSkin]=useState(0);
  const [scene,setScene]=useState('#db9b46');
  const item=getItem(slot);
  const equipped=(Object.keys(slots) as Slot[]).filter(s=>getItem(s));
  const skins=equipped.map(s=>{
    const id=getItem(s)!.dofusdbId;
    if(s===slot && preview) return preview;
    return hidden.includes(s)?0:models[id] || actual(id);
  }).filter(Boolean);
  useEffect(()=>{
    const dialog=panel.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  const adjust=(by:number)=>setZoom(z=>Math.max(60,Math.min(180,z+by)));
  return createPortal(<dialog className="ec-inspect" ref={panel} onCancel={close} aria-label="Inspection du personnage">
    <header>
      <strong className="font-dofus">Inspection</strong>
      <FilterGroup mini label="Apparence">{(['stuff','apparat','base'] as const).map((m,i)=><button key={m} aria-pressed={mode===m} onClick={()=>{previewSkin(0);change(m)}}>{['Stuff','Apparat','Nu'][i]}</button>)}</FilterGroup>
      <button style={{marginLeft:'auto'}} aria-label="Fermer" onClick={close}><X size={17}/></button>
    </header>
    <div className="ec-stage" style={{'--stage':scene} as React.CSSProperties}
      onWheel={e=>adjust(e.deltaY>0?-10:10)}
      onPointerDown={e=>{x.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}}
      onLostPointerCapture={()=>{x.current=null}}
      onPointerMove={e=>{
        if(x.current===null || Math.abs(x.current-e.clientX)<35)return;
        const step=e.clientX>x.current?1:7;
        turn(d=>(d+step)%8); x.current=e.clientX;
      }}>
      <div style={{scale:zoom/100}}>
        <DofusUnityCanvas key={mode} {...avatar} paused={paused} scale={4} extraSkins={mode==='stuff'?skins:avatar.extraSkins}/>
      </div>
    </div>
    <footer>
      <button aria-label="Tourner à gauche" onClick={()=>turn(d=>(d+7)%8)}><RotateCcw size={15}/></button>
      <button aria-label={paused?'Animer':'Pause'} onClick={()=>pause(!paused)}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>
      <button aria-label="Tourner à droite" onClick={()=>turn(d=>(d+1)%8)}><RotateCw size={15}/></button>
      <button aria-label="Réduire" onClick={()=>adjust(-10)}>−</button>
      <button title="Réinitialiser le zoom" onClick={()=>setZoom(100)}>{zoom} %</button>
      <button aria-label="Agrandir" onClick={()=>adjust(10)}>+</button>
      <FilterGroup mini label="Éclairage">{['#db9b46','#71c6cc','#ba8aee'].map((c,i)=><button key={c} aria-label={['Ambre','Glace','Améthyste'][i]} aria-pressed={scene===c} style={{color:c}} onClick={()=>setScene(c)}>●</button>)}</FilterGroup>
    </footer>
    <aside>
      {mode!=='stuff'? <p>{mode==='base'?'Personnage sans équipement ni apparat.':'Apparence du Showroom, sans les modèles du stuff.'}</p>:<>
        <h3>Équipement visible</h3>
        {equipped.map(s=>{
          const it=getItem(s)!;
          const off=hidden.includes(s);
          return <div key={s}>
            <button aria-pressed={slot===s} onClick={()=>{select(s);previewSkin(0)}}>
              <img src={it.iconUrl} width="32" alt=""/>
              <span>{it.name}<small>{off?'Masqué':models[it.dofusdbId]?'Modèle personnalisé':actual(it.dofusdbId)?'Modèle associé':'Modèle indisponible'}</small></span>
            </button>
            <button aria-label={(off?'Afficher ':'Masquer ')+s} onClick={()=>hide(off?hidden.filter(h=>h!==s):[...hidden,s])}>{off?<EyeOff size={16}/>:<Eye size={16}/>}</button>
          </div>
        })}
        {!equipped.length && <p>Équipe une coiffe, une cape, un bouclier ou une arme pour choisir son modèle.</p>}
        {item && <>
          <h3>{slot} · Modèle personnalisé</h3>
          <p>Survole pour essayer. Clique pour mémoriser ce modèle pour cet objet sur ce profil. Les statistiques restent inchangées.</p>
          <button onClick={()=>assign(item.dofusdbId,0)}>Retirer la personnalisation</button>
          <section key={slot} onMouseLeave={()=>previewSkin(0)} onBlur={()=>previewSkin(0)}>
          {catalog[slots[slot]].map(m=><button key={m.skinId} title={m.label} aria-pressed={models[item.dofusdbId]===m.skinId}
            onMouseEnter={()=>previewSkin(m.skinId)} onFocus={()=>previewSkin(m.skinId)}
            onClick={()=>{assign(item.dofusdbId,m.skinId);hide(hidden.filter(h=>h!==slot));previewSkin(0)}}>
            <img loading="lazy" src={m.previewUrl} width="38" height="38" alt={m.label}/>
          </button>)}
          </section>
        </>}
      </>}
    </aside>
  </dialog>,document.body);
}
