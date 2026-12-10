import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Garden } from '../types';
import { SpeakSummaryButton } from '../components/SpeakSummaryButton';
import { useDisplayMode, displayText } from '../services/displayMode';
import { roomStorageService } from '../services/roomStorageService';
import { buildSoilRuleAnalysis } from '../services/soilRuleAnalysis';
import { getAnalysisMeasurements, type AnalysisMeasurements } from '../services/analysisMeasurements';
import { buildAgronomyAdvice } from '../services/agronomyAdviceService';
import { downloadFieldTrainingRecord } from '../services/fieldTrainingData';
import { CRS_RULE_VERSION } from '../utils/crsCalculator';
import { formatSoilSource } from '../services/soilInsightService';
import { ANALYSIS_STAGES, createAnalysisReport, type AnalysisReport } from '../services/analysisReportService';
import { RefreshCw, Sparkles, Sprout, ExternalLink } from 'lucide-react';

interface AIAnalysisTabProps {
  garden: Garden; gardens: Garden[]; onSelectGarden: (gardenId: string) => void;
}

export const AIAnalysisTab: React.FC<AIAnalysisTabProps> = ({ garden, gardens, onSelectGarden }) => {
  const displayMode = useDisplayMode();
  const [treeId, setTreeId] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sampleLimit, setSampleLimit] = useState(30);
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<{ gardenId: string; revision: number; data: AnalysisMeasurements } | null>(null);
  const [question, setQuestion] = useState('cải tạo đất EC độ ẩm phân bón');
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportStage, setReportStage] = useState(0);
  const reportRequest = useRef(0);
  useEffect(() => { setTreeId('all'); }, [garden.id]);
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('cdguard:trees-changed', refresh);
    return () => { window.removeEventListener('storage', refresh); window.removeEventListener('focus', refresh); window.removeEventListener('cdguard:trees-changed', refresh); };
  }, []);
  useEffect(() => {
    let active = true;
    void getAnalysisMeasurements(garden).then(data => { if (active) setSnapshot({ gardenId: garden.id, revision, data }); });
    return () => { active = false; };
  }, [garden.id, revision]);
  const ready = snapshot?.gardenId === garden.id && snapshot.revision === revision;
  const trees = useMemo(() => roomStorageService.getTreeLocations(garden.id), [garden.id, revision]);
  const invalidDates = !!fromDate && !!toDate && fromDate > toDate;
  const soil = useMemo(() => buildSoilRuleAnalysis(garden, {
    treeId: treeId === 'all' ? undefined : treeId,
    fromTimestamp: fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : undefined,
    toTimestamp: toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : undefined,
    sampleLimit,
  }, ready ? snapshot.data.observations : []), [garden, treeId, fromDate, toDate, sampleLimit, ready, snapshot]);
  const advice = useMemo(() => buildAgronomyAdvice(garden, question, soil), [garden, question, soil]);
  useEffect(() => {
    reportRequest.current++;
    setReport(null);
    setReportError(null);
    setReportLoading(false);
  }, [garden.id, treeId, fromDate, toDate, sampleLimit, question, revision, ready]);
  const generateReport = async () => {
    if (!ready || invalidDates || reportLoading) return;
    const request = ++reportRequest.current;
    setReport(null);
    setReportError(null);
    setReportStage(0);
    setReportLoading(true);
    const progress = window.setInterval(() => setReportStage(stage => Math.min(stage + 1, ANALYSIS_STAGES.length - 1)), 500);
    try {
      const [result] = await Promise.all([
        createAnalysisReport(garden, soil, question),
        new Promise<void>(resolve => window.setTimeout(resolve, 1700)),
      ]);
      if (request === reportRequest.current) setReport(result);
    } catch {
      if (request === reportRequest.current) setReportError('Chưa tạo được báo cáo. Hãy kiểm tra số đo đã chọn và thử lại.');
    } finally {
      window.clearInterval(progress);
      if (request === reportRequest.current) setReportLoading(false);
    }
  };
  const inputStyle = 'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900';
  const cardStyle = 'rounded-2xl border border-slate-200 bg-white p-4 space-y-3';

  return <div className="space-y-4 pb-20 max-w-4xl mx-auto">
    <header className="rounded-2xl border border-emerald-200 bg-white text-slate-900 p-5 flex items-start justify-between gap-3">
      <div><h2 className="font-bold flex gap-2 items-center"><Sparkles size={20} /> Phân tích dữ liệu và hướng xử lý</h2>
        <p className="text-sm text-slate-600 mt-2">Đối chiếu số đo đã chọn với hướng dẫn có nguồn cho {advice.cropName}.</p></div>
      <button onClick={() => setRevision(value => value + 1)} className="rounded-xl bg-emerald-700 text-white p-2 text-sm font-bold flex items-center gap-2"><RefreshCw size={16} /> Cập nhật</button>
    </header>
    <section className={cardStyle}>
      <h3 className="font-bold">Phạm vi phân tích</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-sm">Vườn<select className={inputStyle} value={garden.id} onChange={event => onSelectGarden(event.target.value)}>{gardens.map(item => <option key={item.id} value={item.id}>{item.name} ({item.crop})</option>)}</select></label>
        <label className="text-sm">Cây / vị trí<select className={inputStyle} value={treeId} onChange={event => setTreeId(event.target.value)}><option value="all">Toàn vườn</option>{trees.map(tree => <option key={tree.id} value={tree.id}>{tree.name}</option>)}</select></label>
        <label className="text-sm">Từ ngày (để trống: tất cả)<input type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} className={inputStyle} /></label>
        <label className="text-sm">Đến ngày<input type="date" value={toDate} onChange={event => setToDate(event.target.value)} className={inputStyle} /></label>
        <label className="text-sm">Số mẫu gần nhất<select className={inputStyle} value={sampleLimit} onChange={event => setSampleLimit(Number(event.target.value))}>{[10, 30, 90, 240].map(value => <option key={value} value={value}>{value} mẫu</option>)}</select></label>
        <label className="text-sm">Nội dung cần đối chiếu<input maxLength={1000} className={inputStyle} value={question} onChange={event => setQuestion(event.target.value)} placeholder="Ví dụ: lúa, EC nước tưới, vàng lá..." /></label>
      </div>
      {invalidDates && <p role="alert" className="text-red-700 text-sm">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>}
    </section>
    {!ready && <p role="status" className="rounded-xl bg-white p-4 text-sm text-slate-600">Đang đọc số đo đã lưu của vườn…</p>}
    {!invalidDates && ready && <>
      <section className={cardStyle}>
        <h3 className="font-bold">Số đo và chất lượng dữ liệu</h3>
        <p className="text-xs text-slate-600">{snapshot.data.cloudStatus === 'connected'
          ? `Đã đọc hệ thống: ${snapshot.data.cloudCount} số đo đã lưu của vườn này; bổ sung bản ghi chỉ có trên thiết bị này.`
          : snapshot.data.cloudStatus === 'partial'
            ? `Đã đọc được ${snapshot.data.cloudCount} số đo từ một kho số đo trực tuyến; nhánh còn lại chưa truy cập được. Có bổ sung bản ghi trên thiết bị này.`
            : 'Chưa đọc được số đo trực tuyến; kết quả hiện dựa trên dữ liệu lưu trên thiết bị này.'}</p>
        <p className="text-sm text-slate-700">{displayText(soil.summary, displayMode)}</p>
        {soil.hasData && <>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg bg-slate-100 p-2">{displayText(formatSoilSource(soil), displayMode)}</span>
            <span className="rounded-lg bg-slate-100 p-2">Gần nhất: {new Date(soil.latestMeasuredAt!).toLocaleString('vi-VN')}</span>
            <span className="rounded-lg bg-slate-100 p-2">Xu hướng CRS: {soil.trend}</span>
          </div>
          {displayMode === 'research' && soil.latestRecordId && <p className="break-all text-xs text-slate-500">Mã bản ghi gần nhất: {soil.latestRecordId}{soil.latestFirebaseSavedAt ? ` · Lưu Firebase: ${new Date(soil.latestFirebaseSavedAt).toLocaleString('vi-VN')}` : ''}</p>}
          {soil.stale && <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-2">Dữ liệu quá 7 ngày. Đo mới trước khi quyết định xử lý.</p>}
          {soil.dataKind !== 'đo bằng thiết bị' && <p className="text-sm text-slate-600">{soil.dataKind === 'mô phỏng' ? 'Mẫu mô phỏng chỉ dùng để xem cách phân tích, chưa phản ánh hiện trạng vườn.' : soil.dataKind === 'ghi chép hiện trường' ? 'Đây là số đo được ghi chép hiện trường rồi nhập vào app; không gắn nhãn đo trực tiếp từ phần cứng CDGuard.' : 'Bản ghi cũ chưa gắn nhãn phương pháp đo; xem lại nhật ký trước khi quyết định xử lý.'}</p>}
          <p className="text-xs text-slate-600">{displayMode === 'research' ? `CRS ${CRS_RULE_VERSION}` : 'Điểm theo dõi đất'}: {soil.currentCrsSampleCount} mẫu trong lịch sử; {soil.legacyCrsCount} mẫu thiếu điểm hoặc khác cách tính không dùng để tính xu hướng.</p>
          {soil.variability && <p className="text-sm text-slate-600">Biên độ trong phạm vi: pH {soil.variability.ph.toFixed(2)}; EC {soil.variability.ec.toFixed(2)} dS/m; ẩm {soil.variability.moisture.toFixed(1)}%; nhiệt {soil.variability.temperature.toFixed(1)}°C.</p>}
          <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">{soil.drivers.map(driver => <li key={driver}>{driver}</li>)}</ul>
        </>}
        <p className="text-xs text-slate-500">Loại {soil.excludedCount || 0} bản ghi trùng mã, sai giá trị/thời gian hoặc chất lượng thấp. Mẫu thiết bị, ghi chép hiện trường, mô phỏng và bản ghi cũ được phân tích riêng.</p>
        {soil.sourceCounts && <p className="text-xs text-slate-500">Trong phạm vi có: {soil.sourceCounts.measured} mẫu thiết bị, {soil.sourceCounts.recorded} ghi chép hiện trường, {soil.sourceCounts.simulated} mô phỏng, {soil.sourceCounts.unknown} bản ghi cũ thiếu nhãn đo.</p>}
      </section>
      <section className={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-bold flex items-center gap-2"><Sparkles size={18} /> Báo cáo phân tích cho phạm vi này</h3>
            <p className="mt-1 text-sm text-slate-600">Từ số đo đã chọn và tài liệu tiếng Việt. AI trực tuyến sẽ bổ sung nhận xét khi kết nối được.</p></div>
          <button type="button" onClick={() => void generateReport()} disabled={reportLoading || !soil.hasData} className="min-h-11 rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{reportLoading ? 'Đang phân tích…' : 'Tạo báo cáo'}</button>
        </div>
        {reportLoading && <div role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-3"><RefreshCw size={18} className="animate-spin motion-reduce:animate-none" /><span>{ANALYSIS_STAGES[reportStage]}</span></div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">{ANALYSIS_STAGES.map((_, index) => <span key={index} className={`h-1.5 w-8 rounded-full transition-colors duration-300 ${index <= reportStage ? 'bg-emerald-600' : 'bg-emerald-200'}`} />)}</div>
        </div>}
        {report && <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
          <p className="mb-3 text-sm font-semibold text-emerald-900">{report.mode === 'online' ? 'Nhận xét AI trực tuyến' : 'Phân tích tại chỗ · AI trực tuyến chưa khả dụng'}</p>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{displayText(report.text, displayMode).split(/(https?:\/\/[^\s]+)/g).map((part, index) => /^https?:\/\//.test(part)
            ? <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-emerald-800 underline">{part}</a> : part)}</p>
        </div>}
        {reportError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{reportError}</p>}
        {!soil.hasData && <p className="text-sm text-slate-600">Chọn phạm vi có số đo hợp lệ để tạo báo cáo.</p>}
      </section>
      <section className={cardStyle}>
        <h3 className="font-bold flex items-center gap-2"><Sprout size={18} /> Hướng xử lý có tài liệu đối chiếu</h3>
        {soil.hasData && <SpeakSummaryButton scope={`analysis:${garden.id}:${treeId}`} text={`${garden.name}. ${soil.summary}. ${soil.stale ? 'Số đo đã quá 7 ngày, nên đo lại.' : ''} ${soil.drivers.join('. ')}. ${advice.matches.map(({ record }) => record.summary).join('. ')}. Đây là hướng dẫn tham khảo, số đo này chưa cho biết đất có cadimi hay không.`} />}
        {advice.soil !== soil && <p className="text-sm text-amber-800">{advice.soil.summary}</p>}
        {advice.matches.length === 0 && <p className="text-sm text-slate-600">Chưa có tài liệu đủ phù hợp. Hãy bổ sung loại cây hoặc triệu chứng cụ thể.</p>}
        {advice.matches.map(({ record }) => <article key={record.id} className="rounded-xl bg-emerald-50 p-3 space-y-2">
          <h4 className="font-bold text-sm text-emerald-900">{record.title}</h4>
          <p className="text-sm text-slate-700">{record.summary}</p>
          <ul className="list-disc pl-5 text-sm space-y-1">{record.actions.map(action => <li key={action}>{action}</li>)}</ul>
          <div className="space-y-1">{record.sources.map(source => <a className="flex gap-1 items-center text-xs text-emerald-800 underline break-words" key={source.url} href={source.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={12} /> {source.title}</a>)}</div>
        </article>)}
      </section>
      <section className={cardStyle}><h3 className="font-bold">Cần bổ sung trước khi chọn biện pháp cụ thể</h3>
        <ul className="list-disc pl-5 text-sm space-y-1">{advice.missingData.map(item => <li key={item}>{item}</li>)}</ul>
        <p className="text-xs text-slate-600">Chưa có dữ liệu vườn đối chứng để học hiệu quả xử lý; hướng dẫn chưa xác định thuốc hoặc liều phân cho vườn này.</p>
        <button onClick={() => downloadFieldTrainingRecord(garden, soil)} className="rounded-xl border border-emerald-400 p-2 text-sm font-bold text-emerald-800">Xuất mẫu ghi nhận thực địa</button>
        <p className="text-xs text-slate-500">Mẫu điền sẵn số đo đã chọn; cần ghi giống, chẩn đoán xác nhận, biện pháp và kết quả theo dõi. File tải về máy, không tự gửi hoặc dùng để huấn luyện.</p>
      </section>
    </>}
    <aside className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 space-y-2">
      <h3 className="font-bold">Về dự báo Cadimi (Cd)</h3>
      <p>CDGuard đang chuẩn bị bước kiểm chứng bằng cách ghép số đo tại hiện trường với kết quả Cd khả dụng từ phòng thí nghiệm. Hiện app chưa có mô hình Cd đã được kiểm chứng, nên không suy ra hàm lượng hay mức nguy cơ Cd từ pH, EC, độ ẩm và nhiệt độ.</p>
      <p>CRS (Dự đoán độ linh động Cadimi) là chỉ số ước tính từ pH. Các điểm lịch sử cần đọc theo phiên bản đã lưu. EC đầu dò đất cũng khác ECe và EC nước tưới. Muốn biết Cd của một vị trí, cần lấy mẫu và xét nghiệm phù hợp.</p>
    </aside>
  </div>;
};
