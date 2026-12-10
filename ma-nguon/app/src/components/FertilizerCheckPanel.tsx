import React, { useEffect, useState } from 'react';
import type { Garden } from '../types';
import { roomStorageService } from '../services/roomStorageService';
import { latestTreeReading } from '../services/treeContext';
import { checkCareRules } from '../services/careRules';
import { evaluateReadingQuality } from '../utils/crsCalculator';
import { CareWarnings } from './CareWarnings';
const products = ['KCl - Kali đỏ', 'K2SO4 - Kali trắng', 'DAP', 'Super Lân', 'Urê', 'Vôi CaCO3 / Dolomite', 'Phân hữu cơ hoai mục', 'Humic/Fulvic'];
export const FertilizerCheckPanel: React.FC<{ garden: Garden }> = ({ garden }) => {
  const [selected, setSelected] = useState<string[]>([]); const [text, setText] = useState(''); const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1); const stop = roomStorageService.subscribeTreeLocations(update);
    window.addEventListener('cdguard:backup-restored', update); return () => { stop(); window.removeEventListener('cdguard:backup-restored', update); };
  }, [garden.id]);
  const trees = roomStorageService.getTreeLocations(garden.id);
  const readings = trees.flatMap(tree => { const value = latestTreeReading(garden.id, tree.id); return value ? [value] : []; });
  const usable = readings.filter(row => !evaluateReadingQuality(row).isSuspectReading);
  const acidCount = usable.filter(row => row.ph < 5.5).length;
  const ph = usable.length ? usable.reduce((sum, row) => sum + row.ph, 0) / usable.length : undefined;
  const newest = readings.length ? Math.max(...readings.map(row => row.timestamp)) : undefined;
  const content = [...selected, text].join('\n');
  // A garden average must not conceal acidic individual trees.
  const reference = acidCount ? usable.find(row => row.ph < 5.5) : undefined;
  const warnings = checkCareRules(content, reference);
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4"><h3 className="text-xl font-bold">Kiểm tra nhãn phân bón</h3><p className="text-sm leading-relaxed text-slate-600">Nhập đúng tên/thành phần trên nhãn hoặc chọn các loại định dùng. Đây là bước rà soát theo điều kiện đất đã đo, chưa xác nhận chất lượng hay hàm lượng Cd của sản phẩm.</p>
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><b>{garden.name}</b><p className="mt-1">Có {readings.length}/{trees.length} cây có số đo. pH trung bình của {usable.length} cây có số đo không nghi ngờ: <b>{ph?.toFixed(2) ?? 'Chưa đủ dữ liệu'}</b>.</p><p><b>{acidCount} cây có pH dưới 5,5</b>; {readings.length - usable.length} cây cần kiểm tra lại chất lượng số đo.</p>{newest && <p className="mt-1 text-slate-600">Lần đo mới nhất trong nhóm: {new Date(newest).toLocaleString('vi-VN')}. Số đo cũ có thể không còn phản ánh điều kiện hôm nay.</p>}</div>
    <div className="grid grid-cols-2 gap-2">{products.map(product => <button type="button" key={product} aria-pressed={selected.includes(product)} className={`min-h-12 min-w-0 break-words rounded-xl border px-3 py-3 text-left text-sm font-semibold ${selected.includes(product) ? 'border-emerald-800 bg-emerald-800 text-white' : 'border-slate-300'}`} onClick={() => setSelected(current => current.includes(product) ? current.filter(item => item !== product) : [...current, product])}>{product}</button>)}</div>
    <label className="block text-sm font-semibold">Tên hoặc thành phần khác<textarea value={text} maxLength={4000} onChange={e => setText(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" placeholder="Ví dụ: NPK 16-16-8, có KCl; dự kiến bón liều cao…" /></label>
    <CareWarnings warnings={warnings} />
    {content.trim() && !warnings.length && <p className="rounded-xl border border-slate-200 p-3 text-sm text-slate-600">Chưa khớp quy tắc R01–R05 từ nội dung này. Điều đó không xác nhận sản phẩm hoặc cách phối trộn an toàn; hãy kiểm tra đầy đủ nhãn.</p>}
    {selected.includes('K2SO4 - Kali trắng') && <p className="text-sm text-slate-700">Kali trắng cung cấp kali dạng sulfat. Lựa chọn và lượng bón còn tùy nhu cầu cây, giai đoạn và nguồn nước; không xem là thuốc xử lý cadimi.</p>}
    <p className="border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">Ưu tiên hữu cơ hoai mục có nguồn rõ ràng; yêu cầu công bố/phiếu thử Cd của nguồn lân. Humic/Fulvic cần theo dõi theo sản phẩm và thời gian. Đây là khuyến nghị định hướng, không phải đơn bón phân hay kết quả xét nghiệm.</p>
  </section>;
}
