'use strict';
importScripts('policy.js','categories.js','controller.js');
let sessionPromise;
const sessionId=()=>sessionPromise||(sessionPromise=(async()=>{const d=await chrome.storage.session.get('browserSession');if(d.browserSession)return d.browserSession;const id=crypto.randomUUID();await chrome.storage.session.set({browserSession:id});return id;})());
const controller=SCController.create({
 read:async()=>(await chrome.storage.local.get('crawl')).crawl||null,
 write:async state=>chrome.storage.local.set({crawl:state}),
 sessionId,uuid:()=>crypto.randomUUID(),getTab:id=>chrome.tabs.get(id),
 navigate:(id,url)=>chrome.tabs.update(id,{url}),
 cancel:id=>chrome.tabs.sendMessage(id,{type:'SC_CANCEL'}).catch(()=>{})
});
function compact(r,type){
 if(!r.state)return r;const s=r.state,groups=SCCategories.groups(s);
 if(type==='EXPORT')return {...r,state:{...s,groups}};
 return {...r,state:{...s,count:groups.reduce((n,g)=>n+g.rows.length,0),currentCount:s.rows.length,preview:s.rows.slice(-4),rows:undefined,pagesDone:Object.keys(s.pages).length,pages:undefined,categories:groups.map(g=>({...g,count:g.rows.length,rows:undefined})),categoriesDone:groups.filter(g=>g.status==='completed').length}};
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 if(message?.channel!=='SC')return;
 const content=!!sender.tab;
 if(content&&!['HELLO','PROGRESS','PAGE','ERROR'].includes(message.type)){respond({ok:false});return;}
 if(!content&&sender.id!==chrome.runtime.id){respond({ok:false});return;}
 controller.handle(message,sender).then(r=>respond(compact(r,message.type)),e=>respond({ok:false,error:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(tabId=>controller.handle({type:'TAB_CLOSED',tabId}));
chrome.tabs.onUpdated.addListener((tabId,change)=>{if(change.url)controller.handle({type:'TAB_URL',tabId,url:change.url});});
