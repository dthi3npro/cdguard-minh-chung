import React,{useState} from 'react';
import catalog from '../data/vietnam-addresses.json';
import type { Garden } from '../types';

export type GardenAddress = Pick<Garden, 'province' | 'district' | 'ward' | 'provinceCode' | 'wardCode' | 'address'>;
export function isValidGardenAddress(value: GardenAddress): boolean {
  return !!catalog.provinces.find(p => p.code === value.provinceCode)?.wards.some(w => w.code === value.wardCode);
}

export function addressMatches(name:string,query:string){
  const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi').trim();
  return normalize(name).includes(normalize(query));
}
export function VietnamAddressFields({ value, onChange, required=true }: { value: GardenAddress; onChange: (value: GardenAddress) => void; required?:boolean }) {
  const [provinceQuery,setProvinceQuery]=useState(''),[wardQuery,setWardQuery]=useState('');
  const province = catalog.provinces.find(p => p.code === value.provinceCode || p.name === value.province);
  const provinceMatches=catalog.provinces.filter(p=>addressMatches(p.name,provinceQuery));
  const provinces=catalog.provinces.filter(p=>addressMatches(p.name,provinceQuery)||p.code===province?.code);
  const wards=province?.wards.filter(w=>addressMatches(w.name,wardQuery)||w.code===value.wardCode);
  const control = 'w-full p-2.5 rounded-xl border border-slate-300 bg-white text-slate-900';
  return <div className="space-y-3 text-xs">
    {value.district && !value.wardCode && <p className="text-amber-800">Địa chỉ cũ: {value.district}, {value.province}. Hãy chọn lại xã/phường hiện nay khi cập nhật địa chỉ.</p>}
    <label className="block font-bold">Tìm tỉnh / thành phố<input type="search" aria-label="Tìm tỉnh / thành phố" placeholder="Gõ tên, ví dụ: can tho" className={control} value={provinceQuery} onChange={e=>setProvinceQuery(e.target.value)}/></label>
    {provinceQuery&&provinceMatches.length===0&&<p role="status" className="text-amber-800">Không tìm thấy tỉnh/thành phù hợp. Thử tên khác.</p>}
    <label className="block font-bold">Tỉnh / Thành phố
      <select aria-label="Tỉnh / Thành phố" required={required} className={control} value={province?.code ?? ''} onChange={e => {
        setWardQuery('');
        const p = catalog.provinces.find(p => p.code === Number(e.target.value));
        onChange({ ...value, province: p?.name ?? '', provinceCode: p?.code, district: '', ward: '', wardCode: undefined });
      }}>
        <option value="">Chọn tỉnh / thành phố</option>
        {provinces.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
      </select>
    </label>
    {province&&<label className="block font-bold">Tìm xã / phường<input type="search" aria-label="Tìm xã / phường" placeholder="Gõ tên xã hoặc phường" className={control} value={wardQuery} onChange={e=>setWardQuery(e.target.value)}/></label>}
    <label className="block font-bold">Xã / Phường / Đặc khu
      <select aria-label="Xã / Phường / Đặc khu" required={required} disabled={!province} className={control} value={value.wardCode ?? ''} onChange={e => {
        const w = province?.wards.find(w => w.code === Number(e.target.value));
        onChange({ ...value, province: province?.name ?? '', provinceCode: province?.code, district: '', ward: w?.name ?? '', wardCode: w?.code });
      }}>
        <option value="">{province ? 'Chọn xã / phường / đặc khu' : 'Chọn tỉnh / thành phố trước'}</option>
        {wards?.map(w => <option key={w.code} value={w.code}>{w.name}</option>)}
      </select>
    </label>
    <label className="block font-bold">Địa chỉ chi tiết / Vị trí vườn
      <input aria-label="Địa chỉ chi tiết" className={control} value={value.address ?? ''} onChange={e => onChange({ ...value, address: e.target.value })} placeholder="Số nhà, đường, ấp/thôn, mốc gần vườn…" />
    </label>
  </div>;
}
