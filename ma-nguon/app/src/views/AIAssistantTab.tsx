import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Garden, ChatMessage } from '../types';
import { sendChatMessage } from '../services/aiService';
import { localStorageService } from '../services/localStorageService';
import { roomStorageService } from '../services/roomStorageService';
import { fieldJournal } from '../services/fieldJournalService';
import { useVoiceAssistant } from '../services/useVoiceAssistant';
import { ConsultationHistoryModal } from '../components/ConsultationHistoryModal';
import { ChatTutorial, CHAT_TUTORIAL_KEY, CHAT_EXAMPLE_QUESTION, CHAT_EXAMPLE_ANSWER } from '../components/ChatTutorial';
import { Send, Trash2, Sparkles, BookOpen, BookmarkCheck, CircleHelp, Mic, Square, Volume2, Plus, X, Sprout, ArrowUpRight } from 'lucide-react';
import type { TabType } from '../components/BottomNav';
import { AppHelpTab } from './AppHelpTab';
import { useMotionSettings } from '../services/motionSettings';

interface AIAssistantTabProps {
  garden: Garden;
  gardens: Garden[];
  onNavigateToTab: (tab: TabType) => void;
  suppressTutorial?: boolean;
}
const QUICK_QUESTIONS = ['Phân tích kỹ các chỉ số gần nhất', 'Vườn đang thế nào?', 'Hôm nay cần kiểm tra gì?', 'Tổng kết tất cả các vườn'];
const BUTTON = 'min-h-12 rounded-xl px-3 py-2 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40';

function formatText(text: string) {
  return text.split(/(\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|https?:\/\/[^\s]+)/g).map((part, i) => {
    const markdownLink = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (markdownLink) return <a key={i} href={markdownLink[2]} target="_blank" rel="noopener noreferrer" className="text-emerald-800 underline underline-offset-2 break-words">{markdownLink[1]}</a>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i} className="font-bold text-slate-900">{part.slice(2, -2)}</strong>;
    if (/^https?:\/\//.test(part)) {
      const url = part.replace(/[.,;!]+$/, '');
      return <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 break-all text-emerald-800 underline underline-offset-2">{new URL(url).hostname.replace(/^www\./, '')}<ArrowUpRight className="h-3 w-3 shrink-0" /></a>;
    }
    return part;
  });
}

// Only the answer currently being typed needs its text parsed again.
const ChatText = React.memo(({ text, user }: { text: string; user: boolean }) => <>{user ? text : formatText(text)}</>);

