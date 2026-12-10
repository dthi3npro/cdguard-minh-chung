export type TreeWorkspace = 'summary' | 'crs' | 'care' | 'solutions';
export function workspaceFromUrl(url:URL,gardenId:string,treeId:string):TreeWorkspace {
  if(url.searchParams.get('garden')!==gardenId||url.searchParams.get('tree')!==treeId)return 'summary';
  const page=url.searchParams.get('workspace');return page==='crs'||page==='care'||page==='solutions'?page:'summary';
}
export function workspaceUrl(url:URL,gardenId:string,treeId:string,page:TreeWorkspace):string {
  const next=new URL(url);next.searchParams.delete('welcome');next.searchParams.set('garden',gardenId);next.searchParams.set('tree',treeId);
  if(page==='summary')next.searchParams.delete('workspace');else next.searchParams.set('workspace',page);
  return next.pathname+next.search+next.hash;
}
export function gardenGridUrl(url:URL,gardenId:string):string {
  const next=new URL(url);next.searchParams.set('garden',gardenId);
  for(const key of ['tree','workspace','welcome'])next.searchParams.delete(key);
  return next.pathname+next.search+next.hash;
}
