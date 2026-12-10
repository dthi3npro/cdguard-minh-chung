/** Names for recording products, not prescriptions or equivalent neutralizing rates. */
export const LIMING_PRODUCT_SOURCE={title:'WASI · Vôi: lợi ích và cơ sở tính toán',url:'https://wasi.org.vn/voi-loi-ich-va-co-so-tinh-toan-lieu-luong-su-dung/'};
export const LIMING_SELECTION_SOURCE={title:'NC State Extension · Chọn vôi theo phân tích đất',url:'https://content.ces.ncsu.edu/soil-acidity-and-liming-basic-information-for-farmers-and-gardeners'};
export const LIMING_PRODUCT_CHOICES=[
 {label:'Vôi nông nghiệp',value:'Vôi nông nghiệp (CaCO3)',note:'Bột đá vôi giúp giảm chua và cung cấp canxi. Chọn theo kết quả kiểm tra đất và nhãn sản phẩm.',source:LIMING_PRODUCT_SOURCE},
 {label:'Dolomite',value:'Vôi Dolomite',note:'Cung cấp canxi và magie. Chỉ cân nhắc khi cần giảm chua và đã xác nhận cần bổ sung magie.',source:LIMING_SELECTION_SOURCE},
] as const;
export const LAM_DONG_LIME_REFERENCE={
 title:'Khuyến nông Lâm Đồng · Phục hồi sầu riêng sau ngập',
 url:'https://khuyennong.lamdong.gov.vn/UpLoaded/files/2025/Th%C3%A1ng%2011/K%E1%BB%B9%20thu%E1%BA%ADt%20ph%E1%BB%A5c%20h%E1%BB%93i%20v%C3%A0%20ch%C4%83m%20s%C3%B3c%20c%C3%A2y%20S%E1%BA%A7u%20ri%C3%AAng%20sau%20m%C6%B0a%20l%C5%A9%20ngay%2024-11-2025.pdf',
 note:'Tài liệu địa phương có nhắc Dolomite trong bước phục hồi sau ngập khi đất đã khô ráo. Chỉ tham khảo đúng tình huống này; không áp cho mọi vườn trong tỉnh.',
};
export const regionalLimeReference=(province='')=>/lâm đồng/i.test(province)?LAM_DONG_LIME_REFERENCE:null;
