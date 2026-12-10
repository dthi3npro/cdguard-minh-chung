import React, { useMemo } from 'react';
import { ChevronRight, Droplets, Mountain } from 'lucide-react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import { gardenTreeCrs } from '../services/treeCornerAggregate';
import { crsBandPlan } from '../services/solutionDecision';
import { gardenCareRows } from './GardenCareMap';
import { careColor } from '../config/gardenTreeVisuals';
import { crsResearchBand } from '../utils/cdResearchModel';

/**
 * "Hôm nay làm gì?" chia hai nhánh: Giảm CRS (theo pH và vôi) và Chăm sóc (ẩm, EC).
 * Mỗi nhánh ghi số cây cần làm và việc gấp nhất, chạm vào thì mở đúng màn Giải pháp của nhánh đó.
 */
export function todayNavigator(garden: Garden, trees: TreeLocation[], records: DetailedMeasurement[], treeId?: string, now = Date.now()) {
  const scope = treeId ? trees.filter(t => t.id === treeId) : trees;
  const list = gardenTreeCrs(garden, scope, records, now).filter(i => i.ph !== null);
  const outside = (i: typeof list[number]) => i.crs === null || i.crs < 0 || i.crs > 100;
  const needCrs = list.filter(i => outside(i) ? i.ph! < 5.53 : i.crs! >= 25);
  const topCrs = needCrs[0] ?? null;
  const crsPlan = topCrs ? crsBandPlan(topCrs.crs, topCrs.ph, outside(topCrs)) : null;
  const care = gardenCareRows(garden, scope, records, now);
  const needCare = care.filter(r => (r.status.severity ?? 0) > 0);
  const noCareData = care.filter(r => r.status.severity === null).length;
  return { crs: { count: needCrs.length, measured: list.length, top: topCrs, plan: crsPlan }, care: { count: needCare.length, measured: care.length - noCareData, top: needCare[0] ?? null } };
}

export function TodayNavigator({ garden, trees, records, treeId, onOpenCRS, onOpenCare }: { garden: Garden; trees: TreeLocation[]; records: DetailedMeasurement[]; treeId?: string; onOpenCRS: (treeId?: string) => void; onOpenCare: (treeId?: string) => void }) {
  const nav = useMemo(() => todayNavigator(garden, trees, records, treeId), [garden, trees, records, treeId]);
  const { crs, care } = nav;
  const crsBand = crs.top ? crsResearchBand(crs.top.crs) : null;
  const careTone = careColor(care.top?.status.severity ?? 0);
  return <section className="grid grid-cols-1 gap-2" aria-label="Hôm nay chọn việc" data-today-navigator>
    <button type="button" className="flex items-center gap-3 rounded-2xl border-2 bg-emerald-50 p-3 text-left text-emerald-950" style={{ borderColor: crs.count ? crsBand?.color : '#6ee7b7' }} onClick={() => onOpenCRS(crs.top?.tree.id ?? treeId)} data-nav="crs">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-800 text-white"><Mountain size={26} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1"><b className="block text-xl font-extrabold leading-tight">GIẢM CRS</b>
        <span className="cdg-nav-extra mb-1 block text-xs font-semibold leading-snug text-emerald-900">(Dự đoán độ linh động Cadimi)</span>
        <span className="block text-sm">{!crs.measured ? 'Chưa có CRS' : crs.count ? `${crs.count} cây cần chú ý` : 'CRS đều dưới 25'}</span>
        {crs.top && crs.plan && <span className="cdg-nav-extra block text-xs text-slate-600">Gấp nhất: {crs.top.tree.name} · mức {crs.plan.label}</span>}</span>
      <ChevronRight aria-hidden="true" />
    </button>
    <button type="button" className="flex items-center gap-3 rounded-2xl border-2 bg-white p-3 text-left" style={{ borderColor: care.count ? careTone.color : '#bbf7d0' }} onClick={() => onOpenCare(care.top?.tree.id ?? treeId)} data-nav="care">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sky-100 text-sky-800"><Droplets size={26} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1"><b className="block text-base">Chăm sóc</b>
        <span className="block text-sm">{!care.measured ? 'Chưa có số ẩm/EC' : care.count ? `${care.count} cây cần chú ý` : 'Ẩm và EC ổn'}</span>
        {care.top && <span className="cdg-nav-extra block text-xs text-slate-600">Gấp nhất: {care.top.tree.name} · {care.top.status.label}{care.top.status.detail ? ` (${care.top.status.detail})` : ''}</span>}</span>
      <ChevronRight aria-hidden="true" />
    </button>
  </section>;
}
