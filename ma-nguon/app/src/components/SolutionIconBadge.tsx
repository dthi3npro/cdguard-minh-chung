import React from 'react';
import { Ban, CircleCheck, Citrus, DropletOff, Droplets, Fence, FlaskConical, Flower2, Hand, Layers, Leaf, MapPin, Mountain, NotebookPen, Package, Recycle, Ruler, Scissors, ShieldCheck, Shovel, Sprout, Target, Waves, Wind } from 'lucide-react';
import type { SolutionIcon } from '../services/solutionDecision';

const ICONS: Record<SolutionIcon, { Icon: typeof Ban; tone: string; label: string }> = {
  'stop-water': { Icon: DropletOff, tone: 'bg-sky-100 text-sky-800', label: 'Ngưng tưới' },
  drain: { Icon: Waves, tone: 'bg-sky-100 text-sky-800', label: 'Thoát nước' },
  'root-air': { Icon: Wind, tone: 'bg-teal-100 text-teal-800', label: 'Thoáng cổ rễ' },
  hold: { Icon: Ban, tone: 'bg-rose-100 text-rose-800', label: 'Tạm dừng' },
  locate: { Icon: MapPin, tone: 'bg-amber-100 text-amber-800', label: 'Đối chiếu vị trí' },
  water: { Icon: Droplets, tone: 'bg-sky-100 text-sky-800', label: 'Tưới / giữ ẩm' },
  note: { Icon: NotebookPen, tone: 'bg-slate-100 text-slate-700', label: 'Ghi chép' },
  'no-dig': { Icon: Hand, tone: 'bg-rose-100 text-rose-800', label: 'Không xới' },
  mulch: { Icon: Layers, tone: 'bg-lime-100 text-lime-800', label: 'Tủ gốc' },
  clear: { Icon: Scissors, tone: 'bg-lime-100 text-lime-800', label: 'Dọn cỏ' },
  lime: { Icon: Mountain, tone: 'bg-stone-200 text-stone-800', label: 'Vôi' },
  material: { Icon: Package, tone: 'bg-stone-200 text-stone-800', label: 'Vật liệu' },
  rake: { Icon: Shovel, tone: 'bg-orange-100 text-orange-800', label: 'Cào trộn' },
  organic: { Icon: Recycle, tone: 'bg-emerald-100 text-emerald-800', label: 'Hữu cơ' },
  mark: { Icon: Fence, tone: 'bg-amber-100 text-amber-800', label: 'Đánh dấu' },
  search: { Icon: Target, tone: 'bg-amber-100 text-amber-800', label: 'Tìm nguyên nhân' },
  choose: { Icon: Ruler, tone: 'bg-stone-200 text-stone-800', label: 'Chọn lượng' },
  nitrogen: { Icon: Leaf, tone: 'bg-emerald-100 text-emerald-800', label: 'Đạm' },
  potassium: { Icon: Citrus, tone: 'bg-orange-100 text-orange-800', label: 'Kali' },
  phosphorus: { Icon: Flower2, tone: 'bg-violet-100 text-violet-800', label: 'Lân' },
  check: { Icon: CircleCheck, tone: 'bg-slate-100 text-slate-700', label: 'Việc' },
  protect: { Icon: ShieldCheck, tone: 'bg-emerald-100 text-emerald-800', label: 'Bảo vệ rễ' },
  grow: { Icon: Sprout, tone: 'bg-emerald-100 text-emerald-800', label: 'Duy trì' },
  test: { Icon: FlaskConical, tone: 'bg-slate-100 text-slate-700', label: 'Cần pH' },
};
/** Biểu tượng cho một giải pháp/bước, có nhãn đọc cho trình đọc màn hình. */
export function SolutionIconBadge({ icon = 'check', size = 'md' }: { icon?: SolutionIcon; size?: 'sm' | 'md' | 'lg' }) {
  const { Icon, tone, label } = ICONS[icon] ?? ICONS.check;
  const box = size === 'lg' ? 'h-14 w-14' : size === 'sm' ? 'h-7 w-7' : 'h-11 w-11';
  const px = size === 'lg' ? 30 : size === 'sm' ? 16 : 24;
  return <span className={`grid shrink-0 place-items-center rounded-2xl ${box} ${tone}`} role="img" aria-label={label} data-solution-icon={icon}><Icon size={px} strokeWidth={2.2} aria-hidden="true" /></span>;
}
