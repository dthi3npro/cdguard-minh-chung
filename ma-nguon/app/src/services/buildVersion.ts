export function formatBuildVersion(time:string,commit:string){
 const date=new Date(time);
 if(!Number.isFinite(date.getTime()))return `không rõ · ${commit||'không rõ'}`;
 const parts=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
 const part=(type:string)=>parts.find(item=>item.type===type)?.value||'??';
 return `${part('day')}/${part('month')} ${part('hour')}:${part('minute')} · ${commit||'không rõ'}`;
}
