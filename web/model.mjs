export const SCHEMA='missionmedia.boards.v1';
export const text=(v,max=3000)=>String(Array.isArray(v)?v.join('; '):v??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
export function validId(id){return typeof id==='string'&&id.length>0&&id.length<=200&&!/[\u0000-\u001f/\\?#]/.test(id);}
export function nasaURL(input){try{const u=new URL(input);if(!['images-assets.nasa.gov','images.nasa.gov','images-api.nasa.gov'].includes(u.hostname)||!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port)return null;u.protocol='https:';return u.href;}catch{return null;}}
export function sourceURL(id){if(!validId(id))throw Error('Invalid NASA media identifier.');return 'https://images.nasa.gov/details/'+encodeURIComponent(id);}
export function endpoint(kind,id){sourceURL(id);if(!['asset','metadata','captions'].includes(kind))throw Error('Invalid metadata request.');return 'https://images-api.nasa.gov/'+kind+'/'+encodeURIComponent(id);}
export function searchURL(query,{type='all',page=1,pageSize=24,yearStart='',yearEnd=''}={}){const q=String(query??'').trim();if(!q||q.length>200)throw Error('Enter a search phrase of 1–200 characters.');if(!Number.isInteger(page)||page<1||page>100||!Number.isInteger(pageSize)||pageSize<1||pageSize>100)throw Error('Invalid search page.');if(!['all','image','video','audio'].includes(type))throw Error('Invalid media type.');for(const y of [yearStart,yearEnd])if(y!==''&&!/^\d{4}$/.test(String(y)))throw Error('Use a four-digit year or leave it blank.');if(yearStart&&yearEnd&&Number(yearStart)>Number(yearEnd))throw Error('The start year must be before the end year.');const u=new URL('https://images-api.nasa.gov/search');for(const [k,v] of Object.entries({q,page,page_size:pageSize,media_type:type==='all'?'image,video,audio':type,year_start:yearStart,year_end:yearEnd}))if(v!=='')u.searchParams.set(k,v);return u.href;}
function recordedCreator(data) {
  const stated = text(data.photographer || data.secondary_creator, 500);
  if (stated) return stated;
  const credit = String(data.description || '').match(/(?:^|\s)(?:image\s+)?credit\s*:\s*([^<\r\n]{1,350}?)(?=\s{2,}|<|\r|\n|$)/i);
  return credit ? text(credit[1], 350) : '';
}
export function normalizeItem(record,checkedAt=new Date().toISOString()){const d=record?.data?.[0];if(!d||!validId(d.nasa_id)||!['image','video','audio'].includes(d.media_type))return null;const links=(record.links||[]).map(l=>({...l,href:nasaURL(l.href)})).filter(l=>l.href);const thumb=links.find(l=>l.rel==='preview')||links.find(l=>l.render==='image');return {id:d.nasa_id,title:text(d.title,500)||d.nasa_id,type:d.media_type,description:text(d.description||d.description_508,6000),date:text(d.date_created,80),center:text(d.center,200),creator:recordedCreator(d),keywords:Array.isArray(d.keywords)?d.keywords.slice(0,50).map(k=>text(k,100)):[],thumb:thumb?.href||'',checkedAt,links:links.map(l=>({href:l.href,width:Number(l.width)||null,height:Number(l.height)||null,size:Number(l.size)||null}))};}
export function parseSearch(data,checkedAt){if(!data?.collection||!Array.isArray(data.collection.items)||!Number.isFinite(data.collection.metadata?.total_hits))throw Error('Unexpected NASA search response.');return {total:Math.max(0,data.collection.metadata.total_hits),items:data.collection.items.map(i=>normalizeItem(i,checkedAt)).filter(Boolean)};}
export function parseAssets(data,item){if(!Array.isArray(data?.collection?.items))throw Error('NASA did not return an asset manifest.');return data.collection.items.slice(0,500).map(a=>{const url=nasaURL(a.href);if(!url)return null;const name=decodeURIComponent(new URL(url).pathname.split('/').pop());const ext=name.split('.').pop().toLowerCase();if(!['jpg','jpeg','png','tif','tiff','gif','svg','mp4','mov','m4v','webm','mp3','wav','m4a','aiff','flac','ogg','vtt','srt'].includes(ext))return null;const known=item.links?.find(l=>l.href===url);return {url,name,ext,original:/~orig\./i.test(name),width:known?.width||null,height:known?.height||null,size:known?.size||null};}).filter(Boolean).sort((a,b)=>Number(b.original)-Number(a.original)||a.name.localeCompare(b.name));}
export function bytes(n){if(!n||!Number.isFinite(n))return '';return n<1048576?(n/1024).toFixed(0)+' KB':(n/1048576).toFixed(1)+' MB';}
export function saveItem(i,board='My collection',notes=''){if(!validId(i?.id)||!['image','video','audio'].includes(i.type))throw Error('Invalid media item.');return {id:i.id,title:text(i.title,500)||i.id,type:i.type,description:text(i.description,6000),date:text(i.date,80),center:text(i.center,200),creator:text(i.creator,500),keywords:Array.isArray(i.keywords)?i.keywords.slice(0,50).map(k=>text(k,100)):[],thumb:nasaURL(i.thumb)||'',checkedAt:typeof i.checkedAt==='string'&&Number.isFinite(Date.parse(i.checkedAt))?i.checkedAt:null,links:Array.isArray(i.links)?i.links.filter(l=>nasaURL(l.href)).slice(0,20).map(l=>({href:nasaURL(l.href),width:Number(l.width)||null,height:Number(l.height)||null,size:Number(l.size)||null})):[],board:text(board,80)||'My collection',notes:String(notes).slice(0,5000),savedAt:new Date().toISOString()};}
export function parseBoards(value){const d=typeof value==='string'?JSON.parse(value):value;if(d?.schema!==SCHEMA||!Array.isArray(d.items)||d.items.length>300)throw Error('Choose a Mission Media export with at most 300 media items.');const seen=new Set();return d.items.map(i=>{if(seen.has(i?.id))throw Error('The import contains duplicate media IDs.');seen.add(i?.id);const r=saveItem(i,i.board,i.notes||'');if(typeof i.savedAt==='string'&&Number.isFinite(Date.parse(i.savedAt)))r.savedAt=i.savedAt;return r;});}
export function mergeBoards(old,incoming){const map=new Map(old.map(i=>[i.id,i]));for(const i of incoming)if(!map.has(i.id))map.set(i.id,i);if(map.size>300)throw Error('A library holds up to 300 media items.');return [...map.values()];}
export function credit(i){return [i.title,i.creator||('NASA'+(i.center?' / '+i.center:'')),i.date?('Source date: '+i.date):'Source date not stated','NASA ID: '+i.id,sourceURL(i.id)].join(' — ');}
export function csv(rows){return rows.map(r=>r.map(v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(',')).join('\r\n');}
export const creditsCSV=items=>csv([['Board','Title','Media','Source date','Creator recorded by NASA','NASA center','NASA ID','Source URL','Metadata checked','Notes'],...items.map(i=>[i.board,i.title,i.type,i.date,i.creator,i.center,i.id,sourceURL(i.id),i.checkedAt,i.notes])]);
export const creditsText=items=>items.map(i=>credit(i)+(i.notes?'\nResearch notes: '+i.notes:'')).join('\n\n')+'\n\nCheck each original record and NASA media usage guidelines before reuse. A saved credit is not a license.';

export function archiveId(value) {
  let id = String(value || '').trim();
  if (/^https?:\/\//i.test(id)) {
    const url = new URL(id);
    const match = /^\/details[/-](.+?)\/?$/.exec(url.pathname);
    if (url.hostname !== 'images.nasa.gov' || url.username || url.password || url.port || !match) throw Error('Enter a NASA Image and Video Library record URL or NASA ID.');
    id = decodeURIComponent(match[1]);
  }
  if (!validId(id)) throw Error('Enter a NASA ID or a record URL from images.nasa.gov.');
  return id;
}

export function exactSearchURL(id) {
  const url = new URL('https://images-api.nasa.gov/search');
  url.searchParams.set('nasa_id', archiveId(id));
  url.searchParams.set('page_size', '10');
  return url.href;
}
