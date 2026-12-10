import assert from 'node:assert/strict';
import {test,beforeEach} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SOIL_TEXTURES,LEGACY_SOIL_TEXTURES,USDA_TEXTURE_NAMES,gardenSoilLabel,soilTextureLabel,gardenSoilTextureAfterUpdate} from '../src/config/soilParams';
import {buildCdModelInputs} from '../src/services/cdModelInputs';
import {normalizeLimingHistory,gardenLimingPatch,limingSummary} from '../src/services/gardenLiming';
import {SoilTextureGuide,SoilTextureField} from '../src/components/SoilTextureField';
import {GardenLimingField} from '../src/components/GardenLimingField';
import {GardenSoilTypeField} from '../src/components/GardenSoilTypeField';
import {TreeProfileForm} from '../src/components/TreeProfileForm';
import {PhIndexPanel} from '../src/components/PhIndexPanel';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {localStorageService} from '../src/services/localStorageService';
import {roomStorageService,type TreeLocation} from '../src/services/roomStorageService';
import {createGardenBackup,parseGardenBackup,importGardenBackup} from '../src/services/gardenBackup';
import {effectiveTreeGarden} from '../src/services/treeCareContext';
import {OnboardingView} from '../src/views/OnboardingView';
const storage=new Map<string,string>();
beforeEach(()=>{storage.clear();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},window:new EventTarget()});});
const now=Date.parse('2026-10-24T05:00:00Z');

test('requested Vietnamese labels keep all USDA IDs and expose original English names',()=>{
 const labels={sand:'Cát',loamy_sand:'Cát pha thịt',sandy_loam:'Thịt pha cát',loam:'Thịt trung bình',silt_loam:'Thịt mịn',silt:'Thịt thuần',sandy_clay_loam:'Thịt pha sét và cát',clay_loam:'Thịt pha sét',silty_clay_loam:'Thịt mịn pha sét',sandy_clay:'Sét pha cát',silty_clay:'Sét pha thịt',clay:'Sét'};
 assert.equal(SOIL_TEXTURES.length,13);
 for(const [id,label] of Object.entries(labels)){assert.equal(soilTextureLabel(id),label);assert.equal(buildCdModelInputs({soilTexture:id},now).texture.id,id);}
 const html=renderToStaticMarkup(<SoilTextureGuide/>);
 for(const english of Object.values(USDA_TEXTURE_NAMES))assert.ok(html.includes(english),english);
});

test('acid sulfate declaration never infers a texture, confirmation, fractions or coefficient',()=>{
 const inputs=buildCdModelInputs({soilType:'Đất phèn',soilTexture:'unknown'},now);
 assert.equal(inputs.texture.id,'unknown');assert.equal(inputs.modelSelection.groupKey,null);assert.equal(inputs.soilCharacteristics.analysisConfirmed,false);
 assert.equal(inputs.modelSelection.status,'not_calculated');assert.equal(inputs.modelSelection.model,null);assert.ok(!('p' in inputs.modelSelection));assert.ok(!('clayPercent' in inputs.texture));
 const phenGarden={...DEFAULT_GARDEN,ph:3,soilType:'Đất phèn',soilTexture:undefined};
 assert.equal(buildCdModelInputs(phenGarden,now).texture.id,'unknown');
 assert.equal(gardenSoilLabel({soilType:'Đất phèn',soilTexture:'silty_clay'}),'Đất phèn · Sét pha thịt');
 for(const old of LEGACY_SOIL_TEXTURES){const x=buildCdModelInputs({soilType:'Đất phèn',soilTexture:old.value},now);assert.equal(x.texture.id,old.value);assert.equal(x.texture.status,'legacy_group');assert.equal(x.modelSelection.groupKey,null);}
});

test('never means zero applied amount with date/type/days not applicable; unknown stays missing',()=>{
 const never=buildCdModelInputs({limingHistory:{status:'never',amount:99,unit:'kg',appliedOn:'2026-10-01',product:'old'}},now);
 assert.equal(never.lime.amount,0);assert.equal(never.lime.amountKg,0);assert.equal(never.lime.product,null);assert.equal(never.lime.appliedOn,null);assert.equal(never.lime.daysSinceLime,null);assert.equal(never.lime.unitStatus,'not_applicable');
 for(const raw of [undefined,{status:'unknown'},{status:'unknown',amount:99},{status:'invented',amount:1}]){const x=buildCdModelInputs({limingHistory:raw},now);assert.equal(x.lime.amount,null);assert.equal(x.lime.amountKg,null);assert.equal(x.lime.daysSinceLime,null);}
});

test('applied missing amounts/units stay missing, dates are calendar days not efficacy',()=>{
 for(const raw of [{status:'applied'},{status:'applied',amount:null},{status:'applied',amount:0}])assert.equal(buildCdModelInputs({limingHistory:raw},now).lime.amount,null);
 const raw={status:'applied' as const,amount:5,appliedOn:'2026-10-20',legacy_note:'keep'};
 const before=JSON.stringify(raw),x=buildCdModelInputs({limingHistory:raw},now);
 assert.equal(x.lime.unitStatus,'missing');assert.equal(x.lime.amount,5);assert.equal(x.lime.amountKg,null);assert.equal(x.lime.daysSinceLime,4);assert.deepEqual(x.raw.limingHistory,raw);assert.equal(JSON.stringify(raw),before);
 assert.equal(normalizeLimingHistory(raw).unit,undefined);assert.match(limingSummary(raw),/chưa ghi đơn vị/);
 assert.ok(!('unit' in gardenLimingPatch(raw)));assert.ok(!('legacy_note' in gardenLimingPatch(raw)));
 assert.deepEqual(gardenLimingPatch({...raw,unit:null}).unit,null);
 assert.equal(buildCdModelInputs({limingHistory:{...raw,unit:'g',amount:2500}},now).lime.amountKg,2.5);
 for(const date of ['2026-02-30','2027-01-01','wrong'])assert.equal(buildCdModelInputs({limingHistory:{...raw,appliedOn:date}},now).lime.daysSinceLime,null);
 const html=renderToStaticMarkup(<GardenLimingField value={raw} onChange={()=>{}}/>);assert.match(html,/<option value="" selected="">Chưa ghi đơn vị/);assert.doesNotMatch(html,/<option value="kg" selected=""/);
});

