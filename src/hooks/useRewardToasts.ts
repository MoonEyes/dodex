import { useEffect, useRef } from 'react';
import { progress } from '../components/progress';
import { triggerCinematicBurst } from '../services/higgsfieldMedia';
import { playRewardFanfare } from '../services/uiSound';
import type { CharacterProfile } from '../types/dofus';
import type { ToastState } from '../app/types';

/** Affiche un toast quand le profil actif gagne un badge, un œuf ou un rang. */
export function useRewardToasts(
  activeProfile: CharacterProfile,
  showToast: (title: string, subtitle?: string, tone?: ToastState['tone']) => void
) {
  const previousProgress=useRef<{id:string;data:ReturnType<typeof progress>}>();
  useEffect(()=>{
    const before=previousProgress.current;
    const data=progress(activeProfile);
    previousProgress.current={id:activeProfile.id,data};
    if(before?.id!==activeProfile.id)return;
    const fresh=data.earned.filter(b=>!before.data.earned.some(x=>x.id===b.id));
    const eggs=data.eggs.filter(r=>r.owned&&!before.data.eggs.find(x=>x.id===r.id)?.owned);
    const rewards=[...eggs.map(e=>e.name),...fresh.map(b=>b.title)];
    if(data.rank>before.data.rank)rewards.push('Rang '+data.rank);
    if(rewards.length){
      showToast(eggs.length?'Collection enrichie':fresh.length?'Badge débloqué':'Nouveau rang',rewards.join(' · '),'success');
      triggerCinematicBurst(rewards[0]);
      playRewardFanfare();
    }
  },[activeProfile,showToast]);
}
