import data from '../data/atlas.json';
export type XY={x:number;y:number};
export type View=XY & {scale:number};
export type Spot=XY & {name:string;type:string;detail?:string;boss?:string;quest?:number;zone?:number};
export const key=(p:XY)=>p.x+','+p.y;
export const coord=(p:XY)=>'['+p.x+', '+p.y+']';
export const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe');
export const resources:Record<string,string>=data.items;
export const zones=data.zones.map(z=>{
 const avg=z.tiles.reduce(([a,b],[x,y])=>[a+x/z.tiles.length,b+y/z.tiles.length],[0,0]);
 const d=([x,y]:number[])=>Math.hypot(x-avg[0],y-avg[1]);
 const [x,y]=z.tiles.reduce((a,b)=>d(a)<d(b)?a:b);
 return {...z,x,y};
});
type Zone=typeof zones[number];
export const tiles=new Map<string,Zone>();
for(const z of zones)for(const t of z.tiles)tiles.set(t.join(','),z);
const terrain=(z:Zone)=>{
 const n=norm(z.region+' '+z.name);
 if(/frigost|sakai|nowel|glace/.test(n))return ['#68878c','#37565f','#a6c5c6'];
 if(/brakmar|vulkania|sidimote|possede/.test(n))return ['#805340','#492d2b','#cf8860'];
 if(/saharach|dune|plage|desert/.test(n))return ['#b9884c','#725332','#ffd691'];
 if(/bonta|astrub|port|village|cite/.test(n))return ['#93805a','#5a4935','#e7c796'];
 if(/pandala|moon|otomai|sufokia|canop/.test(n))return ['#387465','#193f3c','#76b098'];
 if(/foret|koalak|bois|grotte|marecage/.test(n))return ['#475e49','#213b31','#a1b184'];
 return ['#7a8152','#394b36','#bec480'];
};
const noise=(x:number,y:number)=>Math.abs(Math.sin(x*57.17+y*93.12)*43758.54)%1;
const coasts=new Path2D();
const areas=zones.map(z=>{
 const path=new Path2D(),border=new Path2D();
 for(const [x,y] of z.tiles){
  path.rect(x-.5,y-.5,1,1);
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const other=tiles.get((x+dx)+','+(y+dy));
    if(other===z)continue;
    const line=other?border:coasts;
    line.moveTo(x+(dx-dy)/2,y+(dy+dx)/2);
    line.lineTo(x+(dx+dy)/2,y+(dy-dx)/2);
  }
 }
 return {z,path,border,colors:terrain(z)};
});
const regions=Array.from(new Set(zones.map(z=>z.region))).map(name=>{
 const parts=zones.filter(z=>z.region===name);
 const list=parts.flatMap(z=>z.tiles);
 const median=(i:number)=>list.map(t=>t[i]).sort((a,b)=>a-b)[Math.floor(list.length/2)];
 return {name,x:median(0),y:median(1),size:list.length};
}).sort((a,b)=>b.size-a.size);
export function drawMap(canvas:HTMLCanvasElement,v:View,w:number,h:number,highlight:Set<number>,grid:boolean){
 const ctx=canvas.getContext('2d');if(!ctx||!w||!h)return;
 const ratio=Math.min(2,window.devicePixelRatio);
 if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 }
 const s=v.scale,k=s*1.52;
 const X=(x:number)=>w/2+(x-v.x)*k,Y=(y:number)=>h/2+(y-v.y)*s;
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
 ctx.save();ctx.translate(X(0),Y(0));ctx.scale(k,s);ctx.lineJoin='round';
 for(const [width,c] of [[2.3,'#569d9812'],[1.2,'#83cabe20'],[.46,'#83d9cd46']] as const){
  ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke(coasts);
 }
 for(const {z,path,colors} of areas){
   const g=ctx.createLinearGradient(z.x-4,z.y-6,z.x+4,z.y+6);
   g.addColorStop(0,colors[0]);g.addColorStop(1,colors[1]);ctx.fillStyle=g;ctx.fill(path);
   if(highlight.size){ctx.fillStyle=highlight.has(z.id)?'#ffd05b73':'#050c12a1';ctx.fill(path)}
 }
 for(const {z,border,colors} of areas){
   ctx.strokeStyle=highlight.has(z.id)?'#ffe4a0':'#eddbad40';ctx.lineWidth=(highlight.has(z.id)?1.8:.6)/s;ctx.stroke(border);
   if(highlight.size&&!highlight.has(z.id))continue;
   for(const [x,y] of z.tiles){
    if(Math.abs(x-v.x)*k>w/2+k||Math.abs(y-v.y)*s>h/2+s)continue;
    const n=noise(x,y);
    ctx.fillStyle=n>.5?'#ffe9b00a':'#09080114';ctx.fillRect(x-.5,y-.5,1,1);
    if(n<.78||s<5)continue;
    const peak=/montagne|pic |massif|frigost|koalak/i.test(z.name+z.region);
    const town=/cité|bourgade|village|port |bonta|brâkmar/i.test(z.name);
    ctx.strokeStyle=colors[2]+'aa';ctx.lineWidth=.048;
    if(town){
      ctx.fillStyle='#281e18a1';ctx.fillRect(x-.26,y-.15,.52,.52);
      ctx.beginPath();ctx.moveTo(x-.36,y-.14);ctx.lineTo(x,y-.58);ctx.lineTo(x+.36,y-.14);
      ctx.closePath();ctx.fillStyle='#b76742';ctx.fill();ctx.stroke();
      ctx.fillStyle='#f8ce85';ctx.fillRect(x-.065,y+.07,.13,.22);
    }else if(peak){
      ctx.beginPath();ctx.moveTo(x-.46,y+.26);ctx.lineTo(x,y-.75);ctx.lineTo(x+.46,y+.26);
      ctx.closePath();ctx.fillStyle='#07161488';ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(x-.17,y-.38);ctx.lineTo(x,y-.75);ctx.lineTo(x+.18,y-.36);
      ctx.fillStyle='#ffefd5b0';ctx.fill();
    }else if(!/saharach|dunes|plage/i.test(z.region+z.name)){
      ctx.fillStyle='#0c221a99';ctx.fillRect(x-.04,y,.08,.42);
      ctx.beginPath();ctx.ellipse(x,y-.13,.22,.38,0,0,Math.PI*2);
      ctx.fillStyle='#112f24a8';ctx.fill();ctx.stroke();
      ctx.fillStyle='#fed58250';ctx.fillRect(x-.11,y-.34,.075,.15);
    }
   }
 }
 ctx.lineWidth=1.1/s;ctx.strokeStyle='#e6d29da6';ctx.stroke(coasts);
 ctx.restore();
 if(grid){
   const step=s>17?1:s>7?5:10;
   ctx.lineWidth=1;ctx.beginPath();
   for(let i=-150;i<=150;i+=step){const a=Math.round(X(i-.5))+.5,b=Math.round(Y(i-.5))+.5;ctx.moveTo(a,0);ctx.lineTo(a,h);ctx.moveTo(0,b);ctx.lineTo(w,b)}
   ctx.strokeStyle='#ddf2ff19';ctx.stroke();
 }
 const used:number[][]=[];
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 for(const r of s>17?zones.map(z=>({...z,size:z.tiles.length})).sort((a,b)=>b.size-a.size):regions){
   if(s<6&&r.size<65)continue;
   const x=X(r.x),y=Y(r.y)-9;
   if(x<0||x>w||y<0||y>h)continue;
   const title=r.name.toLocaleUpperCase('fr');
   ctx.font='bold '+(s>17?11:r.size>300?14:11)+'px Georgia';
   const span=ctx.measureText(title).width/2+9;
   if(used.some(([a,b,c])=>Math.abs(a-x)<c+span&&Math.abs(b-y)<28))continue;
   used.push([x,y,span]);ctx.lineWidth=3.5;ctx.strokeStyle='#091718d9';ctx.strokeText(title,x,y);
   ctx.fillStyle='#ffedc2';ctx.fillText(title,x,y);
 }
}