export const AIAssistantTab: React.FC<AIAssistantTabProps> = ({ garden, gardens, onNavigateToTab, suppressTutorial = false }) => {
  const motion = useMotionSettings();
  const [visibleCount, setVisibleCount] = useState(40);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [typing, setTyping] = useState<{ id: string; text: string; visible: number } | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [notice, setNotice] = useState('');
  const [showComparison, setShowComparison] = useState(false);
  const [comparisonIds, setComparisonIds] = useState<string[]>([garden.id]);
  const [selectedTreeId, setSelectedTreeId] = useState('');
  const [showAppHelp, setShowAppHelp] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showTutorialInvite, setShowTutorialInvite] = useState(false);
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialChars, setTutorialChars] = useState(0);
  const [taskDraft, setTaskDraft] = useState<{ title: string; detail: string; treeId: string; dueDate: string } | null>(null);
  const [taskError, setTaskError] = useState('');
  const requestVersion = useRef(0);
  const sending = useRef(false);
  const sessionHistory = useRef<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const voice = useVoiceAssistant(garden.id, setInput);
  const trees = useMemo(() => roomStorageService.getTreeLocations(garden.id), [garden.id]);
  const tutorialMessages: ChatMessage[] = tutorialStep >= 2 ? [
    { id: 'tutorial-user', sender: 'user', text: CHAT_EXAMPLE_QUESTION, timestamp: 0 },
    ...(tutorialStep >= 3 ? [{ id: 'tutorial-answer', sender: 'assistant' as const, text: CHAT_EXAMPLE_ANSWER, timestamp: 0 }] : []),
  ] : [];
  const displayedMessages = tutorialActive ? tutorialMessages : messages.slice(-visibleCount);

  useEffect(() => {
    if (suppressTutorial) return;
    try { if (!localStorage.getItem(CHAT_TUTORIAL_KEY)) setShowTutorialInvite(true); }
    catch { /* Manual replay is still available if browser storage is blocked. */ }
  }, [suppressTutorial]);
  useEffect(() => {
    if (!tutorialActive || tutorialStep !== 3) return;
    setTutorialChars(0);
    if (motion.reduced) { setTutorialChars(CHAT_EXAMPLE_ANSWER.length); return; }
    const interval = motion.level === 'light' ? 100 : 40;
    const timer = window.setInterval(() => setTutorialChars(count => {
      const next = document.hidden ? CHAT_EXAMPLE_ANSWER.length : Math.min(CHAT_EXAMPLE_ANSWER.length, count + (motion.level === 'light' ? 24 : 12));
      if (next === CHAT_EXAMPLE_ANSWER.length) window.clearInterval(timer);
      return next;
    }), interval);
    return () => window.clearInterval(timer);
  }, [tutorialActive, tutorialStep, motion.level, motion.reduced]);
  const dismissTutorialInvite = () => {
    setShowTutorialInvite(false);
    try { localStorage.setItem(CHAT_TUTORIAL_KEY, 'seen'); } catch { /* Storage is optional for replay. */ }
  };
  const startTutorial = () => {
    if (loading) return;
    voice.stop(); setTyping(null); setShowOptions(false); setShowComparison(false);
    dismissTutorialInvite(); setTutorialStep(0); setTutorialActive(true);
  };
  const finishTutorial = () => {
    setTutorialActive(false); setTutorialStep(0); setTutorialChars(0);
    setNotice('Đã kết thúc hướng dẫn và xóa tin nhắn minh họa.');
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  useEffect(() => {
    requestVersion.current++;
    const saved = localStorageService.getChatHistory(garden.id).filter(message => !message.id.startsWith('init-msg'));
    sessionHistory.current = saved.slice(-6);
    sending.current = false;
    setMessages(saved); setLoading(false); setTyping(null); setInput(''); setTaskDraft(null); setNotice('');
    setVisibleCount(40);
    setComparisonIds([garden.id]); setShowComparison(false); setSelectedTreeId('');
    return () => { requestVersion.current++; };
  }, [garden.id]);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll || document.hidden) return;
    // Do not launch a new smooth-scroll animation for every typewriter tick.
    scroll.scrollTo({ top: scroll.scrollHeight, behavior: typing || tutorialActive || motion.level === 'light' || motion.reduced ? 'auto' : 'smooth' });
  }, [messages, loading, typing?.visible, tutorialStep, tutorialChars, motion.level, motion.reduced]);
  useEffect(() => {
    if (!typing) return;
    if (motion.reduced) { setTyping(null); return; }
    const interval = motion.level === 'light' ? 100 : 40;
    const chunk = Math.max(1, Math.ceil(typing.text.length / (motion.level === 'light' ? 40 : 100)));
    const timer = window.setInterval(() => setTyping(current => {
      if (!current || current.id !== typing.id) return current;
      const visible = document.hidden ? current.text.length : Math.min(current.text.length, current.visible + chunk);
      return visible === current.text.length ? null : { ...current, visible };
    }), interval);
    return () => window.clearInterval(timer);
  }, [typing?.id, motion.level, motion.reduced]);
  useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.style.height = 'auto';
    inputRef.current.style.height = `${Math.min(96, inputRef.current.scrollHeight + 2)}px`;
  }, [input]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 5000); return () => clearTimeout(timer); }, [notice]);

  const handleSend = async (queryText?: string) => {
    const question = (queryText || input).trim();
    if (!question || sending.current || tutorialActive || showTutorialInvite) return;
    voice.stop(); setTyping(null); sending.current = true;
    const version = ++requestVersion.current;
    const userMsg: ChatMessage = { id: `usr-${Date.now()}`, sender: 'user', text: question, timestamp: Date.now() };
    const next = [...messages, userMsg];
    setMessages(next); localStorageService.saveChatHistory(next, garden.id); setInput(''); setLoading(true);
    const delay = new Promise<void>(resolve => window.setTimeout(resolve, 1000 + Math.floor(Math.random() * 2001)));
    try {
      const [reply] = await Promise.all([sendChatMessage(question, sessionHistory.current, garden, gardens, comparisonIds,
        { treeId: selectedTreeId || undefined }), delay]);
      if (version !== requestVersion.current) return;
      const botMsg: ChatMessage = { id: `bot-${Date.now()}`, sender: 'assistant', text: reply, timestamp: Date.now() };
      sessionHistory.current = [...sessionHistory.current, userMsg, botMsg].slice(-6);
      setTyping({ id: botMsg.id, text: reply, visible: 0 });
      setMessages([...next, botMsg]); localStorageService.saveChatHistory([...next, botMsg], garden.id);
    } catch {
      await delay;
      if (version !== requestVersion.current) return;
      const updated: ChatMessage[] = [...next, { id: `err-${Date.now()}`, sender: 'assistant', text: 'Chưa trả lời được lúc này. Bạn thử gửi lại câu hỏi nhé.', timestamp: Date.now() }];
      setMessages(updated); localStorageService.saveChatHistory(updated, garden.id);
    } finally { if (version === requestVersion.current) { sending.current = false; setLoading(false); } }
  };

  const clearChat = (archive: boolean) => {
    if (archive && messages.length && !localStorageService.archiveCurrentChatSession(messages, garden.name, garden.id)) { setNotice('Chưa lưu được cuộc trò chuyện. Hãy thử lại.'); return; }
    voice.stop(); requestVersion.current++; sessionHistory.current = []; sending.current = false;
    setMessages([]); setInput(''); setLoading(false); setTyping(null); setShowClearConfirm(false); setShowOptions(false);
    setVisibleCount(40);
    localStorageService.saveChatHistory([], garden.id);
    setNotice(archive ? 'Đã cất cuộc trò chuyện vào hồ sơ của vườn.' : 'Đã làm mới cuộc trò chuyện.');
  };
  const saveTask = () => {
    if (!taskDraft?.title.trim()) { setTaskError('Nhập tên việc cần làm.'); return; }
    try {
      fieldJournal.addTask({ gardenId: garden.id, treeId: taskDraft.treeId || undefined, title: taskDraft.title.trim(), detail: taskDraft.detail.trim(), dueAt: taskDraft.dueDate ? new Date(taskDraft.dueDate).getTime() : undefined, source: 'ai' });
      setTaskDraft(null); setNotice('Đã thêm vào việc cần làm trên thiết bị này.');
    } catch { setTaskError('Chưa lưu được việc cần làm trên thiết bị. Hãy kiểm tra dung lượng rồi thử lại.'); }
  };

  if (showAppHelp) return <AppHelpTab onBack={() => setShowAppHelp(false)} onNavigateToTab={onNavigateToTab} />;

  return <section className="relative flex min-h-0 flex-1 w-full flex-col overflow-hidden bg-white">
    <header className="shrink-0 border-b border-slate-100 px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-900 text-white"><Sprout className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1"><h1 className="truncate text-base font-bold text-slate-900">Trợ lý CDGuard</h1></div>
        <button data-guide="chat-compare" disabled={loading || tutorialActive} onClick={() => { inputRef.current?.blur(); setShowComparison(value => !value); }} aria-expanded={showComparison} aria-label="So sánh vườn" className="min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-emerald-800">So sánh</button>
        <button onClick={() => { inputRef.current?.blur(); setShowOptions(value => !value); }} aria-expanded={showOptions} aria-label="Tùy chọn chat" title="Tùy chọn chat" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><BookOpen className="h-5 w-5" /></button>
      </div>
      {showOptions && <div className="mt-3 grid grid-cols-2 gap-2"><button className={`${BUTTON} bg-emerald-50 text-emerald-900`} onClick={() => setShowHistoryModal(true)}><BookOpen className="h-4 w-4" />Hồ sơ tư vấn</button><button className={`${BUTTON} bg-sky-50 text-sky-900`} onClick={() => { voice.stop(); setShowAppHelp(true); }}><CircleHelp className="h-4 w-4" />Cách dùng app</button><button disabled={!messages.length} className={`${BUTTON} col-span-2 border border-slate-200 text-slate-600`} onClick={() => setShowClearConfirm(true)}><Trash2 className="h-4 w-4" />Bắt đầu cuộc trò chuyện mới</button>{messages.length > 0 && <div className="col-span-2 flex flex-wrap gap-2">{QUICK_QUESTIONS.map(question => <button key={question} disabled={loading} onClick={() => { setShowOptions(false); void handleSend(question); }} className={`${BUTTON} border border-slate-200 text-slate-700`}>{question}</button>)}</div>}</div>}
      {showComparison && <div className="pb-3"><p className="mb-2 text-sm text-slate-600">Chọn ít nhất hai vườn để đối chiếu.</p><div className="max-h-40 overflow-y-auto">{gardens.map(item => <label key={item.id} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-base"><input type="checkbox" disabled={loading} className="h-5 w-5 accent-emerald-700" checked={comparisonIds.includes(item.id)} onChange={event => setComparisonIds(ids => event.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id))} />{item.name}</label>)}</div><button disabled={loading || comparisonIds.length < 2} onClick={() => void handleSend('So sánh các vườn đã chọn')} className={`${BUTTON} mt-2 w-full bg-emerald-800 text-white`}>So sánh {comparisonIds.length} vườn</button></div>}
      <label data-guide="chat-scope" className="chat-scope mt-1 flex items-center gap-2 text-xs text-slate-600"><span className="sr-only">Bạn đang hỏi về</span>
        <select aria-label="Cây đang hỏi trợ lý" disabled={loading || tutorialActive} value={selectedTreeId} onChange={event => setSelectedTreeId(event.target.value)} className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800">
          <option value="">Toàn bộ {garden.name}</option>{trees.map(tree => <option key={tree.id} value={tree.id}>{tree.name}</option>)}
        </select>
      </label>
      <div className={`mt-1 items-center justify-between gap-2 ${showOptions || tutorialActive ? 'flex' : 'hidden'}`}>
        <button onClick={() => setShowTutorialInvite(true)} disabled={loading || tutorialActive} className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-emerald-800"><CircleHelp className="h-4 w-4" />Hướng dẫn chat</button>
        <button data-guide="chat-new" onClick={() => messages.length ? setShowClearConfirm(true) : clearChat(false)} disabled={tutorialActive} className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-slate-600"><Plus className="h-4 w-4" />Bắt đầu mới</button>
      </div>
    </header>

    {notice && <p role="status" className="flex items-center gap-2 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><BookmarkCheck className="h-5 w-5 shrink-0" />{notice}</p>}
    <div ref={scrollRef} data-chat="messages" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-[#f6f8f5] px-3 py-4 pb-20">
      {!tutorialActive && messages.length > visibleCount && <button type="button" onClick={() => setVisibleCount(count => count + 40)} className={`${BUTTON} w-full border border-slate-200 bg-white text-emerald-800`}>Xem tin nhắn trước ({messages.length - visibleCount})</button>}
      {tutorialActive && <p className="rounded-lg bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-900">Đang xem hướng dẫn · Hội thoại minh họa, không lưu lịch sử</p>}
      {!displayedMessages.length && !tutorialActive && <div className="py-2"><h2 className="text-xl font-semibold tracking-tight text-slate-900">Bạn cần giúp gì?</h2><div className="mt-4 grid grid-cols-1 gap-2">{QUICK_QUESTIONS.slice(0, 3).map(question => <button key={question} disabled={loading} onClick={() => void handleSend(question)} className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-blue-200 bg-white px-3 py-2 text-left text-base font-semibold text-blue-900">{question}<ArrowUpRight className="h-4 w-4 text-emerald-700" /></button>)}</div><p className="mt-4 text-sm leading-relaxed text-slate-500">CRS (Dự đoán độ linh động Cadimi) dùng để theo dõi đất. Xác nhận nồng độ Cd cần kết quả xét nghiệm.</p></div>}
      {displayedMessages.map(message => <article key={message.id} data-guide={message.id === 'tutorial-answer' ? 'chat-example-answer' : undefined} className={message.sender === 'user' ? 'ml-8 rounded-2xl rounded-tr-sm bg-emerald-900 p-4 text-white' : 'rounded-2xl rounded-tl-sm border border-slate-200 bg-white p-4 text-slate-800'}>
        {message.sender === 'assistant' && <p className="mb-3 flex items-center gap-2 text-sm font-bold text-emerald-800"><Sprout className="h-4 w-4" />CDGuard</p>}
        <div aria-label={typing?.id === message.id ? message.text : undefined} className="whitespace-pre-wrap break-words text-base leading-relaxed"><ChatText user={message.sender === 'user'} text={message.id === 'tutorial-answer' && tutorialStep === 3 ? message.text.slice(0, tutorialChars) : typing?.id === message.id ? message.text.slice(0, typing.visible) : message.text} />{typing?.id === message.id && <span aria-hidden="true" className="ml-0.5 inline-block h-4 w-0.5 animate-pulse rounded bg-emerald-700 align-middle" />}</div>
        {typing?.id === message.id && <button onClick={() => setTyping(null)} className="mt-2 text-xs font-semibold text-emerald-800 underline underline-offset-2">Hiện toàn bộ câu trả lời</button>}
        <p className={`mt-3 text-right text-xs ${message.sender === 'user' ? 'text-emerald-200' : 'text-slate-400'}`}>{tutorialActive ? 'Tin nhắn minh họa' : new Date(message.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</p>
        {message.sender === 'assistant' && !tutorialActive && !message.id.startsWith('err-') && typing?.id !== message.id && <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3"><button aria-label="Thêm vào việc cần làm" onClick={() => { voice.stop(); setTaskError(''); setTaskDraft({ title: 'Kiểm tra theo gợi ý của trợ lý', detail: message.text, treeId: '', dueDate: '' }); }} className={`${BUTTON} bg-emerald-50 text-emerald-900`}><Plus className="h-4 w-4" />Thêm việc</button>{voice.canSpeak && <button onClick={() => voice.readAnswer(message.id, message.text)} aria-pressed={voice.speakingId === message.id} className={`${BUTTON} bg-slate-100 text-slate-600`}>{voice.speakingId === message.id ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}{voice.speakingId === message.id ? 'Dừng đọc' : 'Nghe'}</button>}</div>}
      </article>)}
      {loading && <p role="status" className="flex items-center gap-3 rounded-2xl bg-white p-4 text-base text-emerald-800"><Sparkles className="h-5 w-5 animate-pulse" />Đang đối chiếu số đo và hướng dẫn…</p>}
    </div>

    <div data-chat="composer" className="shrink-0 border-t border-slate-100 bg-white px-3 py-2">
      {voice.notice && <p role="status" className="mb-2 text-sm text-emerald-800">{voice.notice}</p>}
      <div className="flex items-end gap-2">
        <textarea data-guide="chat-question" ref={inputRef} aria-label="Câu hỏi cho trợ lý" value={tutorialActive ? (tutorialStep === 1 || tutorialStep === 2 ? CHAT_EXAMPLE_QUESTION : '') : input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void handleSend(); } }} rows={1} maxLength={2000} disabled={loading || voice.listening || tutorialActive} placeholder="Hỏi về vườn…" className="min-h-12 max-h-24 min-w-0 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-base outline-none focus:border-emerald-600" />
        <button disabled={loading || !voice.canListen || tutorialActive} onClick={() => voice.toggleListening(input)} aria-label={voice.listening ? 'Dừng nghe' : 'Nhập câu hỏi bằng giọng nói'} aria-pressed={voice.listening} title={voice.canListen ? 'Nói câu hỏi' : 'Trình duyệt chưa hỗ trợ giọng nói'} className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl disabled:opacity-30 ${voice.listening ? 'animate-pulse bg-red-100 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>{voice.listening ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</button>
        <button data-guide="chat-send" onClick={() => void handleSend()} disabled={loading || !input.trim() || voice.listening || tutorialActive} aria-label="Gửi câu hỏi" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white disabled:opacity-30"><Send className="h-5 w-5" /></button>
      </div>
      {(voice.listening || voice.notice) && <p className="mt-2 text-xs leading-relaxed text-slate-500">Giọng nói được trình duyệt xử lý. Xem lại bản chép trước khi gửi.</p>}
      <p data-chat="privacy" className="mt-1 text-[11px] leading-snug text-slate-500">Hỏi trực tuyến sẽ gửi câu hỏi và số đo đã chọn tới AI.</p>
    </div>

    {showTutorialInvite && !suppressTutorial && <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/55 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="chat-tutorial-title" className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3"><CircleHelp className="h-9 w-9 text-emerald-800" /><button aria-label="Đóng lời mời hướng dẫn chat" onClick={dismissTutorialInvite} className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100"><X className="h-5 w-5" /></button></div>
        <h2 id="chat-tutorial-title" className="mt-3 text-xl font-bold text-slate-900">Bạn muốn xem hướng dẫn chat?</h2>
        <p className="mt-3 text-base leading-relaxed text-slate-600">Mình sẽ chỉ cách chọn cây, gửi câu hỏi, đọc câu trả lời và bắt đầu cuộc trò chuyện mới.</p>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">Tin nhắn minh họa sẽ tự xóa khi kết thúc hướng dẫn.</p>
        <button autoFocus onClick={startTutorial} disabled={loading} className={`${BUTTON} mt-5 w-full bg-emerald-800 text-white`}>Xem hướng dẫn chat</button>
        <button onClick={dismissTutorialInvite} className={`${BUTTON} mt-2 w-full bg-slate-100 text-slate-600`}>Để sau</button>
      </section>
    </div>}
    {tutorialActive && <ChatTutorial onClose={finishTutorial} onStepChange={setTutorialStep} />}
    {showHistoryModal && <ConsultationHistoryModal gardenId={garden.id} onClose={() => setShowHistoryModal(false)} />}
    {showClearConfirm && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4"><section role="dialog" aria-modal="true" aria-labelledby="chat-clear-title" className="w-full max-w-sm rounded-3xl bg-white p-5"><h2 id="chat-clear-title" className="text-xl font-bold text-slate-900">Bắt đầu cuộc trò chuyện mới?</h2><p className="my-3 text-base text-slate-600">Bạn có thể cất cuộc trò chuyện hiện tại vào hồ sơ của vườn để xem lại.</p><div className="space-y-2"><button onClick={() => clearChat(true)} className={`${BUTTON} w-full bg-emerald-800 text-white`}>Lưu hồ sơ và bắt đầu mới</button><button onClick={() => clearChat(false)} className={`${BUTTON} w-full bg-red-50 text-red-700`}>Xóa cuộc trò chuyện này</button><button onClick={() => setShowClearConfirm(false)} className={`${BUTTON} w-full bg-slate-100 text-slate-600`}>Quay lại</button></div></section></div>}
    {taskDraft && <div className="fixed inset-0 z-[75] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"><section role="dialog" aria-modal="true" aria-labelledby="ai-task-title" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl"><div className="flex items-center gap-2"><h2 id="ai-task-title" className="flex-1 text-xl font-bold text-slate-900">Thêm việc cần làm</h2><button aria-label="Đóng việc cần làm" onClick={() => setTaskDraft(null)} className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100"><X className="h-5 w-5" /></button></div><p className="my-3 text-sm text-slate-600">{garden.name} · Sửa lại gợi ý trước khi lưu.</p><div className="space-y-4"><label className="block text-base font-medium text-slate-700">Tên việc<input autoFocus maxLength={160} value={taskDraft.title} onChange={event => setTaskDraft({ ...taskDraft, title: event.target.value })} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 p-3" /></label><label className="block text-base font-medium text-slate-700">Nội dung<textarea rows={5} maxLength={10000} value={taskDraft.detail} onChange={event => setTaskDraft({ ...taskDraft, detail: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-base font-normal" /></label><label className="block text-base font-medium text-slate-700">Phạm vi<select value={taskDraft.treeId} onChange={event => setTaskDraft({ ...taskDraft, treeId: event.target.value })} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 p-3"><option value="">Cả vườn</option>{trees.map(tree => <option key={tree.id} value={tree.id}>{tree.name}</option>)}</select></label><label className="block text-base font-medium text-slate-700">Ngày kiểm tra lại (tùy chọn)<input type="date" value={taskDraft.dueDate} onChange={event => setTaskDraft({ ...taskDraft, dueDate: event.target.value })} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 p-3" /></label>{taskError && <p role="alert" className="text-sm text-red-700">{taskError}</p>}<button onClick={saveTask} className={`${BUTTON} w-full bg-emerald-800 text-white`}><Plus className="h-5 w-5" />Lưu việc cần làm</button><p className="text-center text-sm text-slate-500">Việc được lưu trên thiết bị này; bạn chủ động thực hiện.</p></div></section></div>}
  </section>;
};
