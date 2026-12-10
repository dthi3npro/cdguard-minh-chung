import express from 'express';
import path from 'node:path';

/** HTML and SW must revalidate; a missing JS file must never become SPA HTML. */
export function configureStaticWeb(app:express.Express,distPath:string){
 // Server output shares dist during local builds; it must never be a public asset.
 app.use((req,res,next)=>{
  let decoded=req.path;
  try{decoded=decodeURIComponent(decoded);}catch{res.status(400).type('text/plain').send('Invalid path');return;}
  if(/\.(cjs|map)$/i.test(decoded)){res.setHeader('Cache-Control','no-store');res.status(404).type('text/plain').send('Not found');return;}
  next();
 });
 app.use(express.static(distPath,{setHeaders(res,filePath){
  if(['index.html','sw.js'].includes(path.basename(filePath)))res.setHeader('Cache-Control','no-cache, max-age=0, must-revalidate');
 }}));
 app.use('/assets',(_req,res)=>{res.setHeader('Cache-Control','no-store');res.status(404).type('text/plain').send('App asset not found. Reload the app to get the current version.');});
 app.get('*',(req,res)=>{
  res.setHeader('Cache-Control','no-cache, max-age=0, must-revalidate');
  if(path.extname(req.path)){res.status(404).type('text/plain').send('Not found');return;}
  res.sendFile(path.join(distPath,'index.html'));
 });
}
