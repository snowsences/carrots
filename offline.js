import {bytes,uid} from './model.js';
import {all,get,put,remove} from './storage.js';
import {localDateKey} from './navigation.js';
const PREFIX='glauco-trip-', IMAGE_LIMIT=8*1024*1024, TRIP_LIMIT=300*1024*1024;
const fatal=message=>Object.assign(new Error(message),{fatal:true});
// One unusable photo is skipped and listed; it never cancels the rest of the download.
const badPhoto=message=>Object.assign(new Error(message),{skip:true});
const MAX_FAILED_IN_A_ROW=3;

// Photos in download order: the header and cover, then upcoming and past trip days, or destination places in source order.
// Within each group the small thumbnails come first so lists look right before the full-size photos arrive.
export function photoPlan(trip,today=localDateKey()) {
  const days=[...trip.days].sort((a,b)=>a.date.localeCompare(b.date));
  const ordered=trip.guideType==='destination'?days:[...days.filter(d=>d.date>=today),...days.filter(d=>d.date<today)];
  const seen=new Set(),plan=[];
  const add=(url,day)=>{if(url&&!seen.has(url)){seen.add(url);plan.push({url,day});}};
  add(trip.headerUrl,0);add(trip.coverUrl,0);for(const g of trip.glossary||[]){add(g.photo?.thumbnailUrl,0);add(g.photo?.url,0);}
  for(const day of ordered){const number=trip.days.indexOf(day)+1,photos=day.attractions.flatMap(a=>a.photos);for(const p of photos)add(p.thumbnailUrl,number);for(const p of photos)add(p.url,number);}
  const wildlife=trip.wildlife?.species || [];
  for(const s of wildlife)for(const p of s.photos)add(p.thumbnailUrl,0);
  for(const s of wildlife)for(const p of s.photos)add(p.url,0);
  return plan;
}
// Names of the entries whose photos could not be saved, for showing to the reader.
export function missingPhotoNames(trip,urls) {
  const missing=new Set(urls),names=new Set();
  if(missing.has(trip.headerUrl)||missing.has(trip.coverUrl))names.add('Cover photo');
  const check=(name,photos)=>{if(photos.some(p=>p&&(missing.has(p.url)||missing.has(p.thumbnailUrl))))names.add(name);};
  for(const g of trip.glossary||[])check(g.term,[g.photo]);
  for(const a of [...trip.days.flatMap(day=>day.attractions),...(trip.wildlife?.species||[])])check(a.name,a.photos);
  return [...names];
}
export function weakConnection() {
  const c=globalThis.navigator?.connection;
  return Boolean(c&&(c.saveData||['slow-2g','2g','3g'].includes(c.effectiveType)||(c.downlink>0&&c.downlink<1.5)));
}
const wait=(ms,signal)=>new Promise((resolve,reject)=>{const timer=setTimeout(resolve,ms);signal.addEventListener('abort',()=>{clearTimeout(timer);reject(signal.reason);},{once:true});});
// Retries stalled or interrupted requests; anything else (wrong type, too large) fails at once.
async function fetchImage(url,signal,weak) {
  let last;
  for(let attempt=0;attempt<3;attempt++) {
    signal.throwIfAborted();
    const control=new AbortController(),forward=()=>control.abort(signal.reason),timer=setTimeout(()=>control.abort(new Error('timeout')),weak?60000:30000);
    signal.addEventListener('abort',forward,{once:true});
    try {
      const response=await fetch(url,{mode:'cors',credentials:'omit',signal:control.signal,cache:'no-cache'});
      if(response.status>=500||response.status===429)throw new Error(`Server busy (${response.status})`);
      if(!response.ok || !/^image\/(jpeg|png|webp|avif|gif)/i.test(response.headers.get('content-type')||''))throw badPhoto('An image could not be downloaded. Check the image URL and that its host permits browser downloads.');
      const tooBig=()=>badPhoto('An image is larger than 8 MB. Use a smaller image URL in the guidebook file.');
      if(Number(response.headers.get('content-length'))>IMAGE_LIMIT)throw tooBig();
      const reader=response.body.getReader(),chunks=[];let length=0;
      try{while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>IMAGE_LIMIT){await reader.cancel();throw tooBig();}chunks.push(value);}}finally{reader.releaseLock();}
      return new Blob(chunks,{type:response.headers.get('content-type').split(';')[0]});
    } catch(error) {
      if(signal.aborted||error.skip)throw error;
      last=error;
    } finally {clearTimeout(timer);signal.removeEventListener('abort',forward);}
    if(attempt<2)await wait(attempt?3000:1000,signal);
  }
  throw Object.assign(new Error('The connection was too slow or was interrupted.'),{network:true,cause:last});
}
// A download that loses its connection after some photos keeps them and is saved as partial, so it can continue later.
export async function downloadTrip(entry,progress,signal,{resume=null,today=localDateKey(),photoRevision=0}={}) {
  const plan=photoPlan(entry.trip,today),weak=weakConnection(),checkpoint=await get('downloadJobs',entry.id);if(checkpoint?.revision===entry.revision&&(checkpoint.photoRevision||0)===photoRevision)resume=checkpoint;else if(checkpoint){await caches.delete(checkpoint.cacheName);await remove('downloadJobs',entry.id);}
  const reuse=Boolean(resume?.cacheName&&resume.revision===entry.revision&&(resume.photoRevision||0)===photoRevision&&await caches.has(resume.cacheName));
  const cacheName=reuse?resume.cacheName:`${PREFIX}${entry.id}-${uid()}`;
  const cache=await caches.open(cacheName);let imageBytes=0,saved=0,interrupted=false,lastError=null,unreachable=[];const missing=[];await put('downloadJobs',{id:entry.id,revision:entry.revision,photoRevision,cacheName});
  try {
    for(let i=0;i<plan.length;i++) {
      signal.throwIfAborted();progress({completed:i,total:plan.length,bytes:imageBytes,day:plan[i].day,weak});
      const hit=reuse?await cache.match(plan[i].url):null;
      if(hit){imageBytes+=Number(hit.headers.get('content-length'))||0;saved++;continue;}
      let blob;
      try{
        blob=await fetchImage(plan[i].url,signal,weak);
        // Decoding validates image bytes before declaring the photo saved.
        let bitmap;try{bitmap=await createImageBitmap(blob);}catch{throw badPhoto('An image could not be read.');}
        const tooLarge=bitmap.width*bitmap.height>50000000;bitmap.close();if(tooLarge)throw badPhoto('An image has excessive dimensions. Use a smaller image URL.');
      }catch(error){
        if(signal.aborted)throw error;
        if(error.skip){missing.push(plan[i].url);continue;}
        if(!error.network)throw error;
        // One unreachable photo is skipped; several in a row mean the connection is gone.
        lastError=error;unreachable.push(plan[i].url);
        if(globalThis.navigator?.onLine===false||unreachable.length>=MAX_FAILED_IN_A_ROW){interrupted=true;break;}
        continue;
      }
      missing.push(...unreachable);unreachable=[];
      imageBytes+=blob.size;if(imageBytes>TRIP_LIMIT)throw fatal('This trip exceeds the 300 MB download limit.');
      await cache.put(plan[i].url,new Response(blob,{headers:{'Content-Type':blob.type,'Content-Length':String(blob.size)}}));saved++;
    }
    signal.throwIfAborted();
    if(!saved&&unreachable.length)throw lastError;
    if(!interrupted)missing.push(...unreachable);
    const previous=(await all('downloads')).find(d=>d.id===entry.id);
    const download={id:entry.id,name:entry.meta.name,revision:entry.revision,photoRevision,photoPlanVersion:2,cacheName,bytes:imageBytes+bytes(entry.trip),imageBytes,imageCount:saved,photoTotal:plan.length,partial:interrupted,missing,downloadedAt:Date.now(),trip:entry.trip};
    await put('downloads',download);await remove('downloadJobs',entry.id);
    if(previous?.cacheName&&previous.cacheName!==cacheName)await caches.delete(previous.cacheName);
    progress({completed:saved,total:plan.length,bytes:download.bytes,done:true,partial:interrupted});
    return download;
  }catch(error){if(signal.aborted||error.fatal){const previous=await get('downloads',entry.id);if(previous?.cacheName!==cacheName)await caches.delete(cacheName);await remove('downloadJobs',entry.id);}throw error;}
}
export async function deleteDownload(id) {const item=await get('downloads',id),job=await get('downloadJobs',id);if(item)await caches.delete(item.cacheName);if(job)await caches.delete(job.cacheName);await remove('downloads',id);await remove('downloadJobs',id);}
export async function removeOrphans() {const used=new Set([...(await all('downloads')),...(await all('downloadJobs'))].map(d=>d.cacheName));for(const key of await caches.keys())if(key.startsWith(PREFIX)&&!used.has(key))await caches.delete(key);}

