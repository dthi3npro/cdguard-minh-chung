const RELOAD_KEY='cdguard-module-recovery-at-v1';
export interface RecoveryContext {
 online:boolean;now:number;storage:Pick<Storage,'getItem'|'setItem'>;reload:()=>void;
}
export function isModuleLoadError(error:unknown):boolean {
 const message=error instanceof Error?error.message:typeof error==='string'?error:'';
 return /Failed to fetch dynamically imported module|Importing a module script failed|Loading (?:CSS )?chunk .+ failed|Unable to preload CSS|error loading dynamically imported module/i.test(message);
}
/** At most one automatic refresh per minute, even across failed reloads. Never clears user storage. */
export function recoverModuleLoad(error:unknown,context:RecoveryContext):boolean {
 if(!context.online||!isModuleLoadError(error))return false;
 try{
  const previous=context.storage.getItem(RELOAD_KEY),last=previous===null?null:Number(previous);
  if(last!==null&&Number.isFinite(last)&&context.now-last<60_000)return false;
  context.storage.setItem(RELOAD_KEY,String(context.now));context.reload();return true;
 }catch{return false;}
}
export function recoverModuleInBrowser(error:unknown):boolean {
 try{return recoverModuleLoad(error,{online:navigator.onLine,now:Date.now(),storage:window.sessionStorage,reload:()=>window.location.reload()});}
 catch{return false;}
}
export function installModuleRecovery(target:EventTarget=window,context?:RecoveryContext){
 const handler=(event:Event)=>{
  const error=(event as Event&{payload?:unknown}).payload;
  if(context?recoverModuleLoad(error,context):recoverModuleInBrowser(error))event.preventDefault();
 };
 target.addEventListener('vite:preloadError',handler);
 return()=>target.removeEventListener('vite:preloadError',handler);
}
