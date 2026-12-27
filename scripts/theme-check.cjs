// Run after npm run build with electron scripts/theme-check.cjs.
// Isolated, offline renderer. No preload, user session or game commands.
const {app,BrowserWindow}=require('electron')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const out=fs.mkdtempSync(path.join(os.tmpdir(),'dodex-theme-'))
app.setPath('userData',out)
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function audit(i){
 const w=new BrowserWindow({show:false,frame:false,width:1180,height:780,webPreferences:{partition:'audit'+i,backgroundThrottling:false}})
 const wc=w.webContents
 wc.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_,cb)=>cb({cancel:true}))
 const js=source=>wc.executeJavaScript(source).catch(err=>{throw Error(source.slice(0,110)+' '+err.message)})
 const load=(hud=false)=>w.loadFile(path.resolve('dist/index.html'),hud?{query:{hud:'1'}}:{})
 try{
 await load()
 await js("localStorage.setItem('dodex_onboarding_completed_v1','1')")
 await load()
 const setup=async()=>{
 await wc.insertCSS('*{animation:none!important;transition:none!important}')
 await js(`window.q=s=>document.querySelector(s);window.list=s=>[...document.querySelectorAll(s)];window.press=(s,i=0)=>{const el=list(s)[i];if(!el)throw Error(s+' '+i);el.click();return el.innerText};true`)
 }
 await setup()
 const click=async(s,n=0)=>{const name=await js('press('+JSON.stringify(s)+','+n+')');await wait(60);return name.split('\n')[0]}
 await click('.nav-item[title="Paramètres"]')
 const theme=await click('.theme-pill-card',i)
 const accent=await js("JSON.parse(localStorage.krosmoguide_settings_v1).accentColor")
 if(!await js("q('.theme-pill-card[aria-pressed=true]')===list('.theme-pill-card')["+i+"]"))throw Error(theme+' not selected')
 const rows=[]
 async function scan(label,selector){
  const row=await js(`(()=>{
    const root=q(${JSON.stringify(selector)})
    if(!root || !root.getBoundingClientRect().width)throw Error('missing '+${JSON.stringify(label)})
    const cs=getComputedStyle(root)
    const page=q('.dd-hud-body')||q('.ds-page[data-desk-page]')
    if(!page || page.innerText.trim().length<3)throw Error('Empty '+${JSON.stringify(label)})
    const colors={}
    const buttons=list('button,input,select,[role=button]').filter(e=>e.offsetWidth)
    for(const el of buttons){
      const s=getComputedStyle(el)
      for(const prop of ['color','backgroundColor','borderTopColor','backgroundImage']){
       const value=s[prop]
       if(!value.includes('rgb(')&&!value.includes('rgba('))continue
       const c=value.match(/rgba?[(](\\d+), (\\d+), (\\d+)/)
       if(!c||Math.max(...c.slice(1))-Math.min(...c.slice(1))<40)continue
       const key=prop+':'+c.slice(1).join(',')
       colors[key]??=(el.innerText||el.title||el.className).slice(0,30)
      }
    }
    return {accent:cs.getPropertyValue('--kg-accent').trim(),buttons:buttons.length,overflow:document.documentElement.scrollWidth>innerWidth||!!q('.dd-hud-body')&&q('.dd-hud-body').scrollWidth>q('.dd-hud-body').clientWidth+2,colors}
  })()`)
  if(row.accent!==accent||!row.buttons||row.overflow)throw Error(label+' '+JSON.stringify(row))
  rows.push({label,...row})
 }
 for(let n=0;n<6;n++)await scan('settings/'+await click('.dd-preferences button',n),'.dd-settings')
 for(let n=0;n<11;n++){
  const name=await click('.dodex-sidebar .nav-item',n)
  await wait(140)
  if(n===0){
   for(let j=0;j<2;j++){
    const label=await click('.ds-page .studio-seg-tab',j)
    await scan(name+'/'+label,'.ds-page .studio-seg-tab.active')
   }
  }else if([1,2,4].includes(n)){
   const count={1:7,2:3,4:4}[n]
   for(let j=0;j<count;j++){
    const label=await click('.ds-page .ec-nav>button',j)
    await scan(name+'/'+label,'.ds-page .ec-nav>button[aria-pressed=true]')
    if(n===4 && j===1){
     for(let k=0;k<4;k++){
      const tool=await click('.workshop-modes .ec-nav>button',k)
      if(k===0 && await js("list('.ds-page button').some(b=>b.innerText==='Inspection')")){
        await js("list('.ds-page button').find(b=>b.innerText==='Inspection').click()")
        await wait(100)
        for(let mode=0;mode<3;mode++){
          const view=await click('.ec-inspect header button',mode)
          await scan('Inspection/'+view,'.ec-inspect[open] header button[aria-pressed=true]')
        }
        await click('.ec-inspect [aria-label=Fermer]')
      }
      await scan(name+'/'+tool,'.workshop-modes .ec-nav>button[aria-pressed=true]')
     }
    }
   }
  }else await scan(name,'.ds-page[data-desk-page]')
 }
 await click('.nav-item[aria-label="Accueil"]')
 await load(true)
 await setup()
 await wait(200)
 for(const [index,width,height] of [[1,300,440],[2,376,575],[0,264,228]]){
   w.setContentSize(width,height)
   const size=await click('.hud-size-btn',index)
   if(!index)await scan(size,'.dd-hud[data-size=micro]')
   else for(let j=0;j<7;j++){
    const label=await click('.hud-tab-btn',j)
    await scan(size+'/'+label,'.dd-hud-body')
   }
 }
 fs.writeFileSync(path.join(out,i+'.json'),JSON.stringify({theme,accent,rows}))
 console.log(i,theme,rows.length,'overflow',rows.filter(r=>r.overflow).map(r=>r.label))
 }finally{w.destroy()}
}
app.on('window-all-closed',()=>{})
app.whenReady().then(async()=>{
 console.log(out)
 const count=Number(process.argv[2]||11)
 for(let i=Number(process.argv[3]||0);i<count;i+=2)await Promise.all([audit(i),i+1<count?audit(i+1):null])
 app.quit()
}).catch(e=>{console.error(e);app.exit(1)})