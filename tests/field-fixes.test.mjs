import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {foldText} from '../reliability.js';
import {speciesMatches} from '../wildlife.js';
import {normalizeWildlifeNote} from '../wildlife-tracking.js';
import {missingPhotoNames} from '../offline.js';
import {setGameUser,quizRecords,restoreQuizRecords,normalizeQuizProgress} from '../games.js';
import {createPersonalBackup,parsePersonalBackup,mergePersonalBackup,personalBackupCount} from '../personal-backup.js';

test('search ignores accents and special letters',()=>{
 assert.equal(foldText('Hội An'),'hoi an');assert.equal(foldText('Đà Nẵng'),'da nang');assert.equal(foldText('Café Søren’s'),"cafe soren's");
 const s={name:'Açaí palm',scientificName:'Euterpe oleracea',group:'Palms',status:'',aliases:[],identification:[],summary:[],lookalikes:[],areaIds:[],where:[]};
 assert.equal(speciesMatches(s,'acai'),true);assert.equal(speciesMatches(s,'AÇAÍ'),true);assert.equal(speciesMatches(s,'oak'),false);
});
test('journal notes keep their line breaks',()=>{
 const note=value=>normalizeWildlifeNote({id:'n',guideId:'g',speciesId:'s',date:'2026-12-01',note:value}).note;
 assert.equal(note('Two adults\r\nOne juvenile\u0007'),'Two adults\nOne juvenile');
 assert.throws(()=>note('x'.repeat(5001)));assert.throws(()=>note(5));
});
test('missing offline photos are reported by entry name',()=>{
 const p=n=>({url:n,thumbnailUrl:n+'-t'}),trip={headerUrl:'h',days:[{attractions:[{name:'Temple',photos:[p('a')]},{name:'Museum',photos:[p('b')]}]}],wildlife:{species:[{name:'Heron',photos:[p('c')]}]}};
 assert.deepEqual(missingPhotoNames(trip,['a','a-t','c-t']),['Temple','Heron']);assert.deepEqual(missingPhotoNames(trip,[]),[]);
});
test('quiz progress round-trips through the personal backup without replacing newer learning',()=>{
 const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const heron={attempts:4,correct:3,stage:2,due:900,lapses:1,lastAt:500,lastSuccess:500,photos:{'https://a/x.jpg':2},confusions:{'fauna:egret':1}};
 const progress=normalizeQuizProgress({...heron,id:'fauna:ardea herodias'}),score={id:'g:mixed:adaptive',answered:9,correct:7,streak:2,updatedAt:500};
 const backup=parsePersonalBackup(JSON.stringify(createPersonalBackup({quizProgress:[progress],quizScores:[score]})));
 const empty={photoOverrides:new Map(),wildlifeRecords:new Map(),wildlifeNotes:new Map(),hiddenAttractions:new Map()};
 setGameUser('someone');assert.equal(restoreQuizRecords(mergePersonalBackup(backup,{...empty,...quizRecords()})),2);
 setGameUser('');setGameUser('someone');const saved=quizRecords();
 assert.deepEqual(saved.quizProgress.get(progress.id),progress);assert.deepEqual(saved.quizScores.get(score.id),score);
 assert.equal(personalBackupCount(mergePersonalBackup(backup,{...empty,...saved})),0);
 saved.quizProgress.set(progress.id,{...progress,updatedAt:999});assert.equal(mergePersonalBackup(backup,{...empty,...saved}).quizProgress.length,0);
});
test('the app avoids list features missing before iOS 18.4, and versions agree',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8'),version=JSON.parse(readFileSync(new URL('../release.json',import.meta.url),'utf8')).version;
 assert.doesNotMatch(app,/\.{3}[\w.]+\.(values|keys|entries)\(\)\.(map|filter)\(/);
 assert.ok(app.includes(`RELEASE='${version}'`));assert.ok(readFileSync(new URL('../sw.js',import.meta.url),'utf8').includes(`VERSION='${version}'`));
});
