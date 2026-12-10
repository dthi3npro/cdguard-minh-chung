// A user request is sent once, only after the chosen screen and app are ready.
export class StartGate {
 constructor({send,report=(_text)=>{},now=()=>Date.now(),timeout=45000}){Object.assign(this,{send,report,now,timeout,pending:null});}
 arm(command,data={}){this.pending={command,data,at:this.now()};this.report('Chờ app và màn hình trình diễn sẵn sàng.');}
 cancel(){this.pending=null;}
 update(peer={}){
  const request=this.pending;if(!request)return;
  if(peer.manualAt>=request.at){this.cancel();this.report('Bạn vừa thao tác. Đã hủy chạy chờ; bấm Chạy khi muốn tiếp tục.');return;}
  if(this.now()-request.at>this.timeout){this.cancel();this.report('Chưa sẵn sàng sau 45 giây. Kiểm tra đăng nhập/vườn và bấm Chạy lại.');return;}
  if(!peer.connected){this.report('Đang kết nối màn hình demo…');return;}
  if(!peer.visible){this.report('Cửa sổ demo đang ẩn. Đưa cửa sổ ra trước hoặc chọn Demo ngay tại đây.');return;}
  if(!peer.ready){this.report(peer.readinessReason||'App đang tải…');return;}
  this.cancel();this.send(request.command,request.data);
 }
}
export const STAGE_LEASE_MS=8000;
