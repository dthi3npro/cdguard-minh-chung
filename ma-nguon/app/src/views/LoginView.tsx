import React, { useState } from 'react';
import { ArrowUpRight, KeyRound, UserCheck } from 'lucide-react';
import { UserProfile } from '../types';
import { loginWithGoogle, loginWithPassword } from '../services/firebaseService';
import { ENTRY_ONLY } from '../services/gardenAccount';

export const LoginView: React.FC<{ onLoginSuccess: (profile: UserProfile, authMode: 'google' | 'password' | 'demo', start?: 'existing' | 'create') => void }> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const enter = (start: 'existing' | 'create') => {
    try { onLoginSuccess({ id: 'guest-user', displayName: 'Chủ vườn', isDemo: true }, 'demo', start); }
    catch { setError('Chưa lưu được phiên sử dụng. Hãy kiểm tra quyền lưu trữ của trình duyệt.'); }
  };
  const passwordLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const user = await loginWithPassword(username, password);
      onLoginSuccess({ id: user.uid, displayName: user.displayName || username.trim() || 'Chủ vườn', email: user.email || undefined, photoURL: user.photoURL || undefined, isDemo: false }, 'password');
    } catch (e) { setError((e as Error).message || 'Chưa đăng nhập được.'); }
    finally { setBusy(false); }
  };
  const google = async () => {
    setBusy(true); setError('');
    try {
      const user = await loginWithGoogle();
      if (!user) throw new Error('Chưa nhận được thông tin đăng nhập.');
      onLoginSuccess({ id: user.uid, displayName: user.displayName || 'Chủ vườn', email: user.email || undefined, photoURL: user.photoURL || undefined, isDemo: false }, 'google');
    } catch (e) { setError((e as Error).message || 'Chưa đăng nhập được. Bạn có thể dùng trên thiết bị này trước.'); }
    finally { setBusy(false); }
  };
  return <main data-page="login" className="flex min-h-[100dvh] flex-col bg-[#f5f7f5] px-6 py-8 text-[#173b2c]"><div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
    <img src="/caguard-logo.png" alt="CDGuard" className="mb-4 h-16 w-16 rounded-3xl border border-emerald-100 bg-white object-contain"/>
    <p className="font-bold uppercase tracking-widest text-emerald-800">CDGuard</p><h1 className="mt-2 text-3xl font-extrabold leading-tight">Đăng nhập<br/>để vào vườn</h1><p className="mt-2 text-base text-slate-600">{ENTRY_ONLY?'Dùng tài khoản demo123 để tạo vườn và lưu số đo.':'Dùng tài khoản được cấp để đồng bộ dữ liệu vườn, hoặc đăng nhập Google.'}</p>
    <form onSubmit={e=>void passwordLogin(e)} className="mt-6 space-y-3 rounded-2xl border border-emerald-200 bg-white p-4" aria-label="Đăng nhập bằng tài khoản được cấp">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-base font-bold text-emerald-950"><KeyRound size={18}/>Tài khoản được cấp</span>
      </div>
      <label className="block text-sm font-semibold text-slate-800">Tên đăng nhập
        <input type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} disabled={busy} onChange={e=>setUsername(e.target.value)} placeholder="Ví dụ: demo123" className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"/>
      </label>
      <label className="block text-sm font-semibold text-slate-800">Mật khẩu
        <input type="password" autoComplete="current-password" required value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} placeholder="Nhập mật khẩu" className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"/>
      </label>
      <button type="submit" disabled={busy} className="cdg-primary-button w-full disabled:opacity-50"><UserCheck size={20}/>{busy?'Đang đăng nhập…':'Đăng nhập bằng tài khoản'}</button>
      <button type="button" disabled={busy} className="cdg-secondary-button min-h-12 w-full" onClick={()=>{setUsername('demo123');setPassword('demo123');setError('');}}>Điền nhanh tài khoản mẫu (demo123 / demo123)</button>
    </form>
    {!ENTRY_ONLY&&<section className="mt-4 space-y-3" aria-label="Cách đăng nhập khác"><button type="button" disabled={busy} onClick={()=>void google()} className="cdg-secondary-button w-full disabled:opacity-50">{busy?'Đang đăng nhập…':'Đăng nhập bằng Google'}<ArrowUpRight size={20}/></button><button type="button" disabled={busy} onClick={()=>enter('existing')} className="cdg-secondary-button w-full disabled:opacity-50">Tiếp tục với chế độ khách</button></section>}
    {error&&<p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-amber-900">{error}</p>}
    {!ENTRY_ONLY&&<p className="mt-4 text-sm text-slate-600">Sau khi đăng nhập hoặc chọn chế độ khách, bạn mới tạo/chọn vườn. Chế độ khách lưu hồ sơ trên máy.</p>}
  </div></main>;
};
