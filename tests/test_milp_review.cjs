const assert=require('node:assert/strict'),review=require('../www/simulation/milp-review.js');
function fakeDocument(){
 const doc={activeElement:null};
 class El{
  constructor(tag){this.tagName=tag;this.children=[];this.style={};this.listeners={};this.attrs={};this.textContent=''}
  append(...els){for(const e of els){e.parent=this;this.children.push(e)}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
  setAttribute(k,v){this.attrs[k]=v}
  addEventListener(k,v){this.listeners[k]=v}
  focus(){doc.activeElement=this}
  querySelectorAll(s){return this.children.flatMap(e=>[...(s.split(',').includes(e.tagName)?[e]:[]),...e.querySelectorAll(s)])}
 }
 doc.createElement=t=>new El(t);doc.body=new El('body');return doc
}
const p={valid:true,prior:{cost:290,buses:100},baseline:{served:36397},verified:{cost:285.5,buses:96,served:36397},overloaded:[],loss:0,solver:{fallback:{reason:'Time limit reached'}}};
(async()=>{
 assert(review.needsReview(p));assert(!review.needsReview({...p,solver:{optimal:true}}));assert(review.needsReview({...p,valid:false,solver:{optimal:true}}));
 const v=review.summary(p);assert(v.valid);assert.match(v.rows[0][1],/36/);assert.equal(v.rows[2][1],'0');assert.equal(v.reason,'Time limit reached');
 const doc=fakeDocument(),original=doc.createElement('button');doc.body.append(original);original.focus();
 let settled=false;const pending=review.ask(p,doc).then(r=>{settled=true;return r});
 const layer=doc.body.children.at(-1),dialog=layer.children[0],buttons=dialog.querySelectorAll('button');
 assert.equal(dialog.attrs.role,'dialog');assert.equal(buttons.length,2);assert.equal(doc.activeElement,buttons[0]);
 assert.equal(buttons[1].textContent,'Zapisz sprawdzony plan');
 await Promise.resolve();assert.equal(settled,false,'review must not fail without a click');
 assert(!layer.listeners.blur);assert(!layer.listeners.visibilitychange);
 buttons[1].onclick();assert.equal(await pending,true);assert.equal(doc.body.children.length,1);assert.equal(doc.activeElement,original);
 const rejected=review.ask(p,doc);doc.body.children.at(-1).querySelectorAll('button')[0].onclick();assert.equal(await rejected,false);
 const experimental=review.ask({...p,valid:false,overloaded:[{line:'17'}],loss:100},doc);const modal=doc.body.children.at(-1);assert.equal(modal.querySelectorAll('button')[1].textContent,'Zapisz wariant eksperymentalny');modal.listeners.keydown({key:'Escape',preventDefault(){},stopPropagation(){}});assert.equal(await experimental,false);
 const shortage={...p,valid:false,overloaded:[{line:'C',peak:192.17,capacity:135,hour:14,extra:57.17}],solver:{fallback:{overloaded:true,diagnostic:{kind:'capacity'}}}};
 assert(review.needsReview(shortage));const warning=review.summary(shortage);
 const both=review.summary({...shortage,noiseConsolidation:[{name:'77'}]});assert.match(both.info,/skonsolidowano kursy/);assert.match(both.title,/niedobór/);
 assert.match(warning.title,/niedobór/);assert.match(warning.info,/zapotrzebowanie/);assert(warning.rows.some(([name,value])=>name.includes('Linia C')&&value.includes('57,17')));
 const accepted=review.ask(shortage,doc);const accept=doc.body.children.at(-1).querySelectorAll('button')[1];
 assert.equal(accept.textContent,'Zapisz plan z niedoborem');accept.onclick();assert.equal(await accepted,true);
 assert.equal(await review.ask({...p,solver:{optimal:true}},doc),true);
 assert(review.isCancelled(review.cancelled()));assert(!review.isCancelled(Error('błąd')));
 console.log('MILP review: no native confirmation, pending until explicit approval, costs, cancel and experimental warning OK');
})().catch(e=>{console.error(e);process.exit(1)});
