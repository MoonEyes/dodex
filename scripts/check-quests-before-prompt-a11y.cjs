// Banc local manuel, hors CI automatique. Ni jeu, ni IPC, ni réseau.
// Depuis le dépôt : node scripts/check-quests-before-prompt-a11y.cjs
// Node 24, React/ReactDOM 18.3.1, TypeScript 5.9.3 et Happy DOM 20.0.11.
// DODEX_PROMPT_TEST_DEPS : dossier isolé contenant ces node_modules, sinon checkout.
// --stdin : utiliser le TSX fourni sur stdin, sans écriture sur disque.
const assert=require("node:assert/strict"),crypto=require("node:crypto"),fs=require("node:fs"),path=require("node:path"),{createRequire}=require("node:module"),{pathToFileURL}=require("node:url");
const checkout=path.resolve(__dirname,".."),localRequire=createRequire(path.join(path.resolve(process.env.DODEX_PROMPT_TEST_DEPS||checkout),"package.json"));
const raw=fs.readFileSync(process.argv.includes("--stdin")?0:path.join(checkout,"src/components/QuestsBeforePrompt.tsx"),"utf8");
const sourceBlob=crypto.createHash("sha1").update("blob "+Buffer.byteLength(raw)+"\0"+raw).digest("hex");
(async()=>{
 const ts=localRequire("typescript"),{Window}=await import(pathToFileURL(localRequire.resolve("happy-dom")).href);
 const w=new Window({url:"http://localhost",settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});
 Object.assign(global,{window:w,document:w.document,HTMLElement:w.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 const React=localRequire("react"),{createRoot}=localRequire("react-dom/client"),{act}=React;
 let network=0;
 global.fetch=w.fetch=()=>{network++;throw Error("interdit")};
 const deps={"react":React,"react/jsx-runtime":localRequire("react/jsx-runtime")};
 const js=ts.transpileModule(raw,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const e={};new Function("require","exports",js)(k=>{assert.ok(k in deps,k);return deps[k]},e);const Component=e.QuestsBeforePrompt;
 const props=(questName,names,onAccept=()=>{},onDismiss=()=>{})=>({questName,missing:names.map((name,i)=>({name,id:i+100})),onAccept,onDismiss});
 const sample=props("Étape fictive",["Préparatif"]);
 const expected=p=>"Le jeu "+(p.missing.length===1?"l’impose":"les impose")+" avant « "+p.questName+" » : "+p.missing.map(q=>q.name).join(" · ");
 let host,root;
 async function render(inputs){if(!root){host=document.createElement("div");document.body.append(host);root=createRoot(host)}
  await act(()=>root.render(React.createElement(React.Fragment,null,...inputs.map((p,i)=>React.createElement(Component,{...p,key:i})))));
  return [...host.querySelectorAll('[role="alertdialog"]')];
 }
 function desc(el,p){const id=el.getAttribute("aria-describedby");assert.ok(id&&id.trim()===id&&!/\s/.test(id),"le dialogue doit référencer une description");const target=document.getElementById(id);assert.ok(target&&el.contains(target),"IDREF dans la bonne instance");assert.equal(target.tagName,"P");assert.equal(target.textContent,expected(p));assert.equal(target.getAttribute("aria-hidden"),null);return id}
 function actions(el,n){const all=[...el.querySelectorAll("button")];assert.equal(all.length,2);assert.equal(all[0].textContent,n===1?"Valider":"Tout valider");assert.equal(all[1].textContent,"Non");for(const b of all)assert.equal(b.type,"button");return all}
 async function cleanup(){if(root){await act(()=>root.unmount());host.remove();root=null}}
 const results=[];
 async function test(name,fn){try{await fn();results.push([name,true])}catch(err){results.push([name,false,String(err.message).split("\n")[0]])}finally{await cleanup()}}
 for(const [name,q,items] of [
  ["une seule entrée","Le détour",["Le pont"]],
  ["quatre prérequis","Objectif alpha",["a","b","c","d"]],
  ["texte composé","Déjà vu",["Réussite","À côté"]],
  ["signes HTML","Une <étape> & autre",['"a"','<b>']],
  ["ponctuation française","Quête n° 1 ?",["« Premier »","L’étape"]],
  ["écriture arabe","مثال",["خطوة","ثانية"]],
  ["écriture CJK","例え",["北","南"]],
  ["symboles astrals","🧭🚩",["👩‍🔬","🌀"]],
  ["libellés identiques","Fictive",["Même nom","Même nom"]],
  ["très long", "Q".repeat(180), ["P".repeat(250)]],
  ["nom et liste vides","",[]],
  ["mélange chiffre et espaces","Étape 001",["  Deux mots  ","0"]],
 ]) await test("description : "+name,async()=>{let p=props(q,items);let [el]=await render([p]);desc(el,p)});
 await test("nom du dialogue inchangé",async()=>{let [el]=await render([sample]);assert.equal(el.getAttribute("aria-label"),"Quêtes préalables");assert.equal(el.getAttribute("aria-labelledby"),null)});
 await test("dialogue nonmodal inchangé",async()=>{let [el]=await render([sample]);assert.equal(el.getAttribute("aria-modal"),null);assert.equal(el.getAttribute("tabindex"),null)});
 await test("titre, texte et actions visibles : singulier",async()=>{let [el]=await render([sample]);assert.equal(el.querySelector("strong").textContent,"Valider aussi la quête d’avant ?");assert.equal(el.querySelector("p").textContent,expected(sample));actions(el,1)});
 await test("titre, texte et actions visibles : pluriel",async()=>{let p=props("Deux",["Premier","Second"]);let [el]=await render([p]);assert.equal(el.querySelector("strong").textContent,"Valider aussi les 2 quêtes d’avant ?");assert.equal(el.querySelector("p").textContent,expected(p));actions(el,2)});
 await test("références distinctes entre dialogues frères",async()=>{let p=props("Deux",["A","B"]);let [a,b]=await render([sample,p]);assert.notEqual(desc(a,sample),desc(b,p))});
 await test("mêmes libellés, deux ID uniques",async()=>{let [a,b]=await render([sample,sample]);assert.notEqual(desc(a,sample),desc(b,sample))});
 await test("mise à jour : ID et cible restent stables",async()=>{let [a]=await render([sample]);let id=desc(a,sample);let p=props("Autre quête",["B","C"]);[a]=await render([p]);assert.equal(desc(a,p),id)});
 await test("mise à jour : une instance ne modifie pas la description de l'autre",async()=>{let b=props("Deux",["A","B"]);let [x,y]=await render([sample,b]);let xi=desc(x,sample),yi=desc(y,b);let updated=props("Une variante",["Un","Deux","Trois"]);[x,y]=await render([updated,b]);assert.equal(desc(x,updated),xi);assert.equal(desc(y,b),yi)});
 await test("suppression de la seconde instance enlève sa cible seulement",async()=>{let [a,b]=await render([sample,sample]);let ai=desc(a,sample),bi=desc(b,sample);[a]=await render([sample]);assert.equal(desc(a,sample),ai);assert.equal(document.getElementById(bi),null)});
 await test("aucun autofocus ni action à l'ouverture",async()=>{let count=0;const anchor=document.createElement("button");document.body.append(anchor);anchor.focus();try{await render([props("A",["B"],()=>count++,()=>count++)]);assert.equal(document.activeElement,anchor);assert.equal(count,0)}finally{anchor.remove()}});
 await test("focus d'acceptation préservé lors d'une mise à jour",async()=>{let [a]=await render([sample]);let [btn]=actions(a,1);btn.focus();let p=props("Autre",["A","B"]);await render([p]);assert.equal(document.activeElement,btn);assert.equal(btn.textContent,"Tout valider")});
 await test("focus de refus préservé",async()=>{let [a]=await render([sample]);let [,btn]=actions(a,1);btn.focus();await render([props("Autre",["B"])]);assert.equal(document.activeElement,btn)});
 await test("acceptation singulière et refus indépendants",async()=>{let accepted=0,dismissed=0;let [a]=await render([props("A",["B"],()=>accepted++,()=>dismissed++)]);let [accept,dismiss]=actions(a,1);await act(()=>accept.click());assert.equal(accepted,1);assert.equal(dismissed,0);await act(()=>dismiss.click());assert.equal(dismissed,1);assert.equal(accepted,1)});
 await test("actions de deux instances séparées",async()=>{let events=[];let [a,b]=await render([props("A",["Q"],()=>events.push("a+"),()=>events.push("a-")),props("B",["X","Y"],()=>events.push("b+"),()=>events.push("b-"))]);await act(()=>actions(b,2)[0].click());await act(()=>actions(a,1)[1].click());assert.deepEqual(events,["b+","a-"])});
 await test("callback remplacé lors du changement de propriétés",async()=>{let old=0,newer=0;await render([props("A",["Q"],()=>old++)]);let [a]=await render([props("B",["X","Y"],()=>newer++)]);await act(()=>actions(a,2)[0].click());assert.equal(old,0);assert.equal(newer,1)});
 await test("l'IDREF résiste à une modification en gardant le focus",async()=>{let [a]=await render([sample]);let id=desc(a,sample);let [,btn]=actions(a,1);btn.focus();let p=props("B",["X","Y"]);[a]=await render([p]);assert.equal(desc(a,p),id);assert.equal(document.activeElement,btn)});
 await test("démontage complet retire la description",async()=>{let [a]=await render([sample]);let id=desc(a,sample);await cleanup();assert.equal(document.getElementById(id),null)});
 const failed=results.filter(r=>!r[1]);console.log(JSON.stringify({sourceBlob,total:results.length,passed:results.length-failed.length,failed,network}));if(failed.length||network)process.exitCode=1;await w.happyDOM.abort();
})().catch(err=>{console.error(err);process.exitCode=1});
