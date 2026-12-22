import {normalizeRefugeVisit} from './refuge-data.js';
import {normalizePhotoOverride} from './photo-overrides.js';
import {normalizeWildlifeRecord,normalizeWildlifeNote} from './wildlife-tracking.js';
import {normalizeQuizProgress,normalizeQuizScore} from './games.js';
import {normalizeHiddenAttraction} from './hidden-attractions.js';

export const PERSONAL_BACKUP_FORMAT='carrots-personal-data';
export const PERSONAL_BACKUP_VERSION=2;
const LIMITS={photoOverrides:5000,wildlifeRecords:50000,wildlifeNotes:100000,hiddenAttractions:50000,refugeVisits:50000,quizProgress:50000,quizScores:5000};

const unique=(values,label)=>{
 const result=new Map();
 for(const value of values){if(result.has(value.id))throw new Error(`${label} contains duplicate IDs.`);result.set(value.id,value);}
 return [...result.values()];
};

const cleanList=(value,key,normalize)=>{
 if(!Array.isArray(value))throw new Error(`${key} must be a list.`);
 if(value.length>LIMITS[key])throw new Error(`${key} contains too many records.`);
 return unique(value.map(normalize),key);
};

export function createPersonalBackup({photoOverrides=[],wildlifeRecords=[],wildlifeNotes=[],hiddenAttractions=[],refugeVisits=[],quizProgress=[],quizScores=[]},exportedAt=new Date().toISOString()){
 return {
  format:PERSONAL_BACKUP_FORMAT,
  version:PERSONAL_BACKUP_VERSION,
  exportedAt,
  data:{
   photoOverrides:cleanList([...photoOverrides],'photoOverrides',normalizePhotoOverride),
   wildlifeRecords:cleanList([...wildlifeRecords],'wildlifeRecords',normalizeWildlifeRecord),
   wildlifeNotes:cleanList([...wildlifeNotes],'wildlifeNotes',normalizeWildlifeNote),
   hiddenAttractions:cleanList([...hiddenAttractions],'hiddenAttractions',normalizeHiddenAttraction),
   refugeVisits:cleanList([...refugeVisits],'refugeVisits',normalizeRefugeVisit),
   quizProgress:cleanList([...quizProgress],'quizProgress',normalizeQuizProgress),
   quizScores:cleanList([...quizScores],'quizScores',normalizeQuizScore)
  }
 };
}

export function parsePersonalBackup(source){
 let raw;
 try{raw=typeof source==='string'?JSON.parse(source):source;}catch{throw new Error('This is not valid JSON.');}
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.format!==PERSONAL_BACKUP_FORMAT||![1,PERSONAL_BACKUP_VERSION].includes(raw.version)||!raw.data||typeof raw.data!=='object'||Array.isArray(raw.data))throw new Error('This is not a supported Carrots personal-data backup.');
 if(typeof raw.exportedAt!=='string'||!Number.isFinite(Date.parse(raw.exportedAt)))throw new Error('The backup date is invalid.');
 return createPersonalBackup({
  photoOverrides:raw.data.photoOverrides,
  wildlifeRecords:raw.data.wildlifeRecords,
  wildlifeNotes:raw.data.wildlifeNotes,
  hiddenAttractions:raw.version>=2?(raw.data.hiddenAttractions||[]):[],refugeVisits:raw.data.refugeVisits||[],
  quizProgress:raw.data.quizProgress||[],quizScores:raw.data.quizScores||[]
 },new Date(raw.exportedAt).toISOString());
}

const newer=(incoming,current)=>!current||incoming.updatedAt>current.updatedAt;
export function mergePersonalBackup(backup,current){
 const data=backup.data||backup;
 return {
  photoOverrides:data.photoOverrides.filter(value=>newer(value,current.photoOverrides.get(value.id))),
  wildlifeRecords:data.wildlifeRecords.filter(value=>newer(value,current.wildlifeRecords.get(value.id))),
  wildlifeNotes:data.wildlifeNotes.filter(value=>newer(value,current.wildlifeNotes.get(value.id))),
  hiddenAttractions:data.hiddenAttractions.filter(value=>newer(value,current.hiddenAttractions.get(value.id))),
  refugeVisits:(data.refugeVisits||[]).filter(value=>newer(value,current.refugeVisits?.get(value.id))),
  quizProgress:(data.quizProgress||[]).filter(value=>newer(value,current.quizProgress?.get(value.id))),
  quizScores:(data.quizScores||[]).filter(value=>newer(value,current.quizScores?.get(value.id)))
 };
}

export const personalBackupCount=data=>data.photoOverrides.length+data.wildlifeRecords.length+data.wildlifeNotes.length+data.hiddenAttractions.length+(data.refugeVisits||[]).length+(data.quizProgress||[]).length+(data.quizScores||[]).length;
