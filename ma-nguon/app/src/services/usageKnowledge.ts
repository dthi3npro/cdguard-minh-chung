import entries from '../data/cdguardUsageKnowledge.json';
const normalize=(s:string)=>s.toLocaleLowerCase('vi-VN').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
export function isUsageOverview(q:string){return /(cach su dung|huong dan su dung|dung san pham|su dung san pham|dung app)/.test(normalize(q));}
export function retrieveUsageKnowledge(question:string){
 const words=normalize(question).split(/[^a-z0-9]+/).filter(w=>w.length>2);
 const scored=entries.map((entry,index)=>({entry,index,score:words.reduce((n,w)=>n+(normalize(`${entry.title} ${entry.text}`).includes(w)?1:0),0)}));
 if(isUsageOverview(question))scored[0].score+=100;
 return scored.filter(row=>row.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,5).map(row=>row.entry);
}
export function localUsageAnswer(question:string){
 if(!isUsageOverview(question))return null;
 return 'Bạn làm lần lượt nhé:\n1. Chọn hoặc tạo vườn, rồi thêm cây.\n2. Chọn cây và góc quanh tán; đo đất hoặc nhập pH bằng cách khác.\n3. Kiểm tra rồi lưu số đo.\n4. Mở CRS hoặc Chăm sóc vườn để xem kết quả; xem lịch sử và hỏi trợ lý khi cần.\n\nNguồn: Hướng dẫn CDGuard. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';
}
