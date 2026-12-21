/* Explicit, in-page review of a computed plan. Native confirm() can be
   suppressed by browsers after a lengthy asynchronous calculation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.milpPlanReview=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const needsReview=p=>!!p&&(!p.valid||!!p.solver?.fallback||!!p.noiseConsolidation?.length);
 const cancelled=()=>Object.assign(new Error('Pozostawiono poprzedni plan częstotliwości.'),{name:'MILPPlanCancelled'});
 const isCancelled=e=>e?.name==='MILPPlanCancelled';
 const fmt=(n,d=0)=>Number.isFinite(n)?Number(n).toLocaleString('pl-PL',{maximumFractionDigits:d}):'—';
 const pair=(a,b,d=0)=>fmt(a,d)+' → '+fmt(b,d);
 function summary(p){
  const valid=p.valid===true,over=p.overloaded?.length??0,loss=Number.isFinite(p.loss)?p.loss:null;
  const capacityFallback=!valid&&p.solver?.fallback?.overloaded===true,noise=p.noiseConsolidation?.length||0;
  const rows=[[capacityFallback?'Przypisane podróże (baza → plan)':'Obsługiwane podróże (popyt bazowy → po optymalizacji)',pair(p.baseline?.served,p.verified?.served)],
    ['Różnica podróży',loss===null?'—':fmt(-loss,1)],['Przeciążone linie',fmt(over)],
    ['Szacowana liczba pojazdów (poprzednio → nowy plan)',pair(p.prior?.buses,p.verified?.buses)],
    ['Koszt względny (poprzednio → nowy plan)',pair(p.prior?.cost,p.verified?.cost,1)]];
  if(noise)rows.push(['Linie z konsolidacją znikomych potoków',fmt(noise)+' · kursy dobowe']);
  if(capacityFallback){
   for(const b of [...(p.overloaded||[])].sort((a,b)=>(b.extra??0)-(a.extra??0)).slice(0,5)){
    rows.push(['Linia '+b.line+(Number.isInteger(b.hour)?' · '+String(b.hour).padStart(2,'0')+':00':''),fmt(b.peak,2)+' / '+fmt(b.capacity,2)+' os./h/kier. (brakuje '+fmt(b.extra??b.peak-b.capacity,2)+')']);
   }
   if(over>5)rows.push(['Pozostałe linie z niedoborem',fmt(over-5)+' · raport sieci']);
  }
  return {valid,title:capacityFallback?'Plan gotowy – pozostał niedobór pojemności':valid?(noise?'Plan z konsolidacją potoków – decyzja o zapisie':'Plan awaryjny MILP – decyzja o zapisie'):'Plan MILP nie przeszedł weryfikacji',
   info:capacityFallback?'Przeliczono całą sieć z zachowaniem przypisanego popytu. Wybrane takty i tabor są dozwolone, ale nie wystarczą na wskazanych liniach. Potoki oznaczają zapotrzebowanie, a nie gwarantowaną liczbę przewiezionych osób. Możesz zapisać ten wariant i poprawić linie z niedoborem.'+(noise?' Na pozostałych słabych liniach skonsolidowano kursy; przesunięte godziny, przesiadki i obiegi wymagają weryfikacji.':''):valid?(noise?'Pojemność i bilans podróży zostały sprawdzone. Na słabych liniach liczbę kursów wyznaczono z dobowych wsiadań i 75% pojemności minibusa; godziny popytu mogą zostać znacznie przesunięte. Czasy przesiadek i rzeczywiste obiegi wymagają weryfikacji.':'Solver znalazł dopuszczalny plan, ale nie potwierdził optimum. Pojemność i bilans podróży zostały sprawdzone.'):'Plan ma niedobór pojemności lub nie zachował bilansu podróży. Zapis jest eksperymentalny i wymaga świadomej decyzji.',
   rows,reason:p.solver?.fallback?.reason??null,
   accept:capacityFallback?'Zapisz plan z niedoborem':valid?'Zapisz sprawdzony plan':'Zapisz wariant eksperymentalny'};
 }
 function ask(plan,doc=globalThis.document){
  if(!needsReview(plan))return Promise.resolve(true);
  return askView(summary(plan),doc);
 }
 // A validated network waits for an explicit decision even if the browser
 // moved the tab to the background during calculation. Export does not close it.
 function askNetwork({title,info,rows=[],download},doc=globalThis.document){
  return askView({valid:true,title,info,rows,accept:'Zapisz nową sieć',reject:'Zachowaj dotychczasową sieć',download,network:true},doc);
 }
 function askView(v,doc){
  return new Promise(resolve=>{
   const previous=doc.activeElement,layer=doc.createElement('div'),dialog=doc.createElement('section');
   layer.style.cssText='position:fixed;inset:0;z-index:2147483640;background:#11182799;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
   dialog.style.cssText='box-sizing:border-box;width:min(560px,100%);max-height:90vh;overflow:auto;background:white;color:#1f2937;border-radius:12px;padding:22px;box-shadow:0 12px 40px #0005;font:14px system-ui;outline:none';
   dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','milp-review-title');
   const el=(tag,text)=>{const e=doc.createElement(tag);e.textContent=text;return e};
   const title=el('h2',v.title);title.id='milp-review-title';title.style.cssText='font-size:20px;margin:0 0 12px;color:'+(v.valid?'#1e3a8a':'#b91c1c');
   const info=el('p',v.info);info.style.cssText='line-height:1.55;margin:0 0 14px;overflow-wrap:anywhere;white-space:pre-line';
   const table=doc.createElement('dl');table.style.cssText='margin:0 0 14px;display:grid;grid-template-columns:1fr auto;gap:8px 18px;padding:12px;background:#f1f5f9;border-radius:8px';
   for(const [label,text] of v.rows){const dt=el('dt',label),dd=el('dd',text);dd.style.cssText='font-weight:650;margin:0;text-align:right;font-variant-numeric:tabular-nums';table.append(dt,dd)}
   const note=el('p',v.network?'Wynik jest gotowy i pozostaje w tej karcie do chwili decyzji. Możesz pobrać go do JSON bez nadpisywania aktualnego projektu. Nie odświeżaj strony przed zapisem lub pobraniem.':'Koszt względny nie jest kosztem w złotych. Zapisany plan nie jest gotowym rozkładem jazdy.');note.style.cssText='font-size:12px;color:#475569';
   dialog.append(title,info);if(v.rows.length)dialog.append(table);dialog.append(note);
   if(v.reason){const details=doc.createElement('details'),head=el('summary','Komunikat solvera'),reason=el('p',v.reason);reason.style.cssText='overflow-wrap:anywhere;font-size:12px';details.append(head,reason);dialog.append(details)}
   const actions=doc.createElement('div');actions.style.cssText='display:flex;justify-content:flex-end;flex-wrap:wrap;gap:10px;margin-top:18px';
   const reject=el('button',v.reject||'Zachowaj poprzedni plan'),accept=el('button',v.accept);
   reject.type=accept.type='button';reject.style.cssText='padding:10px 12px;border:1px solid #94a3b8;border-radius:6px;color:#334155;background:#fff;cursor:pointer';accept.style.cssText='padding:10px 12px;border:0;border-radius:6px;color:#fff;background:'+(v.valid?'#166534':'#b91c1c')+';font-weight:600;cursor:pointer';
   if(v.download){const download=el('button','Pobierz nową sieć JSON'),message=el('p','');download.type='button';download.style.cssText=reject.style.cssText;message.setAttribute('role','status');message.style.cssText='color:#475569;margin:8px 0 0';download.onclick=()=>{try{v.download();message.textContent='Przygotowano kopię JSON do pobrania. Możesz nadal zapisać wariant na serwerze.'}catch(e){message.textContent='Nie udało się przygotować JSON: '+e.message}};actions.append(download);dialog.append(message)}
   actions.append(reject,accept);dialog.append(actions);layer.append(dialog);let done=false;
   const finish=accepted=>{if(done)return;done=true;layer.remove();previous?.focus?.();resolve(accepted)};
   reject.onclick=()=>finish(false);accept.onclick=()=>finish(true);
   // No cancellation on blur/visibility change or backdrop click.
   // Network results require an explicit button click to discard; the
   // earlier frequency-plan dialog retains its Escape behavior.
   layer.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!v.network)finish(false)}else if(e.key==='Tab'){const focusable=[...dialog.querySelectorAll('button,summary')];if(!focusable.length)return;const first=focusable[0],last=focusable.at(-1);if(doc.activeElement===dialog){e.preventDefault();(e.shiftKey?last:first).focus()}else if(e.shiftKey&&doc.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&doc.activeElement===last){e.preventDefault();first.focus()}}});
   if(v.network)dialog.tabIndex=-1;doc.body.append(layer);if(v.network)dialog.focus?.();else reject.focus?.();
  });
 }
 return {needsReview,summary,ask,askNetwork,cancelled,isCancelled};
});
