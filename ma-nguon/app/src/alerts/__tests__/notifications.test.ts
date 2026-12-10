import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dispatchGardenNotification,type NotificationDependencies} from '../../../server/gardenAlertNotifications';
import {evaluateAlerts} from '../evaluateAlerts';
test('server only sends critical alerts; a durable injected day claim prevents duplicate sends',async()=>{
  const now=Date.UTC(2026,0,20),claims=new Set<string>();let sent=0;
  const r={id:'w',gardenId:'garden-a',medium:'water' as const,ec:1600,measuredAt:now,source:'manual' as const};
  const alert=evaluateAlerts(r,[],{gardenId:'garden-a',now,events:[],profile:{ecChannelVerified:true,ecVerificationReference:'test',waterProbeSupported:true,waterProbeReference:'test'}}).alerts[0];
  const deps:NotificationDependencies={authenticate:async()=> 'u',ownedAlert:async()=>alert,targets:async()=>['test-only device token'],claim:async(uid,g,day)=>{const key=JSON.stringify([uid,g,day]);if(claims.has(key))return false;claims.add(key);return true;},send:async()=>{sent++;}};
  assert.equal((await dispatchGardenNotification(deps,'u','garden-a','key',now)).sent,1);
  assert.equal((await dispatchGardenNotification(deps,'u','garden-a','key',now)).reason,'daily_limit');assert.equal(sent,1);
  assert.equal((await dispatchGardenNotification({...deps,ownedAlert:async()=>({...alert,level:'info'})},'u','garden-a','key',now)).reason,'not_eligible');
  assert.equal((await dispatchGardenNotification(deps,'u','other-garden','key',now)).reason,'not_eligible');
  assert.equal((await dispatchGardenNotification({...deps,ownedAlert:async()=>null},'u','garden-a','key',now)).sent,0);
});
