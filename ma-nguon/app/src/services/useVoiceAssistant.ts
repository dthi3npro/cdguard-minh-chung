import { useEffect, useRef, useState } from 'react';
import { permissionDenied } from './hardwareFeedback';

interface RecognitionResult { isFinal: boolean; 0: { transcript: string } }
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type VoiceWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

/** Speech only starts after an explicit tap. Recognition edits the draft and never sends it. */
export function useVoiceAssistant(scope: string, onDraft: (text: string) => void, mode: 'chat' | 'journal' = 'chat') {
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const recognition = useRef<Recognition | null>(null);
  const requesting = useRef(false);
  const speechTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scopeVersion = useRef(0);
  const availableVoices = useRef<SpeechSynthesisVoice[]>([]);
  const draftHandler = useRef(onDraft);
  draftHandler.current = onDraft;
  const speechWindow = (typeof window === 'undefined' ? {} : window) as VoiceWindow;
  const RecognitionClass = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
  const canListen = Boolean(RecognitionClass);
  const canSpeak = typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';
  useEffect(() => {
    if (!canSpeak) return;
    const synth = window.speechSynthesis;
    const refreshVoices = () => { availableVoices.current = synth.getVoices(); };
    refreshVoices();
    synth.addEventListener('voiceschanged', refreshVoices);
    return () => synth.removeEventListener('voiceschanged', refreshVoices);
  }, [canSpeak]);
  const cancelSpeech = () => { if (speechTimer.current) clearTimeout(speechTimer.current); speechTimer.current = null; try { window.speechSynthesis?.cancel(); } catch { /* Text stays readable. */ } };

  const stop = () => {
    scopeVersion.current++;
    requesting.current = false;
    try { recognition.current?.abort(); } catch { /* Some WebViews throw when already stopped. */ }
    recognition.current = null;
    cancelSpeech();
    setListening(false);
    setSpeakingId(null);
  };
  useEffect(() => {
    setNotice('');
    stop();
    return () => {
      scopeVersion.current++;
      requesting.current = false;
      try { recognition.current?.abort(); } catch { /* Already stopped. */ }
      recognition.current = null;
      cancelSpeech();
    };
  }, [scope]);

  const toggleListening = async (existingDraft: string) => {
    if (recognition.current) { try { recognition.current.stop(); } catch { stop(); } return; }
    if (requesting.current) return;
    if (!RecognitionClass) { setNotice('Trình duyệt này chưa hỗ trợ nhập giọng nói. Bạn có thể gõ câu hỏi.'); return; }
    cancelSpeech();
    setSpeakingId(null);
    const currentVersion = ++scopeVersion.current;
    requesting.current = true;
    const denied = await permissionDenied('microphone');
    if (scopeVersion.current !== currentVersion) return;
    requesting.current = false;
    if (denied) { setNotice('Micro đang bị chặn. Vào Cài đặt điện thoại → Ứng dụng → CDGuard → Quyền để cho phép, hoặc chọn câu mẫu và nhập bằng chữ.'); return; }
    let session: Recognition;
    try { session = new RecognitionClass(); }
    catch { setNotice('Thiết bị chưa hỗ trợ nhập giọng nói. Bạn có thể chọn câu mẫu hoặc nhập bằng chữ.'); return; }
    recognition.current = session;
    session.lang = 'vi-VN'; session.continuous = false; session.interimResults = true;
    setNotice('Đang nghe… Bạn có thể sửa câu hỏi trước khi gửi.');
    session.onresult = event => {
      if (scopeVersion.current !== currentVersion) return;
      const transcript = Array.from(event.results).map(result => result[0].transcript).join(' ');
      draftHandler.current(`${existingDraft.trim()} ${transcript}`.trim().slice(0, mode === 'journal' ? 4000 : 2000));
    };
    session.onerror = event => {
      if (scopeVersion.current !== currentVersion) return;
      const messages: Record<string, string> = {
        'not-allowed': 'Chưa được cấp quyền micro. Vào Cài đặt điện thoại → Ứng dụng → CDGuard → Quyền; bạn vẫn có thể chọn câu mẫu hoặc nhập bằng chữ.',
        'service-not-allowed': 'Thiết bị chưa cho nhận giọng nói. Bạn có thể chọn câu mẫu hoặc nhập bằng chữ.',
        'audio-capture': 'Không tìm thấy micro. Bạn có thể gõ câu hỏi bên dưới.',
        'network': 'Chưa nhận được giọng nói do kết nối. Bạn có thể thử lại hoặc gõ câu hỏi.',
        'no-speech': 'Chưa nghe rõ. Bấm micro để thử lại.',
      };
      if (event.error !== 'aborted') setNotice(messages[event.error] || 'Chưa nhận được giọng nói. Bạn có thể gõ câu hỏi.');
      setListening(false);
    };
    session.onend = () => {
      if (scopeVersion.current !== currentVersion) return;
      recognition.current = null;
      setListening(false);
      setNotice(value => value.startsWith('Đang nghe') ? 'Kiểm tra lại nội dung rồi bấm Gửi.' : value);
    };
    try { session.start(); setListening(true); }
    catch { recognition.current = null; setListening(false); setNotice('Chưa mở được micro. Hãy thử lại hoặc gõ câu hỏi.'); }
  };

  const readAnswer = (id: string, text: string) => {
    if (!canSpeak) { setNotice('Điện thoại này chưa hỗ trợ đọc tiếng Việt. Bạn vẫn có thể xem phần tóm tắt bằng chữ.'); return; }
    if (speakingId === id) { cancelSpeech(); setSpeakingId(null); return; }
    try { recognition.current?.abort(); } catch { /* Already stopped. */ }
    recognition.current = null; requesting.current = false; setListening(false);
    cancelSpeech();
    const currentVersion = ++scopeVersion.current;
    const spokenText = text.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/[*#]/g, '');
    try {
    const utterance = new SpeechSynthesisUtterance(spokenText.slice(0, 6000));
    utterance.lang = 'vi-VN';
    // The browser exposes no standard gender field. Prefer a known female voice
    // only when installed; otherwise brighten the available Vietnamese voice.
    const voices = window.speechSynthesis.getVoices();
    const vietnamese = (voices.length ? voices : availableVoices.current)
      .filter(item => item.lang.toLowerCase().startsWith('vi'));
    const femaleName = /hoai[\s_-]*my|hoà?i[\s_-]*my|female|giọng nữ|nu gioi/i;
    const voice = vietnamese.find(item => femaleName.test(item.name))
      || vietnamese.find(item => !/nam[\s_-]*minh|\bmale\b/i.test(item.name))
      || vietnamese[0];
    if (voice) utterance.voice = voice;
    utterance.rate = 1.06;
    utterance.pitch = voice && femaleName.test(voice.name) ? 1.18 : 1.3;
    utterance.volume = 1;
    const finish = (failed = false) => { if (scopeVersion.current !== currentVersion) return; if (speechTimer.current) clearTimeout(speechTimer.current); speechTimer.current = null; setSpeakingId(null); if (failed) setNotice('Chưa đọc được tiếng Việt trên điện thoại này. Bạn có thể xem tóm tắt bằng chữ; nếu cần, kiểm tra gói giọng đọc tiếng Việt trong cài đặt điện thoại.'); };
    utterance.onend = () => finish();
    utterance.onerror = () => finish(true);
    utterance.onstart = () => { if (scopeVersion.current !== currentVersion) return; if (speechTimer.current) clearTimeout(speechTimer.current); speechTimer.current = setTimeout(() => { cancelSpeech(); finish(true); }, 180_000); };
    setNotice('');
    setSpeakingId(id);
    speechTimer.current = setTimeout(() => { cancelSpeech(); finish(true); }, 8000);
    window.speechSynthesis.speak(utterance);
    } catch { cancelSpeech(); setSpeakingId(null); setNotice('Chưa đọc được tiếng Việt trên điện thoại này. Bạn vẫn xem được tóm tắt bằng chữ.'); }
  };
  const contextualNotice = mode === 'journal' ? notice.replace(/câu hỏi/g, 'nội dung').replace('bấm Gửi', 'bấm Lưu') : notice;
  return { canListen, canSpeak, listening, speakingId, notice: contextualNotice, toggleListening, readAnswer, stop };
}