// ---- storage view ----
async function cacheBytes(name) {const cache=await caches.open(name);let total=0;for(const request of await cache.keys()){const response=await cache.match(request);total+=Number(response?.headers.get('content-length'))||0;}return total;}
export async function storageReport(downloads) {
  const estimate=await navigator.storage?.estimate?.().catch(()=>null)||null;
  const trips=[];
  for(const d of downloads) {
    const cache=await caches.has(d.cacheName)?await caches.open(d.cacheName):null,has=async url=>Boolean(cache&&url&&await cache.match(url));
    const plan=photoPlan(d.trip);let cached=0;for(const item of plan)if(await has(item.url))cached++;
    const attractions=[];
    for(const a of [...d.trip.days.flatMap(day=>day.attractions),...(d.trip.wildlife?.species || [])]){const urls=[...new Set(a.photos.flatMap(p=>[p.thumbnailUrl,p.url]).filter(Boolean))];if(!urls.length)continue;let n=0;for(const url of urls)if(await has(url))n++;attractions.push({id:a.id,name:a.name,cached:n,total:urls.length});}
    trips.push({id:d.id,name:d.name,bytes:d.bytes,cached,total:plan.length,attractions});
  }
  const used=new Set(downloads.map(d=>d.cacheName)),names=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&!used.has(k));
  let orphanBytes=0;for(const name of names)orphanBytes+=await cacheBytes(name);
  return {usage:estimate?.usage??null,quota:estimate?.quota??null,trips,orphanBytes,orphanCount:names.length};
}
// Frees leftover partial downloads and the saved photos of archived trips. Active trips are never touched.
export async function freeUpSpace(downloads,archivedIds) {
  let freed=0;
  for(const d of downloads)if(archivedIds.has(d.id)){freed+=d.bytes;await deleteDownload(d.id);}
  const used=new Set([...(await all('downloads')),...(await all('downloadJobs'))].map(d=>d.cacheName));
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&!used.has(key)){freed+=await cacheBytes(key);await caches.delete(key);}
  return freed;
}
