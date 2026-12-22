import {refugeSpecies,refugeObservedIds,refugeChecklist,refugeRarity,refugeTierRank,refugeOccurrence} from './refuge-species.js';
import {REFUGE_UNITS,REFUGE_SOURCES,guideVisits,visitsForSpecies,monthlyObservations,refugeStats,refugeRecommendations,refugeLookFor,seasonalHint,refugeBirdLevel,refugeBirdDescription,cycleRefugeSighting,greatSightings,refugeVisitScore,visitOn,visitRecap,refugeHeatLevel} from './refuge-data.js';
import {foldText} from './reliability.js';
import {localDateKey,plural} from './navigation.js';
export const refugeHref=(id,view='')=>'#/refuge/'+id+(view?'/'+view:'');
const monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export function renderRefuge(entry,trip,route,ui){
 const {h,link,image,main,back,ask,dateLabel,visits,save,remove,uid,upload,showPhotos,importLegacy}=ui;
 const root=refugeHref(entry.id),today=localDateKey(),month=Number(today.slice(5,7)),catalog=(trip.wildlife?.species||[]).filter(s=>s.kind==='fauna'),byId=new Map(catalog.map(s=>[s.id,s])),history=guideVisits(visits,entry.id),stats=refugeStats(history,today.slice(0,4)),seen=refugeObservedIds(history),all=refugeSpecies(catalog,history);
 const lookFor=refugeLookFor(refugeRecommendations(all,history,month));
 const speciesHref=s=>'#/wildlife/'+entry.id+'/'+(trip.wildlife.browseByArea?'region-'+s.areaIds[0]:s.kind)+'/'+s.id;
 const photo=s=>{const p=s?.photos?.[0];return p?image(p.thumbnailUrl||p.url,s.name,'',p.url):h('div',{class:'refuge-placeholder','aria-hidden':'true'},'◉');};
 const btn=(label,onclick,primary=false)=>h('button',{type:'button',class:'button'+(primary?' primary':''),onclick},label);
 const section=(title,...children)=>h('section',{class:'panel refuge-panel'},h('h2',{},title),...children);
 const go=view=>{location.hash=refugeHref(entry.id,view).slice(1);};
 const visitRow=v=>link([h('div',{},h('strong',{},dateLabel(v.date)),h('p',{class:'muted'},v.unit+(v.time?' · '+v.time:''))),h('div',{class:'refuge-visit-result'},h('span',{},v.sightings.length+' species'),greatSightings(v)?h('span',{class:'refuge-great-label'},'★ '+greatSightings(v)+' great'):null)],refugeHref(entry.id,v.id),{class:'refuge-visit-row'});
 const current=history.find(v=>v.id===route.day);
 if(route.day==='new'||(current&&route.attraction==='edit')){
  // Logging again on the same day carries on with that day's visit.
  const existing=current||visitOn(history,today),visitId=existing?.id||uid(),others=history.filter(v=>v.id!==visitId);
  const selected=new Map((existing?.sightings||[]).map(s=>[s.speciesId,{...s}])),photos=[...(existing?.photos||[])],now=new Date(),clock=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  let stored=Boolean(existing),deleted=false,queued=false,saving=Promise.resolve(),noteTimer,uploading=0;
  const date=h('input',{type:'date',value:existing?.date||today,max:today}),time=h('input',{type:'time',value:existing?.time??clock}),unit=h('select',{},...REFUGE_UNITS.map(u=>h('option',{value:u},u)));unit.value=existing?.unit||REFUGE_UNITS[0];
  const notes=h('textarea',{rows:3,maxlength:5000,placeholder:'Anything notable about this visit'});notes.value=existing?.notes||'';
  const err=h('p',{class:'error',role:'alert'}),done=btn('Done',finish,true),grid=h('div',{class:'refuge-checklist'}),counts=h('div',{class:'refuge-counts'}),gallery=h('div',{class:'refuge-attachments'}),heading=h('p',{class:'muted'});
  const search=h('input',{type:'search',placeholder:'Search all animals','aria-label':'Search all animals'}),month=()=>Number((date.value||today).slice(5,7));
  // Every change is saved on this device straight away and synced when online, so closing the app loses nothing.
  function persist(){if(queued)return;queued=true;saving=saving.then(write);}
  async function write(){
   queued=false;if(deleted)return;err.textContent='';
   if(!date.value||date.value>today){err.textContent='Choose a valid visit date.';return;}
   const value={id:visitId,guideId:entry.id,date:date.value,time:time.value,unit:unit.value,complete:existing?existing.complete:true,sightings:[...selected.values()],notes:notes.value,photos:[...photos],createdAt:existing?.createdAt||now.getTime(),updatedAt:Date.now()};
   try{if(!existing&&!value.sightings.length&&!value.notes.trim()&&!photos.length){if(stored){await remove(value);stored=false;}return;}await save(value);stored=true;}
   catch(e){err.textContent=e.message||'Could not save this visit.';}
  }
  async function finish(){clearTimeout(noteTimer);persist();await saving;if(!err.textContent)location.replace(refugeHref(entry.id,stored?visitId:''));}
  const reflectTotals=()=>{
   const great=[...selected.values()].filter(s=>s.great===true).length;done.textContent=selected.size?'Done · '+selected.size+' species'+(great?' · ★ '+great:''):'Done';
   heading.textContent=(date.value===today?'Today':dateLabel(date.value||today))+' · Tap for seen, again for great, again to clear. Saves as you tap.';
   counts.replaceChildren(...[...selected.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(s=>{const count=h('input',{type:'number',min:1,max:1000000,step:1,placeholder:'Optional',value:s.count??'','aria-label':'Count of '+s.name});count.onchange=()=>{const n=Number(count.value);s.count=Number.isSafeInteger(n)&&n>=1&&n<=1000000?n:null;count.value=s.count??'';persist();};return h('label',{},h('span',{},s.name),count);}));
  };
  const tile=(s,tag='')=>{
   const mark=h('span',{class:'refuge-tile-check','aria-hidden':'true'}),element=h('button',{type:'button',class:'refuge-tile','data-refuge-species':s.id},photo(s),h('span',{class:'refuge-tile-label'},s.name,tag?h('small',{},tag):null),mark);
   const reflect=()=>{const sighting=selected.get(s.id),great=sighting?.great===true;element.classList.toggle('selected',!!sighting);element.classList.toggle('great',great);element.setAttribute('aria-pressed',String(!!sighting));mark.textContent=great?'★':'✓';};reflect();
   element.onclick=()=>{const next=cycleRefugeSighting(selected.get(s.id),s);if(next)selected.set(s.id,next);else selected.delete(s.id);reflect();reflectTotals();persist();};return element;
  };
  const matches=(s,q)=>[s.name,s.scientificName,...(s.aliases||[])].some(name=>foldText(name).includes(q));
  // The list holds what is likely this month. Search covers every animal in the field guide.
  const draw=()=>{
   const q=foldText(search.value.trim()),groups=refugeChecklist(catalog,others,month()),listed=new Set(groups.flatMap(g=>g.species.map(s=>s.id))),label=text=>h('h2',{class:'refuge-group'},text);
   if(q){
    const found=catalog.filter(s=>matches(s,q)).sort((a,b)=>listed.has(b.id)-listed.has(a.id)||refugeTierRank(refugeOccurrence(b,month())?.tier)-refugeTierRank(refugeOccurrence(a,month())?.tier)||a.name.localeCompare(b.name)).slice(0,30);
    grid.replaceChildren(...found.map(s=>tile(s,listed.has(s.id)?'':refugeRarity(s,month()))));
    if(!found.length){const text=search.value.trim();grid.append(h('div',{class:'refuge-none'},h('p',{class:'muted'},'No animal called “'+text+'” in your field guide.'),btn('Add it to the visit notes',()=>{notes.value=(notes.value.trim()?notes.value.trim()+'\n':'')+'Also saw: '+text;details.open=true;search.value='';draw();persist();})));}
    return;
   }
   const extra=[...selected.keys()].filter(id=>!listed.has(id)&&byId.has(id)).map(id=>byId.get(id));
   grid.replaceChildren(...(extra.length?[label('Added by you'),...extra.map(s=>tile(s))]:[]),...groups.flatMap(g=>[label(g.label),...g.species.map(s=>tile(s))]));
  };
  const drawPhotos=()=>gallery.replaceChildren(...photos.map((p,i)=>h('div',{},h('button',{type:'button',onclick:()=>showPhotos(photos,i,'Refuge visit')},image(p.thumbnailUrl,'Refuge visit','',p.url)),btn('Remove',()=>{photos.splice(i,1);drawPhotos();persist();}))),...(uploading?[h('p',{class:'muted'},'Uploading…')]:[]));
  const attachment=h('input',{type:'file',accept:'image/*',multiple:true,class:'sr-only'});
  attachment.onchange=async()=>{const files=[...attachment.files].slice(0,Math.max(0,10-photos.length));attachment.value='';if(!files.length)return;uploading++;drawPhotos();let failed='';try{photos.push(...await upload(visitId,files));persist();}catch(e){failed=(e.message||'The photo could not be uploaded.')+' Your checklist is saved.';}finally{uploading--;drawPhotos();}await saving;if(failed)err.textContent=failed;};
  notes.oninput=()=>{clearTimeout(noteTimer);noteTimer=setTimeout(persist,400);};notes.onchange=()=>{clearTimeout(noteTimer);persist();};
  time.onchange=unit.onchange=persist;date.onchange=()=>{draw();reflectTotals();persist();};search.oninput=draw;
  const details=h('details',{class:'refuge-details'},h('summary',{},'Date, notes, photos and counts'),h('div',{class:'refuge-fields'},h('label',{},'Date',date),h('label',{},'Time',time),h('label',{},'Unit',unit)),h('label',{class:'field-label'},'Notes',notes),btn('Attach photos',()=>attachment.click()),attachment,gallery,h('h3',{},'Animal counts'),counts,existing?btn('Delete visit',async()=>{if(!await ask('Delete this visit?','This removes its sightings from your refuge history.','Delete'))return;deleted=true;await saving;try{await remove(existing);location.replace(root);}catch(e){deleted=false;err.textContent=e.message;}}):null);
  const missing=[...selected.values()].filter(s=>!byId.has(s.speciesId));
  drawPhotos();reflectTotals();draw();
  main.replaceChildren(back('Refuge',root),h('h1',{},'What did you see?'),heading,search,grid,details,missing.length?h('p',{class:'muted'},'Also saved, no longer in the field guide: '+missing.map(s=>s.name).join(', ')):null,h('div',{class:'refuge-save'},err,done));return;
 }
 if(current){
  const recap=visitRecap(current,history),counted=s=>s.count?s.count+' counted':'';
  const seenTile=s=>{const species=byId.get(s.speciesId),inside=[photo(species),h('span',{class:'refuge-tile-label'},s.name,counted(s)?h('small',{},counted(s)):null),s.great?h('span',{class:'refuge-tile-check','aria-hidden':'true'},'★'):null],cls='refuge-tile selected'+(s.great?' great':'');return species?link(inside,speciesHref(species),{class:cls}):h('div',{class:cls},...inside);};
  const block=(title,list)=>list.length?[h('h2',{class:'refuge-group'},title),...list.map(seenTile)]:[];
  main.replaceChildren(back('Refuge',root),h('h1',{},current.date===today?'Today’s visit':dateLabel(current.date)),h('p',{class:'muted'},current.unit+(current.time?' · '+current.time:'')),
   h('div',{class:'refuge-stats refuge-recap'},...[[current.sightings.length,'Species'],[recap.greatCount,'Great'],...(recap.firstVisit?[]:[[recap.first.length,'First time']])].map(([n,label])=>h('div',{},h('strong',{},n),h('span',{},label)))),
   recap.firstVisit&&current.sightings.length?h('p',{class:'muted'},'This is your first logged visit.'):null,
   h('div',{class:'refuge-checklist'},...block('First time here',recap.first),...block('Great sightings',recap.great),...block(recap.first.length||recap.great.length?'Also seen':'Seen',recap.others)),
   current.notes?h('section',{class:'panel refuge-panel'},h('h2',{},'Notes'),h('p',{class:'refuge-notes'},current.notes)):null,
   current.photos.length?h('div',{class:'refuge-attachments'},...current.photos.map((p,i)=>h('button',{type:'button',onclick:()=>showPhotos(current.photos,i,'Refuge visit')},image(p.thumbnailUrl,'Refuge visit','',p.url)))):null,
   h('div',{class:'toolbar'},link('Edit visit',refugeHref(entry.id,current.id+'/edit'),{class:'button'}),link('Refuge home',root,{class:'button'})));return;
 }
 if(route.day==='history'){const status=h('p',{class:'muted','aria-live':'polite'}),importButton=btn('Import older refuge visits',async()=>{importButton.disabled=true;try{const count=await importLegacy();if(count)go('');else status.textContent='No additional visits imported.';}catch(e){status.textContent=e.message;}finally{importButton.disabled=false;}});main.replaceChildren(back('Refuge',root),h('h1',{},'Visit history'),...history.map(visitRow),!history.length?h('p',{class:'muted'},'No visits recorded yet.'):null,importButton,status);return;}
 if(route.day==='calendar'){
  const mode=h('select',{'aria-label':'Calendar data'},h('option',{value:'personal'},'My observations'),h('option',{value:'expected'},'Seasonal guidance')),table=h('div',{class:'refuge-calendar'}),query=h('input',{type:'search',placeholder:'Find a species'});const draw=()=>{const expected=mode.value==='expected',q=foldText(query.value.trim());table.replaceChildren();const rows=all.filter(s=>(!q||foldText(s.name).includes(q))&&(expected?Boolean(refugeOccurrence(s,1))&&months.some((_,m)=>seasonalHint(s,m+1)||refugeBirdLevel(s,m+1)!==null):visitsForSpecies(history,s.id).length)).sort((a,b)=>a.name.localeCompare(b.name));const header=h('div',{class:'refuge-calendar-row refuge-calendar-head'},h('span',{class:'refuge-calendar-name'},'Species'),...months.map(m=>h('span',{},m[0])));table.append(header);for(const s of rows){const values=monthlyObservations(history,s.id);table.append(h('div',{class:'refuge-calendar-row'},link(s.name,speciesHref(s),{class:'refuge-calendar-name'}),...months.map((m,i)=>{const v=values[i],hint=seasonalHint(s,i+1),level=expected?(refugeBirdLevel(s,i+1)??(hint?3:0)):refugeHeatLevel(v);return h('span',{class:'refuge-month level-'+level,title:expected?(refugeBirdDescription(s,i+1)||hint||'No published guidance'):v.observed+' sightings · '+v.great+' great · '+plural(v.visits,'visit'),'aria-label':m+': '+(expected?(refugeBirdDescription(s,i+1)||hint||'Unknown'):v.observed+' seen, '+v.great+' great, '+plural(v.visits,'visit'))},expected?((refugeBirdLevel(s,i+1)??(hint?3:0))>0?'•':''):(v.visits?String(v.observed)+(v.great?'★':''):'·'));})));}if(!rows.length)table.append(h('p',{class:'muted'},'No matching observations yet.'));};mode.onchange=query.oninput=draw;draw();main.replaceChildren(back('Refuge',root),h('h1',{},'Seasonal wildlife'),h('div',{class:'refuge-calendar-controls'},mode,query),h('p',{class:'muted'},'Each number is how many visits you saw it on that month. A dot means no visits yet, and gold marks months with great sightings.'),table,h('div',{class:'refuge-links'},link('Published seasonal guidance ↗',REFUGE_SOURCES.season),link('Refuge bird checklist (June 2026) ↗',REFUGE_SOURCES.checklist),link('USFWS wildlife inventory ↗',REFUGE_SOURCES.wildlife)));return;
 }
 if(route.day==='stats'){const rows=all.map(s=>({s,visits:visitsForSpecies(history,s.id)})).filter(x=>x.visits.length).sort((a,b)=>b.visits.reduce((n,v)=>n+(v.sightings.find(y=>y.speciesId===b.s.id)?.great?3:1),0)-a.visits.reduce((n,v)=>n+(v.sightings.find(y=>y.speciesId===a.s.id)?.great?3:1),0)||a.s.name.localeCompare(b.s.name));main.replaceChildren(back('Refuge',root),h('h1',{},'My refuge wildlife'),h('p',{class:'muted'},stats.species+' lifetime species · '+stats.annualSpecies+' this year'),...rows.map(({s,visits:v})=>link([photo(s),h('div',{},h('strong',{},s.name),h('p',{class:'muted'},plural(v.length,'visit')+' · '+v.filter(x=>x.sightings.some(y=>y.speciesId===s.id&&y.great===true)).length+' great · first '+dateLabel(v.at(-1).date)+' · last '+dateLabel(v[0].date)),h('p',{},'Highest count: '+(Math.max(0,...v.map(x=>x.sightings.find(y=>y.speciesId===s.id)?.count||0))||'Not recorded')))],speciesHref(s),{class:'refuge-recommendation'})),section('Best visits',...history.slice().sort((a,b)=>refugeVisitScore(b)-refugeVisitScore(a)||b.sightings.length-a.sightings.length).slice(0,5).map(visitRow)));return;}
 main.replaceChildren(h('div',{class:'refuge-heading'},h('p',{class:'eyebrow'},'YOUR LOCAL REFUGE'),h('h1',{},'Ridgefield National Wildlife Refuge'),btn(visitOn(history,today)?'Continue today’s visit':'＋ Log a visit',()=>go('new'),true)),h('div',{class:'refuge-stats'},...[[stats.visits,'Visits'],[stats.species,'Species seen'],[stats.annualVisits,'Visits this year'],[stats.great,'Great sightings']].map(([n,label])=>h('div',{},h('strong',{},n),h('span',{},label)))),section('What to look for in '+monthNames[month-1],...(lookFor.notable.length||lookFor.expected.length?[...lookFor.notable.map(r=>link([photo(r.species),h('div',{},h('strong',{},r.species.name),h('p',{},r.personal?'Seen on '+r.stats.observed+' of '+plural(r.stats.visits,monthNames[month-1]+' visit')+'.'+(r.stats.great?' '+plural(r.stats.great,'great sighting')+'.':''):r.stats.great?plural(r.stats.great,'great sighting')+' in '+monthNames[month-1]+'.':r.hint))],speciesHref(r.species),{class:'refuge-recommendation'})),lookFor.expected.length?h('div',{class:'refuge-expected'},...lookFor.expected.map(r=>link([photo(r.species),h('strong',{},r.species.name),h('span',{class:'refuge-tag'},r.tag)],speciesHref(r.species)))):null,lookFor.expected.length?h('p',{class:'small'},'Tags come from the June 2026 refuge checklist.'):null]:[h('p',{class:'muted'},'Log more visits to build your seasonal recommendations.')]),h('div',{class:'refuge-links'},link('Latest weekly bird sightings ↗',REFUGE_SOURCES.weekly),link('Refuge bird checklist ↗',REFUGE_SOURCES.checklist),link('USFWS wildlife inventory ↗',REFUGE_SOURCES.wildlife))),section('Recent visits',...history.slice(0,4).map(visitRow),!history.length?h('p',{class:'muted'},'Your first visit starts your journal.'):null,link('All visits →',refugeHref(entry.id,'history'))),section('Explore your observations',link('Seasonal wildlife calendar →',refugeHref(entry.id,'calendar')),link('My refuge wildlife →',refugeHref(entry.id,'stats'))));
}
