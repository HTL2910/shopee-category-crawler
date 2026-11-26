const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const {randomUUID}=require('node:crypto');const {JSDOM}=require('jsdom');
const base='https://shopee.vn/Test-cat.11035954';
const spin=async()=>{for(let i=0;i<35;i++)await Promise.resolve();};
function html(page){return `<section class="shopee-search-item-result"><div class="shopee-mini-page-controller"><span class="shopee-mini-page-controller__current">${page+1}</span><span class="shopee-mini-page-controller__total">3</span><a class="shopee-mini-page-controller__next-btn" aria-disabled="${page===2}" href="?page=${page+1}">Next</a></div><ul>${[page+1,page+2].map(i=>`<li class="shopee-search-item-result__item"><a href="/Test-i.10.${i}"><img alt="Sản phẩm ${i}" src="https://down-vn.img.susercontent.com/file/${i}"><div><span aria-label="promotion price"></span><span>${i}.000 ₫</span></div><div>100k+ sold</div></a></li>`).join('')}</ul></section><footer><a href="/footer-i.99.99">Ignore</a></footer>`;}
async function setup({ignoreClicks=false}={}){
 let now=0,seq=0,y=0,store={},session={},onMessage,onUpdated,onRemoved;const timers=new Map(),clicks=[];
 const dom=new JSDOM(html(2),{url:base+'?page=2',runScripts:'outside-only'});const w=dom.window;
 const schedule=(fn,ms,repeat=0)=>{const id=++seq;timers.set(id,{fn,at:now+ms,repeat});return id;};
 w.setTimeout=(f,ms)=>schedule(f,ms);w.setInterval=(f,ms)=>schedule(f,ms,ms);w.clearTimeout=w.clearInterval=id=>timers.delete(id);w.Date.now=()=>now;
 Object.defineProperty(w,'scrollY',{get:()=>y});Object.defineProperty(w,'innerHeight',{value:800});Object.defineProperty(w.document.documentElement,'scrollHeight',{get:()=>1600});w.scrollTo=({top})=>{y=Math.min(top,800);};
 function bind(){w.document.querySelector('.shopee-mini-page-controller__next-btn').addEventListener('click',e=>{e.preventDefault();const page=Number(new URL(e.currentTarget.href).searchParams.get('page'));clicks.push(page);if(!ignoreClicks)navigate(page);});}
 function navigate(page){w.history.pushState({},'',base+'?page='+page);onUpdated?.(7,{url:w.location.href});schedule(()=>{w.document.body.innerHTML=html(page);y=0;bind();},2000);}
 bind();let contentListener;
 const chrome={runtime:{id:'test-extension',onMessage:{addListener:f=>onMessage=f}},storage:{local:{get:async k=>({[k]:structuredClone(store[k])}),set:async obj=>Object.assign(store,structuredClone(obj)),remove:async ks=>{for(const k of [].concat(ks))delete store[k];}},session:{get:async k=>({[k]:session[k]}),set:async obj=>Object.assign(session,obj)}},tabs:{get:async()=>({id:7,url:w.location.href}),update:async(id,{url})=>navigate(Number(new URL(url).searchParams.get('page'))),sendMessage:async(id,msg)=>contentListener?.(msg),onUpdated:{addListener:f=>onUpdated=f},onRemoved:{addListener:f=>onRemoved=f}}};
 const ctx=vm.createContext({chrome,console,URL,crypto:{randomUUID}});ctx.importScripts=(...files)=>{for(const f of files)vm.runInContext(fs.readFileSync('extension/'+f,'utf8'),ctx);};vm.runInContext(fs.readFileSync('extension/background.js','utf8'),ctx);
 const send=(m,content=false)=>new Promise(resolve=>onMessage({channel:'SC',...m},content?{id:'test-extension',tab:{id:7},frameId:0,documentId:'doc',documentLifecycle:'active',url:w.location.href}:{id:'test-extension'},resolve));
 w.chrome={runtime:{sendMessage:m=>send(m,true),onMessage:{addListener:f=>contentListener=f}}};
 for(const f of ['policy.js','adapter.js','runner.js','content.js'])w.eval(fs.readFileSync('extension/'+f,'utf8'));
 return {w,dom,send,clicks,get state(){const m=store['crawl:meta'];if(!m)return store.crawl;const shard=store['crawl:rows:'+(m.categoryIndex||0)]||{rows:[],pages:{}};return {...m,rows:shard.rows,pages:shard.pages};},async advance(ms){await spin();const end=now+ms;for(let i=0;i<5000;i++){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;timers.delete(next[0]);if(next[1].repeat)timers.set(next[0],{...next[1],at:now+next[1].repeat});next[1].fn();await spin();}now=end;await spin();},close:()=>dom.window.close()};
}
test('real background/content/adapter runner traverses 3 delayed DOM pages and saves 4 unique rows',async()=>{
 const h=await setup();try{await h.send({type:'START',tabId:7});await h.advance(55000);assert.equal(h.state.status,'completed');assert.deepEqual(h.clicks,[]);assert.equal(h.state.rows.length,4);assert.equal(Object.keys(h.state.pages).length,3);assert.equal(h.state.rows[0].name,'Sản phẩm 1');assert.ok(h.state.rows.every(x=>x.shop_id==='10'));}finally{h.close();}
});
test('real Stop cancels content work and Resume restarts from the saved checkpoint',async()=>{
 const h=await setup();try{await h.send({type:'START',tabId:7});await h.advance(4000);await h.send({type:'STOP'});const count=h.state.rows.length;await h.advance(10000);assert.equal(h.state.status,'paused');assert.equal(h.state.rows.length,count);assert.equal(h.clicks.length,0);await h.send({type:'RESUME',tabId:7});await h.advance(55000);assert.equal(h.state.status,'completed');assert.equal(h.state.rows.length,4);}finally{h.close();}
});

test('category reaches page 2 even when the website ignores synthetic Next clicks',async()=>{
 const h=await setup({ignoreClicks:true});try{await h.send({type:'START',tabId:7});await h.advance(55000);assert.equal(h.state.status,'completed');assert.equal(Object.keys(h.state.pages).length,3);assert.equal(h.state.rows.length,4);}finally{h.close();}
});
