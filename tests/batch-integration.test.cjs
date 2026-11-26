const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const {randomUUID}=require('node:crypto');const {JSDOM}=require('jsdom');
const urls=['https://shopee.vn/Men-Clothes-cat.11035567','https://shopee.vn/Beauty-cat.11036279'];
const spin=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
function html(url){const page=Number(new URL(url).searchParams.get('page')),beauty=url.includes('Beauty'),ids=[1,(beauty?20:10)+page];return `<section class="shopee-search-item-result"><div class="shopee-mini-page-controller"><span class="shopee-mini-page-controller__current">${page+1}</span><span class="shopee-mini-page-controller__total">2</span><a class="shopee-mini-page-controller__next-btn" aria-disabled="${page===1}" href="?page=${page+1}">Next</a></div><ul>${ids.map(id=>`<li class="shopee-search-item-result__item"><a href="/Item-i.99.${id}"><img alt="Item ${id}" src="https://down-vn.img.susercontent.com/${id}"><div><span aria-label="promotion price"></span><span>10.000 ₫</span></div><div>8 sold</div></a></li>`).join('')}</ul></section>`;}
async function browser({placeholders=false,neverLoad=false}={}){
 let now=0,sequence=0,documentNumber=0,tabUrl='https://shopee.vn/',store={},session={},receiver,onUpdated,dom,contentListener;
 const timers=new Map(),visited=[],windows=[];
 const schedule=(fn,ms,owner,repeat=0)=>{const id=++sequence;timers.set(id,{fn,at:now+ms,owner,repeat});return id;};
 const send=(message,sender={id:'ext'})=>new Promise(resolve=>receiver({channel:'SC',...message},sender,resolve));
 function mount(url){
  if(dom){dom.window.dispatchEvent(new dom.window.Event('pagehide'));for(const [id,timer] of timers)if(timer.owner===dom.window)timers.delete(id);dom.window.close();}
  dom=new JSDOM(html(url),{url,runScripts:'outside-only'});const w=dom.window;windows.push(w);const docId='document-'+(++documentNumber);let y=0;const readyAfter=now+40000;const productList=w.document.querySelector('ul'),products=productList.innerHTML;if(placeholders)productList.innerHTML='<li class="shopee-search-item-result__item"></li>'.repeat(30);
  w.setTimeout=(fn,ms)=>schedule(fn,ms,w);w.setInterval=(fn,ms)=>schedule(fn,ms,w,ms);w.clearTimeout=w.clearInterval=id=>timers.delete(id);w.Date.now=()=>now;
  Object.defineProperty(w,'scrollY',{get:()=>y});Object.defineProperty(w,'innerHeight',{value:800});Object.defineProperty(w.document.documentElement,'scrollHeight',{get:()=>1600});w.scrollTo=({top})=>{y=Math.min(top,800);if(placeholders&&!neverLoad&&top>0&&now>=readyAfter)productList.innerHTML=products;};
  w.chrome={runtime:{sendMessage:m=>send(m,{id:'ext',tab:{id:7},frameId:0,documentId:docId,documentLifecycle:'active',url}),onMessage:{addListener:fn=>contentListener=fn}}};
  for(const f of ['policy.js','adapter.js','runner.js','content.js'])w.eval(fs.readFileSync('extension/'+f,'utf8'));
 }
 const chrome={runtime:{id:'ext',onMessage:{addListener:fn=>receiver=fn}},storage:{local:{get:async k=>({[k]:structuredClone(store[k])}),set:async obj=>Object.assign(store,structuredClone(obj)),remove:async ks=>{for(const k of [].concat(ks))delete store[k];}},session:{get:async k=>({[k]:session[k]}),set:async obj=>Object.assign(session,obj)}},tabs:{get:async()=>({id:7,url:tabUrl}),update:async(id,{url})=>{visited.push(url);tabUrl=url;schedule(()=>{onUpdated(7,{url});mount(url);},500,null);},sendMessage:async(id,m)=>contentListener?.(m),onUpdated:{addListener:fn=>onUpdated=fn},onRemoved:{addListener:()=>{}}}};
 const ctx=vm.createContext({chrome,URL,crypto:{randomUUID}});ctx.importScripts=(...files)=>files.forEach(f=>vm.runInContext(fs.readFileSync('extension/'+f,'utf8'),ctx));vm.runInContext(fs.readFileSync('extension/background.js','utf8'),ctx);
 return {send,visited,get state(){const m=store['crawl:meta'];if(!m)return store.crawl;const shard=store['crawl:rows:'+(m.categoryIndex||0)]||{rows:[],pages:{}};return {...m,rows:shard.rows,pages:shard.pages};},get documentCount(){return documentNumber;},async advance(ms){await spin();const end=now+ms;for(let n=0;n<10000;n++){const entry=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!entry)break;const [id,t]=entry;now=t.at;timers.delete(id);if(t.repeat)timers.set(id,{...t,at:now+t.repeat});t.fn();await spin();}now=end;await spin();},close(){windows.forEach(w=>w.close());}};
}
test('full document replacements traverse two categories and export all four pages separately',async()=>{
 const h=await browser();try{
  const start=await h.send({type:'START',tabId:7,categories:urls});assert.equal(start.ok,true);
  await h.advance(90000);assert.equal(h.state.status,'completed');assert.equal(h.documentCount,4);
  assert.deepEqual(h.visited,[urls[0]+'?page=0',urls[0]+'?page=1',urls[1]+'?page=0',urls[1]+'?page=1']);
  const exported=(await h.send({type:'EXPORT'})).state.groups;
  assert.deepEqual(Array.from(exported,g=>g.name),['Men Clothes','Beauty']);assert.deepEqual(Array.from(exported,g=>g.rows.length),[3,3]);
  assert.ok(exported.every(g=>g.rows.some(r=>r.item_id==='1')));assert.ok(exported[0].rows.every(r=>r.source_url.startsWith(urls[0])));assert.ok(exported[1].rows.every(r=>r.source_url.startsWith(urls[1])));
  const compact=(await h.send({type:'STATUS'})).state;assert.equal(compact.count,6);assert.equal(compact.categoriesDone,2);assert.ok(compact.categories.every(g=>g.rows===undefined));
 }finally{h.close();}
});

test('placeholder-only pages load through scrolling after 30 seconds and finish both pages',async()=>{
 const h=await browser({placeholders:true});try{
  await h.send({type:'START',tabId:7,categories:[urls[0]]});await h.advance(130000);
  assert.equal(h.state.status,'completed');assert.equal(h.state.rows.length,3);assert.equal(h.visited.length,2);
 }finally{h.close();}
});
test('permanent placeholders retain a precise warning and diagnostic counters in stored logs',async()=>{
 const h=await browser({placeholders:true,neverLoad:true});try{
  await h.send({type:'START',tabId:7,categories:[urls[0]]});await h.advance(190000);
  assert.equal(h.state.status,'error');assert.equal(h.visited.length,1);
  const log=h.state.logs.at(-1);assert.equal(log.code,'PRODUCTS_NOT_READY');assert.equal(log.level,'warn');assert.equal(log.details.cardsWithoutLink,30);assert.equal(log.details.rows,0);assert.equal(log.details.actualPage,1);assert.equal(log.details.expectedPage,1);
 }finally{h.close();}
});
