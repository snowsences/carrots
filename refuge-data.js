import {refugeBirdCode,refugeBirdLevel,refugeBirdDescription,refugeSpecies,refugeOccurrence} from './refuge-species.js';
export {refugeBirdCode,refugeBirdLevel,refugeBirdDescription};
// Refuge visits use the existing guide's species IDs, never a second species database.
export const refugeGuide=meta=>['Flora & Fauna of the Pacific Northwest','Washington & Oregon'].includes(meta?.name);
export const REFUGE_UNITS=['River S Auto Tour','Carty Unit','Both / other'];
export const REFUGE_SOURCES={season:'https://www.fws.gov/locations/ridgefield-national-wildlife-refuge/wildlife-watching',weekly:'https://ridgefieldfriends.org/bird-sightings-species-list/weekly-bird-sightings/',checklist:'https://ridgefieldfriends.org/bird-sightings-species-list/',wildlife:'https://npshistory.com/brochures/nwr/ridgefield-wildlife-2010.pdf'};
const id=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(value))throw Error('Invalid visit or species ID.');return value;};
const clean=(value,max)=>{if(typeof value!=='string'||value.length>max)throw Error('Invalid visit text.');return value.trim();};
export function normalizeRefugeVisit(raw){
 if(!raw||typeof raw!=='object')throw Error('Invalid refuge visit.');
 const date=raw.date;if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date)throw Error('Invalid visit date.');
 if(!REFUGE_UNITS.includes(raw.unit))throw Error('Choose a refuge unit.');
 if(!Array.isArray(raw.sightings)||raw.sightings.length>600)throw Error('Invalid sightings.');
 const unique=new Set(),sightings=raw.sightings.map(s=>{const speciesId=id(s.speciesId);if(unique.has(speciesId))throw Error('Duplicate sighting.');unique.add(speciesId);const count=s.count??null;if(count!==null&&(!Number.isSafeInteger(count)||count<1||count>1000000))throw Error('Invalid animal count.');return {speciesId,name:clean(s.name||speciesId,200),count,...(s.great===true?{great:true}:{})};});
 const time=raw.time||'';if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Invalid visit time.');
 const photos=(raw.photos||[]);if(!Array.isArray(photos)||photos.length>10)throw Error('Invalid visit photos.');
 const safePhotos=photos.map(p=>{const safe=v=>{const url=new URL(v);if(url.protocol!=='https:')throw Error('Invalid visit photo.');return url.href;};return {url:safe(p.url),thumbnailUrl:safe(p.thumbnailUrl||p.url),...(p.publicId?{publicId:clean(p.publicId,300)}:{})};});
 return {id:id(raw.id),guideId:id(raw.guideId),date,time,unit:raw.unit,complete:raw.complete===true,sightings,notes:clean(raw.notes||'',5000),photos:safePhotos,createdAt:Number.isFinite(raw.createdAt)?raw.createdAt:0,updatedAt:Number.isFinite(raw.updatedAt)?raw.updatedAt:0};
}
export const guideVisits=(visits,guideId)=>[...visits.values()].filter(v=>v.guideId===guideId).sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time)||b.createdAt-a.createdAt);
export const visitsForSpecies=(visits,speciesId)=>visits.filter(v=>v.sightings.some(s=>s.speciesId===speciesId));
export const GREAT_SIGHTING_WEIGHT=3;
export const sightingWeight=s=>s?.great===true?GREAT_SIGHTING_WEIGHT:1;
export const greatSightings=v=>v.sightings.filter(s=>s.great===true).length;
export const visitOn=(visits,date)=>visits.find(v=>v.date===date)||null;
// What a visit added: great sightings, species never logged on an earlier visit, and the rest.
export function visitRecap(visit,visits){
 const order=v=>v.date+(v.time||'')+String(v.createdAt).padStart(15,'0'),earlier=visits.filter(v=>v.id!==visit.id&&order(v)<order(visit)),known=new Set(earlier.flatMap(v=>v.sightings.map(s=>s.speciesId)));
 const first=earlier.length?visit.sightings.filter(s=>!known.has(s.speciesId)):[],great=visit.sightings.filter(s=>s.great===true),shown=new Set([...first,...great].map(s=>s.speciesId));
 return {firstVisit:!earlier.length,first,great:great.filter(s=>!first.includes(s)),others:visit.sightings.filter(s=>!shown.has(s.speciesId)),greatCount:great.length};
}
export const refugeVisitScore=v=>v.sightings.reduce((sum,s)=>sum+sightingWeight(s),0);
// Advance the existing checklist selection without losing counts on promotion.
export function cycleRefugeSighting(current,species){
 if(!current)return {speciesId:species.id,name:species.name,count:null};
 if(current.great===true)return null;
 return {...current,great:true};
}
export function monthlyObservations(visits,speciesId){
 return Array.from({length:12},(_,m)=>{const group=visits.filter(v=>Number(v.date.slice(5,7))===m+1),positive=visitsForSpecies(group,speciesId),observed=positive.length;const great=positive.filter(v=>v.sightings.some(s=>s.speciesId===speciesId&&s.great===true)).length;
 const weighted=positive.length+(GREAT_SIGHTING_WEIGHT-1)*great;
 return {visits:group.length,observed,rate:group.length?observed/group.length:null,great,weighted,qualityScore:group.length?weighted/group.length:null};});
}
export function refugeHeatLevel(v){
 const score=v.qualityScore;if(score===null)return 0;
 return score===0?1:score<.34?2:score<.67?3:score<=1?4:score<=2?5:6;
}
export function refugeStats(visits,year){const ids=new Set(visits.flatMap(v=>v.sightings.map(s=>s.speciesId))),annual=visits.filter(v=>v.date.startsWith(String(year)+'-'));return {visits:visits.length,species:ids.size,great:visits.reduce((sum,v)=>sum+greatSightings(v),0),annualVisits:annual.length,annualSpecies:new Set(annual.flatMap(v=>v.sightings.map(s=>s.speciesId))).size};}
// Broad seasonal guidance from USFWS, not invented numerical probabilities.
export function seasonalHint(species,month){
 if(!refugeOccurrence(species,month))return '';
 const name=species.name.toLowerCase(),fall=month>=9,spring=month>=3&&month<=5,winter=month===12||month<=2;
 if(/sandhill crane/.test(name)&&fall)return 'Fall migration: watch for cranes returning to the refuge.';
 if(/tundra swan|trumpeter swan/.test(name)&&(fall||winter))return 'Seasonal swan visitors: look across the wetlands.';
 if(/goose|geese|duck|wigeon|teal|pintail|mallard|shoveler/.test(name)&&fall&&refugeBirdLevel(species,month)===null)return 'Fall migration brings waterfowl to the refuge.';
 if(/pond turtle|garter snake/.test(name)&&month>=4&&month<=8)return 'On warm days, look for basking reptiles.';
 if(species.group==='Birds'&&spring&&/swallow|warbler/.test(name))return 'Spring migration season: watch for arriving birds.';
 const level=refugeBirdLevel(species,month);return level===4?'Common at the refuge this season (June 2026 checklist).':level===2?'Recorded at the refuge this season (June 2026 checklist).':'';
}
// Splits recommendations into the few worth explaining and the many that are simply expected this season.
const GENERAL_HINT=/\(June 2026 checklist\)\.$/;
export function refugeLookFor(recommendations){
 const general=r=>!r.personal&&!r.stats.great&&GENERAL_HINT.test(r.hint);
 return {notable:recommendations.filter(r=>!general(r)).slice(0,5),expected:recommendations.filter(general).slice(0,9).map(r=>({...r,tag:r.hint.startsWith('Common')?'Common':'Recorded'}))};
}
export function refugeRecommendations(species,visits,month){return refugeSpecies(species,visits).map(s=>{const stats=monthlyObservations(visits,s.id)[month-1],hint=seasonalHint(s,month),personal=stats.observed>=2&&stats.visits>=3&&stats.rate>=0.3;return {species:s,stats,hint,personal,score:(personal?4+stats.rate:0)+(stats.great?Math.min(3,stats.great)*(stats.qualityScore||0)/GREAT_SIGHTING_WEIGHT:0)+(hint?2:0)+(refugeOccurrence(s,month)?.tier==='rare'?0:(refugeBirdLevel(s,month)||0)/4)+(/sandhill crane|tundra swan/i.test(s.name)&&hint?1:0)};}).filter(r=>r.score>0&&(refugeOccurrence(r.species,month)?.tier!=='rare'||r.stats.observed>0)).sort((a,b)=>b.score-a.score||a.species.name.localeCompare(b.species.name));}

