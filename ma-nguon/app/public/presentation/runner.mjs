export const abortError=()=>new DOMException('Đã dừng quyền tự động','AbortError');
export function delay(ms,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(abortError());
  const stop=()=>{clearTimeout(timer);reject(abortError());};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},ms);
  signal.addEventListener('abort',stop,{once:true});
 });
}
/** Only one outstanding action; a revoked generation can never enqueue the next action. */
export class ScenarioRunner {
 constructor({perform,guard=()=>{},onState=()=>{},sleep=delay}){
  Object.assign(this,{perform,guard,onState,sleep,status:'idle',index:0,scenario:null,revision:0,pace:1,reason:''});
 }
 snapshot(){return {status:this.status,index:this.index,scenarioId:this.scenario?.id??null,total:this.scenario?.steps.length??0,reason:this.reason,revision:this.revision};}
 emit(){this.onState(this.snapshot());}
 revoke(status,reason){this.revision++;this.abort?.abort();this.status=status;this.reason=reason;this.emit();}
 pause(reason='Bạn đã tạm dừng. Quyền điều khiển thuộc người thuyết trình.'){this.revoke('manual',reason);}
 load(scenario){this.revoke('manual','Kịch bản đã chọn, chưa chạy.');this.scenario=scenario;this.index=0;this.emit();}
 async run({from=this.index,single=false}={}){
  if(!this.scenario)return;
  if(!Number.isInteger(from)||from<0||from>=this.scenario.steps.length){this.pause('Chọn một bước hợp lệ hoặc chạy lại từ đầu.');return;}
  this.revoke('running','');this.index=from;const revision=this.revision;
  const abort=new AbortController();this.abort=abort;this.emit();
  const alive=()=>{if(abort.signal.aborted||revision!==this.revision)throw abortError();this.guard();};
  try{
   while(this.index<this.scenario.steps.length){
    alive();const index=this.index,step=this.scenario.steps[index];this.emit();
    await this.perform(step,{signal:abort.signal,alive,scenario:this.scenario});alive();
    this.index=index+1;this.emit();
    if(single){this.pause('Đã thực hiện một bước. Bạn đang điều khiển thủ công.');return;}
    await this.sleep((step.hold??2800)*this.pace,abort.signal);alive();
   }
   this.status='complete';this.reason='Đã hết kịch bản. App tiếp tục cho phép thao tác trực tiếp.';this.emit();
  }catch(error){
   if(revision!==this.revision||abort.signal.aborted)return;
   this.revoke('blocked',error?.message||'Không xác định được trạng thái app. Đã dừng.');
  }
 }
}
