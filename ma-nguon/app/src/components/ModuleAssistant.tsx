import { GuidedTour, type TourStep } from './GuidedTour';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, CircleHelp, Copy, Mic, Send, ShieldCheck, Sprout, Square, Trash2, Volume2, X, History, ArrowLeft, Sparkles, ArrowDown, LoaderCircle } from 'lucide-react';
import type { ChatMessage, CornerIndex, Garden } from '../types';
import type { TreeLocation } from '../services/roomStorageService';
import { ASSISTANT_MODULES, type AssistantModule } from '../config/assistantModules';
import { moduleChatScope, readModuleChat, saveModuleChat, readRelatedModuleChatSessions, archiveModuleChat, type ModuleChatSession } from '../services/moduleChatHistory';
import { sendTreeCRSMessage, sendTreeCareMessage, sendGardenCRSMessage, sendGardenCareMessage } from '../services/aiService';
import { useVoiceAssistant } from '../services/useVoiceAssistant';
import { useMotionSettings } from '../services/motionSettings';
import {chatGuideTopic,CHAT_GUIDE_REPLY,CHAT_GUIDE_FINISHED,type ChatGuideTopic} from '../tutorial/chatGuide';
import {buildChatContext} from '../services/chatContextBuilder';
import {chatSafetyGate,checklistWaterScenario} from '../services/chatSafetyGate';
import {groundedChatReply} from '../services/chatGrounding';
import {assistantCourtesy} from '../services/assistantConversation';

const stayInModule = () => {};
const CHAT_MIN_RESPONSE_MS=2400;

function AnswerText({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    return link ? <a key={i} href={link[2]} target="_blank" rel="noreferrer" className="underline">{link[1]}</a>
      : part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part;
  })}</>;
}

type ChecklistReviewProps = { standingWater?:boolean; onApplyStandingWater?:(value:boolean)=>void };

