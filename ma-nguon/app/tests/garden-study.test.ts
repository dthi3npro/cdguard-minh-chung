import test from 'node:test';
import assert from 'node:assert/strict';
import {studyForGarden,studyFieldRows,TUAN_TUONG_GARDEN,projectGardenSelection,visibleProjectGardens} from '../src/services/gardenStudy';
import {PHI_YEN_GARDEN_ID,PHI_YEN_FIELD_READINGS} from '../src/data/phiYenReadings';
import {FPT_GARDEN_ID,fptDataset} from '../src/services/fptResearchGarden';
import {createGardenBackup,parseGardenBackup} from '../src/services/gardenBackup';
const tt=TUAN_TUONG_GARDEN.id;
test('owner-confirmed A=Phi Yen B=Tuan Tuong retains 8 source rows and identical 8 lime levels per garden',()=>{
 const before=JSON.stringify(fptDataset);const a=studyForGarden(PHI_YEN_GARDEN_ID)!,b=studyForGarden(tt)!;
 assert.equal(a.replicate,'A');assert.equal(b.replicate,'B');assert.equal(a.samples.length,8);assert.equal(b.samples.length,8);
 assert.deepEqual(a.samples.map(r=>r.limeGPer20g),[0,0.015,0.03,0.06,0.12,0.24,0.48,0.96]);assert.deepEqual(a.samples.map(r=>r.limeGPer20g),b.samples.map(r=>r.limeGPer20g));
 assert.equal(a.samples[3].ph,5.86);assert.equal(b.samples[3].ph,5.96);assert.equal(a.samples[3].phCell,'B7');assert.equal(b.samples[3].phCell,'C7');assert.equal(a.assignmentSource,'project_owner_confirmation_20261027');
 assert.equal(JSON.stringify(fptDataset),before);assert.equal(studyForGarden('other'),null);
});
test('field counts remain 208 Tuan Tuong / 60 Phi Yen, closest pH is only an explicitly unconfirmed comparison',()=>{
 assert.equal(studyFieldRows(tt).length,208);assert.equal(studyFieldRows(PHI_YEN_GARDEN_ID).length,60);assert.equal(PHI_YEN_FIELD_READINGS.length,60);
 const rows=studyFieldRows(tt);assert.equal(rows.filter(r=>r.ph===9).length,100);assert.equal(rows[0].treeId,null);assert.equal(rows[0].measuredAt,null);assert.ok(rows[0].rawTimestamp);
 for(const sample of studyForGarden(tt)!.samples){assert.equal(sample.cdMeasuredIndividual,null);assert.equal(sample.cdGroupMeanLabel,'Cd xét nghiệm trung bình A/B của nhóm');assert.equal(sample.closestField?.sameLabSampleConfirmed,false);assert.equal(sample.model.L,null);}
});
test('hide the standalone research profile without deleting source gardens and preserve null profile data in backup',()=>{
 const gardens=[TUAN_TUONG_GARDEN,{...TUAN_TUONG_GARDEN,id:FPT_GARDEN_ID}];const before=JSON.stringify(gardens);assert.equal(visibleProjectGardens(gardens).length,1);assert.equal(JSON.stringify(gardens),before);assert.equal(projectGardenSelection(FPT_GARDEN_ID),PHI_YEN_GARDEN_ID);
 Object.assign(globalThis,{localStorage:{getItem:()=>null},window:new EventTarget()});const backup=parseGardenBackup(JSON.stringify(createGardenBackup(TUAN_TUONG_GARDEN)));assert.equal(backup.garden.area,null);assert.equal(backup.garden.deviceId,'');
});

test('each garden panel shows exactly eight original pH rows and identifies shared lab Cd',async()=>{
 const React=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const {GardenStudyPanel}=await import('../src/components/GardenStudyPanel');
 for(const id of [PHI_YEN_GARDEN_ID,tt]){
  const html=renderToStaticMarkup(React.createElement(GardenStudyPanel,{gardenId:id}));assert.equal((html.match(/data-study-sample=/g)||[]).length,8);assert.match(html,/Cd xét nghiệm trung bình A\/B/);assert.match(html,/chưa có mã để xác nhận/);
 }
});
