import type {CharacterProfile} from '../types/dofus';
import {DOFUS_ROADMAPS} from '../data/roadmaps';
import {DUNGEON_BOSSES} from '../data/dungeons';

export const challenges=DUNGEON_BOSSES.flatMap(b=>b.achievements.map(a=>({...a,boss:b,kind:/\(([^)]+)\)$/.exec(a.name)?.[1].replace('Propres','propres')??'Victoire'})));
/** Les défis qui reviennent dans plusieurs donjons, du plus courant au plus rare. */
export const challengeKinds=Object.entries(challenges.reduce<Record<string,number>>((n,a)=>({...n,[a.kind]:(n[a.kind]??0)+1}),{})).filter(([,n])=>n>=5).sort((a,b)=>b[1]-a[1]).map(([kind])=>kind);
export function progress(p:CharacterProfile){
 const quests=new Set(p.completedQuestIds), wins=new Set(p.completedAchievements);
 const eggs=DOFUS_ROADMAPS.map(r=>{
   const list=r.phases.flatMap(ph=>ph.quests);
   const done=list.filter(q=>quests.has(q.dofusdbId)).length;
   const complete=list.length>0&&done===list.length;
   const manual=!!p.ownedEggs?.includes(r.id);
   return {...r,list,done,complete,manual,owned:complete||manual,next:list.find(q=>!quests.has(q.dofusdbId))};
 });
 const owned=eggs.filter(r=>r.owned).length;
 const bosses=DUNGEON_BOSSES.filter(b=>b.achievements.length&&b.achievements.every(a=>wins.has(a.id))).length;
 const tracks=[
  {name:'Quêtes validées',count:quests.size,goals:[1,10,50,100],titles:['Premier pas','Messager du Krosmoz','Scribe des Douze','Légende vivante'],color:'#8ed5f6'},
  {name:'Succès de boss',count:wins.size,goals:[1,5,15,30],titles:['Premier défi','Brise-garde','Fléau des boss','Champion de l’arène'],color:'#ff9c77'},
  {name:'Boss aux défis tous validés',count:bosses,goals:[1,3,8,DUNGEON_BOSSES.length],titles:['Sans faute','Stratège','Virtuose du combat','Maître des donjons'],color:'#c6a4ff'},
  {name:'Dofus collectionnés',count:owned,goals:[1,3,6,eggs.length],titles:['Premier éclat','Chercheur de reliques','Gardien des six','Gardien de l’Éclipse'],color:'#f9ce79'}
 ];
 const badges=tracks.flatMap((t,group)=>t.goals.map((goal,i)=>({...t,id:group+'-'+i,group,goal,title:t.titles[i],tier:i,earned:t.count>=goal})));
 const earned=badges.filter(b=>b.earned);
 const title=earned.find(b=>b.id===p.displayBadge)?.title;
 const xp=quests.size*10+wins.size*25+owned*100;
 return {wins,eggs,owned,earned,badges,tracks,title,xp,rank:1+Math.floor(xp/250)};
}
