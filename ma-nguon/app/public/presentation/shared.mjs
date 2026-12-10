export const STATUS={idle:'Sẵn sàng',running:'Đang tự động',manual:'Bạn đang điều khiển',blocked:'Đã dừng an toàn',complete:'Đã hết kịch bản'};
export function sessionId(){const id=new URL(location.href).searchParams.get('session');return id&&/^[a-zA-Z0-9-]{12,80}$/.test(id)?id:null;}
export function channel(id){return new BroadcastChannel('cdguard-stage-v1-'+id);}
export function audienceToken(url){const token=new URL(url).searchParams.get('audience');return token&&/^[a-zA-Z0-9-]{12,80}$/.test(token)?token:null;}
export function matchesAudience(msg,token){return !token||msg.audienceToken===token;}
export const timestamp=()=>Date.now();
export function message(bus,type,data={}){bus.postMessage({type,sentAt:timestamp(),...data});}