// Earlier releases stored outings separately. Only explicitly refuge-labelled outings
// are eligible for import; old generic notes are never guessed to be refuge sightings.
export function legacyRefugeVisits(outings,sightings,guideId,species){
 const names=new Map(species.filter(s=>s.kind==='fauna').map(s=>[s.id,s.name])),result=[];
 for(const outing of outings){if(outing?.guideId!==guideId||typeof outing.location!=='string'||!/ridgefield|river\s*['’‘"]?s\b|carty\b/i.test(outing.location))continue;
  if(typeof outing.id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(outing.id))continue;
  const instant=new Date(outing.startedAt);if(!Number.isFinite(instant.getTime()))continue;
  const format=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),parts=Object.fromEntries(format.formatToParts(instant).map(p=>[p.type,p.value]));
  const matches=new Map(),notes=[outing.notes||''];
  for(const s of sightings){if(s?.guideId!==guideId||s.outingId!==outing.id||!names.has(s.speciesId))continue;const old=matches.get(s.speciesId),count=Number.isSafeInteger(s.count)&&s.count>0?s.count:null;matches.set(s.speciesId,{speciesId:s.speciesId,name:names.get(s.speciesId),count:count===null?old?.count??null:Math.min(1000000,(old?.count||0)+count)});if(s.notes)notes.push(names.get(s.speciesId)+': '+s.notes);}
  try{result.push(normalizeRefugeVisit({id:outing.id,guideId,date:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute,unit:/carty/i.test(outing.location)&&!/river/i.test(outing.location)?REFUGE_UNITS[1]:/river/i.test(outing.location)&&!/carty/i.test(outing.location)?REFUGE_UNITS[0]:REFUGE_UNITS[2],complete:false,sightings:[...matches.values()],notes:notes.filter(Boolean).join('\n').slice(0,5000),createdAt:instant.getTime(),updatedAt:Math.max(outing.updatedAt||0,instant.getTime())}));}catch{}
 }
 return result;
}

