import {fieldJournal,type FieldNote} from './fieldJournalService';
import {listWaterReadings} from './waterReadingService';

/** User observations remain unverified. Photo bytes and cases with unreviewed treatment claims are excluded. */
export function assistantFieldContext(gardenId:string,treeIds?:Set<string>){
 let notes:FieldNote[]=[],water:ReturnType<typeof listWaterReadings>=[];
 let notesAvailable=true,waterAvailable=true;
 try{notes=fieldJournal.listNotes(gardenId).filter(n=>!n.treeId||!treeIds||treeIds.has(n.treeId));}catch{notesAvailable=false;}
 try{water=listWaterReadings(gardenId).filter(r=>!r.treeId||!treeIds||treeIds.has(r.treeId));}catch{waterAvailable=false;}
 return {notes:notes.slice(0,6).map(n=>({treeId:n.treeId??null,recordedAt:n.createdAt,observation:n.text.slice(0,600),verified:false,photoAttached:!!n.photo,imageAnalyzed:false})),
  waterReadings:water.slice(0,8).map(r=>({treeId:r.treeId??null,measuredAt:r.measuredAt,ec:r.ec,unit:r.ecUnit,medium:r.medium,source:r.source})),
  fieldCoverage:{notesAvailable,waterAvailable,notesIncluded:Math.min(notes.length,6),notesTotal:notesAvailable?notes.length:null,waterIncluded:Math.min(water.length,8),waterTotal:waterAvailable?water.length:null},
  liveWeather:null,irrigationControl:false};
}
