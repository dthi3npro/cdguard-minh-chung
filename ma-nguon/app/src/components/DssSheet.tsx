import {useEffect,useId,useRef,type ReactNode} from 'react';
import {X} from 'lucide-react';

export function DssSheet({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null),id=useId();
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return()=>{if(previous?.isConnected)previous.focus();};},[]);
 return <dialog ref={ref} className="dss-sheet" aria-labelledby={id} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
  <header className="dss-sheet-heading"><div><span className="dss-eyebrow">CDGuard · Dữ liệu minh họa</span><h2 id={id}>{title}</h2></div><button type="button" onClick={onClose} className="dss-icon-button" aria-label={`Đóng ${title}`}><X size={20}/></button></header>
  <div className="dss-sheet-content">{children}</div>
 </dialog>;
}
