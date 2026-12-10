import type {ErrorRequestHandler,RequestHandler} from 'express';

export const CHAT_REQUEST_POLICY={windowMs:60000,maxRequests:10,maxConcurrent:2,maxClients:10000,maxPromptChars:24000} as const;
interface Options {windowMs?:number;maxRequests?:number;maxConcurrent?:number;maxClients?:number;now?:()=>number}
/** Per-process/IP budget. No forwarded headers are trusted unless deployment explicitly configures Express. */
export function createChatRequestGuard(options:Options={}):RequestHandler {
 const policy={...CHAT_REQUEST_POLICY,...options},clock=options.now??Date.now;
 const clients=new Map<string,{count:number;active:number;expires:number}>();let sweptAt=0;
 return (req,res,next)=>{
  const now=clock();
  if(now-sweptAt>=policy.windowMs){for(const [key,value]of clients)if(value.expires<=now&&!value.active)clients.delete(key);sweptAt=now;}
  const key=req.ip||req.socket.remoteAddress||'unknown';let client=clients.get(key);
  if(!client){if(clients.size>=policy.maxClients){res.status(503).json({code:'CHAT_LIMIT_CAPACITY',message:'Hệ thống đang bận, hãy thử lại sau.'});return;}client={count:0,active:0,expires:now+policy.windowMs};clients.set(key,client);}
  if(client.expires<=now){client.count=0;client.expires=now+policy.windowMs;}
  if(client.count>=policy.maxRequests||client.active>=policy.maxConcurrent){res.setHeader('Retry-After',String(Math.max(1,Math.ceil((client.expires-now)/1000))));res.status(429).json({code:'CHAT_RATE_LIMIT',message:'Bạn chờ một chút rồi hỏi tiếp nhé.'});return;}
  client.count++;
  if(!req.is('application/json')){res.status(415).json({code:'JSON_REQUIRED',message:'Yêu cầu phải dùng JSON.'});return;}
  const body=req.body;
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['prompt','purpose'].includes(key))||typeof body.prompt!=='string'||!body.prompt.trim()||body.purpose!==undefined&&!['chat','analysis','care_entry'].includes(body.purpose)){
   res.status(400).json({code:'INVALID_CHAT_REQUEST',message:'Nội dung hỏi chưa đúng định dạng.'});return;
  }
  if(body.prompt.length>CHAT_REQUEST_POLICY.maxPromptChars){res.status(413).json({code:'PROMPT_TOO_LARGE',message:'Nội dung phân tích vượt giới hạn.'});return;}
  client.active++;let released=false;
  const release=()=>{if(!released){released=true;client!.active=Math.max(0,client!.active-1);}};
  res.once('finish',release);res.once('close',release);next();
 };
}

/** Do not echo malformed request bodies or return an HTML error page to the chat client. */
export const chatBodyErrorHandler:ErrorRequestHandler=(error,_req,res,next)=>{
 if(error?.type==='entity.too.large'){res.status(413).json({code:'BODY_TOO_LARGE',message:'Nội dung phân tích vượt giới hạn.'});return;}
 if(error instanceof SyntaxError||error?.type==='entity.parse.failed'){res.status(400).json({code:'INVALID_JSON',message:'Nội dung hỏi chưa đúng JSON.'});return;}
 next(error);
};
