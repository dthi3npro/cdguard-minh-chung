// Presentation opens the full app only. Research pages remain optional app tools.
export function fullAppEntry(value='/',origin='http://localhost'){
 const url=new URL(value,origin);
 if(url.origin!==origin||url.pathname!=='/'||url.searchParams.has('fpt-research')||url.searchParams.has('research-demo'))throw new Error('Chọn địa chỉ app CDGuard chính trong cùng máy chủ.');
 const clean=new URL('/',origin);
 for(const key of ['garden','tree','workspace'])if(url.searchParams.has(key))clean.searchParams.set(key,url.searchParams.get(key));
 return clean.pathname+clean.search;
}
export function appEntryFromSettings(url,rawSettings){
 const page=new URL(url);
 if(page.searchParams.has('app'))return fullAppEntry(page.searchParams.get('app'),page.origin);
 try{const id=JSON.parse(rawSettings||'{}').currentGardenId;if(typeof id==='string'&&id)return '/?garden='+encodeURIComponent(id);}catch{/* Missing settings needs normal app setup. */}
 return '/';
}
