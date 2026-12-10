import React, { useEffect, useRef, useState, useId } from 'react';
import { SpeakSummaryButton } from './SpeakSummaryButton';
import { SoilFeelWorksheet } from './SoilFeelWorksheet';
import { SOIL_TEXTURES, LEGACY_SOIL_TEXTURES, USDA_TEXTURE_NAMES, isUsdaTexture, SOIL_TEXTURE_CLASSES_SOURCE, SOIL_TEXTURE_GUIDE_SOURCE, SOIL_TEXTURE_VIDEOS, normalizeSoilTexture, SOIL_TEXTURE_RESOURCES, SOIL_TEXTURE_OBSERVATIONS, type SoilTexture } from '../config/soilParams';

export function SoilTextureSelect({value,onChange,id}:{value?:SoilTexture;onChange:(value:SoilTexture)=>void;id?:string}){
  const selected=normalizeSoilTexture(value),legacy=LEGACY_SOIL_TEXTURES.find(option=>option.value===selected);
  return <select id={id} aria-label={id?undefined:'Loại sa cấu · 12 nhóm USDA'} value={selected} onChange={event=>onChange(normalizeSoilTexture(event.target.value))} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white p-3 text-base">
    {SOIL_TEXTURES.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
    {legacy&&<option value={legacy.value}>{legacy.label} · hồ sơ cũ</option>}
  </select>;
}

const steps = [
  ['Chuẩn bị mẫu đất', 'Lấy ít đất đại diện, bỏ sỏi, rễ và mảnh hữu cơ lớn. Đừng phân loại chỉ từ tên đất trong hồ sơ.'],
  ['Làm ẩm và nhào', 'Thêm nước từng ít một, nhào đều đến khi đất dẻo. Tránh để mẫu thành bùn loãng.'],
  ['Vê viên và ép dải', 'Vê thành viên, đặt giữa ngón cái và ngón trỏ, ép nhẹ thành dải. Quan sát dải có giữ được hay dễ đứt.'],
  ['Cảm nhận và đối chiếu', 'Xoa mẫu giữa các ngón tay rồi chọn cảm nhận trong bảng của app: khả năng giữ viên, độ dài dải và độ sạn/mịn. App hiện nhóm gợi ý và lý do; chưa chắc thì giữ “Chưa biết”.'],
];

function TextureIllustration({ step }: { step: number }) {
  const positions = ['left top', 'right top', 'left bottom', 'right bottom'];
  return <div role="img" aria-label={`Ảnh minh họa: ${steps[step][0].toLowerCase()}`} className="aspect-[3/2] w-full rounded-xl bg-amber-50" style={{ backgroundImage: 'url(/images/soil-texture-hands-photo-v1.png)', backgroundSize: '200% 200%', backgroundPosition: positions[step], backgroundRepeat: 'no-repeat' }} />;
}

export const SoilTextureGuide: React.FC<{ address?: string; value?:SoilTexture; onSelect?: (texture: SoilTexture)=>void; selectionLabel?: string; selectionNote?: string }> = ({ address = '', value, onSelect, selectionLabel, selectionNote }) => {
  const [method, setMethod] = useState<'feel' | 'jar' | 'lab'>('feel');
  const [videoId, setVideoId] = useState<string | null>(null);
  const [manual,setManual]=useState(()=>normalizeSoilTexture(value)),[manualNotice,setManualNotice]=useState('');
  useEffect(()=>{setManual(normalizeSoilTexture(value));},[value]);
  return <div className="space-y-4">
    <details className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><summary className="min-h-11 py-2 font-bold">12 nhóm sa cấu · chọn loại đã biết</summary><div className="space-y-3 pt-2"><SoilTextureSelect value={manual} onChange={texture=>{setManual(texture);setManualNotice('');}}/><p className="text-sm">{SOIL_TEXTURE_OBSERVATIONS[manual]}</p>{onSelect&&<button type="button" className="cdg-primary-button w-full" onClick={()=>{try{onSelect(manual);setManualNotice(selectionNote||'Đã điền lựa chọn. Bấm Lưu hồ sơ để lưu thay đổi.');}catch{setManualNotice('Chưa cập nhật được hồ sơ. Hãy thử lại.');}}}>{selectionLabel||'Điền vào hồ sơ'}</button>}{manualNotice&&<p role="status" className="text-sm font-semibold">{manualNotice}</p>}<a href={SOIL_TEXTURE_CLASSES_SOURCE.url} target="_blank" rel="noreferrer" className="block text-xs underline">{SOIL_TEXTURE_CLASSES_SOURCE.title}</a><p className="text-xs text-slate-600">12 lớp USDA và Chưa biết. Limon là hạt bụi mịn; các nhãn tiếng Việt được dùng để dễ đọc.</p></div></details>
    <details className="rounded-xl border border-slate-200 p-3"><summary className="min-h-11 py-2 font-bold">Tên tiếng Việt ↔ lớp USDA</summary><dl className="space-y-2">{SOIL_TEXTURES.filter(o=>isUsdaTexture(o.value)).map(o=><div key={o.value}><dt className="font-semibold">{o.label}</dt><dd className="text-sm text-slate-600">{USDA_TEXTURE_NAMES[o.value as keyof typeof USDA_TEXTURE_NAMES]}</dd></div>)}</dl><p className="mt-3 text-xs">Tên tiếng Việt theo bảng hiển thị của dự án. Silt là hạt limon; không suy tỷ lệ hạt từ tên lớp.</p></details>
    <p className="text-sm text-slate-700">Đã thử đất bằng tay? Chọn cảm nhận để xem sa cấu gợi ý và lý do. Bạn xác nhận trước khi điền hồ sơ; sa cấu chưa thay đổi điểm CRS.</p>
    <div className="flex flex-wrap gap-2" aria-label="Chọn cách xác định">{([['feel', 'Vê đất bằng tay'], ['jar', 'Thử lắng trong lọ'], ['lab', 'Phiếu phân tích']] as const).map(([id, title]) => <button type="button" key={id} aria-pressed={method === id} onClick={() => setMethod(id)} className={`min-h-12 rounded-xl border px-3 py-2 font-semibold ${method === id ? 'bg-emerald-900 text-white' : 'bg-white text-emerald-900'}`}>{title}</button>)}</div>
    {method === 'feel' && <SoilFeelWorksheet onSelect={onSelect} selectionLabel={selectionLabel} selectionNote={selectionNote}/>}
    {method === 'feel' && <details className="rounded-xl border border-slate-200 p-3"><summary className="min-h-11 py-2 font-bold text-emerald-900">Xem 4 bước thử đất bằng ảnh</summary><p className="mb-3 text-xs text-slate-500">Ảnh minh họa do AI tạo, mô phỏng thao tác bằng tay; không phải ảnh mẫu đất đã được phân tích.</p><div className="grid gap-4 sm:grid-cols-2">{steps.map(([title, text], i) => <section key={title} className="rounded-xl border border-slate-200 p-3">
      <TextureIllustration step={i} /><h3 className="mt-2 font-bold">{i + 1}. {title}</h3><p className="mt-1 text-sm text-slate-700">{text}</p>
    </section>)}</div></details>}
    {method === 'feel' && <SpeakSummaryButton scope="texture-feel" label="Nghe hướng dẫn từng bước" text={steps.map(([title, text], i) => `Bước ${i + 1}. ${title}. ${text}`).join(' ')} />}
    <a href={SOIL_TEXTURE_GUIDE_SOURCE.url} target="_blank" rel="noopener noreferrer" className="block text-sm font-semibold text-emerald-800 underline">{SOIL_TEXTURE_GUIDE_SOURCE.title}</a>
    {method === 'jar' && <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h3 className="font-bold">Lọ đất giúp quan sát các nhóm hạt</h3>
      <ol className="list-decimal space-y-2 pl-5 text-sm"><li>Chuẩn bị lọ trong có nắp, mẫu đã bỏ rễ/sỏi, nước và thước.</li><li>Làm theo một quy trình thống nhất. Tài liệu UC ANR dùng nửa cốc đất, một cốc rưỡi nước cất, lắc 5 phút và để lắng 24 giờ để đọc tổng chiều dày.</li><li>Các lần đọc riêng cát, limon và sét có thời gian khác nhau. Mở tài liệu bên dưới để làm đủ các bước; không chỉ nhìn lớp cuối rồi tự chia nhóm.</li><li>Đối chiếu tỷ lệ hạt với tam giác sa cấu. Nếu mẫu còn kết cục hoặc khó đọc lớp, hỏi cán bộ hoặc gửi phòng phân tích.</li></ol>
      <p className="text-sm">Thử lọ tại nhà chỉ là ước lượng. Phân tích hạt trong phòng dùng quy trình kiểm soát và phân tán mẫu phù hợp.</p>
      <a href={SOIL_TEXTURE_RESOURCES.jar.url} target="_blank" rel="noopener noreferrer" className="block font-semibold underline">{SOIL_TEXTURE_RESOURCES.jar.title}</a>
    </section>}
    {method === 'lab' && <section className="space-y-2 rounded-xl border border-slate-200 p-4"><h3 className="font-bold">Đã có phiếu hoặc muốn xác định chắc hơn?</h3><p className="text-sm">Hỏi phòng phân tích về thành phần cơ giới: phần trăm cát, limon và sét, kèm lớp sa cấu, phương pháp và độ sâu lấy mẫu. Nhờ cán bộ đối chiếu với nhóm ghi hồ sơ của app; không đổi tên lớp chuyên môn một cách máy móc.</p><p className="text-sm">Lấy mẫu theo hướng dẫn của phòng phân tích. Các khu đắp liếp, đất đưa từ nơi khác và tầng sâu khác nhau có thể cần ghi nhận riêng.</p><a href={SOIL_TEXTURE_RESOURCES.laboratory.url} target="_blank" rel="noopener noreferrer" className="block font-semibold underline">{SOIL_TEXTURE_RESOURCES.laboratory.title}</a></section>}
    <section className="space-y-3"><h3 className="font-bold">Video thực hành bằng tiếng Việt</h3><p className="text-sm text-slate-600">Video Việt Nam hướng dẫn nhận biết đất bằng tay, có lời giảng tiếng Việt. Video dùng thao tác vê thỏi và uốn vòng; phần ảnh phía trên minh họa ép dải. Làm theo trọn một quy trình và bảng đối chiếu của quy trình đó, không trộn các ngưỡng phân loại. Chỉ tải video khi bạn bấm xem.</p>
      {SOIL_TEXTURE_VIDEOS.map(video => <article key={video.videoId} className="space-y-2 rounded-xl border border-slate-200 p-3"><h4 className="font-bold">{video.title} · {video.duration}</h4><p className="text-xs text-slate-500">{video.originalTitle} · {video.publisher}</p><p className="text-sm text-slate-700">{video.summary}</p>
        <SpeakSummaryButton scope={`texture-video:${video.videoId}`} label="Nghe tóm tắt tiếng Việt" text={`${video.title}. ${video.summary}`} />
        <p className="text-xs text-slate-500">Giọng đọc tóm tắt của app; không phải lồng tiếng toàn bộ video. Tạm dừng video trước khi nghe để tránh chồng tiếng.</p>
        {videoId === video.videoId ? <iframe title={video.title} className="aspect-video w-full rounded-lg border-0" src={`https://www.youtube-nocookie.com/embed/${video.videoId}`} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <button type="button" onClick={() => setVideoId(video.videoId)} className="min-h-12 rounded-xl bg-emerald-900 px-4 py-3 font-bold text-white">▶ Xem video</button>}
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm"><a href={video.url} target="_blank" rel="noopener noreferrer" className="min-h-11 py-2 font-semibold underline">Mở YouTube nếu không phát được</a><a href={video.sourceUrl} target="_blank" rel="noopener noreferrer" className="min-h-11 py-2 underline">Kênh đăng video gốc</a></div>
      </article>)}
    </section>
    <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="font-bold">Có thể gợi ý từ địa chỉ không?</h3><p className="text-sm">{address ? `Địa chỉ đang ghi: ${address}.` : 'Bạn chưa nhập địa chỉ vườn.'}</p><p className="text-sm">Địa chỉ giúp tìm khu vực để đối chiếu bản đồ; chưa đủ để chốt sa cấu từng liếp. Bản đồ SoilGrids có ô khoảng 250 m và có sai số dự đoán; cần đúng vị trí và độ sâu.</p><p className="text-sm font-semibold">Chưa có gợi ý bản đồ đã kiểm chứng cho địa chỉ này. App giữ nguyên lựa chọn của bạn, không tự suy từ tên xã/tỉnh hoặc loại đất.</p>
      {address && <a className="block min-h-11 py-2 text-sm font-semibold underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">Xem địa chỉ này trên bản đồ</a>}
      <a className="block min-h-11 py-2 text-sm font-semibold underline" href="https://soilgrids.org/" target="_blank" rel="noopener noreferrer">Mở bản đồ đất SoilGrids để tham khảo</a><a className="block text-sm underline" href={SOIL_TEXTURE_RESOURCES.mapping.url} target="_blank" rel="noopener noreferrer">Nguồn và giới hạn bản đồ · ISRIC</a>
      <p className="text-xs text-slate-500">Chỉ dùng gợi ý bản đồ khi đã đối chiếu được dữ liệu tại đúng vị trí; xác nhận lại bằng mẫu thực tế hoặc kết quả phân tích. Chưa lấy số liệu tự động từ bản đồ trong bản này.</p>
    </section>
    <p className="text-sm text-slate-600">Sa cấu cho biết đất thiên về cát, thịt hay sét. App có 12 nhóm theo cách phân loại USDA; thử bằng tay chỉ để ước lượng, không thay kết quả phân tích đất. Các nhóm gộp trong hồ sơ cũ được giữ nguyên. Đất phèn/phù sa là thông tin khác với sa cấu; pH hay màu đất không đủ để kết luận sa cấu.</p>
  </div>;
};

export function SoilTextureField({ value, onChange, address = '', label = 'Sa cấu đất của vườn',fixed=false,compact=false }: { value?: SoilTexture; onChange: (value: SoilTexture) => void; address?: string; label?: string;fixed?:boolean;compact?:boolean }) {
  const [open, setOpen] = useState(false);
  const textureId=useId();
  const [familiar, setFamiliar] = useState<boolean | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!open || !element || element.open) return;
    try { if (typeof element.showModal === 'function') element.showModal(); else element.setAttribute('open', ''); }
    catch { element.setAttribute('open', ''); }
  }, [open]);
  if(fixed&&normalizeSoilTexture(value)!=='unknown')return <section className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3"><h3 className="font-bold">{label}</h3><p className="text-lg font-extrabold">{SOIL_TEXTURES.find(o=>o.value===value)?.label||LEGACY_SOIL_TEXTURES.find(o=>o.value===value)?.label}</p><p className="text-sm">Đã xác định · dùng cố định cho toàn vườn.</p></section>;
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2"><label className="font-bold" htmlFor={textureId}>{label}</label>
      <button type="button" className="min-h-11 text-sm font-semibold text-emerald-800 underline" onClick={() => setOpen(true)}>Cách xác định sa cấu</button></div>
    {!compact&&<section className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3"><h3 className="font-semibold text-emerald-950">Bạn đã biết cách xác định sa cấu chưa?</h3><p className="text-sm text-slate-700">Sa cấu là phần cát, limon (hạt bụi mịn) và sét trong đất. Biết đất thiên về nhóm hạt nào giúp đối chiếu việc giữ nước và dinh dưỡng. Đây không phải chỉ số đất tốt/xấu hay kết luận có cadimi.</p><div className="flex flex-wrap gap-2"><button type="button" aria-pressed={familiar === true} onClick={() => setFamiliar(true)} className="min-h-12 rounded-xl border border-emerald-700 bg-white px-3 py-2 font-semibold text-emerald-900">Tôi đã biết</button><button type="button" aria-pressed={familiar === false} onClick={() => { setFamiliar(false); setOpen(true); }} className="min-h-12 rounded-xl bg-emerald-900 px-3 py-2 font-semibold text-white">Chưa, hướng dẫn tôi</button></div><p className="text-sm text-slate-600">Chưa chắc thì để “Chưa biết”, vẫn lưu hồ sơ và đo bình thường.</p><a href={SOIL_TEXTURE_RESOURCES.basics.url} target="_blank" rel="noopener noreferrer" className="block text-xs underline">Vì sao cần biết sa cấu? · Nguồn chuyên môn</a></section>}
    <SoilTextureSelect id={textureId} value={value} onChange={onChange}/>
    <p className="text-xs text-slate-500">12 nhóm USDA + Chưa biết{LEGACY_SOIL_TEXTURES.some(option=>option.value===value)?' · Đang giữ nhóm gộp của hồ sơ cũ; chỉ đổi khi bạn xác nhận.':''}.</p>
    {!compact&&<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><b>Đối chiếu lựa chọn này: </b>{SOIL_TEXTURE_OBSERVATIONS[normalizeSoilTexture(value)]}</p>}
    <p className="text-sm text-slate-600">Sa cấu nhập một lần cho cả vườn. Nếu chưa biết, bổ sung trong hồ sơ vườn. Chưa tham gia tính điểm CRS.</p>
    {normalizeSoilTexture(value) === 'unknown' && <p className="text-sm text-amber-800">Chưa xác định sa cấu. Thông tin theo dõi và tư vấn theo loại đất còn hạn chế.</p>}
    {open && <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby="soil-texture-guide-title" className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,44rem)] bg-white shadow-xl overflow-y-auto rounded-2xl border border-slate-200 p-5 text-slate-900 backdrop:bg-black/40">
      <div className="mb-4 flex items-center justify-between gap-3"><h2 id="soil-texture-guide-title" className="text-xl font-bold">Cách xác định sa cấu</h2><button type="button" onClick={() => { dialog.current?.close?.(); setOpen(false); }} className="min-h-11 rounded-lg border px-4">Đóng</button></div>
      <SoilTextureGuide address={address} value={value} onSelect={texture=>{onChange(texture);setFamiliar(true);}} />
    </dialog>}
  </div>;
}