test('backup/import preserves raw lime fields, missing unit and old reading score/time',()=>{
 const lime={status:'applied' as const,amount:5,legacy_product_code:'L-OLD',notes:'raw',appliedOn:'2026-10-01'};
 const garden={...DEFAULT_GARDEN,id:'fixture-soil',soilType:'Đất phèn',soilTexture:'silty_clay' as const,limingHistory:lime};
 localStorageService.saveGardens([garden]);
 const reopened=localStorageService.getGardens()[0];assert.deepEqual(reopened.limingHistory,lime);assert.ok(!('unit' in reopened.limingHistory!));
 const tree:TreeLocation={id:'fixture-tree',gardenId:garden.id,spotNumber:1,name:'Cây kiểm thử',variety:'Ri6',treeAge:4,height:2,canopyWidth:3};roomStorageService.saveTreeLocations([tree]);
 const reading={id:'historic-reading',gardenId:garden.id,spotId:tree.id,locationName:tree.name,timestamp:1234567890,dayStr:'14/01/1970',timeStr:'13:56',sessionName:'Khác',ph:5.2,ec:0.2,moisture:50,temperature:28,crs:37,crsVersion:'rule-1',syncedToCloud:false};
 storage.set('room_measurements',JSON.stringify([reading]));
 const backup=parseGardenBackup(JSON.stringify(createGardenBackup(reopened)));assert.deepEqual(backup.garden.limingHistory,lime);assert.equal(backup.garden.soilTexture,'silty_clay');assert.equal(backup.measurements[0].crs,37);
 storage.clear();importGardenBackup(backup);
 const restored=JSON.parse(storage.get('cdguard_gardens')!)[0];assert.deepEqual(restored.limingHistory,lime);assert.ok(!('unit' in restored.limingHistory));assert.equal(restored.soilType,'Đất phèn');
 const old=JSON.parse(storage.get('room_measurements')!)[0];assert.equal(old.crs,37);assert.equal(old.timestamp,1234567890);assert.equal(old.crsVersion,'rule-1');
});

test('locked garden texture and all tree forms keep shared garden inputs',()=>{
 assert.equal(gardenSoilTextureAfterUpdate('silty_clay','sand'),'silty_clay');
 const garden={...DEFAULT_GARDEN,soilType:'Đất phèn',soilTexture:'silty_clay' as const,limingHistory:{status:'never' as const}};
 const tree:TreeLocation={id:'t',gardenId:garden.id,spotNumber:1,name:'Cây',variety:'Ri6',treeAge:2,height:1,canopyWidth:1,soilTexture:'sand',liming:{applied:true,amountKg:99}};
 const before=JSON.stringify(garden),profile=effectiveTreeGarden(garden,tree);assert.equal(profile.soilTexture,'silty_clay');assert.equal(profile.limingHistory?.status,'never');
 localStorageService.saveGardens([garden]);const storedBefore=storage.get('cdguard_gardens');
 roomStorageService.addOrUpdateTreeLocation({...tree,soilTexture:undefined,liming:undefined});assert.equal(storage.get('cdguard_gardens'),storedBefore);
 const html=renderToStaticMarkup(<TreeProfileForm garden={garden} onSaved={()=>{}} onClose={()=>{}}/>);assert.doesNotMatch(html,/Sa cấu đất tại gốc|name="limeType"|name="amount"/);assert.equal(JSON.stringify(garden),before);
 assert.doesNotMatch(renderToStaticMarkup(<SoilTextureField fixed value="silty_clay" onChange={()=>{}}/>),/<select/);
 const display=renderToStaticMarkup(<PhIndexPanel garden={garden} ph={5.2}/>);assert.match(display,/Đất phèn · Sét pha thịt/);assert.match(display,/chưa được kiểm tra độc lập ngoài vườn/);assert.doesNotMatch(display,/50%|0\/100/);
 const create=renderToStaticMarkup(<OnboardingView onComplete={()=>{}} onSkipToDemo={()=>{}}/>);assert.match(create,/Đặc điểm đất/);assert.match(create,/Sa cấu/);
 assert.match(renderToStaticMarkup(<GardenSoilTypeField value="Đất phèn" onChange={()=>{}}/>),/chưa phải kết quả phân tích/);
});

test('raw never/unknown fields and null history survive backup without cleanup',()=>{
 for(const status of ['never','unknown'] as const){
  storage.clear();const raw={status,amount:78,unit:'g' as const,appliedOn:'2026-01-01',legacy_marker:'original'};
  const garden={...DEFAULT_GARDEN,id:`raw-${status}`,soilTexture:'heavy_loam' as const,limingHistory:raw};
  localStorageService.saveGardens([garden]);const backup=createGardenBackup(localStorageService.getGardens()[0]);assert.deepEqual(backup.garden.limingHistory,raw);
  storage.clear();importGardenBackup(backup);assert.deepEqual(JSON.parse(storage.get('cdguard_gardens')!)[0].limingHistory,raw);
  const nullable=JSON.parse(JSON.stringify(backup));nullable.garden.limingHistory=null;assert.equal(parseGardenBackup(JSON.stringify(nullable)).garden.limingHistory,null);
 }
});
