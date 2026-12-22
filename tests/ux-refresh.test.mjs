import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dayStatus,plural} from '../navigation.js';
import {refugeLookFor} from '../refuge-data.js';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');

test('days are marked only while a trip is in progress',()=>{
 const trip={guideType:'trip',startDate:'2027-03-01',endDate:'2027-03-03'},on=today=>['2027-03-01','2027-03-02','2027-03-03'].map(date=>dayStatus(trip,{date},today));
 assert.deepEqual(on('2027-03-02'),['past','today','']);assert.deepEqual(on('2027-03-01'),['today','','']);
 assert.deepEqual(on('2027-02-28'),['','','']);assert.deepEqual(on('2027-03-04'),['','','']);
 assert.equal(dayStatus({guideType:'destination'},{date:''},'2027-03-02'),'');
});
test('counts read naturally',()=>{assert.equal(plural(1,'visit'),'1 visit');assert.equal(plural(0,'visit'),'0 visits');assert.equal(plural(2,'entry','entries'),'2 entries');});
test('refuge guidance explains notable species and only tags the expected ones',()=>{
 const row=(name,hint,extra={})=>({species:{name},hint,personal:false,stats:{great:0},...extra});
 const {notable,expected}=refugeLookFor([row('Swan','Seasonal swan visitors: look across the wetlands.'),row('Coot','Common at the refuge this season (June 2026 checklist).'),row('Wren','Recorded at the refuge this season (June 2026 checklist).'),row('Eagle','Common at the refuge this season (June 2026 checklist).',{personal:true})]);
 assert.deepEqual(notable.map(r=>r.species.name),['Swan','Eagle']);assert.deepEqual(expected.map(r=>[r.species.name,r.tag]),[['Coot','Common'],['Wren','Recorded']]);
});
test('screens drop empty entries and the calendar has no fixed minimum width',()=>{
 assert.match(read('app.js'),/main\.replaceChildren=/);assert.doesNotMatch(read('refuge.css'),/refuge-calendar-row\{[^}]*min-width:430px/);
});
