'use strict';
importScripts('policy.js','categories.js','controller.js');
const META_KEY='crawl:meta';
const ROWS_PREFIX='crawl:rows:';
const NAV_ALARM='sc-nav-timeout';
let sessionPromise,cachedActiveTab=null;
const sessionId=()=>sessionPromise||(sessionPromise=(async()=>{const d=await chrome.storage.session.get('browserSession');if(d.browserSession)return d.browserSession;const id=crypto.randomUUID();await chrome.storage.session.set({browserSession:id});return id;})());
async function readLiveTab(){
 if(cachedActiveTab!=null)return cachedActiveTab;
 const d=await chrome.storage.session.get('activeTab');
 return d.activeTab??null;
}
async function writeLiveTab(id){
 cachedActiveTab=id??null;
 await chrome.storage.session.set({activeTab:cachedActiveTab});
}
async function readMeta(){
 const meta=(await chrome.storage.local.get(META_KEY))[META_KEY];
 if(meta)return meta;
 const legacy=(await chrome.storage.local.get('crawl')).crawl;
 if(!legacy)return null;
 const migrated=SCCategories.migrate(legacy);
 const idx=migrated.categoryIndex||0;
 const categories=[];
 for(let i=0;i<migrated.categories.length;i++){
  const c=migrated.categories[i],cur=i===idx;
  const rows=cur?(migrated.rows||[]):(c.rows||[]);
  const pages=cur?(migrated.pages||{}):(c.pages||{});
  await chrome.storage.local.set({[ROWS_PREFIX+i]:{rows,pages}});
  categories.push({name:c.name,url:c.url,scope:c.scope,status:cur?(migrated.status==='completed'?'completed':c.status):c.status,rowCount:rows.length,pagesDone:Object.keys(pages).length,total:cur?migrated.total:c.total});
 }
 const curRows=migrated.rows||[],curPages=migrated.pages||{};
 const nextMeta={...migrated,categories,currentCount:curRows.length,pagesDone:Object.keys(curPages).length,preview:curRows.slice(-4)};
 delete nextMeta.rows;delete nextMeta.pages;
 await chrome.storage.local.set({[META_KEY]:nextMeta});
 if(chrome.storage.local.remove)await chrome.storage.local.remove('crawl');
 return nextMeta;
}
async function writeMeta(state){
 await chrome.storage.local.set({[META_KEY]:state});
}
async function readRows(index){
 const d=(await chrome.storage.local.get(ROWS_PREFIX+index))[ROWS_PREFIX+index];
 return d||{rows:[],pages:{}};
}
async function writeRows(index,rows,pages){
 await chrome.storage.local.set({[ROWS_PREFIX+index]:{rows,pages}});
}
async function clearRows(count){
 const keys=[];
 for(let i=0;i<count;i++)keys.push(ROWS_PREFIX+i);
 if(chrome.storage.local.remove){
  if(keys.length)await chrome.storage.local.remove(keys);
  await chrome.storage.local.remove('crawl');
 }else{
  const patch={};for(const k of keys)patch[k]={rows:[],pages:{}};
  if(keys.length)await chrome.storage.local.set(patch);
 }
}
async function readAllGroups(meta){
 const cats=meta?.categories||[];
 const out=[];
 for(let i=0;i<cats.length;i++){
  const c=cats[i],cur=i===(meta.categoryIndex||0);
  const shard=await readRows(i);
  out.push({name:c.name,url:c.url,status:cur?meta.status:c.status,rows:shard.rows||[],pagesDone:Object.keys(shard.pages||{}).length,total:cur?meta.total:c.total});
 }
 return out;
}
const controller=SCController.create({
 readMeta,writeMeta,readRows,writeRows,clearRows,readAllGroups,
 readLiveTab,writeLiveTab,
 setNavAlarm:delayMs=>chrome.alarms?.create(NAV_ALARM,{when:Date.now()+(delayMs||46000)}),
 clearNavAlarm:()=>chrome.alarms?.clear(NAV_ALARM),
 sessionId,uuid:()=>crypto.randomUUID(),getTab:id=>chrome.tabs.get(id),
 navigate:(id,url)=>chrome.tabs.update(id,{url}),
 cancel:id=>chrome.tabs.sendMessage(id,{type:'SC_CANCEL'}).catch(()=>{}),
 wake:id=>chrome.tabs.sendMessage(id,{type:'SC_WAKE'}).catch(()=>{})
});
function compact(r,type){
 if(!r.state)return r;const s=r.state;
 if(type==='EXPORT')return {...r,state:{...s,groups:s.groups||SCCategories.groups(s)}};
 if(Array.isArray(s.rows)){
  const groups=SCCategories.groups(s);
  return {...r,state:{...s,count:groups.reduce((n,g)=>n+g.rows.length,0),currentCount:s.rows.length,preview:s.rows.slice(-4),rows:undefined,pagesDone:Object.keys(s.pages||{}).length,pages:undefined,categories:groups.map(g=>({...g,count:g.rows.length,rows:undefined})),categoriesDone:groups.filter(g=>g.status==='completed').length}};
 }
 const categories=(s.categories||[]).map((c,i)=>{const cur=i===(s.categoryIndex||0);return {name:c.name,url:c.url,status:cur?s.status:c.status,count:cur?(s.currentCount||0):(c.rowCount||0),pagesDone:cur?(s.pagesDone||0):(c.pagesDone||0),total:cur?s.total:c.total};});
 return {...r,state:{...s,count:categories.reduce((n,g)=>n+g.count,0),currentCount:s.currentCount||0,preview:s.preview||[],rows:undefined,pagesDone:s.pagesDone||0,pages:undefined,categories,categoriesDone:categories.filter(g=>g.status==='completed').length}};
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 if(message?.channel!=='SC')return;
 const content=!!sender.tab;
 if(content&&!['HELLO','PROGRESS','PAGE','ERROR'].includes(message.type)){respond({ok:false});return;}
 if(!content&&sender.id!==chrome.runtime.id){respond({ok:false});return;}
 controller.handle(message,sender).then(r=>respond(compact(r,message.type)),e=>respond({ok:false,error:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(tabId=>controller.handle({type:'TAB_CLOSED',tabId}));
chrome.tabs.onUpdated.addListener((tabId,change)=>{
 if(change.url)controller.handle({type:'TAB_URL',tabId,url:change.url});
 if(change.status==='complete'&&cachedActiveTab===tabId)chrome.tabs.sendMessage(tabId,{type:'SC_WAKE'}).catch(()=>{});
});
chrome.alarms?.onAlarm?.addListener(alarm=>{
 if(alarm?.name===NAV_ALARM)return controller.handle({type:'NAV_TIMEOUT_CHECK'});
});
