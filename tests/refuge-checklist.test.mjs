import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../refuge.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../refuge.js',import.meta.url),'utf8');
test('checklist keeps two columns, 2px gaps, 4px corners and 60% unchecked opacity',()=>{assert.match(css,/\.refuge-checklist\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:2px/);assert.match(css,/\.refuge-tile\{[^}]*border-radius:4px[^}]*opacity:\.6/);assert.match(css,/\.refuge-tile\.selected\{opacity:1\}/);assert.doesNotMatch(js,/selected\.has\(s\.id\)\?1000/);assert.match(js,/Visit details · optional/);});

test('great sighting has a distinct gold star and no layout changes',()=>{assert.match(css,/\.refuge-tile\.great::after/);assert.match(css,/\.refuge-tile\.great \.refuge-tile-check/);assert.match(js,/cycleRefugeSighting\(selected\.get\(s\.id\),s\)/);assert.match(js,/Great Sighting/);});
