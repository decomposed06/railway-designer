// Synthetic daily demand, generated locally from effective model APIs.
(async()=>{
const canEdit=(await authReady).logged_in===true;
const requireEdit=()=>{if(!canEdit)throw Error('Zaloguj się do Phototrans.eu, aby edytować projekt');};
const panel=document.createElement('section');panel.innerHTML='<h2>Symulacja podróży</h2><p>Model syntetyczny – dzień roboczy</p>';
document.querySelector('aside').append(panel);
const fields={work:['Pracujący (% populacji)',45],school:['Uczniowie (% populacji)',15],kindergarten:['Przedszkolaki (%)',4],shop:['Zakupy (% populacji dziennie)',30],clinic:['Przychodnie – szacunek wizyt (% populacji dziennie)',2],hospital:['Szpitale – szacunek wizyt (% populacji dziennie)',0.5],office:['Wizyty w urzędach (% populacji dziennie)',0.5],tourism:['Turystyka i kultura (% populacji dziennie)',1],officeDistance:['Bazowy zasięg urzędów (km)',8],tourismDistance:['Zasięg atrakcji (km)',25],distance:['Zasięg pracy (km; waga maleje o połowę co 1/8 zasięgu)',8],schoolDistance:['Zasięg szkoły (km)',5],kindergartenCityDistance:['Zasięg przedszkola bez granic gminy (km)',10],kindergartenHalfDistance:['Przedszkola: spadek wagi o połowę co (km)',1.5],clinicDistance:['Zasięg przychodni (km)',3],hospitalDistance:['Zasięg szpitala (km)',15],railDistance:['Zasięg oddziaływania stacji kolejowej (km)',8],mallDistance:['Maksymalny zasięg sklepów (km)',15]};
const inputs={};for(const [k,[label,value]] of Object.entries(fields)){const l=document.createElement('label'),i=document.createElement('input');i.type='number';i.min=k==='distance'||k.endsWith('Distance')?.1:0;i.max=100;i.step=.1;i.value=value;i.style.width='65px';l.append(label+' ',i);panel.append(l);inputs[k]=i;}
try{const saved=JSON.parse(localStorage.getItem('designer-demand-v1')||'{}');for(const k in inputs)if(saved[k]!=null)inputs[k].value=saved[k]}catch{}
let generatorOverrides={},officeOverrides={},shopOverrides={},medicalOverrides={},medicalSnapshotSignature=null,medicalSummary=null;let retailFeatures=null,retailUiCache=null;osmDataReady.then(data=>{retailFeatures=data.features}).catch(()=>{});const medicalButton=document.createElement('button'),medicalStatus=document.createElement('p');medicalButton.textContent='Szpitale i przychodnie – liczba wizyt';medicalButton.hidden=!canEdit;medicalButton.onclick=editMedicalDemand;const run=document.createElement('button');run.textContent='Generuj podróże';panel.append(run);const progress=document.createElement('progress'),progressText=document.createElement('div');progress.style.width='100%';progress.hidden=progressText.hidden=true;const progressDock=document.getElementById('simulation-progress');progressDock.append(progressText,progress);const stage=async(label,n,total)=>{progress.hidden=progressText.hidden=false;progressText.textContent=label+(total?' — '+n.toLocaleString('pl-PL')+' / '+total.toLocaleString('pl-PL'):'');if(total){progress.max=total;progress.value=n}else progress.removeAttribute('value');await new Promise(r=>setTimeout(r,20))};
const hour=document.createElement('input');hour.type='range';hour.min=0;hour.max=23;hour.value=7;hour.style.width='100%';const info=document.createElement('p');panel.append(hour,info);
const workStatus=document.createElement('p');panel.append(workStatus);const gusWork=document.createElement('input');gusWork.type='checkbox';gusWork.checked=true;gusWork.disabled=!canEdit;const gusWorkLabel=document.createElement('label');gusWorkLabel.append(gusWork,' Kalibracja pracy GUS (BDL / NSP)');const gusWorkStatus=document.createElement('p');gusWorkStatus.textContent='GUS: dane zostaną sprawdzone przy generowaniu podróży.';gusWork.addEventListener('change',()=>{workDemandVersion=0;gusWorkStatus.textContent='Zmieniono model pracy. Wygeneruj podróże ponownie.'});const gusSchool=document.createElement('input');gusSchool.type='checkbox';gusSchool.checked=true;gusSchool.disabled=!canEdit;const gusSchoolLabel=document.createElement('label');gusSchoolLabel.append(gusSchool,' Kalibracja uczniów GUS (SIO)');const gusSchoolStatus=document.createElement('p');gusSchoolStatus.textContent='GUS – szkoły: dane zostaną sprawdzone przy generowaniu.';gusSchool.addEventListener('change',()=>{workDemandVersion=0;gusSchoolStatus.textContent='Zmieniono model uczniów. Wygeneruj podróże ponownie.'});const preschoolStatus=document.createElement('p');preschoolStatus.textContent='Przedszkola: brak wczytanych potoków';panel.append(preschoolStatus);const officeStatus=document.createElement('p');officeStatus.textContent='Urzędy: brak wczytanych potoków';panel.append(officeStatus);let officeSummarySource=null,officeMissingVisits=null;const filter=document.createElement('select');for(const [k,t] of Object.entries({all:'Wszystkie cele',work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Sklep',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura'})){const o=document.createElement('option');o.value=k;o.textContent=t;filter.append(o)}panel.append(filter);
const min=document.createElement('input');min.type='number';min.min=1;min.value=10;const ml=document.createElement('label');ml.append('Minimalny potok ',min);panel.append(ml);
const allDay=document.createElement('input');allDay.type='checkbox';const al=document.createElement('label');al.append(allDay,' Cała doba');panel.append(al);
const direction=document.createElement('select');for(const [v,t] of [['both','Oba kierunki'],['from','Z obszaru'],['to','Do obszaru']]){const o=document.createElement('option');o.value=v;o.textContent=t;direction.append(o)}panel.append(direction);
let bounds=null;const area=document.createElement('button');area.textContent='Filtruj według widocznego obszaru';const clear=document.createElement('button');clear.textContent='Usuń filtr obszaru';panel.append(area,clear);const outline=L.layerGroup().addTo(map);area.onclick=()=>{bounds=map.getBounds();outline.clearLayers();L.rectangle(bounds,{interactive:false,fill:false,color:'#64748b',dashArray:'5 5'}).addTo(outline);draw()};clear.onclick=()=>{bounds=null;outline.clearLayers();draw()};
const chart=document.createElement('canvas');chart.width=280;chart.height=100;chart.style.width='100%';panel.append(chart);const csv=document.createElement('button');csv.textContent='Eksport relacji OD (CSV)';panel.append(csv);let visible=[];
csv.onclick=()=>{const blob=new Blob(['from_lat;from_lon;to_lat;to_lon;hour;purpose;trips\n'+visible.map(f=>[...f.a,...f.b,f.hour,f.kind,f.n].join(';')).join('\n')],{type:'text/csv'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='demand-od.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
const roadMode=document.createElement('input');roadMode.type='checkbox';const rl=document.createElement('label');rl.append(roadMode,' Potoki po drogach');panel.append(rl);let busGraph=null;let roadGraph=null,drawVersion=0,roadGraphPending=null,roadDisplayCache=null;roadMode.onchange=()=>{if(roadMode.checked&&!map.hasLayer(flowToggle))flowToggle.addTo(map);draw()};
// Bus routing: prefer public through-roads, but retain access to factories,
// shops and other destinations via their drivable service roads.
function busRoadFactor(tag){
 const busAccess=tag.bus||tag.psv;
 const explicit=['yes','designated','permissive'].includes(busAccess);
 const access=busAccess||tag.motor_vehicle||tag.vehicle||tag.access;
 if(['no','private','delivery','agricultural','forestry','permit','emergency'].includes(access))return 0;
 if(['ground','dirt','earth','grass','mud','sand','gravel','fine_gravel','unpaved','compacted'].includes(tag.surface)||['very_bad','horrible','very_horrible','impassable'].includes(tag.smoothness))return 0;
 if(tag.highway==='service'){
  if(tag.service==='emergency_access'&&!explicit)return 0;
  if(explicit)return tag.bus==='designated'||tag.psv==='designated'?1.5:5;
  // A high cost discourages shortcuts without preventing a route to a gate.
  if(['parking_aisle','driveway','drive-through'].includes(tag.service))return 12;
  if(['destination','customers'].includes(access)||tag.service==='alley')return 10;
  return 5;
 }
 return {motorway:1,trunk:1,primary:1,secondary:1.05,tertiary:1.15,unclassified:1.5,residential:3,living_street:6,road:4}[tag.highway]||1.2;
}
// The same OSM stop vertices must be present in both bus and walking
// graphs, also when a platform maps to the middle of a long road edge.
const stopCatalogues=new WeakMap();
function busStopRoad(f){const t=f.properties?.tags||{};return f.properties?.categories?.includes('road')&&['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','road'].includes(t.highway)&&!!busRoadFactor(t)}
function stopCatalogue(features){
 if(!stopCatalogues.has(features))stopCatalogues.set(features,networkStopModel.prepare(features,{roadAllowed:busStopRoad}));
 return stopCatalogues.get(features);
}
function withExistingStopVertices(features){
 const c=stopCatalogue(features),expanded=features.map(f=>{const geometry=c.geometry(f);return geometry===f.geometry?f:{...f,geometry}});
 stopCatalogues.set(expanded,c);return expanded;
}
let generationProtectedStops=null;
// Undirected road corridor assignment; shared vertices form graph junctions.
function demandRoadGraph(features,bus=false,directed=false){
 const nodes=[],ids=new Map(),bins=new Map(),edges=[],catalog=bus?stopCatalogue(features):null;
 function node(p){const k=p.join(',');if(ids.has(k))return ids.get(k);const i=nodes.length;ids.set(k,i);nodes.push({p:[p[1],p[0]],adj:[]});const b=key(nodes[i].p);if(!bins.has(b))bins.set(b,[]);bins.get(b).push(i);return i}
 for(const f of features){if(!f.properties.categories.includes('road'))continue;const tag=f.properties.tags||{};if(!['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','road'].includes(tag.highway))continue;const factor=bus?busRoadFactor(tag):1;if(!factor)continue;const g=catalog?catalog.geometry(f):f.geometry;for(const line of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]){for(let j=1;j<line.length;j++){const a=node(line[j-1]),b=node(line[j]);if(a===b)continue;const km=dist(nodes[a].p,nodes[b].p),serviceKm=bus&&tag.highway==='service'?km:0,w=km*factor,i=edges.length;if(!serviceKm){nodes[a].normalRoad=true;nodes[b].normalRoad=true}edges.push({a,b,serviceKm});const raw=String(tag['oneway:bus']??tag['oneway:psv']??tag.oneway??((['roundabout','circular'].includes(tag.junction)||tag.highway==='motorway')?'yes':'no')).trim().toLowerCase();if(!directed||raw!=='-1')nodes[a].adj.push([b,w,i]);if(!directed||!['yes','1','true'].includes(raw))nodes[b].adj.push([a,w,i])}}}
 const weak=directed?Array.from({length:nodes.length},()=>[]):null;if(weak)for(const {a,b} of edges){weak[a].push([b]);weak[b].push([a])}const component=new Int32Array(nodes.length);component.fill(-1);const sizes=[];for(let i=0;i<nodes.length;i++){if(component[i]>=0)continue;const id=sizes.length,q=[i];component[i]=id;for(let j=0;j<q.length;j++)for(const [v] of (weak?weak[q[j]]:nodes[q[j]].adj))if(component[v]<0){component[v]=id;q.push(v)}sizes.push(q.length)}const main=sizes.indexOf(Math.max(...sizes));const snaps=new Map();function snap(p){const k=p.join(',');if(snaps.has(k))return snaps.get(k);const exact=ids.get([p[1],p[0]].join(','));if(exact!==undefined&&component[exact]===main){snaps.set(k,exact);return exact}const [x,y]=cell(p);let best=-1,d=Infinity;for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++)for(const n of bins.get([x+i,y+j].join(','))||[]){if(component[n]!==main)continue;const z=dist(p,nodes[n].p);if(z<d){best=n;d=z}}if(d>1)best=-1;snaps.set(k,best);return best}
 function* assignSteps(flows,focusEdge=null){const groups=new Map(),loads=new Map(),relations=[],originals=new Map(),indexed=focusEdge==='index',routeIndex=new Map();let missed=0,prepared=0,completed=0;for(const f of flows){if(++prepared%2048===0)yield {phase:'prepare',done:prepared,total:flows.length};const a=snap(f.a),b=snap(f.b);if(a<0||b<0){missed+=f.n;continue}if(!groups.has(a))groups.set(a,new Map());const g=groups.get(a);g.set(b,(g.get(b)||0)+f.n);if(focusEdge!==null){const k=a+','+b;let list=originals.get(k);if(!list)originals.set(k,list=[]);list.push(f)}}
 for(const [a,targets] of groups){yield {phase:'routes',done:completed++,total:groups.size};const d=new Float64Array(nodes.length);d.fill(Infinity);d[a]=0;const prev=new Int32Array(nodes.length);prev.fill(-1);const heap=[];function push(v){let i=heap.length;heap.push(v);while(i){const p=(i-1)>>1;if(heap[p][0]<=v[0])break;heap[i]=heap[p];i=p}heap[i]=v}function pop(){const top=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}return top}push([0,a]);let left=targets.size;while(heap.length&&left){const [w,u]=pop();if(w!==d[u])continue;if(targets.has(u))left--;for(const [v,c,e] of nodes[u].adj){if(w+c<d[v]){d[v]=w+c;prev[v]=e;push([d[v],v])}}}for(const [b,n] of targets){if(!Number.isFinite(d[b])){missed+=n;continue}let u=b,hit=false;const path=focusEdge===null?null:[nodes[b].p],edgeIds=indexed?[]:null;while(u!==a){const e=prev[u];if(e<0)break;if(focusEdge===null||indexed)loads.set(e,(loads.get(e)||0)+n);else if(e===focusEdge)hit=true;if(indexed)edgeIds.push(e);const edge=edges[e];u=edge.a===u?edge.b:edge.a;if(path)path.push(nodes[u].p)}if(indexed&&edgeIds.length){const id=relations.length;relations.push({edgeIds:Int32Array.from(edgeIds),n,flows:originals.get(a+','+b)});for(const e of edgeIds){let list=routeIndex.get(e);if(!list)routeIndex.set(e,list=[]);list.push(id)}}else if(hit)relations.push({path:path.reverse(),n,flows:originals.get(a+','+b)})}}
 return {missed,relations,routeIndex,edgePoints:i=>[nodes[edges[i].a].p,nodes[edges[i].b].p],segments:[...loads].map(([i,n])=>({id:i,a:nodes[edges[i].a].p,b:nodes[edges[i].b].p,n}))}}
 function assign(flows,focusEdge=null){const it=assignSteps(flows,focusEdge);let step;do{step=it.next()}while(!step.done);return step.value}
 // The map view yields regularly so the browser can repaint the progress and
 // cancel stale work when the user changes a filter. Other callers retain the
 // existing synchronous API and exactly the same shortest-path algorithm.
 async function assignAsync(flows,{cancelled=()=>false,onProgress=()=>{},budgetMs=35}={}){const it=assignSteps(flows);let start=Date.now();while(!cancelled()){const step=it.next();if(step.done)return step.value;if(Date.now()-start>=budgetMs){onProgress(step.value);await new Promise(r=>setTimeout(r,0));start=Date.now()}}it.return();return null}
 // Demand endpoints prefer a normal road within the allowed access radius.
 // Keep a service-road endpoint as a fallback, not as the default nearest vertex.
 const preferredCache=new Map();
 function preferredPoints(p,maxAccess=1,accept=null){
  const max=Math.min(1,Math.max(0,maxAccess)),cacheKey=p.join(',')+'|'+max;
  if(!accept&&preferredCache.has(cacheKey))return preferredCache.get(cacheKey);
  const [x,y]=cell(p),best=[-1,-1],distance=[Infinity,Infinity];
  for(let i=-Math.ceil(max*10);i<=Math.ceil(max*10);i++)for(let j=-Math.ceil(max*10);j<=Math.ceil(max*10);j++)for(const n of bins.get([x+i,y+j].join(','))||[]){
   if(component[n]!==main)continue;
   const node=nodes[n],k=node.normalRoad?0:1,d=dist(p,node.p);
   if(d<=max&&d<distance[k]&&(!accept||accept(node.p))){best[k]=n;distance[k]=d}
  }
  const existing=catalog?catalog.nearby(p,max,q=>{const id=ids.get([q[1],q[0]].join(','));return id!==undefined&&component[id]===main&&(!accept||accept(q))}).slice(0,2):[];
  // A real stop inside the permitted walking radius comes first. The
  // nearest ordinary/service-road nodes remain fallbacks for gaps.
  const result=[...new Map([...existing,...best.filter(n=>n>=0).map(n=>nodes[n].p)].map(q=>[stopKey(q),q])).values()];
  if(!accept)preferredCache.set(cacheKey,result);
  return result;
 }
 // Lexicographic A*: automatic routes first minimize service-road kilometres,
 // then the usual weighted cost. Even a very short service shortcut cannot
 // beat a route entirely on ordinary roads. Manual editing uses cost alone.
 // Reuse the A* workspace. A generation stamp isolates each independent
 // search without filling several region-sized arrays for every stop pair.
 let d,service,prev,visited,epoch=0;
 function computeRoute(start,end,manual){
  if(start===end)return {path:[nodes[start].p],km:0};
  if(!visited){d=new Float64Array(nodes.length);service=bus?new Float64Array(nodes.length):null;prev=new Int32Array(nodes.length);visited=new Uint32Array(nodes.length)}
  const strict=bus&&!manual;if(++epoch>0xffffffff){visited.fill(0);epoch=1}
  visited[start]=epoch;d[start]=0;prev[start]=-1;if(strict)service[start]=0;
  const heap=[],less=(a,b)=>a[0]<b[0]||(a[0]===b[0]&&a[1]<b[1]);
  const heuristic=u=>dist(nodes[u].p,nodes[end].p);
  function push(v){let i=heap.length;heap.push(v);while(i){const p=(i-1)>>1;if(!less(v,heap[p]))break;heap[i]=heap[p];i=p}heap[i]=v}
  function pop(){const t=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],v))break;heap[i]=heap[j];i=j}heap[i]=v}return t}
  push([0,heuristic(start),start,0]);
  while(heap.length){
   const [s,,u,w]=pop();if(w!==d[u]||(strict&&s!==service[u]))continue;if(u===end)break;
   for(const [v,c,e] of nodes[u].adj){
    const known=visited[v]===epoch,sn=strict?s+edges[e].serviceKm:0,wn=w+c,oldS=strict?(known?service[v]:Infinity):0;
    if(sn<oldS||(sn===oldS&&wn<(known?d[v]:Infinity))){visited[v]=epoch;if(strict)service[v]=sn;d[v]=wn;prev[v]=u;push([sn,wn+heuristic(v),v,wn])}
   }
  }
  if(visited[end]!==epoch||!Number.isFinite(d[end]))return null;
  const path=[];for(let u=end;u!==-1;u=prev[u]){path.push(nodes[u].p);if(u===start)break}
  path.reverse();return {path,km:path.slice(1).reduce((sum,p,i)=>sum+dist(path[i],p),0)}
 }
 const routeCache=networkPerformance.routeMemo(computeRoute);
 function route(a,b,manual=false){const start=snap(a),end=snap(b);return start<0||end<0?null:routeCache.route(start,end,manual)}
 // Recover directional stops on the adjacent carriageway rather than forcing
 // every return trip to visit the exact vertex used in the forward direction.
 function directionalStopCandidates(p,prev,next){
  const exact=snap(p),[x,y]=cell(p),found=[],radius=.12;
  const along=(a,b)=>{const ax=(b[0]-a[0])*111,ay=(b[1]-a[1])*70,bx=(next[0]-prev[0])*111,by=(next[1]-prev[1])*70;return (ax*bx+ay*by)/Math.max(1e-12,Math.hypot(ax,ay)*Math.hypot(bx,by))};
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(const n of bins.get([x+i,y+j].join(','))||[]){
   if(n===exact||component[n]!==main||!nodes[n].normalRoad)continue;
   const q=nodes[n].p,delta=dist(p,q);if(delta>radius||!nodes[n].adj.some(([v])=>along(q,nodes[v].p)>.35))continue;
   found.push({n,delta,existing:catalog?.catalogue.has(stopKey(q))||false});
  }
  found.sort((a,b)=>Number(b.existing)-Number(a.existing)||a.delta-b.delta||a.n-b.n);
  const selected=[];for(const {n} of found){if(selected.some(q=>dist(q,nodes[n].p)<.025))continue;selected.push(nodes[n].p);if(selected.length===2)break}
  return [...(exact<0?[]:[nodes[exact].p]),...selected];
 }
 function recoverDirectionalStops(seq,original){
  if(seq.length<3||!original)return original;
  const candidate=seq.map((p,i)=>i===0||i===seq.length-1?[original.stopPositions[i]]:directionalStopCandidates(p,seq[i-1],seq[i+1]));
  let states=[{cost:0,km:0,p:candidate[0][0],prev:null,leg:null}];
  for(let i=1;i<candidate.length;i++){
   const next=[];for(const p of candidate[i]){
    let best=null;for(const a of states){const r=route(a.p,p);if(!r?.path?.length)continue;const cost=a.cost+r.km+4*dist(p,seq[i]);if(!best||cost<best.cost)best={cost,km:a.km+r.km,p,prev:a,leg:r}}
    if(best)next.push(best);
   }
   if(!next.length)return original;states=next;
  }
  let best=states.reduce((a,b)=>a.cost<b.cost?a:b);if(best.km>=original.km*.85)return original;
  const legs=[],positions=[];for(let q=best;q;q=q.prev){positions.push(q.p);if(q.leg)legs.push(q.leg)}positions.reverse();legs.reverse();
  const path=[],stopKm=[0];let km=0;for(const r of legs){path.push(...(path.length?r.path.slice(1):r.path));km+=r.km;stopKm.push(km)}
  return path.length>1?{path,km,stopKm,stops:seq,stopPositions:positions}:original;
 }
 const canReverse=path=>path.every((p,i)=>{
 if(!i)return true;
 const u=ids.get([p[1],p[0]].join(',')),q=path[i-1],v=ids.get([q[1],q[0]].join(','));
 return u!==undefined&&v!==undefined&&nodes[u].adj.some(edge=>edge[0]===v);
 });
 return {assign,route,preferredPoints,assignAsync,edgeCount:edges.length,canReverse,recoverDirectionalStops,features,stopCatalogue:catalog,routeStats:routeCache.stats,routeManual:(a,b)=>route(a,b,true),snapPoint:p=>{const i=snap(p);return i<0?null:nodes[i].p},inspect:p=>{const i=snap(p);return i<0?'brak węzła głównej sieci w promieniu 1 km':'węzeł '+dist(p,nodes[i].p).toFixed(3)+' km od punktu'}}
}

const demandPane=map.getPane('demandFlows')||map.createPane('demandFlows');demandPane.style.zIndex='350';demandPane.style.pointerEvents='none';const canvas=L.canvas({padding:.3,pane:'demandFlows'}),objectFlowPane=map.getPane('objectFlows')||map.createPane('objectFlows');objectFlowPane.style.zIndex='445';objectFlowPane.style.pointerEvents='none';const objectFlowRenderer=L.canvas({padding:.3,pane:'objectFlows'}),layer=L.layerGroup().addTo(map);const showFlows=document.createElement('input');showFlows.type='checkbox';showFlows.checked=true;const showLabel=document.createElement('label');showLabel.append(showFlows,' Pokaż potoki');const flowToggle=L.layerGroup().addTo(map);layerControl.addOverlay(flowToggle,'Potoki podróży');flowToggle.on('add remove',()=>{showFlows.checked=map.hasLayer(flowToggle);demandPane.style.display=(showFlows.checked||manualFocus)?'':'none'});let flows=[];let demandGenerationParameters=null;let workDemandVersion=0;let poiDiagnostics={};let poiCalculatedAt=null;let workSummary='';let networkFeatures=[];let residentialHubs=[];
const savedStatus=document.createElement('p');panel.append(savedStatus);
function demandDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('designer-demand-cache',1);req.onupgradeneeded=()=>req.result.createObjectStore('snapshots');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function legacyDemandSnapshot(value){if(value!==undefined)requireEdit();const db=await demandDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('snapshots',value===undefined?'readonly':'readwrite'),store=tx.objectStore('snapshots'),req=value===undefined?store.get('latest'):store.put(value,'latest');tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Przerwano zapis'))})}finally{db.close()}}
const stateRev={demand:0,settings:0,unserved:0},stateLoaded={demand:false,settings:false,unserved:false};async function readState(kind){const r=await fetch('/api/bus-state.php?kind='+kind,{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'HTTP '+r.status);stateRev[kind]=d.revision;stateLoaded[kind]=true;return d.payload}
async function writeState(kind,payload){requireEdit();if(!stateLoaded[kind])throw Error('Najpierw wczytaj dane z serwera');const r=await fetch('/api/bus-state.php?kind='+kind,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':auth.csrf||''},body:JSON.stringify({revision:stateRev[kind],payload})}),d=await r.json();if(!r.ok)throw Error(d.error||'HTTP '+r.status);stateRev[kind]=d.revision;return d}
let demandRestorePending=true,demandGenerating=false;async function demandSnapshot(value){if(value!==undefined)return writeState('demand',value);if(!canEdit)return null;let saved;try{saved=await readState('demand')}catch(e){const old=await legacyDemandSnapshot();if(old?.flows?.length){savedStatus.textContent='Błąd serwera: '+e.message+' — odzyskano lokalne potoki, bez usuwania kopii.';return old}throw e}if(saved?.flows?.length)return saved;const old=await legacyDemandSnapshot();if(old?.flows?.length){try{await writeState('demand',old);savedStatus.textContent='Przeniesiono '+old.flows.length+' rekordów na serwer.'}catch(e){savedStatus.textContent='Nie przeniesiono potoków: '+e.message+' — zachowano lokalną kopię.'}return old}return null}


const network=document.createElement('section');network.innerHTML='<h2>Projekt sieci autobusowej</h2>';panel.after(network);
const make=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;network.append(e);return e};
const exportDemand=make('button','Eksport potoków do analizy (JSON)');exportDemand.onclick=async()=>{if(!flows.length){status.textContent='Najpierw wygeneruj podróże';return}exportDemand.disabled=true;const snapshot=flows;try{const header={version:2,region:'wałbrzysko-świdnicki',coordinateOrder:'lat,lon',scope:'all-day, all purposes, all region',workDemandVersion,modeShare:Number(modeShare.value),dynamicShare:dynamicShare.checked,travellerWeights:travellerWeights(),travellerComposition:travellerComposition(),poiDiagnostics,parameters:Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,Number(i.value)])),totalTrips:snapshot.reduce((a,f)=>a+Number(f.n),0),roadSegments:null,missedRoadTrips:null,residentialHubs,lines};const parts=[JSON.stringify(header).slice(0,-1)+',"od":['];for(let i=0;i<snapshot.length;i+=2000){status.textContent='Eksport potoków: '+Math.min(snapshot.length,i+2000)+' / '+snapshot.length;parts.push((i?',':'')+JSON.stringify(snapshot.slice(i,i+2000)).slice(1,-1));await new Promise(r=>setTimeout(r,0))}parts.push(']}');const url=URL.createObjectURL(new Blob(parts,{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='potoki-walbrzych-swidnica.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='Eksport: '+snapshot.length+' relacji godzinowych (bez ponownego trasowania drogowego)'}catch(e){status.textContent='Błąd eksportu: '+e.message}finally{exportDemand.disabled=false}};
const count=make('input');count.type='number';count.min=1;count.max=200;count.value=12;count.hidden=true;
const generate=make('button','Zaproponuj sieć');async function nameNetworkStops(snapshot,targets=snapshot){synchronizeStops(snapshot);const catalog=stopCatalogue(await cachedNetworkFeatures()).catalogue;const positions=l=>[...lineStops(l).map(i=>l.path[i]),...(currentDirections(l)||[]).flatMap(v=>v?.stopPositions||v?.stops||[])];const names=new Map();for(const l of snapshot)for(const i of lineStops(l))if(l.stopNames?.[i])names.set(stopKey(l.path[i]),l.stopNames[i]);for(const l of snapshot)for(const [k,n] of Object.entries(l.directionStopNames||{}))if(n&&!names.has(k))names.set(k,n);const missing=new Map();for(const l of targets)for(const p of positions(l)){const k=stopKey(p),actual=catalog.get(k)?.name;if(actual)names.set(k,actual);else if(!names.has(k))missing.set(k,p)}const places=[],bins=new Map(),step=.005;const bucket=(p)=>[Math.floor(p[0]/step),Math.floor(p[1]/step)];const wanted=new Set();for(const p of missing.values()){const [x,y]=bucket(p);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)wanted.add((x+dx)+','+(y+dy))}const features=missing.size?await cachedNetworkFeatures():[];for(const f of features){const t=f.properties?.tags||{},g=f.geometry;if(!t.name||!g)continue;if(g.type==='Point'&&['city','town','village','hamlet','suburb','locality'].includes(t.place))places.push({p:[g.coordinates[1],g.coordinates[0]],name:t.name});if(!t.highway)continue;for(const coords of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]){for(let j=1;j<coords.length;j++){const a=[coords[j-1][1],coords[j-1][0]],b=[coords[j][1],coords[j][0]],lo=bucket([Math.min(a[0],b[0]),Math.min(a[1],b[1])]),hi=bucket([Math.max(a[0],b[0]),Math.max(a[1],b[1])]);const seg={a,b,name:t.name};for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++){const k=x+','+y;if(!wanted.has(k))continue;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(seg)}}}}
let count=0;for(const [k,p] of missing){let place='',pd=5;for(const f of places){const d=dist(p,f.p);if(d<pd){pd=d;place=f.name}}let street='',sd=.12;const [x,y]=bucket(p);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const f of bins.get((x+dx)+','+(y+dy))||[]){const ax=(f.a[0]-p[0])*111,ay=(f.a[1]-p[1])*70,bx=(f.b[0]-f.a[0])*111,by=(f.b[1]-f.a[1])*70,t=Math.max(0,Math.min(1,-(ax*bx+ay*by)/Math.max(1e-12,bx*bx+by*by))),d=Math.hypot(ax+t*bx,ay+t*by);if(d<sd){sd=d;street=f.name}}const name=[place,street].filter(Boolean).join(' – ');if(name){names.set(k,name);count++}}

for(const l of targets){l.directionStopNames={...l.directionStopNames};for(const p of positions(l)){const k=stopKey(p);if(names.has(k))l.directionStopNames[k]=names.get(k)}l.stopNames={...l.stopNames};for(const i of lineStops(l)){const name=names.get(stopKey(l.path[i]));if(name&&(!l.stopNames[i]||catalog.get(stopKey(l.path[i]))?.name))l.stopNames[i]=name}}return count;}
function stopLayoutSignature(l){return 'shared-v3:'+lineStops(l).join(',')}
function positionIndices(path,positions){
 const out=[];let from=0;
 for(const p of positions){const k=stopKey(p);let i=from;while(i<path.length&&stopKey(path[i])!==k)i++;if(i===path.length)i=-1;
  if(i<0&&out.length&&stopKey(path[out.at(-1)])===k)i=out.at(-1);
  if(i<0)return null;out.push(i);from=Math.min(path.length,i+1)}
 return [...new Set([0,...out,path.length-1])].sort((a,b)=>a-b);
}
function sharedStopNames(l,oldNames,catalog){
 l.stopNames={};l.directionStopNames={};
 for(const v of currentDirections(l)||[])if(v)for(const p of v.stopPositions||v.stops||[]){const k=stopKey(p),name=catalog.get(k)?.name||oldNames.get(k);if(name)l.directionStopNames[k]=name}
 for(const i of l.stops){const k=stopKey(l.path[i]),name=catalog.get(k)?.name||oldNames.get(k);if(name){l.stopNames[i]=name;l.directionStopNames[k]=name}}
}
function normalizeBaseStopLayout(routes,catalog,keep=generationProtectedStops||new Set()){
 synchronizeStops(routes);
 const entries=routes.map(l=>({path:l.path,stops:lineStops(l).slice(),locked:!!l.manualDirections,excluded:new Set(l.excludedStops||[])}));
 const r=networkStopModel.unify(entries,catalog.catalogue,{keep,dist,accessCells:planningStopAccessCells()});
 routes.forEach((l,i)=>{if(entries[i].locked)return;const next=r.stops[i];if(next.join(',')!==entries[i].stops.join(',')){l.stops=next;delete l.sharedStopPlan;delete l.directionSource;delete l.directionVariants}});
 synchronizeStops(routes);return r;
}
// Normalize the actual driven paths, not the historic forward-stop list.
// Each direction is processed independently and only on its own road edges.
function normalizeDirectionalStopLayout(routes,catalog,{keep=generationProtectedStops||new Set()}={}){
 synchronizeStops(routes);const entries=[],owners=[],groups=[];
 for(const l of routes){
  const vs=currentDirections(l),expected=l.circular||l.oneWay?1:2;
  if(!vs||vs.length!==expected||vs.some(v=>!v?.path?.length))continue;
  const oldNames=new Map(Object.entries(l.directionStopNames||{}));for(const i of lineStops(l))if(l.stopNames?.[i])oldNames.set(stopKey(l.path[i]),l.stopNames[i]);
  const pending=[];
  for(const [d,v] of vs.entries()){
   const path=l.manualDirections?v.path:catalog.expand(v.path);
   const stops=positionIndices(path,v.stopPositions||v.stops||[]);
   if(!stops){pending.length=0;break}
   pending.push({entry:{path,stops,locked:!!l.manualDirections,excluded:new Set(l.excludedStops||[])},owner:{l,d,v,oldNames}});
  }
  for(const {entry,owner} of pending){entries.push(entry);owners.push(owner)}if(pending.length)groups.push({entries:pending.map(x=>x.entry),circular:!!l.circular});
 }
 // Consolidate close automatic termini before normalizing intermediate stops.
 // Only trim actual shared road vertices, in both directions together.
 const accessCells=planningStopAccessCells(),beforeTrim=new Set(entries.flatMap(e=>e.stops.map(i=>stopKey(e.path[i]))));
 const terminals=networkStopModel.mergeNearbyTerminals(groups,catalog.catalogue,{keep,dist,accessCells});let terminalAdded=0,terminalRemoved=0;
 for(const [i,e] of entries.entries()){const next=terminals.replacements.get(e);if(!next)continue;const oldKeys=new Set(e.stops.map(j=>stopKey(e.path[j]))),newKeys=new Set(next.stops.map(j=>stopKey(next.path[j])));terminalAdded+=[...newKeys].filter(k=>!oldKeys.has(k)).length;terminalRemoved+=[...oldKeys].filter(k=>!newKeys.has(k)).length;entries[i]=next}
 // Explicitly edited directions provide stop anchors but are not changed.
 // Existing OSM stops come first; synthetic points fill uncovered demand.
 const r=networkStopModel.unify(entries,catalog.catalogue,{keep,dist,accessCells});
 r.before=beforeTrim.size;r.added+=terminalAdded;r.removed+=terminalRemoved;r.terminalMerged=terminals.merged;
 const changed=new Set();
 for(const [i,e] of entries.entries()){
  if(e.locked)continue;
  const {l,d,v}=owners[i],indices=r.stops[i],positions=indices.map(j=>e.path[j]),km=[0];
  for(let j=1;j<e.path.length;j++)km.push(km.at(-1)+dist(e.path[j-1],e.path[j]));
  const next={...v,path:e.path,km:km.at(-1),stops:positions,stopPositions:positions,stopKm:indices.map(j=>km[j])};
  l.directionVariants[d]=next;
  if(d===0){l.path=e.path;l.km=next.km;l.stops=indices;delete l.waypoints}
  changed.add(l);
 }
 for(const l of changed){
  l.directionSource=JSON.stringify(l.path);
  sharedStopNames(l,owners.find(o=>o.l===l).oldNames,catalog.catalogue);
  l.sharedStopPlan='shared-v3:'+l.stops.join(',');
 }
 synchronizeStops(routes);return {...r,lines:changed.size,skipped:routes.length-changed.size};
}
// Keep access anchors when normalizing an existing network as part of the
// ordinary frequency recalculation; generation already collects its own.
function sharedProtectedStops(routes,features){
 const keep=new Set(generationProtectedStops||[]),existing=coverageStops(routes);
 const places=[...mandatory.map(v=>v.p),...Object.values(poiDiagnostics).filter(v=>v.position&&(v.workersDeclared>=50||v.studentsDeclared>=50||v.railAssigned>0||v.kind==='hospital')).map(v=>v.position)];
 for(const f of features){const t=f.properties?.tags||{};if(f.geometry?.type==='Point'&&['city','town','village','hamlet','suburb'].includes(t.place))places.push(center(f))}
 for(const p of places){let best=null,d=.75;for(const [k,q] of existing){const z=dist(p,q);if(z<d){best=k;d=z}}if(best)keep.add(best)}
 return keep;
}
function savedForwardStopsMatch(l,saved){
 if(!saved?.[0])return false;
 const selected=lineStops(l).map(i=>stopKey(l.path[i])).join(';');
 return [saved[0].stops,saved[0].stopPositions].some(v=>Array.isArray(v)&&v.map(stopKey).join(';')===selected);
}
async function planDirectionalGeometry(routes,{reference=false,shared=false,forceShared=false,sharedReport=null}={}){
 const features=await cachedNetworkFeatures();if(directionGraph?.features!==features)directionGraph=busGraph?.features===features?busGraph:demandRoadGraph(features,true,true);synchronizeStops(routes);let failed=0,needsShared=shared&&forceShared;
 for(let j=0;j<routes.length;j++){const l=routes[j],saved=currentDirections(l),expected=l.circular||l.oneWay?1:2;
 // A historical comparison uses the saved geometry where available, including
 // the old assignment fallback for incomplete directions. Do not repair or
 // overwrite a manually edited route merely to compute the reference.
 if(reference&&saved?.length===expected){if(!saved.every(Boolean))failed++;continue}
 if(saved?.length===expected&&saved.every(Boolean)&&l.sharedStopPlan===stopLayoutSignature(l))continue;
 if(!l.manualDirections)needsShared=true;
 // A complete, already routed direction can receive shared stops without
 // changing its driven road alignment. Re-route only when stops were edited
 // or a route's saved directions are missing/inconsistent.
 if(shared&&saved?.length===expected&&saved.every(Boolean)&&savedForwardStopsMatch(l,saved))continue;
 if(l.manualDirections){if(saved?.length===expected&&saved.every(Boolean))continue;if(reference){failed++;continue}throw Error('Niepełny zapis ręcznej trasy linii '+l.name+' – automatyczne nadpisanie zablokowane');}const indices=lineStops(l),points=indices.map(i=>l.path[i]);const variants=[];for(const seq of (l.circular||l.oneWay?[points]:[points,[...points].reverse()])){const path=[],stopKm=[0],stopPositions=[];let km=0,valid=true;for(let i=1;i<seq.length;i++){if(stopKey(seq[i-1])===stopKey(seq[i])){stopKm.push(km);stopPositions.push(stopPositions.at(-1)||seq[i]);continue;}const r=directionGraph.route(seq[i-1],seq[i]);if(!r?.path?.length||(path.length&&dist(path.at(-1),r.path[0])>.001)){valid=false;break}if(!path.length)stopPositions.push(r.path[0]);path.push(...(path.length?r.path.slice(1):r.path));km+=r.km;stopKm.push(km);stopPositions.push(r.path.at(-1))}variants.push(valid&&path.length>1?{path,km,stopKm,stops:seq,stopPositions}:null)}if(variants.length===2&&variants.every(Boolean)){for(let i=0;i<2;i++){if(variants[i].km>variants[1-i].km*1.5+2){variants[i]=directionGraph.recoverDirectionalStops(variants[i].stops,variants[i]);}}}l.directionVariants=variants;l.directionSource=JSON.stringify(l.path);if(variants.some(v=>!v))failed++;if(j%5===0)await netStage('Wyznaczanie kierunków jazdy: '+(j+1)+' / '+routes.length);}
 if(shared&&!reference&&needsShared){
  await netStage('Wspólne przystanki na tych samych ulicach · pierwszeństwo OSM');
  const catalog=stopCatalogue(features),keep=generationProtectedStops||sharedProtectedStops(routes,features),result=normalizeDirectionalStopLayout(routes,catalog,{keep});
  if(sharedReport){const {stops,...summary}=result;Object.assign(sharedReport,summary,{matchedOSM:catalog.matched,importedOSM:catalog.imported})}
  if((result.added||result.removed)&&!generationProtectedStops)await nameNetworkStops(routes);
 }
 return failed;
}
function currentDirections(l){return l.directionSource===JSON.stringify(l.path)&&Array.isArray(l.directionVariants)?l.directionVariants:null;}
function stopRelation(l){const name=i=>l.directionStopNames?.[stopKey(l.path[i])]||l.stopNames?.[i]||l.path[i].map(x=>x.toFixed(4)).join(', ');return l.circular?'Okrężna · '+name(0):[name(0),name(l.path.length-1)].join(' — ');}
let directionGraph=null;
function directionArrow(path,color,targetLayer=netLayer){const lengths=[0];for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+dist(path[i-1],path[i]));const total=lengths.at(-1),count=Math.min(40,Math.max(1,Math.ceil(total/2)));for(let j=0;j<count;j++){const target=total*(j+.5)/count;let i=1;while(i<lengths.length-1&&lengths[i]<target)i++;const a=path[i-1],b=path[i],t=(target-lengths[i-1])/Math.max(1e-9,lengths[i]-lengths[i]);const angle=Math.atan2(-(b[0]-a[0]),(b[1]-a[1])*Math.cos(a[0]*Math.PI/180))*180/Math.PI;const el=document.createElement('span');el.textContent='➤';el.style.cssText='display:block;color:'+color+';font:bold 18px sans-serif;text-shadow:0 0 3px white;transform:rotate('+angle+'deg)';L.marker([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])],{interactive:false,icon:L.divIcon({className:'direction-arrow',html:el,iconSize:[18,18],iconAnchor:[9,9]})}).addTo(targetLayer)}}
const exportSvg=make('button','Eksport sieci SVG');const exportBook=make('button','Eksport planu transportowego (PDF)');const exportFacebook=make('button','Eksport na Facebooka (PNG)');const filterBox=make('div');const filterLabel=document.createElement('label'),minDemand=document.createElement('input'),filterInfo=document.createElement('div');minDemand.type='range';minDemand.min=0;minDemand.max=0;minDemand.step=1;minDemand.value=0;minDemand.style.width='100%';filterLabel.append(document.createTextNode('Minimalna liczba podróży OD na dobę'),minDemand);filterBox.append(filterLabel,filterInfo);minDemand.oninput=()=>renderNet();const listDetails=make('details');const listSummary=document.createElement('summary');listSummary.textContent='Lista linii';const list=document.createElement('div');let lineMergeState=null;const lineMergeBox=document.createElement('div'),lineMergeMessage=document.createElement('p'),lineMergeCancel=document.createElement('button');lineMergeBox.hidden=true;lineMergeBox.style.cssText='padding:8px;background:#dbeafe;border:1px solid #60a5fa;border-radius:5px;margin:6px 0';lineMergeMessage.style.margin='0 0 6px';lineMergeMessage.setAttribute('role','status');lineMergeCancel.textContent='Anuluj łączenie';lineMergeBox.append(lineMergeMessage,lineMergeCancel);listDetails.append(listSummary,lineMergeBox,list);listDetails.open=localStorage.getItem('designer-line-list-open')==='1';const status=make('p');const show=make('input');show.type='checkbox';show.checked=true;make('span',' Pokaż sieć');
const netPane=map.createPane('busNetwork');netPane.style.zIndex='450';const labelPane=map.getPane('busNetworkLabels')||map.createPane('busNetworkLabels');labelPane.style.zIndex='680';labelPane.style.pointerEvents='none';netPane.style.pointerEvents='auto';let netLayer=L.layerGroup().addTo(map),netRenderer=null;const stopPane=map.createPane('busStops');stopPane.style.zIndex='690';stopPane.style.pointerEvents='auto';const stopLayer=L.layerGroup().addTo(map);layerControl.addOverlay(stopLayer,'Przystanki');const stopFilterLabel=document.createElement('label'),stopFilter=document.createElement('input'),stopFilterValue=document.createElement('span');stopFilter.type='range';stopFilter.min=0;stopFilter.max=0;stopFilter.step=1;stopFilter.value=0;stopFilter.disabled=true;stopFilterLabel.append('Podświetl przystanki poniżej ',stopFilterValue,stopFilter);panel.append(stopFilterLabel);let stopHighlightEntries=[],stopTotals=new Map();const stopCountLabel=document.createElement('span'),bulkRemove=document.createElement('button');bulkRemove.textContent='Usuń przystanki';bulkRemove.hidden=!canEdit;bulkRemove.disabled=true;panel.append(stopCountLabel,bulkRemove);function lowStops(){return [...stopTotals].filter(([k,v])=>v.known&&v.count<Number(stopFilter.value))}function refreshStopHighlight(){const threshold=Number(stopFilter.value);stopFilterValue.textContent=threshold+' osób/dobę';const low=lowStops(),eligible=low.filter(([k,v])=>!v.terminal);stopCountLabel.textContent='Przystanki: '+low.length+' · do usunięcia: '+eligible.length+' ';bulkRemove.disabled=!eligible.length;for(const {marker,count} of stopHighlightEntries){const el=marker.getElement()?.firstElementChild;if(el){const low=count!==null&&count<threshold;el.style.background=low?'#ef4444':'white';el.style.borderColor=low?'#991b1b':'#333';el.style.boxShadow=low?'0 0 0 4px #ef444466':'';}}}bulkRemove.onclick=()=>{if(!canEdit||generate.disabled||optimizingAll||activeEditor)return;const original=lines,items=lowStops().filter(([k,v])=>!v.terminal).sort((a,b)=>a[1].count-b[1].count);if(!items.length)return;const dialog=document.createElement('dialog'),heading=document.createElement('h3'),list=document.createElement('div'),confirmButton=document.createElement('button'),cancel=document.createElement('button');heading.textContent='Usuń przystanki ('+items.length+')';list.style.cssText='max-height:55vh;overflow:auto;min-width:280px';const selected=new Set(items.map(([k])=>k));const update=()=>{confirmButton.textContent='Potwierdź usunięcie ('+selected.size+')';confirmButton.disabled=!selected.size};for(const [k,v] of items){const row=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;row.style.display='block';row.append(check,' '+(v.name||'Przystanek '+k)+' · '+Math.round(v.count)+' os./dobę · linie: '+[...v.names].join(', '));check.onchange=()=>{if(check.checked)selected.add(k);else selected.delete(k);update()};list.append(row)}const note=document.createElement('p');note.textContent='Przystanki krańcowe są chronione. Usunięcie dotyczy wszystkich linii obsługujących wybrane przystanki.';cancel.textContent='Anuluj';cancel.onclick=()=>dialog.close();dialog.append(heading,note,list,confirmButton,cancel);dialog.onclose=()=>dialog.remove();confirmButton.onclick=async()=>{if(lines!==original||generate.disabled||optimizingAll||activeEditor){alert('Sieć zmieniła się. Otwórz listę ponownie.');dialog.close();return}confirmButton.disabled=cancel.disabled=true;generate.disabled=true;try{const next=lines.map(l=>{const keys=lineStops(l).map(i=>stopKey(l.path[i])).filter(k=>selected.has(k));const updated={...l};if(keys.length)updated.excludedStops=[...new Set([...(l.excludedStops||[]),...keys])];for(const f of ['stopCounts','dailyBoardings','hourly','peak','diag','loads'])delete updated[f];return updated});if(!await persistNetwork(next))return;lines=next;assignmentGeometryCache=null;optimizationBackup=null;undoOptimize.disabled=true;dialog.close();renderNet();status.textContent='Usunięto '+selected.size+' przystanków. Przelicz zapotrzebowanie.'}catch(e){alert(e.message)}finally{generate.disabled=false;cancel.disabled=false;update()}};update();document.body.append(dialog);dialog.showModal()};stopFilter.oninput=refreshStopHighlight;stopLayer.on('add',refreshStopHighlight);refreshStopHighlight();const netToggle=L.layerGroup();if(show.checked)netToggle.addTo(map);layerControl.addOverlay(netToggle,'Sieć autobusowa');netToggle.on('add remove',()=>{show.checked=map.hasLayer(netToggle);netPane.style.display=labelPane.style.display=show.checked?'':'none'});show.onchange=()=>show.checked?netToggle.addTo(map):netToggle.remove();show.hidden=true;if(show.parentElement?.tagName==='LABEL')show.parentElement.hidden=true;
const colors=['#2563eb','#dc2626','#15803d','#9333ea','#ea580c','#0891b2','#be185d','#4d7c0f','#4338ca','#92400e'];let lines=[];try{lines=JSON.parse(localStorage.getItem('designer-bus-network-v1')||'[]')}catch{}
let persistedNetwork=localStorage.getItem('designer-bus-network-v1');let serverRevision=0,serverReady=false,serverQueue=Promise.resolve(),serverFailed=false;const syncStatus=make('p','Sieć: wczytywanie z serwera…');let pendingNetworkSaves=0,failedSave=null,pendingNetworkReview=false;const retrySave=make('button','Ponów zapis'),backupSave=make('button','Pobierz niezapisaną sieć JSON');retrySave.hidden=backupSave.hidden=true;backupSave.onclick=()=>{if(!failedSave)return;const u=URL.createObjectURL(new Blob([failedSave.serialized],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='niezapisana-siec.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};retrySave.onclick=async()=>{if(!failedSave||pendingNetworkSaves||generate.disabled)return;const draft=failedSave;retrySave.disabled=true;serverFailed=false;try{if(await queueServerSave(draft.serialized,draft.published)){lines=JSON.parse(draft.serialized);persistedNetwork=draft.serialized;assignmentGeometryCache=null;optimizationBackup=null;renderNet()}}finally{retrySave.disabled=false}};window.addEventListener('beforeunload',e=>{if(pendingNetworkSaves||serverFailed||pendingNetworkReview){e.preventDefault();e.returnValue=''}});function queueServerSave(serialized,published=false,patch=null,append=null,{background=false}={}){pendingNetworkSaves++;serverQueue=serverQueue.then(async()=>{if(!serverReady||serverFailed)throw Error('Synchronizacja wstrzymana');syncStatus.textContent='Zapisywanie sieci na serwerze…';const session=await fetch('/session-status.php',{cache:'no-store',credentials:'same-origin'});if(!session.ok)throw Error('Nie można sprawdzić sesji: HTTP '+session.status);const fresh=await session.json();if(!fresh.logged_in||!fresh.csrf)throw Error('Sesja wygasła. Zaloguj się ponownie w drugiej karcie i ponów zapis');auth.csrf=fresh.csrf;const saveStarted=performance.now();const payload=append?JSON.stringify({revision:serverRevision,append}):patch?JSON.stringify({revision:serverRevision,patch}):'{"revision":'+JSON.stringify(serverRevision)+',"lines":'+serialized+',"published":'+JSON.stringify(published)+'}';const upload=await networkSaveTransport.post('/api/bus-network.php',payload,fresh.csrf);const r=upload.response;const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{const title=raw.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]||raw.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,200);throw Error('HTTP '+r.status+' '+r.statusText+' · '+(title||'Odpowiedź nie jest JSON')+' · rozmiar sieci: '+(new Blob([serialized]).size/1048576).toFixed(2)+' MiB'+(r.redirected?' · przekierowanie: '+r.url:''))}if(!r.ok)throw Error((data.error||'HTTP '+r.status)+' · JSON '+(upload.rawBytes/1048576).toFixed(1)+' MiB · wysłano '+(upload.bytes/1048576).toFixed(1)+' MiB');if(!Number.isInteger(data.revision)||data.revision!==serverRevision+1&&!(serverRevision===0&&data.revision===0&&serialized==='[]'))throw Error('Serwer nie potwierdził oczekiwanej wersji sieci');serverRevision=data.revision;failedSave=null;retrySave.hidden=backupSave.hidden=true;localStorage.removeItem('designer-bus-network-v1');syncStatus.textContent='Sieć zapisana na serwerze · wersja '+serverRevision+' · '+(append?append.length+' nowych linii':patch?Object.keys(patch).length+' zmienionych linii':'pełny zapis')+' · JSON '+(upload.rawBytes/1048576).toFixed(1)+' MiB → '+(upload.bytes/1048576).toFixed(1)+' MiB · zapis '+((performance.now()-saveStarted)/1000).toFixed(2)+' s';return true;}).catch(e=>{serverFailed=true;failedSave={serialized,published};retrySave.hidden=backupSave.hidden=false;syncStatus.textContent='Nie zapisano na serwerze: '+e.message+' — użyj Ponów zapis lub pobierz kopię JSON przed odświeżeniem.';if(!background)alert(syncStatus.textContent);return false}).finally(()=>pendingNetworkSaves--);return serverQueue}const publishNetwork=make('button','Opublikuj aktualną sieć');publishNetwork.onclick=()=>{if(canEdit&&serverReady&&!serverFailed&&confirm('Udostępnić aktualną sieć niezalogowanym użytkownikom?'))queueServerSave(JSON.stringify(lines),true)};if(!canEdit)publishNetwork.hidden=true;
function persistNetwork(next,{background=false}={}){requireEdit();synchronizeStops(next);for(const l of next){l.stops=lineStops(l).slice();if(l.manualDirections&&manualForwardStops(l)){const selected=new Set(l.stops.map(i=>stopKey(l.path[i])));l.excludedStops=(l.excludedStops||[]).filter(k=>!selected.has(k))}}if(!background&&(!serverReady||serverFailed))throw Error('Brak synchronizacji z serwerem. Odśwież stronę.');const serialized=JSON.stringify(next);persistedNetwork=serialized;if(background&&(!serverReady||serverFailed)){serverFailed=true;failedSave={serialized,published:false};retrySave.hidden=backupSave.hidden=false;syncStatus.textContent='Najnowszy wariant nie został zapisany na serwerze — użyj Ponów zapis lub pobierz kopię JSON przed odświeżeniem.';return Promise.resolve(false)}const patch=next!==lines&&next.length===lines.length&&serverRevision>0&&pendingNetworkSaves===0?Object.fromEntries(next.flatMap((l,i)=>l!==lines[i]?[[i,l]]:[])):null;const append=serverRevision>0&&pendingNetworkSaves===0&&next.length>lines.length&&lines.every((l,i)=>l===next[i])?next.slice(lines.length):null;return queueServerSave(serialized,false,patch&&Object.keys(patch).length?patch:null,append,{background}).then(ok=>{if(ok&&missedSnapshot!==lastSavedMissed&&matchesMissedSnapshot(missedSnapshot,next)){lastSavedMissed=missedSnapshot;saveMissedSnapshot(next)}return ok})}
function saveNet(){return persistNetwork(lines)}
const gapPane=map.createPane('coverageGaps');gapPane.style.zIndex='395';gapPane.style.pointerEvents='none';
const gapRenderer=L.canvas({pane:'coverageGaps'}),gapLayer=L.layerGroup().addTo(map);layerControl.addOverlay(gapLayer,'Dostępność przystankowa – budynki');
const gapInfo=make('p','Dostępność: oczekiwanie na dane budynków');let gapVersion=0,gapTimer,heatDrawVersion=0,recalcAssigning=false;
let coverageGraph=null,coverageFeatures=null,coverageBuildings=[],coverageDistances=null,coverageStopSignature='',coverageResults=null;
const accessLegend=L.control({position:'bottomright'});
accessLegend.onAdd=()=>{const el=L.DomUtil.create('div');el.style.cssText='background:white;color:#222;padding:8px 10px;border-radius:4px;box-shadow:0 1px 5px #0003;min-width:160px';el.innerHTML='<b>Dostępność przystankowa</b><div style="font-size:11px">Dojście po sieci pieszej, wejścia przybliżone</div><div style="height:12px;margin:6px 0;background:linear-gradient(to right,#dc2626,#eab308,#16a34a)"></div><div style="display:flex;justify-content:space-between"><span>0%</span><span>50%</span><span>100%</span></div>';return el};
accessLegend.addTo(map);
// Independent walking-access curve (metres, percent); stop spacing still uses accessModel().
const defaultWalkingCurve='0:100, 300:98, 500:80, 700:50, 900:30, 1200:0';
const legacyDefaultWalkingCurve='0:100, 300:100, 500:95, 700:80, 900:60, 1200:35, 1500:15, 2000:0';
const walkingCurve=document.createElement('textarea');walkingCurve.value=defaultWalkingCurve;walkingCurve.rows=3;walkingCurve.style.width='100%';walkingCurve.disabled=!canEdit;
const walkingChoicePenalty=document.createElement('input');walkingChoicePenalty.type='number';walkingChoicePenalty.min=0;walkingChoicePenalty.max=120;walkingChoicePenalty.step=5;walkingChoicePenalty.value=30;walkingChoicePenalty.disabled=!canEdit;
const directWalkLimit=document.createElement('input');directWalkLimit.type='number';directWalkLimit.min=0;directWalkLimit.max=30;directWalkLimit.step=1;directWalkLimit.value=15;directWalkLimit.disabled=!canEdit;
const directWalkMinutes=()=>{const v=Number(directWalkLimit.value);return directWalkLimit.value!==''&&Number.isFinite(v)&&v>=0&&v<=30?v:15};
const walkingChoiceWeight=()=>{const v=Number(walkingChoicePenalty.value);return walkingChoicePenalty.value!==''&&Number.isFinite(v)&&v>=0&&v<=120?v:30};
function parseWalkingCurve(value){
 const pairs=value.trim().split(/[,;\n]+/).map(s=>{const m=s.trim().match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/);return m?[Number(m[1]),Number(m[2])]:null});
 if(pairs.length<2||pairs.length>40||pairs.some((p,i)=>!p||p[0]>5000||p[1]>100||(i>0&&(!pairs[i-1]||p[0]<=pairs[i-1][0]||p[1]>pairs[i-1][1])))||pairs[0][0]!==0||pairs[0][1]!==100||pairs.at(-1)[1]!==0)return null;
 return pairs;
}
// Existing projects that still use the former default inherit the new default.
function restoredWalkingCurve(value){
 const points=parseWalkingCurve(value);
 return !points||JSON.stringify(points)===JSON.stringify(parseWalkingCurve(legacyDefaultWalkingCurve))?defaultWalkingCurve:value;
}
function walkingAccessModel(){
 const points=parseWalkingCurve(walkingCurve.value)||parseWalkingCurve(defaultWalkingCurve);
 const max=points.at(-1)[0]/1000;
 return {points,max,factor(d){const m=d*1000;if(m<=0)return 1;if(m>=points.at(-1)[0])return 0;for(let i=1;i<points.length;i++){const [x,y]=points[i], [a,b]=points[i-1];if(m<=x)return (b+(y-b)*(m-a)/(x-a))/100}return 0}};
}
function elevationSampler(grid){
 if(!grid)return ()=>null;
 let raw=grid.values;if(!raw){const decoded=atob(grid.data),bytes=new Uint8Array(decoded.length);for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);raw=new Float32Array(bytes.buffer)}
 return p=>{const x=(p[1]-grid.west)/grid.dx-.5,y=(grid.north-p[0])/grid.dy-.5,i=Math.floor(x),j=Math.floor(y);if(i<0||j<0||i+1>=grid.width||j+1>=grid.height)return null;
 const a=raw[j*grid.width+i],b=raw[j*grid.width+i+1],c=raw[(j+1)*grid.width+i],d=raw[(j+1)*grid.width+i+1];if([a,b,c,d].some(z=>!Number.isFinite(z)||z===grid.nodata))return null;
 const fx=x-i,fy=y-j;return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy};
}
function effectiveWalkDistance(d,a,b){return Number.isFinite(a)&&Number.isFinite(b)?d+Math.abs(a-b)*.006:d}
let walkingElevationPromise,walkingElevationVersion=null;
function loadWalkingElevation(){return walkingElevationPromise??=fetch('/api/walking-elevation.php',{cache:'no-cache'}).then(async r=>{if(r.status===404)return null;if(!r.ok)throw Error('NMT HTTP '+r.status);const {data,...grid}=await r.json();walkingElevationVersion=grid.version||null;const binary=atob(data),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return {...grid,values:new Float32Array(bytes.buffer)}}).catch(e=>{console.warn('NMT sieci pieszej:',e);return null})}
async function buildCoverageGraph(features,grid=null,isCurrent=()=>true){
 const graph=await walkingGraphModel.build(features,elevationSampler(grid),{tick:async()=>{if(generationTiming)await generationYield();else await new Promise(r=>setTimeout(r,0))},isCurrent});
 // One multi-source shortest-path search gives distance to the closest stop for every node.
 async function distances(stops,max,isCurrent=()=>true,snapMax=.075){
  const ds=new Float64Array(graph.size);ds.fill(Infinity);const heap=[];
  function push(v){let i=heap.length;heap.push(v);while(i){const j=(i-1)>>1;if(heap[j][0]<=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}
  function pop(){const t=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}return t}
  for(const p of stops){const start=graph.snap(p,snapMax);if(!start)continue;const [u,d]=start;if(d<=max&&d<ds[u]){ds[u]=d;push([d,u])}}
  let processed=0;while(heap.length){const [d,u]=pop();if(d!==ds[u])continue;for(let e=graph.head(u);e>=0;e=graph.next(e)){const v=graph.to(e),z=d+graph.weight(e);if(z<=max&&z<ds[v]){ds[v]=z;push([z,v])}}if(++processed%10000===0){if(generationTiming)await generationYield();else await new Promise(r=>setTimeout(r,0));if(!isCurrent())return null}}
  return ds;
 }
 return {...graph,distances};
}
// A building's representative point and bounds are derived from its real footprint.
// The largest outer ring supplies the centroid even for a multipolygon.
function coverageBuildingGeometry(f){
 const g=f.geometry;if(!g||!(f.properties?.categories?.includes('building')||(f.properties?.tags?.building&&f.properties.tags.building!=='no')))return null;
 const polygons=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
 let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity,bestArea=-1,point=null;
 for(const poly of polygons){const ring=poly[0];if(!ring?.length)continue;const [ox,oy]=ring[0];let area=0,cx=0,cy=0;
  for(let i=0;i<ring.length;i++){const [x,y]=ring[i],q=ring[(i+1)%ring.length];west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);const a=x-ox,b=y-oy,c=q[0]-ox,d=q[1]-oy,z=a*d-c*b;area+=z;cx+=(a+c)*z;cy+=(b+d)*z}
  if(Math.abs(area)>bestArea){bestArea=Math.abs(area);point=Math.abs(area)>1e-16?[oy+cy/(3*area),ox+cx/(3*area)]:[oy,ox]}
 }
 return point&&[...point,west,south,east,north].every(Number.isFinite)?{f,point,west,south,east,north}:null;
}
function coverageFactor(snap,distances,walking){return snap?walking.factor(distances[snap[0]]+snap[1]):0}
function coverageColor(a){
 // Red -> yellow -> green, using the same scale for every building.
 const colors=[[220,38,38],[234,179,8],[22,163,74]],i=a<.5?0:1,t=Math.max(0,Math.min(1,a*2-i));
 return 'rgb('+colors[i].map((c,j)=>Math.round(c+(colors[i+1][j]-c)*t)).join(',')+')';
}
async function paintBuildingCoverage(){
 const version=++heatDrawVersion,results=coverageResults;gapLayer.clearLayers();if(recalcAssigning||!results||!map.hasLayer(gapLayer))return;
 const bounds=map.getBounds().pad(.1),west=bounds.getWest(),east=bounds.getEast(),south=bounds.getSouth(),north=bounds.getNorth();
 let batch=[];const paint=()=>{if(!batch.length)return;L.geoJSON(batch,{pane:'coverageGaps',renderer:gapRenderer,interactive:false,style:f=>{const color=coverageColor(results.scores.get(f)||0);return {color,fillColor:color,weight:.6,opacity:.95,fillOpacity:.85}}}).addTo(gapLayer);batch=[]};
 for(const b of results.buildings){if(b.east<west||b.west>east||b.north<south||b.south>north)continue;batch.push(b.f);if(batch.length>=750){paint();await new Promise(r=>setTimeout(r,0));if(version!==heatDrawVersion||!map.hasLayer(gapLayer))return}}
 if(version===heatDrawVersion)paint();
}
gapLayer.on('add',()=>{accessLegend.addTo(map);paintBuildingCoverage()});
gapLayer.on('remove',()=>{heatDrawVersion++;gapLayer.clearLayers();accessLegend.remove()});
map.on('moveend',()=>{if(map.hasLayer(gapLayer)&&coverageResults)paintBuildingCoverage()});
function freeCoverageGraph(){coverageGraph=null;coverageFeatures=null;coverageBuildings=[];coverageDistances=null}
function releaseCoverageForAssignment(){clearTimeout(gapTimer);gapVersion++;heatDrawVersion++;gapLayer.clearLayers();coverageResults=null;freeCoverageGraph();gapInfo.textContent='Dostępność: przygotowanie przeliczenia sieci';}
function coverageStops(routes){
 const stops=new Map();for(const l of routes){const vs=currentDirections(l);const pts=vs?.every(Boolean)?vs.flatMap(v=>v.stopPositions||v.stops||[]):lineStops(l).map(i=>l.path[i]);for(const p of pts)stops.set(stopKey(p),p)}return stops;
}
// Stops with an actual offered course, including direction-specific sparse
// services. Geometry alone is not public-transport coverage.
function activeCoverageStops(routes){
 const stops=new Map();
 for(const l of routes){
  if(!(fleetCount(l)>0))continue;
  const vs=currentDirections(l),sparse=servicePeriodModel.sparse(l.servicePlan);
  if(vs?.every(Boolean)&&vs.length){
   for(const [d,v] of vs.entries()){
    if(sparse&&!l.servicePlan.departures[d]?.length)continue;
    for(const p of v.stopPositions||v.stops||[])stops.set(stopKey(p),p);
   }
  }else if(!sparse||servicePeriodModel.courses(l)>0)for(const i of lineStops(l)){const p=l.path[i];stops.set(stopKey(p),p)}
 }
 return stops;
}
async function calculateBuildingCoverage(routes,version){
 const homes=residentialHubs.filter(h=>h.n>0),walking=walkingAccessModel(),stops=coverageStops(routes),resultSignature=JSON.stringify([walking.points,[...stops.entries()].sort()]);
 if(coverageResults?.signature===resultSignature&&coverageResults.homes===residentialHubs){gapInfo.textContent=coverageResults.summary;return}
 const features=await cachedNetworkFeatures();if(version!==gapVersion)return;
 if(coverageFeatures!==features){
  const graph=await buildCoverageGraph(features,await loadWalkingElevation(),()=>version===gapVersion),buildings=[];if(version!==gapVersion)return;let i=0;
  for(const f of features){const b=coverageBuildingGeometry(f);if(b){b.snap=graph.snap(b.point,.15);buildings.push(b)}if(++i%10000===0){await new Promise(r=>setTimeout(r,0));if(version!==gapVersion)return}}
  coverageGraph=graph;coverageBuildings=buildings;coverageFeatures=features;coverageDistances=null;
 }
 const sig=JSON.stringify([walking.max,[...stops.keys()].sort()]);if(!coverageDistances||coverageStopSignature!==sig){gapInfo.textContent='Dostępność: najkrótsze dojścia do '+stops.size+' przystanków…';const ds=await coverageGraph.distances(stops.values(),walking.max,()=>version===gapVersion);if(!ds||version!==gapVersion)return;coverageDistances=ds;coverageStopSignature=sig}
 // Sample the facade only within the possible walking catchment of a stop.
 const stopBins=new Map(),cellSize=.5;for(const p of stops.values()){const key=Math.floor(p[0]*111/cellSize)+','+Math.floor(p[1]*70/cellSize);if(!stopBins.has(key))stopBins.set(key,[]);stopBins.get(key).push(p)}
 function nearStop(b,padding){for(let x=Math.floor((b.south*111-padding)/cellSize);x<=Math.floor((b.north*111+padding)/cellSize);x++)for(let y=Math.floor((b.west*70-padding)/cellSize);y<=Math.floor((b.east*70+padding)/cellSize);y++)for(const p of stopBins.get(x+','+y)||[]){if(Math.hypot(Math.max(b.south-p[0],0,p[0]-b.north)*111,Math.max(b.west-p[1],0,p[1]-b.east)*70)<=padding)return true}return false}
 const scores=new Map();let i=0,improved=0;for(const b of coverageBuildings){let a=coverageFactor(b.snap,coverageDistances,walking);if(a<.999&&nearStop(b,walking.max)){const best=walkingGraphModel.footprintFactor(b.f.geometry,coverageGraph,coverageDistances,walking,a);if(best>a+.001)improved++;a=best}scores.set(b.f,a);if(++i%1000===0){await new Promise(r=>setTimeout(r,0));if(version!==gapVersion)return}}
 let missing=0,total=0,weighted=0;for(const h of homes){const a=coverageFactor(coverageGraph.snap(h.p,.15),coverageDistances,walking);total+=h.n;weighted+=h.n*a;if(!a)missing+=h.n}
 if(version!==gapVersion)return;const summary='Dostępność: '+coverageBuildings.length.toLocaleString('pl-PL')+' budynków · '+improved.toLocaleString('pl-PL')+' z lepszym dojściem od obrysu'+(total?' · atrakcyjność dojścia: '+(100*weighted/total).toFixed(1)+'% · poza zasięgiem: '+Math.round(missing).toLocaleString('pl-PL')+' / '+Math.round(total).toLocaleString('pl-PL')+' mieszkańców':' · brak wczytanych danych o ludności');
 coverageResults={buildings:coverageBuildings,scores,signature:resultSignature,homes:residentialHubs,summary};gapInfo.textContent=summary;
}
function scheduleCoverage(){if(recalcAssigning)return;clearTimeout(gapTimer);const version=++gapVersion;heatDrawVersion++;gapLayer.clearLayers();gapInfo.textContent='Dostępność: obliczanie…';gapTimer=setTimeout(async()=>{try{await calculateBuildingCoverage(lines.slice(),version);if(version===gapVersion)paintBuildingCoverage()}catch(e){if(version===gapVersion)gapInfo.textContent='Błąd analizy dostępności: '+e.message}},150)}

let selectedRoute=null,terminalPlaces=null,terminalPlacesRequest=null;function appendStopRemoval(el,stop){if(!canEdit)return;const remove=document.createElement('button');remove.textContent='Usuń przystanek';el.append(remove);remove.onclick=async()=>{if(generate.disabled||activeEditor||optimizingAll)return;const choice=prompt('Usuń z wszystkich linii tego kierunku (wpisz *) lub podaj numer linii','*');if(choice===null)return;const entries=stop.entries.filter(e=>choice==='*'||String(e.line.name)===choice.trim());if(!entries.length)return;generate.disabled=true;map.closePopup();try{const affected=new Set(entries.map(e=>e.line));let done=0;const next=[];await netStage('Usuwanie przystanku',0,affected.size);for(const l of lines){const es=entries.filter(e=>e.line===l);if(!es.length){next.push(l);continue}await netStage('Usuwanie przystanku: '+l.name,++done,affected.size);const updated={...l,stops:lineStops(l).slice(),stopNames:{...l.stopNames},excludedStops:[...(l.excludedStops||[])]};const variants=currentDirections(l);if(variants?.every(Boolean)){updated.directionVariants=variants.map((v,d)=>{const pts=v.stopPositions||v.stops;const indices=new Set();for(const e of es.filter(e=>(e.direction||0)===d)){const k=stopKey(d===0?l.path[e.i]:pts[e.stopIndex]);for(let j=0;j<pts.length;j++)if(stopKey(pts[j])===k)indices.add(j)}if(indices.has(0)||indices.has(pts.length-1))throw Error('Nie można usunąć przystanku krańcowego bez zmiany trasy.');return {...v,stopPositions:pts.filter((_,j)=>!indices.has(j)),stops:(v.stops||pts).filter((_,j)=>!indices.has(j)),stopKm:v.stopKm.filter((_,j)=>!indices.has(j))}});updated.manualDirections=true;}for(const e of es.filter(e=>!e.direction)){if(e.i===0||e.i===l.path.length-1)throw Error('Nie można usunąć przystanku krańcowego bez zmiany trasy.');updated.stops=updated.stops.filter(i=>i!==e.i);delete updated.stopNames[e.i];updated.excludedStops.push(stopKey(l.path[e.i]));}updated.excludedStops=[...new Set(updated.excludedStops)];for(const f of ['stopCounts','directionResults','dailyBoardings','hourly','peak','diag','loads','buses','servicePlan'])delete updated[f];updated.demand=null;next.push(updated)}await netStage('Zapisywanie zmienionych linii');if(!await persistNetwork(next))throw Error('Serwer nie potwierdził zapisu');lines=next;assignmentGeometryCache=null;optimizationBackup=null;undoOptimize.disabled=true;await netStage('Odświeżanie mapy');renderNet();status.textContent='Usunięto przystanek. Przelicz zapotrzebowanie.'}catch(e){alert(e.message)}finally{generate.disabled=false;netProgress.hidden=netProgressText.hidden=true}};}
function stopDestination(e){const l=e.line,d=e.direction||0,v=currentDirections(l)?.[d],pts=v?.stopPositions||v?.stops||[],p=pts.at(-1)||(d?l.path[0]:l.path.at(-1)),k=p?stopKey(p):'',i=d?0:l.path.length-1;const name=l.directionStopNames?.[k]||((p&&stopKey(l.path[i])===k)?l.stopNames?.[i]:null)||'Kraniec bez nazwy';return (l.circular?'Obieg okrężny – ':'')+name;}
function bindStopDrag(marker,stop,p){if(canEdit){let pendingMove=false;marker.on('dragstart',()=>{map.closePopup();pendingMove=false});marker.on('dragend',()=>{if(generate.disabled||activeEditor||optimizingAll){marker.setLatLng(stopDisplayPosition(p,stop.heading));return}const pos=marker.getLatLng(),target=stopDisplayPosition([pos.lat,pos.lng],stop.heading,-9),box=document.createElement('div'),yes=document.createElement('button'),no=document.createElement('button');box.append('Przesunąć przystanek i wszystkie obsługujące go linie? ',yes,no);yes.textContent='Potwierdź';no.textContent='Anuluj';pendingMove=true;const popup=L.popup().setLatLng(pos).setContent(box);popup.on('remove',()=>{if(pendingMove){pendingMove=false;marker.setLatLng(stopDisplayPosition(p,stop.heading))}});no.onclick=()=>map.closePopup();yes.onclick=async()=>{if(generate.disabled||activeEditor||optimizingAll){map.closePopup();return}pendingMove=false;map.closePopup();generate.disabled=true;try{if(!busGraph){const r=await fetch('/api/walbrzych.php');if(!r.ok)throw Error('HTTP '+r.status);busGraph=demandRoadGraph((await r.json()).features,true,true)}const next=[];const changed=[];for(const l of lines){const oldStops=lineStops(l),v=currentDirections(l),affected=stop.entries.some(e=>e.line===l);if(!affected){next.push(l);continue}await netStage('Przesuwanie przystanku: '+l.name);const updated={...l,demand:null};if(v?.every(Boolean)){const variants=[];for(const [direction,x] of v.entries()){const entries=stop.entries.filter(e=>e.line===l&&e.direction===direction);if(!entries.length){variants.push(x);continue}const pts=(x.stopPositions||x.stops).slice(),indices=[];let from=0;for(const p of pts){const i=x.path.findIndex((q,j)=>j>=from&&stopKey(q)===stopKey(p));if(i<0)throw Error('Nie można dopasować przystanków linii '+l.name);indices.push(i);from=i}const moving=new Set();if(direction===1){for(const e of entries)moving.add(e.stopIndex)}else{const selected=new Set(entries.map(e=>e.i));const records=indices.map((i,j)=>({i,p:pts[j],move:false}));for(const oi of oldStops){const p=l.path[oi];let best=-1,dd=Infinity;for(let i=0;i<x.path.length;i++){const z=dist(p,x.path[i]);if(z<dd){dd=z;best=i}}if(best<0||dd>.15){if(selected.has(oi))throw Error('Przystanek linii '+l.name+' leży poza przebiegiem kierunkowym');continue}let rec=records.find(r=>r.i===best);if(!rec){rec={i:best,p:x.path[best],move:false};records.push(rec)}if(selected.has(oi))rec.move=true}records.sort((a,b)=>a.i-b.i);pts.splice(0,pts.length,...records.map(r=>r.p));indices.splice(0,indices.length,...records.map(r=>r.i));records.forEach((r,j)=>{if(r.move)moving.add(j)})}const path=[],stopPositions=[],stopKm=[0];let km=0;for(let j=1;j<pts.length;j++){const moveA=moving.has(j-1),moveB=moving.has(j);const seg=moveA||moveB?busGraph.routeManual(moveA?target:pts[j-1],moveB?target:pts[j]):{path:x.path.slice(indices[j-1],indices[j]+1)};if(!seg?.path?.length)throw Error('Brak połączenia '+l.name);if(path.length&&stopKey(path.at(-1))!==stopKey(seg.path[0]))throw Error('Niespójna trasa '+l.name);if(!path.length)stopPositions.push(seg.path[0]);path.push(...(path.length?seg.path.slice(1):seg.path));km+=seg.path.slice(1).reduce((n,p,i)=>n+dist(seg.path[i],p),0);stopKm.push(km);stopPositions.push(seg.path.at(-1))}updated.directionStopNames={...updated.directionStopNames};for(const j of moving){const name=l.directionStopNames?.[stopKey(pts[j])]||l.stopNames?.[entries.find(e=>e.i!=null)?.i];if(name)updated.directionStopNames[stopKey(stopPositions[j])]=name}variants.push({...x,path,km,stopKm,stopPositions,stops:stopPositions})}const f=variants[0];updated.path=f.path;updated.km=f.km;updated.directionVariants=variants;updated.directionSource=JSON.stringify(f.path);updated.manualDirections=true;updated.stops=[];updated.stopNames={};let from=0;for(const [j,p] of f.stopPositions.entries()){const i=f.path.findIndex((q,n)=>n>=from&&stopKey(q)===stopKey(p));if(i<0)continue;from=i;updated.stops.push(i);const name=updated.directionStopNames?.[stopKey(p)]||l.directionStopNames?.[stopKey(p)]||l.stopNames?.[oldStops.find(n=>stopKey(l.path[n])===stopKey(p))];if(name)updated.stopNames[i]=name}updated.stops=[...new Set(updated.stops)];updated.waypoints=f.stopPositions}else{throw Error('Najpierw wyznacz pełne przebiegi linii '+l.name)}for(const field of ['stopCounts','directionResults','dailyBoardings','hourly','peak','buses','diag','loads','servicePlan'])delete updated[field];next.push(updated);changed.push(updated)}await netStage('Zapisywanie zmienionych linii');if(!await persistNetwork(next))throw Error('Serwer nie potwierdził zapisu');lines=next;assignmentGeometryCache=null;optimizationBackup=null;undoOptimize.disabled=true;renderNet();status.textContent='Przesunięto przystanek. Przelicz zapotrzebowanie.'}catch(err){marker.setLatLng(stopDisplayPosition(p,stop.heading));alert(err.message);status.textContent=err.message}finally{generate.disabled=false;netProgress.hidden=netProgressText.hidden=true}};popup.openOn(map)})}}
function stopDisplayPosition(p,heading,pixels=9){if(heading<0)return p;const angle=heading*Math.PI/4,q=map.latLngToLayerPoint(p),v=map.layerPointToLatLng(q.add(L.point(pixels*Math.cos(angle),pixels*Math.sin(angle))));return [v.lat,v.lng];}
function stopHeading(path,i){const p=path[i];if(!p)return -1;let a=i,b=i;while(a>0&&dist(path[a],p)<.025)a--;while(b<path.length-1&&dist(path[b],p)<.025)b++;const x=(path[b][1]-path[a][1])*70,y=(path[b][0]-path[a][0])*111;return (Math.round(Math.atan2(x,y)*4/Math.PI)+8)%8;}
function nearbyStopGroup(groups,p,heading){let best=null,d=networkStopModel.MERGE_RADIUS_KM+1e-8;for(const stop of groups.values()){const delta=Math.abs(stop.heading-heading);if(heading<0||stop.heading<0||Math.min(delta,8-delta)>1)continue;const z=dist(stop.p,p);if(z<=d){best=stop;d=z}}return best;}
let refreshStopOffsets=null;
function stopEntryPosition(e){const v=currentDirections(e.line)?.[e.direction||0];return e.direction===1?(v?.stopPositions||v?.stops||[])[e.stopIndex]:e.line.path[e.i]}
function stopEntryCounts(e){const l=e.line,d=e.direction||0;if(l.demand===null&&!Number.isFinite(l.dailyBoardings))return null;const result=l.directionResults?.[d],v=currentDirections(l)?.[d];if(result&&v){const p=stopEntryPosition(e);if(!p)return null;let i=-1;if(d===1){const pts=v.stopPositions||v.stops;let from=0;for(let j=0;j<=e.stopIndex;j++){i=v.path.findIndex((q,k)=>k>=from&&stopKey(q)===stopKey(pts[j]));if(i<0)return null;from=i}}else{i=v.path.findIndex(q=>stopKey(q)===stopKey(p))}return i<0?null:result.stopCounts?.[i]||[0,0]}return d===0&&!l.directionResults&&l.stopCounts?l.stopCounts[e.i]||[0,0]:null}
function appendStopCounts(el,stop){let a=0,b=0,known=true;for(const e of stop.entries){const v=stopEntryCounts(e);if(!v){known=false;continue}a+=v[0]||0;b+=v[1]||0}const counts=document.createElement('div');counts.textContent=known?'Wsiada: '+Math.round(a)+' / dobę · wysiada: '+Math.round(b)+' / dobę':'Potoki: przelicz sieć';el.append(counts)}
function stopEntryName(e){const p=stopEntryPosition(e);return (p&&e.line.directionStopNames?.[stopKey(p)])||e.line.stopNames?.[e.i]}
async function renameGroupedStop(stop,btn){if(generate.disabled||activeEditor||optimizingAll)return;const name=prompt('Nazwa przystanku',stop.entries.map(stopEntryName).find(Boolean)||'')?.trim();if(!name)return;btn.disabled=true;generate.disabled=true;try{const next=lines.map(l=>{const es=stop.entries.filter(e=>e.line===l);if(!es.length)return l;const stopNames={...l.stopNames},directionStopNames={...l.directionStopNames};for(const e of es){const p=stopEntryPosition(e);if(!p)throw Error('Nie znaleziono przystanku linii '+l.name);directionStopNames[stopKey(p)]=name;if(e.direction!==1&&e.i!=null)stopNames[e.i]=name;}return {...l,stopNames,directionStopNames}});if(!await persistNetwork(next))throw Error('Serwer nie potwierdził zapisu nazwy');lines=next;map.closePopup();renderNet();status.textContent='Zapisano nazwę przystanku: '+name}catch(e){alert(e.message)}finally{btn.disabled=false;generate.disabled=false}}
function renderNet(){if(lineMergeState&&!lines.includes(lineMergeState.first))clearLineMerge();if(refreshStopOffsets)map.off('zoomend',refreshStopOffsets);synchronizeStops(lines);scheduleCoverage();const fleet=summarizeFleet(lines);fleetSummary.textContent='Tabor (szac.): '+fleet.totalBuses+' łącznie · '+Object.values(fleet.byType).filter(g=>g.lines||g.capacity!==null).map(g=>g.label+': '+g.buses+' poj. / '+g.lines+' linii').join(' · ');selectedRoute=null;map.closePopup();stopHighlightEntries=[];stopLayer.clearLayers();netLayer.clearLayers();netLayer.remove();if(netRenderer)netRenderer.remove();netRenderer=L.svg({pane:'busNetwork'});netLayer=L.layerGroup().addTo(map);list.replaceChildren();const terminals=new Map(),sharedStops=new Map(),lineVisuals=new Map();let hoveredLine=null;const focusVisuals=()=>{const focus=selectedRoute?.line||hoveredLine;for(const [l,v] of lineVisuals){const active=l===focus,dim=focus&&!active;v.route.eachLayer(p=>p.setStyle({weight:active?(p._normalWeight===6?12:5):p._normalWeight,opacity:dim?.22:active?1:.85}));for(const m of v.markers)m.setOpacity(dim?.25:1)}for(const stop of sharedStops.values())stop.marker?.setOpacity(focus&&!stop.entries.some(e=>e.line===focus)?.25:1)};refreshStopOffsets=()=>{for(const stop of sharedStops.values())stop.marker?.setLatLng(stopDisplayPosition(stop.p,stop.heading))};map.on('zoomend',refreshStopOffsets);const stopLineSelectors=new Map();const demandValue=l=>Math.max(0,Math.floor(Number(l.demand)||0));const maximum=lines.reduce((m,l)=>Math.max(m,demandValue(l)),0);const threshold=Math.min(maximum,Number(minDemand.value)||0);minDemand.max=maximum;minDemand.value=threshold;minDemand.disabled=maximum===0||!!lineMergeState;const visible=lines.filter(l=>lineMergeState||demandValue(l)>=threshold).sort((a,b)=>String(a.name).localeCompare(String(b.name),'pl',{numeric:true}));listSummary.textContent='Lista linii ('+visible.length+' / '+lines.length+')';filterInfo.textContent='Minimum: '+threshold+' / '+maximum+' podr./dobę OD · widoczne '+visible.length+' z '+lines.length+' linii · Do przebudowy (czerwone): '+lines.filter(violatesMatomi).length+' · Częstotliwość socjalna: '+lines.filter(l=>matomiStatus(l).social).length;if(lineMergeState)filterInfo.textContent='Tryb łączenia: widoczne wszystkie linie';for(const line of visible){const matomi=matomiStatus(line),warning=matomi.warning,displayColor=warning?'#dc2626':line.color;const variants=currentDirections(line),displayPath=variants?(variants[0]?.path||variants[1]?.path||[]):line.path;const paths=variants?variants.filter(Boolean).map(v=>v.path):line.circular||line.oneWay?[displayPath]:[displayPath,[...displayPath].reverse()];const edgeKey=(a,b)=>a.join(',')+'|'+b.join(',');const edges=new Set(paths.flatMap(p=>p.slice(1).map((q,i)=>edgeKey(p[i],q))));const drawn=new Set(),pieces=[];for(const p of paths){let run=[],both=null;const flush=()=>{if(run.length>1){pieces.push({path:run,both});}run=[]};for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],k=edgeKey(a,b),rev=edgeKey(b,a),shared=edges.has(rev);if(drawn.has(k)||(shared&&drawn.has(rev))){flush();both=null;continue}drawn.add(k);if(both!==shared){flush();both=shared}if(!run.length)run.push(a);run.push(b)}flush()}const route=L.featureGroup().addTo(netLayer),arrows=L.layerGroup().addTo(netLayer);for(const piece of pieces){const weight=piece.both?6:2;const layer=L.polyline(piece.path,{renderer:netRenderer,pane:'busNetwork',color:displayColor,weight,dashArray:null,opacity:.85,interactive:true}).addTo(route);layer._normalWeight=weight;if(!piece.both)directionArrow(piece.path,displayColor,arrows)}const reverseRoute=null;const hit=L.polyline(paths,{renderer:netRenderer,pane:'busNetwork',color:line.color,weight:15,opacity:0,interactive:true,bubblingMouseEvents:true}).addTo(netLayer);
for(const i of lineStops(line)){const p=line.path[i],k=stopKey(p),heading=stopHeading(line.path,i),groupKey=k+':'+heading;let stop=nearbyStopGroup(sharedStops,p,heading);if(!stop){stop={p,heading,entries:[]};sharedStops.set(groupKey,stop);const marker=L.marker(stopDisplayPosition(p,heading),{pane:'busStops',draggable:canEdit,icon:L.divIcon({className:'bus-stop-icon',html:'<span style="display:block;width:12px;height:12px;border:2px solid #333;border-radius:50%;background:white;cursor:pointer;box-sizing:border-box"></span>',iconSize:[12,12],iconAnchor:[6,6]}),interactive:true,bubblingMouseEvents:false}).addTo(stopLayer);const info=()=>{const el=document.createElement('div');const title=document.createElement('strong');title.textContent=stop.entries.map(stopEntryName).find(Boolean)||'Przystanek '+k;el.append(title);let a=0,b=0,known=true;const displayed=new Set();for(const e of stop.entries){const service=JSON.stringify([e.line.name,stopDestination(e),e.line.interval]);const duplicate=displayed.has(service);displayed.add(service);const row=document.createElement('div');const link=document.createElement('a');link.href='#';link.textContent=e.line.name;link.style.fontWeight='bold';link.onclick=event=>{event.preventDefault();L.DomEvent.stopPropagation(event);marker.closeTooltip();const selectLine=stopLineSelectors.get(e.line);if(selectLine)selectLine(p)};row.append(link,' – '+stopDestination(e)+' · '+servicePeriodModel.label(e.line));if(!duplicate)el.append(row);}appendStopCounts(el,stop);return el};marker.on('add',()=>{const el=marker.getElement();if(el){el.style.pointerEvents='all';el.style.cursor='pointer'}});const stopElement=marker.getElement();if(stopElement){stopElement.style.pointerEvents='all';stopElement.style.cursor='pointer'}stop.marker=marker;bindStopDrag(marker,stop,p);marker.on('add',refreshStopHighlight);marker.bindTooltip(info);marker.on('click',()=>{const el=info(),btn=document.createElement('button');btn.textContent='Zmień nazwę';btn.onclick=()=>renameGroupedStop(stop,btn);if(canEdit){el.append(btn);appendStopRemoval(el,stop);const move=document.createElement('span');move.textContent=' Przeciągnij znacznik, aby zmienić położenie.';el.append(move);}L.popup().setLatLng(p).setContent(el).openOn(map)})}stop.entries.push({line,i,direction:0})}for(const [j,p] of (variants?.[1]?.stopPositions||variants?.[1]?.stops||[]).entries()){const k=stopKey(p);const x=variants[1],idx=x.path.findIndex(q=>stopKey(q)===k),heading=stopHeading(x.path,idx),groupKey=k+':'+heading;let stop=nearbyStopGroup(sharedStops,p,heading);if(!stop){stop={p,heading,entries:[]};sharedStops.set(groupKey,stop);const marker=L.marker(stopDisplayPosition(p,heading),{pane:'busStops',draggable:canEdit,icon:L.divIcon({className:'bus-stop-icon',html:'<span style="display:block;width:12px;height:12px;border:2px solid #333;border-radius:50%;background:#333;box-sizing:border-box"></span>',iconSize:[12,12],iconAnchor:[6,6]}),bubblingMouseEvents:false}).addTo(stopLayer);stop.marker=marker;bindStopDrag(marker,stop,p);const info=()=>{const el=document.createElement('div');const title=document.createElement('strong');title.textContent=stop.entries.map(stopEntryName).find(Boolean)||'Przystanek '+k;el.append(title);const displayed=new Set();for(const e of stop.entries){const service=JSON.stringify([e.line.name,stopDestination(e),e.line.interval]);const duplicate=displayed.has(service);displayed.add(service);const row=document.createElement('div'),link=document.createElement('a');link.href='#';link.textContent=e.line.name;link.onclick=event=>{event.preventDefault();L.DomEvent.stopPropagation(event);stopLineSelectors.get(e.line)?.(p,true)};row.append(link,' – '+stopDestination(e)+' · '+servicePeriodModel.label(e.line));if(!duplicate)el.append(row)}appendStopCounts(el,stop);return el};marker.bindTooltip(info);marker.on('click',()=>{const el=info();if(canEdit){const btn=document.createElement('button');btn.textContent='Zmień nazwę';btn.onclick=()=>renameGroupedStop(stop,btn);el.append(btn)}appendStopRemoval(el,stop);L.popup().setLatLng(p).setContent(el).openOn(map)})}stop.entries.push({line,i:null,direction:1,stopIndex:j})}const labels=[];const lengths=[0];for(let i=1;i<displayPath.length;i++)lengths.push(lengths[i-1]+dist(displayPath[i-1],displayPath[i]));const total=lengths.at(-1),num=displayPath.length<2?0:Math.max(1,Math.ceil(total/4));for(let k=0;k<num;k++){const target=total*(k+.5)/num;let i=1;while(i<lengths.length-1&&lengths[i]<target)i++;const a=displayPath[i-1],b=displayPath[i],t=(target-lengths[i-1])/Math.max(1e-9,lengths[i]-lengths[i-1]);const el=document.createElement('span');el.textContent=line.name;el.style.cssText='display:inline-block;background:'+displayColor+';color:white;border:2px solid white;border-radius:5px;padding:1px 5px;font:bold 12px sans-serif;white-space:nowrap;box-shadow:0 1px 4px #0006;transform:translate(-50%,-50%)';const marker=L.marker([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],{pane:'busNetworkLabels',icon:L.divIcon({className:'bus-line-number',html:el,iconSize:[0,0]}),interactive:true,bubblingMouseEvents:true}).addTo(netLayer);labels.push(marker)}
lineVisuals.set(line,{route,markers:[...labels,...arrows.getLayers()]});const highlight=()=>{hoveredLine=line;focusVisuals();route.bringToFront();hit.bringToFront();row.style.background='#94a3b833'};const reset=()=>{if(hoveredLine===line)hoveredLine=null;focusVisuals();if(selectedRoute?.line!==line)row.style.background=''};const zoomToLine=()=>{const previous=selectedRoute;selectedRoute={line,reset,pinned:true};if(previous&&previous.line!==line)previous.reset();map.closePopup();highlight();map.fitBounds(L.latLngBounds(paths.flat()),{padding:[35,35],maxZoom:17});focusVisuals()};const select=async p=>{if(lineMergeState){await chooseLineMerge(line);return}const previous=selectedRoute;selectedRoute={line,reset};if(previous&&previous.line!==line)previous.reset();highlight();const content=document.createElement('div'),heading=document.createElement('strong'),relation=document.createElement('div'),freqText=document.createElement('div');heading.textContent='Linia '+line.name;relation.textContent='Ustalanie nazw krańców…';freqText.textContent='Częstotliwość: '+servicePeriodModel.label(line)+(servicePeriodModel.sparse(line.servicePlan)?' · '+servicePeriodModel.departureLabel(line):servicePeriodModel.valid(line.servicePlan)?' (max/min)':'');freqText.style.fontWeight='bold';if(servicePeriodModel.valid(line.servicePlan)){const hs=servicePeriodModel.peakHours(line);if(hs.length)freqText.append(' · wzmocnienie: '+servicePeriodModel.hourRanges(hs));}const lengthText=document.createElement('div');lengthText.textContent='Długość: '+line.km.toFixed(1)+' km';const fleetText=document.createElement('div');fleetText.textContent='Potrzebne pojazdy: '+fleetCount(line)+' (szac.)'+(fleetTypes[line.vehicleType]?' · '+fleetTypes[line.vehicleType].label+' ('+fleetTypes[line.vehicleType].capacity+' os.)':'');const demandText=document.createElement('div');demandText.style.marginTop='8px';const demandHeading=document.createElement('strong');demandHeading.textContent='Szacowane zapotrzebowanie';demandText.append(demandHeading);const addStat=t=>{const el=document.createElement('div');el.textContent=t;demandText.append(el)};const fmt=n=>Math.round(n).toLocaleString('pl-PL');if(line.tailOptimization)addStat((line.tailOptimization.role==='core'?'Skrócona linia główna':line.tailOptimization.role==='extended'?'Rzadsze kursy wydłużone':'Dowóz minibusowy')+' · źródło: '+line.tailOptimization.source+' · kraniec: '+line.tailOptimization.terminal);addStat('Pasażerowie dziennie: '+(Number.isFinite(line.dailyBoardings)?fmt(line.dailyBoardings):'przelicz częstotliwości'));addStat('Szczyt: '+(Number.isFinite(line.peak)?fmt(line.peak)+' os./h/kier.':'brak danych'));const hourly=line.hourly;if(Array.isArray(hourly)&&hourly.length===24&&Math.max(...hourly)>0){const max=Math.max(...hourly),hours=hourly.map((v,i)=>v===max?String(i).padStart(2,'0')+':00–'+String(i+1).padStart(2,'0')+':00':null).filter(Boolean);addStat('Godziny szczytu: '+hours.join(', '))}else addStat('Godziny szczytu: '+(Array.isArray(hourly)?'brak obciążenia':'brak danych'));const editLink=document.createElement('a');editLink.href='#';editLink.textContent='Zmień trasę';editLink.style.cssText='display:inline-block;margin-top:8px;text-decoration:underline;cursor:pointer';editLink.onclick=e=>{e.preventDefault();L.DomEvent.stopPropagation(e);map.closePopup();edit.click()};const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:8px';editLink.style.marginTop='0';const zoomLink=document.createElement('a');zoomLink.href='#';zoomLink.textContent='Powiększ do linii';zoomLink.onclick=e=>{e.preventDefault();L.DomEvent.stopPropagation(e);zoomToLine()};const deleteLink=document.createElement('a');deleteLink.href='#';deleteLink.textContent='Usuń linię';deleteLink.style.color='#b91c1c';deleteLink.onclick=e=>{e.preventDefault();L.DomEvent.stopPropagation(e);del.click()};const analysisLink=document.createElement('a');analysisLink.href='#';analysisLink.textContent='Analiza źródeł potoku';analysisLink.onclick=e=>{e.preventDefault();L.DomEvent.stopPropagation(e);showLineDiagnostics(line)};if(canEdit){const mergeLink=document.createElement('a');mergeLink.href='#';mergeLink.textContent='Połącz z linią';mergeLink.onclick=e=>{e.preventDefault();L.DomEvent.stopPropagation(e);beginLineMerge(line)};actions.append(mergeLink,editLink,deleteLink);}const svgLink=document.createElement('a');svgLink.href='#';svgLink.textContent='Eksport SVG';svgLink.onclick=async e=>{e.preventDefault();L.DomEvent.stopPropagation(e);svgLink.textContent='Eksportowanie…';try{await exportSingleLineSvg(line,relation.textContent)}catch(err){alert('Błąd eksportu SVG: '+err.message)}finally{svgLink.textContent='Eksport SVG'}};actions.append(zoomLink,analysisLink,svgLink);content.append(heading,relation,freqText,lengthText,fleetText,demandText);if(canEdit){const fields=document.createElement('div');for(const [label,input] of [['Numer',name],['Kolor',col],['Takt / kursy',freq],['Tabor',vehicle]]){const field=document.createElement('label');field.style.cssText='display:flex;justify-content:space-between;gap:8px;margin:4px 0';field.append(label,input);fields.append(field)}const type=document.createElement('select');for(const [v,t] of [['both','Dwukierunkowa'],['forward','Jednokierunkowa'],['reverse','Jednokierunkowa – odwróć'],['loop','Okrężna'],['loopReverse','Okrężna – odwróć']]){const o=document.createElement('option');o.value=v;o.textContent=t;type.append(o)}type.value=line.circular?'loop':line.oneWay?'forward':'both';const typeLabel=document.createElement('label');typeLabel.style.cssText='display:flex;justify-content:space-between;gap:8px;margin:4px 0';typeLabel.append('Typ linii',type);fields.append(typeLabel);type.onchange=async()=>{const v=type.value;if(generate.disabled||activeEditor||optimizingAll){type.value=line.circular?'loop':line.oneWay?'forward':'both';return}type.disabled=true;generate.disabled=true;try{await netStage('Zmiana typu linii '+line.name+'…');directionGraph??=demandRoadGraph(await cachedNetworkFeatures(),true,true);const oldNames=new Map(lineStops(line).map(i=>[stopKey(line.path[i]),line.stopNames?.[i]]));const pts=lineStops(line).map(i=>line.path[i]);if(line.circular&&stopKey(pts[0])===stopKey(pts.at(-1)))pts.pop();if(v==='reverse'||v==='loopReverse')pts.reverse();if(v.startsWith('loop'))pts.push(pts[0]);const path=[],stops=[0];let km=0;for(let i=1;i<pts.length;i++){await netStage('Przeliczanie linii '+line.name,i,pts.length-1);const r=directionGraph.routeManual(pts[i-1],pts[i]);if(!r?.path?.length)throw Error('Brak legalnego przebiegu');path.push(...(path.length?r.path.slice(1):r.path));km+=r.km;stops.push(path.length-1)}const updated={...line,path,stops,km,circular:v.startsWith('loop'),oneWay:v==='forward'||v==='reverse',manualDirections:false};for(const k of ['directionVariants','directionSource','stopCounts','diag','loads','dailyBoardings','peak','hourly','servicePlan'])delete updated[k];const next=lines.map(l=>l===line?updated:l);updated.stopNames={};for(let j=0;j<stops.length;j++){const name=oldNames.get(stopKey(pts[j]));if(name)updated.stopNames[stops[j]]=name}await netStage('Wyznaczanie kierunków linii '+line.name);await planDirectionalGeometry([updated]);if(!currentDirections(updated)?.every(Boolean))throw Error('Brak pełnego przebiegu');await netStage('Zapisywanie linii '+line.name);await persistNetwork(next);lines=next;assignmentGeometryCache=null;renderNet();status.textContent='Zmieniono typ linii. Przelicz zapotrzebowanie.'}catch(e){alert(e.message);type.value=line.circular?'loop':line.oneWay?'forward':'both'}finally{type.disabled=false;generate.disabled=false;netProgress.hidden=netProgressText.hidden=true}};content.append(fields)}if(matomi.violation){const w=document.createElement('div');w.style.cssText='color:'+(matomi.social?'#475569':'#b91c1c')+';font-weight:bold;margin-top:8px';w.textContent=(matomi.social?'Linia kursuje z częstotliwością socjalną':'Wymaga przebudowy – prawo Matomiego')+': '+servicePeriodModel.label(line)+', dojście między krańcami ok. '+Math.round(matomi.walk)+' min (szac.)';content.append(w)}content.append(actions);const popup=L.popup().setLatLng(p).setContent(content);popup.on('remove',()=>{if(selectedRoute?.popup===popup&&!selectedRoute.pinned){selectedRoute=null;if(hoveredLine===line)hoveredLine=null;reset()}});selectedRoute.popup=popup;popup.openOn(map);relation.textContent=stopRelation(line)};for(const marker of labels)marker.on('click',e=>select(e.latlng));hit.on('click',e=>select(e.latlng));if(reverseRoute)reverseRoute.on('click',e=>select(e.latlng));for(const item of [route,hit,...(reverseRoute?[reverseRoute]:[]),...labels]){item.on('mouseover',highlight);item.on('mouseout',reset)};const tip=document.createElement('span');tip.textContent='Linia '+line.name+' · '+line.km.toFixed(1)+' km · '+servicePeriodModel.label(line);hit.bindTooltip(tip,{sticky:true});for(const p of [line.path[0],line.path.at(-1)]){L.circleMarker(p,{renderer:netRenderer,pane:'busNetwork',radius:5,color:line.color,fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(netLayer);const k=p.map(v=>v.toFixed(5)).join(',');if(!terminals.has(k))terminals.set(k,{p,items:new Map()});terminals.get(k).items.set(line.name,{line,highlight,reset,select})}const row=document.createElement('div');row.onmouseenter=highlight;row.onmouseleave=reset;const name=document.createElement('input');name.value=line.name;name.style.width='65px';name.onchange=async()=>{const previous=line.name,next=name.value.trim();if(!next||next===previous){name.value=previous;return}name.disabled=true;try{line.name=next;if(!await saveNet()){line.name=previous;name.value=previous;return}renderNet()}catch(e){line.name=previous;name.value=previous;alert(e.message)}finally{name.disabled=false}};const col=document.createElement('input');col.type='color';col.value=line.color;col.onchange=()=>{line.color=col.value;saveNet();renderNet()};const freq=document.createElement('select');const currentPlan=servicePeriodModel.valid(line.servicePlan);if(currentPlan||!servicePeriodModel.TACTS.includes(line.interval)){const o=document.createElement('option');o.value='';o.textContent=servicePeriodModel.label(line);freq.append(o)}for(const v of servicePeriodModel.TACTS){const o=document.createElement('option');o.value=String(v);o.textContent=v+' min';freq.append(o)}freq.value=currentPlan||!servicePeriodModel.TACTS.includes(line.interval)?'':String(line.interval);freq.title='Zmiana ręczna zastępuje plan godzinowy stałym taktem';freq.onchange=()=>{if(freq.value&&servicePeriodModel.TACTS.includes(Number(freq.value))){delete line.servicePlan;line.interval=Number(freq.value);saveNet();renderNet()}};const vehicle=document.createElement('select');for(const [v,t] of [['auto','Auto'],...Object.entries(fleetTypes).map(([k,t])=>[k,t.label+' ('+t.capacity+')'])]){const o=document.createElement('option');o.value=v;o.textContent=t;vehicle.append(o)}vehicle.value=line.vehicleMode||'auto';vehicle.onchange=async()=>{const previous={vehicleMode:line.vehicleMode,vehicleType:line.vehicleType,interval:line.interval,servicePlan:line.servicePlan},point=selectedRoute?.popup?.getLatLng()||L.latLng(line.path[Math.floor(line.path.length/2)]);vehicle.disabled=true;try{line.vehicleMode=vehicle.value;if(!servicePeriodModel.sparse(line.servicePlan))delete line.servicePlan;if(vehicle.value!=='auto')line.vehicleType=vehicle.value;const peak=line.peak,known=peak!==null&&peak!==undefined&&Number.isFinite(Number(peak))&&Number(peak)>=0;if(known&&servicePeriodModel.sparse(line.servicePlan)){const allowed=Object.entries(fleetTypes).filter(([t])=>vehicle.value==='auto'||t===vehicle.value),adequate=allowed.find(([t,f])=>!servicePeriodModel.worst(line,f.capacity*Number(occupancy.value)/100)?.overloaded);if(!adequate)throw Error('Wybrany tabor nie pomieści potoku w pojedynczym kursie. Przelicz sieć.');line.vehicleType=adequate[0]}else if(known){const choice=fleetChoice(line,Number(peak));if(choice){line.vehicleType=choice.type;line.interval=choice.interval}}if(!await saveNet())throw Error('Nie udało się zapisać zmiany');optimizationBackup=null;undoOptimize.disabled=true;renderNet();const reopen=stopLineSelectors.get(line);if(reopen)reopen(point,true);status.textContent=known?'Linia '+line.name+': '+fleetTypes[line.vehicleType].label+', '+servicePeriodModel.label(line)+', pojazdy: '+fleetCount(line)+'. Przydział pasażerów bez zmian.':'Zmieniono tabor. Brak danych szczytowych – częstotliwość bez zmian.'}catch(e){Object.assign(line,previous);vehicle.value=line.vehicleMode||'auto';freq.value=servicePeriodModel.valid(line.servicePlan)?'':String(line.interval);status.textContent='Błąd zmiany taboru: '+e.message;alert(status.textContent)}finally{vehicle.disabled=false}};const del=document.createElement('button');del.textContent='Usuń';del.onclick=()=>{if(generate.disabled||optimizingAll||activeEditor)return;if(!confirm('Czy na pewno usunąć linię '+line.name+'?'))return;const next=lines.filter(x=>String(x.name)!==String(line.name));try{persistNetwork(next)}catch(e){status.textContent='Nie usunięto linii: błąd zapisu lokalnego: '+e.message;alert(status.textContent);return}map.closePopup();lines=next;optimizationBackup=null;undoOptimize.disabled=true;renderNet();status.textContent='Usunięto linię '+line.name+'. Przelicz zapotrzebowanie i tabor całej sieci.'};const edit=document.createElement('button');edit.textContent='Zmień trasę';edit.onclick=async()=>{if(generate.disabled||optimizingAll)return;edit.disabled=true;const original=edit.textContent;try{if(!busGraph){edit.textContent='Wczytywanie dróg…';status.textContent='Wczytywanie sieci drogowej do edycji…';const response=await fetch('/api/walbrzych.php');if(!response.ok)throw Error('HTTP '+response.status);const osm=await response.json();busGraph=demandRoadGraph(osm.features,true,true)}editRoute(line);status.textContent='Edycja linii '+line.name+' – panel edycji znajduje się nad listą';}catch(e){status.textContent='Błąd edycji: '+e.message;alert('Nie można otworzyć edytora: '+e.message)}finally{edit.disabled=false;edit.textContent=original}};const zoomButton=document.createElement('button');zoomButton.textContent='Pokaż całą linię';zoomButton.onclick=()=>{zoomToLine()};stopLineSelectors.set(line,(p,keepView=false)=>{if(!keepView)map.fitBounds(L.latLngBounds(paths.flat()),{padding:[35,35],maxZoom:17});select(p)});const lineBadge=document.createElement('button');lineBadge.textContent=line.name;lineBadge.style.cssText='background:'+displayColor+';color:white;border:0;border-radius:4px;padding:4px 10px;font-weight:bold;cursor:pointer';lineBadge.onclick=e=>{e.stopPropagation();if(lineMergeState){chooseLineMerge(line);return}map.fitBounds(L.latLngBounds(paths.flat()),{padding:[35,35],maxZoom:17});select(line.path[Math.floor(line.path.length/2)])};const routeName=document.createElement('span');routeName.textContent=' '+stopRelation(line)+(variants?(variants.every(Boolean)?' · '+variants.map(v=>v.km.toFixed(1)).join(' / ')+' km':' · ⚠ brak pełnej trasy kierunkowej'):'');const service=document.createElement('span');service.textContent=servicePeriodModel.label(line);service.style.cssText='font-size:12px;white-space:nowrap;margin-left:auto';row.onclick=()=>{if(lineMergeState)chooseLineMerge(line)};if(lineMergeState){row.style.cursor='pointer';if(line===lineMergeState.first){lineBadge.title='Pierwsza linia do połączenia';lineBadge.style.outline='2px solid #2563eb';lineBadge.style.outlineOffset='2px'}}row.append(lineBadge,routeName,service);list.append(row)}const totals=new Map();for(const l of lines)for(const i of lineStops(l)){const k=stopKey(l.path[i]);const v=totals.get(k)||{count:0,known:true,terminal:false,names:new Set(),name:null};v.terminal||=i===0||i===l.path.length-1;v.names.add(l.name);v.name||=l.stopNames?.[i];if(!l.stopCounts)v.known=false;else{const c=l.stopCounts[i];v.count+=(c?.[0]||0)+(c?.[1]||0)}totals.set(k,v)}stopTotals=totals;const previousThreshold=Number(stopFilter.value),maxStopCount=Math.ceil([...totals.values()].reduce((m,v)=>v.known?Math.max(m,v.count):m,0));stopFilter.max=maxStopCount;stopFilter.value=Math.min(previousThreshold,maxStopCount);stopFilter.disabled=maxStopCount===0;stopHighlightEntries=[...sharedStops.values()].map(stop=>{const counts=stop.entries.map(stopEntryCounts);return {marker:stop.marker,count:counts.every(Boolean)?counts.reduce((n,v)=>n+(v[0]||0)+(v[1]||0),0):null}});refreshStopHighlight();for(const {p,items} of terminals.values()){const el=document.createElement('div');el.style.cssText='display:flex;gap:2px;align-items:center;width:max-content;background:white;border:1px solid #64748b;border-radius:4px;padding:2px;box-shadow:0 1px 4px #0005;transform:translate(8px,-100%)';for(const {line,highlight,reset,select} of [...items.values()].sort((a,b)=>String(a.line.name).localeCompare(String(b.line.name),'pl',{numeric:true}))){const badge=document.createElement('span');badge.textContent=line.name;badge.title='Koniec linii '+line.name+' · '+servicePeriodModel.label(line);badge.style.cssText='background:'+(violatesMatomi(line)?'#dc2626':line.color)+';color:white;font:bold 12px sans-serif;padding:2px 4px;border-radius:3px;white-space:nowrap';badge.style.cursor='pointer';badge.onclick=e=>{L.DomEvent.stopPropagation(e);select(p)};badge.onmouseenter=highlight;badge.onmouseleave=reset;el.append(badge)}L.marker(p,{pane:'busNetworkLabels',icon:L.divIcon({className:'bus-terminal-label',html:el,iconSize:[0,0]}),interactive:true}).addTo(netLayer)}}
function lineMergeNotice(message,busy=false){
 lineMergeMessage.textContent=message;
 lineMergeBox.hidden=false;lineMergeCancel.disabled=busy;
}
function clearLineMerge(){
 lineMergeState=null;lineMergeBox.hidden=true;lineMergeCancel.disabled=false;
}
function cancelLineMerge(){
 if(!lineMergeState||lineMergeState.busy)return;
 clearLineMerge();renderNet();
}
function beginLineMerge(line){
 requireEdit();
 if(generate.disabled||recalcFreq.disabled||optimizingAll||activeEditor||pendingNetworkSaves||!serverReady||serverFailed){alert('Poczekaj na zakończenie obliczeń lub synchronizacji sieci.');return}
 if(!lines.includes(line))return;
 if(lines.length<2){alert('Do połączenia potrzebne są co najmniej dwie linie.');return}
 lineMergeState={first:line,busy:false};
 lineMergeNotice('Linia '+line.name+' — wskaż drugą linię na mapie lub na liście.');
 map.closePopup();listDetails.open=true;renderNet();lineMergeBox.scrollIntoView({block:'nearest'});
}
lineMergeCancel.onclick=cancelLineMerge;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&lineMergeState&&!lineMergeState.busy){e.preventDefault();cancelLineMerge()}});
function confirmLineMerge(a,b,result){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog'),title=document.createElement('h3'),summary=document.createElement('p'),note=document.createElement('p');
  dialog.style.cssText='max-width:min(440px,85vw);padding:20px;border:1px solid #718096;border-radius:8px';
  title.textContent='Połącz linie '+a.name+' i '+b.name;
  summary.textContent='Nowa linia: '+result.line.name+' · '+result.line.directionVariants.map(v=>v.km.toFixed(1)+' km').join(' / ')+' · przystanki w kierunkach: '+result.stopCounts.join(' / ')+'.';
  note.textContent=(result.connectorKm>.001?'Odcinki łączące: '+result.connectorKm.toFixed(2)+' km łącznie. ':'')+(result.newReverse?'Dla linii '+result.newReverse+' dodano przebieg w kierunku powrotnym. ':'')+'Częstotliwości i tabor wymagają ponownego przeliczenia.';
  const label=document.createElement('label'),keep=document.createElement('input');keep.type='checkbox';label.append(keep,' Zachowaj też obie dotychczasowe linie');
  const prompt=document.createElement('p');const update=()=>{prompt.textContent=keep.checked?'Powstanie dodatkowa linia.':'Nowa linia zastąpi obie dotychczasowe.'};keep.onchange=update;update();
  const buttons=document.createElement('div'),cancel=document.createElement('button'),accept=document.createElement('button');buttons.style.cssText='display:flex;justify-content:flex-end;gap:8px';cancel.textContent='Anuluj';accept.textContent='Połącz linie';cancel.onclick=()=>dialog.close('cancel');accept.onclick=()=>dialog.close('merge');buttons.append(cancel,accept);
  dialog.append(title,summary,note,label,prompt,buttons);dialog.addEventListener('close',()=>{const value=dialog.returnValue==='merge'?{keep:keep.checked}:null;dialog.remove();resolve(value)},{once:true});document.body.append(dialog);dialog.showModal();
 });
}
async function chooseLineMerge(second){
 const state=lineMergeState;if(!state||state.busy)return;
 const first=state.first;
 if(first===second){lineMergeNotice('Wskaż inną linię niż '+first.name+'.');return}
 if(!lines.includes(first)||!lines.includes(second)){cancelLineMerge();return}
 const name=String(first.name)+'-'+String(second.name);
 if(lines.some(l=>String(l.name)===name)){lineMergeNotice('Linia '+name+' już istnieje. Wskaż inną linię.');return}
 if(generate.disabled||recalcFreq.disabled||optimizingAll||activeEditor||!serverReady||serverFailed||pendingNetworkSaves){lineMergeNotice('Poczekaj na zakończenie obliczeń lub zapisu sieci.');return}
 const original=lines,revision=serverRevision,firstName=first.name,secondName=second.name;
 state.busy=true;lineMergeNotice('Wyznaczanie połączenia '+name+'…',true);
 const blockers=[generate,recalcFreq,slimButton,newLine,run].map(el=>[el,el.disabled]);for(const [el] of blockers)el.disabled=true;
 try{
  await netStage('Łączenie linii '+name+'…');
  const features=await cachedNetworkFeatures();if(directionGraph?.features!==features)directionGraph=busGraph?.features===features?busGraph:demandRoadGraph(features,true,true);
  // Repair incomplete automatic directions only on copies, leaving source routes intact.
  const inputs=[];
  for(const src of [first,second]){
   synchronizeStops(original);
   const count=src.circular||src.oneWay?1:2,saved=currentDirections(src);
   if(saved?.length===count&&saved.every(Boolean)&&(src.manualDirections||savedForwardStopsMatch(src,saved))){inputs.push({line:src,variants:saved});continue}
   const copy=JSON.parse(JSON.stringify(src));copy.stops=lineStops(src).slice();
   if(!copy.manualDirections){delete copy.directionSource;delete copy.directionVariants}
   if(await planDirectionalGeometry([copy]))throw Error('Niepełny przebieg kierunkowy linii '+src.name);
   const variants=currentDirections(copy);if(variants?.length!==count||!variants.every(Boolean))throw Error('Niepełny przebieg kierunkowy linii '+src.name);
   inputs.push({line:src,variants});
  }
  synchronizeStops(original);
  const routes=new Map(),route=(a,b)=>{const k=a.join(',')+'|'+b.join(',');if(!routes.has(k))routes.set(k,directionGraph.routeManual(a,b));return routes.get(k)};
  const result=lineMergeModel.merge(inputs[0],inputs[1],{route,distance:dist});
  const decision=await confirmLineMerge(first,second,result);
  if(!decision)return;
  if(lines!==original||serverRevision!==revision||pendingNetworkSaves||first.name!==firstName||second.name!==secondName||!lines.includes(first)||!lines.includes(second)||lines.some(l=>String(l.name)===name))throw Error('Sieć zmieniła się podczas łączenia. Spróbuj ponownie.');
  const next=decision.keep?[...lines,result.line]:lines.flatMap(l=>l===first?[result.line]:l===second?[]:[l]);
  await netStage('Zapisywanie linii '+name+'…');
  await nameNetworkStops(next,[result.line]);
  if(!await persistNetwork(next))throw Error('Serwer nie potwierdził zapisu. Dotychczasowe linie pozostały na mapie; można ponowić zapis.');
  lines=next;assignmentGeometryCache=null;optimizationBackup=null;undoOptimize.disabled=true;minDemand.value=0;
  status.textContent='Zapisano linię '+name+' — przelicz zapotrzebowanie i tabor całej sieci.';
 }catch(e){alert('Nie połączono linii '+name+': '+e.message);status.textContent='Błąd łączenia: '+e.message}
 finally{for(const [el,disabled] of blockers)el.disabled=disabled;netProgress.hidden=netProgressText.hidden=true;clearLineMerge();renderNet()}
}

let activeEditor=null;
async function editRoute(line,isNew=false){requireEdit();if(generate.disabled||optimizingAll)return;if(lineMergeState)cancelLineMerge();if(!isNew&&!lines.includes(line))throw Error('Lista linii została zmieniona. Otwórz edytor ponownie.');if(!isNew){try{await nameNetworkStops(lines)}catch(e){console.warn('Nazwy przystanków',e)}}
 if(!busGraph)throw Error('Brak sieci drogowej');
 if(activeEditor)activeEditor();
 const pane=map.getPane('routeEditor')||map.createPane('routeEditor');pane.style.zIndex='1000';pane.style.pointerEvents='auto';
 const markerPane=map.getPane('routeEditorMarkers')||map.createPane('routeEditorMarkers');markerPane.style.zIndex='1010';markerPane.style.pointerEvents='auto';
 const renderer=L.svg({pane:'routeEditor'}),group=L.layerGroup().addTo(map),controls=document.createElement('div');controls.style.cssText='padding:8px;border:1px solid #888';document.querySelector('aside').prepend(controls);controls.tabIndex=-1;controls.setAttribute('aria-label','Edycja linii '+line.name);
 const msg=document.createElement('p'),pointList=document.createElement('div');controls.append(msg,pointList);
 const button=t=>{const b=document.createElement('button');b.type='button';b.textContent=t;controls.append(b);return b},save=button('Zapisz trasę'),cancel=button('Anuluj');
 let points=[],cached=[],preview=null,dirty=isNew,dir=0;const drafts=[];const names=new WeakMap();const originalStops=lineStops(line);const namedStops=new Map();for(const l of [...lines,line])for(const i of lineStops(l)){const name=l.stopNames?.[i];if(name)namedStops.set(stopKey(l.path[i]),name)}const stopPoints=new WeakSet();
 const segment=path=>({path,km:path.slice(1).reduce((n,p,i)=>n+dist(path[i],p),0)});
 if(!isNew){const path=line.path,indices=lineStops(line).slice();
 // Preserve previously chosen waypoints when they coincide with the stored geometry.
 for(const p of line.waypoints||[]){const i=path.findIndex(q=>dist(p,q)<.00001);if(i>0&&i<path.length-1)indices.push(i)}
 const ordered=[...new Set(indices)].sort((a,b)=>a-b);points=ordered.map(i=>path[i].slice());cached=ordered.slice(1).map((i,j)=>segment(path.slice(ordered[j],i+1)));}
 const stored=currentDirections(line);const storedDraft=v=>{const pts=(v.stopPositions||v.stops).map(p=>p.slice()),indices=[];let from=0;for(const p of pts){const i=v.path.findIndex((q,j)=>j>=from&&stopKey(q)===stopKey(p));if(i<0)throw Error('Nie można odtworzyć zapisanego przebiegu linii '+line.name);indices.push(i);from=i}return {points:pts,cached:indices.slice(1).map((i,j)=>segment(v.path.slice(indices[j],i+1))),preview:null}};drafts[0]=stored?.[0]?storedDraft(stored[0]):{points,cached,preview:null};({points,cached,preview}=drafts[0]);if(!line.circular&&!line.oneWay){const v=stored?.[1];drafts[1]=v?storedDraft(v):{points:[...points].reverse().map(p=>p.slice()),cached:[],preview:null};}for(const draft of drafts){for(const [j,p] of draft.points.entries()){const v=currentDirections(line)?.[1];const name=line.directionStopNames?.[stopKey(p)]||namedStops.get(stopKey(p));if(name)names.set(p,name);if(name||originalStops.some(i=>stopKey(line.path[i])===stopKey(p))||(draft===drafts[1]&&v?.stops?.[j]))stopPoints.add(p)}}const tabs=document.createElement('label');tabs.textContent='Kierunek jazdy: ';controls.prepend(tabs);const switchDir=d=>{drafts[dir]={points,cached,preview};dir=d;({points,cached,preview}=drafts[d]);rebuild()};const select=document.createElement('select');for(const d of (line.circular||line.oneWay?[0]:[0,1])){const t=document.createElement('option');t.value=d;t.textContent=d?'Powrót':line.circular?'Obieg okrężny':'Kierunek tam';select.append(t)}select.onchange=()=>switchDir(Number(select.value));tabs.append(select);const hidden=[netPane,labelPane].map(p=>[p,p.style.display]);hidden.forEach(([p])=>p.style.display='none');
 function close(){map.off('click',add);group.remove();renderer.remove();controls.remove();hidden.forEach(([p,d])=>p.style.display=d);activeEditor=null}
 activeEditor=close;cancel.onclick=close;
 function remove(i){if(controls.getAttribute('aria-busy')==='true')return;if(i>0&&i<points.length-1){points.splice(i,1);cached.splice(i-1,2,null);dirty=true;rebuild()}}
 function rebuild(){group.clearLayers();pointList.replaceChildren();let path=[],km=0,segments=[],error='';for(let i=1;i<points.length;i++){try{const r=cached[i-1]||busGraph.routeManual(points[i-1],points[i]);if(!r||!r.path?.length)throw Error('brak połączenia');cached[i-1]=r;segments.push({r,i});for(const p of (path.length?r.path.slice(1):r.path))path.push(p);km+=r.km}catch(e){error+=' '+i+'–'+(i+1)+': '+e.message;}}
 preview=segments.length===points.length-1&&path.length>1?{path,km,stops:[0,...segments.map((_,i)=>segments.slice(0,i+1).reduce((n,s)=>n+s.r.path.length-1,0))]}:null;save.disabled=!preview;msg.textContent=preview?(dir?'Powrót: ':'Kierunek tam: ')+km.toFixed(2)+' km. Przeciągaj punkty lub kliknij trasę, aby wstawić punkt.':'Nie można zapisać. Odcinki:'+error;
 segments.forEach(({r,i})=>{const p=L.polyline(r.path,{pane:'routeEditor',renderer,color:dir?'#e11d48':'#2563eb',weight:10,opacity:.9,bubblingMouseEvents:false}).addTo(group);p.on('click',e=>{if(controls.getAttribute('aria-busy')==='true')return;const q=[e.latlng.lat,e.latlng.lng];if(r.path.length<3){msg.textContent='Ten odcinek nie ma pośredniego węzła drogowego. Kliknij obok trasy, aby dodać punkt.';return;}let best=1;for(let j=2;j<r.path.length-1;j++)if(dist(q,r.path[j])<dist(q,r.path[best]))best=j;points.splice(i,0,r.path[best].slice());stopPoints.add(points[i]);cached.splice(i-1,1,segment(r.path.slice(0,best+1)),segment(r.path.slice(best)));dirty=true;rebuild()})});
 points.forEach((p,i)=>{const row=document.createElement('div');row.textContent=(i+1)+'. '+(names.get(p)||namedStops.get(stopKey(p))||(stopPoints.has(p)?'Przystanek bez nazwy':p.map(x=>x.toFixed(5)).join(', ')))+' ';if(i>0&&i<points.length-1){const del=document.createElement('button');del.type='button';del.textContent='Usuń';del.onclick=()=>remove(i);row.append(del)}pointList.append(row);
 const m=L.marker(p,{pane:'routeEditorMarkers',draggable:true,interactive:true,bubblingMouseEvents:false,icon:L.divIcon({className:'route-edit-point',html:'<span style="display:block;cursor:grab;background:white;color:black;border:2px solid #333;border-radius:50%;width:28px;height:28px;text-align:center;line-height:24px;font-weight:bold">'+(i+1)+'</span>',iconSize:[28,28],iconAnchor:[14,14]})}).addTo(group);m.on('dragend',()=>{if(controls.getAttribute('aria-busy')==='true'){m.setLatLng(points[i]);return}const p=m.getLatLng();if(i>0&&i<points.length-1&&cached[i-1]&&cached[i]){const joined=[...cached[i-1].path,...cached[i].path.slice(1)];let best=1;for(let j=2;j<joined.length-1;j++)if(dist([p.lat,p.lng],joined[j])<dist([p.lat,p.lng],joined[best]))best=j;const snapped=busGraph.snapPoint([p.lat,p.lng]);if(joined.length>2&&dist([p.lat,p.lng],joined[best])<.08&&snapped&&dist(snapped,joined[best])<.001){const name=names.get(points[i]),isStop=stopPoints.has(points[i]);points[i]=joined[best].slice();if(namedStops.has(stopKey(points[i])))names.set(points[i],namedStops.get(stopKey(points[i])));if(isStop)stopPoints.add(points[i]);cached[i-1]=segment(joined.slice(0,best+1));cached[i]=segment(joined.slice(best));dirty=true;rebuild();return}}const name=names.get(points[i]),isStop=stopPoints.has(points[i]);points[i]=[p.lat,p.lng];if(namedStops.has(stopKey(points[i])))names.set(points[i],namedStops.get(stopKey(points[i])));if(isStop)stopPoints.add(points[i]);if(i>0)cached[i-1]=null;if(i<points.length-1)cached[i]=null;dirty=true;rebuild()});m.on('contextmenu',e=>{L.DomEvent.stop(e.originalEvent);remove(i)});});
 }
 function add(e){if(controls.getAttribute('aria-busy')==='true')return;const p=[e.latlng.lat,e.latlng.lng];if(isNew){points.push(p);cached.push(null)}else{points.splice(points.length-1,0,p);cached.splice(points.length-3,1,null,null)}dirty=true;rebuild()}
 if(isNew){const undo=button('Cofnij ostatni punkt');undo.onclick=()=>{points.pop();cached.pop();rebuild()}}controls.focus({preventScroll:true});controls.scrollIntoView({block:'start'});map.on('click',add);save.onclick=async()=>{if(!preview||generate.disabled||optimizingAll||save.disabled)return;const cursor=document.body.style.cursor,mapCursor=map.getContainer().style.cursor;const blockers=[...controls.querySelectorAll('button,select,input')].map(el=>[el,el.disabled]);for(const [el] of blockers)el.disabled=true;document.body.style.cursor=map.getContainer().style.cursor='wait';const tick=netStage;controls.setAttribute('aria-busy','true');try{await tick('Przeliczanie trasy…');drafts[dir]={points,cached,preview};if(isNew&&drafts.length===2){for(let d=0;d<2;d++){if(!drafts[d].points.length&&drafts[1-d].points.length>=2){drafts[d]={points:[...drafts[1-d].points].reverse().map(p=>p.slice()),cached:[],preview:null}}}}const variants=[];for(let d=0;d<drafts.length;d++){const p=drafts[d].points;const path=[],stopKm=[0],stopPositions=[];let km=0;for(let i=1;i<p.length;i++){await tick('Przeliczanie kierunku '+(d+1),i,p.length-1);const r=drafts[d].cached[i-1]||busGraph.routeManual(p[i-1],p[i]);if(!r?.path?.length){msg.textContent='Brak legalnego przebiegu kierunku '+(d+1);alert(msg.textContent);return}if(!path.length)stopPositions.push(r.path[0]);path.push(...(path.length?r.path.slice(1):r.path));km+=r.km;stopKm.push(km);stopPositions.push(r.path.at(-1))}if(path.length<2){msg.textContent='Uzupełnij oba kierunki';alert(msg.textContent);return}variants.push({path,km,stopKm,stopPositions,stops:p})}const f=variants[0],stops=[];let from=0;for(const p of f.stopPositions){const i=f.path.findIndex((q,j)=>j>=from&&stopKey(q)===stopKey(p));if(i<0)throw Error('Nie można zapisać przystanku na trasie');stops.push(i);from=i}stops[stops.length-1]=f.path.length-1;const updated={...line,path:f.path,km:f.km,stops:[...new Set(stops)].sort((a,b)=>a-b),waypoints:drafts[0].points,directionVariants:variants,directionSource:JSON.stringify(f.path),manualDirections:true,excludedStops:(line.excludedStops||[]).filter(k=>!f.stopPositions.some(p=>stopKey(p)===k)),demand:null};delete updated.stopCounts;delete updated.directionResults;delete updated.diag;delete updated.loads;delete updated.servicePlan;updated.stopNames={};updated.directionStopNames={};for(const [d,v] of variants.entries()){for(const [j,p] of v.stopPositions.entries()){const original=drafts[d].points[j],k=stopKey(p);const name=line.directionStopNames?.[k]||namedStops.get(k)||(original&&dist(original,p)<.03?names.get(original):null);if(name){updated.directionStopNames[k]=name;if(d===0&&stops[j]!=null)updated.stopNames[stops[j]]=name}}}delete updated.dailyBoardings;delete updated.peak;delete updated.hourly;delete updated.buses;await tick('Zapisywanie trasy…');try{if(!isNew&&!lines.includes(line))throw Error('Sieć zmieniła się podczas edycji. Otwórz edytor ponownie.');const next=isNew?[...lines,updated]:lines.map(l=>l===line?updated:l);await nameNetworkStops(next,[updated]);if(!await persistNetwork(next))throw Error('Serwer nie potwierdził zapisu trasy');lines=next;assignmentGeometryCache=null;optimizationBackup=null;undoOptimize.disabled=true;if(isNew)minDemand.value=0;close();await tick('Odświeżanie mapy…');renderNet();status.textContent='Zapisano trasę. Wyniki symulacji wymagają aktualizacji – użyj przycisku Przelicz zapotrzebowanie i tabor całej sieci.'}catch(e){msg.textContent='Błąd zapisu: '+e.message}}catch(e){msg.textContent='Błąd przeliczania: '+e.message}finally{controls.removeAttribute('aria-busy');netProgress.hidden=netProgressText.hidden=true;document.body.style.cursor=cursor;map.getContainer().style.cursor=mapCursor;for(const [el,disabled] of blockers)el.disabled=disabled}};rebuild();
}
const newLine=make('button','Dodaj nową linię');newLine.onclick=async()=>{if(generate.disabled||activeEditor)return;const name=prompt('Numer nowej linii',String(Math.max(0,...lines.map(l=>Number(l.name)||0))+1))?.trim();if(!name)return;if(lines.some(l=>l.name===name)){status.textContent='Numer linii już istnieje';return}newLine.disabled=true;try{if(!busGraph){const response=await fetch('/api/walbrzych.php');if(!response.ok)throw Error('HTTP '+response.status);networkFeatures=withExistingStopVertices((await response.json()).features);busGraph=demandRoadGraph(networkFeatures,true,true)}await editRoute({name,color:colors[lines.length%colors.length],tier:'secondary',interval:30,path:[],km:0},true)}catch(e){status.textContent=e.message}finally{newLine.disabled=false}};
const minKm=make('input');minKm.type='number';minKm.min=1;minKm.value=8;make('span',' Min. km');
const preferredKm=make('input');preferredKm.type='number';preferredKm.min=1;preferredKm.value=15;make('span',' Preferowane km');
const maxKm=make('input');maxKm.type='number';maxKm.min=1;maxKm.value=40;make('span',' Maks. km');
const coverageShare=make('input');coverageShare.type='number';coverageShare.min=0;coverageShare.max=100;coverageShare.value=40;coverageShare.hidden=true;
const threshold=make('input');threshold.type='number';threshold.min=1;threshold.value=100;make('span',' Min. mieszkańców obszaru');
const access=make('input');access.type='number';access.min=200;access.max=2000;access.value=1000;make('span',' Maks. zasięg planowania przystanków (m)');const minAccess=make('input');minAccess.type='number';minAccess.min=50;minAccess.max=1000;minAccess.value=200;make('span',' Min. zasięg planowania przystanków (m)');const densityScale=make('input');densityScale.type='number';densityScale.min=1;densityScale.value=700;make('span',' Skala gęstości (mieszkańcy)');
const mandatory=[];const addMandatory=make('button','Dodaj obowiązkowy punkt na mapie');const mandatoryLayer=L.layerGroup().addTo(map);addMandatory.onclick=()=>{status.textContent='Kliknij punkt wymagający obsługi';map.once('click',e=>{mandatory.push({p:[e.latlng.lat,e.latlng.lng],k:'manual-'+mandatory.length,n:0,manual:true});L.circleMarker(e.latlng,{color:'#111827',radius:7}).addTo(mandatoryLayer);status.textContent='Punkty obowiązkowe: '+mandatory.length;saveSettings()})};const clearMandatory=make('button','Usuń punkty obowiązkowe');clearMandatory.onclick=()=>{mandatory.length=0;mandatoryLayer.clearLayers();saveSettings()};
const designSettings=document.createElement('details'),designSummary=document.createElement('summary');designSummary.textContent='Ustawienia projektowania sieci';designSettings.append(designSummary);designSettings.style.cssText='margin:8px 0;padding:6px;border:1px solid #888;border-radius:5px';minKm.parentNode.insertBefore(designSettings,minKm);function designGroup(title){const g=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=title;g.append(legend);g.style.cssText='margin:6px 0;padding:6px;min-width:0';designSettings.append(g);return g}function designField(group,input,title,help){const old=input.nextElementSibling;if(old?.tagName==='SPAN')old.remove();const row=document.createElement('div'),label=document.createElement('label'),hint=document.createElement('span');row.style.cssText='display:flex;align-items:center;gap:6px;margin:5px 0';label.style.flex='1';label.textContent=title;input.style.width='75px';hint.textContent='?';hint.title=help;hint.tabIndex=0;hint.setAttribute('aria-label',help);hint.style.cssText='cursor:help;border:1px solid #888;border-radius:50%;padding:0 5px';hint.onclick=()=>alert(help);row.append(label,input,hint);group.append(row)}const lengthsGroup=designGroup('Długość linii');designField(lengthsGroup,minKm,'Minimalna (km)','Minimalna długość automatycznie projektowanej linii.');designField(lengthsGroup,preferredKm,'Preferowana (km)','Docelowa długość projektowanej linii.');designField(lengthsGroup,maxKm,'Maksymalna (km)','Górna granica długości projektowanej linii.');const coverageGroup=designGroup('Dostępność komunikacji');designField(coverageGroup,threshold,'Min. mieszkańców obszaru','Minimalna liczba mieszkańców skupiska wymagającego obsługi.');designField(coverageGroup,access,'Maks. dojście (m)','Górna granica zasięgu w słabo zaludnionym terenie.');designField(coverageGroup,minAccess,'Min. dojście (m)','Dolna granica zasięgu w gęsto zaludnionym terenie.');designField(coverageGroup,densityScale,'Skala gęstości (os.)','Określa tempo zmniejszania zasięgu wraz z liczbą mieszkańców w promieniu 500 m. Przy tej liczbie zasięg wynosi połowę maksymalnego, nie mniej niż minimum.');const mandatoryGroup=designGroup('Punkty obowiązkowe');const mandatoryHelp=document.createElement('p');mandatoryHelp.textContent='Miejsca wymagające obsługi niezależnie od liczby mieszkańców, np. dworzec lub szpital.';mandatoryGroup.append(mandatoryHelp,addMandatory,clearMandatory);
const generationGroup=designGroup('Wybór przebiegów linii'),generationLabel=document.createElement('label'),generationMode=document.createElement('select'),generationCost=document.createElement('input'),generationLoss=document.createElement('input');
generationLabel.textContent='Algorytm generowania';generationMode.style.cssText='display:block;width:100%;margin-top:4px';
for(const [v,label] of [['milp','MILP – zintegrowany wybór i scalanie linii'],['milp-classic','MILP – poprzedni generator z osobnymi dowozami'],['greedy','Poprzedni generator zachłanny']]){const opt=document.createElement('option');opt.value=v;opt.textContent=label;generationMode.append(opt)}
generationLabel.append(generationMode);generationGroup.append(generationLabel);generationCost.type='number';generationCost.min=.1;generationCost.max=10;generationCost.step=.1;generationCost.value=1;
designField(generationGroup,generationCost,'Waga kosztu tras (×)','Wyższa wartość premiuje oszczędniejszą sieć. W nowym generatorze koszt uwzględnia szacowany tabor, godziny i kilometry kursów. Domyślnie 1.');
generationLoss.type='number';generationLoss.min=0;generationLoss.max=10;generationLoss.step='any';generationLoss.value=2;
designField(generationGroup,generationLoss,'Dopuszczalna utrata podróży (%)','Nowy generator: porównanie pełnego przypisania przy bazowym takcie 30 min z aktualnym projektem (lub siecią roboczą, jeśli nie ma projektu). Domyślnie 2%. Nie ma narzuconej docelowej liczby linii.');
const slimGroup=designGroup('Odchudzanie sieci'),slimLoss=document.createElement('input'),slimThreshold=document.createElement('input'),compactFeeders=document.createElement('input'),autoSlim=document.createElement('input');
slimLoss.type='number';slimLoss.min=0;slimLoss.max=10;slimLoss.step='any';slimLoss.value=2;
designField(slimGroup,slimLoss,'Maks. utrata podróży (%)','Weryfikacja względem pełnego przypisania bazowego przy tym samym takcie 30 min. Jeżeli strata jest większa, przywracamy linie.');
slimThreshold.type='number';slimThreshold.min=1;slimThreshold.max=10000;slimThreshold.step=1;slimThreshold.value=150;
designField(slimGroup,slimThreshold,'Kandydaci poniżej wsiadań/dobę','Chroni linie z większym popytem i trasy ręczne. Próg dotyczy zarówno zachowanych wyników, jak i nowego przypisania bazowego.');
compactFeeders.type='checkbox';compactFeeders.checked=true;designField(slimGroup,compactFeeders,'Łącz dowozy','Przed utworzeniem nowej linii spróbuj przedłużyć istniejącą linię dowozową bez usuwania jej dotychczasowych przystanków.');
autoSlim.type='checkbox';autoSlim.checked=true;designField(slimGroup,autoSlim,'Po generowaniu','Po zapisaniu nowej sieci uruchom dodatkowo MILP redukcji i pokaż wynik do zatwierdzenia.');
const modeShare=make('input');modeShare.type='number';modeShare.min=1;modeShare.max=100;modeShare.value=8;make('span',' Docelowy średni udział KZ poza dojazdami kolejowymi (%)');const dynamicShare=make('input');dynamicShare.type='checkbox';dynamicShare.checked=true;make('span',' Udział zależny od gęstości (×0,25–3)');
const travellerControls={};const travellersBox=sidebarBox('Grupy podróżnych – udział KZ');
const travellerNote=document.createElement('p');travellerNote.textContent='Wagi względne. Średnia dla podróży między komórkami pozostaje równa ustawionemu udziałowi KZ. Klasy i wiek są szacowane z typu szkoły; dla pozostałych celów stosujemy jawny szacunkowy podział (nie są to dane GUS). Własne udziały zakładów są zachowane.';
travellersBox.append(travellerNote);
for(const [k,[label,value]] of Object.entries(travellerShareModel.GROUPS)){const l=document.createElement('label'),i=document.createElement('input');i.type='number';i.min=0;i.max=10;i.step=.05;i.required=true;i.value=value;i.style.width='70px';l.append(label+' × ',i);travellersBox.append(l);travellerControls['traveller_'+k]=i;}
const compositionControls={};for(const [k,label] of Object.entries({generalSenior:'Inne cele: emeryci (%)',generalInactive:'Inne cele: niepracujący (%)',medicalSenior:'Medyczne: emeryci (%)',medicalInactive:'Medyczne: niepracujący (%)'})){const l=document.createElement('label'),i=document.createElement('input');i.type='number';i.min=0;i.max=100;i.step=1;i.required=true;i.value=100*travellerShareModel.DEFAULT_MIX[k];i.style.width='65px';l.append(label+' ',i);travellersBox.append(l);compositionControls['composition_'+k]=i}
network.append(travellersBox);
function travellerComposition(){return Object.fromEntries(Object.entries(compositionControls).map(([k,i])=>[k.slice(12),Number(i.value)/100]))}
function travellerWeights(){return travellerShareModel.normalizeWeights(Object.fromEntries(Object.entries(travellerControls).map(([k,i])=>[k.slice(10),i.value])))}
const fleetTypes={mini:{label:'Minibus',capacity:30,cost:.65},solo:{label:'Solo',capacity:80,cost:1},articulated:{label:'Przegubowy',capacity:120,cost:1.35}};
function cycleKm(l){const v=currentDirections(l);return v?.length&&(l.circular||l.oneWay||v.length===2)&&v.every(x=>Number.isFinite(x?.km))?v.reduce((n,x)=>n+x.km,0):(l.circular||l.oneWay?1:2)*l.km;}
function fleetCount(l){return servicePeriodModel.fleet(l,cycleKm(l)/25*60+10)}
function summarizeFleet(routes){const groups=Object.fromEntries([...Object.entries(fleetTypes).map(([k,t])=>[k,{label:t.label,capacity:t.capacity,lines:0,buses:0}]),['unknown',{label:'Nieokreślony',capacity:null,lines:0,buses:0}]]);for(const l of routes){const g=groups[l.vehicleType]||groups.unknown;g.lines++;g.buses+=fleetCount(l)}return {totalBuses:Object.values(groups).reduce((n,g)=>n+g.buses,0),byType:groups}}
const fleetSummary=make('div');make('span',' Tabor: 30 / 80 / 120 osób');const fleetCost=make('input');fleetCost.type='number';fleetCost.min=0;fleetCost.step=.01;fleetCost.value=1;make('span',' Waga kosztu taboru');
function fleetChoice(l,peak,maxInterval=Infinity){
 const intervals=balanceMode.value==='legacy'?[640,320,160,120,90,60,45,40,30,20,15,12,10,7.5,6,5,4,3,2,1]:servicePeriodModel.TACTS,cycle=cycleKm(l)/25*60+10,choices=[],walk=matomiWalkMinutes(l),weight=Math.max(0,Number(fleetCost.value)||0);
 for(const [type,t] of Object.entries(fleetTypes)){
 if(l.vehicleMode&&l.vehicleMode!=='auto'&&l.vehicleMode!==type)continue;
 const cap=t.capacity*Number(occupancy.value)/100;
 for(const interval of intervals){if(interval>maxInterval)continue;if(!servicePeriodModel.fleetAllowed(type,interval,servicePeriodModel.automaticFleet(l)))continue;const buses=Math.ceil(cycle/interval),capacity=60/interval*cap,adequate=capacity>=peak;
 // Relative hourly driver cost plus vehicle availability and distance-related operating cost.
 const cost=buses*(1+.25*t.cost)+(cycleKm(l)*60/interval)*t.cost/25;
 choices.push({type,interval,buses,cost,capacity,score:cost*(1+weight),lawful:interval<=walk,adequate});
 }}
 choices.sort((a,b)=>Number(b.adequate)-Number(a.adequate)||(!a.adequate&&!b.adequate?b.capacity-a.capacity:0)||a.score-b.score||a.buses-b.buses||a.interval-b.interval);
 return choices[0];
}

const occupancy=make('input');occupancy.type='number';occupancy.min=1;occupancy.max=100;occupancy.value=75;make('span',' Docelowe napełnienie (%)');
const balanceMode=make('select');for(const [value,label] of [['periods','MILP – takty 10/20/30/60/120 lub pojedyncze kursy'],['joint','MILP – stały takt (1 przypisanie)'],['joint-recheck','MILP – ponowny wybór połączeń (2 przypisania)'],['legacy','Poprzedni model iteracyjny']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;balanceMode.append(opt)}
const recalcFreq=make('button','Przelicz zapotrzebowanie i tabor całej sieci');
const slimButton=make('button','Odchudź sieć (MILP)');slimButton.onclick=()=>slimCurrentNetwork();


let previousReport=null,latestReport=null;
const reportButton=make('button','Raport i statystyki sieci');
async function cachedNetworkFeatures(){if(networkFeatures.length)return networkFeatures;const r=await fetch('/api/walbrzych.php');if(!r.ok)throw Error('OSM HTTP '+r.status+' /api/walbrzych.php');const d=await r.json();networkFeatures=withExistingStopVertices(d.features);return networkFeatures;}
let connectedComponentsCache=null;
async function connectedComponents(routes,withLinks=false){
 synchronizeStops(routes);const plans=routes.map(l=>{const path=lineStops(l).map(i=>l.path[i]);return {l:{path},stops:path.map((_,i)=>i)}}),features=await cachedNetworkFeatures(),signature=JSON.stringify(plans.map(p=>p.l.path));
 if(connectedComponentsCache?.features===features&&connectedComponentsCache.signature===signature){const {groups,links}=connectedComponentsCache;return withLinks?{groups,links}:groups}
 const geometry=await roadWorkerJob(plans,features);
 const parent=routes.map((_,i)=>i),root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i},links=routes.map(()=>new Set());
 for(let i=0;i<geometry.length;i++)for(let j=0;j<geometry[i].length;j+=4){const k=geometry[i][j+1];if(geometry[i][j+3]<=5){parent[root(i)]=root(k);if(links){links[i].add(k);links[k].add(i)}}}
 const groups=new Map();for(let i=0;i<routes.length;i++){const k=root(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)}const sorted=[...groups.values()].sort((a,b)=>b.length-a.length);connectedComponentsCache={features,signature,groups:sorted,links};return withLinks?{groups:sorted,links}:sorted;
}
async function connectGeneratedNetwork(routes,minKm,maxKm){
 for(let attempt=0;attempt<30;attempt++){
 await netStage('Kontrola spójności sieci · iteracja '+(attempt+1));const groups=await connectedComponents(routes);if(groups.length<=1)return;
 const main=groups[0].flatMap(j=>lineStops(routes[j]).map(i=>routes[j].path[i]));const other=groups[1].flatMap(j=>lineStops(routes[j]).map(i=>routes[j].path[i]));const candidates=[];
 for(const a of other){let best=null,d=Infinity;for(const b of main){const x=dist(a,b);if(x<d&&x>.001){d=x;best=b}}if(best&&d<=maxKm)candidates.push({a,b:best,d})}
 let bridge=null;for(const c of candidates.sort((a,b)=>a.d-b.d).slice(0,40)){const l=busGraph.route(c.a,c.b);if(l&&l.km>0&&l.km<=maxKm&&l.path.length>=2&&stopKey(l.path[0])===stopKey(c.a)&&stopKey(l.path.at(-1))===stopKey(c.b)){bridge=l;break}}
 if(!bridge)throw Error('Nie można połączyć wszystkich części sieci w zadanym limicie długości. Liczba części: '+groups.length);
 const used=new Set(routes.map(l=>String(l.name)));let n=1;while(used.has(String(n)))n++;routes.push({...bridge,name:String(n),color:colors[(n-1)%colors.length],interval:30,tier:'connector',demand:0});
 }
 throw Error('Nie udało się uzyskać spójnej sieci po 30 próbach');
}
async function thinNetworkStops(routes,spacing){
 synchronizeStops(routes);const draft=JSON.parse(JSON.stringify(routes)),stops=new Map(),reach=accessModel(),share=transitShareModel(),points=new Map();
 for(const f of flows){const n=f.n*share(f);for(const p of [f.a,f.b]){const k=key(p),v=points.get(k)||{p,n:0};v.n+=n;points.set(k,v)}}
 for(let j=0;j<routes.length;j++){const l=routes[j];draft[j].stops=lineStops(l).slice();for(const i of draft[j].stops){const p=l.path[i],k=stopKey(p),v=stops.get(k)||{k,p,refs:[],protected:false,score:0};v.refs.push([j,i]);v.protected||=i===0||i===l.path.length-1||Boolean(l.stopNames?.[i]);stops.set(k,v)}}
 const important=Object.values(poiDiagnostics).filter(d=>d.position&&(d.workersDeclared>=50||d.studentsDeclared>=50||d.studentsAutomatic+d.studentsManual>=50||d.railAssigned>=50)).map(d=>d.position);
 for(const f of await cachedNetworkFeatures()){const t=f.properties?.tags||{};if(f.properties?.categories?.some(k=>['hospital','clinic','school','kindergarten','office','tourism'].includes(k))||/zamek\s+książ|andrzejówka|stara\s+kopalnia|muzeum\s+porcelany/iu.test(t.name||'')){const p=center(f);if(p)important.push(p)}}
 const all=[...stops.values()];for(const p of important){let best=null,d=Infinity;for(const v of all){const x=dist(p,v.p);if(x<d){best=v;d=x}}if(best&&d<=reach(p))best.protected=true}
 const bins=new Map();for(const v of points.values()){const k=key(v.p);bins.set(k,v)}
 for(const v of all){const [x,y]=cell(v.p),range=Math.ceil(Math.max(.2,Number(access.value)/1000||1)*12);for(let dx=-range;dx<=range;dx++)for(let dy=-range;dy<=range;dy++){const p=bins.get([x+dx,y+dy].join(','));if(p&&dist(p.p,v.p)<=reach(p.p))v.score+=p.n}}
 const kept=new Set(stops.keys()),removed=[];
 // A shared stop is redundant if another nearby stop serves every one of its lines.
 const km=draft.map(l=>{const a=[0];for(let i=1;i<l.path.length;i++)a.push(a[i-1]+dist(l.path[i-1],l.path[i]));return a});
 const vertices=draft.map(l=>new Map(l.path.map((p,i)=>[stopKey(p),i])));
 for(const v of all.sort((a,b)=>Number(a.protected)-Number(b.protected)||a.score-b.score)){
 if(v.protected||v.refs.some(([j,i])=>i===0||i===draft[j].path.length-1||Boolean(draft[j].stopNames?.[i])))continue;
 const replacement=all.find(w=>w!==v&&kept.has(w.k)&&dist(v.p,w.p)<spacing&&v.refs.every(([j,i])=>{const q=vertices[j].get(w.k);return q!==undefined&&Math.abs(km[j][q]-km[j][i])<spacing}));
 if(!replacement)continue;
 // Ensure the replacement is a stop on every affected route, and suppress the old stop globally.
 for(const [j] of v.refs){const l=draft[j],q=vertices[j].get(replacement.k);if(!l.stops.includes(q))l.stops.push(q);l.stops.sort((a,b)=>a-b);l.excludedStops=(l.excludedStops||[]).filter(k=>k!==replacement.k);if(!replacement.refs.some(([r])=>r===j))replacement.refs.push([j,q])}
 for(const [j,l] of draft.entries()){if(!vertices[j].has(v.k))continue;l.stops=l.stops.filter(i=>stopKey(l.path[i])!==v.k);l.excludedStops=[...new Set([...(l.excludedStops||[]),v.k])]}
 kept.delete(v.k);removed.push(v);
 }

 return {draft,stops,kept,removed};
}
const optimizeStopsButton=make('button','Optymalizuj przystanki');optimizeStopsButton.hidden=!canEdit;
optimizeStopsButton.onclick=async()=>{
 if(!canEdit||!flows.length||!lines.length||generate.disabled||recalcFreq.disabled||pendingNetworkSaves||!serverReady||serverFailed){alert('Wczytaj potoki i sieć oraz zakończ obliczenia.');return}
 const raw=prompt('Minimalny odstęp między przystankami (m)', '350');if(raw===null)return;const spacing=Number(raw)/1000;if(!Number.isFinite(spacing)||spacing<.2||spacing>1.5){alert('Podaj odstęp 200–1500 m.');return}
 optimizeStopsButton.disabled=generate.disabled=recalcFreq.disabled=true;
 try{
 const {draft,stops,kept,removed}=await thinNetworkStops(lines,spacing);
 if(!removed.length){alert('Nie znaleziono przystanków spełniających bezpieczne kryteria usunięcia.');return}
 if(!confirm('Przystanki: '+stops.size+' → '+kept.size+'. Usunąć '+removed.length+' przystanków? Zastąpimy je pobliskimi przystankami na tych samych trasach. Zapiszemy kopię projektu.'))return;
 downloadNetworkProject();for(const l of draft)for(const k of ['stopCounts','dailyBoardings','hourly','peak','diag','loads'])delete l[k];await persistNetwork(draft);lines=draft;assignmentGeometryCache=null;optimizationBackup=null;undoOptimize.disabled=true;previousReport=latestReport;latestReport=networkReport(lines);saveSettings();renderNet();status.textContent='Usunięto '+removed.length+' przystanków. Przelicz częstotliwości i pasażerów.';
 }catch(e){alert('Optymalizacja przystanków: '+e.message)}finally{optimizeStopsButton.disabled=generate.disabled=recalcFreq.disabled=false}
};


const projectExport=make('button','Zapisz projekt sieci (JSON)'),projectImport=make('button','Wczytaj projekt sieci (JSON)');
projectImport.hidden=!canEdit;
function downloadNetworkSnapshot(routes,previous,latest,unserved,prefix='projekt-sieci'){
 synchronizeStops(routes);const project={format:'phototrans-bus-network',version:1,savedAt:new Date().toISOString(),lines:routes.map(l=>({...l,stops:lineStops(l).slice()})),reports:{previous,latest},unserved};const url=URL.createObjectURL(new Blob([JSON.stringify(project)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=prefix+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function downloadNetworkProject(){downloadNetworkSnapshot(lines,previousReport,latestReport,missedPayload())}
function downloadNetworkVariant(routes,before,summary,extra={}){
 const report=networkReport(routes,frequencyPlan.summary+' · '+summary);Object.assign(report,{optimizer:frequencyPlan.optimizer,iterations:frequencyPlan.iterations,sharedDemand:frequencyPlan.sharedDemand,corridors:corridorReport(routes)},extra);
 const unserved=missedSnapshot?{...missedSnapshot,stale:!matchesMissedSnapshot(missedSnapshot,routes)}:null;
 downloadNetworkSnapshot(routes,before,report,unserved,'wariant-nowej-sieci');
}
async function reviewNetworkVariant(options){
 pendingNetworkReview=true;status.textContent='Wariant obliczony – oczekuje na decyzję o zapisie';netProgressText.textContent=status.textContent;netProgressText.hidden=false;netProgress.hidden=true;
 try{return await milpPlanReview.askNetwork(options)}finally{pendingNetworkReview=false}
}
projectExport.onclick=downloadNetworkProject;const exportMissed=make('button','Eksport nieobsługiwanych podróży (CSV)');exportMissed.onclick=()=>{const p=missedPayload();if(!p){alert('Najpierw przelicz sieć');return}const parts=['origin_lat,origin_lon,destination_lat,destination_lon,trips,hour,purpose,calculated_at,stale,reason,origin_lines,destination_lines,origin_walk_km,destination_walk_km\n'];for(const f of p.flows)parts.push([f.a[0],f.a[1],f.b[0],f.b[1],f.n,f.hour??'',f.kind??'',p.calculatedAt,p.stale,f.reason??'',(f.originLines||[]).join('|'),(f.destinationLines||[]).join('|'),Number.isFinite(f.originWalkKm)?f.originWalkKm:'',Number.isFinite(f.destinationWalkKm)?f.destinationWalkKm:''].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')+'\n');const url=URL.createObjectURL(new Blob(parts,{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='nieobslugiwane-podroze.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
projectImport.onclick=()=>{if(!canEdit||generate.disabled||optimizingAll||activeEditor||demandRestorePending||!serverReady||serverFailed){alert('Zakończ obliczenia i poczekaj na synchronizację sieci.');return}const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{const file=input.files[0];if(!file)return;try{if(file.size>128*1024*1024)throw Error('Plik przekracza 128 MiB');const data=JSON.parse(await file.text());const next=Array.isArray(data)?data:data.format==='phototrans-bus-network'&&data.version===1?data.lines:null;if(!Array.isArray(next)||next.length>5000)throw Error('Nieobsługiwany format projektu');const names=new Set();for(const l of next){if(!l||!['string','number'].includes(typeof l.name)||names.has(String(l.name))||!Array.isArray(l.path)||l.path.length<2||!l.path.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180)||!Number.isFinite(l.km)||l.km<=0||!Number.isFinite(l.interval)||l.interval<=0)throw Error('Nieprawidłowa linia w projekcie');names.add(String(l.name));if(l.servicePlan!=null&&!servicePeriodModel.valid(l.servicePlan))throw Error('Nieprawidłowy plan częstotliwości linii '+l.name);if(l.stops!==undefined&&(!Array.isArray(l.stops)||!l.stops.every((i,j)=>Number.isInteger(i)&&i>=0&&i<l.path.length&&(!j||i>l.stops[j-1]))))throw Error('Nieprawidłowe przystanki linii '+l.name)}if(!confirm('Wczytać '+next.length+' linii i zastąpić aktualną sieć ('+lines.length+' linii)? Aktualna sieć zostanie pobrana jako kopia zapasowa.'))return;if(generate.disabled||optimizingAll||activeEditor||pendingNetworkSaves)throw Error('Sieć jest obecnie edytowana lub zapisywana. Spróbuj ponownie.');downloadNetworkProject();projectImport.disabled=generate.disabled=recalcFreq.disabled=true;try{if(!await persistNetwork(next))throw Error('Serwer nie potwierdził zapisu');lines=next;showHistoricalMissed=false;missedSnapshot=null;missedFlows=null;missedRoadCache=null;if(data.unserved?.version===1&&Array.isArray(data.unserved.flows)){missedSnapshot=data.unserved;if(matchesMissedSnapshot(missedSnapshot,next)){missedFlows=missedSnapshot.flows;saveMissedSnapshot(next)}}if(map.hasLayer(missedLayer))scheduleMissedRoad();assignmentGeometryCache=null;optimizationBackup=null;undoOptimize.disabled=true;previousReport=null;latestReport=networkReport(next);saveSettings();renderNet();status.textContent='Wczytano projekt: '+next.length+' linii. Raport odtworzono z danych sieci.'}finally{projectImport.disabled=generate.disabled=recalcFreq.disabled=false}}catch(e){alert('Nie udało się wczytać projektu: '+e.message)}};input.click()};
const reportNumber=n=>n==null?'—':Number(n).toLocaleString('pl-PL',{maximumFractionDigits:1});
function networkReport(routes,assignment=null){
 synchronizeStops(routes);const stops=simulationReports.rptNetworkStops(routes),bins=new Map(residentialHubs.map(h=>[key(h.p),h]));
 const rows=routes.map(l=>{const cap=fleetTypes[l.vehicleType]?.capacity||0,w=servicePeriodModel.worst(l,cap),o=servicePeriodModel.worst(l,cap*Number(occupancy.value)/100);return {name:l.name,boarding:l.dailyBoardings??null,peak:l.peak??null,interval:l.interval,servicePlan:l.servicePlan??null,frequency:servicePeriodModel.label(l),matomi:matomiStatus(l),maxUtil:w&&Number.isFinite(w.util)?100*w.util:null,buses:fleetCount(l),vehicleKm:servicePeriodModel.vehicleKm(l,cycleKm(l),18,currentDirections(l)?.map(v=>v?.km)),type:l.vehicleType,km:l.km,overloaded:l.peak!=null&&(o?o.overloaded:(l.diag?.peak?.n??l.peak)>60/l.interval*cap*Number(occupancy.value)/100+1e-5)}});
 for(const v of stops.values()){const [x,y]=cell(v.p);v.population=residentialHubs.length?[0,0,0]:null;if(v.population)for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){const h=bins.get([x+i,y+j].join(','));if(h){const d=dist(v.p,h.p);[.3,.5,.8].forEach((radius,k)=>{if(d<=radius)v.population[k]+=h.n})}}}
 const fleet=summarizeFleet(routes);return {date:new Date().toISOString(),assignment,parameters:assignment?bookNetworkParameters():null,demandAudit:assignment?frequencyPlan.demandAudit??null:null,railStations:assignment?frequencyPlan.stats?.railStations??null:null,railBasis:assignment?frequencyPlan.stats?.railBasis??null:null,tailOptimization:assignment?frequencyPlan.tailOptimization??null:null,rows,stops:[...stops.values()],fleet,totals:{lines:rows.length,stops:stops.size,km:rows.reduce((n,l)=>n+l.km,0),boarding:rows.some(l=>l.boarding!=null)?rows.reduce((n,l)=>n+(l.boarding||0),0):null,buses:fleet.totalBuses,zero:rows.filter(l=>l.boarding===0).length,overloaded:rows.filter(l=>l.overloaded).length}};
}
function removalCandidates(routes){
 synchronizeStops(routes);const reach=accessModel(),grid=new Map(),lost=new Map(),exclusive=new Map(),alternatives=new Map();const bucket=p=>[Math.floor(p[0]*111),Math.floor(p[1]*70)];
 for(const l of routes)for(const i of lineStops(l)){const p=l.path[i],k=bucket(p).join(',');if(!grid.has(k))grid.set(k,[]);grid.get(k).push({p,l})}
 function nearby(p,r){const [x,y]=bucket(p),out=new Set(),n=Math.ceil(r)+1;for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const v of grid.get([x+i,y+j].join(','))||[])if(dist(p,v.p)<=r)out.add(v.l);return out}
 for(const h of residentialHubs){const a=nearby(h.p,reach(h.p));if(a.size===1){const l=a.values().next().value;lost.set(l,(lost.get(l)||0)+h.n)}}
 return routes.map(l=>{const stops=lineStops(l);let unique=0;const alt=new Set();for(const i of stops){const a=nearby(l.path[i],reach(l.path[i]));a.delete(l);if(!a.size)unique++;for(const q of a)alt.add(q.name)}const board=l.dailyBoardings??null,interval=Number(l.interval),km=Number(l.km),vehicleKm=servicePeriodModel.vehicleKm(l,cycleKm(l),18,currentDirections(l)?.map(v=>v?.km));let passengerKm=null;if(Array.isArray(l.loads)&&l.loads.length===48){passengerKm=0;for(const a of l.loads){let n=0;for(let i=0;i<l.path.length-1;i++){n+=Number(a[i])||0;passengerKm+=Math.max(0,n)*dist(l.path[i],l.path[i+1])}}}const efficiency=board!==null&&vehicleKm>0?board/vehicleKm:null,pop=residentialHubs.length?lost.get(l)||0:null,low=board!==null&&(board<20||efficiency<.1);return {name:l.name,board,vehicleKm,efficiency,averageLoad:passengerKm!==null&&vehicleKm>0?passengerKm/vehicleKm:null,pop,unique,alternatives:[...alt],candidate:low&&pop===0&&unique===0,status:board===null?'Brak obliczeń':!low?'Poza progiem':pop===null?'Brak danych ludności':pop>0||unique>0?'Chronić dostępność':'Kandydat do weryfikacji'}}).sort((a,b)=>Number(b.candidate)-Number(a.candidate)||(a.efficiency??Infinity)-(b.efficiency??Infinity));
}
async function settlementPopulationReport(){
 const features=await cachedNetworkFeatures(),places=features.filter(f=>f.geometry?.type==='Point'&&f.properties?.tags?.name&&['city','town','village','hamlet','suburb','quarter','neighbourhood'].includes(f.properties.tags.place)).map(f=>({name:f.properties.tags.name,type:f.properties.tags.place,p:center(f),population:0,covered:0,stops:0,lines:new Set(),interval:null}));
 const grid=new Map(),bucket=p=>[Math.floor(p[0]*55.5),Math.floor(p[1]*35)],reach=accessModel();
 function put(p,v){const k=bucket(p).join(',');if(!grid.has(k))grid.set(k,[]);grid.get(k).push(v)}
 function near(p,r){const [x,y]=bucket(p),out=[],n=Math.ceil(r/2)+1;for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const v of grid.get([x+i,y+j].join(','))||[])if(dist(p,v.p)<=r)out.push(v);return out}
 for(const v of places)put(v.p,v);
 const nearest=p=>near(p,5).sort((a,b)=>dist(p,a.p)-dist(p,b.p))[0];
 const homes=residentialHubs.map(h=>({h,v:nearest(h.p)}));grid.clear();synchronizeStops(lines);const stops=new Map();for(const l of lines)for(const i of lineStops(l)){const p=l.path[i],k=stopKey(p),v=stops.get(k)||{p,lines:[]};v.lines.push(l);stops.set(k,v)}
 for(const v of stops.values()){put(v.p,v)}
 for(const {h,v} of homes){if(!v)continue;v.population+=h.n;const nearby=near(h.p,reach(h.p));if(nearby.length)v.covered+=h.n;for(const stop of nearby)for(const l of stop.lines){v.lines.add(l.name);if(Number(l.interval)>0)v.interval=Math.min(v.interval??Infinity,Number(l.interval))}}
 grid.clear();for(const v of places)put(v.p,v);for(const stop of stops.values()){const v=nearest(stop.p);if(v)v.stops++}
 return {unassigned:homes.filter(x=>!x.v).reduce((n,x)=>n+x.h.n,0),rows:places.map(v=>({...v,lines:[...v.lines],coverage:v.population?100*v.covered/v.population:null})).sort((a,b)=>b.population-a.population)};
}
async function workplaceCoverageReport(){
 const get=async url=>{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error(url+' HTTP '+r.status);return r.json()};
 const [work,manual]=await Promise.all([get('/api/workplaces.php'),get('/api/manual-generators.php')]);
 synchronizeStops(lines);const stops=new Map();for(const l of lines)for(const i of lineStops(l)){const p=l.path[i],k=stopKey(p),v=stops.get(k)||{p,lines:[]};v.lines.push({name:l.name,interval:l.interval});stops.set(k,v)}
 const jobs=work.features.map(f=>({id:f.id,p:center(f),name:f.properties.name||f.id,kind:f.properties.kind,employees:Number(f.properties.employees)||0,shifts:f.properties.shifts||[]}));for(const g of manual)if(g.enabled!==false)jobs.push({id:'manual/'+g.id,p:[g.lat,g.lon],name:g.name,kind:g.kind,employees:Number(g.employees)||0,shifts:g.shifts||[]});
 const preschoolAliases=new Map(),preschoolStaff=new Map();for(const [id,d] of Object.entries(poiDiagnostics))if(d.kind==='kindergarten'&&d.staffId){preschoolStaff.set(id,d.staffId);for(const alias of d.aliases||[])preschoolAliases.set(String(alias),id)}
 const share=transitShareModel(),reach=accessModel(),byId=new Map();for(const f of flows){if(f.kind!=='work'||f.poiId==null)continue;const list=byId.get(f.poiId)||[];list.push(f);byId.set(f.poiId,list)}
 return jobs.filter(j=>j.p&&j.employees>0).filter(j=>{const id=preschoolAliases.get(String(j.id))??String(j.id);return !preschoolStaff.has(id)||preschoolStaff.get(id)===j.id}).map(j=>({...j,id:preschoolAliases.get(String(j.id))??j.id})).map(j=>{let nearest=Infinity;const nearby=new Map(),radius=reach(j.p);for(const v of stops.values()){const d=dist(j.p,v.p);nearest=Math.min(nearest,d);if(d<=radius)for(const l of v.lines)nearby.set(l.name,l.interval)}const diag=j.id?poiDiagnostics[j.id]:null,od=diag&&workDemandVersion===workDemandModel.VERSION?workDemandModel.stats(byId.get(j.id)||[],share,poiDiagnostics):null;const intervals=[...nearby.values()].filter(x=>Number(x)>0);return {...j,nearest:Number.isFinite(nearest)?Math.round(nearest*1000):null,radius:Math.round(radius*1000),lines:[...nearby.keys()],bestInterval:intervals.length?Math.min(...intervals):null,assigned:diag?.workersAssigned??null,trips:od?.total??null,potential:od?.potential??null,peakIn:od?.peakIn??null,peakOut:od?.peakOut??null,transitShare:od?.total>0?100*od.potential/od.total:null,shifts:diag?.workShifts??j.shifts,status:!nearby.size?'Brak przystanku w zasięgu':Math.min(...intervals)>30?'Rzadkie kursy':'Przystanek dostępny'}}).sort((a,b)=>a.lines.length-b.lines.length||b.employees-a.employees);
}

function kindergartenReport(){
 const records=new Map();for(const f of flows)if(f.kind==='kindergarten'&&f.poiId!=null){const id=String(f.poiId),rows=records.get(id)||[];rows.push(f);records.set(id,rows)}
 const share=transitShareModel();return Object.entries(poiDiagnostics).filter(([,d])=>d.kind==='kindergarten').map(([id,d])=>{const stats=kindergartenDemandModel.stats(records.get(id)||[],share);return {id,name:d.name||id,p:d.position,children:d.childrenDeclared,assigned:d.childrenAssigned,workers:d.workersDeclared??null,workerAssigned:d.workersAssigned??null,trips:stats.trips,potential:stats.potential,peakIn:Math.max(0,...stats.hours.map(h=>h.potentialIn)),peakOut:Math.max(0,...stats.hours.map(h=>h.potentialOut))}})
}
let shareCache=null,generatorRankCache=null,generatorRankingView=null;
function transitShareModel(){
 const base=Number(modeShare.value)/100,weights=travellerWeights(),dynamic=dynamicShare.checked,diagnostics=poiDiagnostics,signature=JSON.stringify([base,dynamic,weights,travellerComposition(),generatorOverrides]);
 if(shareCache&&shareCache.flows===flows&&shareCache.hubs===residentialHubs&&shareCache.diagnostics===diagnostics&&shareCache.signature===signature)return shareCache.share;
 const bins=new Map(residentialHubs.map(h=>[key(h.p),h])),cache=new Map(),curve=[[0,.25],[204,.5],[604,.75],[2301,1],[4858,1.5],[7292,2],[8626,2.5],[10139,3]];
 function local(p){const k=p.join(',');if(cache.has(k))return cache.get(k);const [x,y]=cell(p);let n=0;for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){const h=bins.get([x+i,y+j].join(','));if(h&&dist(p,h.p)<=.5)n+=h.n}let v=3;for(let i=1;i<curve.length;i++){const [a,b]=curve[i-1],[c,d]=curve[i];if(n<=c){v=b+(d-b)*(n-a)/(c-a);break}}cache.set(k,v);return v}
 const density=f=>{if(!dynamic)return 1;const home=['work','school','kindergarten'].includes(f.kind)?workDemandModel.homeIndex(f,diagnostics):null;return home===null?Math.sqrt(local(f.a)*local(f.b)):local(home===0?f.a:f.b)};
 const share=travellerShareModel.create(flows,{target:base,key,weights,diagnostics,density,composition:travellerComposition(),overrides:generatorOverrides});shareCache={flows,hubs:residentialHubs,diagnostics,signature,share};return share;
}
function transitTotal(records){const share=transitShareModel();return records.reduce((n,f)=>n+f.n*share(f),0)}
function accessModel(){
 const bins=new Map(residentialHubs.map(h=>[key(h.p),h])),cache=new Map(),max=Math.max(.05,Number(access.value)/1000||1),min=Math.min(max,Math.max(.05,Number(minAccess.value)/1000||.2)),scale=Math.max(1,Number(densityScale.value)||700);
 return p=>{const k=p.join(',');if(cache.has(k))return cache.get(k);const [x,y]=cell(p);let n=0;for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){const h=bins.get([x+i,y+j].join(','));if(h&&dist(p,h.p)<=.5)n+=h.n}const v=Math.max(min,max/(1+Math.pow(n/scale,.9)));cache.set(k,v);return v};
}
// Cache actual demand/residential cells for the shared-stop planner.
 // This is the geographic planning catchment; the final assignment and
 // protected workplace checks still use the real walking network.
let stopAccessContext=null;
function planningStopAccessCells(){
 const sig=[access.value,minAccess.value,densityScale.value].join('|');
 if(stopAccessContext?.flows!==flows||stopAccessContext.hubs!==residentialHubs||stopAccessContext.diagnostics!==poiDiagnostics||stopAccessContext.sig!==sig){
  const points=demandPoints();
  for(const h of residentialHubs)if(h.n>0)points.set(key(h.p),h.p);
  for(const h of Object.values(poiDiagnostics))if(h.position&&(h.workersAssigned>0||h.studentsAssigned>0||h.railAssigned>0))points.set(key(h.position),h.position);
  const reach=accessModel(),range=Math.ceil(Math.max(.05,Number(access.value)/1000||1)*10)+1,cache=new Map();
  const find=p=>{const k=stopKey(p);if(cache.has(k))return cache.get(k);const [x,y]=cell(p),out=[];for(let i=-range;i<=range;i++)for(let j=-range;j<=range;j++){const id=(x+i)+','+(y+j),q=points.get(id);if(q&&dist(p,q)<=reach(q))out.push(id)}
   if(cache.size>=30000)cache.delete(cache.keys().next().value);cache.set(k,out);return out};
  stopAccessContext={flows,hubs:residentialHubs,diagnostics:poiDiagnostics,sig,find,available:points.size>0};
 }
 return stopAccessContext.available?stopAccessContext.find:null;
}
// Stops are stored as ordered path vertex indices; regenerate after geometry changes.
let stopDemandSource=null,stopDemandBins=new Map(),automaticStops=new WeakMap(),automaticStopContext=null;
function baseLineStops(l){
 const path=l.path;if(path.length<2)return [0];
 if(Array.isArray(l.stops)&&l.stops.length>=2&&l.stops[0]===0&&l.stops.at(-1)===path.length-1&&l.stops.every((i,j)=>Number.isInteger(i)&&i>=0&&i<path.length&&(!j||i>l.stops[j-1])))return l.stops;
 if(stopDemandSource!==flows){stopDemandSource=flows;stopDemandBins=new Map();automaticStops=new WeakMap();automaticStopContext=null;for(const f of flows){for(const p of [f.a,f.b]){const k=key(p);stopDemandBins.set(k,(stopDemandBins.get(k)||0)+Math.max(0,Number(f.n)||0))}}}
 const sig=[access.value,minAccess.value,densityScale.value].join('|');
 if(automaticStopContext?.sig!==sig||automaticStopContext?.hubs!==residentialHubs){automaticStops=new WeakMap();automaticStopContext={sig,hubs:residentialHubs,reach:accessModel(),scores:networkPerformance.boundedMemo(100000,100000)}}
 const cached=automaticStops.get(path);if(cached?.sig===sig)return cached.out;
 const {reach,scores:scoreMemo}=automaticStopContext,km=[0],scores=[];for(let i=1;i<path.length;i++)km.push(km[i-1]+dist(path[i-1],path[i]));
 for(const p of path){const [x,y]=cell(p);scores.push(scoreMemo.get(x+','+y,()=>{let score=0;for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){const n=stopDemandBins.get([x+dx,y+dy].join(','))||0;score+=n/(1+dx*dx+dy*dy)}return score},()=>1))}
 const out=[0];let last=0;while(last<path.length-1){const spacing=Math.max(.35,Math.min(1.2,reach(path[last])*1.2));if(km.at(-1)-km[last]<=spacing*1.25)break;let best=-1,value=-Infinity;for(let i=last+1;i<path.length-1;i++){const gap=km[i]-km[last];if(gap>spacing*1.3&&best>=0)break;if(gap<spacing)continue;if(km.at(-1)-km[i]<spacing*.8)break;if(scores[i]<5)continue;const v=Math.log1p(scores[i])-2*Math.abs(gap-spacing)/spacing;if(v>value){best=i;value=v}}if(best<0)break;out.push(best);last=best}out.push(path.length-1);
 const real=networkStopModel.realIndices(path,busGraph?.stopCatalogue?.catalogue);
 // The existing OSM stops and terminals are considered first.
 const find=planningStopAccessCells(),selected=new Set([0,path.length-1,...real]),covered=new Set();
 if(find)for(const i of selected)for(const k of find(path[i]))covered.add(k);
 for(const i of out){
  if(selected.has(i))continue;
  if([...selected].some(j=>Math.abs(km[i]-km[j])<.25))continue;
  const cells=find?.(path[i]);
  if(cells&&!cells.some(k=>!covered.has(k)))continue;
  selected.add(i);if(cells)for(const k of cells)covered.add(k);
 }
 const preferred=[...selected].sort((a,b)=>a-b);
 automaticStops.set(path,{sig,out:preferred});return preferred;
}
const stopKey=p=>p.map(x=>x.toFixed(5)).join(',');
let sharedStopIndex=new WeakMap();
function manualForwardStops(l){
 const v=l.manualDirections&&currentDirections(l)?.[0],pts=v?.stopPositions||v?.stops;
 if(!pts?.length)return null;
 const indices=[];let from=0;
 for(const p of pts){const i=l.path.findIndex((q,j)=>j>=from&&stopKey(q)===stopKey(p));if(i<0)return null;indices.push(i);from=i}
 if(indices[0]!==0||indices.at(-1)!==l.path.length-1)return null;
 return [...new Set(indices)];
}
function synchronizeStops(routes){
 sharedStopIndex=new WeakMap();
 for(const l of routes){const excluded=new Set(l.excludedStops||[]);const indices=manualForwardStops(l)||baseLineStops(l).filter(i=>i===0||i===l.path.length-1||!excluded.has(stopKey(l.path[i])));sharedStopIndex.set(l,[...new Set(indices)].sort((a,b)=>a-b));}
}
function lineStops(l){return sharedStopIndex.get(l)||baseLineStops(l);}
function stopAccessCells(l,reach,points){
 const result=new Map();for(const i of lineStops(l)){const p=l.path[i],[x,y]=cell(p),range=Math.ceil(Math.max(.2,Number(access.value)/1000||1)*10);for(let dx=-range;dx<=range;dx++)for(let dy=-range;dy<=range;dy++){const k=[x+dx,y+dy].join(','),a=points.get(k);if(!a)continue;const d=dist(a,p);if(d<=reach(a)&&(!result.has(k)||d<result.get(k).d))result.set(k,{i,d})}}return new Map([...result].map(([k,v])=>[k,v.i]));
}
function assignmentAccessCells(l,walking,points,stops,cache){
 const result=[],range=Math.ceil(walking.max*10);
 for(const i of stops){const p=l.path[i],ck=p.join(',');let candidates=cache.get(ck);if(!candidates){candidates=[];const [x,y]=cell(p);for(let dx=-range;dx<=range;dx++)for(let dy=-range;dy<=range;dy++){const k=[x+dx,y+dy].join(','),a=points.get(k);if(!a)continue;const d=dist(a,p),factor=walking.factor(d);if(factor>0)candidates.push([k,d,factor])}cache.set(ck,candidates)}for(const [k,d,factor] of candidates)result.push([k,i,d,factor])}
 return result;
}
function routeAccessCells(path,reach,points){
 const result=new Map(),bins=points;
 for(let i=0;i<path.length;i++){const p=path[i],q=path[Math.min(i+1,path.length-1)],steps=Math.max(1,Math.ceil(dist(p,q)/.1));for(let j=0;j<=steps;j++){const t=j/steps,v=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t],[x,y]=cell(v),range=Math.ceil(Math.max(.2,Number(access.value)/1000||1)*10);for(let dx=-range;dx<=range;dx++)for(let dy=-range;dy<=range;dy++){const k=[x+dx,y+dy].join(','),a=bins.get(k);if(!a)continue;const d=dist(a,v);if(d<=reach(a)&&(!result.has(k)||d<result.get(k).d))result.set(k,{i:j<steps/2?i:Math.min(i+1,path.length-1),d})}}}
 return new Map([...result].map(([k,v])=>[k,v.i]));
}
function demandPoints(){const p=new Map();for(const f of flows){p.set(key(f.a),f.a);p.set(key(f.b),f.b)}return p}

// First law of Matomi: headway must not exceed estimated walking time between terminals.
let matomiGraph=null;const matomiCache=new Map();
async function prepareMatomiGraph(){if(matomiGraph)return;const features=await cachedNetworkFeatures();const walk=features.filter(f=>{const t=f.properties?.tags||{};return t.highway&&!['motorway','motorway_link','trunk','trunk_link','construction','proposed','raceway'].includes(t.highway)&&!['no','private'].includes(t.foot)&&(['yes','designated','permissive'].includes(t.foot)||!['no','private'].includes(t.access))}).map(f=>({...f,properties:{...f.properties,categories:['road'],tags:{...f.properties.tags,highway:'road'}}}));matomiGraph=demandRoadGraph(walk);}
function matomiWalkMinutes(l){const loop=l.circular===true||stopKey(l.path[0])===stopKey(l.path.at(-1));const points=loop?lineStops(l).map(i=>l.path[i]):[l.path[0],l.path.at(-1)];const signature=JSON.stringify(points);if(matomiCache.has(signature))return matomiCache.get(signature);if(!matomiGraph)return dist(l.path[0],l.path.at(-1))*60/4.5;let max=0;for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){if(stopKey(points[i])===stopKey(points[j]))continue;const r=matomiGraph.route(points[i],points[j]);if(!r)return Infinity;max=Math.max(max,(r.km+dist(points[i],r.path[0])+dist(points[j],r.path.at(-1)))*60/4.5)}matomiCache.set(signature,max);return max;}
const matomiStatus=l=>servicePeriodModel.matomiStatus(l,matomiWalkMinutes(l));
const violatesMatomi=l=>matomiStatus(l).warning;
async function enforceMatomi(routes,report){await prepareMatomiGraph();
 let next=routes.slice(),removed=0,merged=0;
 const maxLength=Number(maxKm.value)||40,point=p=>p.map(x=>Number(x).toFixed(7)).join(','),rank={main:0,secondary:1,peripheral:2};
 if(!busGraph){await report('Prawo Matomiego: wczytywanie grafu drogowego');const response=await fetch('/api/walbrzych.php');if(!response.ok)throw Error('HTTP '+response.status);busGraph=demandRoadGraph((await response.json()).features,true,true)}
 const initialCount=next.length,failed=new Set(),links=new Map();let round=0;
 while(next.length&&round<initialCount){
 round++;await report('Prawo Matomiego: iteracja '+round+'/'+initialCount+'; pozostało '+next.length+' linii');
 const bad=next.filter(violatesMatomi);if(!bad.length)break;
 const candidates=[];
 for(const a of bad){await new Promise(r=>setTimeout(r,0));for(const b of next){if(a===b||a.km+b.km>maxLength)continue;
 for(const A of [a.path,[...a.path].reverse()])for(const B of [b.path,[...b.path].reverse()]){
 const gap=dist(A.at(-1),B[0]);if(gap>3)continue;
 const walk=dist(A[0],B.at(-1))*60/4.5;
 if(walk<=Math.max(matomiWalkMinutes(a),matomiWalkMinutes(b)))continue;
 const id=[a.name,b.name,point(A[0]),point(B.at(-1)),a.path.length,b.path.length].join('|');if(!failed.has(id))candidates.push({a,b,A,B,gap,id,score:walk/(1+gap)});
 }}}
 candidates.sort((a,b)=>b.score-a.score);let accepted=false,attempt=0;
 for(const {a,b,A,B,gap,id} of candidates){
 failed.add(id);
 if(++attempt%5===1)await report('Prawo Matomiego: wariant '+attempt+'/'+candidates.length+'; połączono '+merged+'; odrzucono '+removed);
 let path;if(point(A.at(-1))===point(B[0]))path=A.concat(B.slice(1));else{const lk=point(A.at(-1))+'|'+point(B[0]);if(!links.has(lk)){if(links.size>=2000)links.clear();links.set(lk,busGraph.route(A.at(-1),B[0]))}const link=links.get(lk);if(!link||link.km>3||point(link.path[0])!==point(A.at(-1))||point(link.path.at(-1))!==point(B[0]))continue;path=A.concat(link.path.slice(1),B.slice(1))}
 const km=path.slice(1).reduce((n,p,i)=>n+dist(path[i],p),0);if(km>maxLength||new Set(path.map(point)).size!==path.length)continue;
 const keep=(rank[a.tier]??3)<=(rank[b.tier]??3)?a:b,drop=keep===a?b:a;
 const combined={...keep,path,km,interval:Math.min(a.interval,b.interval),demand:(Number(a.demand)||0)+(Number(b.demand)||0)};delete combined.waypoints;
 const trial=next.filter(l=>l!==a&&l!==b).map(l=>({...l}));trial.push(combined);
 if(!preservesComponents(networkComponents(next),networkComponents(trial),new Map([[drop.name,keep.name]])))continue;
 // Allow intermediate extensions that still violate the law, provided both terminal reach and route count improve.
 next=trial;merged++;accepted=true;await report('Prawo Matomiego: połączono '+a.name+' + '+b.name+'; razem '+merged+' połączeń; częstotliwości tymczasowe');break;
 }
 if(accepted)continue;
 const reach=accessModel(),points=demandPoints(),coverage=new Map(),counts=new Map();
 for(const l of next){const cells=routeAccessCells(l.path,reach,points);coverage.set(l,cells);for(const k of cells.keys())counts.set(k,(counts.get(k)||0)+1)}
 let dropped=0;
 for(const l of bad){const cells=coverage.get(l);if([...cells.keys()].some(k=>counts.get(k)<=1))continue;
 const trial=next.filter(x=>x!==l);if(!trial.length||!preservesComponents(networkComponents(next),networkComponents(trial)))continue;
 next=trial;for(const k of cells.keys())counts.set(k,counts.get(k)-1);removed++;dropped++}
 if(!dropped){await report('Prawo Matomiego: zachowano '+bad.length+' linii wymaganych dla dostępności');break;}
 await report('Prawo Matomiego: brak dalszych połączeń; odrzucono '+removed+' linii; pozostało '+next.length);
 }
  // Explicit exception: short routes remaining after merging are removed even if they have exclusive coverage.
 const short=next.filter(l=>l.km<2&&violatesMatomi(l));if(short.length){const rejected=new Set(short);next=next.filter(l=>!rejected.has(l));removed+=short.length;await report('Prawo Matomiego: automatycznie usunięto krótkie linie (<2 km): '+short.map(l=>l.name).join(', '));}if(next.length&&(merged||removed)){await report('Końcowe przypisanie podróży po prawie Matomiego');await frequencyPlan(next);}
 return {routes:next,removed,merged};
}
const lineDiagnostics=new WeakMap();
const simulationReports=createSimulationReports({
 matomiStatus,currentDirections,lineStops,stopKey,networkReport,removalCandidates,settlementPopulationReport,workplaceCoverageReport,kindergartenReport,railReport,
 gapInfo,fleetTypes,fleetCount,lineDiagnostics,stopRelation,key:p=>key(p),map,L,
 getLines:()=>lines,getReports:()=>({latestReport,previousReport}),getOccupancy:()=>Number(occupancy.value),cycleKm,getMissedSnapshot:()=>missedPayload(),getGeneratorRanking:generatorRankingData
});
reportButton.onclick=()=>simulationReports.openNetworkReport();
function lineAnalysisSvg(line,d,rows,marked=[],analysisY=0){const p=line.path,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])),labels={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura'},palette={work:'#2563eb',school:'#9333ea',kindergarten:'#a855f7',shop:'#059669',clinic:'#dc2626',hospital:'#be123c',office:'#64748b',rail:'#4338ca',tourism:'#b45309'};let svg='';
 const T=(x,y,t,size=16,extra='')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" '+extra+'>'+esc(t)+'</text>';
 if(!d){svg+=T(35,analysisY+65,'Brak szczegółowej analizy – przelicz zapotrzebowanie sieci.')}else{
 svg+=T(35,analysisY+62,'Bezpośrednio: '+Math.round(d.direct||0)+' · Z przesiadką: '+Math.round(d.transfer||0)+' wejść/dobę');
 const hours=Array.isArray(d.hours)&&d.hours.length===24?d.hours:null;
 svg+=T(35,analysisY+100,'Maksymalny potok godzinowy na odcinku [os./h] – oba kierunki',19,'font-weight="bold"');
 if(hours){const x=85,y=analysisY+365,w=1420,h=225,max=Math.max(4,Math.ceil(Math.max(0,...hours.flat())/4)*4),step=w/24;for(let j=0;j<=4;j++){const yy=y-h*j/4;svg+='<path d="M'+x+' '+yy+'H'+(x+w)+'" stroke="#dbe1e7"/>'+T(x-8,yy+4,Math.round(max*j/4),12,'text-anchor="end"')}for(let j=0;j<24;j++){for(let k=0;k<2;k++){const v=Number(hours[j][k])||0,bh=h*v/max;svg+='<rect x="'+(x+j*step+5+k*(step/2-3))+'" y="'+(y-bh)+'" width="'+(step/2-5)+'" height="'+bh+'" fill="'+(k?'#0f766e':'#2563eb')+'"/>'}svg+=T(x+(j+.5)*step,y+18,String(j).padStart(2,'0'),12,'text-anchor="middle"')}svg+=T(85,y+43,'■ A → B',15,'fill="#2563eb"')+T(210,y+43,'■ B → A',15,'fill="#0f766e"')}else svg+=T(35,analysisY+150,'Brak danych godzinowych dla obu kierunków.');
 if(d.peak?.n>=.5)svg+=T(35,analysisY+445,'Najbardziej obciążony odcinek (między przystankami, pomarańczowy): '+Math.round(d.peak.n)+' os./h · godz. '+d.peak.h+':00 · '+(d.peak.dir?'B → A':'A → B'),18,'font-weight="bold"');
 svg+=T(35,analysisY+485,'Cele podróży – wejścia na linię według rodzaju',19,'font-weight="bold"');const purposes=Object.entries(d.purposes||{}).sort((a,b)=>b[1]-a[1]),maxP=Math.max(1,...purposes.map(v=>v[1]));for(const [j,[k,n]] of purposes.entries()){const yy=analysisY+510+j*19;svg+=T(35,yy+12,labels[k]||k,13)+'<rect x="200" y="'+yy+'" width="'+(1100*n/maxP)+'" height="13" fill="'+(palette[k]||'#64748b')+'"/>'+T(210+1100*n/maxP,yy+12,Math.round(n),13)}
 if(marked.length)svg+=T(35,analysisY+680,'C – rozpoznane obiekty w komórkach źródłowych lub docelowych największych relacji OD (orientacyjnie)',15);
 for(const [j,v] of marked.entries())svg+=T(35,analysisY+705+j*23,'C'+(j+1)+' · '+v.name+' · '+labels[v.kind]+' · '+Math.round(v.n)+' wejść/dobę w relacjach komórki',14,'fill="'+palette[v.kind]+'"');
 }if(d){const top=analysisY+740+marked.length*23;svg+=T(35,top,'Profil obciążenia między przystankami – godzina szczytu',22,'font-weight="bold"');const hour=d.peak?.h,loads=line.loads;if(Number.isInteger(hour)&&loads?.[hour*2]&&loads?.[hour*2+1]&&rows.length>1){const km=[0];for(let i=1;i<p.length;i++)km.push(km[i-1]+dist(p[i-1],p[i]));const series=[0,1].map(dir=>{const arr=loads[hour*2+dir];let n=0;const sums=p.map((_,i)=>n+=Number(arr[i])||0);return rows.slice(0,-1).map((r,j)=>{let max=0;for(let i=r.i;i<rows[j+1].i;i++)max=Math.max(max,sums[i]);return max})});const max=Math.max(4,Math.ceil(Math.max(0,...series.flat())/4)*4),x=85,y=top+275,w=1420,h=210,X=i=>x+w*km[i]/Math.max(.001,km.at(-1)),Y=n=>y-h*n/max;svg+=T(35,top+30,'Godz. '+hour+':00 · maksymalny potok na odcinku [os./h]',16);for(let j=0;j<=4;j++){const yy=Y(max*j/4);svg+='<path d="M'+x+' '+yy+'H'+(x+w)+'" stroke="#dbe1e7"/>'+T(x-8,yy+4,Math.round(max*j/4),12,'text-anchor="end"')}for(let dir=0;dir<2;dir++){let path='M'+X(rows[0].i)+' '+Y(0);for(let j=0;j<series[dir].length;j++)path+='V'+Y(series[dir][j])+'H'+X(rows[j+1].i);path+='V'+Y(0);svg+='<path d="'+path+'" fill="none" stroke="'+(dir?'#0f766e':'#2563eb')+'" stroke-width="3"/>'}let last=-Infinity;for(const r of rows){const xx=X(r.i);svg+='<path d="M'+xx+' '+y+'v6" stroke="#64748b"/>';if(xx-last>23||r===rows.at(-1)){svg+=T(xx,y+19,r.n,12,'text-anchor="middle"');last=xx}}svg+=T(85,y+48,'■ A → B',15,'fill="#2563eb"')+T(210,y+48,'■ B → A',15,'fill="#0f766e"')+T(85,y+75,'Oś pozioma: odległość od krańca A; numery według wykazu przystanków.',14)}else svg+=T(35,top+35,'Brak danych odcinkowych – przelicz zapotrzebowanie sieci.')}

return svg;}
function showLineDiagnostics(line){simulationReports.showReportLine(line)}
let cancelAssignment=null;
const cancelAssignmentButton=document.createElement('button');cancelAssignmentButton.textContent='Przerwij przypisywanie podróży';cancelAssignmentButton.hidden=true;progressDock.append(cancelAssignmentButton);cancelAssignmentButton.onclick=()=>cancelAssignment?.();
const assignmentProfile=document.createElement('details');const assignmentProfileTitle=document.createElement('summary');assignmentProfileTitle.textContent='Profiler ostatniej iteracji';assignmentProfile.append(assignmentProfileTitle);const assignmentProfileBody=document.createElement('div');assignmentProfile.append(assignmentProfileBody);progressDock.append(assignmentProfile);let assignmentGeometryCache=null,assignmentAccessCache=null;
// A small handshake distinguishes script-loading problems from geometry transfer
// or calculation failures. Send only exact stop vertices and transferable road buffers.
const assignmentWorkerUrl='/simulation/assignment-worker.js?v=29';
async function roadWorkerJob(plans,features,{access=null,tick=async()=>{},registerCancel=null}={}){
 const label=access?'Worker dojść pieszych':'Worker przesiadek';
 const stopPlans=plans.map(({l,stops})=>({l:{path:Object.fromEntries(stops.map(i=>[i,l.path[i]]))},stops}));
 let cancelled=false,cancelCurrent=null;
 const cancel=()=>{cancelled=true;cancelCurrent?.(Error('Przerwano obliczanie dojść pieszych'))};
 registerCancel?.(cancel);
 const run=()=>new Promise((resolve,reject)=>{
  let w,settled=false,ready=false,timer,last='ładowanie skryptów workera';
  const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);w?.terminate();cancelCurrent=null;if(error)reject(error);else resolve(result)};
  cancelCurrent=finish;if(cancelled){finish(Error('Przerwano obliczanie dojść pieszych'));return}
  try{w=new Worker(assignmentWorkerUrl)}catch(e){finish(Error(label+': '+e.message+' · etap: '+last));return}
  const fail=(message,interrupted=false)=>{const e=Error(label+': '+message+' · etap: '+last);e.workerInterrupted=interrupted;finish(e)};
  w.onerror=e=>fail((e.message||'proces został przerwany (możliwy brak pamięci)')+(e.lineno?' · wiersz '+e.lineno:''),!e.message);
  w.onmessageerror=()=>fail('Błąd przesłania danych');
  w.onmessage=async({data:d})=>{
   if(settled)return;
   try{
    if(d.ready){
     if(ready)return;
     if(d.version!==29){fail('Nieaktualna wersja skryptu; odśwież stronę');return}
     ready=true;clearTimeout(timer);last='pakowanie współrzędnych dróg i przystanków';
     await tick(last,0,1);if(settled||cancelled)return;
     const walkingFeatures=walkingGraphModel.packRoadGeometry(features,!access),transfer=[walkingFeatures.coords.buffer,walkingFeatures.offsets.buffer];
     let input=null;
     if(access){let elevation=access.elevation;if(elevation?.values){const values=elevation.values.slice();elevation={...elevation,values};transfer.push(values.buffer)}input={points:access.points,curve:access.curve,walkPairs:access.walkPairs,directWalkLimit:access.directWalkLimit,maxBytes:access.maxBytes,elevation}}
     last='przesyłanie '+(walkingFeatures.coords.byteLength/1048576).toFixed(1)+' MiB współrzędnych dróg';
     w.postMessage({plans:stopPlans,access:input,buildAccess:!!access,buildOnly:!access,walkingFeatures},transfer);
    }else if(d.error)fail(d.error);
    else if(d.done)finish(null,access?d.access:d.geometry);
    else if(d.progress){last=d.label;await tick(d.label,d.n,d.total)}
   }catch(e){if(!settled)fail(e.message)}
  };
  timer=setTimeout(()=>fail('Brak odpowiedzi po uruchomieniu (sprawdź dostępność skryptów i pamięć przeglądarki)'),30000);
  try{w.postMessage({probe:true})}catch(e){fail(e.message)}
 });
 try{
  try{return await run()}catch(e){
   if(cancelled||!e.workerInterrupted)throw e;
   console.warn('Ponowienie workera po przerwaniu procesu',e);
   await tick('Worker przerwany — ponawiam obliczenia bez zmiany modelu',0,1);
   await new Promise(r=>setTimeout(r,250));if(cancelled)throw Error('Przerwano obliczanie dojść pieszych');
   return await run();
  }
 }finally{cancelCurrent=null;registerCancel?.(null)}
}

async function assignInWorker(plans,flows,share,tick,access){
 // Send only routing inputs, never a previous iteration's loads or diagnostic data.
 const routingPlans=plans.map(({l,stops})=>({l:{name:l.name,path:l.path,interval:l.interval,oneWay:l.oneWay,circular:l.circular,directionTimes:currentDirections(l)?.map(v=>v?.path?.length?{km:v.km,stopKm:v.stopKm}:null)||null,municipality:l.municipality},stops}));
 const groups=new Map();for(const f of flows){const k=key(f.a);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(f)}
 const workers=[];let cancelled=false;
 cancelAssignmentButton.hidden=false;
 try{
 const signature=JSON.stringify(plans.map(p=>[p.l.path,p.stops]));
 if(assignmentGeometryCache?.signature!==signature)assignmentGeometryCache=null;
 const elevation=await loadWalkingElevation();access={...access,elevation};
 // Only actual OD pairs whose straight-line lower bound fits the walking horizon.
 const walkPairs=Array.from({length:access.points.length},()=>[]),pointIds=new Map(access.points.map(([k],i)=>[k,i])),walkMax=access.directWalkLimit*4.5/60;
 if(walkMax>0){for(const [a,group] of groups){const i=pointIds.get(a),dest=new Set(),p=access.points[i]?.[1];if(!p)continue;for(const f of group){const j=pointIds.get(key(f.b)),q=access.points[j]?.[1];if(j!==i&&q&&Math.hypot((p[0]-q[0])*111,(p[1]-q[1])*70)<=walkMax)dest.add(j)}walkPairs[i]=[...dest].sort((a,b)=>a-b)}}
 access.walkPairs=walkPairs;
 const pointSignature=JSON.stringify(access.points),curveSignature=JSON.stringify(['walking-network-v1','walk-choice-v1',access.curve,elevation?.version,access.directWalkLimit,walkPairs]);
 if(!assignmentAccessCache||assignmentAccessCache.signature!==signature||assignmentAccessCache.pointSignature!==pointSignature||assignmentAccessCache.curveSignature!==curveSignature){
  assignmentAccessCache=null;
  const packed=await roadWorkerJob(routingPlans,await cachedNetworkFeatures(),{access,tick:(label,n,total)=>tick(label+' · 1 wątek'+(elevation?' · NMT':' · bez NMT'),n,total),registerCancel:fn=>cancelAssignment=fn});
  console.info('Indeks dojść pieszych',packed?.graphStats);
  assignmentAccessCache={signature,pointSignature,curveSignature,packed};
 }
 const packed=assignmentAccessCache.packed;if(!packed)throw Error('Indeks rzeczywistych dojść przekracza limit pamięci; zmniejsz maksymalny zasięg dojścia.');
 if(!assignmentGeometryCache||assignmentGeometryCache.signature!==signature){
 const geometry=await roadWorkerJob(routingPlans,await cachedNetworkFeatures(),{tick,registerCancel:fn=>cancelAssignment=fn});
 assignmentGeometryCache={signature,geometry};
 }
 // Restore up to eight workers; reduce concurrency only if estimated private buffers exceed the budget.
 const shared=!!packed&&typeof SharedArrayBuffer==='function'&&packed.offsets.buffer instanceof SharedArrayBuffer,MiB=1048576;
 const geometryBytes=assignmentGeometryCache.geometry.reduce((n,a)=>n+a.byteLength,0),loadsBytes=plans.reduce((n,p)=>n+(p.l.path.length+1)*48*8,0);
 const privateBytes=loadsBytes+24*MiB+(shared?0:(packed?.bytes||0)+geometryBytes),budget=Math.max(128,Math.min(1024,(navigator.deviceMemory||8)*96))*MiB;
 const count=Math.max(1,Math.min(packed?8:2,Math.floor(budget/privateBytes),(navigator.hardwareConcurrency||4)-1,groups.size));
 const chunks=Array.from({length:count},()=>[]),sizes=new Array(count).fill(0),progress=chunks.map(()=>({n:0,total:0,label:''}));
 for(const g of [...groups.values()].sort((a,b)=>b.length-a.length)){const i=sizes.indexOf(Math.min(...sizes));for(const f of g)chunks[i].push(f);sizes[i]+=g.length}
 const results=await new Promise((resolve,reject)=>{
 cancelAssignment=()=>{cancelled=true;reject(Error('Przerwano przypisywanie podróży'))};
 const results=new Array(count);let finished=0,started=0;
 for(let i=0;i<count;i++){
 const w=new Worker(assignmentWorkerUrl);workers.push(w);
 w.onerror=e=>reject(Error(e.message||'Błąd workera'));
 w.onmessage=({data:d})=>{if(cancelled)return;if(d.error){reject(Error(d.error));return}
 if(d.done){w.terminate();results[i]=d;progress[i]={label:'Przypisywanie podróży',n:sizes[i],total:sizes[i]};if(++finished===count)resolve(results);return}
 if(d.progress){progress[i]=d;const assigning=progress.some(p=>p.label==='Przypisywanie podróży');const label=assigning?'Przypisywanie podróży':'Węzły przesiadkowe';const n=progress.reduce((v,p)=>v+(p.label===label?p.n:0),0),total=assigning?flows.length:progress.reduce((v,p)=>v+(p.total||0),0);if(assigning&&!started)started=performance.now();const sec=started?(performance.now()-started)/1000:0,rate=sec>1?n/sec:0;const extra=rate>0?' · '+Math.round(rate)+' /s · ETA '+Math.ceil((total-n)/rate/60)+' min':'';Promise.resolve(tick(label+' · '+count+' wątków'+extra,n,total)).catch(reject)}};
 w.postMessage({plans:routingPlans,flows:chunks[i],share,geometry:assignmentGeometryCache.geometry,access:packed||access,choicePenalty:access.choicePenalty,collectGroups:!!access.collectGroups,collectDetails:!!access.collectDetails,analysisMode:access.analysisMode||null});chunks[i]=null;
 }
 });
 const profile={};for(const part of results)for(const [k,v] of Object.entries(part.profile||{}))profile[k]=(profile[k]||0)+v;profile.graphEdges=assignmentGeometryCache.geometry.reduce((n,a)=>n+a.length/4,0);profile.records=flows.length;profile.workers=count;profile.accessRecords=packed?.records||0;profile.accessMiB=(packed?.bytes||0)/MiB;profile.accessPrecomputed=packed?1:0;profile.accessShared=shared?1:0;console.table(profile);const report=document.createElement('pre');report.style.whiteSpace='pre-wrap';report.textContent='Profiler przypisania (suma czasów workerów)\n'+Object.entries(profile).map(([k,v])=>k+': '+Math.round(v)).join('\n');assignmentProfileBody.replaceChildren(report);const merged=results[0];if(access.collectDetails){merged.flexibleBatches=results.map(r=>r.flexibleBatch);if(merged.flexibleBatches.some(b=>!b))throw Error('Worker nie zwrócił szczegółów wspólnych relacji');for(const r of results)delete r.flexibleBatch}for(const part of results.slice(1)){if(merged.demandGroups&&part.demandGroups)for(const [k,n] of part.demandGroups)merged.demandGroups.set(k,(merged.demandGroups.get(k)||0)+n);if(merged.analysisGroups&&part.analysisGroups)for(const [k,q] of part.analysisGroups){const p=merged.analysisGroups.get(k);if(!p)merged.analysisGroups.set(k,q);else{for(const t of ['potential','served','direct','changed','walked','minutes'])p[t]+=q[t];for(const t of ['from','to'])for(let j=0;j<2;j++)p[t][j]+=q[t][j]}}for(const [id,q] of Object.entries(part.railStations||{})){const r=(merged.railStations??={})[id]??={potential:0,walked:0,bus:0,unserved:0,lost:0};for(const k of Object.keys(r))r[k]+=q[k];}merged.direct+=part.direct;merged.changed+=part.changed;merged.walked+=part.walked;merged.unserved+=part.unserved;merged.unservedAccess+=part.unservedAccess;merged.lostAccess+=part.lostAccess;for(const f of part.missedFlows||[])merged.missedFlows.push(f);for(let i=0;i<plans.length;i++){const p=merged.plans[i],q=part.plans[i];p.dailyBoardings+=q.dailyBoardings;p.stopCounts??={};for(const [i,v] of Object.entries(q.stopCounts||{})){const a=p.stopCounts[i]??=[0,0];a[0]+=v[0];a[1]+=v[1]}for(let j=0;j<p.loads.length;j++)for(let k=0;k<p.loads[j].length;k++)p.loads[j][k]+=q.loads[j][k];const d=p.diag,e=q.diag;for(let h=0;h<48;h++){d.protectedHours[h]+=e.protectedHours[h];d.schoolHours[h]+=e.schoolHours[h];}d.direct+=e.direct;d.transfer+=e.transfer;for(const [k,n] of Object.entries(e.purposes))d.purposes[k]=(d.purposes[k]||0)+n;for(const [k,v] of e.od){if(d.od.has(k))d.od.get(k).n+=v.n;else d.od.set(k,v)}for(const [k,n] of e.jobs)d.jobs.set(k,(d.jobs.get(k)||0)+n)}}
 return merged;
 }finally{cancelled=true;for(const w of workers)w.terminate();cancelAssignment=null;cancelAssignmentButton.hidden=true}
}
let lastSavedMissed=null,missedSnapshot=null,missedQueue=Promise.resolve();function missedSignature(routes,format='stable'){
 const directions=l=>{const v=currentDirections(l);if(!v||format==='stable'||format==='raw')return v;
  // Older saves hashed object insertion order. Recover the known automatic
  // and manually-created direction order where PostgreSQL JSONB reordered it.
  if(l.manualDirections&&format==='automatic')return v;
  return v.map(d=>d?Object.assign(l.manualDirections?{path:d.path,km:d.km,stopKm:d.stopKm,stopPositions:d.stopPositions,stops:d.stops}:{path:d.path,km:d.km,stopKm:d.stopKm,stops:d.stops,stopPositions:d.stopPositions},d):null)
 };
 const data=['common-lines-v1','walking-network-v1','walk-choice-v1',directWalkMinutes(),workDemandVersion,poiCalculatedAt,modeShare.value,dynamicShare.checked,travellerShareModel.VERSION,travellerWeights(),travellerComposition(),generatorOverrides,walkingElevationVersion,walkingAccessModel().points,walkingChoiceWeight(),routes.map(l=>[l.name,l.path,lineStops(l),directions(l),l.oneWay,l.circular])];
 const str=JSON.stringify(data,format==='stable'?(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v:undefined);
 let h=2166136261;for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);return (h>>>0).toString(16)
}
function matchesMissedSnapshot(p,routes){if(!p)return false;if(p.signatureVersion===2)return p.signature===missedSignature(routes);return ['raw','automatic','manual'].some(format=>p.signature===missedSignature(routes,format))}
function missedPayload(){return missedSnapshot?{...missedSnapshot,stale:!matchesMissedSnapshot(missedSnapshot,lines)}:null}function saveMissedSnapshot(routes){if(!canEdit||!missedSnapshot||!matchesMissedSnapshot(missedSnapshot,routes))return;const payload=missedSnapshot;missedQueue=missedQueue.then(async()=>{if(!stateLoaded.unserved)await readState('unserved');await writeState('unserved',payload)}).catch(e=>{savedStatus.textContent='Nie zapisano nieobsługiwanych podróży: '+e.message})}let missedFlows=null,missedRoadCache=null,missedDrawVersion=0,missedGraph=null,missedFeatures=null;
const missedPane=map.createPane('unservedRoadFlows');missedPane.style.zIndex='420';missedPane.style.pointerEvents='auto';
const missedRenderer=L.canvas({pane:'unservedRoadFlows',tolerance:6}),missedLayer=L.layerGroup();layerControl.addOverlay(missedLayer,'Nieobsługiwane podróże po drogach');
const missedInfo=make('p','Nieobsługiwane podróże: przelicz sieć');
let showHistoricalMissed=false;const historicalMissedButton=make('button','Pokaż ostatni zapis nieobsługiwanych (historyczny)');historicalMissedButton.hidden=true;historicalMissedButton.onclick=()=>{showHistoricalMissed=true;if(map.hasLayer(missedLayer))scheduleMissedRoad();else missedLayer.addTo(map)};
const missedPurpose=make('select');for(const [v,t] of Object.entries({all:'Wszystkie cele',work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka'})){const o=document.createElement('option');o.value=v;o.textContent=t;missedPurpose.append(o)}
const missedMin=make('input');missedMin.type='number';missedMin.min=1;missedMin.value=10;make('span',' Min. nieobsługiwanych podróży na odcinku / dobę');
const missedFocusPane=map.createPane('missedFocus');missedFocusPane.style.zIndex='421';missedFocusPane.style.pointerEvents='none';const missedFocusRenderer=L.canvas({pane:'missedFocus'}),missedFocus=L.layerGroup().addTo(map);let missedFocusVersion=0;function clearMissedFocus(){missedFocusVersion++;missedFocus.clearLayers()}const clearMissedButton=make('button','Wyczyść podświetlenie nieobsługiwanych relacji');clearMissedButton.onclick=clearMissedFocus;async function focusMissedRoad(f){clearMissedFocus();const version=missedFocusVersion,cache=missedRoadCache;if(!cache)return;missedInfo.textContent='Wyznaczanie relacji wybranego odcinka…';await new Promise(r=>setTimeout(r,30));if(version!==missedFocusVersion)return;try{const result={relations:(cache.routeIndex.get(f.id)||[]).map(i=>cache.relations[i])};if(version!==missedFocusVersion)return;const groups=new Map(),mid=[(f.a[0]+f.b[0])/2,(f.a[1]+f.b[1])/2],lonScale=111*Math.cos(mid[0]*Math.PI/180),bucket=p=>Math.floor(p[0]*111)+','+Math.floor(p[1]*lonScale);const reasons=new Map(),candidates=new Map();let total=0;for(const rel of result.relations)for(const x of rel.flows){if(!(x.n>0))continue;const reason=x.reason||'unknown';reasons.set(reason,(reasons.get(reason)||0)+x.n);for(const l of (x.originLines||[]).filter(l=>(x.destinationLines||[]).includes(l)))candidates.set(l,(candidates.get(l)||0)+x.n);const k=bucket(x.a)+'>'+bucket(x.b);let g=groups.get(k);if(!g)groups.set(k,g={n:0,a:[0,0],b:[0,0]});g.n+=x.n;total+=x.n;for(let i=0;i<2;i++){g.a[i]+=x.a[i]*x.n;g.b[i]+=x.b[i]*x.n}}const top=[...groups.values()].sort((a,b)=>b.n-a.n).slice(0,30);let shown=0;for(const g of top){shown+=g.n;const a=g.a.map(v=>v/g.n),b=g.b.map(v=>v/g.n),weight=Math.min(12,1+Math.sqrt(g.n)/3),opts={pane:'missedFocus',renderer:missedFocusRenderer,interactive:false,color:'#9333ea',weight,opacity:.8};const metric=p=>[(p[1]-mid[1])*lonScale,(p[0]-mid[0])*111],geo=p=>[mid[0]+p[1]/111,mid[1]+p[0]/lonScale],A=metric(a),B=metric(b),la=Math.hypot(...A),lb=Math.hypot(...B),dx=B[0]-A[0],dy=B[1]-A[1],len=Math.hypot(dx,dy),ux=len>1e-8?dx/len:1,uy=len>1e-8?dy/len:0,bend=Math.min(2,Math.max(la,lb)*.18),C=[A[0]*.5-uy*bend,A[1]*.5+ux*bend],D=[B[0]*.5-uy*bend,B[1]*.5+ux*bend],curve=[];const quad=(p,c,q,t)=>p.map((v,i)=>(1-t)**2*v+2*t*(1-t)*c[i]+t*t*q[i]);for(let j=0;j<=16;j++)curve.push(geo(quad(A,C,[0,0],j/16)));for(let j=1;j<=16;j++)curve.push(geo(quad([0,0],D,B,j/16)));L.polyline(curve,{...opts,interactive:true}).bindTooltip(Math.round(g.n).toLocaleString('pl-PL')+' podróży / dobę',{sticky:true}).addTo(missedFocus);const tx=B[0]-D[0],ty=B[1]-D[1],tl=Math.hypot(tx,ty);if(tl>0.001){const size=Math.min(.35,tl*.45),vx=tx/tl,vy=ty/tl,wings=[-1,1].map(sign=>geo([B[0]-vx*size-sign*vy*size*.55,B[1]-vy*size+sign*vx*size*.55]));L.polyline([wings[0],b,wings[1]],opts).addTo(missedFocus)}L.circleMarker(a,{...opts,color:'#2563eb',fillOpacity:.9,radius:3,weight:1}).addTo(missedFocus)}missedInfo.textContent=(cache.historical?'HISTORYCZNE · ':'')+'Relacje OD: '+top.length+' / '+groups.size+' · pokazano '+Math.round(shown).toLocaleString('pl-PL')+' z '+Math.round(total).toLocaleString('pl-PL')+' podróży/dobę · siatka 1 km · krzywe OD · Przyczyny: '+[...reasons].map(([k,n])=>({origin:'brak dojścia na początku',destination:'brak dojścia na końcu',both:'brak dojścia na obu końcach',connection:'brak połączenia w grafie',unknown:'nieznana'}[k]||k)+': '+Math.round(n)).join('; ')+' · Linie dostępne na obu końcach: '+[...candidates].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,n])=>k+': '+Math.round(n)).join('; ');}catch(e){missedInfo.textContent='Błąd relacji: '+e.message}}function paintMissedRoad(){clearMissedFocus();missedLayer.clearLayers();if(!missedRoadCache)return;const threshold=Math.max(1,Number(missedMin.value)||10);let shown=0;for(const f of missedRoadCache.segments){if(f.n<threshold)continue;shown++;L.polyline([f.a,f.b],{renderer:missedRenderer,pane:'unservedRoadFlows',color:'#dc2626',weight:Math.min(16,1+Math.sqrt(f.n)/3),opacity:.75}).bindTooltip((missedRoadCache.historical?'Historyczne · ':'')+Math.round(f.n).toLocaleString('pl-PL')+' nieobsługiwanych podróży / dobę',{sticky:true}).bindPopup('<b>Nieobsługiwane podróże</b><br>'+Math.round(f.n).toLocaleString('pl-PL')+' podróży / dobę').addTo(missedLayer)}const c=missedRoadCache,fmt=n=>Math.round(n).toLocaleString('pl-PL');missedInfo.textContent=(c.historical?'HISTORYCZNE ('+(missedSnapshot?.calculatedAt||'').slice(0,10)+') · ':'')+'Nieobsługiwane: '+fmt(c.total)+' / dobę · bez trasy drogowej: '+fmt(c.missed)+' · odcinki: '+shown+' / '+c.segments.length+' (próg '+threshold+')'+(!shown&&c.segments.length?' — obniż próg wyświetlania.':!shown?' — brak odcinków dla wybranego celu.':'')}
async function restoreMissedSnapshot(){
 try{
  const p=await readState('unserved');
  if(p?.version!==1||!Array.isArray(p.flows))return;
  missedSnapshot=lastSavedMissed=p;
  await loadWalkingElevation();
  synchronizeStops(lines);
  missedFlows=matchesMissedSnapshot(p,lines)?p.flows:null;
  missedRoadCache=null;historicalMissedButton.hidden=missedFlows!==null;
  missedInfo.textContent=missedFlows!==null?'Przywrócono zapisane nieobsługiwane podróże: '+Math.round(missedFlows.reduce((n,f)=>n+f.n,0)).toLocaleString('pl-PL')+' / dobę':'Zapisane nieobsługiwane podróże dotyczą wcześniejszej sieci lub parametrów — przelicz sieć.';
 }catch(e){savedStatus.textContent='Nie odczytano nieobsługiwanych podróży: '+e.message;missedInfo.textContent='Błąd odczytu zapisanych nieobsługiwanych podróży: '+e.message}
}
async function scheduleMissedRoad(){if(demandRestorePending){missedInfo.textContent='Wczytywanie zapisanych nieobsługiwanych podróży…';return}if(recalcAssigning){missedInfo.textContent='Trwa przypisanie podróży — warstwa zostanie odświeżona po obliczeniach.';return}clearMissedFocus();const version=++missedDrawVersion;missedLayer.clearLayers();const historical=!missedFlows&&showHistoricalMissed&&Array.isArray(missedSnapshot?.flows);historicalMissedButton.hidden=!!missedFlows||!missedSnapshot||historical;if(!missedFlows&&!historical){missedInfo.textContent=missedSnapshot?'Nie potwierdzono aktualności zapisu — przelicz sieć lub pokaż ostatnią mapę historyczną.':'Brak zapisanych nieobsługiwanych podróży — przelicz sieć.';return}const snapshot=historical?missedSnapshot.flows:missedFlows,purpose=missedPurpose.value;if(missedRoadCache?.snapshot===snapshot&&missedRoadCache.purpose===purpose){paintMissedRoad();return}missedInfo.textContent='Wyznaczanie nieobsługiwanych potoków po drogach…';try{const features=await cachedNetworkFeatures();if(version!==missedDrawVersion||!map.hasLayer(missedLayer))return;await new Promise(r=>setTimeout(r,20));if(version!==missedDrawVersion)return;if(missedFeatures!==features){missedGraph=demandRoadGraph(features,true,true);missedFeatures=features}const selected=snapshot.filter(f=>purpose==='all'||f.kind===purpose),total=selected.reduce((n,f)=>n+f.n,0);const result=missedGraph.assign(selected,'index');if(version!==missedDrawVersion)return;missedRoadCache={...result,snapshot,purpose,total,historical};paintMissedRoad()}catch(e){if(version===missedDrawVersion)missedInfo.textContent='Błąd potoków nieobsługiwanych: '+e.message}}
function missedAtPoint(p){if(!map.hasLayer(missedLayer)||!missedRoadCache||activeEditor)return null;const threshold=Math.max(1,Number(missedMin.value)||10);let best=null,bd=10;for(const f of missedRoadCache.segments){if(f.n<threshold)continue;const a=map.latLngToContainerPoint(f.a),b=map.latLngToContainerPoint(f.b);if(p.x<Math.min(a.x,b.x)-bd||p.x>Math.max(a.x,b.x)+bd||p.y<Math.min(a.y,b.y)-bd||p.y>Math.max(a.y,b.y)+bd)continue;const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/Math.max(1e-9,dx*dx+dy*dy))),d=Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);if(d<bd){bd=d;best=f}}return best}
map.getContainer().addEventListener('click',event=>{if(event.target.closest('.leaflet-control,.leaflet-popup,.leaflet-marker-icon,.leaflet-interactive')||map.dragging?.moved())return;const f=missedAtPoint(map.mouseEventToContainerPoint(event));if(!f)return;event.stopPropagation();event.preventDefault();L.popup().setLatLng(map.mouseEventToLatLng(event)).setContent('<b>Nieobsługiwane podróże</b><br>'+Math.round(f.n).toLocaleString('pl-PL')+' podróży / dobę').openOn(map);focusMissedRoad(f)},true);
missedLayer.on('add',scheduleMissedRoad);missedLayer.on('remove',()=>{missedDrawVersion++;clearMissedFocus()});missedPurpose.onchange=()=>{missedRoadCache=null;if(map.hasLayer(missedLayer))scheduleMissedRoad()};missedMin.oninput=()=>{if(map.hasLayer(missedLayer))paintMissedRoad()};
// Shared preflight: stale OD data is not a solver failure. In particular,
// Do not run the route generator or replace a saved network using old SIO.
function demandFreshnessIssue(){
 if(demandGenerationParameters?.gusSchool!=null&&demandGenerationParameters.gusSchool!==gusSchool.checked)return 'Zmieniono kalibrację uczniów GUS.';
 if(gusSchool.checked&&demandGenerationParameters?.gusSchoolCalibration&&(demandGenerationParameters.gusSchoolRegistryVersion!==gusSchoolModel.VERSION||demandGenerationParameters.sioOriginsSignature!==sioOriginSignature()))return 'Zaktualizowano szkoły lub rejony SIO.';
 if(demandGenerationParameters?.gusWork!=null&&demandGenerationParameters.gusWork!==gusWork.checked)return 'Zmieniono kalibrację pracy GUS.';
 if(workDemandVersion!==workDemandModel.VERSION&&flows.length)return 'Zaktualizowano model podróży, w tym przedszkoli.';
 return null;
}
function assertAssignmentInputs({allowStale=false}={}){
 if(demandRestorePending)throw Error('Trwa wczytywanie potoków z serwera.');
 if(demandGenerating)throw Error('Trwa generowanie popytu. Poczekaj na zapis kompletnych potoków.');
 if(!flows.length)throw Error('Najpierw wygeneruj podróże');
 const stale=demandFreshnessIssue();
 if(stale&&!allowStale)throw Error(stale+' Wygeneruj podróże ponownie.');
 if(![modeShare,occupancy].every(i=>i.checkValidity()&&Number(i.value)>0))throw Error('Sprawdź parametry taboru');
 if(Object.values({...travellerControls,...compositionControls}).some(i=>!i.checkValidity()))throw Error('Sprawdź wagi i udziały grup podróżnych.');
}
async function frequencyPlan(routes,iterationLabel='',fixedFleet=false,collectGroups=false,collectDetails=false){
 assertAssignmentInputs();
 if(!fixedFleet)for(const l of routes)delete l.servicePlan;
 const modal=transitShareModel();const {weighted,audit}=demandAuditModel.capture(flows,modal,key,poiDiagnostics,{sourceDate:poiCalculatedAt,generationParameters:demandGenerationParameters,modeShare:Number(modeShare.value),dynamicShare:dynamicShare.checked,travellerWeights:travellerWeights(),travellerShare:modal.summary});
 const tick=async(label,n,total)=>{label=iterationLabel+label;if(optimizingAll)await optDetail(label+' '+n+'/'+total);else await netStage(label,n,total)};
 synchronizeStops(routes);const walking=walkingAccessModel(),choicePenalty=walkingChoiceWeight(),points=demandPoints(),plans=[],parents=[];await loadWalkingElevation();const calculationSignature=missedSignature(routes);
 const makePlan=(l,stops,parent=false)=>({l,stops,dailyBoardings:0,diag:{direct:0,transfer:0,purposes:{},od:new Map(),jobs:new Map(),hours:[],peak:null},loads:parent?Array.from({length:48},()=>new Float64Array(l.path.length+1)):null});
 for(const l of routes){const variants=currentDirections(l),split=!!(variants?.every(Boolean)&&variants.length);const parent=makePlan(l,lineStops(l),split);parents.push(parent);if(split){for(const [dir,v] of variants.entries()){const stops=[];let from=0;for(const pos of v.stopPositions||v.stops){const i=v.path.findIndex((q,j)=>j>=from&&stopKey(q)===stopKey(pos));if(i<0)throw Error('Niespójny przystanek linii '+l.name);stops.push(i);from=i}const virtual={name:l.name,path:v.path,stops:[...new Set(stops)],interval:l.interval,oneWay:true,circular:l.circular};const p=makePlan(virtual,virtual.stops);p.parentIndex=parents.length-1;p.dir=dir;plans.push(p)}}else{parent.parentIndex=parents.length-1;plans.push(parent)}if(parents.length%5===0||parents.length===routes.length)await tick('Zasięg linii',parents.length,routes.length)}
 const result=await assignInWorker(plans,weighted,1,tick,{points:[...points],curve:walking.points,choicePenalty,directWalkLimit:directWalkMinutes(),collectGroups,collectDetails});const {direct,changed,walked,unserved,unservedAccess,lostAccess}=result;
 frequencyPlan.demandAudit=demandAuditModel.verify(audit,result);
 if(!frequencyPlan.demandAudit.valid)throw Error('Niespójny bilans przypisania: wejście '+audit.potential.toFixed(3)+'; wynik '+frequencyPlan.demandAudit.accounted.toFixed(3)+'; różnica '+frequencyPlan.demandAudit.delta.toFixed(3)+'; ID popytu '+audit.weightedId);
 frequencyPlan.stats={direct,changed,walked,unserved,unservedAccess,lostAccess,railStations:result.railStations||{},railBasis:iterationLabel.startsWith('Popyt bazowy')?'wybór przy takcie bazowym 30 min':'wybór przy przypisaniu',served:direct+changed,boardings:result.plans.reduce((n,p)=>n+p.dailyBoardings,0)};
 if(collectGroups){
  if(!(result.demandGroups instanceof Map))throw Error('Worker nie przekazał popytu relacyjnego; odśwież stronę.');
  const groups=[...result.demandGroups].map(([key,n])=>{const [hour,alternatives]=key.split('|');return [+hour,n,alternatives.split(';').map(x=>x.split(',').map(Number))]});
  const total=groups.reduce((n,g)=>n+g[1],0);
  if(Math.abs(total-frequencyPlan.stats.boardings)>Math.max(.001,total*1e-8))throw Error('Niespójna suma popytu relacyjnego');
  frequencyPlan.solverInput={plans:plans.map(p=>({line:p.parentIndex,length:p.l.path.length,circular:!!p.l.circular,oneWay:!!p.l.oneWay,directionIndex:p.dir??null})),groups};
 }
 showHistoricalMissed=false;historicalMissedButton.hidden=true;missedFlows=result.missedFlows||[];missedSnapshot={version:1,calculatedAt:new Date().toISOString(),signature:calculationSignature,signatureVersion:2,accessCurve:walking.points,accessChoicePenalty:choicePenalty,walkingChoice:{version:1,maxMinutes:directWalkMinutes(),walkedTrips:walked},assignmentMethod:'common-lines-v1',accessMethod:'walking-network',elevationVersion:walkingElevationVersion,accessLoss:{partial:lostAccess,noAccess:unservedAccess},coordinateOrder:'lat,lon',flows:missedFlows};missedRoadCache=null;if(!recalcAssigning&&map.hasLayer(missedLayer))scheduleMissedRoad();
 const materialize=(fixedFleet,iterationLabel)=>{
 for(const parent of parents){parent.dailyBoardings=0;parent.diag={direct:0,transfer:0,purposes:{},od:new Map(),jobs:new Map(),hours:[],peak:null};if(parent.parentIndex===undefined)parent.loads=Array.from({length:48},()=>new Float64Array(parent.l.path.length+1));}
 for(const [i,p] of plans.entries()){const q=result.plans[i],parent=parents[p.parentIndex];if(p===parent){parent.l.stopCounts=q.stopCounts||{};parent.loads=q.loads;parent.diag={...q.diag,od:new Map(q.diag.od),jobs:new Map(q.diag.jobs),hours:[],peak:null};parent.dailyBoardings=q.dailyBoardings;delete parent.l.directionResults;continue}const l=parent.l;if(p.dir===0){l.directionResults=[];l.stopCounts={}}l.directionResults[p.dir]={stopCounts:q.stopCounts||{},loads:q.loads.map(a=>Array.from(a)),dailyBoardings:q.dailyBoardings};parent.dailyBoardings+=q.dailyBoardings;const d=parent.diag;for(const k of ['direct','transfer'])d[k]+=q.diag[k];for(const [k,n] of Object.entries(q.diag.purposes))d.purposes[k]=(d.purposes[k]||0)+n;const project=j=>p.dir===0?j:Math.round((1-j/Math.max(1,p.l.path.length-1))*(l.path.length-1));for(const [k,v] of q.diag.od){const old=d.od.get(k);if(old)old.n+=v.n;else d.od.set(k,{...v,i:project(v.i),j:project(v.j)})}for(const [k,n] of q.diag.jobs)d.jobs.set(k,(d.jobs.get(k)||0)+n);for(const [j,c] of Object.entries(q.stopCounts||{})){const pos=p.l.path[j],idx=l.path.findIndex(x=>stopKey(x)===stopKey(pos));if(idx>=0){const t=l.stopCounts[idx]??=[0,0];t[0]+=c[0];t[1]+=c[1]}}for(let h=0;h<24;h++){const src=q.loads[h*2],dst=parent.loads[h*2+p.dir];for(let j=0;j<src.length;j++){const k=Math.max(0,Math.min(dst.length-1,project(j)));dst[k]+=p.dir?-src[j]:src[j]}}}
 frequencyPlan.summary='popyt potencjalny: '+Math.round(audit.potential)+' (KZ: '+modal.summary.actual.toFixed(2)+'%'+(modal.summary.railRaw?' poza dojazdami kolejowymi; kolej '+Math.round(modal.summary.railRaw)+' do wyboru pieszo/KZ':'')+', ID: '+audit.weightedId+', bilans: '+frequencyPlan.demandAudit.delta.toFixed(3)+'); bezpośrednio: '+Math.round(direct)+'; z przesiadką: '+Math.round(changed)+'; podróże wybrane pieszo: '+Math.round(walked)+'; brak połączenia w sieci: '+Math.round(unserved-unservedAccess)+'; utrata przez dojście: '+Math.round(lostAccess+unservedAccess)+' (poza zasięgiem: '+Math.round(unservedAccess)+', spadek atrakcyjności: '+Math.round(lostAccess)+') · wspólne relacje: podział potoków · dojścia po sieci pieszej'+(walkingElevationVersion?' · dostępne dane NMT':' · bez danych NMT');
 for(const p of parents){delete p.l.noiseConsolidation;let peak=0;const hourly=[];for(let h=0;h<24;h++){let max=0;const dirs=[];for(let dir=0;dir<2;dir++){let sum=0,dm=0,idx=0;for(const delta of p.loads[h*2+dir]){sum+=delta;dm=Math.max(dm,sum);if(idx<p.l.path.length-1&&(!p.diag.peak||sum>p.diag.peak.n))p.diag.peak={n:sum,h,dir,i:idx};idx++}dirs.push(dm);max=Math.max(max,dm)}p.diag.hours.push(dirs);hourly.push(Math.round(max));peak=Math.max(peak,max)}if(p.l.directionResults){peak=0;p.diag.peak=null;p.diag.hours=[];for(let h=0;h<24;h++){const dirs=[0,0];for(const [dir,r] of p.l.directionResults.entries()){let sum=0;for(const [i,delta] of r.loads[h*2].entries()){sum+=delta;dirs[dir]=Math.max(dirs[dir],sum);if(!p.diag.peak||sum>p.diag.peak.n)p.diag.peak={n:sum,h,dir,i:dir?Math.round((1-i/Math.max(1,r.loads[h*2].length-2))*(p.l.path.length-1)):i}}}p.diag.hours.push(dirs);hourly[h]=Math.round(Math.max(...dirs));peak=Math.max(peak,...dirs)}}const choice=fixedFleet?{type:p.l.vehicleType,interval:p.l.interval}:fleetChoice(p.l,peak),interval=fixedFleet?choice.interval:iterationLabel.startsWith('Iteracja ')?Math.max(p.l.interval/2,Math.min(p.l.interval*2,choice.interval)):choice.interval;p.l.vehicleType=choice.type;p.l.interval=interval;p.l.peak=Math.ceil(Math.max(0,peak-1e-8));p.l.hourly=hourly;p.l.dailyBoardings=Math.round(p.dailyBoardings);p.l.buses=fleetCount(p.l);const d=p.diag;d.od=[...d.od.values()].sort((a,b)=>b.n-a.n).slice(0,30);d.jobs=[...d.jobs].map(([k,n])=>({k,n})).sort((a,b)=>b.n-a.n).slice(0,30);p.l.diag=d;p.l.loads=p.loads.map(a=>Array.from(a));lineDiagnostics.set(p.l,d)}
 };
 materialize(fixedFleet,iterationLabel);
 const missed=Math.round(unserved+lostAccess);
 return collectDetails?{missed,result,materialize}:missed;
}
function corridorProfile(l){
 const variants=currentDirections(l), parts=[];let passengerKm=0,km=0,peak=0,peakHour=0;
 const add=(path,loads,offset,step)=>{const lengths=path.slice(1).map((q,i)=>{const p=path[i];return Math.hypot((q[0]-p[0])*111.195,(q[1]-p[1])*111.195*Math.cos((q[0]+p[0])*Math.PI/360))});km+=lengths.reduce((a,b)=>a+b,0);const hours=[];for(let h=0;h<24;h++){let n=0;const values=lengths.map((_,i)=>Math.max(0,n+=Number(loads[h*2+offset]?.[i]||0)));hours.push(values);passengerKm+=values.reduce((a,v,i)=>a+v*lengths[i],0);const m=Math.max(0,...values);if(m>peak){peak=m;peakHour=h}}parts.push({path,lengths,hours,reverse:step<0})};
 if(l.directionResults?.length&&variants?.length){l.directionResults.forEach((r,i)=>add(variants[i].path,r.loads,0,1))}else if(l.loads){add(l.path,l.loads,0,1);add(l.path,l.loads,1,-1)}
 let busyKm=0,weighted=0;for(const p of parts){const v=p.hours[peakHour];v.forEach((n,i)=>{weighted+=n*p.lengths[i];if(n>=peak*.5)busyKm+=p.lengths[i]})}
 return {passengerKm,km,peak,peakHour,meanPeakHour:km?weighted/km:0,busyShare:km?busyKm/km:0,parts};
}
function corridorReport(routes){
 const rows=[];
 for(const l of routes){
  const profile=corridorProfile(l);
  for(const [dir,part] of profile.parts.entries()){
   const caps=Array.from({length:24},(_,h)=>servicePeriodModel.capacity(l,h,(fleetTypes[l.vehicleType]?.capacity||0)*Number(occupancy.value)/100,dir));
   if(!caps.some(c=>c>0)&&!profile.peak)continue;
   const variants=currentDirections(l),v=variants?.[dir],names=v?.stopNames||l.stopNames||{},stopName=i=>names[i]||l.stopNames?.[l.path.findIndex(q=>stopKey(q)===stopKey(part.path[i]))]||part.path[i].map(x=>x.toFixed(5)).join(',');
   const worst=j=>{let best={u:-1,n:0,h:0,c:0};for(let h=0;h<24;h++){const n=part.hours[h][j],c=caps[h];if(!c&&n<=1e-5)continue;const u=c?n/c:Infinity;if(u>best.u)best={u,n,h,c}}return best};
   let start=0,kind=null,hot=null;
   const flush=end=>{if(!kind||end<=start||!hot)return;const km=part.lengths.slice(start,end).reduce((a,b)=>a+b,0);if(km<.2&&kind!=='Za mało pojemności')return;rows.push({line:l.name,direction:dir+1,from:stopName(start),to:stopName(end),km:+km.toFixed(2),status:kind,peak:Math.round(hot.n),hour:hot.h,capacity:Math.round(hot.c),utilization:Number.isFinite(hot.u)?Math.round(100*hot.u):null})};
   for(let j=0;j<part.lengths.length;j++){const w=worst(j),next=w.u>1+1e-5?'Za mało pojemności':w.u>=0&&w.u<.25?'Nadmiar pojemności':null;if(next!==kind){flush(j);start=j;kind=next;hot=w}else if(!hot||w.u>hot.u)hot=w}flush(part.lengths.length);
  }
 }return rows;
}
function sharedDemandMatrix(routes){
 const edges=new Map();
 for(const l of routes){const p=corridorProfile(l);for(const part of p.parts){for(let j=0;j<part.lengths.length;j++){const a=part.path[j+(part.reverse?1:0)],b=part.path[j+(part.reverse?0:1)],key=stopKey(a)+'>'+stopKey(b);if(!edges.has(key))edges.set(key,{a,b,km:part.lengths[j],hourly:Array(24).fill(0),lines:new Set()});const e=edges.get(key);e.lines.add(l.name);for(let h=0;h<24;h++)e.hourly[h]+=part.hours[h][j]||0;}}}
 return [...edges.values()].map(e=>({...e,lines:[...e.lines],peak:Math.max(...e.hourly)}));
}
function corridorTrial(routes){
 const profiles=routes.map(corridorProfile),keys=routes.map(l=>new Set([l.path,...(currentDirections(l)||[]).filter(Boolean).map(v=>v.path)].flat().map(stopKey)));let best=null;
 for(const [i,l] of routes.entries()){const p=profiles[i];if(l.interval>=640||!p.km||!p.peak)continue;
 const cap=fleetTypes[l.vehicleType].capacity*Number(occupancy.value)/100*60/l.interval;
 const hot=new Map();for(const part of p.parts)for(let j=0;j<part.lengths.length;j++){const n=Math.max(...part.hours.map(h=>h[j]));if(n>=p.peak*.5)hot.set(stopKey(part.path[j]),part.lengths[j]);}
 const total=[...hot.values()].reduce((a,b)=>a+b,0);if(!total)continue;
 for(const [k,q] of routes.entries()){if(k===i||q.interval<=10||q.km>=l.km)continue;const shared=[...hot].reduce((a,[key,km])=>a+(keys[k].has(key)?km:0),0)/total;if(shared<.35)continue;
 const nextA=Math.min(640,l.interval*1.5),nextB=Math.max(10,q.interval/1.5),saving=cycleKm(l)*(1/l.interval-1/nextA)-cycleKm(q)*(1/nextB-1/q.interval);if(saving<=0)continue;
 const score=shared*saving*(1-Math.min(1,p.meanPeakHour/cap));if(!best||score>best.score)best={i,k,score,nextA,nextB};}
 }return best;
}
async function balanceNetworkLegacy(routes,{shared=true,forceShared=false,sharedReport=null}={}){frequencyPlan.optimizer=null;await planDirectionalGeometry(routes,{shared,forceShared,sharedReport});await prepareMatomiGraph();for(const l of routes){delete l.servicePlan;l.interval=30}const signature=()=>JSON.stringify(routes.map(l=>[l.interval,l.vehicleType]));const seen=new Set([signature()]);let missed=0;const history=[];const record=(label,before)=>{history.push({label,rows:routes.map((l,j)=>({name:l.name,boarding:l.dailyBoardings,peak:l.peak,intervalBefore:before[j],interval:l.interval,type:l.vehicleType,profile:(()=>{const {parts,...p}=corridorProfile(l);return p})()}))});frequencyPlan.iterations=history;console.table(history.at(-1).rows);const pre=document.createElement('pre');pre.textContent=history.map(h=>h.label+'\n'+h.rows.map(r=>r.name+': '+r.boarding+' pas. · szczyt '+r.peak+' · '+r.intervalBefore+' → '+r.interval+' min · '+r.type).join('\n')).join('\n\n');assignmentProfileBody.append(pre)};for(let i=1;i<=5;i++){const before=signature(),intervals=routes.map(l=>l.interval);missed=await frequencyPlan(routes,'Iteracja '+i+'/5 · ',i<=2);record('Iteracja '+i,intervals);if(i===1){frequencyPlan.sharedDemand=sharedDemandMatrix(routes);console.info('Macierz popytu odcinkowego przy 30 min',frequencyPlan.sharedDemand.length,'odcinków');}if(i<=2)continue;const after=signature();if(after===before){frequencyPlan.summary+=' · stabilizacja po '+i+' iteracjach';break}if(seen.has(after))break;seen.add(after)}missed=await frequencyPlan(routes,'Weryfikacja końcowa · ',true);record('Weryfikacja końcowa',routes.map(l=>l.interval));const candidate=corridorTrial(routes);if(candidate){const snapshot=routes.map(l=>({interval:l.interval,vehicleType:l.vehicleType})),baseMissed=missed,baseCost=routes.reduce((n,l)=>n+l.buses*(1+.25*fleetTypes[l.vehicleType].cost)+cycleKm(l)*60/l.interval*fleetTypes[l.vehicleType].cost/25,0),baseBoard=routes.reduce((n,l)=>n+l.dailyBoardings,0);const a=routes[candidate.i],b=routes[candidate.k];a.interval=candidate.nextA;b.interval=candidate.nextB;missed=await frequencyPlan(routes,'Próba korytarzowa · ',true);const cost=routes.reduce((n,l)=>n+l.buses*(1+.25*fleetTypes[l.vehicleType].cost)+cycleKm(l)*60/l.interval*fleetTypes[l.vehicleType].cost/25,0);const feasible=routes.every(l=>l.peak<=60/l.interval*fleetTypes[l.vehicleType].capacity*Number(occupancy.value)/100||l!==a&&l!==b);record('Próba korytarzowa '+a.name+' / '+b.name,snapshot.map(x=>x.interval));if(!feasible||cost>baseCost||missed>baseMissed){routes.forEach((l,i)=>Object.assign(l,snapshot[i]));missed=await frequencyPlan(routes,'Odrzucono próbę · ',true);record('Odrzucono próbę',snapshot.map(x=>x.interval))}}const overloaded=routes.filter(l=>l.peak>60/l.interval*(fleetTypes[l.vehicleType]?.capacity||0)*Number(occupancy.value)/100).length;frequencyPlan.summary+=' · brak pełnej stabilizacji; linie powyżej docelowego napełnienia: '+overloaded;return missed}
// Joint discrete service optimization. One baseline assignment + one independent
// verification; the mathematical solver does not reroute the network repeatedly.
async function balanceNetwork(routes,{review=true,shared=true,forceShared=false,generationFallback=false}={}){
 const sharedReport={};frequencyPlan.commonStops=sharedReport;frequencyPlan.tailOptimization=null;
 if(balanceMode.value==='legacy')return balanceNetworkLegacy(routes,{shared,forceShared,sharedReport});
 const variable=balanceMode.value==='periods',frozen=balanceMode.value!=='joint-recheck';
 frequencyPlan.optimizer=null;frequencyPlan.iterations=[];frequencyPlan.sharedDemand=null;frequencyPlan.solverInput=null;
 await planDirectionalGeometry(routes,{shared,forceShared,sharedReport});
 
 const intervalList=servicePeriodModel.TACTS,occ=Number(occupancy.value)/100;
 const options=routes.map(l=>{const km=cycleKm(l),cycle=km/25*60+10,choices=[];for(const [type,t] of Object.entries(fleetTypes)){if(l.vehicleMode&&l.vehicleMode!=='auto'&&l.vehicleMode!==type)continue;for(const interval of intervalList){
 if(!variable&&(!servicePeriodModel.fleetAllowed(type,interval,servicePeriodModel.automaticFleet(l))||([10,20,30].includes(l.corridorHeadway)&&interval>l.corridorHeadway)))continue;
 const buses=Math.ceil(cycle/interval),cost=buses*(1+.25*t.cost)+km*60/interval*t.cost/25;choices.push({type,interval,buses,cost,capacity:60/interval*t.capacity*occ});
 }if(variable)choices.push({type,interval:0,buses:0,cost:0,capacity:0});}return choices});
 const costOf=(l)=>{if(servicePeriodModel.sparse(l.servicePlan))return servicePeriodModel.cost(l,cycleKm(l),fleetTypes[l.vehicleType]);const t=fleetTypes[l.vehicleType],km=cycleKm(l),buses=Math.ceil((km/25*60+10)/l.interval);return t?buses*(1+.25*t.cost)+km*60/l.interval*t.cost/25:0};
 const priorRoutes=routes.map(l=>({interval:l.interval,servicePlan:l.servicePlan,vehicleType:l.vehicleType,cycle:cycleKm(l)}));
 const prior={buses:routes.reduce((n,l)=>n+fleetCount(l),0),cost:routes.reduce((n,l)=>n+costOf(l),0)};
 const history=[];const record=(label,before)=>history.push({label,rows:routes.map((l,i)=>({name:l.name,boarding:l.dailyBoardings,peak:l.peak,intervalBefore:before[i],interval:l.interval,type:l.vehicleType,profile:(()=>{const {parts,...p}=corridorProfile(l);return p})()}))});
 for(const l of routes){delete l.servicePlan;l.interval=30}
 const baselinePass=await frequencyPlan(routes,frozen?'Popyt bazowy (jedno przypisanie) · ':'Popyt bazowy (1/2) · ',true,true,frozen);
 const baseline={...frequencyPlan.stats,interval:30};record('Popyt bazowy – 30 min',routes.map(l=>l.interval));
 frequencyPlan.sharedDemand=sharedDemandMatrix(routes);
 const input=frequencyPlan.solverInput;frequencyPlan.solverInput=null;
 if(!input)throw Error('Brak popytu relacyjnego do optymalizacji');
 // Baseline loads are materialized arrays. Copy stop counts and OD records
 // that fixedDemandModel.apply may mutate in place; keep the other arrays.
 const savedRoutes=routes.map(l=>({...l,diag:structuredClone(l.diag),stopCounts:structuredClone(l.stopCounts),directionResults:l.directionResults?.map(r=>({...r,stopCounts:structuredClone(r.stopCounts)}))}));
 const savedMissed={...missedSnapshot},savedFlows=missedFlows,savedSummary=frequencyPlan.summary,beforeIntervals=routes.map(l=>l.interval);
 const inspectOverloads=()=>routes.flatMap(l=>{const w=servicePeriodModel.worst(l,fleetTypes[l.vehicleType].capacity*occ);return w?.overloaded?[{line:l.name,peak:w.peak,capacity:w.capacity,hour:w.hour,direction:w.direction,extra:w.peak-w.capacity}]:[]});
 const measure=()=>({...frequencyPlan.stats,buses:routes.reduce((n,l)=>n+l.buses,0),cost:routes.reduce((n,l)=>n+(variable?servicePeriodModel.cost(l,cycleKm(l),fleetTypes[l.vehicleType]):costOf(l)),0)});
 let solved=null,candidate=null,candidateOverloaded=[],failureDiagnostic=null,stage='solver',accounting=null,baselineAccounting=null;
 // Prepare exact baseline boardings before the solver can mutate its input.
 // The fallback can safely consolidate the same weak lines even when MILP
 // rejects the model or reconstructed loads. Never approximate from peak.
 if(variable&&frozen)try{baselineAccounting=fixedDemandModel.baselineAccounting(baselinePass.result,input,routes.length)}catch(e){console.warn('Nie można skonsolidować potoków bazowych',e)}
 const maxHeadways=routes.map(l=>[10,20,30].includes(l.corridorHeadway)?l.corridorHeadway:null);
 const periods=variable?servicePeriodModel.masks(input,routes):null,automaticFleet=routes.map(servicePeriodModel.automaticFleet),lineDirections=routes.map(l=>l.circular||l.oneWay?1:2);
 if(variable)prior.cost=priorRoutes.reduce((n,l,i)=>n+servicePeriodModel.cost(l,l.cycle,fleetTypes[l.vehicleType],periods[i]),0);
 try{
 await netStage('MILP · wspólne relacje: '+input.groups.filter(g=>g[2].length>1).length+' grup · dobór taboru');
 const auth=await fetch('/session-status.php').then(r=>r.json());
 if(!auth.logged_in||!auth.csrf)throw Error('Zaloguj się ponownie, aby uruchomić solver');
 const response=await fetch('/api/bus-solver.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':auth.csrf},body:JSON.stringify({...input,options,returnAllocations:frozen,...(variable?{periods,automaticFleet,lineDirections,maxHeadways,scheduled:true}:{})})});
 try{solved=await response.json()}catch(e){throw Error('Solver HTTP '+response.status+' – nieprawidłowa odpowiedź serwera')}
 if(!response.ok||!solved.ok){
  const d=solved.diagnostic;failureDiagnostic=d??null;const box=document.createElement('div'),heading=document.createElement('strong');
  heading.textContent='Diagnostyka ostatniej próby MILP';box.append(heading);
  const msg=document.createElement('p');let detail=solved.error||'Solver nie znalazł dopuszczalnego planu';
  if(d?.kind==='capacity'&&d.bottlenecks?.length){
   const b=d.bottlenecks[0],fmt=n=>Number(n).toLocaleString('pl-PL',{maximumFractionDigits:2});
   detail='Brak pojemności w wariancie diagnostycznym: linia '+routes[b.line].name+' – potrzeba '+fmt(b.needed)+', maks. '+fmt(b.maxCapacity)+' os./h/kier. Liczba linii z niedoborem: '+d.bottlenecks.length+'. Szczegóły: raport diagnozy MILP.';
   const report=document.createElement('button');report.type='button';report.textContent='Pokaż diagnozę MILP na mapie';report.onclick=()=>simulationReports.showMilpFailure(routes,input.plans,options,d);
   box.append(msg,report);msg.textContent=detail+' Poprzedni plan pozostaje bez zmian.';
  }else{msg.textContent=detail;box.append(msg)}
  const download=document.createElement('button');download.type='button';download.textContent='Pobierz model diagnostyczny (JSON)';download.onclick=()=>{
   const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({...input,options,returnAllocations:frozen,...(variable?{periods,automaticFleet,lineDirections,maxHeadways,scheduled:true}:{}),lineNames:routes.map(l=>l.name),diagnostic:d})],{type:'application/json'}));a.href=url;a.download='diagnostyka-milp.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };box.append(download);assignmentProfileBody.append(box);assignmentProfile.open=true;assignmentProfileTitle.textContent='Profiler i diagnoza ostatniej próby MILP';
  throw Error(detail);
 }
 stage='plan';
 const before=routes.map(l=>l.interval);
 if(variable){
  if(!Array.isArray(solved.servicePlans)||solved.servicePlans.length!==routes.length)throw Error('Nieprawidłowa odpowiedź solvera rozkładów; zaktualizuj serwer.');
  const plans=solved.servicePlans.map((v,i)=>{
   if(!options[i].some(o=>o.type===v.type))throw Error('Nieprawidłowy tabor');
   if(v.mode==='sparse'){
    if(maxHeadways[i])throw Error('Magistrala wymaga regularnego taktu');
    const plan={version:2,mode:'sparse',departures:v.departures};
    if(!servicePeriodModel.sparse(plan)||plan.departures.length!==lineDirections[i]||plan.departures.some(ds=>ds.some(h=>periods[i][h]<0)))throw Error('Nieprawidłowe godziny pojedynczych kursów');
    return {type:v.type,plan,interval:120};
   }
   if(v.mode!=='regular'||!Array.isArray(v.intervals)||v.intervals.length!==2||v.intervals.some(n=>n!==0&&!servicePeriodModel.TACTS.includes(n)))throw Error('Nieprawidłowy takt');
   if(maxHeadways[i]&&v.intervals.some((t,b)=>periods[i].includes(b)&&(!t||t>maxHeadways[i])))throw Error('Nie zachowano taktu magistrali '+routes[i].name);
   const plan={version:1,intervals:v.intervals,hours:periods[i]},fast=servicePeriodModel.limits({servicePlan:plan}).min;
   if(!servicePeriodModel.fleetAllowed(v.type,fast,automaticFleet[i]))throw Error('Nieprawidłowy tabor dla taktu linii '+routes[i].name);
   return {type:!fast&&automaticFleet[i]?'mini':v.type,plan,interval:fast||120};
  });
  routes.forEach((l,i)=>{const p=plans[i];l.vehicleType=p.type;l.servicePlan=p.plan;l.interval=p.interval});
 }else{
  if(!Array.isArray(solved.choices)||solved.choices.length!==routes.length||!solved.choices.every((i,l)=>Number.isInteger(i)&&options[l][i]))throw Error('Nieprawidłowa odpowiedź solvera');
  routes.forEach((l,i)=>{const o=options[i][solved.choices[i]];l.interval=o.interval;l.vehicleType=o.type});
 }
 stage='reconstruction';
 let missed;
 if(frozen){
  await netStage('MILP · odtwarzanie napełnień, bez nowego wyboru tras');
  accounting=await fixedDemandModel.apply(baselinePass.result,input,solved,netStage);
  baselinePass.materialize(true,'MILP – stały popyt');
  frequencyPlan.stats.boardings=accounting.boardings.reduce((n,v)=>n+v,0);
  missed=baselinePass.missed;missedSnapshot.assignmentMethod=variable?'fixed-demand-scheduled-v2':'fixed-demand-milp-v2';
  delete solved.allocations; // Do not store all individual allocation variables in the project report.
 }else missed=await frequencyPlan(routes,'Weryfikacja (2/2) · ',true);
 record(frozen?'Napełnienia z rozdziału MILP':'Weryfikacja końcowa – MILP',before);
 stage='validation';
 const verified=candidate=measure(),overloaded=candidateOverloaded=inspectOverloads();
 if(variable){
  for(const [i,l] of routes.entries()){
   const real=[0,0];for(let h=0;h<24;h++){const band=periods[i][h],n=Math.max(0,...l.diag.hours[h]);if(band<0&&n>1e-5)throw Error('Linia '+l.name+', godz. '+h+': popyt '+n.toFixed(3)+' os./h poza aktywnym okresem (oferta 0)');if(band>=0)real[band]=Math.max(real[band],n)}
   if(!Array.isArray(solved.periodPeaks?.[i])||real.some((n,k)=>Math.abs(n-solved.periodPeaks[i][k])>Math.max(1e-5,n*1e-8)))throw Error('Niezgodne napełnienia okresowe MILP: linia '+l.name+'; odtworzono '+real.join(' / ')+'; solver '+JSON.stringify(solved.periodPeaks?.[i])+'; różnice '+real.map((n,k)=>Number.isFinite(solved.periodPeaks?.[i]?.[k])?(n-solved.periodPeaks[i][k]).toFixed(3):'brak danych').join(' / '));
  }
  if(Math.abs(verified.cost-solved.cost)>Math.max(.001,solved.cost*1e-8))throw Error('Niezgodny koszt okresowy MILP: odtworzono '+verified.cost.toFixed(3)+', solver '+solved.cost+', różnica '+(verified.cost-solved.cost).toFixed(3));
 }
 const loss=baseline.served-verified.served,valid=overloaded.length===0&&loss<=.5,capacityFallback=solved.fallback?.overloaded===true&&solved.fallback?.diagnostic?.kind==='capacity';
 // Reject unexpected validation failures without discarding the baseline.
 // An explicitly declared capacity-only fallback retains the existing review.
 const boardingDelta=verified.boardings-baseline.boardings;
 const boardingTolerance=Math.max(.001,Math.abs(baseline.boardings)*1e-8);
 if((!valid&&!(frozen&&capacityFallback))||(frozen&&(Math.abs(loss)>.5||Math.abs(boardingDelta)>boardingTolerance))){
  throw Error('Odtworzony plan MILP nie spełnia ograniczeń: różnica podróży '+(-loss).toFixed(3)+'; różnica wsiadań '+boardingDelta.toFixed(3)+'; przeciążone linie '+overloaded.length);
 }
 // The reconstruction and journey balance have passed independent checks.
 // A declared capacity-only fallback must not block consolidation on unrelated
 // weak lines. Leave every already overloaded line unchanged.
 const noiseConsolidation=[],milpVerified={...verified};
 if(variable&&frozen&&(valid||capacityFallback)){
  const blockedLines=new Set(overloaded.map(o=>String(o.line)));
  for(const [i,l] of routes.entries()){if(blockedLines.has(String(l.name))||maxHeadways[i])continue;const proposal=lowNoiseService.propose(l,{fleet:fleetTypes,occupancy:occ,cycleKm:cycleKm(l),service:servicePeriodModel,directionBoardings:accounting?.directionBoardings?.[i],directionProtected:accounting?.directionProtected?.[i],directionSchool:accounting?.directionSchool?.[i]});if(!proposal)continue;
   Object.assign(l,proposal.update);lineDiagnostics.set(l,l.diag);noiseConsolidation.push(proposal.diagnostic);
  }
  if(noiseConsolidation.length){Object.assign(verified,measure());record('Konsolidacja znikomych potoków (dobowa liczba kursów)',before);frequencyPlan.summary+=' · konsolidacja znikomych potoków: '+noiseConsolidation.length+' linii (godziny orientacyjne, przesiadki do sprawdzenia)';}
 }
 frequencyPlan.optimizer={method:variable?'fixed-demand-scheduled-v2':frozen?'fixed-demand-milp-v2':'joint-leg-milp-v1',assignmentPasses:frozen?1:2,prior,baseline,verified,solver:solved,overloaded,loss,valid,noiseConsolidation,milpVerified,accountingRecords:accounting?.records??null,lineResults:routes.map((l,i)=>({name:l.name,modelPeak:solved.linePeaks?.[i],modelBoarding:solved.lineBoardings?.[i],verifiedPeak:l.diag?.peak?.n??l.peak,verifiedBoarding:accounting?.boardings[i]??l.dailyBoardings,capacity:variable?servicePeriodModel.worst(l,fleetTypes[l.vehicleType].capacity*occ)?.capacity??0:options[i][solved.choices[i]].capacity,periodPeaks:solved.periodPeaks?.[i],noiseConsolidation:l.noiseConsolidation??null,frequency:servicePeriodModel.label(l),overloaded:overloaded.some(o=>o.line===l.name)}))};
 frequencyPlan.iterations=history;
 frequencyPlan.summary+=' · MILP: '+(solved.optimal?(noiseConsolidation.length?'optimum przed konsolidacją':'optimum w zadanej tolerancji'):capacityFallback?'plan awaryjny z niedoborem pojemności':solved.fallback?'plan awaryjny (nieoptymalny)':'rozwiązanie dopuszczalne, bez potwierdzenia optimum')+(frozen?' · 1 przypisanie · stały popyt · kontrola bilansu i pojemności':' · 2 przypisania')+(variable?' · takty lub kursy kierunkowe · koszt względny doby (godziny popytu) ':' · koszt względny ')+prior.cost.toFixed(1)+' → '+verified.cost.toFixed(1)+(capacityFallback?' · przypisane podróże (nie gwarantuje przewozu wszystkich) ':' · obsłużone podróże ')+Math.round(baseline.served)+' → '+Math.round(verified.served)+' · przeciążone linie: '+overloaded.length+(valid?(frozen?' · plan pojemnościowy OK (bez symulacji rozkładu)':' · weryfikacja OK'):capacityFallback?' · UWAGA: niedobór pojemności; zachowano popyt bazowy':' · UWAGA: plan eksperymentalny nie przeszedł weryfikacji');
 const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.textContent=JSON.stringify(frequencyPlan.optimizer,null,2);assignmentProfileBody.append(pre);
 if(review&&milpPlanReview.needsReview(frequencyPlan.optimizer)){
  status.textContent='Obliczenia MILP zakończone. Oczekiwanie na decyzję o zapisie planu.';
  netProgressText.textContent=status.textContent;netProgressText.hidden=false;netProgress.hidden=true;
  if(!await milpPlanReview.ask(frequencyPlan.optimizer))throw milpPlanReview.cancelled();
  await netStage('Zaakceptowano plan MILP · przygotowanie zapisu');
 }
 return missed;
 }catch(e){
  if(milpPlanReview.isCancelled(e))throw e;
  // Restore pre-MILP service and the new, unmodified baseline assignment.
  routes.forEach((l,i)=>{
   for(const k of Object.keys(l))if(!(k in savedRoutes[i]))delete l[k];
   Object.assign(l,savedRoutes[i]);
   const p=priorRoutes[i];l.interval=p.interval;l.vehicleType=p.vehicleType;
   if(p.servicePlan)l.servicePlan=p.servicePlan;else delete l.servicePlan;
   l.buses=fleetCount(l);lineDiagnostics.set(l,l.diag);
  });
  // A fresh generated network has no previous meaningful schedule. If
  // the joint solver fails, size vehicles independently to the measured
  // hourly baseline instead of making every route run every 30 minutes.
  let fallbackService=false;
  if(generationFallback){
   for(const [i,l] of routes.entries()){
    try{
     const hourly=networkCompactModel.profile(l);if(!hourly)continue;
     const locked=l.vehicleMode&&l.vehicleMode!=='auto'?l.vehicleMode:null,peak=Math.max(...hourly);
     if(variable){
      const service=networkCompactModel.estimateService(l.km,hourly,occ,{cycleKm:cycleKm(l),type:locked,maxHeadway:maxHeadways[i]});
      const mask=hourly.map(n=>n<=1e-8?-1:n>=peak*.6?1:0);
      if(service){
       l.vehicleType=service.type;const bands=[0,1].map(b=>service.intervals[mask.indexOf(b)]||0);
       l.servicePlan={version:1,intervals:bands,hours:mask};l.interval=Math.min(...bands.filter(Boolean),120);
      }else{
       l.vehicleType=locked||'articulated';l.servicePlan={version:1,intervals:[0,1].map(b=>mask.includes(b)?10:0),hours:mask};l.interval=10;
      }
     }else{
      const sorted=options[i].slice().sort((a,b)=>Number(b.capacity>=peak)-Number(a.capacity>=peak)||(a.capacity>=peak&&b.capacity>=peak?a.cost-b.cost:b.capacity-a.capacity));
      if(!sorted.length)continue;l.vehicleType=sorted[0].type;l.interval=sorted[0].interval;delete l.servicePlan;
     }
     l.buses=fleetCount(l);fallbackService=true;
    }catch(err){console.warn('Awaryjny dobór taboru linii '+l.name,err)}
   }
  }
  // Restored baseline is independent of the rejected allocation. Consolidate
  // only from its own validated directional boardings and protected hours.
  const noiseConsolidation=[];
  if(variable&&frozen&&baselineAccounting){
   for(const [i,l] of routes.entries()){
    if(maxHeadways[i])continue;
    try{
     const proposal=lowNoiseService.propose(l,{fleet:fleetTypes,occupancy:occ,cycleKm:cycleKm(l),service:servicePeriodModel,directionBoardings:baselineAccounting.directionBoardings[i],directionProtected:baselineAccounting.directionProtected[i],directionSchool:baselineAccounting.directionSchool[i]});
     if(!proposal)continue;
     Object.assign(l,proposal.update);lineDiagnostics.set(l,l.diag);noiseConsolidation.push(proposal.diagnostic);
    }catch(err){console.warn('Konsolidacja popytu bazowego linii '+l.name,err)}
   }
  }
  missedSnapshot=savedMissed;missedFlows=savedFlows;missedRoadCache=null;
  frequencyPlan.stats={...baseline};frequencyPlan.summary=savedSummary;
  const retained=measure(),overloaded=inspectOverloads();
  const solver=solved&&typeof solved==='object'?{...solved}:{};
  delete solver.allocations;
  const signed=n=>Number.isFinite(n)?(n>=0?'+':'')+n.toFixed(3):'nie ustalono';
  const deltaServed=candidate?candidate.served-baseline.served:null,deltaBoardings=candidate?candidate.boardings-baseline.boardings:null;
  const reason=String(e?.message||e);
  frequencyPlan.optimizer={method:variable?'fixed-demand-scheduled-v2':frozen?'fixed-demand-milp-v2':'joint-leg-milp-v1',assignmentPasses:frozen||!candidate?1:2,prior,baseline,verified:retained,solver,overloaded,loss:0,valid:false,rejected:true,fallbackService,noiseConsolidation,noiseConsolidationBasis:'baseline',failure:{stage,reason,diagnostic:failureDiagnostic,accounting:e?.milpDiagnostic?{...e.milpDiagnostic,lineName:routes[e.milpDiagnostic.line]?.name??null}:null,candidate,deltaServed,deltaBoardings,overloaded:candidateOverloaded},lineResults:routes.map(l=>({name:l.name,verifiedPeak:l.diag?.peak?.n??l.peak,verifiedBoarding:l.dailyBoardings,capacity:servicePeriodModel.worst(l,fleetTypes[l.vehicleType].capacity*occ)?.capacity??0,frequency:servicePeriodModel.label(l),overloaded:overloaded.some(o=>o.line===l.name)}))};
  record(fallbackService?'Odrzucono plan MILP – awaryjnie dobrano tabor do popytu każdej linii':'Odrzucono plan MILP – zachowano popyt bazowy i poprzedni tabor',beforeIntervals);
  if(noiseConsolidation.length)record('Konsolidacja znikomych potoków bazowych – niezależnie od solvera',beforeIntervals);
  frequencyPlan.iterations=history;
  frequencyPlan.summary+=' · MILP odrzucony: '+reason+' · Różnica podróży: '+signed(deltaServed)+' · Różnica wsiadań: '+signed(deltaBoardings)+' · Zachowano przypisanie bazowe i '+(fallbackService?'awaryjnie dobrano ofertę':'poprzedni plan taborowy')+'; linie powyżej docelowej pojemności: '+overloaded.length+(noiseConsolidation.length?' · konsolidacja znikomych potoków bazowych: '+noiseConsolidation.length+' linii (godziny orientacyjne, przesiadki do sprawdzenia)':'');
  const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.textContent=JSON.stringify(frequencyPlan.optimizer,null,2);assignmentProfileBody.append(pre);assignmentProfile.open=true;
  return frozen?baselinePass.missed:Math.round(baseline.unserved+baseline.lostAccess);
 }
}
// Only actual mapped turnbacks/stations or manually used termini are
// accepted; arbitrary generated endpoints do not certify a turnaround.
async function weakTerminalCatalogue(features,base){
 if(directionGraph?.features!==features)directionGraph=busGraph?.features===features?busGraph:demandRoadGraph(features,true,true);
  const terminals=new Map(),catalog=stopCatalogue(features).catalogue;
  const addTerminal=(p,name,source,line=null)=>{
   if(!p?.every(Number.isFinite))return;
   const snap=directionGraph.snapPoint(p);if(!snap||dist(p,snap)>.08)return;
   const k=stopKey(snap),old=terminals.get(k);
   if(!old||old.source!=='OSM')terminals.set(k,{p:snap,name:name||catalog.get(k)?.name||k,source,line});
  };
  // Explicit turning places, stations and named real terminal stops, plus
  // endpoints already used by manually routed lines. Generated arbitrary
  // endpoints do NOT become proof of a turning facility.
  const terminalName=n=>/\b(?:pętla|petla|końcowy|końcowa|zajezdnia|dworzec\s+autobusowy)\b/iu.test(n||'');
  for(const f of features){
   const t=f.properties?.tags||{};
   if(f.properties?.approximate||!['Point','Polygon','MultiPolygon'].includes(f.geometry?.type))continue;
   if(['turning_circle','turning_loop'].includes(t.highway)||t.amenity==='bus_station'||t.public_transport==='station'&&['yes','designated'].includes(t.bus))addTerminal(center(f),t.name,'OSM');
  }
  for(const v of catalog.values())if(terminalName(v.name))addTerminal(v.p,v.name,'OSM');
  for(const l of base)if(l.manualDirections&&fleetCount(l)>0&&!l.oneWay&&!l.circular){
   const v=currentDirections(l);if(v?.length!==2||!v.every(Boolean))continue;
   for(const p of [v[0].path[0],v[0].path.at(-1)])if(v[1].path.some((q,i)=>[0,v[1].path.length-1].includes(i)&&dist(p,q)<.08))addTerminal(p,l.directionStopNames?.[stopKey(p)],'ręczna linia',l.name);
  }
 return {terminals:[...terminals.values()],catalog};
}

// Final verification/repair after the generated network has been assigned.
async function refineWeakTerminals(base,{schoolRelations=null}={}){
 const report={method:'directional-tail-v1',tested:false,accepted:false,candidates:[],attempts:[],changes:[]};
 const finish=(routes=base)=>{
  frequencyPlan.tailOptimization=report;
  const summary=report.accepted?'skrócono '+report.changes.length+' linii (weryfikacja potoków i zasięgu)':report.candidates.length?'wykryto '+report.candidates.length+' słabych końcówek; zachowano wariant generatora'+(report.reason?' ('+report.reason+')':''):(report.reason||'brak słabych końcówek');
  frequencyPlan.summary+=' · końcówki: '+summary;
  const pre=document.createElement('pre');pre.textContent='Optymalizacja słabych końcówek\n'+JSON.stringify(report,null,2);pre.style.whiteSpace='pre-wrap';assignmentProfileBody.append(pre);
  return {routes,report};
 };
 const oldStats={...frequencyPlan},oldMissed={snapshot:missedSnapshot,flows:missedFlows,historical:showHistoricalMissed,buttonHidden:historicalMissedButton.hidden};
 const restore=()=>{
  for(const k of Object.keys(frequencyPlan))if(!(k in oldStats))delete frequencyPlan[k];Object.assign(frequencyPlan,oldStats);
  missedSnapshot=oldMissed.snapshot;missedFlows=oldMissed.flows;showHistoricalMissed=oldMissed.historical;historicalMissedButton.hidden=oldMissed.buttonHidden;
  missedRoadCache=null;assignmentGeometryCache=null;assignmentAccessCache=null;synchronizeStops(base);
  for(const l of base)if(l.diag)lineDiagnostics.set(l,l.diag);
 };
 try{
  const cfg=networkTailModel.DEFAULTS,occ=Number(occupancy.value)/100,inspectOptions={pointKey:stopKey,distance:dist,maxTailPeak:Math.min(cfg.maxTailPeak,fleetTypes.mini.capacity*occ)};
  synchronizeStops(base);
  await netStage('Końcówki linii · analiza rzeczywistych potoków kierunkowych');
  const offers=[];
  for(const l of base){
   if(l.manualDirections||!servicePeriodModel.automaticFleet(l)||l.tailOptimization?.role==='feeder'||l.tailOptimization?.role==='extended'||servicePeriodModel.sparse(l.servicePlan)||!(fleetCount(l)>0)||servicePeriodModel.limits(l).min>30)continue;
   const dirs=currentDirections(l),candidates=networkTailModel.inspect(l,dirs,inspectOptions);
   if(!candidates.length)continue;
   const best=candidates[0],name=l.directionStopNames?.[stopKey(best.cut[0])]||best.cut[0].map(v=>v.toFixed(5)).join(', ');
   const info={line:String(l.name),cut:name,side:best.side,tailKm:best.tailKm,tailPeak:best.tailPeak,tailDaily:best.tailDaily,corePeak:best.corePeak,status:'brak potwierdzonego krańca'};
   report.candidates.push(info);offers.push({l,dirs,candidates,info,score:best.score*60/servicePeriodModel.limits(l).min});
  }
  if(!offers.length)return finish();
  if(!oldStats.demandAudit?.valid){report.reason='brak poprawnego bilansu popytu bazowego';return finish()}
  const features=await cachedNetworkFeatures(),{terminals:exactTerminals,catalog}=await weakTerminalCatalogue(features,base);
  const active=base.filter(l=>fleetCount(l)>0),reserved=new Set(),proposals=[];
  const seq=vs=>vs.map(v=>(v.stopPositions||v.stops).map(stopKey));
  for(const o of offers.sort((a,b)=>b.score-a.score)){
   if(reserved.has(o.l))continue;
   let selected=null;
   for(const candidate of o.candidates){
    const choices=exactTerminals.filter(t=>String(t.line??'')!==String(o.l.name)&&candidate.cut.every(p=>dist(p,t.p)<=cfg.terminalRadius)).sort((a,b)=>dist(candidate.cut[0],a.p)+dist(candidate.cut[1],a.p)-dist(candidate.cut[0],b.p)-dist(candidate.cut[1],b.p));
    for(const terminal of choices){
     const geometry=await networkTailModel.splitAt(o.l,o.dirs,candidate,terminal,{pointKey:stopKey,distance:dist,route:(a,b)=>directionGraph.routeManual(a,b)});
     if(!geometry)continue;
     // A short connector must not eat the useful distance saving.
     const newCoreKm=geometry.core.reduce((n,v)=>n+v.km,0);
     if(cycleKm(o.l)-newCoreKm<2*cfg.minTailKm-.5)continue;
     const cover=active.find(l=>l!==o.l&&!reserved.has(l)&&currentDirections(l)?.every(Boolean)&&networkTailModel.coveredSequence(seq(currentDirections(l)),seq(geometry.tail)));
     selected={...o,candidate,geometry,cover,terminal};break;
    }
    if(selected)break;
   }
   if(selected){
    const c=selected.candidate;o.info.status='kandydat do przeliczenia';o.info.terminal=selected.terminal.name;o.info.terminalSource=selected.terminal.source;o.info.tailKm=c.tailKm;o.info.tailPeak=c.tailPeak;o.info.tailDaily=c.tailDaily;o.info.cut=o.l.directionStopNames?.[stopKey(c.cut[0])]||c.cut[0].join(', ');
    proposals.push(selected);if(selected.cover)reserved.add(selected.cover);reserved.add(o.l);
   }
   if(proposals.length%5===0)await generationYield();
  }
  if(!proposals.length){report.reason='brak potwierdzonego krańca i legalnych dojazdów';return finish()}
  const oldStops=new Set(activeCoverageStops(base).keys()),before=slimmingTotals(base);
  const snapshot=(routes,totals=slimmingTotals(routes))=>({...totals,served:frequencyPlan.stats?.served,unservedAccess:frequencyPlan.stats?.unservedAccess,weightedId:frequencyPlan.demandAudit?.weightedId,valid:!!frequencyPlan.demandAudit?.valid&&(!!frequencyPlan.optimizer?.valid||((balanceMode.value==='legacy'||frequencyPlan.optimizer?.fallbackService)&&routes.every(l=>{const t=fleetTypes[l.vehicleType],w=t&&servicePeriodModel.worst(l,t.capacity*occ);return !!t&&!w?.overloaded})))});
  const baseline={...snapshot(base,before),valid:!!oldStats.demandAudit?.valid};report.before={lines:before.lines,buses:before.buses,km:before.km,cost:before.cost,served:baseline.served};
  if(!schoolRelations)schoolRelations=networkCorridorModel.schoolRelations(flows,poiDiagnostics,features.filter(f=>f.geometry?.type==='Point'&&['village','hamlet','town','city','suburb'].includes(f.properties?.tags?.place)&&f.properties?.tags?.name).map(f=>({p:center(f),name:f.properties.tags.name,kind:f.properties.tags.place})).filter(v=>v.p),{pointKey:key,dist,walkKm:walkingAccessModel().max});
  const reach=accessModel();
  const schoolOffer=routes=>{
   const directions=routes.flatMap(l=>(currentDirections(l)||[]).flatMap((v,d)=>v?[{l,d,stops:v.stopPositions||v.stops||[]}]:[])),out=new Set();
   const has=(a,b,h)=>directions.some(({l,d,stops})=>{if(!(servicePeriodModel.at(l,h,d)>0))return false;let boarded=false;for(const p of stops){if(boarded&&dist(p,b)<=reach(b))return true;if(dist(p,a)<=reach(a))boarded=true}return false});
   for(const [i,r] of schoolRelations.entries()){for(const h of [7,13,14])if(has(h===7?r.a:r.b,h===7?r.b:r.a,h))out.add(i+'|'+h)}return out;
  };
  const oldSchool=schoolOffer(base),loss=Math.min(.005,Math.max(0,Number(generationLoss.value)||0)/100);
  const makeClean=l=>({...generationGeometry(l),interval:l.interval,servicePlan:structuredClone(l.servicePlan)});
  const makeLine=(l,dirs,name,role,proposal)=>{
   const v=dirs[0],g=generationGeometry(l);for(const k of ['directionStopNames','stopNames','waypoints','excludedStops','directionSource','directionVariants','sharedStopPlan','corridorHeadway','tailOptimization','manualDirections','vehicleMode'])delete g[k];
   const stops=[...new Set(v.indices)].sort((a,b)=>a-b),directionStopNames={};
   for(const d of dirs)for(const p of d.stopPositions){const k=stopKey(p),name=l.directionStopNames?.[k]||l.stopNames?.[l.path.findIndex(q=>stopKey(q)===k)]||catalog.get(k)?.name||(k===stopKey(proposal.terminal.p)?proposal.terminal.name:null);if(name)directionStopNames[k]=name}
   const geometry=dirs.map(({indices,...d})=>d);
   Object.assign(g,{name,path:v.path,km:v.km,stops,stopNames:Object.fromEntries(stops.flatMap(i=>directionStopNames[stopKey(v.path[i])]?[[i,directionStopNames[stopKey(v.path[i])]]]:[])),directionStopNames,directionVariants:geometry,directionSource:JSON.stringify(v.path),sharedStopPlan:'shared-v3:'+stops.join(','),manualDirections:false,demand:null,vehicleType:role==='core'?l.vehicleType:'mini',interval:role==='core'?l.interval:60,tailOptimization:{version:1,source:String(l.tailOptimization?.source||l.name),role,terminal:proposal.terminal.name,terminalSource:proposal.terminal.source}});
   if(role==='core'&&l.corridorHeadway)g.corridorHeadway=l.corridorHeadway;
   if(role!=='core'){g.vehicleMode='mini';g.tier='peripheral'}
   return g;
  };
  function makeTrial(parts,mode){
   const names=new Set(base.map(l=>String(l.name))),nextNames=(name,suffix)=>{let n=name+suffix,i=2;while(names.has(n))n=name+suffix+i++;names.add(n);return n};
   const byLine=new Map(parts.map(p=>[p.l,p])),changes=[],routes=[];
   for(const l of base){
    const p=byLine.get(l);if(!p){routes.push(makeClean(l));continue}
    const core=makeLine(l,p.geometry.core,l.name,'core',p);routes.push(core);let feeder=null;
    if(!p.cover){
     const name=nextNames(String(l.name),mode==='extended'?'W':'D');
     if(mode==='extended'){
      // Rare full-length courses keep direct rides to the tail if the
      // feeder transfer alternative proves worse. Same routed geometry.
      feeder=makeClean(l);delete feeder.servicePlan;delete feeder.corridorHeadway;
      Object.assign(feeder,{name,interval:60,vehicleMode:'mini',vehicleType:'mini',tier:'peripheral',tailOptimization:{version:1,source:String(l.name),role:'extended',terminal:p.terminal.name,terminalSource:p.terminal.source}});
     }else feeder=makeLine(l,p.geometry.tail,name,'feeder',p);
     routes.push(feeder);
    }
    changes.push({line:String(l.name),feeder:feeder?.name??String(p.cover?.name??''),mode:p.cover?'covered':mode,terminal:p.terminal.name,terminalSource:p.terminal.source,tailKm:p.candidate.tailKm,tailPeak:p.candidate.tailPeak,tailDaily:p.candidate.tailDaily,corePeak:p.candidate.corePeak,oldCycleKm:cycleKm(l),newCoreCycleKm:cycleKm(core),oldCourses:servicePeriodModel.vehicleKm(l,cycleKm(l),18,currentDirections(l)?.map(v=>v?.km))/cycleKm(l),feederRef:feeder});
   }
   return {routes,changes};
  }
  // At most two expensive reassignments per action; no artificial limit to
  // the number of lines. If a batch fails, retry its strongest half using
  // through-courses rather than forcing extra transfers.
  const attempts=[{parts:proposals,mode:'split'},{parts:proposals.slice(0,Math.max(1,Math.ceil(proposals.length/2))),mode:'extended'}];
  for(const [i,{parts,mode}] of attempts.entries()){
   const {routes,changes}=makeTrial(parts,mode);report.tested=true;
   if(i)restore();
   try{
    await netStage('Końcówki · '+(mode==='split'?'skrócone magistrale i minibusy':'rzadsze kursy wydłużone')+' · '+parts.length+' zmian');
    assignmentGeometryCache=null;assignmentAccessCache=null;
    await balanceNetwork(routes,{review:false,shared:false,generationFallback:true});
    synchronizeStops(routes);
    const trial=snapshot(routes),newStops=activeCoverageStops(routes),newSchool=schoolOffer(routes),missingStops=[...oldStops].filter(k=>!newStops.has(k)),missingSchool=[...oldSchool].filter(k=>!newSchool.has(k));
    const protectedTrips=networkTailModel.missingProtected(oldMissed.flows,missedFlows,stopKey);
    const feederInvalid=changes.filter(c=>{
     const l=c.feederRef;if(!l)return false;
     const trips=servicePeriodModel.vehicleKm(l,cycleKm(l),18,currentDirections(l)?.map(v=>v?.km))/cycleKm(l);
     const both=[0,1].every(d=>Array.from({length:24},(_,h)=>servicePeriodModel.at(l,h,d)).some(t=>t>0));
     return l.vehicleType!=='mini'||!both||trips>Math.max(2,c.oldCourses*.65)+1e-5;
    }).map(c=>c.feeder);
    const check=networkTailModel.checkTrial(baseline,trial,{loss,missingStops:missingStops.length,missingSchool:missingSchool.length,protectedIncrease:protectedTrips.increase,feederInvalid:feederInvalid.length});
    report.attempts.push({mode,lines:parts.map(p=>String(p.l.name)),after:{lines:trial.lines,buses:trial.buses,km:trial.km,cost:trial.cost,served:trial.served},missingStops,missingSchool,protectedTrips,feederInvalid,...check});
    if(!check.ok)continue;
    await nameNetworkStops(routes,routes.filter(l=>l.tailOptimization));
    report.accepted=true;for(const p of proposals)p.info.status=parts.includes(p)?'zaakceptowano':'nie wybrano do drugiej próby';report.changes=changes.map(({feederRef,...c})=>c);report.after=report.attempts.at(-1).after;report.lossTolerance=loss;
    // Keep the baseline shared-stop report, as this trial deliberately did
    // not re-normalize the stops and the separate geometry audit is above.
    frequencyPlan.commonStops=oldStats.commonStops;
    return finish(routes);
   }catch(e){if(milpPlanReview.isCancelled(e))throw e;report.attempts.push({mode,error:String(e.message||e)});}
  }
  restore();for(const p of proposals)p.info.status='odrzucono po ponownym przypisaniu';report.reason='próby nie potwierdziły oszczędności przy zachowanej obsłudze';return finish();
 }catch(e){restore();report.reason=String(e.message||e);console.warn('Pominięto optymalizację końcówek',e);return finish()}
}

recalcFreq.onclick=async()=>{if(demandRestorePending){alert('Trwa wczytywanie potoków z serwera.');return}if(generate.disabled||optimizingAll||activeEditor){alert('Zakończ trwające obliczenia lub edycję trasy.');return}if(!lines.length){alert('Brak linii do przeliczenia.');return}if(!flows.length){status.textContent='Brak potoków podróży na tym komputerze.';if(confirm('Brak wczytanych potoków podróży. Sprawdź komunikat w sekcji Symulacja podróży. Wygenerować nowe? Po zakończeniu kliknij ponownie Przelicz zapotrzebowanie.')){run.scrollIntoView({block:'center'});run.click()}return;}try{assertAssignmentInputs()}catch(e){status.textContent=e.message;alert(e.message);return}netOutcome.hidden=true;status.textContent='Rozpoczynam przeliczanie sieci…';generate.disabled=recalcFreq.disabled=true;releaseCoverageForAssignment();recalcAssigning=true;missedDrawVersion++;missedLayer.clearLayers();clearMissedFocus();missedRoadCache=null;missedGraph=null;missedFeatures=null;const oldMissed={snapshot:missedSnapshot,flows:missedFlows};try{const before=latestReport||networkReport(lines);let next=lines.map(l=>{const {loads,directionResults,diag,stopCounts,...route}=l;return structuredClone(route)});await balanceNetwork(next,{forceShared:true});if(!await persistNetwork(next))throw Error('Serwer nie potwierdził zapisu sieci');const common=frequencyPlan.commonStops,sharedChanged=common&&(common.added||common.removed);if(sharedChanged){optimizationBackup=lines;undoOptimize.disabled=false}
lines=next;previousReport=before;latestReport=networkReport(next,frequencyPlan.summary);if(common?.before!=null)latestReport.commonStops=common;latestReport.iterations=frequencyPlan.iterations;latestReport.optimizer=frequencyPlan.optimizer;latestReport.sharedDemand=frequencyPlan.sharedDemand;latestReport.corridors=corridorReport(next);console.table(latestReport.corridors);const corridorPre=document.createElement('pre');corridorPre.textContent='Raport pojemności odcinków\\n'+latestReport.corridors.map(r=>r.line+' · '+r.from+' → '+r.to+' · '+r.status+' · '+r.peak+'/'+r.capacity+' os./h · '+r.km+' km').join('\\n');assignmentProfileBody.append(corridorPre);saveSettings();recalcAssigning=false;renderNet();if(map.hasLayer(missedLayer))scheduleMissedRoad();status.textContent=(frequencyPlan.optimizer?.rejected?'Przypisanie zakończone. Optymalizacja taboru nieudana; ':'Przeliczono częstotliwości; ')+(common?.before!=null?'wspólne przystanki: '+common.before+' → '+common.after+' (istniejące OSM: '+common.existing+'; scalone krańce: '+(common.terminalMerged||0)+'); ':'')+frequencyPlan.summary;netOutcome.textContent=status.textContent;netOutcome.style.color=frequencyPlan.optimizer?.valid===false?'#b45309':'#15803d';netOutcome.hidden=false}catch(e){missedSnapshot=oldMissed.snapshot;missedFlows=oldMissed.flows;const cancelled=milpPlanReview.isCancelled(e);status.textContent=cancelled?'Obliczenia zakończone – pozostawiono poprzedni plan częstotliwości.':'Nie ukończono przeliczenia: '+e.message;netOutcome.textContent=status.textContent;netOutcome.style.color=cancelled?'#475569':'#b91c1c';netOutcome.hidden=false;if(!cancelled)console.error(e);recalcAssigning=false;scheduleCoverage();if(map.hasLayer(missedLayer))scheduleMissedRoad()}finally{recalcAssigning=false;generate.disabled=recalcFreq.disabled=false;netProgress.hidden=netProgressText.hidden=true}};
const toleranceLabel=make('span',' Dopuszczalna utrata obsługiwanych podróży: 10% '),tolerance=make('input');tolerance.type='range';tolerance.min=0;tolerance.max=30;tolerance.step=1;tolerance.value=10;tolerance.oninput=()=>{toleranceLabel.textContent=' Dopuszczalna utrata obsługiwanych podróży: '+tolerance.value+'% '};
const optimize=document.createElement('button'),undoOptimize=document.createElement('button');let optimizationBackup=null;undoOptimize.disabled=true;
undoOptimize.onclick=()=>{if(!optimizationBackup||generate.disabled||optimizingAll||activeEditor)return;try{persistNetwork(optimizationBackup)}catch(e){alert(e.message);return}lines=optimizationBackup;optimizationBackup=null;undoOptimize.disabled=true;renderNet();status.textContent='Przywrócono poprzednią sieć'};

// Preserve connectivity between every surviving pair of original lines.
function networkComponents(routes){
 const parent=routes.map((_,i)=>i),root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i},grid=new Map();
 routes.forEach((l,i)=>{for(const p of l.path){const x=Math.floor(p[1]*70/.3),y=Math.floor(p[0]*111/.3);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){for(const q of grid.get((x+dx)+','+(y+dy))||[]){if(root(i)!==root(q.i)&&dist(p,q.p)<=.3)parent[root(i)]=root(q.i)}}const k=x+','+y;if(!grid.has(k))grid.set(k,[]);grid.get(k).push({i,p})}});
 return new Map(routes.map((l,i)=>[l.name,root(i)]));
}
function preservesComponents(before,after,aliases=new Map()){
 const groups=new Map();for(const [name,id] of before){const n=aliases.get(name)||name;if(!after.has(n))continue;const component=after.get(n);if(groups.has(id)&&groups.get(id)!==component)return false;groups.set(id,component)}return true;
}

const pruneNetwork=async()=>{if(!lines.length||!flows.length){status.textContent='Wczytaj sieć i podróże';return}if(activeEditor){status.textContent='Zakończ edycję trasy';return}optimize.disabled=generate.disabled=undoOptimize.disabled=true;const pause=()=>new Promise(r=>setTimeout(r,0));const original=lines;try{
 const eligible=residentialHubs.filter(h=>h.n>=Math.max(1,Number(threshold.value)||100)).concat(mandatory,[{p:[50.697,16.444],k:'walim'}]),reach=accessModel();
 const near=(p,path)=>{for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],x=(p[1]-a[1])*70,y=(p[0]-a[0])*111,dx=(b[1]-a[1])*70,dy=(b[0]-a[0])*111,t=Math.max(0,Math.min(1,(x*dx+y*dy)/Math.max(1e-12,dx*dx+dy*dy)));if(Math.hypot(x-t*dx,y-t*dy)<=max)return true}return false};
 const od=new Map();for(const f of flows){const a=key(f.a),b=key(f.b);if(a===b)continue;const k=[a,b].sort().join('|');od.set(k,(od.get(k)||0)+f.n)}
 const pairs=[...od].map(([k,n])=>({cells:k.split('|'),n}));const records=[];for(const l of original){records.push({l:JSON.parse(JSON.stringify(l)),homes:eligible.map((h,i)=>near(h.p,l.path)?i:-1).filter(i=>i>=0),cells:new Map([...routeAccessCells(l.path,reach,demandPoints())].map(([k,i])=>[k,l.path[i]]))});if(records.length%10===0){status.textContent='Analiza tras '+records.length+'/'+original.length;await optDetail(status.textContent);await pause()}}
 const homeCounts=new Int32Array(eligible.length);for(const r of records)for(const i of r.homes)homeCounts[i]++;
 // A connection is possible directly or with up to three transfers at a common cell within 300 m.
 const connected=(rs)=>{const index=new Map(),links=new Map();for(const r of rs){links.set(r,new Set([r]));for(const [k,p] of r.cells){if(!index.has(k))index.set(k,[]);const list=index.get(k);for(const q of list)if(dist(p,q.p)<=.3){links.get(r).add(q.r);links.get(q.r).add(r)}list.push({r,p})}}return pairs.map(({cells:[a,b]})=>{const dest=new Set((index.get(b)||[]).map(x=>x.r));let frontier=new Set((index.get(a)||[]).map(x=>x.r)),seen=new Set(frontier);for(let depth=0;depth<=3;depth++){if([...frontier].some(x=>dest.has(x)))return true;const next=new Set();for(const x of frontier)for(const y of links.get(x)||[])if(!seen.has(y)){seen.add(y);next.add(y)}frontier=next;if(!frontier.size)break}return false})};
 status.textContent='Analiza połączeń bazowych…';await optDetail(status.textContent);await pause();const originalComponents=networkComponents(original),baseline=connected(records),fraction=Number(tolerance.value)/100,baselineTrips=pairs.reduce((n,p,i)=>n+(baseline[i]?p.n:0),0),allowedLoss=baselineTrips*fraction;let current=records.slice(),removed=0,checked=0;const cost=l=>l.km*Math.max(3,1920/Math.max(1,Number(l.interval)||60));
 const order=records.filter(r=>r.l.tier==='peripheral').sort((a,b)=>cost(b.l)-cost(a.l));for(const r of order){if(++checked%3===0)await optDetail('Sprawdzono '+checked+'/'+order.length+'; usunięto '+removed+'; pozostało '+current.length+' linii');if(r.homes.some(i=>homeCounts[i]<=1))continue;const trial=current.filter(x=>x!==r);if(!trial.length||!preservesComponents(originalComponents,networkComponents(trial.map(x=>x.l))))continue;const result=connected(trial);if(pairs.reduce((n,p,i)=>n+(baseline[i]&&!result[i]?p.n:0),0)<=allowedLoss){current=trial;for(const i of r.homes)homeCounts[i]--;removed++}if(checked%3===0){status.textContent='Optymalizacja: '+checked+' prób, usunięto '+removed+' linii';await optDetail(status.textContent);await pause()}}
 let next=current.map(r=>r.l);status.textContent='Przeliczanie częstotliwości…';await optDetail(status.textContent);await pause();const before=original.map(l=>JSON.parse(JSON.stringify(l)));const missedBefore=await frequencyPlan(before),totalTransit=transitTotal(flows.filter(f=>key(f.a)!==key(f.b))),missedLimit=missedBefore+Math.floor(Math.max(0,totalTransit-missedBefore)*fraction);let missedAfter=await frequencyPlan(next);const excluded=records.filter(r=>!current.includes(r));let restored=0;while((missedAfter>missedLimit)&&excluded.length){const batch=excluded.splice(0,Math.min(excluded.length,Math.max(1,Math.ceil(excluded.length/4))));next.push(...batch.map(r=>r.l));restored+=batch.length;status.textContent='Przywracanie połączeń: '+restored+'; pozostało '+next.length+' linii';await optDetail(status.textContent);await pause();missedAfter=await frequencyPlan(next)}if(!preservesComponents(originalComponents,networkComponents(next)))throw Error('Optymalizacja rozdzieliłaby sieć');if(missedAfter>missedLimit)throw Error('Nie udało się zachować obsługi podróży; poprzednia sieć pozostaje bez zmian');const kmBefore=original.reduce((n,l)=>n+l.km,0),kmAfter=next.reduce((n,l)=>n+l.km,0);optimizationBackup=original;lines=next;saveNet();renderNet();status.textContent='Optymalizacja: '+original.length+' → '+next.length+' linii; '+kmBefore.toFixed(1)+' → '+kmAfter.toFixed(1)+' km tras; dodatkowe podróże bez połączenia: '+Math.max(0,missedAfter-missedBefore)+' (limit '+(missedLimit-missedBefore)+'); '+frequencyPlan.summary;
 }catch(e){status.textContent='Optymalizacja: '+e.message;console.error(e);throw e}finally{optimize.disabled=generate.disabled=false;undoOptimize.disabled=!optimizationBackup}};

const mergeLabel=make('span',' Minimalny wspólny przebieg: 70% '),mergeShare=make('input');mergeShare.type='range';mergeShare.min=20;mergeShare.max=100;mergeShare.step=5;mergeShare.value=70;mergeShare.oninput=()=>{mergeLabel.textContent=' Minimalny wspólny przebieg: '+mergeShare.value+'% '};
const mergeButton=make('button','Scal podobne linie');const joinButton=make('button','Połącz krótkie linie i fragmenty sieci');mergeButton.hidden=joinButton.hidden=true;
const mergeNetwork=async()=>{
 if(!lines.length||!flows.length||activeEditor||optimize.disabled||generate.disabled){status.textContent='Wczytaj sieć i podróże oraz zakończ inne operacje';return}
 mergeButton.disabled=optimize.disabled=generate.disabled=undoOptimize.disabled=true;
 const original=lines,pause=()=>new Promise(r=>setTimeout(r,0)),clone=l=>JSON.parse(JSON.stringify(l)),point=p=>p.map(v=>Number(v).toFixed(7)).join(','),length=p=>p.slice(1).reduce((n,v,i)=>n+dist(p[i],v),0);
 try{
 const fraction=Number(mergeShare.value)/100,loss=Number(tolerance.value)/100;
 const baseline=await frequencyPlan(original.map(clone)),total=transitTotal(flows.filter(f=>key(f.a)!==key(f.b))),limit=baseline+Math.floor(Math.max(0,total-baseline)*loss);
 let next=original.map(clone),merged=0;
 function candidate(a,b){
  let best=null;const A=a.path,ak=A.map(point),al=length(A);
  for(const B of [b.path,[...b.path].reverse()]){
   const bk=B.map(point),bl=length(B),den=Math.min(al,bl);if(!den)continue;
   const accept=(path,shared)=>{const ratio=shared/den,km=length(path);if(ratio+1e-9<fraction||km>Math.max(60,al,bl)||km>=al+bl-1e-6)return;if(new Set(path.map(point)).size!==path.length)return;if(!best||shared>best.shared)best={path,km,shared}};
   for(let i=0;i<ak.length;i++){if(ak[i]!==bk[0])continue;let n=0;while(i+n<ak.length&&n<bk.length&&ak[i+n]===bk[n])n++;if(n<2)continue;if(n===bk.length)accept(A,bl);else if(i+n===ak.length)accept(A.concat(B.slice(n)),length(B.slice(0,n)))}
   for(let i=0;i<bk.length;i++){if(bk[i]!==ak[0])continue;let n=0;while(i+n<bk.length&&n<ak.length&&bk[i+n]===ak[n])n++;if(n<2)continue;if(n===ak.length)accept(B,al);else if(i+n===bk.length)accept(B.concat(A.slice(n)),length(A.slice(0,n)))}
  }return best
 }
 const rejected=new Set();
 while(true){
  let best=null;
  for(let i=0;i<next.length;i++){for(let j=i+1;j<next.length;j++){const a=next[i],b=next[j];if(a.tier!=='peripheral'||b.tier!=='peripheral')continue;const id=JSON.stringify([a.name,b.name,a.path,b.path]);if(rejected.has(id))continue;const m=candidate(a,b);if(m&&(!best||m.shared>best.m.shared))best={i,j,m,id}}if(i%20===0){await optDetail('Porównywanie tras: '+(i+1)+' / '+next.length);await pause()}}
  if(!best)break;
  const {i,j,m,id}=best,a=next[i],b=next[j],combined={...a,path:m.path,km:m.km,interval:Math.min(a.interval,b.interval)};delete combined.waypoints;
  const trial=next.filter((_,k)=>k!==i&&k!==j).map(clone);trial.push(combined);
  status.textContent='Scalanie '+a.name+' + '+b.name+'; zatwierdzono '+merged;await optDetail(status.textContent);await pause();
  if(!preservesComponents(networkComponents(next),networkComponents(trial),new Map([[b.name,a.name]]))){rejected.add(id);continue}
  next=trial;merged++;if(lines!==original)throw Error('Sieć zmieniono podczas scalania');
 }
 let missed=baseline;if(merged){await optDetail('Weryfikacja całej paczki scaleń: '+merged);missed=await frequencyPlan(next);if(missed>limit){await optDetail('Paczka przekracza limit utraty podróży — pomijam scalenia');next=original;merged=0;missed=baseline}else{optimizationBackup=original;lines=next;if(!optimizingAll){await saveNet();renderNet()}}}status.textContent='Scalanie: '+original.length+' → '+next.length+' linii; połączono '+merged+' par; dodatkowe podróże bez połączenia: '+Math.max(0,missed-baseline)+' (limit '+(limit-baseline)+'); '+frequencyPlan.summary;
 }catch(e){status.textContent='Scalanie: '+e.message;console.error(e);throw e}finally{mergeButton.disabled=optimize.disabled=generate.disabled=false;undoOptimize.disabled=!optimizationBackup}
};

const joinNetwork=async()=>{
 if(!lines.length||!flows.length||activeEditor||generate.disabled||optimize.disabled)return;
 const original=lines,pause=()=>new Promise(r=>setTimeout(r,0)),clone=l=>JSON.parse(JSON.stringify(l)),point=p=>p.map(x=>Number(x).toFixed(7)).join(','),maxLength=Number(maxKm.value)||40
 joinButton.disabled=generate.disabled=optimize.disabled=mergeButton.disabled=true;
 try{
 if(!busGraph){const response=await fetch('/api/walbrzych.php');if(!response.ok)throw Error('HTTP '+response.status);busGraph=demandRoadGraph((await response.json()).features,true,true)}
 let next=original.map(clone),joined=0,bridges=0;
 await optDetail('Obliczanie bazowego obciążenia '+next.length+' linii…');const baseline=await frequencyPlan(next),total=transitTotal(flows.filter(f=>key(f.a)!==key(f.b))),lossLimit=baseline+Math.floor(Math.max(0,total-baseline)*Number(tolerance.value)/100);
 const rejected=new Set();let attempts=0;
 while(true){
 let best=null;
 for(let i=0;i<next.length;i++){if(i%10===0)await optDetail('Przegląd par: '+i+'/'+next.length+'; prób '+attempts+'; połączono '+joined);for(let j=i+1;j<next.length;j++){
 const a=next[i],b=next[j];if(a.tier!=='peripheral'||b.tier!=='peripheral'||a.km+b.km>maxLength)continue;
 for(const A of [a.path,[...a.path].reverse()])for(const B of [b.path,[...b.path].reverse()]){
 const d=dist(A.at(-1),B[0]),id=JSON.stringify([a.name,b.name,point(A[0]),point(B[0]),a.km,b.km]);if(d>2||rejected.has(id))continue;
 const score=d+.02*(a.km+b.km);if(!best||score<best.score)best={i,j,A,B,id,score};
 }}}
 if(!best)break;
 await optDetail('Sprawdzanie wariantu '+(++attempts)+'; połączono '+joined+'; pozostało '+next.length+' linii');
 const {i,j,A,B,id}=best,a=next[i],b=next[j];let path;
 if(point(A.at(-1))===point(B[0]))path=A.concat(B.slice(1));else{const link=busGraph.route(A.at(-1),B[0]);if(!link||link.km>3||point(link.path[0])!==point(A.at(-1))||point(link.path.at(-1))!==point(B[0])){rejected.add(id);continue}path=A.concat(link.path.slice(1),B.slice(1))}
 const km=path.slice(1).reduce((n,p,k)=>n+dist(path[k],p),0);
 if(km>maxLength||new Set(path.map(point)).size!==path.length){rejected.add(id);continue}
 const combined={...a,path,km,interval:Math.min(a.interval,b.interval)};delete combined.waypoints;
 const trial=next.filter((_,k)=>k!==i&&k!==j).map(clone);trial.push(combined);
 if(!preservesComponents(networkComponents(next),networkComponents(trial),new Map([[b.name,a.name]]))){rejected.add(id);continue}
 next=trial;joined++;status.textContent='Połączono odcinki: '+joined;await optDetail(status.textContent);await pause();
 }
 // Connect disconnected components using shortest feasible road links between route endpoints.
 while(true){
 const components=networkComponents(next),groups=new Set(components.values());if(groups.size<=1)break;
 const options=[];for(let i=0;i<next.length;i++)for(let j=i+1;j<next.length;j++){const a=next[i],b=next[j];if(components.get(a.name)===components.get(b.name))continue;for(const p of [a.path[0],a.path.at(-1)])for(const q of [b.path[0],b.path.at(-1)])options.push({p,q,d:dist(p,q)})}
 options.sort((a,b)=>a.d-b.d);let added=false;
 for(const o of options.slice(0,100)){if(o.d>maxLength)break;const l=busGraph.route(o.p,o.q);if(!l||l.km>maxLength||l.km<=0)continue;let name='P'+(bridges+1);while(next.some(x=>x.name===name))name+='P';const trial=next.concat({...l,name,color:colors[next.length%colors.length],tier:'peripheral',interval:60});if(new Set(networkComponents(trial).values()).size>=groups.size)continue;next=trial;bridges++;added=true;break}
 if(!added)break;status.textContent='Łączenie fragmentów: '+bridges;await optDetail(status.textContent);await pause();
 }
 await optDetail('Końcowe przeliczanie obciążenia '+next.length+' linii…');let missed=joined||bridges?await frequencyPlan(next):baseline;const short=next.filter(l=>l.km<2&&violatesMatomi(l));if(short.length){const rejected=new Set(short),trial=next.filter(l=>!rejected.has(l));if(!trial.length||new Set(networkComponents(trial).values()).size>1)throw Error('Usunięcie krótkich linii pozostawiłoby pustą lub niespójną sieć');next=trial;await optDetail('Automatycznie usunięto krótkie linie: '+short.map(l=>l.name).join(', '));missed=await frequencyPlan(next)}if(missed>lossLimit&&!short.length){if(new Set(networkComponents(original).values()).size>1)throw Error('Połączenie fragmentów przekracza limit utraty podróży');await optDetail('Paczka połączeń przekracza limit — zachowano poprzednią sieć');return;}if(lines!==original)throw Error('Sieć zmieniono podczas operacji');optimizationBackup=original;lines=next;if(!optimizingAll){await saveNet();renderNet();}status.textContent='Połączono odcinki: '+joined+'; nowe łączniki: '+bridges+'; usunięto krótkich linii: '+short.length+'; części sieci: '+new Set(networkComponents(next).values()).size+'; '+frequencyPlan.summary;
 }catch(e){status.textContent='Łączenie: '+e.message;console.error(e);throw e}finally{joinButton.disabled=generate.disabled=optimize.disabled=mergeButton.disabled=false;undoOptimize.disabled=!optimizationBackup}
};

let optimizingAll=false;
const optProgress=document.createElement('progress'),optText=document.createElement('div');optProgress.max=4;optProgress.style.width='100%';optProgress.hidden=optText.hidden=true;progressDock.append(optText,optProgress);let optPhase=0,optTitle='';
const optDetail=async(detail)=>{if(!optimizingAll)return;optText.textContent='Etap '+(optPhase+1)+' / 4: '+optTitle+' — '+detail;await new Promise(r=>setTimeout(r,20))};
const optStage=async(n,title)=>{optPhase=n;optTitle=title;optProgress.hidden=optText.hidden=false;optProgress.value=n;await optDetail('w toku…')};
optimize.onclick=async()=>{
 if(optimizingAll||generate.disabled||!lines.length||!flows.length||activeEditor)return;
 optimizingAll=true;const original=JSON.parse(JSON.stringify(lines)),previousBackup=optimizationBackup;
 try{
 await optStage(0,'Łączenie krótkich odcinków');await joinNetwork();await optStage(1,'Scalanie podobnych linii');await mergeNetwork();await optStage(2,'Usuwanie zbędnych linii');await pruneNetwork();await optStage(3,'Kontrola spójności i częstotliwości');
 if(new Set(networkComponents(lines).values()).size!==1)throw Error('Nie udało się połączyć wszystkich fragmentów sieci');
 await frequencyPlan(lines);const lawful=await enforceMatomi(lines,optDetail);lines=lawful.routes;if(!lines.length||new Set(networkComponents(lines).values()).size!==1)throw Error('Prawo Matomiego pozostawiło pustą lub niespójną sieć');saveNet();renderNet();optimizationBackup=original;
 status.textContent='Optymalizacja zakończona: '+original.length+' → '+lines.length+' linii; spójna sieć; '+frequencyPlan.summary;
 }catch(e){lines=original;optimizationBackup=previousBackup;saveNet();renderNet();status.textContent='Optymalizacja przerwana: '+e.message+'; przywrócono poprzednią sieć';console.error(e)}
 finally{optimizingAll=false;optProgress.hidden=optText.hidden=true;undoOptimize.disabled=!optimizationBackup}
};
// Protect places that are already served; the real walking graph (including
// NMT when available) determines which lines can replace that access.
async function slimmingRequiredPlaces(routes,features,labelPrefix='Odchudzanie',exactTargets=[],existingGraph=null){
 const reach=accessModel(),walking=walkingAccessModel(),points=new Map();
 const add=(p,label,max=null)=>{
  if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))return;
  const r=Math.min(walking.max-.001,max??reach(p));if(!(r>0))return;
  const k=stopKey(p),old=points.get(k);if(!old||r<old.max)points.set(k,{p,label,max:r});
 };
 for(const v of mandatory)add(v.p,'Punkt obowiązkowy');
 add([50.697,16.444],'Walim');
 for(const f of features){
  const t=f.properties?.tags||{},cats=f.properties?.categories||[];
  if(f.geometry?.type==='Point'&&t.name&&['city','town','village','hamlet','suburb'].includes(t.place))add(center(f),t.name);
  if(cats.includes('hospital')||publicOfficeModel.classify(f))add(center(f),t.name||'Generator obowiązkowy');
 }
 for(const v of Object.values(poiDiagnostics)){
  if((v.workersDeclared>=200&&v.transitShare!==0)||v.railAssigned>0||v.kind==='hospital')add(v.position,v.name||'Duży generator',v.workersDeclared>=200?.5:null);
 }
 for(const t of exactTargets)if(t.max>0)points.set('exact:'+t.label+':'+stopKey(t.p),{p:t.p,label:t.label,max:t.max,exact:true});
 const stops=routes.map(l=>[...coverageStops([l]).values()]);
 await netStage(labelPrefix+' · ochrona miejscowości i generatorów');
 const graph=existingGraph||await buildCoverageGraph(features,await loadWalkingElevation());
 const groups=[],names=[];let checked=0,uncovered=0,approximate=0;
 for(const {p,label,max,exact} of points.values()){
  const near=stops.map((ps,i)=>({i,ps:ps.filter(q=>dist(p,q)<=max)})).filter(r=>r.ps.length);
  if(near.length){
   // A conservative geometric substitute only if the graph cannot snap
   // the point or find any walkable stop that was present in the input.
   const ds=await graph.distances([p],max,()=>true,.15);
   const actual=near.filter(({ps})=>ps.some(q=>{const snap=graph.snap(q,.075);return snap&&ds&&ds[snap[0]]+snap[1]<=max})).map(r=>r.i);
   if(exact&&!actual.length)uncovered++;
   else{if(!actual.length)approximate++;groups.push(actual.length?actual:near.map(r=>r.i));names.push(label)}
  }else uncovered++;
  if(++checked%10===0||checked===points.size)await netStage(labelPrefix+' · punkty chronione',checked,points.size);
 }
 return {groups,names,uncovered,approximate};
}
function slimmingTotals(routes){
 const values=routes.map(l=>{
  const buses=fleetCount(l),km=servicePeriodModel.vehicleKm(l,cycleKm(l),18,currentDirections(l)?.map(v=>v?.km));
  return {buses,km,cost:networkSlimmingModel.costs(buses,km)};
 });
 return {lines:routes.length,buses:values.reduce((n,r)=>n+r.buses,0),km:values.reduce((n,r)=>n+r.km,0),
  cost:values.reduce((n,r)=>n+r.cost,0),costs:values.map(r=>r.cost)};
}
function slimmingComponents(links,selection){
 const byIndex=new Map(selection.map((i,j)=>[i,j])),seen=new Set(),groups=[];
 for(const start of selection){if(seen.has(start))continue;const group=[],queue=[start];seen.add(start);
  for(let i=0;i<queue.length;i++){const v=queue[i];group.push(byIndex.get(v));
   for(const k of links[v])if(byIndex.has(k)&&!seen.has(k)){seen.add(k);queue.push(k)}
  }groups.push(group);
 }return groups;
}
async function slimCurrentNetwork({background=false}={}){
 if(!canEdit||generate.disabled||recalcFreq.disabled||optimizingAll||activeEditor||demandRestorePending||demandGenerating||!serverReady||serverFailed)return;
 if(lines.length<2||!flows.length){if(!background)alert('Wczytaj sieć i wygeneruj potoki podróży.');return}
 let params;try{params=networkSlimmingModel.parseSettings(slimLoss.value,slimThreshold.value)}catch(e){designSettings.open=true;if(!background)alert(e.message);else status.textContent=e.message;return}
 if(lines.some(l=>!Number.isFinite(l.dailyBoardings))){if(!background)alert('Najpierw wykonaj przeliczenie częstotliwości obecnej sieci.');return}
 const original=lines,{lossTolerance,thresholdBoardings}=params;
 const before=latestReport||networkReport(original),oldTotals=slimmingTotals(original);
 const oldStats={...frequencyPlan},oldMissed={snapshot:missedSnapshot,flows:missedFlows,historical:showHistoricalMissed,buttonHidden:historicalMissedButton.hidden};
 const oldGeometry=assignmentGeometryCache;
 let saved=false;
 const routeCopy=l=>{const {loads,directionResults,diag,stopCounts,hourly,noiseConsolidation,...geometry}=l;return structuredClone(geometry)};
 const reset=l=>{l.interval=30;delete l.servicePlan;if(!fleetTypes[l.vehicleType])l.vehicleType='solo';return l};
 const display=(msg,ok=false)=>{status.textContent=msg;netOutcome.textContent=msg;netOutcome.style.color=ok?'#15803d':'#475569';netOutcome.hidden=false};
 const walkingSignature=()=>JSON.stringify([walkingAccessModel().points,walkingChoiceWeight(),directWalkMinutes(),Number(occupancy.value),balanceMode.value,access.value,minAccess.value,densityScale.value]);const initialParameters=walkingSignature();
 const validateDemand=(id)=>{if(frequencyPlan.demandAudit?.weightedId!==id||!frequencyPlan.demandAudit?.valid||walkingSignature()!==initialParameters)throw Error('Zmieniono popyt lub parametry podczas odchudzania – przelicz ponownie')};
 const capacityBad=routes=>new Map(routes.flatMap(l=>{
  const w=servicePeriodModel.worst(l,(fleetTypes[l.vehicleType]?.capacity||0)*Number(occupancy.value)/100);
  return w?.overloaded?[[String(l.name),Math.max(0,w.peak-w.capacity)]]:[];
 }));
 const oldBad=capacityBad(original);
 generate.disabled=recalcFreq.disabled=slimButton.disabled=true;netOutcome.hidden=true;recalcAssigning=true;releaseCoverageForAssignment();missedDrawVersion++;missedLayer.clearLayers();clearMissedFocus();missedRoadCache=null;missedGraph=null;missedFeatures=null;
 try{
  const baselineRoutes=original.map(l=>reset(routeCopy(l)));
  await netStage('Odchudzanie · bazowe przypisanie podróży (takt 30 min)');
  // Keep the exact existing direction geometry when already present.
  if(baselineRoutes.some(l=>!currentDirections(l)?.every(Boolean)))await planDirectionalGeometry(baselineRoutes);
  await frequencyPlan(baselineRoutes,'Odchudzanie · baza · ',true,true);
  const base={...frequencyPlan.stats},id=frequencyPlan.demandAudit.weightedId;let assignment=frequencyPlan.solverInput;frequencyPlan.solverInput=null;
  if(!assignment||!(base.served>0))throw Error('Brak przypisania bazowego');
  const fixed=original.flatMap((l,i)=>l.manualDirections||l.waypoints?.length||!['main','secondary','peripheral','connector'].includes(l.tier)||
    l.vehicleMode&&l.vehicleMode!=='auto'||l.dailyBoardings>=thresholdBoardings||baselineRoutes[i].dailyBoardings>=thresholdBoardings?[i]:[]);
  if(fixed.length===original.length){display('Odchudzanie: nie ma automatycznych linii poniżej progu '+thresholdBoardings+'.');return}
  // Keep geometry and boarding totals only; avoid sending large load arrays to the connectivity worker.
  for(const l of baselineRoutes)for(const k of ['loads','directionResults','diag','stopCounts','hourly'])delete l[k];
  await netStage('Odchudzanie · spójność po rzeczywistej sieci pieszej');
  const connections=await connectedComponents(baselineRoutes,true);
  const protectedPlaces=await slimmingRequiredPlaces(baselineRoutes,await cachedNetworkFeatures());
  const model=networkSlimmingModel.build({costs:oldTotals.costs,fixed,required:[...connections.groups,...protectedPlaces.groups],
    assignment,maxLegLoss:lossTolerance});assignment=null;
  const session=await fetch('/session-status.php',{cache:'no-store'}).then(r=>r.json());
  if(!session.logged_in||!session.csrf)throw Error('Zaloguj się ponownie');
  await netStage('Odchudzanie MILP · '+(original.length-fixed.length)+' kandydatów · '+model.required.length+' grup ochrony');
  const response=await fetch('/api/bus-solver.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(model)});
  let result;try{result=await response.json()}catch{throw Error('Solver HTTP '+response.status+' – nieprawidłowa odpowiedź')}
  if(!response.ok||!result.ok)throw Error(result.error||'Solver HTTP '+response.status);
  const proposed=networkSlimmingModel.verify(model,result),selected=new Set(proposed.selected);
  let removed=original.map((l,i)=>i).filter(i=>!selected.has(i)).sort((a,b)=>baselineRoutes[b].dailyBoardings-baselineRoutes[a].dailyBoardings||oldTotals.costs[a]-oldTotals.costs[b]);
  const initiallyRemoved=removed.length;
  if(!initiallyRemoved){display('Odchudzanie: MILP nie znalazł linii możliwych do usunięcia przy zadanych ograniczeniach.');return}
  const minServed=base.served*(1-lossTolerance),eps=Math.max(.001,base.served*1e-8);
  let trial=null,trialStats=null,keepIds=null,attempts=0;
  // Verify a complete batch; restore half of the rejected routes if real
  // transfers or OD assignment do not pass. Limit full assignments to 4.
  for(let attempt=0;attempt<4&&removed.length;attempt++){
   attempts++;
   const ids=[...selected].sort((a,b)=>a-b);
   if(networkSlimmingModel.preservesComponents(connections.groups,ids,slimmingComponents(connections.links,ids))){
    const draft=ids.map(i=>reset(routeCopy(baselineRoutes[i])));
    await netStage('Odchudzanie · weryfikacja '+attempts+'/4 · '+draft.length+' linii');
    await frequencyPlan(draft,'Odchudzanie · próba '+attempts+' · ',true);
    validateDemand(id);
    if(frequencyPlan.stats.served+eps>=minServed){trial=draft;trialStats={...frequencyPlan.stats};keepIds=ids;break}
   }
   for(const i of removed.splice(0,Math.ceil(removed.length/2)))selected.add(i);
   await netStage('Odchudzanie · przywracanie linii; pozostało do usunięcia '+removed.length);
  }
  if(!trial){display('Odchudzanie: żadna sprawdzona paczka usunięć nie zachowała spójności i limitu '+(100*lossTolerance)+'% podróży. Poprzednia sieć pozostaje.');return}
  // Restore previously selected service as the starting point for the
  // fleet optimizer. It runs its own baseline at 30 min on this subset.
  trial.forEach((l,j)=>{const prev=original[keepIds[j]];l.interval=prev.interval;l.vehicleType=prev.vehicleType;if(prev.servicePlan)l.servicePlan=structuredClone(prev.servicePlan);else delete l.servicePlan});
  await netStage('Odchudzanie · ponowny dobór częstotliwości i taboru');
  await balanceNetwork(trial,{review:!background});validateDemand(id);
  if(frequencyPlan.stats.served+eps<minServed)throw Error('Po doborze taboru przekroczono dopuszczalną utratę podróży');
  if(frequencyPlan.optimizer?.rejected)throw Error('Nie udało się potwierdzić planu taborowego dla odchudzonej sieci');
  const newBad=capacityBad(trial);
  if([...newBad].some(([name,extra])=>extra>(oldBad.get(name)||0)+.001))throw Error('Nowy plan zwiększa niedobór pojemności. Poprzednia sieć pozostaje.');
  const totals=slimmingTotals(trial),finalServed=frequencyPlan.stats.served,lost=Math.max(0,base.served-finalServed);
  if(!(totals.cost<oldTotals.cost-1e-5)||totals.buses>oldTotals.buses||totals.km>oldTotals.km+.01)throw Error('Po weryfikacji nie ma jednoczesnej oszczędności taboru i wozokilometrów');
  const msg='Odchudzanie MILP: '+original.length+' → '+trial.length+' linii; autobusy '+oldTotals.buses+' → '+totals.buses+'; wozokm/dobę '+Math.round(oldTotals.km)+' → '+Math.round(totals.km)+'; podróże przy bazowym takcie '+Math.round(base.served)+' → '+Math.round(finalServed)+' (utrata '+(100*lost/base.served).toFixed(2)+'%, limit '+(100*lossTolerance)+'%)';
  await netStage(msg);
  if(!background&&!await reviewNetworkVariant({title:'Odchudzona sieć gotowa do zapisu',info:msg+'\nPrzed zapisem zostanie pobrana kopia poprzedniej sieci.',download:()=>downloadNetworkVariant(trial,before,msg)})){display('Nie zapisano odchudzenia. '+msg);return}
  if(lines!==original)throw Error('Sieć zmieniono podczas analizy');validateDemand(id);
  // Download the original network with its original unserved snapshot.
  const finalMissed={snapshot:missedSnapshot,flows:missedFlows};
  missedSnapshot=oldMissed.snapshot;missedFlows=oldMissed.flows;
  try{downloadNetworkProject()}finally{missedSnapshot=finalMissed.snapshot;missedFlows=finalMissed.flows}
  if(!await persistNetwork(trial,{background}))throw Error('Serwer nie potwierdził zapisu odchudzonej sieci');
  saved=true;lines=trial;optimizationBackup=original;undoOptimize.disabled=false;
  previousReport=before;latestReport=networkReport(lines,frequencyPlan.summary+' · '+msg);
  latestReport.optimizer=frequencyPlan.optimizer;latestReport.iterations=frequencyPlan.iterations;latestReport.sharedDemand=frequencyPlan.sharedDemand;latestReport.corridors=corridorReport(lines);
  latestReport.slimming={method:'milp-leg-cover-v1',before:oldTotals,after:totals,baselineServed:base.served,trialServed:trialStats.served,finalServed,lost,maxLoss:lossTolerance,weightedId:id,protectedPlaces:protectedPlaces.names,uncoveredPlaces:protectedPlaces.uncovered,approximatePlaces:protectedPlaces.approximate,protectedLines:fixed.length,initiallyRemoved,removed:original.filter((_,i)=>!keepIds.includes(i)).map(l=>String(l.name)),attempts,solver:proposed};
  saveSettings();display(msg,true);
 }catch(e){if(!milpPlanReview.isCancelled(e))console.error(e);display('Odchudzania nie zapisano: '+(milpPlanReview.isCancelled(e)?'anulowano plan':e.message))}
 finally{
  if(!saved){
   missedSnapshot=oldMissed.snapshot;missedFlows=oldMissed.flows;showHistoricalMissed=oldMissed.historical;historicalMissedButton.hidden=oldMissed.buttonHidden;
   for(const k of Object.keys(frequencyPlan))if(!(k in oldStats))delete frequencyPlan[k];Object.assign(frequencyPlan,oldStats);
   assignmentGeometryCache=oldGeometry;
  }
  recalcAssigning=false;generate.disabled=recalcFreq.disabled=slimButton.disabled=false;netProgress.hidden=netProgressText.hidden=true;
  if(saved)renderNet();else scheduleCoverage();
  if(map.hasLayer(missedLayer))scheduleMissedRoad();
 }
}

// A clean planning copy: do not copy heavy loads/diagnostics or mutate live routes.
function generationGeometry(l){
 const {loads,diag,directionResults,stopCounts,servicePlan,hourly,peak,dailyBoardings,buses,noiseConsolidation,...geometry}=l;
 return {...structuredClone(geometry),interval:30,vehicleType:l.vehicleType||'solo'};
}
async function compactBaseline(routes,description,policy='strict'){
 const draft=routes.map(generationGeometry);
 await planDirectionalGeometry(draft,{reference:policy==='reference',shared:policy!=='reference'});
 let checked;try{checked=networkCompactModel.directionalRoutes(draft,currentDirections,policy)}
 catch(e){throw Error(description+': '+e.message)}
 if(checked.issues.length){
  const msg=description+' · '+(policy==='reference'?'przypisanie historyczne z przybliżonym przebiegiem':'pominięte nielegalne kandydatury')+': '+checked.issues.join(', ');
  console.warn(msg);await netStage(msg);
 }
 await frequencyPlan(checked.routes,description+' · ',true);
 return {routes:checked.routes,issues:checked.issues,stats:{...frequencyPlan.stats,weightedId:frequencyPlan.demandAudit.weightedId,directionIssues:checked.issues}};
}
async function chooseCompactNetwork(working,od,points,reach,features,mid,hi,loss,exactWorkplaces=[],planningAccess=null,existingGraph=null,reference=[],population=new Map(),referenceDemand=null,schoolRelations=[]){
 const baseline=await compactBaseline(working,'Sieć robocza – wspólny takt 30 min','working');
 const occupied=Number(occupancy.value)/100;
 const workingDemand=networkCorridorModel.measured(baseline.routes,{pointKey:stopKey,dist});
 const original=baseline.routes.map(l=>({...l,stops:lineStops(l).slice()})),workingCount=original.length;
 // This is part of route generation itself, before the global MILP chooses
 // routes. The uncut alternative remains available for direct school/work
 // trips, while the independent trunk and short feeder are costed according
 // to their own measured loads, not the peak of the entire long line.
 await netStage('MILP · słabe końcówki: warianty magistral i minibusów przed wyborem tras');
 let tailPlanning={routes:[],audit:[]};
 try{
  const {terminals}=await weakTerminalCatalogue(features,[...working,...lines]);
  tailPlanning=await networkTailModel.planningAlternatives(baseline.routes,{getDirections:currentDirections,terminals,route:(a,b)=>directionGraph.routeManual(a,b),estimate:networkCompactModel.estimateService,occupancy:occupied,pointKey:stopKey,distance:dist,
   yieldProgress:(n,added)=>netStage('MILP · słabe końcówki: '+n+' analizowanych · '+added+' wariantów')});
 }catch(e){tailPlanning={routes:[],audit:[],error:String(e.message||e)};console.warn('Warianty słabych końcówek:',e)}

 // Keep useful existing through-services as alternatives instead of starting
 // from a clean slate on every run. Do not copy incomplete/manual geometry
 // into an automatic route or treat the pooled demand as the baseline.
 const signature=l=>JSON.stringify([!!l.circular,!!l.oneWay,lineStops(l).map(i=>stopKey(l.path[i]))]);
 const seen=new Set(original.map(signature));
 for(const l of reference){
  const vs=currentDirections(l),k=signature(l);
  if(l.manualDirections||!vs?.length||vs.some(v=>!v)||seen.has(k)||l.km>hi||original.length>=Math.min(1200,2000-tailPlanning.routes.length))continue;
  const path=busGraph.stopCatalogue.expand(l.path),stops=positionIndices(path,lineStops(l).map(i=>l.path[i]));
  if(!stops)continue;
  seen.add(k);original.push({...l,path,stops});
 }
 const referenceCount=original.length-workingCount;
 normalizeBaseStopLayout(original,busGraph.stopCatalogue);
 await netStage('MILP · największe korytarze: rzeczywisty godzinowy potok i wspólne drogi');
 const corridors=networkCorridorModel.discover(original,[workingDemand,referenceDemand],{pointKey:stopKey,dist});
 const corridorRoutes=networkCorridorModel.alternatives(original.map(l=>({...l,hourlyProfile:networkCompactModel.profile(l)})),corridors,{pointKey:stopKey,dist,canReverse:busGraph.canReverse,maxKm:hi,maxAdded:Math.min(500,Math.max(0,2000-original.length-tailPlanning.routes.length))});
 await netStage('MILP · '+corridors.length+' głównych korytarzy · '+corridorRoutes.length+' wariantów magistral i dowozów');
 await netStage('MILP · budowa linii przelotowych z oszacowaniem taboru i częstotliwości');
 const merged=await networkCompactModel.candidates(original,{
  distance:dist,pointKey:stopKey,route:async(a,b)=>{await generationYield();return busGraph.route(a,b)},canReverse:busGraph.canReverse,
  preferredKm:mid,maxKm:hi,maxAdded:Math.max(0,Math.min(600,1800-original.length-corridorRoutes.length-tailPlanning.routes.length)),occupancy:occupied,
  progress:(round,i,n,added)=>netStage('MILP · łączenie odcinków, etap '+round+' · '+added+' wariantów',i,n)
 });
 await netStage('MILP · alternatywy krótkich dowozów i przedłużeń');
 const branches=await networkCompactModel.branchCandidates(merged.original,{
  distance:dist,pointKey:stopKey,route:async(a,b)=>{await generationYield();return busGraph.route(a,b)},
  preferredKm:mid,maxKm:hi,maxAdded:Math.max(0,Math.min(200,2000-original.length-merged.routes.length-corridorRoutes.length-tailPlanning.routes.length)),occupancy:occupied,
  progress:(i,n,added)=>netStage('MILP · przedłużenia do przystanków dowozowych · '+added+' wariantów',i,n)
 });
 // Prefer the measured split over a generic candidate with identical
 // geometry; do not alter the indices of originals used by baseline groups.
 const signaturePath=l=>l.path.map(stopKey).join(';'),tailPaths=new Set(tailPlanning.routes.map(signaturePath));
 const corridorPool=corridorRoutes.filter(l=>!tailPaths.has(signaturePath(l)));
 const mergedPool=[...merged.routes,...branches].filter(l=>!tailPaths.has(signaturePath(l)));
 const priced=networkCorridorModel.price([...merged.original,...corridorPool,...tailPlanning.routes,...mergedPool],corridors,{pointKey:stopKey,dist,occupancy:occupied,estimate:networkCompactModel.estimateService,profile:networkCompactModel.profile});
 const candidates=priced.routes,planning=[];
 const clean=l=>({path:l.path,km:l.km,stops:l.stops.slice(),tier:l.tier||'peripheral',...(l.tailOptimization?{tailOptimization:l.tailOptimization,directionVariants:l.directionVariants,directionSource:l.directionSource,sharedStopPlan:l.sharedStopPlan}:{}),...(l.corridorRole?{corridorRole:l.corridorRole,corridorHeadway:l.corridorHeadway||null}:{}),...(l.circular?{circular:true}:{}),...(l.oneWay?{oneWay:true}:{})});
 for(let i=0;i<candidates.length;i++){
  const l=candidates[i],geometry=clean(l),cells=planningAccess?planningAccess.cells(geometry.path,lineStops(geometry)):new Set(stopAccessCells(geometry,reach,points).keys());
  // An overloaded original remains an alternative, but do not assume it
  // has an inexpensive feasible schedule. Merged options must have one.
  const serviceCost=l.service?.cost??(Math.max(1,l.km)*5+100);
  planning.push({l:geometry,km:l.km,cells,stops:new Set(l.stops.map(j=>stopKey(l.path[j]))),serviceCost,corridorRole:l.corridorRole});
  if(i%20===0||i+1===candidates.length)await netStage('MILP · zasięgi wszystkich kandydatów',i+1,candidates.length);
 }
 const protectedPlaces=await slimmingRequiredPlaces(planning.map(p=>p.l),features,'MILP zintegrowany',exactWorkplaces,existingGraph);
 const required=[],names=[];
 protectedPlaces.groups.forEach((g,i)=>{required.push(g);names.push(protectedPlaces.names[i])});
 const schoolAccess=new Map(planning.map(p=>[p.l,p.cells]));
 const schoolGroups=networkCorridorModel.directSchoolGroups(planning.map(p=>p.l),schoolRelations,l=>schoolAccess.get(l),key);
 schoolGroups.forEach((g,i)=>{if(g.length){required.push(g);names.push('Szkoła: '+schoolRelations[i].village+' → '+schoolRelations[i].school)}});
 const residential=networkCompactModel.coverageGroups(planning,population,original.length,{
  maxGroups:Math.max(0,Math.min(2500,5000-required.length-original.length)),
  maxRefs:Math.max(0,Math.min(200000,500000-required.reduce((n,g)=>n+g.length,0)-original.length))
 });
 required.push(...residential.groups);
 await netStage('MILP · ochrona zasięgu '+residential.cells+' zamieszkanych pól · '+Math.round(residential.residents)+' mieszkańców');
 const model=networkSelectionModel.build(planning,od,{
  limit:planning.length,preferredKm:mid,costWeight:Math.min(10,Math.max(.1,Number(generationCost.value)||1)),
  fixedKm:5,transferWeight:.97,compact:true,required,corridors:priced.constraints,
  stopCost:k=>busGraph.stopCatalogue.catalogue.has(k)?0.1:0.5,
  baselineIds:Array.from({length:workingCount},(_,i)=>i),loss
 });
 if(!model.input.coverage.length)throw Error('Brak relacji w kompletnym modelu MILP');
 const session=await fetch('/session-status.php',{cache:'no-store'}).then(r=>r.json());
 if(!session.logged_in||!session.csrf)throw Error('Zaloguj się ponownie');
 await netStage('MILP · wspólny wybór '+planning.length+' tras · '+required.length+' grup ochrony · bez docelowego limitu liczby linii');
 const response=await fetch('/api/bus-solver.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(model.input)});
 let result;try{result=await response.json()}catch{throw Error('Solver HTTP '+response.status+' – nieprawidłowa odpowiedź')}
 if(!response.ok||!result.ok)throw Error((result.error||'Solver HTTP '+response.status)+(result.solverDiagnostics?.length?' · '+result.solverDiagnostics.map(d=>d.stage+': '+d.status+' '+d.message).join('; '):''));
 const plan=networkSelectionModel.verify(model,result);
 const chosen=plan.selected.map((i,j)=>({...planning[i].l,name:String(j+1),color:colors[j%colors.length],interval:30,vehicleType:candidates[i].service?.type||'solo'}));
 const selectedMerged=plan.selected.filter(i=>i>=original.length+corridorPool.length+tailPlanning.routes.length).length,chosenService=plan.selected.map(i=>candidates[i].service).filter(Boolean);
 const estimate=chosenService.reduce((n,x)=>({buses:n.buses+x.buses,km:n.km+x.vehicleKm}),{buses:0,km:0});
 const selected=new Set(plan.selected),fallbacks=original.flatMap((l,i)=>selected.has(i)?[]:[{l:planning[i].l,cells:planning[i].cells,boarding:l.dailyBoardings,hourly:candidates[i].hourlyProfile,service:candidates[i].service}]);
 const profiles=new Map(chosen.map((l,j)=>[l.name,candidates[plan.selected[j]].hourlyProfile]));
 return {routes:chosen,fallbacks,profiles,corridors,baseline:baseline.stats,report:{...plan,method:'milp',compact:true,workingLines:working.length,workingExcludedDirections:baseline.issues,mergedCandidates:merged.routes.length+branches.length,branchCandidates:branches.length,selectedBranches:plan.selected.filter(i=>candidates[i].branch).length,corridorCandidates:corridorPool.length,tailPlanning:{candidates:tailPlanning.routes.length,analysis:tailPlanning.audit,error:tailPlanning.error??null,selected:chosen.flatMap((l,j)=>plan.selected[j]>=original.length+corridorPool.length&&plan.selected[j]<original.length+corridorPool.length+tailPlanning.routes.length?[{line:l.name,...l.tailOptimization}]:[])},selectedCorridorRoutes:plan.selected.filter(i=>candidates[i].corridorRole==='trunk').length,selectedCorridorFeeders:plan.selected.filter(i=>candidates[i].corridorRole==='feeder').length,corridorPlanning:priced.constraints.map((c,i)=>({...c,through:undefined,capacity:undefined,...plan.corridors[i]})),referenceCandidates:referenceCount,selectedReference:plan.selected.filter(i=>i>=workingCount&&i<original.length).length,selectedMerged,residentialProtection:{cells:residential.cells,residents:residential.residents,groups:residential.groups.length,fixed:residential.fixed,uniqueGroups:residential.uniqueGroups,compressedGroups:residential.compressedGroups},protectedPlaces:names,uncoveredPlaces:protectedPlaces.uncovered,approximatePlaces:protectedPlaces.approximate,minimumPlanningServed:model.input.minServed,estimatedService:estimate,unestimatedRoutes:chosen.length-chosenService.length,lossLimit:loss}};
}


// One measured batch of additional improvements. Never replace the first
// valid draft by a speculative merge; a failed trial is not a generation
// failure. Preserve exact active stop coverage in both directions.
async function refineGeneratedDraft(base,maxKm,preferredKm,qualityBaseline,loss){
 const report={tested:false,accepted:false,extensions:[],duplicates:[]};
 if(balanceMode.value==='legacy'||!frequencyPlan.optimizer?.valid)return {routes:base,report};
 const oldTotals=slimmingTotals(base),oldStats={...frequencyPlan},oldMissed={snapshot:missedSnapshot,flows:missedFlows};
 const actual=oldTotals.costs,occupied=Number(occupancy.value)/100;
 const active=base.map((l,i)=>({l,i})).filter(({l})=>fleetCount(l)>0),activeSet=new Set(active.map(({i})=>i));
 const seq=l=>{const vs=currentDirections(l);return vs?.every(Boolean)?vs.map(v=>(v.stopPositions||v.stops).map(stopKey)):[]};
 const allStops=routes=>new Set(activeCoverageStops(routes).keys());
 const oldStops=allStops(base),removed=new Set(),replacements=new Map(),used=new Set();
 // Fully contained, unused stop sequences have no unique service.
 for(const [i,l] of base.entries()){
  if(activeSet.has(i)||l.dailyBoardings>1e-5||!seq(l).length)continue;
  if(active.some(({l:a})=>networkCompactModel.containsStops(seq(a),seq(l)))){removed.add(i);report.duplicates.push(l.name)}
 }
 const source=active.map(({l})=>({...l,stops:lineStops(l).slice(),hourlyProfile:networkCompactModel.profile(l),service:{cost:1}}));
 await netStage('MILP · kontrola rzeczywistych kosztów krótkich dowozów');
 const offers=await networkCompactModel.branchCandidates(source,{
  distance:dist,pointKey:stopKey,route:async(a,b)=>{await generationYield();return busGraph.route(a,b)},preferredKm,maxKm,
  occupancy:occupied,maxAdded:100,progress:(i,n,added)=>netStage('MILP · kontrola krótkich dowozów · '+added+' wariantów',i,n)
 });
 const proposals=offers.map(o=>{const [target,feeder]=o.parts.map(i=>active[i].i);return {o,target,feeder,saving:actual[target]+actual[feeder]-o.service.cost}})
  .filter(v=>v.saving>0).sort((a,b)=>b.saving-a.saving);
 for(const {o,target,feeder,saving} of proposals){
  if(used.has(target)||used.has(feeder))continue;
  const l=base[target],g={...generationGeometry(l),path:o.path,km:o.km,stops:o.stops,vehicleType:o.service.type};
  delete g.directionSource;delete g.directionVariants;delete g.waypoints;delete g.stopNames;delete g.excludedStops;delete g.directionStopNames;
  try{if(await planDirectionalGeometry([g]))continue}catch(e){console.warn('Odrzucono nielegalne przedłużenie',e);continue}
  // Check all stops, including the actual reverse direction; do not rely
  // on another removed feeder to cover the same stop.
  const available=new Set(coverageStops(base.flatMap((l,i)=>activeSet.has(i)&&!removed.has(i)&&i!==feeder&&i!==target?[replacements.get(i)||l]:[]).concat(g)).keys());
  if([...oldStops].some(k=>!available.has(k)))continue;
  replacements.set(target,g);removed.add(feeder);used.add(target);used.add(feeder);
  report.extensions.push({line:l.name,feeder:base[feeder].name,addedKm:o.km-l.km,estimatedSaving:saving});
 }
 synchronizeStops(base);
 if(!removed.size)return {routes:base,report};
 report.tested=true;report.before={lines:oldTotals.lines,buses:oldTotals.buses,km:oldTotals.km,cost:oldTotals.cost};
 const trial=base.flatMap((l,i)=>removed.has(i)?[]:[replacements.get(i)||{...generationGeometry(l),interval:l.interval,servicePlan:structuredClone(l.servicePlan)}]);
 const restore=()=>{
  for(const k of Object.keys(frequencyPlan))if(!(k in oldStats))delete frequencyPlan[k];Object.assign(frequencyPlan,oldStats);
  missedSnapshot=oldMissed.snapshot;missedFlows=oldMissed.flows;missedRoadCache=null;assignmentGeometryCache=null;assignmentAccessCache=null;synchronizeStops(base);
 };
 try{
  await netStage('MILP · jedna próba ponownego doboru taboru dla '+trial.length+' linii');
  assignmentGeometryCache=null;assignmentAccessCache=null;
  await balanceNetwork(trial,{review:false,shared:true});
  const totals=slimmingTotals(trial),stats={...frequencyPlan.stats,weightedId:frequencyPlan.demandAudit?.weightedId};
  const quality=networkCompactModel.verifyQuality(qualityBaseline,stats,loss);
  report.after={lines:totals.lines,buses:totals.buses,km:totals.km,cost:totals.cost,served:stats.served};
  const newStops=allStops(trial);
  if(!frequencyPlan.optimizer?.valid||!quality.ok||stats.served<oldStats.stats.served-.5||
   stats.unservedAccess>oldStats.stats.unservedAccess+.5||[...oldStops].some(k=>!newStops.has(k))||
   totals.buses>oldTotals.buses||totals.km>oldTotals.km+.01||totals.cost>=oldTotals.cost-1e-5)
   throw Error('Nie potwierdzono oszczędności przy niepogorszonej obsłudze i zasięgu');
  report.accepted=true;return {routes:trial,report};
 }catch(e){restore();report.reason=String(e.message||e);console.info('Zachowano pierwszy poprawny wariant',report);return {routes:base,report}}
}

const generationProfileBox=document.createElement('details'),generationProfileBody=document.createElement('pre');generationProfileBox.hidden=true;generationProfileBox.append(Object.assign(document.createElement('summary'),{textContent:'Czas etapów generowania sieci'}),generationProfileBody);progressDock.append(generationProfileBox);generationProfileBody.style.whiteSpace='pre-wrap';let generationTiming=null;const generationYield=networkPerformance.createYielder();
const netProgress=document.createElement('progress'),netProgressText=document.createElement('div');netProgress.style.width='100%';netProgress.hidden=netProgressText.hidden=true;const netOutcome=document.createElement('p');netOutcome.hidden=true;progressDock.append(netProgressText,netProgress,netOutcome);const netStage=async(label,n,total)=>{if(generationTiming)generationTiming.stage(label);netProgress.hidden=netProgressText.hidden=false;netProgressText.textContent=label+(total?' — '+n+' / '+total+' ('+Math.round(100*n/total)+'%)':'')+(generationTiming?' · czas '+Math.round(generationTiming.elapsed())+' s':'');if(total){netProgress.max=total;netProgress.value=n}else netProgress.removeAttribute('value');if(generationTiming)await generationYield();else await new Promise(r=>setTimeout(r,20))};
generate.onclick=async()=>{
 if(!canEdit||generate.disabled||recalcFreq.disabled||optimizingAll||activeEditor)return;
 const lo=Number(minKm.value),mid=Number(preferredKm.value),hi=Number(maxKm.value);if(!(lo>0&&lo<=mid&&mid<=hi)){status.textContent='Sprawdź zakres długości';return}
 const compact=generationMode.value==='milp';let compactSettings=null;
 const preflightFailure=e=>{status.textContent=netOutcome.textContent='Nie rozpoczęto generowania sieci. '+String(e.message||e);netOutcome.style.color='#92400e';netOutcome.hidden=false};
 try{
  if(compact)compactSettings=networkCompactModel.settings(generationLoss.value);
  assertAssignmentInputs({allowStale:true});
 }catch(e){preflightFailure(e);return}
 if(lines.length&&!confirm('Zastąpić aktualny projekt?'))return;
 // A stale saved demand snapshot must be regenerated BEFORE constructing
 // routes, checking the reference, or creating a recovery checkpoint.
 // Reuse the normal demand generator, including server acknowledgement.
 const stale=demandFreshnessIssue();
 if(stale){
  const beforeFlows=flows;
  status.textContent=netOutcome.textContent=stale+' Automatycznie aktualizuję potoki przed generowaniem sieci…';netOutcome.style.color='#475569';netOutcome.hidden=false;
  try{
   await run.onclick();
   if(flows===beforeFlows)throw Error('Aktualizacja potoków nie została potwierdzona. '+info.textContent);
   assertAssignmentInputs();
  }catch(e){preflightFailure(e);return}
 }
 try{assertAssignmentInputs()}catch(e){preflightFailure(e);return}
 if(!busGraph){generate.disabled=true;status.textContent='Wczytywanie dróg…';try{await netStage('Wczytywanie dróg…');const response=await fetch('/api/walbrzych.php');if(!response.ok)throw Error('HTTP '+response.status);const osm=await response.json();networkFeatures=withExistingStopVertices(osm.features);await netStage('Budowanie grafu autobusowego…');busGraph=demandRoadGraph(networkFeatures,true,true)}catch(e){status.textContent='Błąd wczytywania dróg: '+e.message;alert(status.textContent);return}finally{generate.disabled=false;netProgress.hidden=netProgressText.hidden=true}}
 // Check again after asynchronous road preparation.
 try{assertAssignmentInputs()}catch(e){preflightFailure(e);return}
 generationProtectedStops=new Set();
const generationAccessAnchors=new Map();
function protectGenerationAccess(id,p){
 if(p)generationAccessAnchors.set(id,stopKey(p));else generationAccessAnchors.delete(id);
 generationProtectedStops.clear();for(const k of generationAccessAnchors.values())generationProtectedStops.add(k);
}
const originalProject=lines,oldStats={...frequencyPlan},oldMissed={snapshot:missedSnapshot,flows:missedFlows,historical:showHistoricalMissed,buttonHidden:historicalMissedButton.hidden},oldGeometry=assignmentGeometryCache;
let compactSaved=false,qualityBaseline=null,referenceRoutes=[],referenceDemand=null,before=null;
let checkpoint=null,recoveryRoutes=null,recoveryCalculated=false,generatorSelection={method:'greedy',requested:generationMode.value};
const generationWarnings=[];
const warnGeneration=message=>{if(!generationWarnings.includes(message))generationWarnings.push(message);console.warn(message)};
function generationOutcome(message,warning=false){
 status.textContent=netOutcome.textContent=message;netOutcome.style.color=warning?'#92400e':'#15803d';netOutcome.hidden=false;
}
async function saveGeneratedDraft(routes,calculated){
 assertAssignmentInputs();
 if(!routes?.length)throw Error('Brak tras do zapisania');
 if(lines!==originalProject&&lines!==checkpoint)throw Error('Projekt zmienił się podczas obliczeń');
 const saved=await persistNetwork(routes,{background:true});
 lines=checkpoint=routes;compactSaved=true;
 generatorSelection.save={phase:calculated?'calculated':'routes',serverSaved:saved,calculated};
 previousReport=before;optimizationBackup=originalProject;undoOptimize.disabled=!originalProject.length;
 return saved;
}
function reportGeneratedDraft(routes,calculated,summary=''){
 latestReport=networkReport(routes,calculated?frequencyPlan.summary+(summary?' · '+summary:''):null);
 latestReport.generator={...generatorSelection,warnings:generationWarnings.slice()};
 if(calculated){latestReport.optimizer=frequencyPlan.optimizer;latestReport.iterations=frequencyPlan.iterations;latestReport.sharedDemand=frequencyPlan.sharedDemand;latestReport.corridors=corridorReport(routes)}
 if(generatorSelection.save?.serverSaved)saveSettings();
}
function savedGenerationLabel(){return generatorSelection.save?.serverSaved?'Zapisano sieć':'Sieć zachowana w bieżącej karcie — brak zapisu na serwerze; ponów zapis lub pobierz JSON'}

const controls=compact?[...new Set([recalcFreq,slimButton,run,...Object.values(settingControls)])]:[],oldDisabled=controls.map(i=>i.disabled);
controls.forEach(i=>i.disabled=true);
if(compact){recalcAssigning=true;releaseCoverageForAssignment();missedDrawVersion++;missedLayer.clearLayers();clearMissedFocus();missedRoadCache=null;missedGraph=null;missedFeatures=null}
netOutcome.hidden=true;generate.disabled=true;let runSlimAfter=false;const pause=generationYield;generationTiming=networkPerformance.profiler();generationProfileBox.hidden=true;const initialRouting=busGraph.routeStats();let generationPerformance=null,planningAccess=null;
function finishGenerationTiming(){if(generationPerformance)return generationPerformance;if(!generationTiming)return null;const p=generationTiming.finish(),r=busGraph.routeStats();generationPerformance={...p,routing:{hits:r.hits-initialRouting.hits,searches:r.misses-initialRouting.misses},access:planningAccess?.stats()||null};generationProfileBody.textContent='Obliczenia: '+p.seconds+' s\n'+p.stages.map(x=>x.stage+': '+x.seconds+' s').join('\n')+'\nTrasowanie: '+generationPerformance.routing.searches+' wyszukiwań, '+generationPerformance.routing.hits+' powtórzeń z pamięci';generationProfileBox.hidden=false;console.table(p.stages);console.info('Profiler generowania',generationPerformance);generationTiming=null;return generationPerformance}
try{status.textContent='Przygotowanie generatora…';await netStage(status.textContent);
const share=transitShareModel(),pairs=new Map(),hubs=new Map();for(const raw of flows){const f={...raw,n:raw.n*share(raw)};const a=key(f.a),b=key(f.b);if(a===b)continue;const k=[a,b].sort().join('|');const v=pairs.get(k)||{a:f.a,b:f.b,ak:a,bk:b,n:0};v.n+=f.n;pairs.set(k,v);for(const [k,p] of [[a,f.a],[b,f.b]]){const hub=hubs.get(k)||{p,n:0,k};hub.n+=f.n;hubs.set(k,hub)}}

const od=[...pairs.values()].sort((a,b)=>b.n-a.n),top=[...hubs.values()].sort((a,b)=>b.n-a.n),reach=accessModel(),limit=500,next=[],served=new Set();recoveryRoutes=next;
// Prioritize actual destinations, independently of residential density.
const poiData={features:await cachedNetworkFeatures()};
const goalHubs=new Map(),special=/zamek\s+książ|andrzejówka|stara\s+kopalnia|muzeum\s+porcelany/iu;
function goal(p,kind,required=false,name=''){if(!p)return;const k=key(p),h=goalHubs.get(k)||{p,k,n:0,rawN:0,origins:new Map(),hourly:Array(24).fill(0),workHours:Array.from({length:24},()=>[0,0]),kinds:new Set(),required:false,strongWork:false,name};h.kinds.add(kind);h.required||=required;if(name)h.name=name;goalHubs.set(k,h)}
for(const f of poiData.features){const t=f.properties?.tags||{},cats=f.properties?.categories||[],name=t.name||'';for(const kind of ['school','kindergarten','shop','clinic','hospital','tourism'])if(cats.includes(kind))goal(center(f),kind,false,name);if(publicOfficeModel.classify(f))goal(center(f),'office',true,name);if(special.test(name))goal(center(f),'tourism',true,name);else if(['attraction','museum','gallery','alpine_hut'].includes(t.tourism))goal(center(f),'tourism',false,name)}
for(const d of Object.values(poiDiagnostics))if(d.position&&d.workersDeclared>0){
 const strong=d.workersDeclared>=200&&d.workersAssigned>0&&d.transitShare!==0;goal(d.position,'work',strong,d.name||'');if(strong)goalHubs.get(key(d.position)).strongWork=true;
}
for(const d of Object.values(poiDiagnostics))if(d.kind==='rail'&&d.position&&d.railAssigned>0)goal(d.position,'rail',false,d.name||'');
for(const f of flows){
 const d=f.poiId&&poiDiagnostics[f.poiId],n=(Number(f.n)||0)*share(f);
 const hi=f.kind==='work'?workDemandModel.homeIndex(f,poiDiagnostics):null;
 if(f.kind==='work'&&d?.position)goal(d.position,'work',false,d.name||'');
 const ends=hi===0?[[f.b,f.a]]:hi===1?[[f.a,f.b]]:[[f.a,f.b],[f.b,f.a]];
 for(const [p,o] of ends){const h=goalHubs.get(key(p));if(!h||!h.kinds.has(f.kind))continue;h.n+=n;h.rawN+=Number(f.n)||0;if(Number.isInteger(Number(f.hour))&&Number(f.hour)>=0&&Number(f.hour)<24)h.hourly[Number(f.hour)]+=n;if(f.kind==='work'&&Number.isInteger(Number(f.hour))&&Number(f.hour)>=0&&Number(f.hour)<24&&(hi===0||hi===1))h.workHours[Number(f.hour)][hi===0?0:1]+=n;const k=key(o),v=h.origins.get(k)||{p:o,n:0};v.n+=n;h.origins.set(k,v)}
}
const workplaces=[...goalHubs.values()].filter(h=>h.required||(h.n>0&&h.rawN>=100)).sort((a,b)=>Number(b.strongWork)-Number(a.strongWork)||Number(b.required)-Number(a.required)||b.n-a.n);
const workplaceReach=h=>h.strongWork?Math.min(.5,Math.max(0,walkingAccessModel().max-.001)):reach(h.p);
const workplaceCovered=h=>next.some(l=>baseLineStops(l).some(i=>dist(h.p,l.path[i])<=workplaceReach(h)));
const eligible=residentialHubs.filter(h=>h.n>=Math.max(1,Number(threshold.value)||100)).concat(mandatory,[{p:[50.697,16.444],k:'walim',n:0}]);
const pathBounds=new WeakMap();const nearby=(p,path)=>{const max=reach(p);let b=pathBounds.get(path);if(!b){b=[Infinity,Infinity,-Infinity,-Infinity];for(const q of path){b[0]=Math.min(b[0],q[0]);b[1]=Math.min(b[1],q[1]);b[2]=Math.max(b[2],q[0]);b[3]=Math.max(b[3],q[1])}pathBounds.set(path,b)}if((b[0]-p[0])*111>max+1e-9||(p[0]-b[2])*111>max+1e-9||(b[1]-p[1])*70>max+1e-9||(p[1]-b[3])*70>max+1e-9)return false;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],x=(p[1]-a[1])*70,y=(p[0]-a[0])*111,dx=(b[1]-a[1])*70,dy=(b[0]-a[0])*111,t=Math.max(0,Math.min(1,(x*dx+y*dy)/Math.max(1e-12,dx*dx+dy*dy)));if(Math.hypot(x-t*dx,y-t*dy)<=reach(p))return true}return false};
const points=demandPoints(),residentialPopulation=new Map();
if(compact)for(const h of residentialHubs){if(!(h.n>0))continue;const k=key(h.p);residentialPopulation.set(k,(residentialPopulation.get(k)||0)+h.n);if(!points.has(k))points.set(k,h.p)}
planningAccess=networkPerformance.planningIndex(od,points,{distance:dist,cell,reach,range:Math.ceil(Math.max(.2,Number(access.value)/1000||1)*10)});const routeCells=l=>planningAccess.cells(l.path);
const demandNodes=(p,max=reach(p),accept=null)=>busGraph.preferredPoints(p,max,accept);
function routeDemand(starts,ends){
 const pairs=[];for(let i=0;i<starts.length;i++)for(let j=0;j<ends.length;j++)pairs.push({a:starts[i],b:ends[j],rank:i+j});
 for(const v of pairs.sort((a,b)=>a.rank-b.rank)){const l=busGraph.route(v.a,v.b);if(l)return l}
 return null;
}
const networkNodes=new Map();
const bucket=p=>[Math.floor(p[1]*70/.3),Math.floor(p[0]*111/.3)];
function touches(l){if(!next.length)return true;for(const p of l.path){const [x,y]=bucket(p);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const q of networkNodes.get((x+dx)+','+(y+dy))||[])if(dist(p,q)<=.3)return true}return false}
function indexRoute(l){for(const p of l.path){const k=bucket(p).join(',');if(!networkNodes.has(k))networkNodes.set(k,[]);networkNodes.get(k).push(p)}}

const addRoute=(l,tier,gain)=>{if(l.km<=0||l.km>hi||(!['secondary','peripheral','connector'].includes(tier)&&l.km<lo))return false;const cells=routeCells(l),used=new Set(next.map(l=>String(l.name)));let name=next.length+1;while(used.has(String(name)))name++;const line={path:l.path,km:l.km,name:String(name),color:colors[(name-1)%colors.length],interval:30,demand:gain,tier};next.push(line);indexRoute(line);for(const i of planningAccess.matches(cells))served.add(i)};
// Extend short OD seeds along road corridors before scoring their demand.
async function extendSeed(seed){let l=seed;const used=()=>new Set(l.path.map(p=>p.join(',')));for(let step=0;step<2&&l.km<mid;step++){let best=null,score=-Infinity;const occupied=used();for(const reverse of [false,true]){const A=reverse?[...l.path].reverse():l.path,end=A.at(-1),start=A[0];const choices=top.filter(h=>dist(end,h.p)>=Math.max(1,(lo-l.km)*.5)&&dist(end,h.p)<=hi-l.km&&dist(start,h.p)>dist(start,end)).sort((a,b)=>Math.abs(dist(end,a.p)-Math.max(2,mid-l.km))-Math.abs(dist(end,b.p)-Math.max(2,mid-l.km))).slice(0,3);for(const h of choices){await pause();const link=routeDemand([end],demandNodes(h.p));if(!link||l.km+link.km>hi||link.path[0].join(',')!==end.join(',')||link.path.slice(1).some(p=>occupied.has(p.join(','))))continue;const km=l.km+link.km,v=Math.log1p(h.n)-Math.abs(mid-km)*.15;if(v>score){score=v;best={path:A.concat(link.path.slice(1)),km}}}}if(!best)break;l=best}return l}
const candidates=[],seen=new Set(),routedPrimary=[];let tested=0;
function candidate(a,b){const id=[key(a),key(b)].sort().join('|');if(seen.has(id))return;seen.add(id);if(dist(a,b)>hi)return;let l=routeDemand(demandNodes(a),demandNodes(b));if(!l||l.km<.5||l.km>hi)return;const cells=routeCells(l),matches=planningAccess.matches(cells);if(matches.length){const route={...l,matches};candidates.push(route);return route}return null}
const total=od.reduce((n,f)=>n+f.n,0);let direct=0,initialCorridors=null;
 const schoolRelations=compact?networkCorridorModel.schoolRelations(flows,poiDiagnostics,poiData.features.filter(f=>f.geometry?.type==='Point'&&['village','hamlet','town','city','suburb'].includes(f.properties?.tags?.place)&&f.properties?.tags?.name).map(f=>({p:center(f),name:f.properties.tags.name,kind:f.properties.tags.place})).filter(v=>v.p),{pointKey:key,dist,walkKm:walkingAccessModel().max}):[];
 const schoolCells=l=>planningAccess.cells(l.path,baseLineStops(l));
const primary=od.slice(0,600);await netStage('Trasowanie popytu do wykrycia najbardziej obciążonych korytarzy',0,primary.length);
for(const f of primary){const route=candidate(f.a,f.b);if(compact&&route)routedPrimary.push({route,n:f.n});if(++tested%5===0||tested===primary.length)await netStage('Trasowanie popytu do wykrycia najbardziej obciążonych korytarzy',tested,primary.length)}
if(compact){
 initialCorridors=networkCorridorModel.seedPrimary(routedPrimary,{minKm:lo,maxKm:hi,pointKey:stopKey,dist});
 for(const c of initialCorridors.chosen){
  if(next.length>=limit)break;
  const gain=c.route.matches.reduce((n,k)=>n+(served.has(k)?0:od[k].n),0);
  addRoute(c.route,'main',gain);direct+=gain;const at=candidates.indexOf(c.route);if(at>=0)candidates.splice(at,1);
  await netStage('Najpierw magistrale · '+next.length+' · potok w próbce '+Math.round(c.peakDaily)+' podróży/dobę');
 }
 initialCorridors={lines:next.length,schoolSeeds:0,peakDaily:initialCorridors.peakDaily,sampledTrips:initialCorridors.sampledTrips,busyEdges:initialCorridors.busyEdges};
}
 if(compact){
  await netStage('Uzupełnianie magistral dowozami do szkół podstawowych na wsiach · '+schoolRelations.length+' relacji');
  for(const r of schoolRelations){
   const already=next.find(l=>{if(l.oneWay||l.circular)return false;const c=schoolCells(l);return c.has(key(r.a))&&c.has(key(r.b))});
   if(already){
    const nearest=p=>baseLineStops(already).map(i=>already.path[i]).sort((a,b)=>dist(p,a)-dist(p,b))[0];
    protectGenerationAccess('school:'+r.a.join(',')+'>'+r.b.join(',')+':home',nearest(r.a));
    protectGenerationAccess('school:'+r.a.join(',')+'>'+r.b.join(',')+':school',nearest(r.b));
    continue;
   }
   await pause();
   const l=routeDemand(demandNodes(r.a),demandNodes(r.b));
   if(!l||l.km<.35||l.km>hi||!busGraph.route(l.path.at(-1),l.path[0]))continue;
   const before=next.length;addRoute(l,'secondary',r.n*2);
   if(next.length>before){
    protectGenerationAccess('school:'+r.a.join(',')+'>'+r.b.join(',')+':home',l.path[0]);
    protectGenerationAccess('school:'+r.a.join(',')+'>'+r.b.join(',')+':school',l.path.at(-1));
   }
  }
  synchronizeStops(next);
 }

 if(initialCorridors)initialCorridors.schoolSeeds=next.length-initialCorridors.lines;
// Strong generators from every purpose complement the ranked OD hubs.
const rankedGoals=workplaces.filter(h=>h.n>0).sort((a,b)=>b.n-a.n);
const distinctHubs=ls=>[...new Map(ls.map(h=>[h.k,h])).values()];
const anchorGoals=distinctHubs(['rail','school','shop','work'].flatMap(kind=>rankedGoals.filter(h=>h.kinds.has(kind)).slice(0,3)));
const major=compact?distinctHubs([...anchorGoals,...top.slice(0,60)]).slice(0,60):top.slice(0,60),destinations=compact?distinctHubs([...anchorGoals,...top.slice(0,24)]).slice(0,24):top.slice(0,20);let hubDone=0;await netStage('Analiza połączeń między węzłami',0,major.length*destinations.length);for(const a of major){for(const b of destinations){if(a!==b&&dist(a.p,b.p)>=lo*.5)candidate(a.p,b.p);if(++hubDone%5===0||hubDone===major.length*destinations.length)await netStage('Analiza połączeń między węzłami',hubDone,major.length*destinations.length)}}
function generatorSummary(){
 if(generatorSelection.method==='milp'){
  const g=generatorSelection;
  if(g.compact)return (g.selectionSource==='candidate-fallback'?'Wariant zastępczy z pełnej puli kandydatów MILP: ':g.selectionSource==='restricted-milp'?'MILP zintegrowany (ograniczona pula kandydatów, po limicie czasu): ':'MILP zintegrowany: ')+g.workingLines+' linii roboczych → '+g.selected.length+' wybranych tras (+ '+g.connectors+' łączników), '+g.selectedMerged+' linii scalonych z '+g.mergedCandidates+' wariantów; '+(g.initialCorridors?.lines||0)+' magistral początkowych; '+(g.selectedCorridorRoutes||0)+' linii korytarzowych i '+(g.selectedCorridorFeeders||0)+' dowozów; '+g.protectedPlaces.length+' chronionych miejsc; '+(g.residentialProtection?.cells||0)+' chronionych zamieszkanych pól; '+(g.selectedReference||0)+' tras z aktualnego projektu; '+(g.tailPlanning?.selected?.length||0)+' wybranych wariantów słabych końcówek z '+(g.tailPlanning?.candidates||0)+' kandydatów; '+(g.selectedBranches||0)+' przedłużeń dowozów; '+(g.optimal?'optimum modelu planowania':'rozwiązanie dopuszczalne')+(g.referenceIncompleteDirections?.length?'; baza z przybliżeniem kierunków: '+g.referenceIncompleteDirections.join(', '):'')+(g.workingExcludedDirections?.length?'; odrzucone niepełne kandydatury: '+g.workingExcludedDirections.join(', '):'')+(g.accessRepairs?.length?'; naprawione dojścia: '+g.accessRepairs.map(r=>r.place+' (linia '+r.line+')').join(', '):'')+(g.lostWorkplaces?.length?'; UWAGA – brak dojść do zakładów: '+g.lostWorkplaces.join(', '):'')+(g.lostSettlements?.length?'; UWAGA – brak dojść do miejscowości: '+g.lostSettlements.join(', '):'')+(g.restored?'; przywrócono '+g.restored+' linii po przypisaniu':'')+(g.quality?'; podróże: '+Math.round(g.quality.baseServed)+' → '+Math.round(g.quality.served)+'; bezpośrednio '+(100*g.quality.directShare).toFixed(1)+'%':'');
  return 'Wybór tras MILP: '+g.selected.length+'/'+g.candidates+' kandydatów ('+(g.optimal?'optimum w tolerancji':'rozwiązanie dopuszczalne')+'), potencjał w modelu planowania: '+Math.round(g.direct)+' bezpośrednio, '+Math.round(g.transfer)+' z jedną przesiadką; modelowane '+Math.round(g.modeledDemand)+'/'+Math.round(g.total)+' podróży; pominięte przez limit: '+Math.round(g.omittedDemand)+'; łączniki: '+g.connectors+'; przedłużone dowozy: '+(g.feederExtensions||0);
 }
 return 'Wybór tras: generator zachłanny'+(generatorSelection.reason?' (MILP pominięto: '+generatorSelection.reason+')':'')+'; przedłużone dowozy: '+(generatorSelection.feederExtensions||0);
}
if(generationMode.value==='milp-classic'){
 try{
  // Keep the entire pool of feasible long seeds. Enlarge promising short
  // seeds before optimization, so selected geometry matches modeled coverage.
  const pool=candidates.filter(l=>l.km>=lo);
  const gainOf=l=>l.matches.reduce((n,i)=>n+od[i].n,0);
  const short=candidates.filter(l=>l.km<lo).map(l=>({l,gain:gainOf(l)})).sort((a,b)=>b.gain-a.gain).slice(0,60);
  for(let i=0;i<short.length;i++){
   await netStage('MILP · wydłużanie krótkich kandydatów',i+1,short.length);
   const l=await extendSeed(short[i].l);if(l.km>=lo&&l.km<=hi)pool.push(l);
  }
  const planning=[];for(let i=0;i<pool.length;i++){
   const l=pool[i],stops=baseLineStops(l);
   const cells=planningAccess.cells(l.path,lineStops(l));
   if(cells.size>=2)planning.push({l,km:l.km,cells,stops:new Set(stops.map(j=>stopKey(l.path[j])))});
   if(i%20===0||i+1===pool.length)await netStage('MILP · zasięgi planowanych przystanków',i+1,pool.length);
  }
  await netStage('MILP · budowa macierzy OD i możliwości przesiadek');
  const model=networkSelectionModel.build(planning,od,{limit:limit-30,preferredKm:mid,costWeight:Math.min(10,Math.max(.1,Number(generationCost.value)||1)),fixedKm:mid*.75,transferWeight:.9});
  if(!model.input.coverage.length)throw Error('brak relacji w modelu wyboru tras');
  const session=await fetch('/session-status.php',{cache:'no-store'}).then(r=>r.json());
  if(!session.logged_in||!session.csrf)throw Error('zaloguj się ponownie');
  await netStage('MILP · wybór linii z '+planning.length+' kandydatów ('+model.input.coverage.length+' grup OD)');
  const response=await fetch('/api/bus-solver.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(model.input)});
  let result;try{result=await response.json()}catch{throw Error('solver HTTP '+response.status+' – nieprawidłowa odpowiedź')}
  if(!response.ok||!result.ok)throw Error(result.error||'solver HTTP '+response.status);
  const plan=networkSelectionModel.verify(model,result);
  const routeDemand=new Float64Array(planning.length);
  for(const [w,d,t] of model.input.coverage){for(const i of d)routeDemand[i]+=w;for(const j of t)for(const i of model.input.pairs[j])routeDemand[i]+=w*.375}
  for(const i of plan.selected.slice().sort((a,b)=>routeDemand[b]-routeDemand[a]||a-b)){
   const l=planning[i].l,cells=planning[i].cells;
   let gain=0;for(const k of planningAccess.matches(cells))if(!served.has(k))gain+=od[k].n;
   addRoute(l,direct<total*.5?'main':'secondary',gain);direct+=gain;
  }
  if(next.length!==plan.selected.length)throw Error('nie można odtworzyć wszystkich wybranych tras');
  // Do not discard disjoint MILP components silently; connect them using the
  // existing real walking-transfer check, or use the previous generator.
  const seedCount=next.length;
  await connectGeneratedNetwork(next,lo,hi);
  if(next.length>limit)throw Error('przekroczono limit linii po połączeniu składowych');
  generatorSelection={...plan,method:'milp',requested:'milp',connectors:next.length-seedCount};
  for(const l of next.slice(seedCount))indexRoute(l);
  await netStage(generatorSummary());
 }catch(e){
  console.warn('MILP wyboru tras – powrót do generatora zachłannego',e);
  next.length=0;served.clear();networkNodes.clear();direct=0;
  generatorSelection={method:'greedy',requested:'milp',reason:String(e.message||e).slice(0,240)};
  await netStage(generatorSummary());
 }
}
if(generatorSelection.method==='greedy')while(next.length<limit){let best=-1,score=0,gain=0;for(let i=0;i<candidates.length;i++){const l=candidates[i];if(!touches(l))continue;const n=l.matches.reduce((n,k)=>n+(served.has(k)?0:od[k].n),0),v=n/Math.sqrt(Math.max(1,l.km));if(v>score){best=i;score=v;gain=n}}if(best<0||gain<Math.max(1,total*.001))break;const seed=candidates.splice(best,1)[0],tier=direct<total*.5?'main':'secondary';await netStage('Wydłużanie wybranej linii '+(next.length+1));const l=await extendSeed(seed);if(l.km<lo)continue;const cells=routeCells(l);gain=0;for(const i of planningAccess.matches(cells))if(!served.has(i))gain+=od[i].n;addRoute(l,tier,gain);direct+=gain;status.textContent='Budowa '+(tier==='main'?'magistrali':'linii uzupełniających')+': '+next.length;await netStage(status.textContent+' · obsłużone bezpośrednio: '+Math.round(100*direct/Math.max(1,total))+'% podróży')}
// Feeder routes must terminate at an actual existing stop, not merely near a route.
const feederNames=new Set();
async function feeder(p,n,tier,acceptStart=null,maxAccess=reach(p),repair=false){
 synchronizeStops(next);const nodes=new Map();for(const l of next)for(const i of lineStops(l)){const q=l.path[i],k=stopKey(q),v=nodes.get(k)||{p:q,lines:new Set()};v.lines.add(l.name);nodes.set(k,v)}
 const candidates=[...nodes.values()].map(v=>({...v,d:dist(p,v.p)})).filter(v=>v.d<=hi&&v.d>.1).sort((a,b)=>(a.d/(1+.2*Math.min(5,a.lines.size)))-(b.d/(1+.2*Math.min(5,b.lines.size))));
 let best=null,score=-Infinity;for(const start of demandNodes(p,maxAccess,acceptStart)){for(const v of candidates.slice(0,40)){await pause();const l=busGraph.route(start,v.p);if(!l||l.km<=0||l.km>hi||stopKey(l.path.at(-1))!==stopKey(v.p)||dist(p,l.path[0])>maxAccess||(acceptStart&&!acceptStart(l.path[0])))continue;const value=Math.log1p(v.lines.size)*2-l.km/Math.max(1,mid);if(value>score){if(repair){const test={...l,interval:30};if(await planDirectionalGeometry([test]))continue}best=l;score=value}}if(best)break}
 if(!best)return false;
 if(compactFeeders.checked&&!repair){
  const start=best.path[0],terminal=stopKey(best.path.at(-1)),near=next.filter(l=>feederNames.has(l.name)&&l.km<hi&&!l.circular&&!l.oneWay).map(l=>({l,d:dist(start,l.path[0]),same:stopKey(l.path[0])===terminal})).filter(x=>x.d<=4&&x.d>.001).sort((a,b)=>Number(b.same)-Number(a.same)||a.d-b.d).slice(0,8);
  let extension=null;
  for(const {l,same} of near){
   await pause();const link=same?best:busGraph.route(start,l.path[0]);
   if(!link||link.km>4||stopKey(link.path[0])!==stopKey(start)||(!same&&(link.km>best.km*1.25+.3||l.km+link.km>Math.max(mid,best.km*1.6+2))))continue;
   const proposal=networkSlimmingModel.prependFeeder(l,link,lineStops(l),baseLineStops(link),stopKey,hi);
   if(proposal&&(!extension||Number(same)>Number(extension.same)||same===extension.same&&link.km<extension.link.km))extension={l,link,proposal,same};
  }
  if(extension){
   const {l,link,proposal}=extension,{shift,...geometry}=proposal;
   if(l.stopNames)l.stopNames=Object.fromEntries(Object.entries(l.stopNames).map(([i,v])=>[Number(i)+shift,v]));
   Object.assign(l,geometry);l.demand=(Number(l.demand)||0)+n;delete l.directionSource;delete l.directionVariants;delete l.waypoints;
   indexRoute(link);synchronizeStops(next);generatorSelection.feederExtensions=(generatorSelection.feederExtensions||0)+1;
   return true;
  }
 }
 const count=next.length;addRoute(best,tier,n);
 if(next.length>count){feederNames.add(next.at(-1).name);return true}return false;
}
// Large employment sites are independent goals, not just residential-density
// catchments. Verify access on the pedestrian network (including NMT).
const majorJobs=workplaces.filter(h=>h.strongWork);
let workAccessGraph=null;const protectedWorkLines=new Set(),missingWorkplaces=[];
async function ensureMajorJobs(addMissing=true,repairTarget=null){
 if(!majorJobs.length)return;
 if(!workAccessGraph){await netStage('Dojścia piesze do dużych zakładów');workAccessGraph=await buildCoverageGraph(poiData.features,await loadWalkingElevation())}
 missingWorkplaces.length=0;protectedWorkLines.clear();let k=0;
 for(const h of majorJobs){await netStage('Obsługa zakładu: '+(h.name||'miejsca pracy'),++k,majorJobs.length);
  const max=workplaceReach(h),ds=await workAccessGraph.distances([h.p],max,()=>true,.15);
  const walk=p=>{const s=workAccessGraph.snap(p,.075);return s&&ds?ds[s[0]]+s[1]:Infinity};
  let nearest=null,nearestPoint=null,best=Infinity;
  function check(){nearest=null;nearestPoint=null;best=Infinity;synchronizeStops(next);for(const l of next){for(const i of lineStops(l)){const p=l.path[i];if(dist(h.p,p)>max)continue;const d=walk(p);if(d<=max&&d<best){best=d;nearest=l;nearestPoint=p}}}}
  check();
  if(!nearest){
   let candidate=null,vertex=-1,distance=Infinity;
   for(const l of next){for(let i=1;i<l.path.length-1;i++){const p=l.path[i];if(dist(h.p,p)>max)continue;const d=walk(p);if(d<=max&&d<distance){candidate=l;vertex=i;distance=d}}}
   if(candidate){const k=stopKey(candidate.path[vertex]);for(const l of next){const i=l.path.findIndex(p=>stopKey(p)===k);if(i<0)continue;l.stops=[...new Set([...lineStops(l),i])].sort((a,b)=>a-b);l.excludedStops=(l.excludedStops||[]).filter(v=>v!==k)}check()}
  }
  if(!nearest&&repairTarget){await repairTarget(h,p=>dist(h.p,p)<=max&&walk(p)<=max,max);check()}
  if(!nearest&&addMissing&&next.length<limit){await feeder(h.p,h.n,'secondary',p=>walk(p)<=max,max);check()}
  protectGenerationAccess('work:'+h.p.join(','),nearestPoint);if(nearest){protectedWorkLines.add(String(nearest.name))}else missingWorkplaces.push(h.name||h.p.join(', '));
 }
}
await ensureMajorJobs();
// Named settlements are independent coverage targets, not individual high-demand cells.
const settlements=[];for(const f of poiData.features){const t=f.properties?.tags||{};if(f.geometry?.type!=='Point'||!t.name||!['village','hamlet','town','suburb'].includes(t.place))continue;const p=center(f);if(!p)continue;const homes=residentialHubs.filter(h=>dist(h.p,p)<=1);const population=homes.reduce((n,h)=>n+h.n,0);settlements.push({p,name:t.name,n:population,homes})}
settlements.sort((a,b)=>b.n-a.n);const settlementCovered=v=>{let best=null,d=Infinity;for(const l of next)for(const i of lineStops(l)){const p=l.path[i],z=dist(v.p,p);if(z<d&&z<=reach(v.p)){d=z;best=p}}protectGenerationAccess('settlement:'+v.p.join(','),best);return !!best};
let settlementDone=0;for(const v of settlements){await netStage('Obsługa miejscowości: '+v.name,++settlementDone,settlements.length);synchronizeStops(next);if(settlementCovered(v))continue;let ok=await feeder(v.p,v.n,'peripheral');if(!ok)for(const h of v.homes.sort((a,b)=>b.n-a.n).slice(0,8)){if(await feeder(h.p,v.n,'peripheral'))break}}
await netStage('Obsługa celów podróży',0,workplaces.length);let jobDone=0;for(const h of workplaces){if(h.strongWork)continue;if(next.length>=limit)break;await netStage('Obsługa celów podróży',++jobDone,workplaces.length);if(!workplaceCovered(h))await feeder(h.p,h.n,'secondary')}
const peripheral=[...top.slice(0,600),...eligible].sort((a,b)=>b.n-a.n);let checked=0;for(const a of peripheral){if(++checked%10===0||checked===peripheral.length)await netStage('Linie peryferyjne',checked,peripheral.length);if(next.length>=limit)break;if(next.some(l=>baseLineStops(l).some(i=>dist(a.p,l.path[i])<=reach(a.p))))continue;await feeder(a.p,a.n,'peripheral')}
const coveredHomes=new Set();
if(!next.length)throw Error('Nie udało się utworzyć żadnej linii; sprawdź zakres długości i graf drogowy');before=latestReport||networkReport(originalProject);await netStage('Wspólne przystanki na tych samych ulicach · pierwszeństwo OSM');normalizeBaseStopLayout(next,busGraph.stopCatalogue);await connectGeneratedNetwork(next,lo,hi);synchronizeStops(next);for(const v of settlements){if(settlementCovered(v))continue;await feeder(v.p,v.n,'peripheral');synchronizeStops(next)}const missingSettlements=settlements.filter(v=>!settlementCovered(v)).map(v=>v.name);if(missingSettlements.length)console.warn('Nieobsłużone miejscowości:',missingSettlements);await connectGeneratedNetwork(next,lo,hi);await ensureMajorJobs();await connectGeneratedNetwork(next,lo,hi);
if(compact){
 const oldMissing=new Set(missingWorkplaces),oldSettlements=new Set(settlements.filter(v=>!settlementCovered(v)).map(v=>v.name));
 if(originalProject.length){try{const prior=await compactBaseline(originalProject,'Aktualna sieć – wspólny takt 30 min','reference');qualityBaseline=prior.stats;referenceDemand=networkCorridorModel.measured(prior.routes,{pointKey:stopKey,dist});referenceRoutes=prior.routes.map(l=>({...generationGeometry(l),dailyBoardings:l.dailyBoardings,hourly:l.hourly,diag:{hours:l.diag?.hours}}))}catch(e){assertAssignmentInputs();warnGeneration('Nie można przeliczyć sieci odniesienia: '+e.message)}}
 let selection;
 try{
  selection=await chooseCompactNetwork(next,od,points,reach,poiData.features,mid,hi,compactSettings.loss,workplaces.map(h=>({p:h.p,label:h.name||h.p.join(', '),max:workplaceReach(h)})),planningAccess,workAccessGraph,referenceRoutes,residentialPopulation,referenceDemand,schoolRelations);
 }catch(e){
  assertAssignmentInputs();
  // Selection is optional; the working routes still need corridor
  // consolidation, frequency calculation and normal reports.
  warnGeneration('Wybór tras MILP niedostępny: '+e.message+'; kontynuacja z korytarzami i przeliczeniem częstotliwości');
  selection={routes:next.slice(),fallbacks:[],profiles:new Map(),corridors:[],baseline:qualityBaseline,report:{method:'greedy',requested:'milp',reason:String(e.message||e),workingLines:next.length,compactFallback:true}};
 }
 referenceRoutes=[];referenceDemand=null;qualityBaseline??=selection.baseline;
 const seed=selection.routes.length;next.splice(0,next.length,...selection.routes);generatorSelection=selection.report;generatorSelection.initialCorridors=initialCorridors;
 const selectionFailure=(generatorSelection.solverDiagnostics||[]).filter(d=>d.stage!=='restricted').map(d=>d.stage==='strict'?'ścisły: '+(d.status===1?'limit czasu':d.status===2?'sprzeczne ograniczenia':'status '+d.status):'rozluźniony: '+(d.status===1?'limit czasu':d.status===2?'brak rozwiązania':'status '+d.status)).join(', ');
 if(generatorSelection.selectionSource==='candidate-fallback')warnGeneration('Pełny MILP nie zwrócił poprawnego planu'+(selectionFailure?' ('+selectionFailure+')':'')+'; zachowano zweryfikowany wariant z jego puli kandydatów (ochrona miejsc i minimalnej obsługi).');
 if(generatorSelection.selectionSource==='restricted-milp')warnGeneration('Pełny MILP nie zwrócił poprawnego planu; wykorzystano poprawny wariant z ograniczonej puli kandydatów.');
 if(generatorSelection.corridorLimitRelaxed)warnGeneration('Ścisły MILP dwóch linii na korytarz nie znalazł dopuszczalnego planu; kontrola dowozów i skrócenie nadmiarowych tras');
 if(generatorSelection.corridorPlanning?.some(c=>c.shortage>.01))warnGeneration('Szacowana pojemność części korytarzy niepotwierdzona; sprawdź raport po przeliczeniu taboru');generatorSelection.referenceIncompleteDirections=originalProject.length?(qualityBaseline?.directionIssues||[]):[];
 await connectGeneratedNetwork(next,lo,hi);generatorSelection.connectors=next.length-seed;
 synchronizeStops(next);
 let remaining=selection.fallbacks.slice();const profiles=selection.profiles,repairs=[];
 const occupancyRatio=Number(occupancy.value)/100;
 function nextName(){const names=new Set(next.map(l=>String(l.name)));let n=1;while(names.has(String(n)))n++;return String(n)}
 function restore(f){const name=nextName(),l={...f.l,name,color:colors[(Number(name)-1)%colors.length],interval:30,vehicleType:f.service?.type||'solo'};
  next.push(l);profiles.set(name,f.hourly);const i=remaining.indexOf(f);if(i>=0)remaining.splice(i,1);synchronizeStops(next);return l;
 }
 async function repairAccess(target,accept,max,tier,extra){
  // The actual walking test is identical to the protected workplace check.
  // Existing routes must keep their old alignment and stops. A short
  // extension is priced over the entire line's cycle and peak capacity.
  const label=target.name||target.p.join(', '),starts=demandNodes(target.p,max,accept);
  const oldOptions=remaining.filter(f=>f.l.stops.some(i=>accept(f.l.path[i]))).sort((a,b)=>(a.service?.cost??Infinity)-(b.service?.cost??Infinity)||a.l.km-b.l.km);
  const choices=[];
  for(const [i,l] of next.entries()){
   if(l.circular||l.oneWay||l.manualDirections||!profiles.get(l.name)||l.km>=hi)continue;
   for(const side of ['start','end']){
    const terminal=side==='start'?l.path[0]:l.path.at(-1),d=dist(terminal,target.p);
    if(d<=Math.min(6,hi-l.km+max))choices.push({i,l,side,terminal,d});
   }
  }
  choices.sort((a,b)=>a.d-b.d||a.l.km-b.l.km);
  const proposals=[];
  await netStage('MILP · próba przedłużenia linii do '+label);
  for(const c of choices.slice(0,20))for(const p of starts){
   await pause();
   const link=c.side==='start'?busGraph.route(p,c.terminal):busGraph.route(c.terminal,p);
   if(!link||link.km>6||!accept(c.side==='start'?link.path[0]:link.path.at(-1)))continue;
   const geometry=networkCompactModel.extendTerminal({...c.l,stops:lineStops(c.l)},link,c.side,stopKey,hi);
   if(!geometry)continue;
   const service=networkCompactModel.extensionService(c.l.km,geometry.km,profiles.get(c.l.name),extra,occupancyRatio);
   if(!service)continue;
   proposals.push({...c,geometry,service,preferFeeder:networkTailModel.preferFeeder(profiles.get(c.l.name),extra,link.km,service.costIncrease,networkCompactModel.estimateService,occupancyRatio)});
  }
  proposals.sort((a,b)=>a.service.costIncrease-b.service.costIncrease||a.geometry.km-a.l.km-(b.geometry.km-b.l.km));
  // Try the cost-efficient legal extensions first. If a standalone
  // working route costs less, restoring it is preferable to over-serving
  // a distant branch at the takt of the entire through line.
  const applyExtension=async c=>{
   const {shift,...geometry}=c.geometry,proposal={...c.l,...geometry,vehicleType:c.service.service.type};
   if(proposal.stopNames&&shift)proposal.stopNames=Object.fromEntries(Object.entries(proposal.stopNames).map(([k,v])=>[Number(k)+shift,v]));
   delete proposal.directionSource;delete proposal.directionVariants;delete proposal.waypoints;
   if(await planDirectionalGeometry([proposal])){synchronizeStops(next);return false}
   next[c.i]=proposal;profiles.set(proposal.name,c.service.hourly);synchronizeStops(next);
   repairs.push({place:label,line:proposal.name,method:'extension',addedKm:geometry.km-c.l.km,estimatedBuses:c.service.service.buses,estimatedVehicleKm:c.service.service.vehicleKm});
   await netStage('MILP · przedłużono linię '+proposal.name+' do '+label);return true;
  };
  for(const c of proposals){
   if(c.preferFeeder)continue;
   if(oldOptions[0]?.service&&c.service.costIncrease>oldOptions[0].service.cost)break;
   if(await applyExtension(c))return true;
  }
  for(const f of oldOptions){
   const proposal={...f.l,interval:30};
   if(await planDirectionalGeometry([proposal])){synchronizeStops(next);continue}
   const restored=restore(f);repairs.push({place:label,line:restored.name,method:'restore'});
   await netStage('MILP · przywrócono linię '+restored.name+' do '+label);return true;
  }
  const count=next.length;
  if(await feeder(target.p,target.n,tier,accept,max,true)&&next.length>count){
   const l=next.at(-1);profiles.set(l.name,extra.slice());repairs.push({place:label,line:l.name,method:'feeder'});
   await netStage('MILP · dodano dowóz '+l.name+' do '+label);return true;
  }
  // The cheap feeder is preferred, not forced: if no lawful independent
  // feeder can be generated, still preserve access with a through route.
  for(const c of proposals.filter(c=>c.preferFeeder))if(await applyExtension(c))return true;
  return false;
 }
 // Repair workplaces first, then settlements; the full new demand and
 // capacity checks follow. No fixed maximum number of planned routes.
 await ensureMajorJobs(false,async(h,accept,max)=>{
  return repairAccess(h,accept,max,'secondary',h.workHours.map(v=>Math.max(...v)));
 });
 for(const v of settlements){
  if(settlementCovered(v))continue;
  const max=reach(v.p);
  // Estimate demand for the locality from actual hourly OD endpoints in
  // its cell (the final assignment will account for all reachable cells).
  const hourly=Array(24).fill(0);
  for(const f of flows)if(key(f.a)===key(v.p)||key(f.b)===key(v.p)){const h=Number(f.hour);if(Number.isInteger(h)&&h>=0&&h<24)hourly[h]+=Math.max(0,Number(f.n)||0)*share(f)}
  await repairAccess(v,p=>dist(v.p,p)<=max,max,'peripheral',hourly);
 }
 for(const h of workplaces){
  if(h.strongWork||workplaceCovered(h))continue;
  const max=workplaceReach(h);
  // Large schools, shopping areas and stations are destinations too.
  await repairAccess(h,p=>dist(h.p,p)<=max,max,'secondary',h.hourly);
 }
 const beforeRepairConnect=next.length;await connectGeneratedNetwork(next,lo,hi);generatorSelection.connectors+=next.length-beforeRepairConnect;
 await ensureMajorJobs(false);
 // Coverage recovery may restore a route eliminated by the MILP.
 // Consolidate again on common roads before passenger assignment and
 // persistence, preserving every physical stop and legal feeder geometry.
 await netStage('Kontrola jednej lub dwóch linii na korytarz po odzyskaniu zasięgu');
 normalizeBaseStopLayout(next,busGraph.stopCatalogue);
 // Replace contained lines and join short consecutive road fragments before
 // cutting redundant corridors. Keep the union of their actual stops.
 await netStage('Łączenie krótkich odcinków w ciągłe linie i usuwanie duplikatów');
 const continuity=networkCorridorModel.stitchContinuity(next,{pointKey:stopKey,dist,canReverse:busGraph.canReverse,maxKm:hi,profile:l=>profiles.get(l.name),maxPeak:120*occupancyRatio*6});
 for(const change of continuity.report.changes){
  const [a,b]=change.lines.map(name=>profiles.get(name));
  if(a?.length===24&&b?.length===24)profiles.set(change.line,a.map((v,h)=>v+b[h]));
 }
 next.splice(0,next.length,...continuity.routes);synchronizeStops(next);
 generatorSelection.continuity=continuity.report;
 const schoolAccessCache=new WeakMap(),schoolAccess=l=>{if(!schoolAccessCache.has(l))schoolAccessCache.set(l,schoolCells(l));return schoolAccessCache.get(l)};
 const schoolCoverage=ls=>networkCorridorModel.directSchoolGroups(ls,schoolRelations,schoolAccess,key);
 const consolidated=networkCorridorModel.consolidateNetwork(next,selection.corridors,{pointKey:stopKey,dist,canReverse:busGraph.canReverse,profile:l=>profiles.get(l.name)||[],
  preserves:(previous,trial,removed)=>{
   const affected=schoolRelations.filter(r=>{const c=schoolAccess(removed);return c.has(key(r.a))&&c.has(key(r.b))});
   return networkCorridorModel.directSchoolGroups(trial,affected,schoolAccess,key).every(g=>g.length>0);
  }});
 const schoolGroups=schoolCoverage(consolidated.routes);
 generatorSelection.schoolTransport={relations:schoolRelations.length,students:schoolRelations.reduce((n,r)=>n+r.n,0),direct:schoolGroups.filter(g=>g.length).length,missing:schoolRelations.filter((r,i)=>!schoolGroups[i].length),arrivalHour:8,returnHours:[13,14],model:'representative-village-cells'};
 if(generatorSelection.schoolTransport.missing.length)warnGeneration('Brak bezpośredniego dowozu dla '+generatorSelection.schoolTransport.missing.length+' relacji szkolnych: '+generatorSelection.schoolTransport.missing.slice(0,6).map(r=>r.village+' → '+r.school).join(', ')+'; szczegóły w raporcie generatora');
 next.splice(0,next.length,...consolidated.routes);synchronizeStops(next);
 generatorSelection.corridorConsolidation=consolidated.report;
 if(consolidated.report.excess.length)warnGeneration('Nie można bez utraty wspólnych przystanków ograniczyć '+consolidated.report.excess.length+' odcinków do dwóch linii; zapisano wyjątki do kontroli');
 generatorSelection.accessRepairs=repairs;
 generatorSelection.lostWorkplaces=missingWorkplaces.filter(n=>!oldMissing.has(n));
 generatorSelection.lostSettlements=settlements.filter(v=>!oldSettlements.has(v.name)&&!settlementCovered(v)).map(v=>v.name);
 if(generatorSelection.lostWorkplaces.length||generatorSelection.lostSettlements.length)await netStage('MILP · nie udało się odzyskać wszystkich dojść; sprawdzam pozostałe podróże i pojemność');
 // The frequency pass below measures real directional demand. Avoid up to
 // three duplicate full-network assignments merely to gate saving the result.
 await netStage(generatorSummary());
}
workAccessGraph=null;if(!compact){await netStage('Nazewnictwo przystanków…');await nameNetworkStops(next)}
const stopReport={};const initialFailures=await planDirectionalGeometry(next,{shared:true,sharedReport:stopReport});
if(stopReport.uncoveredAccess>0)warnGeneration('Przy zachowaniu odstępów między nowymi przystankami pozostało '+stopReport.uncoveredAccess+' niepokrytych par kierunek–pole; sprawdź raport dostępności');
if(initialFailures)warnGeneration('Brak pełnego legalnego przebiegu kierunków dla '+initialFailures+' linii');
await netStage('Automatyczny zapis roboczy tras przed obliczaniem częstotliwości…');
recoveryRoutes=next.map(generationGeometry);
await saveGeneratedDraft(recoveryRoutes,false);assignmentGeometryCache=null;
reportGeneratedDraft(recoveryRoutes,false);renderNet();
generationOutcome(savedGenerationLabel()+' · '+next.length+' linii (projekt tras). Obliczanie częstotliwości…',!generatorSelection.save.serverSaved);
await netStage('Obliczanie częstotliwości…');const draft=JSON.parse(JSON.stringify(next));await planDirectionalGeometry(draft,{shared:true});for(const l of (compact?[]:draft)){const v=currentDirections(l);if(l.manualDirections||!v?.[0]||!v[1]||l.path.length<4)continue;const gap=dist(l.path[0],l.path.at(-1));if(gap>Math.min(1,l.km*.2))continue;const close=directionGraph.route(l.path.at(-1),l.path[0]);if(!close||close.km>Math.min(2,l.km*.35))continue;const oldStops=lineStops(l).slice();l.path=[...l.path,...close.path.slice(1)];l.km+=close.km;l.circular=true;l.stops=[...oldStops,l.path.length-1];delete l.directionSource;delete l.directionVariants;}await planDirectionalGeometry(draft,{shared:true});await balanceNetwork(draft,{shared:true,review:false,generationFallback:true});recoveryRoutes=draft;recoveryCalculated=true;await netStage('Usuwanie krótkich linii łamiących prawo Matomiego…');let finalRoutes=draft,removedShort=0;
if(compact&&generatorSelection.corridorConsolidation){generatorSelection.refinement={tested:false,accepted:false,reason:'Ochrona limitu dwóch linii na korytarz po naprawie zasięgu'};}else if(compact){try{const refinement=await refineGeneratedDraft(draft,hi,mid,qualityBaseline,compactSettings.loss);finalRoutes=refinement.routes;recoveryRoutes=finalRoutes;generatorSelection.refinement=refinement.report;removedShort=draft.length-finalRoutes.length;await netStage(refinement.report.accepted?'MILP · potwierdzono oszczędności i zachowano zasięg':'MILP · zachowano pierwszy wariant po kontroli dowozów')}catch(e){synchronizeStops(draft);generatorSelection.refinement={tested:false,accepted:false,reason:String(e.message||e)};console.warn('Pominięto dodatkową próbę przedłużeń',e)}}
const short=balanceMode.value!=='legacy'?[]:draft.filter(l=>l.km<2&&violatesMatomi(l)&&!protectedWorkLines.has(String(l.name)));if(short.length){const rejected=new Set(short),trial=draft.filter(l=>!rejected.has(l));if(trial.length&&preservesComponents(networkComponents(draft),networkComponents(trial))){finalRoutes=trial;removedShort=short.length;assignmentGeometryCache=null;await frequencyPlan(finalRoutes)}else{console.warn('Zachowano krótkie linie ze względu na spójność sieci',short.map(l=>l.name))}}let removedEmpty=0;await netStage('Kontrola linii bez pasażerów…');for(const candidate of (balanceMode.value!=='legacy'?[]:removalCandidates(finalRoutes).filter(v=>v.board===0&&v.pop===0&&v.unique===0))){const current=removalCandidates(finalRoutes).find(v=>v.name===candidate.name);if(!current||current.pop!==0||current.unique!==0||protectedWorkLines.has(String(candidate.name)))continue;const trial=finalRoutes.filter(l=>l.name!==candidate.name);if(!trial.length||!preservesComponents(networkComponents(finalRoutes),networkComponents(trial)))continue;finalRoutes=trial;removedEmpty++}if(removedEmpty){assignmentGeometryCache=null;await frequencyPlan(finalRoutes)}await netStage('Generator · końcowa kontrola słabych końcówek po przypisaniu');const tailRefinement=await refineWeakTerminals(finalRoutes,{schoolRelations:compact?schoolRelations:null});finalRoutes=tailRefinement.routes;generatorSelection.tailOptimization=tailRefinement.report;recoveryRoutes=finalRoutes;const lawful={routes:finalRoutes,merged:0,removed:removedShort+removedEmpty};recoveryRoutes=lawful.routes;coveredHomes.clear();if(!compact)for(const h of eligible)if(lawful.routes.some(l=>nearby(h.p,l.path)))coveredHomes.add(h.k);await netStage('Zapisywanie i rysowanie sieci…');await nameNetworkStops(lawful.routes);const directionalFailures=compact?lawful.routes.filter(l=>{const vs=currentDirections(l);return !vs||vs.length!==(l.circular||l.oneWay?1:2)||vs.some(v=>!v?.path?.length)}).length:await planDirectionalGeometry(lawful.routes);if(directionalFailures)console.warn('Linie bez pełnego przebiegu kierunkowego:',directionalFailures);
if(directionalFailures)warnGeneration('Niepełne przebiegi kierunkowe: '+directionalFailures+' linii');
 if(compact&&generatorSelection.schoolTransport){
  // Verify direction order and hourly offer, not just common access cells.
  // This remains an hour-level check; it is not a minute-level timetable.
  const directions=lawful.routes.flatMap(l=>(currentDirections(l)||[]).flatMap((v,d)=>v?[{l,d,stops:v.stopPositions||v.stops||[]}]:[]));
  const has=(from,to,hour)=>directions.some(({l,d,stops})=>{
   if(!(servicePeriodModel.at(l,hour,d)>0))return false;
   let boarded=false;
   for(const p of stops){if(boarded&&dist(p,to)<=reach(to))return true;if(dist(p,from)<=reach(from))boarded=true}
   return false;
  });
  const missingHours=schoolRelations.flatMap(r=>{
   const hours=[...(has(r.a,r.b,7)?[]:[7]),...(has(r.b,r.a,13)?[]:[13]),...(has(r.b,r.a,14)?[]:[14])];
   return hours.length?[{...r,hours}]:[];
  });
  generatorSelection.schoolTransport.missingHours=missingHours;
  if(missingHours.length)warnGeneration('Oferta godzinowa dowozów/odwozów niepotwierdzona dla '+missingHours.length+' relacji szkolnych (7, 13 lub 14); sprawdź raport.');
 }
const overloaded=lawful.routes.flatMap(l=>{const t=fleetTypes[l.vehicleType],w=t&&servicePeriodModel.worst(l,t.capacity*Number(occupancy.value)/100);return !t||w?.overloaded?[{line:l.name,peak:w?.peak??null,capacity:w?.capacity??null,hour:w?.hour??null,direction:w?.direction??null}]:[]});
generatorSelection.validation={directionalFailures,overloaded,capacityConfirmed:!overloaded.length&&!directionalFailures&&frequencyPlan.optimizer?.valid!==false,optimizerRejected:!!frequencyPlan.optimizer?.rejected};
if(overloaded.length)warnGeneration('Niepotwierdzona pojemność '+overloaded.length+' linii: '+overloaded.map(l=>l.line).join(', '));
if(frequencyPlan.optimizer?.valid===false)warnGeneration(frequencyPlan.optimizer.rejected?(frequencyPlan.optimizer.fallbackService?'Plan taborowy MILP odrzucony; zapisano ofertę awaryjną dobraną do godzinowych potoków.':'Plan taborowy MILP odrzucony; zapisano wariant bazowy częstotliwości.'):'Plan taborowy MILP ma ostrzeżenia — sprawdź raport pojemności.');
// Save the computed network before even computing the optional comparison.
await netStage('Automatyczny zapis obliczonej sieci…');
await saveGeneratedDraft(lawful.routes,true);
generationOutcome(savedGenerationLabel()+' · '+lines.length+' linii. Przygotowywanie raportu porównawczego…'+(generationWarnings.length?'; UWAGA: '+generationWarnings.join('; '):''),!!generationWarnings.length||!generatorSelection.save.serverSaved);
if(compact){
 const trial={...frequencyPlan.stats,weightedId:frequencyPlan.demandAudit?.weightedId};
 try{
  if(!qualityBaseline)throw Error('brak przeliczonego wariantu odniesienia');
  const quality=networkCompactModel.verifyQuality(qualityBaseline,trial,compactSettings.loss);generatorSelection.quality=quality;
  if(!quality.ok)warnGeneration('Utrata '+(100*quality.fraction).toFixed(2)+'% podróży przekracza '+(100*compactSettings.loss)+'%');
 }catch(e){warnGeneration('Niepotwierdzona porównywalność popytu: '+e.message)}
 const physicalStops=coverageStops(lawful.routes),existingStops=[...physicalStops.keys()].filter(k=>busGraph.stopCatalogue.catalogue.has(k)).length;
 generatorSelection.commonStops={total:physicalStops.size,existingOSM:existingStops,synthetic:physicalStops.size-existingStops,spacingPolicy:{...stopReport},importedOSM:busGraph.stopCatalogue.imported,matchedOSM:busGraph.stopCatalogue.matched};
 const stats=slimmingTotals(lawful.routes);generatorSelection.actualService={buses:stats.buses,km:stats.km,lines:stats.lines};
 const previous=originalProject.length?slimmingTotals(originalProject):null;
 // Compare the same physical walking graph and NMT for both projects,
 // not just proximity to a road along which the bus does not stop.
 await netStage('MILP · porównanie rzeczywistego zasięgu czynnych przystanków');
 const walking=walkingAccessModel(),walkGraph=await buildCoverageGraph(poiData.features,await loadWalkingElevation());
 const homes=residentialHubs.filter(h=>h.n>0),residentialTotal=homes.reduce((n,h)=>n+h.n,0);
 const oldDistances=previous?await walkGraph.distances(activeCoverageStops(originalProject).values(),walking.max):null;
 const newDistances=await walkGraph.distances(activeCoverageStops(lawful.routes).values(),walking.max);
 let nowCovered=0,oldCovered=0,nowWeighted=0,oldWeighted=0,gained=0,lost=0;
 for(const [i,h] of homes.entries()){
  const snap=walkGraph.snap(h.p,.15),b=coverageFactor(snap,newDistances,walking),a=oldDistances?coverageFactor(snap,oldDistances,walking):0;
  if(b>0)nowCovered+=h.n;if(a>0)oldCovered+=h.n;nowWeighted+=h.n*b;oldWeighted+=h.n*a;
  if(b>0&&!a)gained+=h.n;if(a>0&&!b)lost+=h.n;
  if(i%1000===0)await generationYield();
 }
 const workMissing=[],workLost=[];
 for(const h of majorJobs){
  const max=workplaceReach(h),snap=walkGraph.snap(h.p,.15),walk=ds=>snap&&ds?ds[snap[0]]+snap[1]:Infinity;
  if(walk(newDistances)>max){const label=h.name||h.p.join(', ');workMissing.push(label);if(walk(oldDistances)<=max)workLost.push(label)}
 }
 generatorSelection.lostWorkplaces=[...new Set([...(generatorSelection.lostWorkplaces||[]),...workLost])];
 generatorSelection.coverage={method:'active-directional-stops-walking-network',population:residentialTotal,before:previous?oldCovered:null,after:nowCovered,weightedBefore:previous?oldWeighted:null,weightedAfter:nowWeighted,gained:previous?gained:null,lost:previous?lost:null,unservedAccess:trial.unservedAccess,baselineUnservedAccess:qualityBaseline?.unservedAccess??null,workMissing,workLost};
 generatorSelection.previousService=previous?{buses:previous.buses,km:previous.km,lines:previous.lines}:null;
 const compare=!!(previous&&(stats.buses>previous.buses||stats.km>previous.km+.01||nowCovered<oldCovered-.5||nowWeighted<oldWeighted-.5||workLost.length||lost>.5));
 if(compare)warnGeneration('Koszt eksploatacji lub dostępność pogorszyły się w części obszaru — sprawdź raport porównawczy.');
 if(workMissing.length)warnGeneration('Duże zakłady bez czynnego przystanku w zasięgu: '+workMissing.join(', '));
 if(generatorSelection.lostSettlements?.length)warnGeneration('Utracone dojścia do miejscowości: '+generatorSelection.lostSettlements.join(', '));
}
generatorSelection.performance=finishGenerationTiming();
reportGeneratedDraft(lines,true,generatorSummary());renderNet();const population=eligible.reduce((n,h)=>n+h.n,0),covered=eligible.reduce((n,h)=>n+(coveredHomes.has(h.k)?h.n:0),0);const result=savedGenerationLabel()+' · Linie: '+lines.length+'; usunięto zbędnych linii: '+lawful.removed+'; składowe sieci: '+new Set(networkComponents(lines).values()).size+(compact&&generatorSelection.coverage?'; mieszkańcy w zasięgu dojścia do czynnych przystanków: '+Math.round(generatorSelection.coverage.after)+' / '+Math.round(generatorSelection.coverage.population)+' ('+(100*generatorSelection.coverage.after/Math.max(1,generatorSelection.coverage.population)).toFixed(1)+'%)':'; mieszkańcy kwalifikujących się skupisk w zasięgu: '+covered+' / '+population+' ('+(100*covered/Math.max(1,population)).toFixed(1)+'%); nieobsłużone skupiska: '+eligible.filter(h=>!coveredHomes.has(h.k)).length)+'; '+generatorSummary()+'; '+frequencyPlan.summary+(missingWorkplaces.length?'; duże zakłady bez potwierdzonego dojścia ≤ 500 m: '+missingWorkplaces.join(', '):'; duże zakłady: sprawdzone dojścia piesze')+(next.length>=limit?'; osiągnięto limit bezpieczeństwa':'');generationOutcome(result+(generationWarnings.length?'; UWAGA: '+generationWarnings.join('; '):''),!!generationWarnings.length||!generatorSelection.save.serverSaved);
runSlimAfter=!compact&&autoSlim.checked&&generatorSelection.save.serverSaved;
}catch(e){
 console.error(e);warnGeneration('Dalsze obliczenia lub raport przerwane: '+e.message);
 const stale=demandFreshnessIssue();
 if(stale){
  generationOutcome('Przerwano generowanie: '+stale+' Nie zapisano nowych tras z nieaktualnych potoków.'+(checkpoint?' Zachowano ostatni zapis.':' Zachowano poprzednią sieć.'),true);
 }else if(recoveryRoutes?.length&&(lines===originalProject||lines===checkpoint)){
  try{
   if(recoveryRoutes!==checkpoint){
    const routes=recoveryCalculated?recoveryRoutes:recoveryRoutes.map(generationGeometry);
    before??=latestReport;await saveGeneratedDraft(routes,recoveryCalculated);
   }
   if(!generatorSelection.save?.calculated){
    assignmentGeometryCache=null;missedSnapshot=null;missedFlows=null;showHistoricalMissed=false;historicalMissedButton.hidden=true;
    for(const k of Object.keys(frequencyPlan))delete frequencyPlan[k];
   }
   generatorSelection.performance=finishGenerationTiming();
   try{reportGeneratedDraft(lines,!!generatorSelection.save?.calculated);renderNet()}catch(reportError){warnGeneration('Raport dodatkowy: '+reportError.message)}
   generationOutcome(savedGenerationLabel()+' · '+lines.length+' linii'+(generatorSelection.save?.calculated?'':' (projekt tras bez przeliczonych częstotliwości)')+'; UWAGA: '+generationWarnings.join('; '),true);
  }catch(saveError){console.error(saveError);generationOutcome('Błąd generowania lub zapisu: '+saveError.message+'; '+e.message,true)}
 }else generationOutcome('Błąd generowania sieci: '+e.message,true);
}finally{
 if(compact){
  if(!compactSaved){missedSnapshot=oldMissed.snapshot;missedFlows=oldMissed.flows;showHistoricalMissed=oldMissed.historical;historicalMissedButton.hidden=oldMissed.buttonHidden;
   for(const k of Object.keys(frequencyPlan))if(!(k in oldStats))delete frequencyPlan[k];Object.assign(frequencyPlan,oldStats);assignmentGeometryCache=oldGeometry;
  }
  recalcAssigning=false;controls.forEach((i,j)=>i.disabled=oldDisabled[j]);scheduleCoverage();if(map.hasLayer(missedLayer))scheduleMissedRoad();
 }
 generationProtectedStops=null;finishGenerationTiming();generate.disabled=false;netProgress.hidden=netProgressText.hidden=true
}if(runSlimAfter)await slimCurrentNetwork({background:true})};
async function exportSingleLineSvg(line,relation){
 synchronizeStops(lines);const features=await cachedNetworkFeatures(),idx=lineStops(line),p=line.path,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const ys=p.map(q=>q[0]),xs=p.map(q=>q[1]),lat0=Math.min(...ys),lat1=Math.max(...ys),lon0=Math.min(...xs),lon1=Math.max(...xs),factor=Math.cos((lat0+lat1)/2*Math.PI/180),pad=.006;
 const W=1600,H=1050,scale=Math.min(1450/Math.max(.001,(lon1-lon0+2*pad)*factor),760/Math.max(.001,lat1-lat0+2*pad)),xy=q=>[W/2+(q[1]-(lon0+lon1)/2)*factor*scale,535- (q[0]-(lat0+lat1)/2)*scale],fmt=q=>xy(q).map(v=>v.toFixed(2)).join(',');
 const inBounds=q=>q[0]>=lat0-pad&&q[0]<=lat1+pad&&q[1]>=lon0-pad&&q[1]<=lon1+pad;
 const places=features.filter(f=>f.geometry?.type==='Point'&&f.properties?.tags?.name&&f.properties?.categories?.some(k=>k==='place'||k==='transit')).map(f=>({p:[f.geometry.coordinates[1],f.geometry.coordinates[0]],name:f.properties.tags.name,transit:f.properties.categories.includes('transit')}));
 const nameAt=q=>{let best=null,d=Infinity;for(const f of places){const z=dist(q,f.p);if(z>(f.transit?.35:3))continue;const score=z+(f.transit?0:.35);if(score<d){best=f.name;d=score}}return best||q.map(x=>x.toFixed(4)).join(', ')};
 const ends=[line.stopNames?.[0]||nameAt(p[0]),line.stopNames?.[p.length-1]||nameAt(p.at(-1))];
 const plans=lines.map(l=>({l,stops:lineStops(l),cells:[]})),li=lines.indexOf(line),transfers=new Map();
 const geometry=await roadWorkerJob(plans,features);
 const g=geometry[li]||[];for(let j=0;j<g.length;j+=4){const i=g[j],other=lines[g[j+1]];if(!other||other===line||g[j+3]>5)continue;const m=transfers.get(i)||new Map();m.set(other.name,Math.min(m.get(other.name)??Infinity,g[j+3]));transfers.set(i,m)}
 const rows=idx.map((i,n)=>({i,n:n+1,name:line.stopNames?.[i]||(i===0?ends[0]:i===p.length-1?ends[1]:nameAt(p[i])),links:[...(transfers.get(i)||new Map())].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'pl',{numeric:true}))}));
 const d=line.diag||lineDiagnostics.get(line),labels={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura'},palette={work:'#2563eb',school:'#9333ea',kindergarten:'#a855f7',shop:'#059669',clinic:'#dc2626',hospital:'#be123c',office:'#64748b',rail:'#4338ca',tourism:'#b45309'};
 const destinations=new Map();for(const v of Array.isArray(d?.od)?d.od:[]){for(const q of [v.a,v.b]){if(!inBounds(q))continue;const k=key(q)+'|'+v.kind;const old=destinations.get(k)||{p:q,kind:v.kind,n:0};old.n+=v.n;destinations.set(k,old)}}
 const pois=features.filter(f=>f.properties?.categories?.some(k=>Object.hasOwn(labels,k))||f.properties?.categories?.includes('workplace')).map(f=>({p:center(f),name:f.properties?.tags?.name,cats:f.properties?.categories||[]})).filter(f=>f.p&&inBounds(f.p));
 const marked=[...destinations.values()].map(v=>{const candidates=pois.filter(f=>key(f.p)===key(v.p)&&(f.cats.includes(v.kind)||(v.kind==='work'&&f.cats.includes('workplace'))));const f=candidates.sort((a,b)=>dist(a.p,v.p)-dist(b.p,v.p))[0];return f?{...v,p:f.p,name:f.name||labels[v.kind]}:null}).filter(Boolean).sort((a,b)=>b.n-a.n).slice(0,20);
 const cols=1,rowH=48,tableH=90+rows.length*rowH,analysisY=H+tableH,total=analysisY+ (d?1180+marked.length*23:100);
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+total+'" viewBox="0 0 '+W+' '+total+'"><defs><clipPath id="map"><rect x="35" y="155" width="1530" height="760"/></clipPath></defs><rect width="100%" height="100%" fill="white"/><g font-family="Arial,sans-serif" fill="#172033"><rect x="35" y="25" width="100" height="72" rx="8" fill="'+esc(line.color||'#2458a6')+'"/><text x="85" y="74" text-anchor="middle" fill="white" font-size="38" font-weight="bold">'+esc(line.name)+'</text><text x="155" y="55" font-size="30" font-weight="bold">'+esc(ends.join(' – '))+'</text><text x="155" y="90" font-size="21">'+esc(servicePeriodModel.label(line))+' · '+Number(line.km).toFixed(1)+' km · '+rows.length+' przystanków</text><text x="35" y="130" font-size="16">Projekt linii autobusowej · model syntetyczny</text><g clip-path="url(#map)"><rect x="35" y="155" width="1530" height="760" fill="#f5f6f3"/>';
 for(const f of features){if(!f.properties?.tags?.highway)continue;const g=f.geometry,parts=g?.type==='LineString'?[g.coordinates]:g?.type==='MultiLineString'?g.coordinates:[];for(const part of parts){const q=part.map(c=>[c[1],c[0]]);if(!q.some(inBounds))continue;svg+='<polyline points="'+q.map(fmt).join(' ')+'" fill="none" stroke="#d3d7d9" stroke-width="1.5"/>'}}
 for(const f of places.filter(f=>!f.transit&&inBounds(f.p))){const [x,y]=xy(f.p);svg+='<text x="'+x+'" y="'+y+'" font-size="13" fill="#68717b" stroke="white" stroke-width="3" paint-order="stroke">'+esc(f.name)+'</text>'}
 svg+='<polyline points="'+p.map(fmt).join(' ')+'" fill="none" stroke="white" stroke-width="10" stroke-linejoin="round"/><polyline points="'+p.map(fmt).join(' ')+'" fill="none" stroke="'+esc(line.color||'#2458a6')+'" stroke-width="6" stroke-linejoin="round"/>';
 if(d?.peak&&d.peak.n>=.5&&d.peak.i>=0&&d.peak.i<p.length-1){const q=d.peak,lo=[...idx].reverse().find(i=>i<=q.i)??q.i,hi=idx.find(i=>i>q.i)??q.i+1;svg+='<polyline points="'+p.slice(lo,hi+1).map(fmt).join(' ')+'" fill="none" stroke="white" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/><polyline points="'+p.slice(lo,hi+1).map(fmt).join(' ')+'" fill="none" stroke="#f59e0b" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>';const [x,y]=xy(p[q.i]),X=Math.max(150,Math.min(W-150,x+45)),Y=Math.max(190,Math.min(880,y-45));svg+='<path d="M'+x+' '+y+' L'+X+' '+Y+'" stroke="#b45309" stroke-width="3"/><rect x="'+(X-105)+'" y="'+(Y-16)+'" width="210" height="32" rx="5" fill="#fff7ed" stroke="#b45309" stroke-width="2"/><text x="'+X+'" y="'+(Y+5)+'" text-anchor="middle" font-size="15" font-weight="bold" fill="#92400e">Szczyt: '+Math.round(q.n)+' os./h</text>'}
 for(const [j,v] of marked.entries()){const [x,y]=xy(v.p);svg+='<rect x="'+(x-7)+'" y="'+(y-7)+'" width="14" height="14" rx="2" fill="'+palette[v.kind]+'" stroke="white" stroke-width="2"/><text x="'+(x+10)+'" y="'+(y+15)+'" font-size="12" font-weight="bold" stroke="white" stroke-width="3" paint-order="stroke">C'+(j+1)+'</text>'}
 for(const r of rows){const [x,y]=xy(p[r.i]);svg+='<circle cx="'+x+'" cy="'+y+'" r="'+(r.links.length?8:5)+'" fill="white" stroke="#172033" stroke-width="'+(r.links.length?3:1.5)+'"/><text x="'+(x+10)+'" y="'+(y-8)+'" font-size="13" font-weight="bold" stroke="white" stroke-width="4" paint-order="stroke">'+r.n+'</text>'}
 svg+='</g><text x="35" y="945" font-size="17">○ Przystanek · większy okrąg: przesiadka do 5 min pieszo · numery odpowiadają wykazowi poniżej</text><text x="35" y="975" font-size="14">Geometria i nazwy © OpenStreetMap contributors · nazwy bez ręcznego przypisania są orientacyjne</text><text x="35" y="'+(H+25)+'" font-size="24" font-weight="bold">Przystanki i przesiadki</text>';
 for(let j=0;j<rows.length;j++){const r=rows[j],y=H+65+j*rowH;svg+='<text x="35" y="'+y+'" font-size="16" font-weight="bold">'+esc(r.n+'. '+r.name)+'</text>';const links=r.links.map(([n,t])=>n+(t>0?' ('+Math.ceil(t)+' min)':'')).join(', ');if(links)svg+='<text x="65" y="'+(y+19)+'" font-size="13">'+esc('Przesiadki: '+links)+'</text>'}
 svg+='<g id="line-analysis"><text x="35" y="'+(analysisY+30)+'" font-size="24" font-weight="bold">Analiza potoków pasażerskich</text>';
 svg+=lineAnalysisSvg(line,d,rows,marked,analysisY);
 svg+='</g></g></svg>';const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='linia-'+String(line.name).replace(/[^a-zA-Z0-9_-]/g,'_')+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
exportSvg.onclick=async()=>{
 if(!lines.length){status.textContent='Brak linii do eksportu.';return}
 exportSvg.disabled=true;
 try{
  status.textContent='Eksport SVG · przygotowywanie geometrii i nazw przystanków…';
  synchronizeStops(lines);
  // Names generated for the export must not modify the saved project.
  const snapshot=lines.map(l=>({...l,stops:lineStops(l).slice(),stopNames:{...l.stopNames},directionStopNames:{...l.directionStopNames}}));
  let features=[],topography=[],backgroundError=false,extraAvailable=false;
  try{features=await cachedNetworkFeatures()}catch(e){console.warn('SVG – brak podstawowego podkładu',e);backgroundError=true}
  try{const response=await fetch('/api/walbrzych-topography.php');if(response.ok){const d=await response.json();if(Array.isArray(d.features)){topography=d.features;extraAvailable=true}}}catch(e){console.warn('SVG – brak dodatkowego podkładu',e)}
  if(features.length)try{await nameNetworkStops(snapshot)}catch(e){console.warn('SVG – uzupełnianie nazw',e)}
  synchronizeStops(snapshot);
  const routes=snapshot.map(l=>{
   const baseNames=new Map(lineStops(l).map(i=>[stopKey(l.path[i]),l.stopNames?.[i]]));const nameAt=p=>l.directionStopNames?.[stopKey(p)]||baseNames.get(stopKey(p))||'';
   const mk=(path,points)=>({path,stops:points.map((p,i)=>({p,name:nameAt(p),terminal:i===0||i===points.length-1}))});
   const variants=currentDirections(l),split=variants?.length&&variants.every(v=>v?.path?.length>1);
   const points=lineStops(l).map(i=>l.path[i]);
   const paths=split?variants.map(v=>mk(v.path,v.stopPositions||v.stops||[])):l.oneWay||l.circular?[mk(l.path,points)]:[mk(l.path,points),mk([...l.path].reverse(),[...points].reverse())];
   return {name:l.name,color:l.color,interval:l.interval,frequency:servicePeriodModel.label(l),km:l.km,buses:fleetCount(l),vehicle:({mini:'mini',solo:'solo',articulated:'przeg.'})[l.vehicleType]||'',relation:stopRelation(l),paths};
  });
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const measureText=(s,size,bold)=>{if(!ctx)return 0;ctx.font=(bold?'600 ':'400 ')+size+'px '+networkSvg.fontFamily;if('fontStretch' in ctx)ctx.fontStretch='condensed';return ctx.measureText(s).width};
  status.textContent='Eksport SVG · rozmieszczanie etykiet bez kolizji…';
  await new Promise(r=>setTimeout(r,30));
  const result=networkSvg.build({lines:routes,features,topography,measureText,title:'Sieć komunikacji autobusowej',subtitle:'Region wałbrzysko-świdnicki'});
  const url=URL.createObjectURL(new Blob([result.svg],{type:'image/svg+xml;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='projekt-sieci.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  const s=result.stats;
  status.textContent='Eksport SVG: '+s.lines+' linii · '+s.stops+' przystanków · '+s.mapNames+' nazw na mapie'+(s.indexNames?' · '+s.indexNames+' nazw w odnośnikach':'')+(backgroundError?' · brak podstawowego podkładu OSM':!extraAvailable?' · podkład podstawowy (drogi, zabudowa); dodatkowe lasy, wody i kolej wymagają importu topografii':' · pełny dostępny podkład OSM');
 }catch(e){console.error(e);status.textContent='Błąd eksportu SVG: '+e.message}finally{synchronizeStops(lines);exportSvg.disabled=false}
};

// Stored OD snapshots deliberately contain no road graph. Build one lazily
// on demand, reusing the city API response already requested by the map.
async function ensureRoadFlowGraph(){
 if(roadGraph)return roadGraph;
 if(!roadGraphPending){
  roadGraphPending=(async()=>{
   let features;
   if(typeof osmDataReady!=='undefined')try{features=(await osmDataReady).features}catch{}
   if(!Array.isArray(features)||!features.length){const r=await fetch('/api/walbrzych.php');if(!r.ok)throw Error('OSM HTTP '+r.status);features=(await r.json()).features}
   if(!Array.isArray(features)||!features.length)throw Error('Brak danych drogowych OSM');
   // The road view uses the original unrestricted undirected road model,
   // not the directed/weighted graph for designing bus routes.
   if(!roadGraph){const graph=demandRoadGraph(features);if(!graph.edgeCount)throw Error('Graf OSM nie zawiera odcinków drogowych');roadGraph=graph}
   return roadGraph;
  })().finally(()=>{roadGraphPending=null});
 }
 return roadGraphPending;
}
async function drawRoadFlows(period,periodTotal,version){
 const current=()=>version===drawVersion&&roadMode.checked;
 if(!period.length){info.textContent='Potoki drogowe: brak podróży dla wybranych filtrów.';return}
 const source=flows,area=bounds,purpose=filter.value,when=allDay.checked?'all':String(hour.value),dir=direction.value,focus=JSON.stringify([manualFocus,manualPoiFocus instanceof Set?[...manualPoiFocus].sort():manualPoiFocus]);
 try{
  info.textContent=roadGraph?'Wyznaczanie potoków po drogach…':'Wczytywanie i budowanie grafu dróg OSM…';
  // Let the status paint before the synchronous graph-construction step.
  await new Promise(r=>setTimeout(r,20));if(!current())return;
  const graph=await ensureRoadFlowGraph();if(!current())return;
  let result;
  if(roadDisplayCache?.source===source&&roadDisplayCache.graph===graph&&roadDisplayCache.area===area&&roadDisplayCache.purpose===purpose&&roadDisplayCache.when===when&&roadDisplayCache.dir===dir&&roadDisplayCache.focus===focus)result=roadDisplayCache.result;
  else{
   result=await graph.assignAsync(period,{cancelled:()=>!current(),onProgress:p=>{if(current())info.textContent=(p.phase==='prepare'?'Dopasowanie podróży do dróg: ':'Wyznaczanie tras od punktów początkowych: ')+p.done.toLocaleString('pl-PL')+' / '+p.total.toLocaleString('pl-PL')}});
   if(!result||!current())return;
   roadDisplayCache={source,graph,area,purpose,when,dir,focus,result};
  }
  if(!current())return;
  let count=0;const limit=manualFocus?0:Math.max(1,Number(min.value)||1);
  for(const f of result.segments){if(f.n<=0||f.n<limit)continue;L.polyline([f.a,f.b],{renderer:manualFocus?objectFlowRenderer:canvas,pane:manualFocus?'objectFlows':'demandFlows',color:'#dc2626',weight:manualFocus?Math.max(3,Math.min(12,2+Math.sqrt(f.n)/4)):Math.min(14,1+Math.sqrt(f.n)/4),opacity:manualFocus?.9:.7,interactive:false}).addTo(layer);count++}
  if(manualFocus&&!count&&periodTotal>0){drawObjectRelations(period);info.textContent='Brak odcinków drogowych dla obiektu – pokazano relacje OD schematycznie. Podróże: '+periodTotal.toLocaleString('pl-PL');return}
  info.textContent='Potoki drogowe: '+periodTotal.toLocaleString('pl-PL')+' podróży · '+count.toLocaleString('pl-PL')+' odcinków na mapie · bez połączenia: '+result.missed.toLocaleString('pl-PL')+' podróży'+(!count?' · Sprawdź filtr minimalnego potoku lub zasięg dróg.':'');
 }catch(e){if(current()){console.error('Potoki po drogach',e);if(manualFocus){drawObjectRelations(period);info.textContent='Nie udało się wyznaczyć dróg – pokazano relacje OD schematycznie: '+e.message}else info.textContent='Nie można wyznaczyć potoków po drogach: '+e.message+' · przełącz funkcję ponownie, aby spróbować jeszcze raz.'}}
}
function draw(){refreshGeneratorRanking();if(officeSummarySource!==flows){officeSummarySource=flows;renderSioSchools();const preschools=Object.values(poiDiagnostics).filter(d=>d.kind==='kindergarten'),kids=preschools.reduce((n,d)=>n+d.childrenAssigned,0),missing=preschools.reduce((n,d)=>n+(d.childrenDeclared==null?0:Math.max(0,d.childrenDeclared-d.childrenAssigned)),0);preschoolStatus.textContent=preschools.length?'Przedszkola: '+preschools.length+' · dzieci: '+kids.toLocaleString('pl-PL')+' · brak przydziału z deklaracji: '+missing.toLocaleString('pl-PL')+' · podróże z opiekunami: '+flows.filter(f=>f.kind==='kindergarten').reduce((n,f)=>n+Number(f.n),0).toLocaleString('pl-PL')+'/dobę':'Przedszkola: wygeneruj podróże w nowym modelu';const records=flows.filter(f=>f.kind==='office'),trips=records.reduce((n,f)=>n+Number(f.n),0),ids=new Set(records.map(f=>f.poiId).filter(id=>id!=null)),territorial=records.filter(f=>f.assignment==='office-territorial').reduce((n,f)=>n+Number(f.n),0);officeStatus.textContent=flows.length?'Urzędy: '+(trips/2).toLocaleString('pl-PL')+' wizyt/dobę · '+ids.size+' obiektów · terytorialnie: '+(territorial/2).toLocaleString('pl-PL')+' wizyt'+(officeMissingVisits===null?' · starsze potoki, wygeneruj ponownie':' · nieprzypisane wizyty: '+officeMissingVisits.toLocaleString('pl-PL')):'Urzędy: brak wczytanych potoków';}const version=++drawVersion;demandPane.style.display=(map.hasLayer(flowToggle)||manualFocus)?'':'none';objectFlowPane.style.display=manualFocus?'':'none';layer.clearLayers();const focusScope=manualFocus?{cell:manualFocus,ids:manualPoiFocus===null?null:manualPoiFocus instanceof Set?manualPoiFocus:new Set([String(manualPoiFocus)])}:null;const scoped=flows.filter(f=>(!focusScope||buildingDemandModel.matches(f,focusScope,key))&&(filter.value==='all'||filter.value===f.kind)&&(!bounds||((direction.value!=='to'&&bounds.contains(f.a))||(direction.value!=='from'&&bounds.contains(f.b)))));const hourly=Array(24).fill(0);for(const f of scoped)hourly[Number(f.hour)]+=Number(f.n);const ctx=chart.getContext('2d');ctx.clearRect(0,0,280,100);const peak=Math.max(1,...hourly);for(let i=0;i<24;i++){const h=hourly[i]/peak*75;ctx.fillStyle=i===Number(hour.value)?'#2563eb':'#94a3b8';ctx.fillRect(i*11.5,80-h,9,h)}ctx.fillStyle='#64748b';ctx.font='10px sans-serif';for(let i=0;i<24;i+=4)ctx.fillText(String(i).padStart(2,'0'),i*11.5,94);chart.title='Szczyt: '+peak+' podróży/h';const period=scoped.filter(f=>allDay.checked||Number(f.hour)===Number(hour.value));const periodTotal=period.reduce((a,f)=>a+Number(f.n),0);const selected=period.filter(f=>f.n>0&&(manualFocus||f.n>=Math.max(1,Number(min.value)||1)));visible=selected;if(roadMode.checked){void drawRoadFlows(period,periodTotal,version);return;}let sum=0;if(manualFocus){drawObjectRelations(selected);sum=periodTotal}else for(const f of selected){sum+=f.n;L.polyline([f.a,f.b],{renderer:canvas,pane:'demandFlows',color:({work:'#2563eb',school:'#9333ea',kindergarten:'#a855f7',shop:'#d97706',clinic:'#dc2626',hospital:'#be123c',office:'#475569',tourism:'#059669'})[f.kind],weight:Math.min(9,1+Math.sqrt(f.n)/3),opacity:.35,interactive:false}).addTo(layer)}info.textContent=(allDay.checked?'Cała doba':String(hour.value).padStart(2,'0')+':00')+' – '+periodTotal.toLocaleString('pl-PL')+' podróży (na mapie: '+sum.toLocaleString('pl-PL')+'); cała doba: '+flows.reduce((s,f)=>s+f.n,0).toLocaleString('pl-PL');}
hour.oninput=filter.onchange=min.oninput=allDay.onchange=direction.onchange=draw;
const center=f=>{const g=f.geometry;if(g.type==='Point')return [g.coordinates[1],g.coordinates[0]];const ring=g.type==='Polygon'?g.coordinates[0]:g.type==='MultiPolygon'?g.coordinates[0][0]:null;if(!ring)return null;let x=0,y=0;for(const p of ring){x+=p[0];y+=p[1]}return [y/ring.length,x/ring.length]};
const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)];const key=p=>cell(p).join(',');
function dist(a,b){return Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)}
const manualPane=map.createPane('manualGenerators');manualPane.style.zIndex='710';const manualLayer=L.layerGroup().addTo(map);layerControl.addOverlay(manualLayer,'Ręczne generatory ruchu');const sioPane=map.createPane('sioSchools');sioPane.style.zIndex='442';sioPane.style.pointerEvents='none';const sioRenderer=L.svg({pane:'sioSchools'});const sioLayer=L.layerGroup().addTo(map);layerControl.addOverlay(sioLayer,'Szkoły SIO – wszystkie zlokalizowane');
let sioRegistry=[],sioRegistryError=null,sioOrigins={};
const sioOriginSignature=()=>JSON.stringify(Object.entries(sioOrigins).sort(([a],[b])=>a.localeCompare(b)));
const sioMapStatus=make('p');
function sioSchoolFlowPreview(record,position){
 const view=gusSchoolModel.schoolFlowView({record,diagnostics:poiDiagnostics,flows});
 const section=document.createElement('div'),summary=document.createElement('p'),button=document.createElement('button');
 const fmt=n=>n.toLocaleString('pl-PL');
 summary.textContent=view.records.length
  ?'Podróże szkolne: '+fmt(view.trips)+' / dobę (uczniowie: '+fmt(view.trips/2)+')'+(view.shared?' · wspólny generator RSPO '+view.sharedIds.join(', '):'')+(view.generatorIds?.length>1?' · wszystkie budynki szkoły':'')
  : view.generatorId!=null?'Brak potoków szkolnych w ostatnim zapisie. Wygeneruj podróże ponownie, jeśli dane są nieaktualne.':'Brak przypisanego generatora w ostatnim zapisie. Wygeneruj podróże ponownie.';
 button.type='button';button.textContent='Pokaż potoki szkoły';button.disabled=!view.records.length;
 button.onclick=()=>{
  // Always display the full day, including single-pupil flows, by generator ID.
  // Never include pupils or other trips destined for nearby buildings.
  manualFocus=key(view.position||position);manualPoiFocus=new Set(view.generatorIds||[String(view.generatorId)]);
  filter.value='school';allDay.checked=true;bounds=null;outline.clearLayers();
  clearManualFocus.hidden=false;draw();map.closePopup();
 };
 section.append(summary,button);return section;
}
function renderSioSchools(){
 sioLayer.clearLayers();
 const report=demandGenerationParameters?.gusSchoolCalibration?.registry;
 const sites=gusSchoolModel.mapSchools({registry:sioRegistry,report,diagnostics:poiDiagnostics,inScope:r=>['0219','0221','0265'].includes(String(r.municipality).slice(0,4))&&!schoolCatchments.isClosedSchool(r,r.municipality)});
 for(const site of sites){
  const p=site.position,records=site.records,allMatched=records.every(r=>r.matched),anyUnmatched=records.some(r=>r.reason);
  const marker=L.circleMarker(p,{pane:'sioSchools',renderer:sioRenderer,className:'sio-school-hit-target',bubblingMouseEvents:false,radius:8,color:allMatched?'#1d4ed8':anyUnmatched?'#b45309':'#6d28d9',fillColor:allMatched?'#60a5fa':anyUnmatched?'#fbbf24':'#c4b5fd',fillOpacity:.9,weight:2}).addTo(sioLayer);
  const tooltip=document.createElement('span');tooltip.textContent=records.map(r=>r.name).join(' / ');marker.bindTooltip(tooltip,{direction:'top'});
  marker.bindPopup(()=>{
   const box=document.createElement('div'),ids=new Set();
   for(const r of records){
    const title=document.createElement('strong');title.textContent=r.name;box.append(title);
    const detail=document.createElement('div');detail.textContent=[r.locality,r.street,r.house].filter(Boolean).join(' ')+' · RSPO '+r.id+' · '+r.students+' uczniów (SIO)';box.append(detail);
    const state=document.createElement('div');const stale=demandGenerationParameters?.gusSchoolRegistryVersion!==gusSchoolModel.VERSION;state.textContent=stale?'Zapis potoków ze starszego modelu szkół – wygeneruj podróże ponownie':r.matched?'Uwzględniono w ostatnim przeliczeniu':r.reason?'Nie dopasowano: '+r.reason:'Brak potwierdzenia w ostatnim przeliczeniu';box.append(state,sioSchoolFlowPreview(r,p),document.createElement('hr'));
    if(canEdit&&/^\d+$/.test(r.id)&&window.designerStudentOriginEditor){
     const count=document.createElement('input');count.type='number';count.value=String(r.students);
     const d=r.generatorId&&poiDiagnostics[r.generatorId],single=d?.rspoIds?.length===1;
     const legacy=single?(d.regions||[]).map(o=>({lat:Number(o.lat),lon:Number(o.lon),radius:Number(o.radius),count:Number(o.count)})):[];
     let draft=(sioOrigins[r.id]??legacy).map(o=>({...o}));
     const edit=window.designerStudentOriginEditor(draft,p,count,v=>{draft=v;save.disabled=false});
     const save=document.createElement('button'),msg=document.createElement('p');save.type='button';save.textContent='Zapisz rejony SIO';save.disabled=true;
     save.onclick=async()=>{if(demandGenerating||generate.disabled||recalcFreq.disabled){msg.textContent='Zakończ obliczenia.';return;}if(!stateLoaded.settings){msg.textContent='Brak wczytanych ustawień.';return;}const normalized=gusSchoolModel.normalizeOrigins({[r.id]:draft});if(!Object.hasOwn(normalized,r.id)||draft.reduce((n,o)=>n+o.count,0)>r.students){msg.textContent='Sprawdź liczbę i parametry rejonów.';return;}save.disabled=true;try{const task=settingsQueue.then(async()=>{const next={...sioOrigins,[r.id]:normalized[r.id]};await writeState('settings',{...settingsPayload(),sioOrigins:next});sioOrigins=next;});settingsQueue=task.catch(()=>{});await task;msg.textContent='Zapisano rejony RSPO. Wygeneruj ponownie podróże.';}catch(e){msg.textContent='Nie zapisano: '+e.message;save.disabled=false;}};
     if(d?.rspoIds?.length>1&&!Object.hasOwn(sioOrigins,r.id)){const note=document.createElement('small');note.textContent='Rejony RSPO zastąpią dotychczasowe wspólne rejony generatora. Zdefiniuj rejony osobno dla każdej szkoły zespołu.';box.append(note);}box.append(edit,save,msg);
     if(r.generatorId){const osm=document.createElement('button');osm.type='button';osm.textContent='Edytuj dane OSM / pracowników';osm.onclick=()=>{if(!window.designerOpenWorkplace?.(r.generatorId))msg.textContent='Brak edytowalnego obiektu OSM; użyj rejonów SIO.';};box.append(osm);}
    }
    if(r.matched&&r.generatorId!=null)ids.add(r.generatorId);
   }
   for(const id of ids){
    const d=poiDiagnostics[id];if(!d||!window.designerPoiStats)continue;
    const f={id,geometry:{type:'Point',coordinates:[d.position[1],d.position[0]]},properties:{categories:['school'],tags:{name:d.name}}};
    box.append(window.designerPoiStats(f,{hidePreview:true}));
   }
   return box;
  });
 }
 sioMapStatus.textContent='SIO na mapie: '+sites.length+' lokalizacji · '+sites.reduce((n,s)=>n+s.records.length,0)+' wpisów'+(sioRegistryError?' · '+'Nie odczytano bieżącego wykazu: '+sioRegistryError:'');
}
async function refreshSioSchools(){
 try{const response=await fetch('/api/gus-commuting.php?kind=school',{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(data.available===false)throw Error('brak importu');if(!gusSchoolModel.valid(data))throw Error('nieprawidłowy wykaz');sioRegistry=data.schools||[];sioRegistryError=null;}catch(e){sioRegistryError=e.message;}
 renderSioSchools();
}
const manualButton=make('button','Dodaj generator ruchu'),manualInfo=make('p');let manualPicking=false,manualFocus=null,manualPoiFocus=null;const clearManualFocus=make('button','Zakończ podgląd potoków obiektu');clearManualFocus.hidden=true;clearManualFocus.onclick=()=>{manualFocus=null;manualPoiFocus=null;clearManualFocus.hidden=true;draw()};
async function manualRequest(data){const auth=await fetch('/session-status.php').then(r=>r.json());if(!auth.logged_in)throw Error('Zaloguj się do Phototrans.eu');const r=await fetch('/api/manual-generators.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':auth.csrf},body:JSON.stringify(data)});const v=await r.json();if(!r.ok)throw Error(v.error||'Błąd zapisu');renderManual(v);window.designerWorkDemandChanged?.();manualInfo.textContent='Zapisano. Wygeneruj ponownie potoki podróży.'}
function editManual(g){if(!canEdit)return;const d=document.createElement('dialog');const form=document.createElement('form');d.append(form);const field=(label,value,type='text')=>{const l=document.createElement('label');l.style.display='block';l.textContent=label+' ';const i=document.createElement('input');i.type=type;i.value=value;i.required=true;if(type==='number'){i.min=0;i.max=100000;i.step=1}l.append(i);form.append(l);return i};const name=field('Nazwa',g.name||''),kind=document.createElement('select');for(const [v,t] of Object.entries({children_home:'Dom dziecka',care_home:'Dom pomocy społecznej',boarding:'Internat / bursa',care:'Placówka opiekuńcza',other:'Inny obiekt',factory:'Fabryka',housing:'Osiedle mieszkaniowe',office:'Biurowiec',mall:'Centrum handlowe',school:'Szkoła',kindergarten:'Przedszkole',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura'})){const o=document.createElement('option');o.value=v;o.textContent=t;kind.append(o)}kind.value=g.kind||'children_home';form.append(kind);const planned=document.createElement('input'),enabled=document.createElement('input');for(const [input,label,value] of [[planned,'Obiekt planowany',g.planned===true],[enabled,'Uwzględnij w symulacji',g.enabled!==false]]){input.type='checkbox';input.checked=value;const row=document.createElement('label');row.style.display='block';row.append(input,' '+label);form.append(row)}const residents=field('Mieszkańcy (dodatkowi względem modelu)',g.residents??0,'number'),employees=field('Pracownicy (dodatkowi względem modelu)',g.employees??0,'number'),shifts=field('Początki zmian',g.shifts?.join(', ')||'06:00, 14:00, 22:00');const shiftWorkers=field('Pracownicy na zmianę (puste = równo)',g.shiftWorkers?.join(', ')||'');shiftWorkers.required=false;const transitShare=field('Udział KZ (%) – puste = automatyczny',g.transitShare??'','number');transitShare.required=false;transitShare.max=100;transitShare.step='any';const students=field('Uczniowie',g.students??0,'number'),children=field('Dzieci w przedszkolu',g.children??0,'number');children.required=false;children.placeholder='Automatycznie';if(g.children==null)children.value='';const originBox=document.createElement('label');originBox.style.display='block';originBox.textContent='Rejony dzieci / uczniów (szerokość, długość, promień km, liczba; jeden wiersz na rejon)';const originInput=document.createElement('textarea');originInput.rows=4;originInput.value=(g.kind==='kindergarten'?g.childOrigins||[]:g.studentOrigins||[]).map(o=>[o.lat,o.lon,o.radius,o.count].join(', ')).join('\n');originBox.append(originInput);form.append(originBox);const schoolFields=()=>{students.parentElement.hidden=kind.value!=='school';children.parentElement.hidden=kind.value!=='kindergarten';originBox.hidden=!['school','kindergarten'].includes(kind.value)};kind.addEventListener('change',schoolFields);schoolFields();const save=document.createElement('button');save.textContent='Zapisz';form.append(save);const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Anuluj';cancel.onclick=()=>d.close();form.append(cancel);if(g.id){const del=document.createElement('button');del.type='button';del.textContent='Usuń';del.onclick=async()=>{if(!confirm('Usunąć generator?'))return;try{await manualRequest({id:g.id,delete:true});d.close()}catch(e){alert(e.message)}};form.append(del)}form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const regions=['school','kindergarten'].includes(kind.value)?originInput.value.split('\n').filter(x=>x.trim()).map(x=>{const a=x.split(',').map(Number);if(a.length!==4||a.some(v=>!Number.isFinite(v)))throw Error('Podaj cztery liczby dla każdego rejonu');return {lat:a[0],lon:a[1],radius:a[2],count:a[3]}}):[];await manualRequest({...g,name:name.value,kind:kind.value,planned:planned.checked,enabled:enabled.checked,residents:Number(residents.value),employees:Number(employees.value),students:kind.value==='school'?Number(students.value):0,studentOrigins:kind.value==='school'?regions:[],children:kind.value==='kindergarten'&&children.value!==''?Number(children.value):null,childOrigins:kind.value==='kindergarten'?regions:[],...workDemandModel.parseConfig(shifts.value,shiftWorkers.value,transitShare.value,Number(employees.value))});d.close()}catch(e){alert(e.message)}finally{save.disabled=false}};d.onclose=()=>d.remove();document.body.append(d);d.showModal()}
// Transport plan PDF uses saved demand, directional result and report
// helpers. Only road-map projection is calculated; no reassignment or MILP.
function bookNetworkParameters(){
 return [
 ['Model częstotliwości',balanceMode.selectedOptions[0]?.textContent||balanceMode.value],
 ['Docelowy średni udział KZ poza dojazdami kolejowymi (%)',Number(modeShare.value)],['Zasięg oddziaływania stacji kolejowej (km)',Number(inputs.railDistance.value)],['Udział zależny od gęstości',dynamicShare.checked?'Tak':'Nie'],['Wagi grup podróżnych',JSON.stringify(travellerWeights())],['Szacowany skład grup',JSON.stringify(travellerComposition())],
 ['Docelowe napełnienie (%)',Number(occupancy.value)],['Waga kosztu taboru',Number(fleetCost.value)],
 ['Krzywa atrakcyjności dojścia (m : %)',walkingAccessModel().points.map(p=>p.join(':')).join(', ')],
 ['Waga dojścia w wyborze połączenia',walkingChoiceWeight()],['Maksymalny czas podróży pieszej zamiast autobusu (min)',directWalkMinutes()],['Dane wysokościowe NMT',walkingElevationVersion||'brak wersji'],
 ['Min. / preferowana / maks. długość linii (km)',[minKm.value,preferredKm.value,maxKm.value].join(' / ')],
 ['Zasięg planowania przystanków min/max (m)',minAccess.value+' / '+access.value],
 ['Skala gęstości',densityScale.value],['Min. mieszkańców obszaru',threshold.value],
 ['Prędkość eksploatacyjna / czas postoju','25 km/h / 10 min na obieg'],
 ['Dopuszczalna utrata podróży (%)',tolerance.value],
 ['Dojazd pieszy i przesiadki','Graf pieszy, gdy dostępny; wspólne relacje dzielone między linie']
 ];
}
exportFacebook.onclick=async()=>{
 if(generate.disabled||optimizingAll||activeEditor||recalcAssigning){alert('Zakończ trwające obliczenia lub edycję trasy.');return}
 exportFacebook.disabled=true;const wasDisabled=generate.disabled;generate.disabled=true;
 try{
  const snapshot=lines.slice(),saved=latestReport,missed=missedPayload();
  if(!facebookExport.sameReport(saved,networkReport(snapshot))||!missed||missed.stale)throw Error('Brak aktualnego przypisania. Przelicz sieć przed eksportem.');
  status.textContent='Eksport na Facebooka · wczytywanie mapy…';
  let features=[],topography=[];try{features=await cachedNetworkFeatures()}catch(e){console.warn('PNG – brak podkładu OSM',e)}
  try{const r=await fetch('/api/walbrzych-topography.php');if(r.ok)topography=(await r.json()).features||[]}catch{}
  const graphics=facebookExport.build({lines:snapshot,report:saved,features,topography},networkSvg.bookMap);
  await facebookExport.preview(graphics);status.textContent='Eksport na Facebooka zakończony.';
 }catch(e){status.textContent='Eksport na Facebooka: '+e.message;alert(status.textContent)}
 finally{generate.disabled=wasDisabled;exportFacebook.disabled=false}
};
exportBook.onclick=async()=>{
 if(!lines.length){alert('Brak linii do eksportu.');return}
 if(generate.disabled||optimizingAll||activeEditor||demandRestorePending){alert('Najpierw zakończ obliczenia lub edycję i wczytywanie danych.');return}
 const tab=window.open('','_blank');if(!tab){alert('Zezwól na otwieranie nowego okna, aby utworzyć książkę.');return}
 tab.document.title='Plan transportowy · przygotowywanie';
 tab.document.body.textContent='Przygotowywanie książki A4…';
 exportBook.disabled=true;const wasDisabled=generate.disabled;generate.disabled=true;
 const warnings=[],progress=async(label)=>{status.textContent='Eksport PDF · '+label;if(!tab.closed)tab.document.body.textContent='Eksport planu transportowego: '+label;await new Promise(r=>setTimeout(r,25));if(tab.closed)throw Error('Zamknięto podgląd książki')};
 try{
  await progress('zbieranie zapisanych wyników');
  synchronizeStops(lines);
  const original=lines.slice(),snapshot=original.map(l=>({...l,stops:lineStops(l).slice(),stopNames:{...l.stopNames},directionStopNames:{...l.directionStopNames},diag:l.diag||lineDiagnostics.get(l)}));
  const report=networkReport(snapshot),missed=missedPayload(),sameReport=latestReport?.rows?.length===report.rows.length&&report.rows.every(r=>latestReport.rows.some(v=>String(v.name)===String(r.name)&&v.km===r.km&&v.interval===r.interval&&v.type===r.type&&v.boarding===r.boarding&&JSON.stringify(v.servicePlan??null)===JSON.stringify(r.servicePlan??null)));
  const currentParams=bookNetworkParameters(),historical=sameReport&&!missed?.stale&&Array.isArray(latestReport?.parameters)?latestReport.parameters:null;
  const parameters=[...Object.entries(fields).map(([k,[name]])=>[name,demandGenerationParameters?.[k]??inputs[k].value]),...(historical||currentParams)];
  const parametersNote=(demandGenerationParameters?'Parametry generowania popytu z ostatniej zapisanej symulacji. ':'Starszy zapis: parametry popytu to obecne nastawy; nie zachowano historycznego zestawu. ')+(historical?'Parametry obliczeń z ostatniego przypisania.':'Parametry sieci to obecne nastawy; starszy raport nie zawierał potwierdzonego zestawu historycznego.');
  if(missed?.stale)warnings.push('Zmieniła się sieć lub parametry przypisania. Napełnienia przedstawiają zapisane wyniki linii, nie potwierdzono ich aktualności; przelicz sieć przed wdrożeniem.');
  if(snapshot.some(l=>l.dailyBoardings==null))warnings.push('Nie wszystkie linie mają zapisane wyniki przypisania; braki pokazano jako —.');
  let features=[],topography=[];
  try{features=await cachedNetworkFeatures()}catch(e){warnings.push('Nie wczytano podkładu OSM: '+e.message)}
  try{const r=await fetch('/api/walbrzych-topography.php');if(r.ok)topography=(await r.json()).features||[]}catch{}
  if(!topography.length)warnings.push('Brak dodatkowego podkładu topograficznego; użyto dostępnych danych OSM.');
  if(features.length)try{await nameNetworkStops(snapshot)}catch(e){warnings.push('Nie uzupełniono wszystkich nazw przystanków: '+e.message)}
  synchronizeStops(snapshot);
  await progress('generatory ruchu i osiedla');
  let settlements=[];
  try{if(residentialHubs.length)settlements=(await settlementPopulationReport()).rows}catch(e){warnings.push('Nie wczytano raportu osiedli: '+e.message)}
  const poiById=new Map(),diagById=poiDiagnostics||{};
  for(const f of features){const name=f.properties?.tags?.name||f.properties?.name;if(name&&f.id!=null)poiById.set(String(f.id),{name,p:center(f)})}
  for(const [id,d] of Object.entries(diagById)){const old=poiById.get(id);if(d.name||old)poiById.set(id,{name:d.name||old.name,p:d.position||old.p})}
  const share=transitShareModel(),generators=new Map(),allFlows=flows,totalTrips=allFlows.reduce((n,f)=>n+Number(f.n||0),0),pairFlows=new Map();
  let potentialTrips=allFlows.length?0:null;
  for(const f of allFlows){
   const n=Number(f.n)||0,potential=n*share(f);potentialTrips+=potential;
   // Aggregate all hours/purposes by unordered road relation before projection.
   if(potential>0){const ka=key(f.a),kb=key(f.b),k=ka<kb?ka+'|'+kb:kb+'|'+ka;const v=pairFlows.get(k)||{a:f.a,b:f.b,n:0};v.n+=potential;pairFlows.set(k,v)}
   if(f.poiId==null)continue;const id=String(f.poiId),poi=poiById.get(id),d=diagById[id],gk=id+'|'+f.kind;
   const v=generators.get(gk)||{name:poi?.name||id,p:poi?.p||d?.position||null,kind:transportBook.purpose[f.kind]||f.kind,rawKind:f.kind,people:f.kind==='work'?d?.workersDeclared:f.kind==='school'?d?.studentsDeclared:f.kind==='kindergarten'?d?.childrenDeclared:null,trips:0,potential:0};
   v.trips+=n;v.potential+=potential;generators.set(gk,v);
  }
  const gen=[...generators.values()],byCell=new Map();
  for(const v of gen)if(v.p){const k=key(v.p)+'|'+v.rawKind,items=byCell.get(k)||new Set();items.add(v.name);byCell.set(k,items)}
  const cellLabel=(k,kind)=>{const a=byCell.get(k+'|'+kind);return a?.size?[...a].join(' / '):k};
  await progress('karty linii i profile obciążenia');
  const bookLines=snapshot.map(l=>{
   const d=l.diag||{},hours=Array.isArray(d.hours)?d.hours:Array.isArray(l.hourly)?l.hourly.map(v=>[v,null]):[],capacity=fleetTypes[l.vehicleType]?.capacity??null;
   const limits=servicePeriodModel.limits(l),tacts=Array.from({length:24},(_,h)=>servicePeriodModel.at(l,h));
   const occ=Number((historical||currentParams).find(r=>r[0]==='Docelowe napełnienie (%)')?.[1]??occupancy.value);const hourCap=capacity==null?[]:tacts.map((v,h)=>servicePeriodModel.capacity(l,h,capacity*occ/100));
   const hourCaps=tacts.map((v,h)=>[0,1].map(d=>servicePeriodModel.capacity(l,h,(capacity||0)*occ/100,d)));
   let util=null,noCapacity=false;
   for(let h=0;h<24;h++)for(let d=0;d<2;d++){const n=hours[h]?.[d];if(n==null||capacity==null)continue;const c=servicePeriodModel.capacity(l,h,capacity,d);if(c>0)util=Math.max(util??0,n/c*100);else if(n>0)noCapacity=true}
   const reportDirections=simulationReports.rptDirectionData(l);if(!reportDirections.length){const indices=lineStops(l);reportDirections.push({dir:0,path:l.path,label:stopRelation(l),stops:indices.map((i,n)=>({n:n+1,p:l.path[i],name:l.stopNames?.[i]||'Przystanek '+l.path[i].map(v=>v.toFixed(5)).join(', '),counts:null})),hasGeometry:false})}const paths=reportDirections.map(dr=>{
    let peakHour=null,peak=-Infinity,profile=null;
    for(let h=0;h<24;h++){const rows=simulationReports.rptSegmentLoads(l,dr,h);if(!rows?.length)continue;const n=rows.reduce((m,r)=>Math.max(m,r.n),0);if(n>peak){peak=n;peakHour=h;profile=rows.map(r=>({n:r.n}))}}
    return {dir:dr.dir,label:dr.label,path:dr.path,stops:dr.stops.map(s=>({n:s.n,p:s.p,name:s.name,counts:s.counts})),peakHour,profile};
   });
   // Work cells are reported separately from other purposes so saved OD rows
   // do not double count workplace boardings.
   const cells=new Map();for(const v of d.jobs||[]){const names=byCell.get(v.k+'|work');if(names?.size)cells.set(v.k+'|work',{name:cellLabel(v.k,'work'),n:v.n})}
   for(const v of d.od||[]){if(v.kind==='work')continue;for(const k of new Set([key(v.a),key(v.b)])){const names=byCell.get(k+'|'+v.kind);if(!names?.size)continue;const id=k+'|'+v.kind,row=cells.get(id)||{name:cellLabel(k,v.kind),n:0};row.n+=Number(v.n)||0;cells.set(id,row)}}
   const sorted=[...cells.values()].sort((a,b)=>b.n-a.n);
   if(!sorted.length&&d.jobs?.length)for(const v of d.jobs.slice(0,5))sorted.push({name:'Komórka '+v.k,n:v.n});
   const dirs=l.circular||l.oneWay?1:2,variants=currentDirections(l),length=variants?.length===dirs&&variants.every(v=>Number.isFinite(v?.km))?variants.reduce((z,v)=>z+v.km,0):l.km*dirs;
   return {name:l.name,color:l.color,relation:stopRelation(l),km:l.km,boarding:l.dailyBoardings??null,peak:l.peak??null,frequency:servicePeriodModel.label(l),vehicle:fleetTypes[l.vehicleType]?.label||'Nieokreślony',buses:fleetCount(l),hours,tacts,hourCap,hourCaps,sparse:servicePeriodModel.sparse(l.servicePlan),departureLabel:servicePeriodModel.departureLabel(l),departures:l.servicePlan?.departures,legacy:!servicePeriodModel.valid(l.servicePlan),minTact:limits.min,maxTact:limits.max,util,noCapacity,directions:paths,purposes:Object.entries(d.purposes||{}).sort((a,b)=>b[1]-a[1]),generators:sorted,work:transportBook.work(l,servicePeriodModel,length,dirs,variants?.map(v=>v?.km))};
  });
  report.totals.overloaded=bookLines.filter(l=>l.noCapacity||l.hours.some((a,h)=>l.hourCap[h]!=null&&a?.some((n,d)=>n!=null&&n>(l.hourCaps[h]?.[d]??l.hourCap[h])+1e-5))).length;
  const hot=reportDecisionModel.hotspots(missed),coord=p=>p.map(x=>x.toFixed(4)).join(', '),gaps=hot?[...hot.access.slice(0,5).map(r=>({name:coord(r.p),n:r.n,reason:'Dojście do sieci (końce podróży)'})),...hot.connections.slice(0,5).map(r=>({name:coord(r.p)+' → '+coord(r.other),n:r.n,reason:'Brak połączenia'}))]:[];
  let roadSegments=[],roadMissed=null,roadMax=0,roadError=null;
  if(pairFlows.size&&features.length){
   await progress('mapa potencjalnych potoków po drogach (bez ponownego przypisania do linii)');
   try{
    roadGraph??=demandRoadGraph(features);
    const projected=roadGraph.assign([...pairFlows.values()]);roadMissed=projected.missed;
    roadMax=projected.segments.reduce((m,v)=>Math.max(m,v.n),0);
    roadSegments=projected.segments.filter(v=>v.n>=10);
   }catch(e){roadError='Nie udało się dociągnąć potoków do grafu drogowego: '+e.message}
  }else roadError='Brak wczytanych podróży lub danych dróg.';
  await progress('skład stron A4, atlas i bilans pracy przewozowej');
  const result=transportBook.build({date:new Date().toISOString(),demandDate:poiCalculatedAt,assignmentDate:sameReport&&!missed?.stale?latestReport?.date:null,population:residentialHubs.length?residentialHubs.reduce((a,h)=>a+h.n,0):null,totalTrips:allFlows.length?totalTrips:null,potentialTrips,parameters,parametersNote,report,assignment:sameReport&&!missed?.stale?latestReport?.assignment:null,warnings,generators:gen,settlements,lines:bookLines,features,topography,classify:networkSvg.classify,roadSegments,roadMax,roadMissed,roadMinimum:10,roadError,gaps,unserved:missed&&!missed.stale?missed.flows.reduce((n,f)=>n+f.n,0):null},networkSvg.bookMap);
  if(tab.closed)throw Error('Zamknięto podgląd książki');
  tab.document.open();tab.document.write(result.html);tab.document.close();
  const print=tab.document.getElementById('print-book');print.onclick=async()=>{try{const dense=await transportBook.fitPages(tab.document);if(dense.length){tab.alert('Nie można czytelnie zmieścić zawartości stron '+dense.join(', ')+'. Zmniejsz zagęszczenie opracowania lub zgłoś te strony do poprawy.');return}tab.focus();tab.print()}catch(e){tab.alert('Nie udało się przygotować PDF: '+e.message)}};
  try{const dense=await transportBook.fitPages(tab.document);if(dense.length)warnings.push('Strony wymagające dodatkowej korekty: '+dense.join(', '))}catch(e){console.warn('Kontrola stron PDF',e)};
  status.textContent='Plan transportowy: '+result.pages+' stron A4 · '+result.atlasPages+' arkuszy. W podglądzie kliknij Zapisz PDF / Drukuj.';
 }catch(e){console.error(e);status.textContent='Błąd eksportu PDF: '+e.message;if(!tab.closed)tab.document.body.textContent=status.textContent}
 finally{generate.disabled=wasDisabled;exportBook.disabled=false;synchronizeStops(lines)}
};
function preschoolStats(box,id,p,d){
 if(d?.kind!=='kindergarten')return;
 const records=flows.filter(v=>v.kind==='kindergarten'&&String(v.poiId)===String(id)),w=kindergartenDemandModel.stats(records,transitShareModel()),fmt=n=>Math.round(n).toLocaleString('pl-PL'),heading=document.createElement('strong');heading.textContent='Dzieci z opiekunami – odrębne podróże';box.append(heading);
 const info=document.createElement('p');info.textContent='Liczba dzieci: '+d.childrenAssigned+' / '+(d.childrenDeclared??'automatycznie')+' · '+fmt(w.trips)+' podróży osób/dobę · potencjał KZ: '+fmt(w.potential)+' (przed stratami dojścia).';box.append(info);
 for(const h of w.hours){const row=document.createElement('div');row.textContent=String(h.hour).padStart(2,'0')+':00 – '+String(h.hour+1).padStart(2,'0')+':00 · '+(h.in?fmt(h.in)+' osób do przedszkola / KZ '+fmt(h.potentialIn):fmt(h.out)+' osób z przedszkola / KZ '+fmt(h.potentialOut));box.append(row)}
 const show=document.createElement('button');show.textContent='Pokaż potoki dzieci z opiekunami';show.disabled=!records.length;show.onclick=()=>{manualFocus=key(p);manualPoiFocus=String(id);clearManualFocus.hidden=false;bounds=null;outline.clearLayers();filter.value='kindergarten';allDay.checked=true;draw();map.closePopup()};box.append(show);
}

 // Building inspector: distinguish OD cells from actual generator IDs.
 window.designerBuildingPopupAllowed=()=>!activeEditor&&!manualPicking&&!['crosshair','wait'].includes(map.getContainer().style.cursor);
 window.designerCoverageBuildingActive=()=>map.hasLayer(gapLayer)&&!!coverageResults;
 window.designerCoverageBuildingAccess=id=>{if(!window.designerCoverageBuildingActive()||id==null)return null;const b=coverageResults.buildings.find(b=>String(b.f.id)===String(id));return b?coverageResults.scores.get(b.f)??null:null};
 function focusObjectFlows(p,ids=null,kind='all'){
 manualFocus=key(p);manualPoiFocus=ids;clearManualFocus.hidden=false;bounds=null;outline.clearLayers();filter.value=kind;allDay.checked=true;direction.value='both';map.closePopup();draw();
}
function drawObjectRelations(records){
 const pairs=new Map();for(const f of records){const a=f.a.join(','),b=f.b.join(','),k=(a<b?a+'|'+b:b+'|'+a);const v=pairs.get(k)||{a:f.a,b:f.b,n:0};v.n+=Number(f.n)||0;pairs.set(k,v)}
 for(const f of pairs.values()){if(!f.n)continue;const options={renderer:objectFlowRenderer,pane:'objectFlows',color:'#dc2626',opacity:.9,weight:Math.max(3,Math.min(12,2+Math.sqrt(f.n)/4)),interactive:false};if(f.a[0]===f.b[0]&&f.a[1]===f.b[1])L.circleMarker(f.a,{...options,radius:5,fillOpacity:.6}).addTo(layer);else L.polyline([f.a,f.b],options).addTo(layer)}
}
const objectPurposeLabels={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura',education:'Studia'};
const objectFmt=n=>Number(n).toLocaleString('pl-PL',{maximumFractionDigits:1});
function objectFlowIds(id,office=null,shop=null){
 const ids=buildingDemandModel.generatorIds(id,poiDiagnostics);for(const target of [office,shop])if(target){for(const alias of [target.id,...(target.aliases||[])])if(alias!=null)ids.add(String(alias))}return ids;
}
window.designerHasGenerator=id=>!!poiDiagnostics[id]||flows.some(f=>f.poiId!=null&&String(f.poiId)===String(id));
function objectFlowTable(rows,host,p,ids,trips,hidePreview=false){
 if(!trips){const note=document.createElement('p');note.textContent=flows.length?'Brak przypisanych podróży w ostatniej symulacji.':'Brak wczytanych potoków.';host.append(note);return}
 const table=document.createElement('table');table.style.cssText='font-size:12px;width:100%;border-collapse:collapse';const header=table.insertRow();
 for(const label of ['Cel','Przyjazdy / odjazdy','KZ do / z']){const th=document.createElement('th');th.textContent=label;header.append(th)}
 for(const [purpose,v] of [...rows].sort((a,b)=>(b[1].in+b[1].out)-(a[1].in+a[1].out))){
  const row=table.insertRow(),label=row.insertCell();if(ids&&!hidePreview){const b=document.createElement('button');b.type='button';b.textContent=objectPurposeLabels[purpose]||purpose;b.title='Pokaż potoki tego celu';b.onclick=()=>focusObjectFlows(p,ids,purpose);label.append(b)}else label.textContent=objectPurposeLabels[purpose]||purpose;
  row.insertCell().textContent=objectFmt(v.in)+' / '+objectFmt(v.out);row.insertCell().textContent=objectFmt(v.kzIn)+' / '+objectFmt(v.kzOut);
 }
 host.append(table);const note=document.createElement('small');note.textContent='Dzień roboczy · KZ: potencjał przed wyborem dojścia i przypisaniem do linii.';host.append(note);
 if(!hidePreview){const button=document.createElement('button');button.type='button';button.textContent=ids?'Pokaż potoki obiektu':'Pokaż potoki okolicy';button.onclick=()=>focusObjectFlows(p,ids);host.append(document.createElement('br'),button)}
}
window.designerBuildingStats=function(f,{access=null,position=null,includeGenerator=true}={}){
 const box=document.createElement('div'),p=center(f)||position;if(!p)return box;const k=key(p),append=(tag,label,parent=box)=>{const el=document.createElement(tag);el.textContent=label;parent.append(el);return el};
 if(access!==null)append('p','Atrakcyjność dojścia do przystanku: '+objectFmt(100*access)+'%');
 const residents=f.properties?.residents??window.designerBuildingPopulation?.(f.id);if(residents!=null)append('p','Mieszkańcy budynku: '+objectFmt(residents));
 if(!flows.length){append('p','Brak wczytanych potoków. Wygeneruj podróże.');return box}
 const ids=objectFlowIds(f.id),summary=buildingDemandModel.summarize(flows,{cell:k,ids,key,share:transitShareModel(),diagnostics:poiDiagnostics});
 if(includeGenerator&&summary.generatorTrips)objectFlowTable(summary.generator,box,p,ids,summary.generatorTrips);
 const details=document.createElement('details'),head=document.createElement('summary');head.textContent='Potoki okolicy – komórka 100 × 100 m (nie tego obiektu)';details.append(head);box.append(details);
 const hub=residentialHubs.find(h=>h.k===k||key(h.p)===k);append('p',objectFmt(hub?.n||0)+' mieszkańców w komórce w ostatniej symulacji. Poniższe podróże dotyczą wszystkich mieszkańców i celów w komórce, a nie tego budynku.',details);
 objectFlowTable(summary.local,details,p,null,summary.localTrips);
 return box;
};
function officeVisitEditor(t,records,d){
 const box=document.createElement('section'),title=document.createElement('strong'),meta=document.createElement('p'),label=document.createElement('label'),count=document.createElement('input'),status=document.createElement('p'),save=document.createElement('button');
 title.textContent=t.label;const service=officeAdminModel.service(t);meta.textContent=officeAdminModel.describe(service)+' · zasięg bazowy × '+t.rangeFactor;
 const trips=records.reduce((n,f)=>n+Number(f.n),0),current=publicOfficeModel.overrideFor(t,officeOverrides);
 label.textContent='Interesanci / dzień roboczy (wizyty; powrót jest liczony osobno)';count.type='number';count.min=0;count.max=1000000;count.step=1;count.placeholder='Automatycznie';count.value=current??'';count.disabled=!canEdit;label.append(document.createElement('br'),count);
 const summary=document.createElement('p');summary.textContent='Ostatnie potoki: '+objectFmt(trips/2)+' wizyt · '+objectFmt(trips)+' podróży'+(d?.officeUnassigned?' · nieprzypisane wizyty: '+objectFmt(d.officeUnassigned):'');
 const note=document.createElement('small');note.textContent='Puste pole = model automatyczny, 0 = brak wizyt. Korekta zastępuje estymację tego urzędu, nie zmienia zatrudnienia.';
 box.append(title,meta,summary,label,note);save.type='button';save.textContent='Zapisz liczbę interesantów';
 if(canEdit)box.append(document.createElement('br'),save,status);
 if((current!==null||d?.officeDeclared!=null)&&d?.officeDeclared!==current)status.textContent='Korekta oczekuje na ponowne wygenerowanie podróży.';
 save.onclick=async()=>{if(!canEdit||!stateLoaded.settings||demandGenerating||generate.disabled||recalcFreq.disabled){status.textContent='Poczekaj na wczytanie ustawień lub zakończenie obliczeń.';return}
  const n=count.value===''?null:Number(count.value);if(n!==null&&(!count.checkValidity()||!Number.isInteger(n)||n<0||n>1000000)){status.textContent='Podaj całkowitą liczbę wizyt od 0 do 1 000 000.';return}
  save.disabled=true;try{const task=settingsQueue.then(async()=>{const next={...officeOverrides};for(const id of [String(t.id),...(t.aliases||[])])delete next[id];if(n!==null)next[String(t.id)]=n;const clean=publicOfficeModel.normalizeOverrides(next);await writeState('settings',{...settingsPayload(),officeOverrides:clean});officeOverrides=clean;});settingsQueue=task.catch(()=>{});await task;status.textContent='Zapisano. Wygeneruj ponownie podróże.';officeStatus.textContent='Zmieniono liczbę wizyt w urzędach. Wygeneruj ponownie podróże.'}catch(e){status.textContent='Nie zapisano: '+e.message}finally{save.disabled=false}
 };
 return box;
}
function retailUiTarget(f){
 if(!retailDemandModel.isShop(f)&&!poiDiagnostics[f.id]?.shopModel)return null;
 const sig=JSON.stringify([inputs.mallDistance.value,shopOverrides]);
 if(retailFeatures){
  if(retailUiCache?.features!==retailFeatures||retailUiCache.signature!==sig){const byId=new Map();for(const t of retailDemandModel.targets(retailFeatures,{center,footprintIndex:buildingDemandModel.footprintIndex,overrides:shopOverrides,maxRange:Number(inputs.mallDistance.value)}))for(const id of [t.id,...t.aliases])byId.set(id,t);retailUiCache={features:retailFeatures,signature:sig,byId}}
  const hit=retailUiCache.byId.get(String(f.id));if(hit)return hit
 }
 return retailDemandModel.targets([f],{center,footprintIndex:buildingDemandModel.footprintIndex,overrides:shopOverrides,maxRange:Number(inputs.mallDistance.value)})[0]||poiDiagnostics[f.id]?.shopModel||null;
}
function shopVisitEditor(t,records,d){
 const box=document.createElement('section'),title=document.createElement('strong'),meta=document.createElement('p'),summary=document.createElement('p'),note=document.createElement('small'),save=document.createElement('button'),status=document.createElement('p');
 const current=retailDemandModel.overrideFor(t,shopOverrides),trips=records.reduce((n,f)=>n+Number(f.n),0);
 title.textContent=t.mall?'Galeria handlowa – model powierzchniowy':t.taggedMall?'Obiekt handlowy – model powierzchniowy':'Sklep – model powierzchniowy';
 meta.textContent='Powierzchnia: '+objectFmt(t.grossArea)+' m² ('+t.areaSource+') · powierzchnia uwzględniona: '+objectFmt(t.area)+' m² · waga '+objectFmt(t.weight)+' · zasięg '+objectFmt(t.range)+' km.';
 summary.textContent='Ostatnie potoki zakupowe: '+objectFmt(trips/2)+' wizyt/dobę · '+objectFmt(trips)+' podróży'+(d?.shopUnassigned?' · nieprzypisane: '+objectFmt(d.shopUnassigned):'');
 box.append(title,meta,summary);
 if(t.children.length){const p=document.createElement('p');p.textContent='Wewnątrz: '+t.children.length+' odrębnych sklepów. Ich powierzchnia nie jest doliczana drugi raz; ten obiekt reprezentuje tylko pozostałą powierzchnię.'+(t.areaConflict?' Uwaga: suma zadeklarowanych powierzchni sklepów przewyższa powierzchnię budynku.':'');box.append(p)}
 if(t.parentId){const p=document.createElement('small');p.textContent='Sklep wewnątrz obiektu '+t.parentId+'. Jego powierzchnia została wydzielona z powierzchni budynku.';box.append(p)}
 const inputs={};for(const [k,labelText,placeholder] of [['area','Ręczna powierzchnia handlowa (m²)','Automatycznie'],['visits','Klienci / dzień roboczy (wizyty)','Automatycznie']]){
  const label=document.createElement('label'),i=document.createElement('input');label.textContent=labelText;i.type='number';i.min=0;i.max=1000000;i.step=1;i.value=current[k]??'';i.placeholder=placeholder;i.disabled=!canEdit;label.append(document.createElement('br'),i);box.append(label);inputs[k]=i;
 }
 note.textContent='Puste pole = automatycznie. Liczba klientów zastępuje estymację (0 = brak wizyt); powierzchnia wpływa na atrakcyjność i zasięg. Personel pozostaje osobnym generatorem.';box.append(note);
 save.type='button';save.textContent='Zapisz korektę sklepu';if(canEdit)box.append(document.createElement('br'),save,status);
 if(flows.length&&(!d?.shopModel||d.shopModel.area!==t.area||d.shopDeclared!==t.declared))status.textContent='Potoki pochodzą ze starszych parametrów. Wygeneruj ponownie podróże.';
 save.onclick=async()=>{
  if(!canEdit||!stateLoaded.settings||demandGenerating||generate.disabled||recalcFreq.disabled){status.textContent='Poczekaj na wczytanie ustawień lub zakończenie obliczeń.';return}
  const value={};for(const [k,i] of Object.entries(inputs))if(i.value!==''){const n=Number(i.value);if(!i.checkValidity()||!Number.isInteger(n)||n<0||n>1000000){status.textContent='Podaj poprawną liczbę całkowitą.';return}value[k]=n}
  save.disabled=true;try{const task=settingsQueue.then(async()=>{const next={...shopOverrides};for(const id of [t.id,...t.aliases])delete next[id];if(Object.keys(value).length)next[t.id]=value;const clean=retailDemandModel.normalize(next);await writeState('settings',{...settingsPayload(),shopOverrides:clean});shopOverrides=clean;retailUiCache=null});settingsQueue=task.catch(()=>{});await task;status.textContent='Zapisano. Wygeneruj ponownie podróże.'}catch(e){status.textContent='Nie zapisano: '+e.message}finally{save.disabled=false}
 };
 return box;
}
window.designerPoiStats=function(f,{hidePreview=false}={}){
 const box=document.createElement('div'),p=center(f);if(!p)return box;const cats=f.properties?.categories||[],officeInfo=publicOfficeModel.classify(f),office=window.designerOfficeTarget?.(f.id)||(officeInfo&&f.id!=null?{...officeInfo,id:f.id,p,name:f.properties?.tags?.name||f.properties?.name||String(f.id),aliases:[]}:null);
 const shop=retailUiTarget(f),ids=objectFlowIds(f.id,office,shop),records=flows.filter(v=>v.poiId!=null&&ids.has(String(v.poiId))),canonical=poiDiagnostics[f.id]?String(f.id):[...ids].find(id=>poiDiagnostics[id])??String(f.id),d=poiDiagnostics[canonical],at=d?.position||p;
 if(poiCalculatedAt){const note=document.createElement('small');note.textContent='Ostatnia generacja: '+new Date(poiCalculatedAt).toLocaleString('pl-PL');box.append(note)}
 if(office)box.append(officeVisitEditor(office,records.filter(v=>v.kind==='office'),poiDiagnostics[office.id]||d));
 if(shop)box.append(shopVisitEditor(shop,records.filter(v=>v.kind==='shop'),poiDiagnostics[shop.id]||d));
 const summary=buildingDemandModel.summarize(records,{cell:key(at),ids,key,share:transitShareModel(),diagnostics:poiDiagnostics});
 objectFlowTable(summary.generator,box,at,ids,summary.generatorTrips,hidePreview);
 if(d?.workersDeclared!=null){
  const section=document.createElement('div'),heading=document.createElement('strong');heading.textContent='Dojazdy pracowników – model';section.append(heading);
  const w=workDemandModel.stats(records.filter(v=>v.kind==='work'),transitShareModel(),poiDiagnostics),fmt=v=>Math.round(v).toLocaleString('pl-PL'),info=document.createElement('p');info.textContent='Pracownicy przypisani: '+(d.workersAssigned??0)+' / '+d.workersDeclared+' · potencjał KZ: '+fmt(w.potential)+' podróży/dobę'+(workDemandVersion!==workDemandModel.VERSION?' · stary model, wygeneruj podróże ponownie':'');section.append(info);
  for(const sh of d.workShifts||[]){const row=document.createElement('div');row.textContent='Zmiana '+sh.time+': '+fmt(sh.workers)+' prac.';section.append(row)}for(const h of w.hours){const row=document.createElement('div');row.textContent=String(h.hour).padStart(2,'0')+':00 – '+String((h.hour+1)%24).padStart(2,'0')+':00 · KZ: '+fmt(h.potentialIn)+' do / '+fmt(h.potentialOut)+' z pracy';section.append(row)}box.append(section)
 }
 if(d&&(cats.includes('school')||d.studentsDeclared!=null||d.rspoIds?.length)&&d.kind!=='kindergarten'){const section=document.createElement('div');section.style.whiteSpace='pre-line';section.textContent=['Uczniowie: '+((d.studentsManual||0)+(d.studentsAutomatic||0))+' / '+(d.studentsDeclared??'automatycznie'),'Ręcznie: '+(d.studentsManual||0)+' · automatycznie: '+(d.studentsAutomatic||0),...(d.regions||[]).map((o,i)=>'Rejon '+(i+1)+': '+o.assigned+' / '+o.count)].join('\n');box.append(section)}
 preschoolStats(box,canonical,at,d);
 const md=d?.medicalSource?d:Object.values(poiDiagnostics).find(v=>v.medicalSource&&v.aliases?.some(a=>String(a)===String(f.id)));if(md){const medical=document.createElement('p');medical.textContent='Wizyty medyczne / dobę: '+md.visitsAssigned+' / '+md.visitsRequested+' ('+(md.medicalSource==='declared'?'deklaracja: pacjenci '+md.patientsDeclared+', odwiedzający '+md.visitorsDeclared:'szacunek')+'); nieprzypisane: '+md.visitsUnassigned+'. Personel osobno.';box.append(medical)}
 const exportPoi=document.createElement('button');exportPoi.textContent='Eksport potoków obiektu (JSON)';exportPoi.disabled=!records.length;exportPoi.onclick=()=>{const data={version:1,id:f.id,position:at,properties:f.properties,diagnostics:d??null,calculatedAt:poiCalculatedAt,od:records};const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='potoki-obiektu.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)};box.append(exportPoi);return box;
};
function renderManual(items){manualLayer.clearLayers();for(const g of items){const color=g.enabled===false?'#64748b':g.planned?'#ea580c':'#7c3aed';const m=L.marker([g.lat,g.lon],{pane:'manualGenerators',interactive:true,bubblingMouseEvents:false,icon:L.divIcon({className:'manual-generator-marker',html:'<span style="display:block;width:18px;height:18px;border:2px solid white;border-radius:50%;background:'+color+';box-shadow:0 0 0 1px '+color+';cursor:pointer"></span>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(manualLayer);const t=document.createElement('span');t.textContent=g.name+(g.planned?' [planowany]':'')+(g.enabled===false?' [wyłączony]':'')+' · '+g.residents+' mieszkańców · '+g.employees+' pracowników'+(g.kind==='school'?' · '+(g.students||0)+' uczniów':g.kind==='kindergarten'?' · '+(g.children??'automatycznie')+' dzieci':'');m.bindTooltip(t);m.on('click',()=>{const p=[g.lat,g.lon],k=key(p),related=flows.filter(f=>String(f.poiId)==='manual/'+g.id),incoming=related.filter(f=>f.kind==='work'&&key(f.b)===k&&key(f.a)!==k).reduce((a,f)=>a+Number(f.n),0),outgoing=related.filter(f=>f.kind==='work'&&key(f.a)===k&&key(f.b)!==k).reduce((a,f)=>a+Number(f.n),0);const box=document.createElement('div'),title=document.createElement('strong'),stats=document.createElement('p'),showFlows=document.createElement('button'),edit=document.createElement('button');title.textContent=g.name;stats.textContent='Miejsca pracy: '+g.employees+'; dojazdy do pracy przypisane do generatora: '+incoming+'; powroty: '+outgoing+' (ostatnia symulacja)';showFlows.textContent='Pokaż potoki obiektu';showFlows.disabled=!related.length;showFlows.onclick=()=>focusObjectFlows(p,new Set(['manual/'+g.id]));edit.textContent='Edytuj';edit.onclick=()=>editManual(g);edit.hidden=!canEdit;const exportPoi=document.createElement('button');exportPoi.textContent='Eksport potoków obiektu (JSON)';exportPoi.onclick=()=>{const data={version:1,id:g.id,position:p,properties:g,od:related};const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='potoki-obiektu.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)};box.append(title,stats);if(g.kind==='kindergarten')preschoolStats(box,'manual/'+g.id,p,poiDiagnostics['manual/'+g.id]);box.append(showFlows,exportPoi,edit);m.bindPopup(box,{autoPan:true}).openPopup()})}}
manualButton.onclick=()=>{if(activeEditor||generate.disabled||run.disabled)return;if(manualPicking){manualPicking=false;manualInfo.textContent='Anulowano';return}manualPicking=true;manualInfo.textContent='Kliknij lokalizację na mapie (ponowne kliknięcie przycisku anuluje).'};map.on('click',e=>{if(!manualPicking)return;manualPicking=false;if(activeEditor||generate.disabled||run.disabled)return;editManual({lat:e.latlng.lat,lon:e.latlng.lng})});fetch('/api/manual-generators.php').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(renderManual).catch(e=>manualInfo.textContent=e.message);
window.designerWorkDemandChanged=()=>{workDemandVersion=0;workStatus.textContent='Zmieniono dane ludności lub generatorów. Wygeneruj podróże ponownie przed przeliczeniem sieci.'};
function medicalSignature(cfg=null,overrides=medicalOverrides){return JSON.stringify([medicalDemandModel.VERSION,...['hospital','clinic','hospitalDistance','clinicDistance'].map(k=>cfg?cfg[k]:Number(inputs[k].value)),Object.entries(overrides).sort(([a],[b])=>a<b?-1:a>b?1:0)]);}
function updateMedicalStatus(){medicalStatus.textContent=medicalSummary?'Wizyty medyczne: '+medicalSummary.assigned.toLocaleString('pl-PL')+' / dobę · nieprzypisane z deklaracji: '+medicalSummary.unassigned+' · poza zasięgiem (szacunek): '+Math.round(medicalSummary.noFacilityEstimate):'Wizyty medyczne: brak wyników nowego modelu.';if(medicalSnapshotSignature!==medicalSignature())medicalStatus.textContent+=' Wygeneruj potoki, aby zastosować nowe ustawienia.';}
function editGeneratorClassification(){
 if(!canEdit||!stateLoaded.settings||demandRestorePending||demandGenerating||generate.disabled||recalcFreq.disabled||activeEditor){alert('Poczekaj na wczytanie danych lub zakończenie obliczeń.');return}
 const kinds={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',tourism:'Turystyka'};
 const model=travellerShareModel,rows=new Map();
 function add(kind,id,n=0){if(id==null||!Object.hasOwn(kinds,kind))return;id=String(id);const k=model.generatorKey(kind,id),d=poiDiagnostics[id]||{};if(!rows.has(k))rows.set(k,{k,kind,id,name:d.name||id,p:d.position,n:0});rows.get(k).n+=n;}
 for(const [id,d] of Object.entries(poiDiagnostics))for(const kind of d.generatorKinds||[])add(kind,id);
 for(const f of flows)add(f.kind,f.poiId,Number(f.n)||0);
 for(const k of Object.keys(generatorOverrides)){const [kind,id]=JSON.parse(k);add(kind,id)}
 const dialog=document.createElement('dialog');dialog.style.cssText='width:min(980px,94vw);max-height:85vh;overflow:auto';const form=document.createElement('form'),heading=document.createElement('h2'),note=document.createElement('p');heading.textContent='Klasyfikacja generatorów ruchu';note.textContent='Ustaw grupę podróżnych dla danego celu w obiekcie. Automat pozostawia dotychczasowe szacunki; ręczna grupa dotyczy obu kierunków, nie zmienia liczby podróży ani celu. Personel i uczniowie tej samej placówki są oddzielnymi wpisami. Po zmianie przelicz sieć. Starsze potoki nie zawierają ID sklepów – wygeneruj je ponownie, aby je edytować.';form.append(heading,note);
 const search=document.createElement('input');search.type='search';search.placeholder='Szukaj nazwy lub ID';const type=document.createElement('select');for(const [v,label] of [['all','Wszystkie cele'],...Object.entries(kinds)]){const o=document.createElement('option');o.value=v;o.textContent=label;type.append(o)}const unknown=document.createElement('input');unknown.type='checkbox';const unknownLabel=document.createElement('label');unknownLabel.append(unknown,' Tylko szkoły nierozpoznane automatycznie');form.append(search,type,unknownLabel);
 const table=document.createElement('table');table.style.width='100%';const nav=document.createElement('div'),prev=document.createElement('button'),next=document.createElement('button'),count=document.createElement('span');prev.type=next.type='button';prev.textContent='Poprzednia';next.textContent='Następna';nav.append(prev,count,next);form.append(table,nav);
 const draft={...generatorOverrides},sorted=[...rows.values()].sort((a,b)=>a.kind.localeCompare(b.kind)||a.name.localeCompare(b.name,'pl')||a.id.localeCompare(b.id));let page=0;
 const auto=r=>model.mix({kind:r.kind,poiId:r.id},poiDiagnostics,travellerComposition());
 function render(){const q=search.value.toLocaleLowerCase('pl'),matches=sorted.filter(r=>(type.value==='all'||type.value===r.kind)&&(!unknown.checked||r.kind==='school'&&auto(r).every(([g])=>g==='unknown'))&&(r.name+' '+r.id).toLocaleLowerCase('pl').includes(q));page=Math.max(0,Math.min(page,Math.ceil(matches.length/80)-1));table.replaceChildren();const header=table.insertRow();for(const label of ['Generator / cel','Podróże/dobę','Automat','Klasyfikacja ręczna']){const th=document.createElement('th');th.textContent=label;header.append(th)}
 for(const r of matches.slice(page*80,page*80+80)){const tr=table.insertRow(),label=tr.insertCell();label.textContent=r.name+' · '+kinds[r.kind];if(r.p){const locate=document.createElement('button');locate.type='button';locate.textContent='Mapa';locate.onclick=()=>{if(JSON.stringify(draft)!==JSON.stringify(generatorOverrides)&&!confirm('Zamknąć bez zapisania zmian?'))return;dialog.close();map.setView(r.p,17)};label.append(' ',locate)}tr.insertCell().textContent=Math.round(r.n).toLocaleString('pl-PL');tr.insertCell().textContent=auto(r).map(([g,w])=>model.GROUPS[g][0]+(w<1?' '+Math.round(w*100)+'%':'')).join(', ');const select=document.createElement('select');select.setAttribute('aria-label',r.name+' – '+kinds[r.kind]);for(const [v,text] of [['','Automat'],...Object.entries(model.CLASSIFICATIONS)]){const o=document.createElement('option');o.value=v;o.textContent=text;select.append(o)}select.value=draft[r.k]||'';select.onchange=()=>{if(select.value)draft[r.k]=select.value;else delete draft[r.k]};tr.insertCell().append(select)}
 count.textContent=' '+matches.length+' pozycji · strona '+(page+1)+' / '+Math.max(1,Math.ceil(matches.length/80))+' ';prev.disabled=page===0;next.disabled=(page+1)*80>=matches.length;
 }
 search.oninput=type.onchange=unknown.onchange=()=>{page=0;render()};prev.onclick=()=>{page--;render()};next.onclick=()=>{page++;render()};
 const message=document.createElement('p'),save=document.createElement('button'),cancel=document.createElement('button');save.type='submit';save.textContent='Zapisz klasyfikację';cancel.type='button';cancel.textContent='Anuluj';cancel.onclick=()=>dialog.close();form.append(message,save,cancel);form.onsubmit=async e=>{e.preventDefault();if(demandGenerating||generate.disabled||recalcFreq.disabled){message.textContent='Najpierw zakończ obliczenia.';return}const clean=model.normalizeOverrides(draft);save.disabled=cancel.disabled=true;try{const task=settingsQueue.then(async()=>{await writeState('settings',{...settingsPayload(),generatorOverrides:clean});generatorOverrides=clean;shareCache=null});settingsQueue=task.catch(()=>{});await task;status.textContent='Zapisano klasyfikację generatorów. Przelicz częstotliwości.';dialog.close();draw()}catch(err){message.textContent='Nie zapisano ustawień: '+err.message;save.disabled=cancel.disabled=false}};
 dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});render();dialog.showModal();
}
async function editMedicalDemand(){
 if(!canEdit||!stateLoaded.settings||demandGenerating||generate.disabled||recalcFreq.disabled){alert('Poczekaj na wczytanie ustawień lub zakończenie obliczeń.');return;}
 medicalButton.disabled=true;
 try{
  const [osm,manual]=await Promise.all(['/api/walbrzych.php','/api/manual-generators.php'].map(async url=>{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}));
  const facilities=medicalDemandModel.targets(osm.features,manual,center,dist).sort((a,b)=>a.kind.localeCompare(b.kind)||a.name.localeCompare(b.name,'pl')||a.id.localeCompare(b.id));
  const dialog=document.createElement('dialog');dialog.style.cssText='width:min(900px,92vw);max-height:85vh;overflow:auto';
  const form=document.createElement('form'),heading=document.createElement('h2'),note=document.createElement('p');heading.textContent='Wizyty w placówkach medycznych';note.textContent='Liczba wizyt w dzień roboczy (nie liczba podróży). Puste oba pola = szacunek procentowy. Wpisz 0, aby wyłączyć daną grupę; przy jednym wypełnionym polu drugie oznacza 0. Personel jest liczony jako praca. Dane ręczne zastępują szacunek.';form.append(heading,note);
  const search=document.createElement('input');search.placeholder='Szukaj placówki';search.type='search';form.append(search);
  const table=document.createElement('table');table.style.width='100%';const header=table.insertRow();for(const label of ['Placówka','Pacjenci / dobę','Odwiedzający / dobę','Ostatnio przypisano']){const th=document.createElement('th');th.textContent=label;header.append(th)}
  const rows=facilities.map(t=>{const row=table.insertRow(),label=row.insertCell();label.textContent=(t.kind==='hospital'?'Szpital: ':'Przychodnia: ')+(t.name||t.id);const value=medicalDemandModel.overrideFor(t,medicalOverrides),inputs={};for(const k of ['patients','visitors']){const field=document.createElement('input');field.type='number';field.min='0';field.max='1000000';field.step='1';field.placeholder='auto';field.style.width='85px';field.setAttribute('aria-label',label.textContent+' – '+(k==='patients'?'pacjenci':'odwiedzający'));if(value)field.value=value[k]??0;row.insertCell().append(field);inputs[k]=field}const d=poiDiagnostics[t.id]||t.aliases.map(id=>poiDiagnostics[id]).find(Boolean);row.insertCell().textContent=d?.medicalSource?d.visitsAssigned+' / '+d.visitsRequested+(d.visitsUnassigned?' (brak '+d.visitsUnassigned+')':''):'—';return {t,row,label:label.textContent,inputs};});
  search.oninput=()=>{const q=search.value.toLowerCase();for(const r of rows)r.row.hidden=!r.label.toLowerCase().includes(q)};
  const save=document.createElement('button'),cancel=document.createElement('button'),message=document.createElement('p');save.type='submit';save.textContent='Zapisz ustawienia';cancel.type='button';cancel.textContent='Anuluj';cancel.onclick=()=>dialog.close();form.append(table,message,save,cancel);dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.onsubmit=async e=>{e.preventDefault();if(demandGenerating||generate.disabled||recalcFreq.disabled){message.textContent='Najpierw zakończ obliczenia.';return;}const next={...medicalOverrides};for(const {t,inputs} of rows){for(const id of [t.id,...t.aliases])delete next[t.kind+':'+id];const values={};for(const [k,i] of Object.entries(inputs))if(i.value!=='')values[k]=Number(i.value);if(Object.keys(values).length)next[medicalDemandModel.configKey(t)]=values;}save.disabled=cancel.disabled=true;const clean=medicalDemandModel.normalize(next);try{const task=settingsQueue.then(async()=>{await writeState('settings',{...settingsPayload(),medicalOverrides:clean});medicalOverrides=clean;});settingsQueue=task.catch(()=>{});await task;updateMedicalStatus();dialog.close();}catch(err){message.textContent='Nie zapisano ustawień: '+err.message;save.disabled=cancel.disabled=false;}};
  dialog.showModal();
 }catch(e){alert('Nie wczytano placówek: '+e.message)}finally{medicalButton.disabled=false}
}
let demandStarted=false;run.onclick=async()=>{if(!canEdit)return;if(demandRestorePending||demandGenerating||generate.disabled||recalcFreq.disabled||optimizingAll||activeEditor){alert('Zakończ trwające obliczenia lub edycję i wczytywanie danych.');return}demandStarted=true;demandGenerating=true;run.disabled=generate.disabled=recalcFreq.disabled=true;info.textContent='Generowanie…';try{
const cfg=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,Number(i.value)])),medicalConfig=medicalDemandModel.normalize(medicalOverrides),generatedMedicalSignature=medicalSignature(cfg,medicalConfig);if(Object.values(inputs).some(i=>!i.checkValidity()||i.value==='')||cfg.distance<=0||cfg.kindergartenCityDistance<=0||cfg.kindergartenHalfDistance<=0||cfg.work+cfg.school+cfg.kindergarten>100)throw Error('Sprawdź parametry populacji i zasięg');
await stage('Pobieranie danych…');const [pop,osm,work,manual,railSource]=await Promise.all([...['/api/population.php','/api/walbrzych.php','/api/workplaces.php','/api/manual-generators.php'].map(async u=>{const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Error(u+': HTTP '+r.status);return r.json()}),railData()]);
const railStations=railDemandModel.stations(osm.features,railSource.stations,railOverrides,center,cfg.railDistance),generatedRailSignature=railSignature(railStations,railSource);
pop.features=demandAuditModel.stableRecords(pop.features);osm.features=demandAuditModel.stableRecords(osm.features);work.features=demandAuditModel.stableRecords(work.features);manual.sort((a,b)=>String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0);
 await stage('Budowanie grafu drogowego…');roadGraph=demandRoadGraph(osm.features);await stage('Budowanie grafu autobusowego…');networkFeatures=withExistingStopVertices(osm.features);busGraph=demandRoadGraph(networkFeatures,true,true);const homes=new Map();let processed=0;for(const f of pop.features){if(++processed%2000===0)await stage('Agregacja mieszkańców',processed,pop.features.length);const p=center(f),n=f.properties.residents;if(!p||n<=0)continue;const k=key(p),v=homes.get(k)||{p:[0,0],n:0};v.p[0]+=p[0]*n;v.p[1]+=p[1]*n;v.n+=n;const mc=String(f.properties.municipality||'').replace(/[45]$/,'3');if(/^\d{6}[123]$/.test(mc)){if(v.municipality===undefined)v.municipality=mc;else if(v.municipality!==mc)v.municipality=null;}homes.set(k,v)}for(const g of manual){if(g.enabled===false)continue;const p=[g.lat,g.lon],n=g.residents;if(n>0){const k=key(p),v=homes.get(k)||{p:[0,0],n:0};v.p[0]+=p[0]*n;v.p[1]+=p[1]*n;v.n+=n;homes.set(k,v)}if(g.employees>0)work.features.push({id:'manual/'+g.id,geometry:{type:'Point',coordinates:[g.lon,g.lat]},properties:{kind:g.kind,employees:g.employees,shifts:g.shifts,shiftWorkers:g.shiftWorkers,transitShare:g.transitShare,name:g.name,...(g.kind==='kindergarten'?{children:g.children,childOrigins:g.childOrigins}: {})}})}for(const v of homes.values())v.p=v.p.map(x=>x/v.n);const nextResidentialHubs=[...homes].map(([k,v])=>({...v,k}));
await stage('Wyszukiwanie celów podróży…');const officeTerritories=await officeTerritoriesReady;const preschool=kindergartenDemandModel.targets(osm.features,work.features,manual,center,dist);const targets={work:[],school:[],kindergarten:[],shop:[],clinic:[],hospital:[],office:publicOfficeModel.targets(osm.features).map(({f,...t})=>({...t,service:officeTerritories.service(t)})),tourism:[]};for(const f of work.features){const p=center(f),n=f.properties.employees;if(p&&Number(n)>0&&!preschool.skipWork.has(f.id))targets.work.push({p,id:preschool.aliases.get(f.id)??f.id,name:f.properties.name||f.id,n:Math.floor(Number(n)),shifts:f.properties.shifts,shiftWorkers:f.properties.shiftWorkers,transitShare:typeof f.properties.transitShare==='number'?f.properties.transitShare:null})}for(const f of osm.features){const p=center(f);if(!p)continue;for(const k of Object.keys(targets))if(k!=='work'&&k!=='shop'&&k!=='office'&&k!=='tourism'&&k!=='kindergarten'&&!(k==='school'&&kindergartenDemandModel.isKindergarten(f))&&f.properties.categories.includes(k))targets[k].push({p,n:1,id:f.id,name:f.properties.tags?.name||'',...(k==='school'?{locality:f.properties.tags?.['addr:place']||f.properties.tags?.['addr:city'],street:f.properties.tags?.['addr:street'],house:f.properties.tags?.['addr:housenumber'],rspo:f.properties.tags?.['ref:RSPO']||f.properties.tags?.['ref:rspo']||f.properties.tags?.rspo,schoolType:(()=>{const v=String(f.properties.tags?.['isced:level']||'').split(';');return v.includes('3')&&!v.includes('1')?'secondary':v.includes('1')&&!v.includes('3')?'primary':undefined})()}: {})});const t=f.properties.tags||{};const name=t.name||'',special=/zamek\s+książ|andrzejówka|stara\s+kopalnia|muzeum\s+porcelany/iu.test(name);for(const [kind,match,weight] of [['tourism',special||['attraction','museum','gallery','alpine_hut'].includes(t.tourism),special?8:1]])if(match&&!targets[kind].some(v=>dist(v.p,p)<.15&&(v.name===name||!v.name||!name)))targets[kind].push({p,id:f.id,n:1,name,weight});}
for(const f of work.features){if(kindergartenDemandModel.isKindergarten(f))continue;const n=f.properties.students;const fixed=Number.isInteger(n)&&n>=0;if(!fixed&&!f.properties.studentOrigins?.length&&!/szkoł|szkolno|liceum|technikum|gimnazjum/i.test(f.properties.name||''))continue;const p=center(f);if(!p)continue;let t=targets.school.find(t=>t.id===f.id)||targets.school.find(t=>dist(t.p,p)<.1);if(!t){t={p,id:f.id};targets.school.push(t)}Object.assign(t,{p,id:f.id,name:f.properties.name||t.name,n:fixed?n:1,weight:fixed?n:1,capacity:fixed?n:undefined,studentOrigins:f.properties.studentOrigins||[]})}
for(const g of manual){if(g.enabled===false||g.kind!=='school'||!(g.students>0))continue;const p=[g.lat,g.lon];const existing=targets.school.find(t=>dist(t.p,p)<.1);if(existing){existing.p=p;existing.n=g.students;existing.weight=g.students;existing.capacity=g.students;existing.studentOrigins=g.studentOrigins||[];existing.name=g.name||existing.name}else targets.school.push({p,id:'manual/'+g.id,name:g.name,n:g.students,weight:g.students,capacity:g.students,studentOrigins:g.studentOrigins||[]})}
targets.kindergarten=preschool.targets;
const medicalTargets=medicalDemandModel.targets(osm.features,manual,center,dist);targets.hospital=medicalTargets.filter(t=>t.kind==='hospital');targets.clinic=medicalTargets.filter(t=>t.kind==='clinic');
// Build retail generators from footprint/declared areas, including contained tenants.
const shopConfig=retailDemandModel.normalize(shopOverrides);cfg.shopDemandVersion=retailDemandModel.VERSION;cfg.shopOverrides=shopConfig;targets.shop=retailDemandModel.targets(osm.features,{center,footprintIndex:buildingDemandModel.footprintIndex,overrides:shopConfig,maxRange:cfg.mallDistance});
const closedSchools=targets.school.filter(t=>schoolCatchments.isClosedSchool(t,officeTerritories.locate(t.p).municipality));
 targets.school=targets.school.filter(t=>!closedSchools.includes(t));
 cfg.closedSchools=closedSchools.map(t=>({id:t.id,name:t.name,position:t.p,reason:'Głuszyca: korekta nieczynnego SP1'}));
 cfg.gusSchool=gusSchool.checked;cfg.gusSchoolRegistryVersion=gusSchoolModel.VERSION;cfg.sioOriginsSignature=sioOriginSignature();let schoolData=null;
if(cfg.gusSchool){await stage('Wczytywanie danych dojazdów uczniów GUS…');const response=await fetch('/api/gus-commuting.php?kind=school',{cache:'no-store'});if(!response.ok)throw Error('Nie można odczytać danych uczniów GUS (HTTP '+response.status+')');const data=await response.json();if(data.available!==false){if(!gusSchoolModel.valid(data))throw Error('Nieprawidłowa macierz uczniów GUS');if(!officeTerritories.available)throw Error('Import uczniów GUS wymaga granic gmin z TERYT');schoolData={...data,...(data.schools?{schools:data.schools.filter(r=>!schoolCatchments.isClosedSchool(r,r.municipality))}:{})};}}
let schoolRegistryReport=null;
if(schoolData?.schools?.length){await stage('Dopasowanie szkół do wykazu SIO/RSPO…');const result=gusSchoolModel.matchRegister({schools:targets.school,registry:schoolData.schools,originOverrides:sioOrigins,municipalities:[...new Set(nextResidentialHubs.map(h=>h.municipality||officeTerritories.locate(h.p).municipality))],locate:p=>officeTerritories.locate(p).municipality,typeOf:t=>gusSchoolModel.schoolType(t,generatorOverrides[travellerShareModel.generatorKey('school',t.id)],travellerShareModel.schoolType),distance:dist});targets.school=result.schools;schoolRegistryReport=result.report;}
let seed=123456;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const round=x=>Math.floor(x)+(random()<x%1?1:0);
const out=new Map();const diagnostics={};function diag(t){if(!t.id)return null;return diagnostics[t.id]??=( {position:t.p,workersAssigned:0,studentsManual:0,studentsAutomatic:0,regions:[]} )}for(const t of targets.work){const d=diag(t);if(d){d.workersDeclared=t.n;d.name=t.name;d.transitShare=t.transitShare;const profile=workDemandModel.normalizeShifts(t.shifts,t.shiftWorkers,t.n);d.workShifts=profile.times.map(time=>({time,workers:0}))}}for(const t of targets.school){const d=diag(t);if(d){d.name=t.name;d.schoolType=gusSchoolModel.schoolType(t,generatorOverrides[travellerShareModel.generatorKey('school',t.id)],travellerShareModel.schoolType);if(t.capacity!==undefined&&(!t.sharedEnrollmentPool||t.rspoIds?.length))d.studentsDeclared=t.capacity;if(t.sharedEnrollmentRspo)d.sharedEnrollmentRspo=t.sharedEnrollmentRspo;if(t.rspoIds){d.rspoIds=t.rspoIds;d.registryStudents=t.registryStudents}}}for(const t of targets.hospital){const d=diag(t);if(d)Object.assign(d,{name:t.name||String(t.id),position:t.p,kind:'hospital'})}for(const [kind,list] of Object.entries(targets))for(const t of list){const d=diag(t);if(d){d.name||=t.name||String(t.id);d.generatorKinds??=[];if(!d.generatorKinds.includes(kind))d.generatorKinds.push(kind)}}function schoolReturn(h,t,n,assignment){if(diagnostics[t.id]?.schoolType==='primary'){add(t.p,h.p,n*.6,'school',13,t.id,assignment);add(t.p,h.p,n*.4,'school',14,t.id,assignment)}else add(t.p,h.p,n,'school',14,t.id,assignment)}function add(a,b,n,kind,h,poiId=null,assignment=null,workHome=null){if(!n)return;const k=[key(a),key(b),kind,h,poiId,assignment,workHome].join('|');const f=out.get(k)||{a,b,n:0,kind,hour:h,poiId,assignment,...(workHome===null?{}:{workHome})};f.n+=n;out.set(k,f)}
// Doubly constrained gravity model (iterative proportional fitting).
const origins=[...homes.values()].filter(h=>h.n>0),jobs=targets.work;
let gusData=null;cfg.gusWork=gusWork.checked;
if(cfg.gusWork){await stage('Wczytywanie danych zatrudnienia GUS…');const response=await fetch('/api/gus-commuting.php',{cache:'no-store'});if(!response.ok)throw Error('Nie można odczytać importu GUS (HTTP '+response.status+')');const data=await response.json();if(data.available!==false){if(!gusCommutingModel.valid(data))throw Error('Nieprawidłowy import GUS');if(!officeTerritories.available)throw Error('Import GUS wymaga granic gmin z TERYT');gusData=data}}
const calibration=gusCommutingModel.margins({origins,jobs,locate:p=>officeTerritories.locate(p),rate:cfg.work/100,data:gusData});
const workers=calibration.rows.reduce((a,n)=>a+n,0),positions=calibration.cols.reduce((a,n)=>a+n,0),matched=Math.min(workers,positions);
const actualWorkRelations=new Map(),gusSummary=calibration.summary;
gusWorkStatus.textContent=gusData?'GUS '+gusData.year+' · populacja z danymi '+Math.round(gusSummary.populationCovered).toLocaleString('pl-PL')+' / '+Math.round(gusSummary.population).toLocaleString('pl-PL'):'GUS: '+(cfg.gusWork?'brak importu — ':'wyłączono — ')+'model grawitacyjny';
let assigned=0,gravityError=0;
if(matched>0){
 const rows=calibration.rows.map(n=>n*matched/workers),cols=calibration.cols.map(n=>n*matched/positions);
 const kernel=[];for(let i=0;i<origins.length;i++){if(i%50===0)await stage('Macierz dojazdów do pracy',i,origins.length);const h=origins[i];kernel.push(Float64Array.from(jobs,j=>Math.exp(-Math.min(100,Math.LN2*Math.pow(dist(h.p,j.p)/Math.max(.1,Math.min(3,cfg.distance/8)),1.5)))))}
 
 const u=new Float64Array(rows.length),v=new Float64Array(cols.length);v.fill(1);
 if(!calibration.hasMatrix)for(let iter=0;iter<100;iter++){await stage('Bilansowanie miejsc pracy – iteracja '+(iter+1),iter,100);
  for(let i=0;i<rows.length;i++){let sum=0;for(let j=0;j<cols.length;j++)sum+=kernel[i][j]*v[j];u[i]=rows[i]/sum}
  for(let j=0;j<cols.length;j++){let sum=0;for(let i=0;i<rows.length;i++)sum+=kernel[i][j]*u[i];v[j]=cols[j]/sum}
  gravityError=0;for(let i=0;i<rows.length;i++){let sum=0;for(let j=0;j<cols.length;j++)sum+=kernel[i][j]*u[i]*v[j];gravityError=Math.max(gravityError,Math.abs(sum-rows[i])/Math.max(1,rows[i]))}if(gravityError<.0001)break;
 }
 // Integer allocation with remaining origin and destination capacities.
 const integerMargins=(values,total)=>{const a=values.map(Math.floor),order=values.map((x,i)=>[x-a[i],i]).sort((a,b)=>b[0]-a[0]);let left=total-a.reduce((x,y)=>x+y,0);for(let i=0;i<left;i++)a[order[i][1]]++;return a};
 const total=Math.round(matched),rr=integerMargins(rows,total),cc=integerMargins(cols,total);
 const shiftAllocators=jobs.map((j,i)=>{const profile=workDemandModel.normalizeShifts(j.shifts,j.shiftWorkers,j.n);return {times:profile.times,allocator:workDemandModel.createShiftAllocator(cc[i],profile.weights)}});
 const emit=(i,j,n)=>{
  if(!n)return;rr[i]-=n;cc[j]-=n;assigned+=n;const relation=calibration.originCodes[i]+'|'+calibration.jobCodes[j];actualWorkRelations.set(relation,(actualWorkRelations.get(relation)||0)+n);const t=jobs[j],profile=shiftAllocators[j],d=diag(t),counts=profile.allocator.allocate(n);
  if(d)d.workersAssigned+=n;
  for(let k=0;k<counts.length;k++){const count=counts[k],start=Number(profile.times[k].split(':')[0]);if(d)d.workShifts[k].workers+=count;
   add(origins[i].p,t.p,count,'work',(start+23)%24,t.id,null,0);add(t.p,origins[i].p,count,'work',(start+8)%24,t.id,null,1);
  }
 };
 if(calibration.hasMatrix){await stage('Kalibracja kierunków dojazdów GUS…');await gusCommutingModel.allocateCalibrated(kernel,rr.slice(),cc.slice(),calibration,emit,stage);}else{
 const fractions=[];for(let i=0;i<rows.length;i++){if(i%50===0)await stage('Przypisywanie pracowników',i,rows.length);for(let j=0;j<cols.length;j++){const x=kernel[i][j]*u[i]*v[j],n=Math.min(rr[i],cc[j],Math.floor(x));emit(i,j,n);if(x%1>0)fractions.push([x%1,i,j])}}
 await stage('Porządkowanie pozostałych przydziałów…');fractions.sort((a,b)=>b[0]-a[0]);for(const [,i,j] of fractions)if(rr[i]>0&&cc[j]>0)emit(i,j,1);
 const residual=[];for(let i=0;i<rr.length;i++)if(rr[i]>0)for(let j=0;j<cc.length;j++)if(cc[j]>0)residual.push([dist(origins[i].p,jobs[j].p),i,j]);residual.sort((a,b)=>a[0]-b[0]);for(const [,i,j] of residual)if(rr[i]>0&&cc[j]>0)emit(i,j,Math.min(rr[i],cc[j]));
 }
 if(rr.some(n=>n!==0)||cc.some(n=>n!==0))throw Error('Niezbilansowany przydział pracowników');
}
gusSummary.assigned=assigned;gusSummary.relations=[...actualWorkRelations].map(([k,n])=>{const [from,to]=k.split('|');return {from,to,workers:n}});
cfg.gusCalibration=gusSummary;
const schoolBudget=new Map([...homes.values()].map(h=>[h,round(h.n*cfg.school/100)]));const manualSchoolRecords=[];let unmetSchool=0;for(const t of targets.school){for(const o of t.studentOrigins||[]){let remaining=o.count;const candidates=[...schoolBudget.keys()].filter(h=>dist(h.p,[Number(o.lat),Number(o.lon)])<=Number(o.radius)).sort((a,b)=>dist(a.p,[Number(o.lat),Number(o.lon)])-dist(b.p,[Number(o.lat),Number(o.lon)]));for(const h of candidates){const n=Math.min(remaining,schoolBudget.get(h),t.capacity??Infinity);if(n<=0)continue;schoolBudget.set(h,schoolBudget.get(h)-n);if(t.capacity!==undefined)t.capacity-=n;remaining-=n;manualSchoolRecords.push({h,t,n});add(h.p,t.p,n,'school',7,t.id,'manual');schoolReturn(h,t,n,'manual');if(!remaining)break}const d=diag(t);if(d){d.studentsManual+=o.count-remaining;d.regions.push({...o,assigned:o.count-remaining,unassigned:remaining})}unmetSchool+=remaining;if(t.capacity!==undefined)t.capacity=Math.max(0,t.capacity-remaining)}if(t.capacity===0)t.n=0}if(unmetSchool)manualInfo.textContent='Nie przypisano '+unmetSchool+' uczniów z zadanych rejonów (brak dostępnej populacji).';if(schoolData){
 await stage('Korekty obwodów szkół podstawowych…');const catchments=schoolCatchments.householdWeights({features:pop.features,homes,center,key,locate:p=>officeTerritories.locate(p).municipality,distance:dist,settlements:osm.features.filter(f=>f.geometry?.type==='Point'&&['village','hamlet','town','city'].includes(f.properties?.tags?.place)&&f.properties?.tags?.name).map(f=>({p:center(f),name:f.properties.tags.name,kind:f.properties.tags.place}))});
 cfg.gusSchoolCalibration=await gusSchoolModel.assign({data:schoolData,catchments,budget:schoolBudget,schools:targets.school,manual:manualSchoolRecords,locate:p=>officeTerritories.locate(p).municipality,typeOf:t=>gusSchoolModel.schoolType(t,generatorOverrides[travellerShareModel.generatorKey('school',t.id)],travellerShareModel.schoolType),distance:dist,stage,populationUnits:gusData?.units||{},emit:(h,t,n)=>{const d=diag(t);if(d)d.studentsAutomatic+=n;add(h.p,t.p,n,'school',7,t.id,'automatic');schoolReturn(h,t,n,'automatic');}});
 const g=cfg.gusSchoolCalibration;g.registry=schoolRegistryReport;gusSchoolStatus.textContent='GUS szkoły '+g.schoolYear+' · przypisano między gminami '+g.relations.reduce((s,r)=>s+r.assigned,0)+' uczniów · bez przydziału '+g.unassigned+(g.registry?' · SIO: '+g.registry.matched.length+' generatorów / '+g.registry.matchedStudents+' uczniów':'');
}else{gusSchoolStatus.textContent=cfg.gusSchool?'GUS szkoły: brak pliku – model odległościowy':'GUS szkoły: wyłączono kalibrację';
await stage('Przydział uczniów według odległości…');const schoolEdges=[];const schoolHomes=[...schoolBudget.keys()].filter(h=>schoolBudget.get(h)>0);for(let i=0;i<schoolHomes.length;i++){if(i%100===0)await stage('Dostępność szkół',i,schoolHomes.length);const h=schoolHomes[i];for(const t of targets.school){if(t.n<=0)continue;const d=dist(h.p,t.p),limit=/liceum|technikum|branżow|gimnazjum/i.test(t.name||'')?25:5;if(d<=limit)schoolEdges.push({h,t,d})}}schoolEdges.sort((a,b)=>a.d-b.d||String(a.t.id||'').localeCompare(String(b.t.id||''))||a.h.p[0]-b.h.p[0]||a.h.p[1]-b.h.p[1]);for(const fixed of [true,false]){let i=0;for(const e of schoolEdges){if(++i%50000===0)await stage('Przydzielanie uczniów',i,schoolEdges.length);const {h,t}=e;if((t.capacity!==undefined)!==fixed)continue;const n=Math.min(schoolBudget.get(h),t.capacity??Infinity);if(n<=0)continue;schoolBudget.set(h,schoolBudget.get(h)-n);if(fixed)t.capacity-=n;const d=diag(t);if(d)d.studentsAutomatic+=n;add(h.p,t.p,n,'school',7,t.id,'automatic');schoolReturn(h,t,n,'automatic')}}}const remainingSchool=[...schoolBudget.values()].reduce((a,b)=>a+b,0);manualInfo.textContent='Uczniowie bez przydziału: '+remainingSchool+'; niezrealizowane rejony: '+unmetSchool;
const kindergartenHomes=[...homes.values()].map(h=>({p:h.p,remaining:round(h.n*cfg.kindergarten/100)}));
const preschoolResult=await kindergartenDemandModel.assign({homes:kindergartenHomes,targets:targets.kindergarten,city:p=>officeTerritories.locate(p).municipality,distance:dist,range:cfg.kindergartenCityDistance,halfDistance:cfg.kindergartenHalfDistance,random,stage,emit:add,diagnostic:(t,values)=>{const d=diag(t);if(d)Object.assign(d,{...values,name:t.name||d.name,position:t.p,kind:'kindergarten',staffId:t.staffId??null,aliases:[...t.ids].filter(id=>id!==t.id)})}});
manualInfo.textContent+=' · Przedszkola: '+preschoolResult.assigned+' dzieci; nieprzypisane z deklaracji: '+preschoolResult.declaredMissing+'; bez placówki: '+preschoolResult.unassigned;
const medicalResult=await medicalDemandModel.assign({homes:[...homes.values()],targets:medicalTargets,config:medicalConfig,rates:cfg,ranges:{hospital:cfg.hospitalDistance,clinic:cfg.clinicDistance},distance:dist,emit:add,stage,diagnostic:(t,values)=>{const d=diag(t);if(d)Object.assign(d,values,{name:t.name||t.id,position:t.p,kind:t.kind,aliases:t.aliases})}});
const officeConfig=publicOfficeModel.normalizeOverrides(officeOverrides);cfg.officeOverrides=officeConfig;let unassignedOffice=0,unassignedShop=0;for(const t of targets.shop){const d=diag(t);if(d)Object.assign(d,{shopEstimated:0,shopDeclared:t.declared,shopModel:{...t}})}for(const t of targets.office){const d=diag(t);if(d)Object.assign(d,{officeEstimated:0,officeDeclared:publicOfficeModel.overrideFor(t,officeConfig),officeAliases:t.aliases||[]})}const destinationRange=(kind,t)=>kind==='shop'?t.range:kind==='office'?cfg.officeDistance*(t.rangeFactor||1):cfg[kind+'Distance']||cfg.distance;for(const [kind,list] of Object.entries(targets)){if(['work','school','kindergarten','clinic','hospital'].includes(kind))continue;let done=0;for(const home of homes.values()){if(done++%100===0)await stage('Podróże: '+({school:'szkoły',kindergarten:'przedszkola',shop:'zakupy',clinic:'przychodnie',hospital:'szpitale',office:'urzędy',tourism:'atrakcje'}[kind]||kind),done,homes.size);let n=kind==='school'?schoolBudget.get(home):round(home.n*cfg[kind]/100);if(!n)continue;const originTerritory=kind==='office'?officeTerritories.locate(home.p):null;const ranked=list.filter(t=>t.n>0).map(t=>{const d=dist(home.p,t.p),relation=kind==='office'?officeTerritories.match(originTerritory,t.service):{allowed:true,territorial:false,multiplier:1};return {t,d,relation,w:(t.weight||1)*relation.multiplier*Math.exp(-4.5*d/Math.max(.1,destinationRange(kind,t)))}}).filter(v=>v.relation.allowed&&(v.relation.territorial||v.d<=Math.max(.1,destinationRange(kind,v.t)))).sort((a,b)=>b.w-a.w);const nearest=kind==='shop'?ranked.filter((v,i)=>i<32||v.t.large):ranked.slice(0,12);if(!nearest.length){if(kind==='office')unassignedOffice+=n;if(kind==='shop')unassignedShop+=n;continue}while(n>0&&nearest.length){const weights=nearest.map(v=>v.w);const total=weights.reduce((a,b)=>a+b,0);if(total<=0)break;let r=random()*total,i=0;while(i<weights.length-1&&(r-=weights[i])>0)i++;const t=nearest[i].t,assignment=kind==='office'?(nearest[i].relation.territorial?'office-territorial':'office-distance'):'automatic';const chunk=Math.min(n,kind==='work'?t.n:n,t.capacity??Infinity,Math.max(1,Math.ceil(n/3)));if(t.capacity!==undefined){t.capacity-=chunk;if(t.capacity<=0){t.n=0;nearest.splice(i,1)}}n-=chunk;if(kind==='work'){t.n-=chunk;if(!t.n)nearest.splice(i,1)}let start=kind==='work'?Number((t.shifts[Math.floor(random()*t.shifts.length)]||'08:00').split(':')[0]):kind==='school'||kind==='kindergarten'?8:kind==='tourism'?10+Math.floor(random()*6):kind==='shop'?(t.mall?(random()<.65?10+Math.floor(random()*5):15+Math.floor(random()*5)):9+Math.floor(random()*10)):8+Math.floor(random()*7);const depart=(start+23)%24,back=(start+(kind==='work'?8:kind==='school'?6:kind==='kindergarten'?8:kind==='tourism'?2+Math.floor(random()*3):kind==='shop'&&t.mall?2+Math.floor(random()*2):1))%24;if(kind==='school'){const d=diag(t);if(d)d.studentsAutomatic+=chunk}if(kind==='office'){const d=diag(t);if(d)d.officeEstimated+=chunk;if(publicOfficeModel.overrideFor(t,officeConfig)!==null)continue}if(kind==='shop'){const d=diag(t);if(d)d.shopEstimated+=chunk;if(t.declared!==null)continue}add(home.p,t.p,chunk,kind,depart,t.id,assignment);add(t.p,home.p,chunk,kind,back,t.id,assignment)}}}
await stage('Korekty liczby klientów sklepów…');
for(const t of targets.shop){
 const d=diag(t);if(t.declared===null){if(d)Object.assign(d,{shopAssigned:d.shopEstimated,shopUnassigned:0});continue}
 const result=retailDemandModel.declaredOrigins(t,homes.values(),t.declared,dist);unassignedShop+=result.unassigned;
 for(const v of result.allocations){const start=t.mall?(random()<.65?10+Math.floor(random()*5):15+Math.floor(random()*5)):9+Math.floor(random()*10);add(v.h.p,t.p,v.n,'shop',(start+23)%24,t.id,'shop-declared');add(t.p,v.h.p,v.n,'shop',(start+(t.mall?2+Math.floor(random()*2):1))%24,t.id,'shop-declared')}
 if(d)Object.assign(d,{shopAssigned:result.assigned,shopUnassigned:result.unassigned});
}
cfg.shopUnassigned=unassignedShop;
await stage('Korekty liczby interesantów w urzędach…');
for(const t of targets.office){
 const d=diag(t),declared=publicOfficeModel.overrideFor(t,officeConfig);if(declared===null){if(d)Object.assign(d,{officeSource:'automatic',officeAssigned:d.officeEstimated,officeUnassigned:0});continue}
 const result=publicOfficeModel.declaredOrigins(t,homes.values(),declared,{territories:officeTerritories,range:cfg.officeDistance,distance:dist});unassignedOffice+=result.unassigned;
 for(const v of result.allocations){const start=8+Math.floor(random()*7),assignment=v.relation.territorial?'office-territorial':'office-distance';add(v.h.p,t.p,v.n,'office',(start+23)%24,t.id,assignment);add(t.p,v.h.p,v.n,'office',(start+1)%24,t.id,assignment)}
 if(d)Object.assign(d,{officeSource:'declared',officeAssigned:result.assigned,officeUnassigned:result.unassigned});
}
await stage('Dojazdy do stacji kolejowych…');
const railResult=railDemandModel.assign({stations:railStations,homes:[...homes.values()],distance:dist,emit:add,diagnostic:(t,values)=>{Object.assign(diag(t),values,{name:t.name,position:t.p,kind:'rail',generatorKinds:['rail'],railSource:railOverrides[t.id]?.daily!==undefined?'Korekta ręczna':t.source,railYear:railSource.year??null});}});
await stage('Zapisywanie i rysowanie potoków…');
 const nextFlows=[...out.values()],savedAt=new Date().toISOString(),nextWorkSummary='Praca: '+nextFlows.filter(f=>f.kind==='work').reduce((a,f)=>a+f.n,0).toLocaleString('pl-PL')+' podróży/dobę; zakłady: '+targets.work.length+'; przypisani pracownicy: '+assigned+'; nieprzypisani: '+Math.max(0,Math.round(workers)-assigned)+'; wolne stanowiska: '+Math.max(0,positions-assigned)+'; błąd bilansowania: '+(gravityError*100).toFixed(3)+'% · '+gusSummary.mode+(gusData?' '+gusSummary.year+'; macierz '+(gusSummary.matrixYear||'brak'):'');
 cfg.schoolGeneratorAudit=gusSchoolModel.generatorAudit({diagnostics,flows:nextFlows,report:schoolRegistryReport,closed:cfg.closedSchools,distance:dist});
 // Publish all inputs together, only once the server accepted the snapshot.
 await demandSnapshot({version:2,railSignature:generatedRailSignature,railSummary:railResult,medicalSignature:generatedMedicalSignature,medicalSummary:medicalResult,workDemandVersion:workDemandModel.VERSION,flows:nextFlows,residentialHubs:nextResidentialHubs,workSummary:nextWorkSummary,savedAt,parameters:cfg,poiDiagnostics:diagnostics,officeMissingVisits:unassignedOffice});
 flows=nextFlows;railSnapshotSignature=generatedRailSignature;railSummary=railResult;medicalSnapshotSignature=generatedMedicalSignature;medicalSummary=medicalResult; updateMedicalStatus();residentialHubs=nextResidentialHubs;demandGenerationParameters={...cfg};workDemandVersion=workDemandModel.VERSION;officeMissingVisits=unassignedOffice;poiDiagnostics=diagnostics;poiCalculatedAt=savedAt;workSummary=nextWorkSummary;if(schoolData){sioRegistry=schoolData.schools||[];sioRegistryError=null;}drawRailStations(railStations,railSource);
 scheduleCoverage();workStatus.textContent=workSummary+' · zmiany bilansowane dla całego zakładu';draw();savedStatus.textContent='Zapisano symulację: '+new Date(savedAt).toLocaleString('pl-PL');
 }catch(e){info.textContent='Generowanie nieukończone: '+e.message+'; poprzedni zapis popytu nie został zastąpiony przed potwierdzeniem zapisu na serwerze.'}finally{demandGenerating=false;run.disabled=generate.disabled=recalcFreq.disabled=false;progress.hidden=progressText.hidden=true}};
// Walking coverage is independent of the density-based stop spacing controls.
if(!canEdit){for(const i of Object.values(inputs))i.disabled=true;run.style.display='none';for(const e of network.querySelectorAll('button,input,select')){if(![exportSvg,exportDemand,exportBook,minDemand,show].includes(e))e.style.display='none';}for(const e of network.querySelectorAll(':scope > span'))e.style.display='none';const notice=document.createElement('p');notice.textContent='Tryb podglądu – zaloguj się, aby edytować sieć.';network.prepend(notice);}
// Reorganize existing DOM nodes without replacing controls or event handlers.
const sidebar=document.querySelector('aside');
function sidebarSection(title){const section=document.createElement('section'),h=document.createElement('h2');h.textContent=title;section.append(h);return section}
function sidebarBox(title){const d=document.createElement('details'),h=document.createElement('summary');h.textContent=title;d.append(h);d.style.cssText='margin:6px 0;padding:6px;border:1px solid #8885;border-radius:5px';return d}
const citySection=sidebarSection('Model miasta'),cityBox=sidebarBox('Dane i generatory ruchu');
for(const el of [...sidebar.children])if(el!==panel&&el!==network){if(el.tagName==='H2'&&el.textContent==='Model miasta')el.remove();else cityBox.append(el)}
// Keep stations above the bus stops and all interactive canvas overlays, but below popups.
const railPane=map.getPane('railStations')||map.createPane('railStations');railPane.style.zIndex='695';railPane.style.pointerEvents='auto';
const railTooltipPane=map.getPane('railStationTooltips')||map.createPane('railStationTooltips');railTooltipPane.style.zIndex='697';railTooltipPane.style.pointerEvents='none';
const railButton=make('button','Stacje kolejowe – dane UTK i dojazdy'),railStatus=document.createElement('p'),railLayer=L.layerGroup();
railButton.hidden=!canEdit;railButton.onclick=editRailDemand;inputs.railDistance.addEventListener('change',()=>{updateRailStatus();if(inputs.railDistance.checkValidity())refreshRailStations()});layerControl.addOverlay(railLayer,'Stacje kolejowe – UTK');railLayer.addTo(map);
let railOverrides={},railSummary=null,railSnapshotSignature=null,railCurrentSignature=null;
async function railData(){const r=await fetch('/api/rail-passengers.php',{cache:'no-store'});if(!r.ok)throw Error('Dane UTK: HTTP '+r.status);const d=await r.json();if(!Array.isArray(d.stations)||d.available&&d.version!==1)throw Error('Niepoprawny format danych UTK');return d}
function railSignature(list,data){return JSON.stringify([railDemandModel.VERSION,data.year??null,list.map(t=>[t.id,t.p,t.daily,t.externalShare,t.range])]);}
function railReport(){
 const current=latestReport?.demandAudit?.sourceDate&&latestReport.demandAudit.sourceDate===poiCalculatedAt?latestReport.railStations:null;
 const rows=Object.entries(poiDiagnostics).filter(([,d])=>d.kind==='rail').map(([id,d])=>({id,name:d.name,p:d.position,year:d.railYear,source:d.railSource,daily:d.railDaily,external:d.railExternal,assigned:d.railAssigned,unassigned:d.railUnassigned,local:0,potential:0,walked:null,bus:null,share:null,unserved:null,basis:current?latestReport.railBasis:null}));const byId=new Map(rows.map(r=>[r.id,r]));
 for(const f of flows){if(f.kind!=='rail')continue;const r=byId.get(f.poiId);if(!r)continue;if(key(f.a)===key(f.b))r.local+=f.n;else r.potential+=f.n;}
 for(const r of rows){const a=current?.[r.id];if(a||current&&r.potential===0){r.walked=(a?.walked||0)+r.local;r.bus=a?.bus||0;r.unserved=(a?.unserved||0)+(a?.lost||0);r.share=r.assigned?100*r.bus/r.assigned:null;}}
 return rows;
}
function updateRailStatus(){railStatus.textContent=railSummary?'Kolej: '+railSummary.stations+' stacji · wymiana '+Math.round(railSummary.exchange)+' os./dobę · zewnętrzne '+railSummary.external+' · przypisano '+railSummary.assigned+' · poza zasięgiem '+railSummary.unassigned+' · bez danych '+railSummary.missing:'Kolej: brak wygenerowanych potoków.';if((railSummary&&Number(demandGenerationParameters?.railDistance)!==Number(inputs.railDistance.value))||railCurrentSignature!==null&&railSnapshotSignature!==railCurrentSignature)railStatus.textContent+=' Wygeneruj podróże ponownie, aby zastosować dane kolejowe.';}
function drawRailStations(list,data){
 railCurrentSignature=railSignature(list,data);railLayer.clearLayers();
 for(const t of list){const marker=L.marker(t.p,{pane:'railStations',interactive:true,keyboard:true,bubblingMouseEvents:false,title:t.name,icon:L.divIcon({className:'rail-station-marker',html:'<span style="display:block;box-sizing:border-box;width:20px;height:20px;border:2px solid #4338ca;border-radius:50%;background:#a5b4fc;box-shadow:0 0 0 1px white;cursor:pointer"></span>',iconSize:[20,20],iconAnchor:[10,10],popupAnchor:[0,-10]})}).addTo(railLayer);const title=document.createElement('span');title.textContent=t.name;marker.bindTooltip(title,{pane:'railStationTooltips'});marker.bindPopup(()=>{const box=document.createElement('div'),h=document.createElement('strong');h.textContent=t.name;box.append(h);const d=railReport().find(r=>r.id===t.id);for(const line of ['Wymiana: '+(t.daily===null?'brak danych':t.daily+' os./dobę')+' · '+(railOverrides[t.id]?.daily!==undefined?'korekta ręczna':t.source)+(data.year?' '+data.year:''),'Udział podróży zewnętrznych: '+t.externalShare+'%','Zasięg: '+t.range+' km',d?'Ostatni model: '+d.assigned+' dojazdów'+(d.bus===null?' · przelicz częstotliwości, aby wyznaczyć podział':' · autobusem '+Math.round(d.bus)+' ('+(d.share??0).toFixed(1)+'%) · pieszo '+Math.round(d.walked)+' · brak obsługi '+Math.round(d.unserved)+' · '+(d.basis||'wybór przy przypisaniu')):'Brak wygenerowanych podróży']){const p=document.createElement('p');p.textContent=line;box.append(p);}return box;});}
 updateRailStatus();if(!data.available)railStatus.textContent+=' Brak pliku UTK – można wprowadzić wymianę ręcznie.';
}
async function refreshRailStations(){try{const [data,r]=await Promise.all([railData(),fetch('/api/walbrzych.php',{cache:'no-store'})]);if(!r.ok)throw Error('OSM: HTTP '+r.status);const osm=await r.json();drawRailStations(railDemandModel.stations(osm.features,data.stations,railOverrides,center,Number(inputs.railDistance.value)),data);}catch(e){railStatus.textContent='Kolej: '+e.message;}}
async function editRailDemand(){
 railButton.disabled=true;try{
 const [data,r]=await Promise.all([railData(),fetch('/api/walbrzych.php',{cache:'no-store'})]);if(!r.ok)throw Error('OSM: HTTP '+r.status);const osm=await r.json(),draft=JSON.parse(JSON.stringify(railOverrides)),dialog=document.createElement('dialog'),form=document.createElement('form');dialog.style.cssText='max-width:95vw;max-height:85vh;overflow:auto';dialog.append(form);const title=document.createElement('h2');title.textContent='Stacje kolejowe – dojazdy autobusowe';const note=document.createElement('p');note.textContent=(data.available?'UTK '+data.year+' – średnia dobowa wymiana (wsiadania + wysiadania).':'Brak importu UTK. Możesz wpisać własne wartości.')+' Wymiana nie oznacza liczby unikalnych osób. Domyślny udział 50% ruchu zewnętrznego jest założeniem. Zasięg ustalasz w parametrach symulacji, a udział autobusów wynika z porównania czasu jazdy i dojścia pieszego. Godziny orientacyjne.';form.append(title,note);
 const table=document.createElement('table'),head=table.insertRow();for(const label of ['Stacja','Wymiana UTK','Korekta / dobę','Poza region (%)','']){const th=document.createElement('th');th.textContent=label;head.append(th);}form.append(table);let rows=[];
 function capture(){for(const {t,fields} of rows){if(Object.values(fields).some(i=>!i.checkValidity()))return false;const v={...(draft[t.id]||{})};for(const [k,i] of Object.entries(fields)){if(i.value==='')delete v[k];else v[k]=Number(i.value);}draft[t.id]=v;}return true;}
 function render(){while(table.rows.length>1)table.deleteRow(1);rows=[];for(const t of railDemandModel.stations(osm.features,data.stations,draft,center,Number(inputs.railDistance.value))){const row=table.insertRow();row.insertCell().textContent=t.name;row.insertCell().textContent=t.min!=null?(t.min===t.max?String(t.min):t.min+'–'+t.max):t.source;const fields={};for(const [k,min,max,step] of [['daily',0,1e7,.1],['externalShare',0,100,.1]]){const i=document.createElement('input');i.type='number';i.min=min;i.max=max;i.step='any';i.style.width='75px';i.value=k==='daily'?(draft[t.id]?.daily??''):t[k];i.placeholder=k==='daily'?(t.daily??'brak'):'';
 row.insertCell().append(i);fields[k]=i;}const actions=row.insertCell();const reset=document.createElement('button');reset.type='button';reset.textContent=draft[t.id]?.p?'Usuń korektę / ręczną stację':'Domyślne';reset.onclick=()=>{if(!capture())return;delete draft[t.id];render();};actions.append(reset);rows.push({t,fields});}}
 render();
 const extra=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Dodaj stację, jeżeli nie ma jej w OSM';extra.append(legend);const name=document.createElement('input'),lat=document.createElement('input'),lon=document.createElement('input');name.placeholder='Dokładna nazwa UTK';lat.placeholder='szerokość';lon.placeholder='długość';for(const [i,min,max] of [[lat,-90,90],[lon,-180,180]]){i.type='number';i.min=min;i.max=max;i.step='any';}const addButton=document.createElement('button');addButton.textContent='Dodaj stację';addButton.type='button';extra.append(name,lat,lon,addButton);form.append(extra);const msg=document.createElement('p');form.append(msg);
 addButton.onclick=()=>{if(!capture()||!name.value.trim()||!lat.value||!lon.value||!lat.checkValidity()||!lon.checkValidity()){msg.textContent='Sprawdź dane i współrzędne stacji.';return;}const id='rail:'+railDemandModel.nameKey(name.value);if(id==='rail:'){msg.textContent='Podaj nazwę stacji.';return;}draft[id]={...(draft[id]||{}),name:name.value.trim(),p:[Number(lat.value),Number(lon.value)]};name.value=lat.value=lon.value='';render();msg.textContent='Dodano do listy, zapisz ustawienia.';};
 const save=document.createElement('button'),cancel=document.createElement('button');save.textContent='Zapisz ustawienia kolei';cancel.textContent='Anuluj';save.type='submit';cancel.type='button';cancel.onclick=()=>dialog.close();form.append(save,cancel);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
 form.onsubmit=async e=>{e.preventDefault();if(demandGenerating||generate.disabled||recalcFreq.disabled){msg.textContent='Najpierw zakończ obliczenia.';return;}if(!capture())return;const clean=railDemandModel.normalize(draft);save.disabled=cancel.disabled=true;try{const task=settingsQueue.then(async()=>{await writeState('settings',{...settingsPayload(),railOverrides:clean});railOverrides=clean;});settingsQueue=task.catch(()=>{});await task;drawRailStations(railDemandModel.stations(osm.features,data.stations,railOverrides,center,Number(inputs.railDistance.value)),data);dialog.close();}catch(err){msg.textContent='Nie zapisano: '+err.message;save.disabled=cancel.disabled=false;}};
 }catch(e){alert('Nie wczytano stacji: '+e.message);}finally{railButton.disabled=false;}
}
const classificationButton=make('button','Klasyfikacja generatorów ruchu');classificationButton.hidden=!canEdit;classificationButton.onclick=()=>editGeneratorClassification();const gusReportButton=document.createElement('button');gusReportButton.type='button';gusReportButton.textContent='Raport kalibracji zatrudnienia GUS';gusReportButton.addEventListener('click',()=>{
 const g=demandGenerationParameters?.gusCalibration;if(!g){alert('Najpierw wygeneruj podróże z nowym modelem.');return}
 const d=document.createElement('dialog');d.style.cssText='max-width:min(1000px,94vw);max-height:85vh;overflow:auto';const h=document.createElement('h2');h.textContent='Kalibracja dojazdów do pracy';const p=document.createElement('p');p.textContent=g.mode+' · rok BDL: '+(g.year??'brak')+' · rok NSP: '+(g.matrixYear??'brak')+' · ludność z BDL: '+Math.round(g.populationCovered)+' / '+Math.round(g.population)+' · przypisano '+g.assigned+' pracowników. Historyczne relacje wykraczające poza region (bez przypisywania): wyjazdy '+g.externalOut+', przyjazdy '+g.externalIn+'.';d.append(h,p);
 const fmt=n=>n==null?'—':Math.round(n).toLocaleString('pl-PL'),table=document.createElement('table');const row=(values,header=false)=>{const r=table.insertRow();for(const v of values){const c=header?document.createElement('th'):r.insertCell();c.textContent=String(v);if(header)r.append(c)}};row(['Gmina','Ludność modelu','Pracujący mieszkańcy BDL','Pracujący wg siedziby BDL','Stanowiska w modelu'],true);for(const v of g.municipalities)row([v.name,fmt(v.population),fmt(v.bdlResidentsWorking),fmt(v.bdlWorkplaceWorkers),fmt(v.declaredJobs)]);d.append(table);
 const title=document.createElement('h3');title.textContent='Relacje międzygminne (osoby, nie wsiadania)';d.append(title);const rs=document.createElement('table');const name=new Map(g.municipalities.map(x=>[x.code,x.name])),targets=new Map((g.odTargets||[]).map(x=>[x.from+'|'+x.to,x.quota??x.target])),actual=new Map(g.relations.map(x=>[x.from+'|'+x.to,x.workers]));const rr=(vals,head=false)=>{const tr=rs.insertRow();for(const v of vals){const c=head?document.createElement('th'):tr.insertCell();c.textContent=v;if(head)tr.append(c)}};rr(['Skąd','Dokąd','Kalibrowany cel','Przypisano','Różnica'],true);for(const k of [...new Set([...actual.keys(),...targets.keys()])].filter(k=>{const [a,b]=k.split('|');return a!==b}).sort((a,b)=>(actual.get(b)||0)-(actual.get(a)||0))){const [a,b]=k.split('|');const n=actual.get(k)||0,t=targets.get(k);rr([name.get(a)||a,name.get(b)||b,fmt(t),fmt(n),fmt(t==null?null:n-t)])}d.append(rs);const note=document.createElement('p');note.textContent='Cele OD są dopasowane do dostępnych mieszkańców i rzeczywistych stanowisk w modelu. Po zaokrągleniu obowiązują jako ścisłe limity relacji gminnych; brak obserwacji NSP nie jest zerem. Liczby miejsc pracy nie są dopisywane automatycznie. Granice gmin nie muszą pokrywać się z obszarem symulacji.';d.append(note);const close=document.createElement('button');close.textContent='Zamknij';close.onclick=()=>d.close();d.append(close);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
});const gusSchoolReport=document.createElement('button');gusSchoolReport.type='button';gusSchoolReport.textContent='Raport kalibracji uczniów GUS';gusSchoolReport.onclick=()=>{const g=demandGenerationParameters?.gusSchoolCalibration;if(!g){alert('Najpierw wygeneruj podróże z macierzą uczniów GUS.');return}const d=document.createElement('dialog');d.style.cssText='max-width:min(1000px,94vw);max-height:85vh;overflow:auto';const h=document.createElement('h2');h.textContent='Dojazdy uczniów – '+g.schoolYear;const p=document.createElement('p');p.textContent='Bez przydziału: '+g.unassigned+' · historyczne wyjazdy poza region: '+g.externalOut+' · przyjazdy spoza regionu: '+g.externalIn+' · szkoły o nieustalonym lub innym typie: '+g.unknownSchools;d.append(h,p);if(g.catchments){const c=g.catchments,q=document.createElement('p');q.textContent='Korekty obwodów podstawówek: '+c.assigned+' / '+c.requested+' uczniów · uzupełniono do liczby SIO wykorzystując pozostały budżet: '+(c.enrolmentTopUp||0)+' · brak miejsca lub szkoły: '+c.capacityFallback+' · mieszkańcy z rozpoznanym adresem '+c.matchedResidents+' / '+c.residents+' (w tym miejscowość oszacowana przestrzennie: '+(c.inferredResidents||0)+') · niejednoznaczne obwody: '+c.overlapResidents+' mieszkańców (podział równy).';d.append(q);const dd=document.createElement('details'),ss=document.createElement('summary');ss.textContent='Korekty obwodów według szkół i źródła';dd.append(ss);for(const r of c.bySchool){const el=document.createElement('div');el.textContent=(r.name||'RSPO '+r.rspo)+': '+r.assigned+' / '+r.requested+' uczniów';dd.append(el)}for(const r of c.documents){const a=document.createElement('a');a.href=r.url;a.target='_blank';a.rel='noopener';a.textContent=r.name+' – '+r.source;const el=document.createElement('div');el.append(a);dd.append(el)}d.append(dd)}const table=document.createElement('table'),row=(v,head=false)=>{const tr=table.insertRow();for(const x of v){const c=head?document.createElement('th'):tr.insertCell();c.textContent=String(x);if(head)tr.append(c)}};const names=new Map((demandGenerationParameters?.gusCalibration?.municipalities||[]).map(x=>[x.code,x.name]));row(['Typ','Skąd','Dokąd','GUS','Cel modelu','Ręcznie','Automatycznie','Różnica'],true);for(const r of g.relations.slice().sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)))row([r.kind==='primary'?'Podstawowa':'Ponadpodstawowa',names.get(r.from)||r.from,names.get(r.to)||r.to,r.published,r.target,r.manual,r.automatic,r.delta]);const note=document.createElement('p');note.textContent='Dane obejmują tylko dojazdy między gminami; brak relacji poniżej 3 uczniów. Ręczne przypisania mają pierwszeństwo, brakujące miejsca i uczniowie nie są tworzeni. Lokalny podział grup jest szacunkiem 2:1, a cele mogą być przeskalowane według pokrycia populacji BDL.';const close=document.createElement('button');close.textContent='Zamknij';close.onclick=()=>d.close();d.append(table,note);if(g.registry){const title=document.createElement('h3');title.textContent='Wykaz SIO/RSPO: '+g.registry.matched.length+' dopasowanych generatorów (w tym '+(g.registry.added?.length||0)+' dodanych z adresu SIO), '+g.registry.matchedStudents+' uczniów; '+g.registry.unmatched.length+' niedopasowanych szkół';d.append(title);const detail=document.createElement('details'),sum=document.createElement('summary');sum.textContent='Szkoły bez pewnego dopasowania';detail.append(sum);for(const r of g.registry.unmatched){const el=document.createElement('div');el.textContent=r.name+' · '+r.locality+' '+r.street+' '+r.house+' · '+r.students+' uczniów · RSPO '+r.id+' · '+r.reason;detail.append(el)}d.append(detail);const good=document.createElement('details'),gs=document.createElement('summary');gs.textContent='Dopasowane szkoły i liczby uczniów';good.append(gs);for(const r of g.registry.matched){const el=document.createElement('div');el.textContent=r.name+' · '+r.students+' uczniów SIO · przypisano '+((poiDiagnostics[r.id]?.studentsManual||0)+(poiDiagnostics[r.id]?.studentsAutomatic||0))+' · RSPO '+r.rspoIds.join(', ');good.append(el)}d.append(good);for(const [label,rows] of [['Szkoły wprowadzone mimo niejednoznacznego OSM',g.registry.recovered],['Ręczne generatory do sprawdzenia',g.registry.manualConflicts],['Adresy SIO przyjęte mimo niepełnej geometrii gminy',g.registry.territoryFallback]]){if(!rows?.length)continue;const list=document.createElement('details'),head=document.createElement('summary');head.textContent=label+' ('+rows.length+')';list.append(head);for(const r of rows){const line=document.createElement('div');line.textContent=(r.name||r.id)+' · '+r.reason;list.append(line)}d.append(list)}}d.append(close);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();};const schoolAuditButton=make('button','Audyt generatorów szkolnych');
schoolAuditButton.onclick=()=>{
 const audit=demandGenerationParameters?.schoolGeneratorAudit||(flows.length?gusSchoolModel.generatorAudit({diagnostics:poiDiagnostics,flows,report:demandGenerationParameters?.gusSchoolCalibration?.registry,closed:demandGenerationParameters?.closedSchools,distance:dist}):null);
 if(!audit){alert('Najpierw wygeneruj podróże.');return;}
 const dialog=document.createElement('dialog');dialog.style.cssText='max-width:min(1100px,94vw);max-height:85vh;overflow:auto';
 const heading=document.createElement('h2');heading.textContent='Audyt generatorów szkolnych';
 const note=document.createElement('p');note.textContent='Podróże przed wyborem środka transportu, łącznie z powrotami. Brak RSPO nie oznacza likwidacji szkoły. Czynne filie i nierozstrzygnięte przypadki pozostają w modelu.';
 const counts=document.createElement('p'),controls=document.createElement('div'),select=document.createElement('select'),search=document.createElement('input');search.placeholder='Szukaj szkoły lub RSPO';search.setAttribute('aria-label','Szukaj szkoły lub RSPO');
 const statuses={matched:'Dopasowano do SIO',unverified:'Brak dopasowania',campus:'Czynna filia / budynek – brak podziału SIO',conflict:'Konflikt ręczny',closed:'Nieczynna – wyłączona',duplicate:'Duplikat – wyłączony','no-register':'Bez kontroli RSPO'};
 for(const [value,label] of [['issues','Do sprawdzenia / wyłączone'],['all','Wszystkie'],...Object.entries(statuses)]){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option)}
 select.setAttribute('aria-label','Status generatora');controls.append(select,search);
 const table=document.createElement('table');table.style.width='100%';
 function render(){
  const q=search.value.toLocaleLowerCase('pl'),filtered=audit.rows.filter(r=>(select.value==='all'||(select.value==='issues'?r.status!=='matched':select.value===r.status))&&[r.name,r.id,r.relatedRspo,...(r.rspoIds||[])].join(' ').toLocaleLowerCase('pl').includes(q));
  counts.textContent=(audit.registryAvailable?'Kontrola SIO wykonana. ':'Brak dopasowania do rejestru w tym przeliczeniu. ')+'Widoczne '+filtered.length+' / '+audit.rows.length+' generatorów · '+Math.round(filtered.reduce((n,r)=>n+r.trips,0)).toLocaleString('pl-PL')+' podróży/dobę';
  table.replaceChildren();const head=table.insertRow();for(const name of ['Szkoła / RSPO','Status / przyczyna','Uczniowie modelu','Deklaracja','Podróże/dobę','Mapa']){const th=document.createElement('th');th.textContent=name;head.append(th)}
  const fmt=n=>n==null?'—':Math.round(n).toLocaleString('pl-PL');
  for(const r of filtered){const row=table.insertRow();for(const value of [r.name+' · '+((r.rspoIds||[]).join(', ')||r.relatedRspo||r.id),statuses[r.status]+(r.reason?' · '+r.reason:''),fmt(r.students),fmt(r.declared),fmt(r.trips)])row.insertCell().textContent=value;const cell=row.insertCell();if(r.position){const b=make('button','Pokaż');b.onclick=()=>{dialog.close();map.setView(r.position,Math.max(map.getZoom(),16));};cell.append(b)}}
 }
 select.onchange=search.oninput=render;render();
 const close=make('button','Zamknij');close.onclick=()=>dialog.close();
 dialog.append(heading,note,counts,controls,table,close);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
};
cityBox.append(workStatus,gusWorkLabel,gusWorkStatus,gusReportButton,gusSchoolLabel,gusSchoolStatus,gusSchoolReport,schoolAuditButton,sioMapStatus,manualButton,manualInfo,clearManualFocus,medicalButton,medicalStatus,classificationButton,railButton,railStatus);citySection.append(cityBox);
const simBox=sidebarBox('Parametry symulacji');for(const i of Object.values(inputs))simBox.append(i.parentElement);
const walkingBox=sidebarBox('Dostępność piesza przystanków'),walkingLabel=document.createElement('label'),walkingNote=document.createElement('small'),walkingReset=document.createElement('button');
walkingLabel.append('Odległość (m) : dostępność (%), kolejne punkty',walkingCurve);
walkingNote.textContent='Punkty rosnąco od 0:100 do 0% (maks. 5000 m), wartości pośrednie interpolowane liniowo. Dojście i odejście mnożone; nie zmienia rozstawiania przystanków.';
const walkingChoiceLabel=document.createElement('label'),walkingChoiceNote=document.createElement('small');
walkingChoiceLabel.append('Waga dostępności w wyborze połączenia (min)',walkingChoicePenalty);
walkingChoiceNote.textContent='Dodatkowy koszt uogólniony: −waga × ln(dostępność) na każdym końcu podróży. 0 = poprzedni wybór według czasu, 30 = przy 15% dostępności około 57 min dodatkowego kosztu. To nie jest rzeczywisty czas podróży.';
walkingReset.textContent='Przywróć domyślną krzywą';walkingReset.disabled=!canEdit;
let previousWalkingCurve=walkingCurve.value,previousWalkingChoice=walkingChoicePenalty.value;
for(const i of Object.values({...travellerControls,...compositionControls})){i.addEventListener('change',()=>{if(!i.checkValidity()||generate.disabled||optimizingAll||activeEditor||recalcFreq.disabled){i.value=i.dataset.previous??i.defaultValue;alert('Zakończ obliczenia i wprowadź poprawną wartość.');return}i.dataset.previous=i.value;missedFlows=null;missedRoadCache=null;missedDrawVersion++;missedLayer.clearLayers();clearMissedFocus();missedInfo.textContent='Zmieniono wagi grup podróżnych — przelicz sieć';status.textContent='Zmieniono wagi grup podróżnych. Przelicz sieć.'});i.defaultValue=i.value}
walkingCurve.addEventListener('change',()=>{if(generate.disabled||optimizingAll||activeEditor||!parseWalkingCurve(walkingCurve.value)){walkingCurve.value=previousWalkingCurve;alert('Zakończ obliczenia i wprowadź poprawną, nierosnącą krzywą od 0:100 do 0%.');return}if(walkingCurve.value===previousWalkingCurve)return;previousWalkingCurve=walkingCurve.value;missedFlows=null;missedRoadCache=null;missedDrawVersion++;missedLayer.clearLayers();clearMissedFocus();missedInfo.textContent='Zmieniono krzywą dojścia — przelicz sieć';scheduleCoverage();status.textContent='Zmieniono dostępność pieszą. Przelicz sieć.'});
walkingReset.onclick=()=>{walkingCurve.value=defaultWalkingCurve;walkingCurve.dispatchEvent(new Event('change'))};
walkingChoicePenalty.addEventListener('change',()=>{if(generate.disabled||optimizingAll||activeEditor||walkingChoicePenalty.value===''||!walkingChoicePenalty.checkValidity()){walkingChoicePenalty.value=previousWalkingChoice;alert('Zakończ obliczenia i wprowadź wagę od 0 do 120 min.');return}if(walkingChoicePenalty.value===previousWalkingChoice)return;previousWalkingChoice=walkingChoicePenalty.value;missedFlows=null;missedRoadCache=null;missedDrawVersion++;missedLayer.clearLayers();clearMissedFocus();missedInfo.textContent='Zmieniono wagę dojścia — przelicz sieć';status.textContent='Zmieniono atrakcyjność połączeń. Przelicz sieć.'});
const directWalkLabel=document.createElement('label'),directWalkNote=document.createElement('small');directWalkLabel.append('Maks. czas całej podróży pieszej zamiast autobusu (min)',directWalkLimit);directWalkNote.textContent='0 = wyłącz. Porównanie całej drogi pieszej (z NMT) z dojściem, oczekiwaniem, jazdą i przesiadkami. Udział pieszych zmienia się płynnie, maks. 95%; przy limicie stopniowo spada do zera.';
let previousDirectWalk=directWalkLimit.value;
directWalkLimit.addEventListener('change',()=>{if(generate.disabled||optimizingAll||activeEditor||directWalkLimit.value===''||!directWalkLimit.checkValidity()){directWalkLimit.value=previousDirectWalk;alert('Zakończ obliczenia i wprowadź czas od 0 do 30 min.');return}if(directWalkLimit.value===previousDirectWalk)return;previousDirectWalk=directWalkLimit.value;missedFlows=null;missedRoadCache=null;missedDrawVersion++;missedLayer.clearLayers();clearMissedFocus();missedInfo.textContent='Zmieniono model podróży pieszych — przelicz sieć';status.textContent='Zmieniono model podróży pieszych. Przelicz sieć.'});
walkingBox.append(walkingLabel,walkingNote,walkingReset,walkingChoiceLabel,walkingChoiceNote,directWalkLabel,directWalkNote);simBox.append(walkingBox);
let municipalResult=null,municipalLossLayer=null;
const municipalButton=make('button','Analiza integracji międzygminnej'),municipalOpen=make('button','Otwórz ostatnią analizę gmin');
municipalOpen.hidden=true;municipalButton.hidden=!canEdit;
const municipalFmt=(n,d=0)=>Number.isFinite(n)?n.toLocaleString('pl-PL',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
function municipalReport(result){
 const dialog=document.createElement('dialog');dialog.style.cssText='width:min(1150px,93vw);max-height:88vh;overflow:auto;padding:20px;border:1px solid #cbd5e1;border-radius:12px;color:#173449';
 const el=(tag,text)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;return a},button=(label,fn)=>{const a=el('button',label);a.type='button';a.onclick=fn;return a},fmt=municipalFmt;
 const title=el('h2','Analiza integracji międzygminnej'),close=button('Zamknij',()=>dialog.close()),actions=el('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
 const download=()=>{const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));a.href=url;a.download='analiza-integracji-gmin-'+result.date.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 actions.append(close,button('Pobierz raport JSON',download));
 const mapLoss=(v)=>{if(municipalLossLayer){map.removeLayer(municipalLossLayer);layerControl.removeLayer(municipalLossLayer)}municipalLossLayer=L.layerGroup();const a=result.scenarios[0],b=result.scenarios[v],loss=municipalAnalysis.losses(a.groups,b.groups),max=Math.max(1,...loss.map(x=>x.n));
  for(const r of loss){const opt={color:'#be123c',weight:1+9*Math.sqrt(r.n/max),opacity:.75};const line=r.origin===r.destination?L.circleMarker(r.a,{...opt,weight:2,fillOpacity:.65,radius:4+12*Math.sqrt(r.n/max)}):L.polyline([r.a,r.b],opt);const tip=el('div',(result.names[r.origin]||r.origin)+' → '+(result.names[r.destination]||r.destination)+' · ubytek '+fmt(r.n)+' podróży/dobę');line.bindTooltip(tip);municipalLossLayer.addLayer(line)}
  municipalLossLayer.addTo(map);layerControl.addOverlay(municipalLossLayer,'Ubytki integracji '+b.id+' (relacje gmin)');dialog.close();status.textContent='Mapa ubytków A → '+b.id+' · '+loss.length+' relacji gminnych (proste linie OD, nie przebieg dróg).'};
 actions.append(button('Mapa ubytków A → B',()=>mapLoss(1)),button('Mapa ubytków A → C',()=>mapLoss(2)));
 const {scenarios:s}=result,A=s[0],B=s[1],C=s[2],diff=(v)=>A.served-v.served;
 dialog.append(title,actions,el('p','Wariant A: sieć regionalna. B: odcinki gminne z możliwymi przesiadkami. C: odcinki gminne bez podróży autobusowych między gminami (gmina początku i końca musi być ta sama).'));
 dialog.append(el('p','Liczby oznaczają podróże, nie unikalne osoby. Ta sama baza popytu: '+fmt(result.potential)+' potencjalnych podróży KZ/dobę · ID '+result.sourceId+' · KZ '+fmt(result.share,2)+'%. Udział KZ poza dojazdami kolejowymi, przed wyłączeniem nieznanych granic.'));
 const summary=el('h3','Zysk integracji: '+fmt(diff(B))+' podróży/dobę względem B; '+fmt(diff(C))+' względem C');dialog.append(summary);
 const table=(headers,rows)=>{const wrap=el('div');wrap.style.overflowX='auto';const t=el('table');t.style.cssText='border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums';const row=(values,header)=>{const tr=el('tr');for(const v of values){const td=el(header?'th':'td',v);td.style.cssText='padding:7px 10px;border-bottom:1px solid #d5dfe5;text-align:left;white-space:nowrap;'+(header?'background:#e8eff3;position:sticky;top:0;':'');tr.append(td)}t.append(tr)};row(headers,true);rows.forEach(r=>row(r,false));wrap.append(t);return wrap};
 const minutes=v=>v.served?v.groups.reduce((n,g)=>n+g.minutes,0)/v.served:NaN;
 const metrics=[['Podróże autobusowe / dobę',v=>v.served],['Udział obsłużonego popytu KZ (%)',v=>100*v.served/result.potential,1],['Z tego bezpośrednio',v=>v.direct],['Z przesiadką',v=>v.changed],['Wybrane pieszo',v=>v.walked],['Brak połączenia lub dostępu',v=>v.unserved],['Utrata przez atrakcyjność dojścia',v=>v.lostAccess],['Wejścia do autobusów',v=>v.boardings],['Średni czas podróży autobusem (min, model)',minutes,1],['Liczba usług / fragmentów',v=>v.lines],['Potrzebne pojazdy (szacunek)',v=>v.buses],['Wozokilometry (18 h/dobę)',v=>v.vehicleKm],['Względny koszt doby (bez PLN)',v=>v.cost,1],['Koszt względny / przypisana podróż',v=>v.served?v.cost/v.served:NaN,3],['Linie przeciążone (docelowe napełnienie)',v=>v.overloaded],['Bilans podróży (różnica)',v=>v.delta,3]];
 dialog.append(table(['Wskaźnik','A – regionalna','B – gminy z przesiadkami','C – gminy niezależne'],metrics.map(([label,fn,d])=>[label,...s.map(v=>fmt(fn(v),d||0))])));
 function section(label,field,name){const all=s.map(v=>municipalAnalysis.aggregate(v.groups,field)),keys=[...new Set(all.flatMap(m=>[...m.keys()]))].sort((a,b)=>(all[0].get(b)?.potential||0)-(all[0].get(a)?.potential||0));dialog.append(el('h3',label),table(['Grupa','Potencjał','A','B','C','A − B','A − C'],keys.map(k=>{const [a,b,c]=all.map(m=>m.get(k)||{potential:0,served:0});return [name(k),fmt(a.potential),fmt(a.served),fmt(b.served),fmt(c.served),fmt(a.served-b.served),fmt(a.served-c.served)]})))}
 section('Podróże według gminy początku podróży','origin',k=>result.names[k]||k);
 section('Podróże według gminy końca podróży','destination',k=>result.names[k]||k);
 section('Podróże według celu podróży','kind',k=>({work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',hospital:'Szpital',clinic:'Przychodnia',office:'Urząd',shop:'Zakupy',rail:'Kolej – dojazdy',tourism:'Turystyka',education:'Studia'}[k]||k));
 const warnings=el('p','Wyłączono we wszystkich wariantach '+fmt(result.excluded)+' podróży KZ poza rozpoznanymi granicami. Długość kierunkowych tras poza granicami: '+fmt(result.geometry.outsideKm,1)+' km; fragmenty z mniej niż 2 przystankami: '+result.geometry.droppedFragments+'; niesparowane fragmenty z szacowanym pustym powrotem: '+result.geometry.unpaired+'; linie z geometrią zastępczą bez pełnych kierunków: '+result.geometry.fallbackDirections+'.');
 dialog.append(warnings,el('p','Metoda: ten sam algorytm dojść, przesiadek i wyboru podróży pieszych dla wszystkich wariantów. Start 30 min, następnie niezależny dobór taboru i stałego taktu według kosztu oraz pojemności, potem kontrolne przypisanie. Przeciążenia pozostają jawne; przypisanie nie gwarantuje przewozu wszystkich. Brak optymalizacji lokalnego przebiegu tras od zera, zmian taryf i dodatkowej koordynacji rozkładów. Warianty B/C przycinają istniejące przebiegi do gmin, zachowując istniejące przystanki; przesiadki B tylko, gdy pozwala na to pieszy graf. Szacunek 18 h kursowania, nie plan rozkładu ani budżet w PLN.'));
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
}
municipalOpen.onclick=()=>{if(municipalResult)municipalReport(municipalResult)};
municipalButton.onclick=async()=>{
 if(!canEdit||generate.disabled||optimizingAll||activeEditor||recalcAssigning||demandGenerating||demandRestorePending){alert('Zakończ obliczenia lub edycję i poczekaj na wczytanie danych.');return}
 if(!lines.length||!flows.length||workDemandVersion!==workDemandModel.VERSION){alert('Wczytaj sieć i wygeneruj aktualne podróże.');return}
 if(!occupancy.checkValidity()||!modeShare.checkValidity()||!(Number(occupancy.value)>0&&Number(modeShare.value)>0)||Object.values({...travellerControls,...compositionControls}).some(i=>!i.checkValidity())){alert('Sprawdź parametry udziału KZ, grup i napełnienia.');return}
 if(!confirm('Porównać 3 warianty na tym samym popycie? Każdy wariant wykona do 2 pełnych przypisań. Analiza może potrwać; nie zmienia zapisanej sieci.'))return;
 const locks=[...new Set([municipalButton,municipalOpen,generate,recalcFreq,run,...Object.values(settingControls)])],old=locks.map(i=>i.disabled);locks.forEach(i=>i.disabled=true);recalcAssigning=true;
 try{
  await netStage('Integracja · wczytywanie granic gmin');const response=await fetch('/api/admin-boundaries.php',{cache:'no-store'});if(!response.ok)throw Error('Granice gmin: HTTP '+response.status);const territory=municipalAnalysis.territories(await response.json());
  await netStage('Integracja · przygotowanie tras gminnych');synchronizeStops(lines);const net=municipalAnalysis.networks(lines,territory,lineStops);if(!net.integrated.length||!net.local.length)throw Error('Nie udało się utworzyć tras gminnych z co najmniej dwoma przystankami.');
  await netStage('Integracja · jednolity popyt i klasyfikacja gmin');
  const modal=transitShareModel(),{weighted,audit}=demandAuditModel.capture(flows,modal,key,poiDiagnostics,{modeShare:Number(modeShare.value),sourceDate:poiCalculatedAt});
  const known=[],points=new Map();let potential=0;
  for(const f of weighted){if(key(f.a)===key(f.b))continue;const originMunicipality=territory.locate(f.a),destinationMunicipality=territory.locate(f.b);if(!originMunicipality||!destinationMunicipality)continue;
   known.push({...f,originMunicipality,destinationMunicipality});potential+=f.n;points.set(key(f.a),f.a);points.set(key(f.b),f.b);
  }
  if(!(potential>0))throw Error('Brak popytu w rozpoznanych granicach gmin.');
  const occ=Number(occupancy.value)/100,walking=walkingAccessModel(),args={points:[...points],curve:walking.points,choicePenalty:walkingChoiceWeight(),directWalkLimit:directWalkMinutes()};
  const scenarios=[];
  for(const [id,mode,base] of [['A','integrated',net.integrated],['B','transfer',net.local],['C','isolated',net.local]]){
   const services=base.map(s=>({...s,interval:30,type:'mini'})),routing=municipalAnalysis.plans(services),pass=(p,label)=>assignInWorker(p,known,1,(stage,n,total)=>netStage('Integracja '+id+' · '+label+' · '+stage,n,total),{...args,analysisMode:mode});
   let assigned=await pass(routing,'30 min'),peaks=services.map(()=>0);
   routing.forEach((p,i)=>{peaks[p.parent]=Math.max(peaks[p.parent],municipalAnalysis.peak(assigned.plans[i]))});
   services.forEach((s,i)=>Object.assign(s,municipalAnalysis.selectFleet(s,peaks[i],fleetTypes,occ,servicePeriodModel.TACTS,servicePeriodModel.fleetAllowed)));
   const finalRouting=municipalAnalysis.plans(services);if(services.some(s=>s.interval!==30)){assigned=null;assigned=await pass(finalRouting,'weryfikacja taktów')}
   const check=demandAuditModel.verify({...audit,potential},assigned);if(!check.valid)throw Error('Wariant '+id+' – naruszenie bilansu: '+check.delta.toFixed(5));
   const summary=municipalAnalysis.stats(assigned,services,finalRouting,fleetTypes,occ);const groupsTotal=summary.groups.reduce((n,g)=>n+g.served,0);if(Math.abs(groupsTotal-summary.served)>check.tolerance)throw Error('Wariant '+id+' – niespójny bilans grup gminnych');
   scenarios.push({id,...summary,delta:check.delta});
  }
  municipalResult={version:1,date:new Date().toISOString(),sourceId:audit.weightedId,share:modal.summary.actual,potential,excluded:Math.max(0,audit.potential-potential),geometry:{outsideKm:net.outsideKm,droppedFragments:net.droppedFragments,unpaired:net.unpaired,fallbackDirections:net.fallbackDirections},names:Object.fromEntries(territory.units),scenarios};municipalOpen.hidden=false;municipalReport(municipalResult);status.textContent='Analiza integracji: A '+municipalFmt(scenarios[0].served)+' · B '+municipalFmt(scenarios[1].served)+' · C '+municipalFmt(scenarios[2].served)+' podróży/dobę. Projekt bez zmian.';
 }catch(e){console.error(e);status.textContent='Analiza integracji: '+e.message;alert(status.textContent)}
 finally{recalcAssigning=false;locks.forEach((i,j)=>i.disabled=old[j]);netProgress.hidden=netProgressText.hidden=true;assignmentAccessCache=null;assignmentGeometryCache=null;if(map.hasLayer(missedLayer))scheduleMissedRoad();}
};


function generatorRankingData(){
 if(!flows.length)return [];
 const share=transitShareModel();
 if(generatorRankCache?.flows===flows&&generatorRankCache.diagnostics===poiDiagnostics&&generatorRankCache.share===share)return generatorRankCache.rows;
 const rows=generatorRankingModel.aggregate(flows,{diagnostics:poiDiagnostics,share,key});
 generatorRankCache={flows,diagnostics:poiDiagnostics,share,rows};return rows;
}
function generatorRankingSignature(){return JSON.stringify([modeShare.value,dynamicShare.checked,travellerWeights(),travellerComposition(),generatorOverrides])}
function generatorMapPopup(row,kind='all'){
 if(!row.p)return;map.setView(row.p,17);
 const box=document.createElement('div'),title=document.createElement('strong'),text=document.createElement('p'),show=document.createElement('button');
 title.textContent=row.name;text.textContent='Podróże/dobę: '+row.raw.toLocaleString('pl-PL',{maximumFractionDigits:1})+' · potencjał KZ: '+row.potential.toLocaleString('pl-PL',{maximumFractionDigits:1});
 box.append(title,text);show.type='button';show.textContent='Pokaż potoki generatora';show.onclick=()=>{manualFocus=key(row.p);manualPoiFocus=new Set(row.ids);clearManualFocus.hidden=false;bounds=null;outline.clearLayers();allDay.checked=true;filter.value=kind==='all'?'all':kind;map.closePopup();draw()};box.append(show);
 if(/^(node|way|relation)\/\d+$/.test(row.id)){const a=document.createElement('a');a.href='https://www.openstreetmap.org/'+row.id;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Obiekt w OpenStreetMap';a.style.display='block';box.append(a)}
 if(!globalThis.window?.designerOpenObjectById?.(row.id,row.p,kind==='all'?null:show))L.popup().setLatLng(row.p).setContent(box).openOn(map);
}
function makeGeneratorRanking(){
 const box=sidebarBox('Największe generatory ruchu'),metric=document.createElement('select'),kind=document.createElement('select'),search=document.createElement('input'),note=document.createElement('p'),rows=document.createElement('div'),more=document.createElement('button'),showAll=document.createElement('button');
 const makeSelect=(select,items,label)=>{select.setAttribute('aria-label',label);select.style.cssText='width:100%;margin:4px 0';for(const [v,t] of items){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)}};
 makeSelect(metric,[['potential','Według potencjału KZ'],['raw','Według wszystkich podróży']],'Sortowanie generatorów');
 makeSelect(kind,[['all','Wszystkie cele'],...Object.entries(generatorRankingModel.LABELS)],'Cel podróży');
 search.type='search';search.placeholder='Szukaj generatora';search.style.cssText='width:100%;box-sizing:border-box';note.style.cssText='font-size:11px;color:#64748b';more.type='button';more.textContent='Pokaż więcej';more.hidden=true;
 showAll.type='button';showAll.textContent='Pokaż wszystkie';showAll.hidden=true;box.append(metric,kind,search,note,rows,more,showAll);
 const v={box,metric,kind,search,note,rows,more,showAll,limit:50,data:[],source:null,diagnostics:null,signature:null,version:0};
 function format(n){return Math.round(n).toLocaleString('pl-PL')}
 v.render=()=>{
  const ranked=generatorRankingModel.rank(v.data,{kind:kind.value,metric:metric.value,query:search.value});
  rows.replaceChildren();if(!ranked.length){note.textContent=flows.length?'Brak generatorów spełniających filtry.':'Brak potoków – najpierw wygeneruj podróże.';more.hidden=showAll.hidden=true;return}
  note.textContent='Doba · KZ = potencjał przed wyborem dojścia i przypisaniem do linii · '+Math.min(v.limit,ranked.length)+' / '+ranked.length+' obiektów';
  for(const [i,r] of ranked.slice(0,v.limit).entries()){
   const item=document.createElement('div'),name=document.createElement(r.p?'button':'span'),line=document.createElement('div'),caption=document.createElement('small');
   item.style.cssText='padding:6px 0;border-bottom:1px solid #8883';
   name.textContent=(i+1)+'. '+r.name;name.style.cssText='display:block;width:100%;text-align:left;overflow-wrap:anywhere;font-weight:600';
   if(r.p){name.type='button';name.title='Pokaż generator na mapie';name.style.cssText+=';background:none;border:0;padding:0;color:#2563eb;text-decoration:underline;cursor:pointer';name.onclick=()=>generatorMapPopup(r,kind.value)}
   line.textContent='KZ: '+format(r.potential)+' · wszystkie: '+format(r.raw);line.style.cssText='font-variant-numeric:tabular-nums;font-size:12px';
   caption.textContent=r.kinds.map(k=>generatorRankingModel.LABELS[k.kind]||k.kind).join(', ')+(r.p?'':' · brak lokalizacji');caption.style.color='#64748b';
   item.append(name,line,caption);rows.append(item);
  }
  more.hidden=showAll.hidden=ranked.length<=v.limit;
 };
 const filterChanged=()=>{v.limit=50;v.render()};metric.onchange=kind.onchange=search.oninput=filterChanged;more.onclick=()=>{v.limit+=50;v.render()};showAll.onclick=()=>{v.limit=Infinity;v.render()};box.addEventListener('toggle',()=>{if(box.open)refreshGeneratorRanking()});
 return v;
}
function refreshGeneratorRanking(){
 const v=generatorRankingView;if(!v?.box.open)return;
 const signature=generatorRankingSignature();if(v.source===flows&&v.diagnostics===poiDiagnostics&&v.signature===signature)return;
 v.source=flows;v.diagnostics=poiDiagnostics;v.signature=signature;const version=++v.version;v.note.textContent='Obliczanie rankingu generatorów…';v.rows.replaceChildren();v.more.hidden=v.showAll.hidden=true;
 setTimeout(()=>{if(version!==v.version)return;try{v.data=generatorRankingData();v.render()}catch(e){v.note.textContent='Błąd rankingu generatorów: '+e.message;v.source=null;console.error(e)}},0);
}

const statsSection=sidebarSection('Statystyki'),statsBox=sidebarBox('Wyniki i filtry potoków');
statsBox.append(hour,info,filter,ml,al,direction,area,clear,chart,rl,reportButton,municipalButton,municipalOpen,fleetSummary,gapInfo);generatorRankingView=makeGeneratorRanking();statsSection.append(statsBox,generatorRankingView.box);
for(const i of [modeShare,dynamicShare,...Object.values(travellerControls),...Object.values(compositionControls)])i.addEventListener('change',refreshGeneratorRanking);
const ioSection=sidebarSection('Import / Eksport'),ioBox=sidebarBox('Pliki i zapis projektu');ioBox.append(csv,exportDemand,exportSvg,exportBook,exportFacebook,exportMissed,projectExport,projectImport,publishNetwork,syncStatus,retrySave,backupSave,savedStatus);ioSection.append(ioBox);
const linesSection=sidebarSection('Linie');linesSection.append(newLine,filterBox,listDetails,stopFilterLabel,stopCountLabel,bulkRemove);
const simHeading=panel.querySelector('h2');simHeading.textContent='Symulacja podróży';for(const i of [modeShare,dynamicShare]){const next=i.nextElementSibling;if(next?.tagName==='SPAN'){const l=document.createElement('label');l.append(next.textContent.trim()+' ',i);next.remove();travellersBox.prepend(l)}}simBox.append(travellersBox);panel.append(simBox,preschoolStatus,officeStatus,run);run.textContent='Generuj potoki';
network.querySelector('h2').textContent='Projekt sieci';const netBox=sidebarBox('Parametry i narzędzia sieci');for(const el of [...network.children])if(el.tagName!=='H2'&&el!==generate&&el!==recalcFreq&&el!==slimButton&&el!==balanceMode&&el!==status)netBox.append(el);const balanceLabel=document.createElement('label');balanceLabel.textContent='Model przeliczania sieci';balanceMode.style.cssText='display:block;width:100%;margin-top:4px;box-sizing:border-box';balanceLabel.append(balanceMode);network.append(netBox,generate,balanceLabel,recalcFreq,slimButton,status);generate.textContent='Generuj sieć';recalcFreq.textContent='Przelicz sieć';
sidebar.append(citySection,panel,network,linesSection,statsSection,ioSection);
for(const b of [run,generate,recalcFreq])b.style.cssText+=';width:100%;font-weight:bold;margin-top:8px';
try{const r=await fetch('/api/bus-network.php',{cache:'no-store'}),data=await r.json();if(!r.ok)throw Error(data.error||'HTTP '+r.status);serverRevision=data.revision;serverReady=true;if(Array.isArray(data.lines)){if(canEdit&&persistedNetwork&&persistedNetwork!==JSON.stringify(data.lines))alert('Na komputerze jest inna stara sieć. Zachowano ją do ręcznego odzyskania; wczytano wersję serwerową.');lines=data.lines;if(canEdit){persistedNetwork=JSON.stringify(lines);if(localStorage.getItem('designer-bus-network-v1')===persistedNetwork)localStorage.removeItem('designer-bus-network-v1')}syncStatus.textContent='Sieć z serwera · wersja '+serverRevision}else if(canEdit&&lines.length){if(confirm('Przenieść istniejącą lokalną sieć na serwer?'))await queueServerSave(JSON.stringify(lines));else{lines=[];serverReady=false;syncStatus.textContent='Migracja odłożona — odśwież stronę, aby ją wykonać'}}else{lines=[];syncStatus.textContent='Brak zapisanej sieci na serwerze'}}catch(e){syncStatus.textContent='Nie wczytano sieci z serwera: '+e.message;lines=[]}
const settingControls={...inputs,gusWork,gusSchool,walkingCurve,walkingChoicePenalty,directWalkLimit,count,minKm,preferredKm,maxKm,coverageShare,threshold,access,minAccess,densityScale,modeShare,dynamicShare,...travellerControls,...compositionControls,fleetCost,occupancy,balanceMode,generationMode,generationCost,generationLoss,slimLoss,slimThreshold,compactFeeders,autoSlim,tolerance,hour,filter,min,allDay,direction,roadMode,show,minDemand};let settingsQueue=Promise.resolve();function settingsPayload(){return {controls:Object.fromEntries(Object.entries(settingControls).map(([k,i])=>[k,i.type==='checkbox'?i.checked:i.value])),medicalVersion:medicalDemandModel.VERSION,medicalOverrides,officeOverrides,shopOverrides,generatorOverrides,railOverrides,sioOrigins,mandatory,listOpen:listDetails.open,reports:{previous:previousReport,latest:latestReport}}}function saveSettings(){if(!canEdit||!stateLoaded.settings)return;const payload=JSON.parse(JSON.stringify(settingsPayload()));settingsQueue=settingsQueue.then(()=>writeState('settings',{...payload,medicalOverrides,officeOverrides,shopOverrides,generatorOverrides,railOverrides,sioOrigins})).catch(e=>{savedStatus.textContent='Nie zapisano ustawień: '+e.message})}
if(canEdit)try{const saved=await readState('settings');if(saved){previousReport=saved.reports?.previous||null;latestReport=saved.reports?.latest||null;for(const [k,v] of Object.entries(saved.controls||{})){const i=settingControls[k];if(i){if(i.type==='checkbox')i.checked=!!v;else i.value=v}}railOverrides=railDemandModel.normalize(saved.railOverrides);medicalOverrides=medicalDemandModel.normalize(saved.medicalOverrides);officeOverrides=publicOfficeModel.normalizeOverrides(saved.officeOverrides);shopOverrides=retailDemandModel.normalize(saved.shopOverrides);generatorOverrides=travellerShareModel.normalizeOverrides(saved.generatorOverrides);sioOrigins=gusSchoolModel.normalizeOrigins(saved.sioOrigins);if(saved.medicalVersion!==medicalDemandModel.VERSION){for(const k of ['hospital','clinic'])if(Number(inputs[k].value)>fields[k][1])inputs[k].value=fields[k][1]}for(const i of Object.values({...travellerControls,...compositionControls})){if(!i.checkValidity())i.value=i.defaultValue;i.dataset.previous=i.value}walkingCurve.value=restoredWalkingCurve(walkingCurve.value);previousWalkingCurve=walkingCurve.value;walkingChoicePenalty.value=walkingChoiceWeight();previousWalkingChoice=walkingChoicePenalty.value;directWalkLimit.value=directWalkMinutes();previousDirectWalk=directWalkLimit.value;listDetails.open=!!saved.listOpen;for(const m of saved.mandatory||[]){mandatory.push(m);L.circleMarker(m.p,{color:'#111827',radius:7}).addTo(mandatoryLayer)}if(saved.medicalVersion!==medicalDemandModel.VERSION)saveSettings()}else {for(const k of ['hospital','clinic'])if(Number(inputs[k].value)>fields[k][1])inputs[k].value=fields[k][1];await writeState('settings',settingsPayload())}localStorage.removeItem('designer-demand-v1');localStorage.removeItem('designer-line-list-open');for(const i of Object.values(settingControls))i.addEventListener('change',saveSettings);for(const k of ['hospital','clinic','hospitalDistance','clinicDistance'])inputs[k].addEventListener('change',updateMedicalStatus);updateMedicalStatus();listDetails.addEventListener('toggle',saveSettings)}catch(e){savedStatus.textContent='Nie wczytano ustawień: '+e.message}
try{renderNet()}catch(e){console.error('Bus network initialization',e);status.textContent='Błąd odczytu sieci: '+e.message}
// Restore demand without eagerly constructing the road graphs.
run.disabled=true;
try{const saved=await demandSnapshot();if(!demandStarted&&saved?.version===2&&Array.isArray(saved.flows)&&Array.isArray(saved.residentialHubs)){flows=saved.flows;railSnapshotSignature=saved.railSignature??null;railSummary=saved.railSummary??null;updateRailStatus();medicalSnapshotSignature=saved.medicalSignature??null;medicalSummary=saved.medicalSummary??null;updateMedicalStatus();demandGenerationParameters=saved.parameters||null;const g=demandGenerationParameters?.gusCalibration;if(g)gusWorkStatus.textContent='Ostatnie potoki: '+g.mode+(g.year?' '+g.year+' · macierz '+(g.matrixYear||'brak'):'');workDemandVersion=saved.workDemandVersion??0;officeMissingVisits=saved.officeMissingVisits??null;poiDiagnostics=saved.poiDiagnostics||{};poiCalculatedAt=saved.savedAt;residentialHubs=saved.residentialHubs;scheduleCoverage();workSummary=saved.workSummary||'';workStatus.textContent=workSummary+(workDemandVersion!==workDemandModel.VERSION?' · UWAGA: stary model podróży – wygeneruj podróże ponownie.':'');savedStatus.textContent+=(savedStatus.textContent?' · ':'')+'Przywrócono '+flows.length+' rekordów: '+new Date(saved.savedAt).toLocaleString('pl-PL');draw()}else if(canEdit){savedStatus.textContent='Brak potoków zarówno na serwerze, jak i w starym cache IndexedDB.'}}catch(e){savedStatus.textContent='Nie odczytano zapisanej symulacji: '+e.message}finally{
 try{const sioReady=refreshSioSchools();if(canEdit)await restoreMissedSnapshot();await refreshRailStations();await sioReady}
 finally{run.disabled=false;demandRestorePending=false;if(map.hasLayer(missedLayer))scheduleMissedRoad()}
}
})();