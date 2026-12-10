import {json,csv} from './shared';

/** Classical desktop KLM for the WEB UI. Not a calibrated smartphone/farmer model. */
const operators={K:.28,P:1.1,H:.4,M:1.35,R:0};
type Step={step:string;K?:number;P?:number;H?:number;M?:number;R?:number;basis:string};
const app:Step[]=[
 {step:'Mở số đo chờ',P:1,K:1,M:1,basis:'IncomingReadingNotice: nút Xem & lưu trong header; vườn đã chọn'},
 {step:'Bấm Lưu ngay',P:1,K:1,basis:'Mở phần gán cây, không gõ lại chỉ số'},
 {step:'Mở danh sách cây và chọn đúng cây',P:2,K:2,M:1,basis:'select Cây lưu số đo; giả định cây nhìn thấy trong danh sách'},
 {step:'Chọn góc đã đo',P:1,K:1,basis:'Nút Góc 1–4; không cần cuộn trong tình huống này'},
 {step:'Đối chiếu số đo và đánh dấu xác nhận',P:1,K:1,M:1,basis:'Checkbox Tôi đã đối chiếu...'},
 {step:'Lưu vào cây',P:1,K:1,basis:'Nút Lưu vào cây; tính số từ bản đo đã có'},
];
const fields=[['Mã cây','T01',0],['Ngày giờ','10/11/2026 08:15',1],['Góc','1',1],['pH','5,86',1],['EC dS/m','0,300',1],['Ẩm','40',0],['Nhiệt','29',0]] as const;
const manual:Step[]=[{step:'Mở bảng đúng vườn và chọn dòng nhập',P:2,K:2,M:1,basis:'Baseline bảng tính có sẵn cột và công thức; không tính mở phần mềm'},
 {step:'Chuyển tay chuột sang bàn phím',H:1,basis:'KLM desktop'},
 ...fields.map(([name,value,M],i)=>({step:`Nhập ${name}: ${value}`,K:value.length+(i?1:0),M,basis:'Gõ đúng giá trị, Tab giữa ô; baseline lỗi bằng không'})),
 {step:'Rà dòng đã nhập',M:1,basis:'Kiểm tra mã cây, giờ, góc, đơn vị và kết quả công thức có sẵn'},
];
function evaluate(steps:Step[]){const totals={K:0,P:0,H:0,M:0,R:0};const rows=steps.map(s=>{let seconds=0;for(const op of Object.keys(totals) as (keyof typeof totals)[]){totals[op]+=s[op]||0;seconds+=(s[op]||0)*operators[op];}return{...s,seconds};});return{totals,rows,seconds:rows.reduce((n,r)=>n+r.seconds,0)};}
const a=evaluate(app),m=evaluate(manual);
const result={kind:'Analytic prediction for skilled error-free desktop operation, NOT measured user time',goal:'Ghi nhận một bản 4 kênh đã nhận vào đúng cây/góc; vườn và bảng tính đã mở sẵn. Có sẵn công thức ở cả hai phương án.',operators,operatorSource:'Card, Moran & Newell (1980), DOI 10.1145/358886.358895. K=.28 is the chosen scenario skill level, not a universal typing/touch speed.',uiSource:'src/components/IncomingReadingNotice.tsx; src/services/incomingSensorReading.ts',app:a,manualSpreadsheet:m,perTreeFourCorners:{appSeconds:a.seconds*4,manualSeconds:m.seconds*4,note:'Four independent repetitions, no physical sampling, travel, network wait or complex reading included'},predictedDifferencePercent:100*(m.seconds-a.seconds)/m.seconds,riskOpportunities:{app:3,manual:8,note:'Design enumeration: tree, corner, false confirmation vs garden/row, tree, time, corner and four transcriptions. These are opportunities, NOT measured error probabilities.'},excluded:['Physical measurement and movement','Phone tapping/IME/scroll timings','Novice learning','Long scientific reading','Recovery from mistakes','Network/system wait R: not measured and not counted'],sensitivity:[.12,.28,.6].map(K=>({assumedK:K,appSeconds:a.seconds+(K-operators.K)*a.totals.K,manualSeconds:m.seconds+(K-operators.K)*m.totals.K}))};
json('klm.json',result);csv('klm-steps.csv',[...a.rows.map(r=>({workflow:'CDGuard web',...r})),...m.rows.map(r=>({workflow:'Manual spreadsheet',...r}))]);
console.log(JSON.stringify({appSeconds:a.seconds,manualSeconds:m.seconds,perTree:result.perTreeFourCorners,differencePercent:result.predictedDifferencePercent},null,2));
