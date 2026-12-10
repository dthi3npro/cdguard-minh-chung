import React, { useEffect, useState } from 'react';
import { CloudUpload, WifiOff } from 'lucide-react';
import { pendingMeasurements, subscribeOutbox, syncMeasurementOutbox } from '../services/measurementOutboxService';

export const SyncNotice: React.FC = () => {
  const [online, setOnline] = useState(navigator.onLine);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const update = () => { try { setCount(pendingMeasurements().length); } catch { setError('Chưa đọc được dữ liệu chờ lưu.'); } };
    const connection = () => { setOnline(navigator.onLine); update(); };
    update();
    const unsubscribe = subscribeOutbox(update);
    window.addEventListener('online', connection); window.addEventListener('offline', connection);
    return () => { unsubscribe(); window.removeEventListener('online', connection); window.removeEventListener('offline', connection); };
  }, []);
  const retry = async () => {
    setBusy(true); setError('');
    try { await syncMeasurementOutbox(); } catch { setError('Chưa kết nối được. Dữ liệu vẫn ở trên máy.'); }
    finally { setBusy(false); }
  };
  if (online && !count && !error) return null;
  return <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex items-center gap-3 text-sm text-amber-950" role="status">
    {online ? <CloudUpload className="w-5 h-5 shrink-0" /> : <WifiOff className="w-5 h-5 shrink-0" />}
    <span className="flex-1">{error || (!online ? 'Đang ngoại tuyến · vẫn xem được dữ liệu đã lưu.' : `${count} số đo đang chờ lưu lên hệ thống.`)}</span>
    {online && count > 0 && <button disabled={busy} onClick={retry} className="min-h-11 font-bold underline shrink-0">{busy ? 'Đang lưu…' : 'Lưu lại'}</button>}
  </div>;
};
