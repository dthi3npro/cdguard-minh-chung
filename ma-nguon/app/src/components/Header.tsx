import React, {useEffect,useRef,useState} from 'react';
import type {Garden,UserProfile,SyncStatusState} from '../types';
import {ChevronDown,FlaskConical,LogOut,BookOpen,CircleHelp,X,RotateCcw} from 'lucide-react';
interface HeaderProps {
 currentGarden:Garden;userProfile:UserProfile|null;onLogout:()=>void;onResetApp:()=>void;
 onOpenConsultationHistory?:()=>void;onOpenUsageGuide?:()=>void;
 onChooseGarden?:()=>void;onSimulator?:()=>void;simulatorActive?:boolean;
 syncStatus?:SyncStatusState;compact?:boolean;choosingGarden?:boolean;
}
export const Header:React.FC<HeaderProps>=({currentGarden,userProfile,onLogout,onResetApp,onOpenConsultationHistory,onOpenUsageGuide,onChooseGarden,onSimulator,simulatorActive=false,syncStatus='disconnected',choosingGarden=false})=>{
 const [menu,setMenu]=useState(false),ref=useRef<HTMLElement>(null);
 const connected=currentGarden.online&&syncStatus==='updated';
 useEffect(()=>{if(!menu)return;const outside=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setMenu(false);};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setMenu(false);};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};},[menu]);
 const act=(action:()=>void)=>{setMenu(false);action();};
 return <header ref={ref} className="cdg-header cdg-header-clean sticky top-0 z-30">
  <div className="cdg-header-row">
   <button type="button" className="cdg-garden-select" data-guide="current-garden" aria-label={`Chọn vườn: ${currentGarden.name}`} aria-expanded={choosingGarden} onClick={onChooseGarden}><span>{currentGarden.name}</span><ChevronDown size={17}/></button>
   <div className="cdg-header-controls"><span role="status" data-guide="connection-status" className={`cdg-connection-dot ${connected?'is-online':''}`} aria-label={connected?'Thiết bị đã kết nối':'Chưa có tín hiệu thiết bị'} title={connected?'Thiết bị đã kết nối':'Chưa có tín hiệu thiết bị'}/>
    <button type="button" className="cdg-header-icon" aria-label="Simulator" title="Simulator" aria-pressed={simulatorActive} onClick={onSimulator}><FlaskConical size={20}/></button>
    <button type="button" className="cdg-header-icon cdg-account-button" aria-label="Tài khoản" aria-expanded={menu} aria-controls="account-menu" onClick={()=>setMenu(!menu)}>{userProfile?.photoURL?<img src={userProfile.photoURL} alt="" referrerPolicy="no-referrer"/>:<span>{(userProfile?.displayName||'C').charAt(0).toUpperCase()}</span>}</button>
   </div>
  </div>
  {menu&&<div id="account-menu" className="cdg-header-menu" aria-label="Tài khoản và hướng dẫn"><div className="flex items-center gap-2 border-b border-slate-100 px-4 pb-3"><div className="min-w-0 flex-1"><p className="truncate font-bold">{userProfile?.displayName||'Tài khoản'}</p><p className="truncate text-xs text-slate-500">{userProfile?.email||'Trên thiết bị này'}</p></div><button className="cdg-header-icon" aria-label="Đóng tài khoản" onClick={()=>setMenu(false)}><X size={18}/></button></div>
   {onOpenConsultationHistory&&<button className="cdg-menu-item" onClick={()=>act(onOpenConsultationHistory)}><BookOpen size={20}/>Nhật ký tư vấn</button>}
   {onOpenUsageGuide&&<button className="cdg-menu-item" onClick={()=>act(onOpenUsageGuide)}><CircleHelp size={20}/>Hướng dẫn sử dụng</button>}
   <button className="cdg-menu-item" onClick={()=>act(onResetApp)}><RotateCcw size={20}/>Đặt lại ứng dụng</button><button className="cdg-menu-item" onClick={()=>act(onLogout)}><LogOut size={20}/>Đăng xuất</button>
  </div>}
 </header>;
};
