const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const review=require('../www/simulation/milp-review.js');
function fixture(){
 const doc={};
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.handlers={};this.attributes={};this.textContent=''}
  append(...children){for(const c of children){this.children.push(c);c.parent=this}}
  setAttribute(name,value){this.attributes[name]=value}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
  focus(){doc.activeElement=this}
  addEventListener(name,fn){this.handlers[name]=fn}
  querySelectorAll(tags){const all=this.children.flatMap(c=>[c,...c.querySelectorAll(tags)]);return all.filter(c=>tags.split(',').includes(c.tag))}
 }
 doc.createElement=(tag)=>new Element(tag);doc.body=new Element('body');const trigger=doc.createElement('button');doc.body.append(trigger);trigger.focus();
 const layer=()=>doc.body.children.at(-1),button=text=>layer().querySelectorAll('button').find(b=>b.textContent===text);
 return {doc,trigger,layer,button};
}
test('network review awaits explicit save even after Escape and JSON export',async()=>{
 const {doc,trigger,layer,button}=fixture();let downloaded=0,settled=false;
 const result=review.askNetwork({title:'Gotowe',info:'Podsumowanie',rows:[['Linie','101 → 108']],download:()=>downloaded++},doc).then(v=>{settled=true;return v});
 assert.equal(layer().children[0].attributes['aria-modal'],'true');
 assert.equal(doc.activeElement,layer().children[0]);
 layer().handlers.keydown({key:'Escape',preventDefault(){},stopPropagation(){}});
 button('Pobierz nową sieć JSON').onclick();await Promise.resolve();
 assert.equal(downloaded,1);assert.equal(settled,false);assert.equal(doc.body.children.length,2);
 button('Zapisz nową sieć').onclick();assert.equal(await result,true);assert.equal(doc.body.children.length,1);assert.equal(doc.activeElement,trigger);
});
test('network review rejects only through an explicit decision; export failure does not close it',async()=>{
 const {doc,button,layer}=fixture();const p=review.askNetwork({title:'Gotowe',info:'Podsumowanie',download:()=>{throw Error('brak miejsca')}},doc);
 button('Pobierz nową sieć JSON').onclick();assert.match(layer().querySelectorAll('p').find(e=>e.attributes.role==='status').textContent,/brak miejsca/);
 button('Zachowaj dotychczasową sieć').onclick();assert.equal(await p,false);
});
test('frequency review retains existing behavior',async()=>{
 const {doc,layer}=fixture();assert.equal(await review.ask({valid:true},doc),true);
 const p=review.ask({valid:false},doc);layer().handlers.keydown({key:'Escape',preventDefault(){},stopPropagation(){}});assert.equal(await p,false);assert.equal(review.isCancelled(review.cancelled()),true);
});
test('generation autosaves routes and calculated variant without waiting for review',()=>{
 const s=readFileSync(require.resolve('../www/simulation/demand.js'),'utf8');
 const g=s.slice(s.indexOf('generate.onclick=async()=>'),s.indexOf('async function exportSingleLineSvg'));
 assert.doesNotMatch(g,/reviewNetworkVariant|milpPlanReview\.ask|milpPlanReview\.cancelled/);
 assert.match(g,/await saveGeneratedDraft\(recoveryRoutes,false\)[\s\S]*?await balanceNetwork\(draft,\{shared:true,review:false,generationFallback:true\}\)/);
 assert.match(g,/await saveGeneratedDraft\(lawful\.routes,true\)[\s\S]*?buildCoverageGraph/);
 assert.match(g,/if\(!quality.ok\)warnGeneration/);
 assert.match(g,/if\(overloaded.length\)warnGeneration/);
 assert.match(g,/if\(recoveryRoutes\?\.length[\s\S]*?await saveGeneratedDraft\(routes,recoveryCalculated\)/);
 assert.match(g,/persistNetwork\(routes,\{background:true\}\)/);
 assert.match(s,/if\(!background\)alert\(syncStatus.textContent\)/);
 assert.match(s,/if\(background&&\(!serverReady\|\|serverFailed\)\)\{serverFailed=true;failedSave=\{serialized,published:false\}/);
 assert.match(g,/netOutcome.hidden=false/);
 // Manual slimming still has a separate acceptance gate; auto-slimming does not.
 assert.match(s,/if\(!background&&!await reviewNetworkVariant\(\{title:'Odchudzona sieć gotowa do zapisu'[\s\S]*?persistNetwork\(trial,\{background\}\)/);
 assert.match(g,/slimCurrentNetwork\(\{background:true\}\)/);
 assert.match(s,/pendingNetworkSaves\|\|serverFailed\|\|pendingNetworkReview/);
});
