import assert from 'node:assert/strict';
import {beforeEach,test} from 'node:test';
import {createGardenBackup,parseGardenBackup,importGardenBackup} from '../../services/gardenBackup';
import {addCareEvent,refreshGardenAlerts,actOnGardenAlert,ALERT_KEY,CARE_EVENT_KEY} from '../../services/gardenAlertService';
import {saveWaterReading,listWaterReadings,WATER_KEY} from '../../services/waterReadingService';
import {roomStorageService} from '../../services/roomStorageService';
import type {Garden} from '../../types';
const storage=new Map<string,string>();
beforeEach(()=>{storage.clear();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},window:new EventTarget()});});
const garden:Garden={id:'garden-a',deviceId:'test-device',name:'Unit test only',province:'',district:'',area:1,crop:'durian',age:1,soilType:'',waterSource:'',fertilizerType:'',ph:6,ec:.1,moisture:40,temperature:28,battery:100,online:false,lastUpdated:1,
  careProfile:{stage:'nuoi_trai',ecChannelVerified:true,ecVerificationReference:'unit-test only',waterProbeSupported:true,waterProbeReference:'unit-test only'}};
test('F2 backup keeps original records, states, water and care; restores by ID without loss',()=>{
  const now=Date.now();
  roomStorageService.addOrUpdateTreeLocation({id:'C01',gardenId:garden.id,name:'Unit tree',spotNumber:1,variety:'',height:0,canopyWidth:0,treeAge:0,careStage:'ra_hoa'});
  roomStorageService.saveMeasurements([{id:'sensor-test-original',gardenId:garden.id,spotId:'C01',deviceId:'test-device',sessionId:'original-session',locationName:'Unit tree',timestamp:now-1000,savedAt:now,dayStr:'test day',timeStr:'test time',sessionName:'Khác',ph:5,ec:.1,moisture:40,temperature:28,crs:45,crsVersion:'rule-2',syncedToCloud:false}]);
  addCareEvent({gardenId:garden.id,type:'watering',occurredAt:now-500});
  saveWaterReading(garden,{ec:800,measuredAt:now-10,source:'manual'});
  const snapshot=refreshGardenAlerts(garden,now);const alert=snapshot.alerts.find(a=>a.ruleId==='PH_CHUA')!;
  assert.ok(alert);actOnGardenAlert(garden.id,alert.id,'done',now);
  const backup=createGardenBackup(garden),raw=JSON.stringify(backup);
  assert.equal(backup.careEvents!.length,1);assert.equal(backup.waterReadings!.length,1);assert.equal(backup.garden.careProfile!.stage,'nuoi_trai');
  assert.ok(backup.gardenAlerts!.some(a=>a.doneAt));
  storage.clear();importGardenBackup(parseGardenBackup(raw));importGardenBackup(parseGardenBackup(raw));
  assert.equal(JSON.parse(storage.get(CARE_EVENT_KEY)!).length,1);assert.equal(JSON.parse(storage.get(WATER_KEY)!).length,1);
  assert.equal(listWaterReadings(garden.id)[0].ec,800);
  const original=roomStorageService.getMeasurements(garden.id)[0];assert.equal(original.timestamp,now-1000);assert.equal(original.sessionId,'original-session');assert.equal(original.crs,45);assert.equal(original.crsVersion,'rule-2');
  assert.ok(JSON.parse(storage.get(ALERT_KEY)!).some(a=>a.doneAt));
});
test('old backup without F2 extensions remains readable; cross-garden and malformed F2 data rejected',()=>{
  const backup=createGardenBackup(garden);delete backup.careEvents;delete backup.gardenAlerts;delete backup.waterReadings;
  assert.deepEqual(parseGardenBackup(JSON.stringify(backup)).waterReadings,[]);
  assert.throws(()=>parseGardenBackup(JSON.stringify({...backup,careEvents:[{id:'x',gardenId:'other',type:'watering',occurredAt:1,createdAt:1}]})));
  assert.throws(()=>parseGardenBackup(JSON.stringify({...backup,garden:{...garden,careProfile:{ecChannelVerified:true}}})));
  assert.throws(()=>saveWaterReading({...garden,careProfile:{}},{ec:800,measuredAt:Date.now(),source:'manual'}));
  assert.throws(()=>saveWaterReading(garden,{ec:NaN,measuredAt:Date.now(),source:'manual'}));
});
test('corrupt stores fail closed and never show another garden’s alerts',()=>{
  storage.set(ALERT_KEY,'{broken');const raw=storage.get(ALERT_KEY);assert.throws(()=>refreshGardenAlerts(garden));assert.equal(storage.get(ALERT_KEY),raw);
});