export function ModuleAssistant({ module, garden, tree, standingWater, onApplyStandingWater }: { module: AssistantModule; garden: Garden; tree?: TreeLocation } & ChecklistReviewProps) {
  const [,refresh]=useState(0);
  const scopeId=JSON.stringify([garden.id,tree?.id]);
  const [selection,setSelection]=useState<{scopeId:string;corner?:CornerIndex}>();
  const corner=selection?.scopeId===scopeId?selection.corner:undefined;
  useEffect(()=>{const changed=()=>refresh(n=>n+1);const events=['cdguard:measurements-changed','cdguard:trees-changed','cdguard:incoming-reading-changed','cdguard:outbox-changed','storage','online','offline','focus'];events.forEach(e=>window.addEventListener(e,changed));return()=>events.forEach(e=>window.removeEventListener(e,changed));},[garden.id,tree?.id]);
  const context=buildChatContext(garden,{treeId:tree?.id,module,corner,runtime:{standingWater}});
  const scope = moduleChatScope(module, garden.id, tree?.id,context.contextKey);
  return <>
   {tree&&<label className="mb-2 flex w-full shrink-0 items-center justify-between gap-2 rounded-xl border bg-white px-2 py-1 text-sm">
    <span className="min-w-0 leading-tight">Góc dùng để trả lời</span>
    <select className="min-h-11 min-w-0 max-w-[60%] shrink-0 rounded-lg border px-2" value={corner??''} onChange={event=>setSelection({scopeId,corner:event.target.value?Number(event.target.value) as CornerIndex:undefined})}>
     <option value="">Ưu tiên tự động{context.tree?.corner&&!corner?` · Góc ${context.tree.corner}`:''}</option>
     {[1,2,3,4].map(value=><option key={value} value={value}>Góc {value}</option>)}
    </select>
   </label>}
   <ModuleChat key={scope} module={module} garden={garden} tree={tree} scope={scope} contextKey={context.contextKey} corner={corner} activeCorner={context.tree?.corner??null} standingWater={standingWater} onApplyStandingWater={onApplyStandingWater}/>
  </>;
}
const ModuleChat: React.FC<{ module: AssistantModule; garden: Garden; tree?: TreeLocation; scope: string;contextKey:string;corner?:CornerIndex;activeCorner:number|null } & ChecklistReviewProps> = ({ module, garden, tree, scope,contextKey,corner,activeCorner,standingWater,onApplyStandingWater }) => {
  const config = ASSISTANT_MODULES[module], crs = module === 'crs';
  const scopeName=tree?`${tree.name}${activeCorner?` · Góc ${activeCorner}`:''}`:'Toàn vườn';
  const [showHistory,setShowHistory]=useState(false),[archive,setArchive]=useState<ModuleChatSession|null>(null);
  const [sessions,setSessions]=useState(()=>readRelatedModuleChatSessions(scope));
  const [messages, setMessages] = useState(() => readModuleChat(scope));
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false);
  const [checklistReview,setChecklistReview]=useState<{replyId:string;standingWater:boolean}>();
  const [phase,setPhase]=useState<'local'|'ai'|'fallback'|'done'>('local');
  const [notice, setNotice] = useState(''), [options, setOptions] = useState(false), [clear, setClear] = useState(false);
  const [lesson, setLesson] = useState<number | null>(null), [copied, setCopied] = useState('');
  const openTopicGuide=(topic:ChatGuideTopic)=>window.dispatchEvent(new CustomEvent('cdguard:chat-guide',{detail:{topic,module,treeId:tree?.id,scope}}));
  const [count, setCount] = useState(30);
  const [suggestions, setSuggestions] = useState(false);
  const [arriving, setArriving] = useState<string[]>([]);
  const [revealing,setRevealing]=useState<{id:string;length:number}|null>(null);
  const [away, setAway] = useState(false), [unread, setUnread] = useState(false);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null), following = useRef(true);
  const previousHeight = useRef<number | null>(null), opened = useRef(false);
  const scrollToLatest = (smooth = true) => {
    following.current = true; setAway(false); setUnread(false);
    const log = logRef.current;
    log?.scrollTo({ top: log.scrollHeight, behavior: smooth && !motion.reduced && motion.level !== 'light' ? 'smooth' : 'auto' });
  };
  const tutorialKey = `${scope}:tutorial-v3-sketch`;
  const tourSteps = useMemo<TourStep[]>(() => [
    {tab:'ai_assistant',target:'module-scope',title:'Đúng trợ lý, đúng cây hoặc vườn',text:`${config.title} chỉ đọc ${tree?'cây đang chọn':'toàn vườn đang chọn'}. Tên cây hoặc vườn hiện ở đây; hội thoại CRS và chăm sóc được lưu riêng.`},
    {tab:'ai_assistant',target:'module-suggestions',title:'Chọn câu gợi ý',text:'Chạm nút ngôi sao để mở câu gợi ý, rồi chọn câu để điền vào ô soạn. Bạn có thể sửa trước khi gửi.'},
    {tab:'ai_assistant',target:'module-question',title:'Viết câu hỏi',text:crs?'Hỏi về CRS, pH phục vụ CRS, sa cấu hoặc lịch sử vôi. CRS nghiên cứu tính trong màn kết quả, trợ lý không tự sinh số hoặc liều bón.':'Hỏi về tưới, thoát nước, triệu chứng trên cây hoặc số đo đã lưu. Mô tả biểu hiện và thời điểm bắt đầu; trợ lý đối chiếu tài liệu rồi hỏi thêm khi cần.'},
    {tab:'ai_assistant',target:'module-microphone',title:'Có thể nhập bằng lời nói',text:'Bấm micro, nói rồi kiểm tra lại chữ. Micro không tự gửi. Nếu máy chưa hỗ trợ, bạn vẫn có thể gõ.'},
    {tab:'ai_assistant',target:'module-send',title:'Gửi khi đã sẵn sàng',text:'Bấm mũi tên để gửi câu hỏi thật. Hướng dẫn không tự gửi câu hỏi hoặc gọi AI.'},
    {tab:'ai_assistant',target:'module-messages',title:'Đọc hoặc nghe trả lời',text:'Câu trả lời xuất hiện ở đây. Khi có câu trả lời, dùng nút Nghe để nghe đọc hoặc Sao chép để giữ lại.'},
    {tab:'ai_assistant',target:'module-options',title:'Mở lại hướng dẫn',text:'Biểu tượng đồng hồ mở lịch sử riêng của phạm vi này. Biểu tượng sách có Cách dùng và Chat mới; Chat mới cất hội thoại hiện tại vào lịch sử trước khi bắt đầu lại.'},
  ], [module,tree?.id]);
  const [invite, setInvite] = useState(() => { try { return !localStorage.getItem(tutorialKey); } catch { return true; } });
  const locked = useRef(false), revision = useRef(0);
  const voice = useVoiceAssistant(scope, setInput), motion = useMotionSettings();
  useEffect(() => () => { revision.current++; }, []);
  useEffect(() => {
    const draft = draftRef.current;
    if (draft) {
      draft.style.height = 'auto';
      const height = draft.scrollHeight + 2;
      draft.style.height = `${Math.min(height, 104)}px`;
      draft.style.overflowY = height > 104 ? 'auto' : 'hidden';
    }
  }, [input]);
  useLayoutEffect(() => {
    const log = logRef.current;
    if (!log) return;
    if (previousHeight.current !== null) {
      log.scrollTop += log.scrollHeight - previousHeight.current;
      previousHeight.current = null;
    } else if (following.current) {
      scrollToLatest(opened.current);
    } else if (messages.at(-1)?.sender === 'assistant') setUnread(true);
    opened.current = true;
  }, [messages, busy, count]);
  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const observer = new ResizeObserver(() => {
      if (following.current && log.clientHeight) log.scrollTop = log.scrollHeight;
    });
    observer.observe(log);
    return () => observer.disconnect();
  }, []);
  useEffect(()=>{
    if(!revealing)return;
    const text=messages.find(m=>m.id===revealing.id)?.text||'';
    if(motion.reduced||revealing.length>=text.length){setRevealing(null);return;}
    const timer=window.setTimeout(()=>setRevealing(r=>r?{...r,length:r.length+6}:null),35);
    return ()=>window.clearTimeout(timer);
  },[revealing,messages,motion.reduced]);
  const save = (next: ChatMessage[]) => {
    setMessages(next.slice(-200));
    if (!saveModuleChat(scope, next)) setNotice('Chưa lưu được lịch sử trên máy. Hãy kiểm tra dung lượng.');
  };
  const finishLesson = () => { setLesson(null); setInvite(false); try { localStorage.setItem(tutorialKey, 'seen'); } catch { /* Replay remains available. */ } };
  async function send(question = input) {
    question = question.trim().slice(0, 2000);
    if (!question || locked.current || lesson !== null) return;
    locked.current = true; voice.stop(); setBusy(true); setPhase('local'); setNotice(''); setRevealing(null);setChecklistReview(undefined);
    const version = ++revision.current;
    const id = crypto.randomUUID();
    const next = [...messages, { id, sender: 'user' as const, text: question, timestamp: Date.now(),contextKey }];
    following.current = true; setAway(false); setUnread(false);
    setArriving([id]); save(next); setInput(''); setSuggestions(false);
    const progress=(phase:'local'|'ai'|'fallback'|'done')=>{
      if(revision.current===version)setPhase(phase);
    };
    try {
      const runtime={standingWater};
      const context=buildChatContext(garden,{treeId:tree?.id,module,corner,runtime});
      const allowed=chatSafetyGate(question).state==='allow';
      const scenario=allowed&&tree&&onApplyStandingWater?checklistWaterScenario(question):null;
      const current=context.app.priorityChecklist;
      const candidate=scenario===null?null:buildChatContext(garden,{treeId:tree?.id,module,corner,now:context.capturedAt,runtime:{standingWater:scenario}}).app.priorityChecklist;
      const review=current&&candidate&&scenario!==null;
      const changed=review&&(current.title!==candidate.title||current.steps[0]?.what!==candidate.steps[0]?.what);
      const canApply=review&&scenario!==Boolean(standingWater);
      const [answer] = await Promise.all([review&&current&&candidate
       ? groundedChatReply(`**${changed?'Có thể đổi bước ưu tiên':'Giữ bước ưu tiên hiện tại'}**\nHiện tại: ${current.title}.\nNếu ${scenario?'gốc đang đọng nước':'gốc đã hết đọng nước'}: ${candidate.title}.\n\n${candidate.why}\nBước đầu: ${candidate.steps[0]?.what??'chưa có'}. ${candidate.steps[0]?.how??''}${canApply?'\n\nNếu đúng tình trạng thực tế của cây, bấm áp dụng để cập nhật ghi nhận quanh gốc.':''}`,context,true)
       :allowed&&chatGuideTopic(question) ? groundedChatReply(CHAT_GUIDE_REPLY,context,true) : tree ? (crs ? sendTreeCRSMessage : sendTreeCareMessage)(question, messages.slice(-12), garden, tree.id,progress,runtime,corner) : (crs ? sendGardenCRSMessage : sendGardenCareMessage)(question,messages.slice(-12),garden,progress),new Promise<void>(resolve=>window.setTimeout(resolve,assistantCourtesy(question)?180:CHAT_MIN_RESPONSE_MS))]);
      if (revision.current !== version) return;
      const replyId = crypto.randomUUID();
      if(canApply&&scenario!==null)setChecklistReview({replyId,standingWater:scenario});
      setArriving(ids => [...ids, replyId]);
      if(!motion.reduced)setRevealing({id:replyId,length:0});
      save([...next, { id: replyId, sender: 'assistant', text: answer, timestamp: Date.now(),contextKey }]);
    } catch { if (revision.current === version) setNotice('Chưa nhận được trả lời. Bạn có thể gửi lại câu hỏi.'); }
    finally { if (revision.current === version) { locked.current = false; setBusy(false); } }
  }
  return <section data-module-chat={module} className={`cdg-module-chat relative flex min-h-[65dvh] w-full flex-col overflow-hidden rounded-3xl border bg-white ${crs ? 'border-emerald-200' : 'border-sky-200'}`}>
    <header data-guide="module-scope" className={`border-b p-3 ${crs ? 'bg-emerald-50' : 'bg-sky-50'}`}>
      <div className="flex items-center gap-2"><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white ${crs ? 'bg-emerald-900' : 'bg-sky-900'}`}><span aria-hidden="true" className={`cdg-assistant-mascot ${crs ? "is-crs" : "is-care"}`}/></span>
        <div className="min-w-0 flex-1"><h3 className="truncate text-base leading-tight font-extrabold">{config.title}</h3><p className="truncate text-xs text-slate-600">{scopeName} · {garden.name}</p></div>
        <button type="button" aria-label="Lịch sử chat" title="Lịch sử riêng của phạm vi này" onClick={()=>{voice.stop();setSessions(readRelatedModuleChatSessions(scope));setArchive(null);setShowHistory(true);setOptions(false);}} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white"><History size={20}/></button>
        <button data-guide="module-options" type="button" onClick={() => setOptions(!options)} aria-label="Tùy chọn chat và hướng dẫn" aria-expanded={options} className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white"><BookOpen size={21}/>{invite && <span aria-label="Có hướng dẫn sử dụng" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-500"/>}</button>
      </div>
      {options && <div className="mt-3 grid grid-cols-2 gap-2"><button onClick={() => { voice.stop(); setLesson(0); setOptions(false); }} className="cdg-secondary-button text-sm"><CircleHelp size={18}/>Cách dùng</button><button disabled={busy || !messages.length} onClick={() => setClear(true)} className="cdg-secondary-button text-sm disabled:opacity-40"><Trash2 size={18}/>Chat mới</button><details data-chat="privacy" className="col-span-2 text-xs text-slate-600"><summary>Dữ liệu trò chuyện</summary><p className="pt-2">Hội thoại lưu trên máy. Khi gửi, câu hỏi, hồ sơ, số đo và các tin gần đây trong mảng {config.shortTitle} được gửi qua dịch vụ AI.{!crs&&' Phần chăm sóc còn dùng ghi chú dạng chữ, nhật ký và số đo nước tưới; chưa gửi ảnh để phân tích.'} Khi AI không trả lời phù hợp, app dùng dữ liệu và hướng dẫn tại chỗ. Tham khảo, nên hỏi cán bộ khuyến nông.</p></details></div>}
    </header>
    <div ref={logRef} onScroll={e => {
      const log = e.currentTarget, near = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
      following.current = near; setAway(!near); if (near) setUnread(false);
    }} data-guide="module-messages" data-chat="messages" role="log" aria-label={`Hội thoại ${config.title}`} aria-live="polite" aria-busy={busy} className="max-h-[50dvh] min-h-44 flex-1 space-y-4 overflow-y-auto bg-slate-50/60 p-3">
      {!messages.length && <div data-chat="welcome" className="py-5 text-center"><span className={`mx-auto mb-3 grid h-16 w-16 place-items-center rounded-3xl ${crs ? 'bg-emerald-100 text-emerald-900' : 'bg-sky-100 text-sky-900'}`}><span aria-hidden="true" className={`cdg-assistant-mascot ${crs ? "is-crs" : "is-care"}`}/></span><h4 className="text-xl font-extrabold">Mình có thể giúp gì?</h4><p className="mt-2 text-sm text-slate-600">{tree?config.welcome:config.welcome.replace('cây này','vườn này')}</p><div className="mt-4 grid gap-2">{config.questions.slice(0,2).map(raw=>{const q=tree?raw:raw.replace(/cây này/gi,'vườn này');return <button key={q} type="button" onClick={()=>{setInput(q);draftRef.current?.focus();}} className="min-h-11 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold">{q}</button>;})}</div>{invite&&<button type="button" onClick={()=>{voice.stop();setLesson(0);}} className="mt-2 min-h-11 text-sm font-semibold underline">Xem cách dùng trợ lý</button>}</div>}
      {messages.length > count && <button className="min-h-11 w-full text-sm font-bold" onClick={() => {previousHeight.current=logRef.current?.scrollHeight ?? null;setCount(v => v + 30);}}>Xem tin trước</button>}
      {messages.slice(-count).map((m,index,visible) => <article key={m.id} data-chat-bubble={m.sender} onAnimationEnd={() => setArriving(ids => ids.filter(id => id !== m.id))} className={`max-w-[94%] rounded-2xl p-3 ${!motion.reduced && arriving.includes(m.id) ? `cdg-chat-arrive-${m.sender}` : ''} ${m.sender === 'user' ? `ml-auto rounded-br-md text-white ${crs ? 'bg-emerald-900' : 'bg-sky-900'}` : 'mr-auto rounded-bl-md border border-slate-100 bg-white text-slate-800'}`}>
        <p className="mb-1 text-[11px] font-bold opacity-70">{m.sender === 'user' ? 'Bạn' : config.title}</p><div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.sender === 'user' ? m.text : <AnswerText text={revealing?.id===m.id?m.text.slice(0,revealing.length):m.text}/>}</div>{revealing?.id===m.id&&<button type="button" onClick={()=>setRevealing(null)} className="min-h-11 text-xs font-bold underline">Đang hiện chữ · Xem ngay toàn bộ</button>}
        {m.sender === 'assistant' && m.text.includes(CHAT_GUIDE_REPLY) && visible[index-1]?.sender==='user' && chatGuideTopic(visible[index-1].text) && <button type="button" className="cdg-primary-button mt-2 w-full" onClick={()=>openTopicGuide(chatGuideTopic(visible[index-1].text)!)}>Xem hướng dẫn</button>}
        {checklistReview?.replyId===m.id&&revealing?.id!==m.id&&onApplyStandingWater&&<div className="mt-2 grid gap-2"><button type="button" className="cdg-primary-button w-full" onClick={()=>{onApplyStandingWater(checklistReview.standingWater);setChecklistReview(undefined);}}>Áp dụng vào checklist</button><button type="button" className="cdg-secondary-button w-full" onClick={()=>{setChecklistReview(undefined);setNotice('Đã giữ checklist hiện tại.');}}>Giữ checklist hiện tại</button></div>}
        {m.sender==='assistant' && m.text===CHAT_GUIDE_FINISHED && index===visible.length-1 && <div className="mt-2 flex gap-2"><button type="button" className="cdg-secondary-button" onClick={()=>save([...messages,{id:crypto.randomUUID(),sender:'user',text:'Đã hiểu',timestamp:Date.now()}])}>Đã hiểu</button><button type="button" className="cdg-primary-button" onClick={()=>{const previous=[...messages].reverse().find(item=>item.sender==='user'&&chatGuideTopic(item.text));const topic=previous&&chatGuideTopic(previous.text);if(topic)openTopicGuide(topic);}}>Chưa hiểu · xem lại</button></div>}
        {m.sender === 'assistant' && <div className="mt-2 flex gap-2 border-t border-slate-100 pt-1"><button type="button" disabled={!voice.canSpeak} onClick={() => voice.readAnswer(m.id, m.text)} className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-bold disabled:opacity-40">{voice.speakingId === m.id ? <Square size={15}/> : <Volume2 size={16}/>} {voice.speakingId === m.id ? 'Dừng' : 'Nghe'}</button><button onClick={async () => { try { await navigator.clipboard.writeText(m.text); setCopied(m.id); } catch { setNotice('Chưa sao chép được. Bạn có thể chọn đoạn chữ để sao chép.'); } }} className="flex min-h-11 items-center gap-1 px-2 text-xs font-bold">{copied === m.id ? <Check size={16}/> : <Copy size={16}/>}Sao chép</button></div>}
      </article>)}
      {busy && <div role="status" className="cdg-chat-wait"><span className="cdg-chat-dots" aria-hidden="true"><i/><i/><i/></span><span>{{local:'Đang đối chiếu số đo…',ai:'Đang phân tích hồ sơ với AI…',fallback:'Đang tra cứu tài liệu trên máy…',done:'Đang hoàn tất câu trả lời…'}[phase]}</span></div>}
    </div>
    <div data-chat="composer" className="relative border-t bg-white p-3">
      {away && !suggestions && <button type="button" onClick={()=>scrollToLatest()} className="cdg-chat-latest"><ArrowDown size={17}/>{unread ? 'Có trả lời mới' : 'Về tin mới nhất'}</button>}
      {suggestions && <div id={`${module}-chat-suggestions`} className="cdg-chat-suggestions" aria-label="Câu hỏi gợi ý"><div className="flex items-center justify-between"><b className="text-sm">Gợi ý câu hỏi</b><button type="button" onClick={()=>setSuggestions(false)} aria-label="Đóng câu hỏi gợi ý" className="grid h-11 w-11 place-items-center"><X size={18}/></button></div>{config.questions.map(raw => {const q=tree?raw:raw.replace(/cây này/gi,'vườn này');return <button type="button" key={q} disabled={busy} onClick={() => {setInput(q);setSuggestions(false);draftRef.current?.focus();}} className="block min-h-11 w-full rounded-xl border px-3 py-2 text-left text-sm font-semibold disabled:opacity-40">{q}</button>;})}</div>}
      <form onSubmit={e => { e.preventDefault(); void send(); }} className="flex flex-wrap items-end gap-2"><button data-guide="module-suggestions" type="button" aria-label="Gợi ý câu hỏi" aria-expanded={suggestions} aria-controls={`${module}-chat-suggestions`} onClick={()=>setSuggestions(!suggestions)} className="grid h-12 w-11 shrink-0 place-items-center rounded-2xl bg-slate-100"><Sparkles size={20}/></button><button data-guide="module-microphone" type="button" aria-label={voice.listening ? 'Dừng micro' : 'Nhập bằng giọng nói'} disabled={busy || !voice.canListen} onClick={() => void voice.toggleListening(input)} className={`grid h-12 w-11 shrink-0 place-items-center rounded-2xl disabled:opacity-40 ${voice.listening ? 'bg-red-100 text-red-800' : 'bg-slate-100'}`}>{voice.listening ? <Square size={20}/> : <Mic size={20}/>}</button>
        <textarea ref={draftRef} data-guide="module-question" aria-label={crs ? (tree?'Hỏi về CRS của cây':'Hỏi về CRS toàn vườn') : (tree?'Hỏi chăm sóc cây':'Hỏi chăm sóc toàn vườn')} placeholder={crs ? 'Hỏi về CRS…' : 'Hỏi chăm sóc…'} value={input} maxLength={2000} rows={1} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}} onChange={e => setInput(e.target.value)} className="min-h-12 min-w-[140px] flex-1 resize-none rounded-2xl border border-slate-200 p-3 text-base"/>
        <button data-guide="module-send" type="submit" disabled={busy || !input.trim()} aria-label={busy?'Đang chờ trả lời':'Gửi câu hỏi'} title="Gửi câu hỏi · Ctrl/⌘ + Enter" className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white disabled:opacity-40 ${crs ? 'bg-emerald-900' : 'bg-sky-900'}`}>{busy?<LoaderCircle size={20} className="cdg-chat-sending"/>:<Send size={20}/>}</button>
      </form>
      {(notice || voice.notice) && <p role="status" className="mt-2 text-sm text-slate-600">{notice || voice.notice}</p>}
    </div>
    {clear && <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 p-4"><section role="dialog" aria-modal="true" aria-label="Làm mới hội thoại" className="space-y-4 rounded-3xl bg-white p-5"><h4 className="text-lg font-extrabold">Làm mới chat {config.shortTitle}?</h4><p className="text-sm">Chat hiện tại của {scopeName} được cất vào Lịch sử riêng trước khi bắt đầu chat mới.</p><div className="flex gap-2"><button onClick={() => setClear(false)} className="cdg-secondary-button">Giữ lại</button><button onClick={() => { if(!archiveModuleChat(scope,messages)){setNotice('Chưa cất được lịch sử. Cuộc trò chuyện hiện tại vẫn được giữ.');setClear(false);return;}voice.stop();save([]);setSessions(readRelatedModuleChatSessions(scope));setInput('');setClear(false);setOptions(false); }} className="cdg-primary-button">Làm mới</button></div></section></div>}
    {showHistory&&<div className="absolute inset-0 z-10 flex flex-col overflow-hidden rounded-3xl bg-white" role="dialog" aria-modal="true" aria-label={`Lịch sử ${config.title} · ${scopeName}`}><header className="flex min-h-14 items-center gap-2 border-b p-2">{archive&&<button type="button" onClick={()=>setArchive(null)} aria-label="Về danh sách lịch sử" className="cdg-compact-back"><ArrowLeft size={18}/></button>}<div className="min-w-0 flex-1"><b className="block text-sm">Lịch sử · {config.shortTitle}</b><small className="block truncate text-slate-500">{scopeName} · {garden.name}</small></div><button type="button" onClick={()=>{setShowHistory(false);setArchive(null);}} aria-label="Đóng lịch sử chat" className="cdg-compact-back"><X size={19}/></button></header><div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">{archive?<><p className="text-xs text-slate-500">Đã cất {new Date(archive.savedAt).toLocaleString('vi-VN')} · chỉ xem</p>{archive.messages.map(m=><article key={m.id} className={`whitespace-pre-wrap rounded-2xl p-3 text-sm ${m.sender==='user'?'ml-4 bg-emerald-50':'mr-4 bg-slate-50'}`}><b className="mb-1 block text-xs">{m.sender==='user'?'Bạn':config.title}</b><AnswerText text={m.text}/></article>)}</>:<><p className="text-xs text-slate-500">Chat hiện tại tự lưu trên máy. Chat mới sẽ cất cuộc trò chuyện cũ ở đây; lịch sử toàn vườn và từng cây tách riêng.</p>{sessions.length?sessions.map(item=><button type="button" key={item.id} onClick={()=>setArchive(item)} className="block min-h-16 w-full rounded-2xl border p-3 text-left"><b className="line-clamp-2 block text-sm">{item.title}</b><small className="text-slate-500">{new Date(item.savedAt).toLocaleString('vi-VN')} · {item.messages.length} tin</small></button>):<p className="rounded-2xl bg-slate-50 p-3 text-sm">Chưa có cuộc trò chuyện đã cất trong phạm vi này.</p>}</>}</div></div>}
    {lesson !== null && <GuidedTour steps={tourSteps} initialPlaying={false} zIndex={140} scopeSelector={`[data-module-chat="${module}"]`} label={config.title} finishLabel="Bắt đầu hỏi" onNavigate={stayInModule} onClose={finishLesson}/>}

  </section>;
};
