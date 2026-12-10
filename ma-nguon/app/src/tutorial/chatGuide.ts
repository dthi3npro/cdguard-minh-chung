import {TUTORIAL_STEPS} from './steps';
import model from '../data/guideIntentModel.json';
import type {TourStep} from '../components/GuidedTour';

export type ChatGuideTopic = 'measure' | 'usage' | 'history';
const normalize = (text:string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const termIndex=new Map(model.vocabulary.map((term,index)=>[term,index]));
/** A small locally trained intent classifier; never decides CRS or doses. */
export function classifyGuideIntent(question:string):ChatGuideTopic|'other'|null {
 const words=normalize(question.slice(0,300)).match(/[a-z0-9]+/g)??[];
 const grams=new Set([...words,...words.slice(0,-1).map((word,index)=>`${word} ${words[index+1]}`)]);
 const indexes=[...grams].map(word=>termIndex.get(word)).filter((index):index is number=>index!==undefined);
 if(!indexes.length)return null;
 const scores=model.classes.map((label,index)=>({label,score:model.prior[index]+indexes.reduce((sum,i)=>sum+model.probabilities[index][i],0)}));
 scores.sort((a,b)=>b.score-a.score);
 return scores[0].label as ChatGuideTopic|'other';
}
export function chatGuideTopic(question:string):ChatGuideTopic|null {
 const q=normalize(question);
 // Questions about an existing reading belong to the assistant, even with "cách đây".
 if(/cach day|tu khi nao|hien gio|hien tai|dang xem/.test(q))return null;
 const how=/lam sao|the nao|nhu nao|cach |huong dan|sao de (?:do|xem|dung)|sao (?:xem|dung)|(?:^|\s)sao do (?:v|vay|a|ha)\s*[?.!]*$|chi (?:minh|toi|em) do|do (?:sao|the nao|nhu nao)|xem (?:sao|the nao|nhu nao)/.test(q);
 if(!how)return null;
 if(/xem|lich su|bieu do/.test(q)&&/du lieu|lich su|bieu do|so lieu|so do|ket qua/.test(q))return 'history';
 if(/cam bien|thiet bi|may do/.test(q)&&!/lich su|bieu do/.test(q))return 'measure';
 const predicted=classifyGuideIntent(question);
 if(predicted==='measure'&&/\bdo\b|cam bien|thiet bi|may do/.test(q))return predicted;
 if(predicted==='history'&&/du lieu|lich su|bieu do|so lieu|so do|ket qua/.test(q))return predicted;
 if(predicted==='usage'&&/su dung|\bdung\b|ung dung|san pham|\bapp\b/.test(q))return predicted;
 if(/\bdo\b|cam bien|thiet bi|may do/.test(q))return 'measure';
 if(/du lieu|lich su|bieu do|so lieu|so do|ket qua/.test(q))return 'history';
 if(/su dung|\bdung\b|ung dung|san pham|\bapp\b/.test(q))return 'usage';
 return null;
}
export function chatGuideSteps(topic:ChatGuideTopic){
 return TUTORIAL_STEPS.filter(step=>topic==='usage'||step.id==='tree'||(topic==='measure'?step.id==='measure'||step.id==='save':step.id==='solutions'));
}
export const CHAT_GUIDE_REPLY='Bạn muốn xem hướng dẫn từng bước cho phần này không?';
export const CHAT_GUIDE_FINISHED='Mình đã hướng dẫn xong. Bạn đã hiểu chưa?';
export function chatGuideTour(topic:ChatGuideTopic):TourStep[] {
 const home:TourStep={tab:'overview',target:'measure-soil',title:'Mở đo đất',text:'Ở Hôm nay, chọn Đo đất để bắt đầu. Hướng dẫn chỉ chỉ vị trí, không tự đo hay lưu.'};
 const measurement:TourStep[]=[
  {tab:'overview',target:'measurement-tree',title:'Chọn cây',text:'Chọn cây cần đo. Nếu chưa có cây, thêm cây trong mục Vườn.'},
  {tab:'overview',target:'measurement-corner',title:'Chọn góc đo',text:'Chọn một trong bốn góc quanh tán cây.'},
  {tab:'overview',target:'measurement-start',title:'Bắt đầu phiên',text:'Bắt đầu trên app rồi thao tác đo trên thiết bị. Cũng có thể nhập pH đo bằng cách khác.'},
  {tab:'overview',target:'measurement-receive',title:'Nhận và lưu số đo',text:'Lấy số đo từ máy, kiểm tra đúng cây và góc rồi lưu. Nếu chưa nhận được thì không tự điền số.'},
 ];
 const results:TourStep[]=[
  {tab:'overview',target:'home-crs',title:'Xem CRS',text:'Mở ô CRS để xem kết quả và lịch sử theo cây hoặc toàn vườn.'},
  {tab:'overview',target:'home-care',title:'Xem số liệu chăm sóc',text:'Mở Chăm sóc vườn để xem chỉ số và biểu đồ.'},
 ];
 return topic==='measure'?[home,...measurement]:topic==='history'?results:[home,...results];
}
