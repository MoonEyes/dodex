// Exécute les callbacks JSX exacts d'App avec des collaborateurs fictifs.
// Ne monte pas App et ne touche ni au jeu, ni au stockage réel.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const assert=require('node:assert/strict'),{test}=require('node:test');
const src=fs.readFileSync(process.env.PROFILE_APP_SOURCE||path.join(__dirname,'../src/App.tsx'),'utf8');
const ast=ts.createSourceFile('App.tsx',src,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function callback(tag,name,which=0){
 const found=[];
 function visit(n){if((ts.isJsxSelfClosingElement(n)||ts.isJsxOpeningElement(n))&&n.tagName.getText(ast)===tag){
  const prop=n.attributes.properties.find(p=>ts.isJsxAttribute(p)&&p.name.getText(ast)===name);
  if(prop&&ts.isJsxExpression(prop.initializer)&&prop.initializer.expression)found.push(prop.initializer.expression.getText(ast));
 }ts.forEachChild(n,visit);}
 visit(ast);assert.ok(found[which],tag+'.'+name);
 const built=ts.transpileModule('const f = '+found[which]+';', {compilerOptions:{target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(built.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
 return env=>new Function(...Object.keys(env),built.outputText+'\nreturn f;')(...Object.values(env));
}
const onboarding=callback('OnboardingWizard','onComplete'),capture=callback('CaptureImport','onValidate'),remove=callback('ConfirmDialog','onConfirm');
const res={name:'Profil fictif',classId:8,gender:'male',server:'Fictif',level:3,dofusWindowTitle:'',activeRoadmapId:'route-x',faceIndex:0,colors:{},importFromGame:true,chooseObjective:true};
function fixture({welcome=false,placeholder=false,success=true,choose=true}={}){
 const calls=[];
 const emit=(key,result)=> (...args)=>{calls.push([key,...args]);return result};
 const activeProfile={id:placeholder?'profile-main-1':'A',name:'Fictif'};
 const env={activeProfile,needsOnboarding:welcome,profiles:[activeProfile],
  updateProfile:emit('update',success),createProfile:emit('create',success?{id:'C'}:null),deleteProfile:emit('delete',success),
  localStorage:{setItem:emit('look')},setSelectedRoadmapId:emit('roadmap'),completeOnboarding:emit('complete'),
  showToast:emit('toast'),getClassById:()=>({name:'Classe fictive'}),setCreatorWizardOpen:emit('close'),
  setActiveTab:emit('tab'),setCaptureImport:emit('import'),captureImport:{chooseObjective:choose},
  suggestRoadmapForLevel:()=> 'route-derived',profileToDelete:activeProfile,setPendingDelete:emit('dismiss')};
 const names=()=>calls.map(c=>c[0]);
 return {env,calls,names};
}
for(const [name,welcome,placeholder,first] of [['upgrade',true,true,'update'],['create',false,false,'create'],['welcome-create',true,false,'create']]){
 test(name+' refuse: aucune étape/écriture locale/succès fabriqué',()=>{
  const f=fixture({welcome,placeholder,success:false});onboarding(f.env)(res);
  assert.deepEqual(f.names(),[first,'toast']);assert.equal(f.calls[1][3],'warn');
 });
 test(name+' accepté: enchaînement réel préservé',()=>{
  const f=fixture({welcome,placeholder});onboarding(f.env)(res);
  const expected=[first,'look','look','roadmap',...(welcome?['complete']:[]),...(first==='create'?['close']:[]),'toast','tab','import'];
  assert.deepEqual(f.names(),expected);assert.equal(f.calls.find(c=>c[0]==='toast')[3],'success');
  assert.equal(f.calls.find(c=>c[0]==='look')[1],first==='update'?'dodex_player_look_profile-main-1':'dodex_player_look_C');
 });
}
test('capture refusée avec choix d’objectif: avertissement, aucun changement route ni faux succès',()=>{
 const f=fixture({success:false});capture(f.env)('A',{level:1});assert.deepEqual(f.names(),['update','toast']);assert.equal(f.calls[1][3],'warn');
});
test('capture confirmée avec objectif: patch et route exacts',()=>{
 const f=fixture();capture(f.env)('A',{level:1});assert.deepEqual(f.names(),['update','roadmap','toast']);assert.deepEqual(f.calls[0],['update','A',{level:1,activeRoadmapId:'route-derived'}]);assert.equal(f.calls[2][3],'success');
});
test('capture confirmée sans objectif: progression seule',()=>{
 const f=fixture({choose:false});capture(f.env)('A',{level:1});assert.deepEqual(f.names(),['update','toast']);assert.deepEqual(f.calls[0],['update','A',{level:1}]);assert.equal(f.calls[1][3],'success');
});
test('suppression refusée: pas de confirmation mensongère',()=>{
 const f=fixture({success:false});remove(f.env)();assert.deepEqual(f.names(),['delete','toast','dismiss']);assert.equal(f.calls[1][3],'warn');
});
test('suppression confirmée: fermeture habituelle',()=>{
 const f=fixture();remove(f.env)();assert.deepEqual(f.names(),['delete','dismiss']);
});
