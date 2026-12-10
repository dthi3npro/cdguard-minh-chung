import express from 'express';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),dist=path.join(root,'dist');
const port=Number(process.env.PRESENTATION_PORT||4200);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Cổng trình diễn chưa hợp lệ.');
if(!existsSync(path.join(dist,'presentation','controller.html')))throw new Error('Chưa có bản build trình diễn. Chạy npm run build trước.');
const app=express();
app.get('/presentation/health',(_req,res)=>res.json({app:'CDGuard-Presentation',mode:'local-static',version:1}));
app.use((req,res,next)=>{res.setHeader('Cache-Control','no-store');if(/\.(cjs|map)$/.test(req.path))return res.sendStatus(404);next();});
// No AI proxy, shell execution, arbitrary file access or write API on this server.
app.use(express.static(dist));
app.get('*',(_req,res)=>res.sendFile(path.join(dist,'index.html')));
app.listen(port,'127.0.0.1',()=>console.log(`CDGuard presentation: http://127.0.0.1:${port}/presentation/controller.html (loopback only)`));
