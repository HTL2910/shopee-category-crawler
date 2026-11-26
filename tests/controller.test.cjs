const {test}=require('node:test');const assert=require('node:assert/strict');
let C;try{C=require('../extension/controller.js');}catch{}
const root='https://shopee.vn/Test-cat.11035954';
const sender={tab:{id:7},documentId:'doc1',url:root+'?page=0',frameId:0};
function scan(page,ids,total=3){return {page,total,rows:ids.map(i=>({shop_id:'10',item_id:String(i),name:'Product '+i,price_vnd:0,first_page:page})),signature:ids.map(i=>'10:'+i).sort().join('|'),missing:0,cardCount:ids.length,nextUrl:page<total?root+'?page='+page:null,atEnd:page===total};}
function setup(initial=null){let data=initial,fail=false;const nav=[],cancel=[];let tabUrl=root+'?page=2&sortBy=price';const deps={read:async()=>structuredClone(data),write:async s=>{if(fail)throw Error('quota');data=structuredClone(s);},getTab:async()=>({id:7,url:tabUrl}),navigate:async(id,url)=>{nav.push(url);tabUrl=url;},cancel:async id=>cancel.push(id),sessionId:async()=>'browser1',uuid:(()=>{let n=0;return()=>String(++n);})()};const ctrl=C?.create(deps);return {ctrl,deps,nav,cancel,get data(){return data;},fail(v){fail=v;},url(v){tabUrl=v;}};}
async function start(h){h.url(root);const r=await h.ctrl.handle({type:'START',tabId:7});assert.equal(r.ok,true);return r.state;}
async function claim(h,s,url=sender.url,docId='doc1'){return h.ctrl.handle({type:'HELLO'}, {...sender,url,documentId:docId});}
test('durable controller exists',()=>assert.equal(typeof C?.create,'function'));
test('starts from page 1 preserving filters and completes 3 pages with dedupe',async()=>{
 const h=setup();let r=await h.ctrl.handle({type:'START',tabId:7});assert.equal(h.nav[0],root+'?sortBy=price&page=0');
 const h2=setup();let s=await start(h2);await claim(h2,s);
 for(let page=1;page<=3;page++){
  const from={...sender,url:root+'?page='+(page-1)};await h2.ctrl.handle({type:'HELLO'},from);
  r=await h2.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(page,[page,page+1])},from);assert.equal(r.ok,true);
 }
 assert.equal(r.state.status,'completed');assert.equal(r.state.rows.length,4);assert.equal(Object.keys(r.state.pages).length,3);
});
test('stale document and old run cannot save, pause/resume keeps rows and checkpoint',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);await h.ctrl.handle({type:'PROGRESS',runId:s.runId,scan:scan(1,[1])},sender);
 await claim(h,s,sender.url,'newdoc');assert.equal((await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[2])},sender)).ok,false);
 await h.ctrl.handle({type:'STOP'});assert.equal(h.data.status,'paused');
 const r=await h.ctrl.handle({type:'RESUME',tabId:7});assert.equal(r.state.rows.length,1);assert.notEqual(r.state.runId,s.runId);
 assert.equal((await h.ctrl.handle({type:'PROGRESS',runId:s.runId,scan:scan(1,[3])},sender)).ok,false);
});
test('storage failure never authorizes next navigation',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);h.fail(true);
 const r=await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1])},sender);assert.equal(r.ok,false);assert.equal(h.data.expectedPage,0);assert.equal(h.nav.length,1);
});
test('stop during page save cancels returned navigation',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);const write=h.deps.write;let release;
 h.deps.write=async state=>{if(state.expectedPage===1&&state.status==='running')await new Promise(r=>release=r);await write(state);};
 const pending=h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1])},sender);while(!release)await new Promise(r=>setImmediate(r));
 const stop=h.ctrl.handle({type:'STOP'});release();const result=await pending;await stop;assert.equal(result.ok,false);assert.equal(h.data.status,'paused');assert.equal(h.data.rows.length,1);
});
test('repeated content and missing pager become error instead of false completion',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1])},sender);
 const from={...sender,url:root+'?page=1'};await h.ctrl.handle({type:'HELLO'},from);
 const r=await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(2,[1])},from);assert.equal(r.state.status,'error');assert.equal(Object.keys(r.state.pages).length,1);
});
test('browser restart requires resume and scope change stops',async()=>{
 const h=setup();await start(h);const old=structuredClone(h.data);old.browserSession='old';const again=setup(old);assert.equal((await again.ctrl.handle({type:'STATUS'})).state.status,'paused');
 await h.ctrl.handle({type:'TAB_URL',tabId:7,url:'https://shopee.vn/Test-cat.9999'});assert.equal(h.data.status,'paused');
});
module.exports={setup,start,claim,scan,sender,root};
test('controller rejects a subset of previous-page IDs as incomplete transition evidence',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1,2],2)},sender);
 const from={...sender,url:root+'?page=1'};await h.ctrl.handle({type:'HELLO'},from);
 const r=await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(2,[1],2)},from);assert.notEqual(r.state?.status,'completed');assert.equal(Object.keys(h.data.pages).length,1);
});
test('saving a page navigates the Chrome tab directly to the validated checkpoint',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);
 await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1])},sender);
 assert.equal(h.nav.at(-1),root+'?page=1');assert.equal(h.nav.length,2);assert.equal(h.data.rows.length,1);
});
test('navigation failure is retained in logs with error level and destination page',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);h.deps.navigate=async()=>{throw Error('Tab cannot be edited');};
 const r=await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1])},sender);
 assert.equal(r.state.status,'error');const log=r.state.logs.find(x=>x.code==='NAVIGATION_FAILED');assert.equal(log.level,'error');assert.equal(log.page,2);assert.match(log.message,/Tab cannot be edited/);assert.equal(r.state.rows.length,1);
});
test('missing page evidence is a warning log and logs are capped',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);
 const r=await h.ctrl.handle({type:'ERROR',runId:s.runId,error:'Chưa tải đủ',code:'PAGE_TIMEOUT',level:'warn',details:{missing:3,token:'SECRET'}},sender);
 assert.equal(r.state.logs.at(-1).level,'warn');assert.equal(r.state.logs.at(-1).details.missing,3);assert.ok(!JSON.stringify(r.state.logs).includes('SECRET'));
 h.data.logs=Array.from({length:350},()=>({level:'warn',code:'OLD'}));await h.ctrl.handle({type:'RESUME',tabId:7});assert.ok(h.data.logs.length<=300);
});
test('stalled navigation becomes actionable error when no new document acknowledges it',async()=>{
 const h=setup();let clock=1000;h.deps.now=()=>clock;const s=await start(h);await claim(h,s);
 await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1])},sender);clock+=46000;
 const r=await h.ctrl.handle({type:'STATUS'});assert.equal(r.state.status,'error');assert.equal(r.state.logs.at(-1).code,'NAVIGATION_TIMEOUT');assert.equal(r.state.rows.length,1);
});
test('new document claims page 2 and late errors from the retired document are ignored',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);
 await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1],2)},sender);
 const oldError={type:'ERROR',runId:s.runId,error:'The message port closed'};
 assert.equal((await h.ctrl.handle(oldError,sender)).ignored,true);
 const next={...sender,url:root+'?page=1',documentId:'doc2'};
 const hello=await h.ctrl.handle({type:'HELLO'},next);
 assert.equal(hello.state.owner,'doc2');assert.equal(hello.state.navigationStartedAt,null);
 assert.equal((await h.ctrl.handle(oldError,sender)).ignored,true);
 assert.equal((await h.ctrl.handle({type:'HELLO'},sender)).state,null);
 const r=await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(2,[2],2)},next);
 assert.equal(r.state.status,'completed');assert.equal(r.state.rows.length,2);
 assert.equal(r.state.logs.some(x=>x.code==='CONTENT_ERROR'),false);
});
test('Stop while checking destination tab prevents the Chrome navigation call',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);let release;
 h.deps.getTab=()=>new Promise(r=>release=()=>r({id:7,url:root}));
 const page=h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[1])},sender);
 while(!release)await new Promise(r=>setImmediate(r));
 const stop=h.ctrl.handle({type:'STOP'});release();await page;await stop;
 assert.equal(h.nav.length,1);assert.equal(h.data.status,'paused');assert.equal(h.data.expectedPage,1);
});
const second='https://shopee.vn/Beauty-cat.11036279';
const batch=[{name:'Computer & Accessories',url:root},{name:'Beauty',url:second}];
test('two categories complete sequentially with shared products retained in each group',async()=>{
 const h=setup();h.url('https://shopee.vn/');let r=await h.ctrl.handle({type:'START',tabId:7,categories:batch});assert.equal(r.ok,true);const oldRun=r.state.runId;await claim(h,r.state);
 r=await h.ctrl.handle({type:'PAGE',runId:oldRun,scan:scan(1,[1],1)},sender);
 assert.equal(r.state.status,'running');assert.equal(r.state.categoryIndex,1);assert.equal(r.state.rows.length,0);assert.equal(h.nav.at(-1),second+'?page=0');assert.notEqual(r.state.runId,oldRun);
 await h.ctrl.handle({type:'TAB_URL',tabId:7,url:second+'?page=0'});assert.equal(h.data.status,'running');
 assert.equal((await h.ctrl.handle({type:'ERROR',runId:oldRun,error:'Old page closed'},sender)).ignored,true);
 const from={...sender,url:second+'?page=0',documentId:'doc2'};await h.ctrl.handle({type:'HELLO'},from);
 r=await h.ctrl.handle({type:'PAGE',runId:r.state.runId,scan:scan(1,[1],1)},from);
 assert.equal(r.state.status,'completed');assert.equal(r.state.categories[0].rows.length,1);assert.equal(r.state.rows.length,1);assert.equal(r.state.categories[0].rows[0].source_url,root+'?page=0');assert.equal(r.state.rows[0].source_url,second+'?page=0');
 assert.equal(r.state.logs.find(x=>x.code==='CATEGORY_COMPLETED').category,'Computer & Accessories');
});
test('legacy session resumes without dropping products or saved page checkpoint',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);await h.ctrl.handle({type:'PAGE',runId:s.runId,scan:scan(1,[7])},sender);await h.ctrl.handle({type:'STOP'});
 const legacy=structuredClone(h.data);delete legacy.categories;delete legacy.categoryIndex;
 const migrated=setup(legacy);const r=await migrated.ctrl.handle({type:'RESUME',tabId:7});assert.equal(r.ok,true);assert.equal(r.state.categories.length,1);assert.equal(r.state.expectedPage,1);assert.equal(r.state.rows[0].item_id,'7');assert.equal(migrated.nav.at(-1),root+'?page=1');
});
test('Stop at a category boundary retains archive and resumes the pending category',async()=>{
 const h=setup();h.url(root);const r=await h.ctrl.handle({type:'START',tabId:7,categories:batch});await claim(h,r.state);const write=h.deps.write;let release;
 h.deps.write=async s=>{if(s.categoryIndex===1&&s.status==='running')await new Promise(r=>release=r);await write(s);};
 const page=h.ctrl.handle({type:'PAGE',runId:r.state.runId,scan:scan(1,[1],1)},sender);
 for(let i=0;i<20&&!release;i++)await new Promise(r=>setImmediate(r));assert.ok(release,'second category checkpoint must be saved');
 const stop=h.ctrl.handle({type:'STOP'});release();await page;await stop;h.deps.write=write;
 assert.equal(h.nav.length,1);assert.equal(h.data.categories[0].rows.length,1);assert.equal(h.data.status,'paused');
 const resumed=await h.ctrl.handle({type:'RESUME',tabId:7});assert.equal(resumed.state.categoryIndex,1);assert.equal(h.nav.at(-1),second+'?page=0');
});
test('failed boundary save cannot navigate to the next category',async()=>{
 const h=setup();h.url(root);const r=await h.ctrl.handle({type:'START',tabId:7,categories:batch});await claim(h,r.state);await h.ctrl.handle({type:'PROGRESS',runId:r.state.runId,scan:scan(1,[1],1)},sender);h.fail(true);
 const res=await h.ctrl.handle({type:'PAGE',runId:r.state.runId,scan:scan(1,[1],1)},sender);assert.equal(res.ok,false);assert.equal(h.nav.length,1);assert.equal(h.data.categoryIndex,0);assert.equal(h.data.rows.length,1);
});
