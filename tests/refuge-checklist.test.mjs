import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../refuge.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../refuge.js',import.meta.url),'utf8');
test('checklist keeps three columns, 2px gaps, 4px corners and 60% unchecked opacity',()=>{assert.match(css,/\.refuge-checklist\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\);gap:2px/);assert.match(css,/\.refuge-tile\{[^}]*border-radius:4px[^}]*opacity:\.6/);assert.match(css,/\.refuge-tile\.selected\{opacity:1\}/);});

test('great sighting has a distinct gold star and no layout changes',()=>{assert.match(css,/\.refuge-tile\.great::after/);assert.match(css,/\.refuge-tile\.great \.refuge-tile-check/);assert.match(js,/cycleRefugeSighting\(selected\.get\(s\.id\),s\)/);});

import {refugeChecklist,refugeLikely,refugeRarity,refugeGroup} from '../refuge-species.js';
import {visitRecap,visitOn} from '../refuge-data.js';
const animal=(name,group='Birds')=>({id:name.toLowerCase().replace(/[^a-z]+/g,'-'),name,group,kind:'fauna'}),ids=(list,label)=>list.find(g=>g.label===label)?.species.map(s=>s.id);
const catalog=[animal('Mallard'),animal('Bald Eagle'),animal('Sandhill Crane'),animal('Song Sparrow'),animal('Osprey'),animal('Purple Martin'),animal('Merlin'),animal('Snowy Owl'),animal('Coyote','Mammals'),animal('Black Bear','Mammals'),animal('Cougar','Mammals'),animal('Western Painted Turtle','Reptiles')];
const visit=(id,date,names,extra={})=>({id,date,time:'09:00',createdAt:1,sightings:names.map(n=>({speciesId:n,name:n})),...extra});
test('the visit list holds only what is likely that month',()=>{
 const list=refugeChecklist(catalog,[],12);assert.deepEqual(list.map(g=>g.label),['Waterfowl','Raptors','Cranes, herons & shorebirds','Songbirds & others','Mammals & others']);
 assert.deepEqual(list.flatMap(g=>g.species.map(s=>s.id)).sort(),['bald-eagle','coyote','mallard','sandhill-crane','song-sparrow']);
 assert.ok(refugeChecklist(catalog,[],6).some(g=>g.species.some(s=>s.id==='western-painted-turtle')));
});
test('regulars come first, and logged species stay while in season',()=>{
 const visits=[visit('a','2026-10-01',['song-sparrow','merlin']),visit('b','2026-11-01',['song-sparrow','mallard']),visit('c','2026-11-09',['song-sparrow','mallard']),visit('d','2026-06-01',['purple-martin','black-bear'])],list=refugeChecklist(catalog,visits,12);
 assert.equal(list[0].label,'Your regulars');assert.deepEqual(ids(list,'Your regulars'),['song-sparrow','mallard']);
 assert.equal(refugeLikely(animal('Merlin'),12,visits),true);assert.equal(refugeLikely(animal('Purple Martin'),12,visits),false);
 assert.equal(refugeLikely(animal('Black Bear','Mammals'),12,visits),false);assert.equal(refugeLikely(animal('Black Bear','Mammals'),7,visits),true);
});
test('search results outside the list say why',()=>{
 assert.deepEqual(['Black Bear','Cougar','Osprey','Merlin','Mallard'].map(n=>refugeRarity(animal(n),12)),['Not on refuge list','Rare here','Rare this month','Uncommon','']);
 assert.equal(refugeGroup(animal('Common Nighthawk')),'Songbirds & others');assert.equal(refugeGroup(animal('Great Horned Owl')),'Raptors');
});
test('recap separates first-time, great and other sightings',()=>{
 const first=visit('a','2026-11-01',['mallard']),second=visit('b','2026-12-01',['mallard','merlin','osprey']);second.sightings[0].great=true;second.sightings[1].great=true;
 const recap=visitRecap(second,[second,first]);assert.deepEqual([recap.first,recap.great,recap.others].map(l=>l.map(s=>s.speciesId)),[['merlin','osprey'],['mallard'],[]]);assert.equal(recap.greatCount,2);assert.equal(recap.firstVisit,false);
 assert.equal(visitRecap(first,[second,first]).firstVisit,true);assert.equal(visitOn([first,second],'2026-12-01').id,'b');assert.equal(visitOn([first],'2026-12-01'),null);
});
