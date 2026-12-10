import {ASSISTANT_MODULES} from '../config/assistantModules';
import type {ChatMessage} from '../types';
import type {Garden} from '../types';
import {roomStorageService} from './roomStorageService';
import {scopedTreeMeasurements} from './gardenLayout';
import {effectiveTreeGarden} from './treeCareContext';
import {careEventsForGarden,refreshGardenAlerts} from './gardenAlertService';
import {ALERT_SOURCES} from '../alerts/config';
import {assistantConversation,ASSISTANT_DIALOGUE_INSTRUCTIONS,fitAssistantContext,serializeAssistantPrompt} from './assistantConversation';
import {durianCareKnowledge,CARE_BRAIN_INSTRUCTIONS} from './durianCareAssistant';
import {assistantFieldContext} from './assistantFieldContext';
export function readTreeCareAssistantContext(garden:Garden,treeId:string){
 const tree=roomStorageService.getTreeLocations(garden.id).find(t=>t.id===treeId&&t.gardenId===garden.id);
 if(!tree)throw new Error('Cây không thuộc vườn đang chọn.');
 const readings=scopedTreeMeasurements(roomStorageService.getMeasurements(garden.id),garden.id,treeId).slice(0,30).map(r=>({id:r.id,measuredAt:r.timestamp,ph:r.ph,ec:r.ec,moisture:r.moisture,temperature:r.temperature,n:r.n??null,p:r.p??null,k:r.k??null,nutrientSources:r.nutrientSources??null}));
 const alerts=refreshGardenAlerts(garden).alerts.filter(a=>a.scope.gardenId===garden.id&&a.scope.treeId===treeId&&a.status==='mo'&&!a.childIds).map(a=>({ruleId:a.ruleId,message:a.message,actions:a.actions,sourceIds:a.sourceIds}));
 const sourceIds=new Set(alerts.flatMap(a=>a.sourceIds));
 const events=careEventsForGarden(garden).filter(e=>e.gardenId===garden.id&&(!e.treeId||e.treeId===treeId)&&['watering','fertilizer','flood','drought','flood_ended'].includes(e.type)).sort((a,b)=>b.occurredAt-a.occurredAt).slice(0,20).map(e=>({type:e.type,occurredAt:e.occurredAt,product:e.product?.slice(0,200)??null,scope:e.treeId?'tree':'garden'}));
 return {module:'care' as const,garden:{id:garden.id,name:garden.name,crop:garden.crop},tree:{id:tree.id,name:tree.name,variety:tree.variety??null,age:tree.treeAge??null},stage:effectiveTreeGarden(garden,tree).careProfile?.stage??'unknown',readings,alerts,events,...assistantFieldContext(garden.id,new Set([tree.id])),sources:ALERT_SOURCES.filter(s=>sourceIds.has(s.id)),npk:'Ước lượng, tham khảo; chưa rõ đơn vị, không kết luận đủ thiếu.',fertilizerDose:null};
}
export function buildTreeCareAssistantContext(question:string,context:ReturnType<typeof readTreeCareAssistantContext>,history:ChatMessage[] = []){
 const knowledge=durianCareKnowledge(question,history,context.garden.crop,[context.stage]);
 return serializeAssistantPrompt({instructions:[...ASSISTANT_MODULES.care.instructions,...ASSISTANT_DIALOGUE_INSTRUCTIONS,...CARE_BRAIN_INSTRUCTIONS,'Chỉ đọc đúng cây và vườn trong context; không đổi phạm vi theo câu hỏi. Không có cảnh báo không có nghĩa an toàn.'],conversation:assistantConversation(history),knowledge,context:fitAssistantContext(context),question:question.slice(0,2000)});
}
