import React from 'react';
/** General handling guidance with source; no rate, calendar or model recommendation. */
export function LimingUseGuide({initialOpen=true,inline=false}:{initialOpen?:boolean;inline?:boolean}){
 const content=<>
  <ol className="mt-3 space-y-3 text-sm text-emerald-950">
   <li><b>1 · Kiểm tra trước.</b> Xem pH và tình trạng vườn; chốt loại, lượng vôi với cán bộ kỹ thuật hoặc theo hướng dẫn sản phẩm. Điểm CRS không phải liều bón.</li>
   <li><b>2 · Đánh dấu vùng bón.</b> Nếu bón theo vòng, đo từ tâm gốc tới mép trong r1 và mép ngoài r2. Vành giữa hai mép là vùng bạn ghi nhận; app không tự chọn bán kính.</li>
   <li><b>3 · Rải đều.</b> Rải vôi đều trên mặt đất của vùng đã xác định, không trộn chung với các loại phân bón khác. Cách trộn đất, độ sâu và thao tác sau bón theo hướng dẫn của sản phẩm/cán bộ; không mặc định phải xới sâu.</li>
   <li><b>4 · Ghi và theo dõi.</b> Sau bón, chọn “Đã bón vôi”, nhập ngày, tên vôi và kg mỗi gốc, r1/r2 thực tế. Lưu lại; lần sau mở đây để cập nhật và xem lịch sử trước–sau.</li>
  </ol>
  <a href="https://khuyennongvn.gov.vn/khoa-hoc-cong-nghe/khcn-trong-nuoc/ky-thuat-trong-xen-cay-sau-rieng-trong-vuon-ca-phe-voi-17952.html" target="_blank" rel="noreferrer" className="mt-3 block text-xs font-semibold underline">Nguồn cách rải vôi: Trung tâm Khuyến nông Quốc gia · mục 3.2</a>
  <p className="mt-1 text-xs text-slate-600">Tài liệu về sầu riêng trồng xen cà phê (2018); chỉ tham khảo nguyên tắc thao tác, không áp dụng nguyên liều/lịch cho vườn của bạn. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.</p>
 </>;
 const className="rounded-xl border border-emerald-300 bg-emerald-50 p-3";
 const title='Cách bón vôi & ghi vào app';
 return inline?<section className={className}><h5 className="font-bold text-emerald-950">{title}</h5>{content}</section>
  :<details className={className} open={initialOpen}><summary className="cursor-pointer font-bold text-emerald-950">{title}</summary>{content}</details>;
}
