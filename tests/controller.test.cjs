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
test('P0-1: cold restart STOP recovers persisted tabId to send SC_CANCEL and clears volatileError',async()=>{
 const h=setup();const s=await start(h);await claim(h,s);
 const persisted=structuredClone(h.data);
 const cold=setup(persisted);
 cold.deps.readLiveTab=async()=>7;
 const stopRes=await cold.ctrl.handle({type:'STOP'});
 assert.equal(stopRes.state.status,'paused');
 assert.ok(cold.cancel.includes(7),'expected SC_CANCEL sent to recovered tabId');

 // Also verify recovery directly from persisted meta when readLiveTab returns null
 const coldNoSession=setup(structuredClone(persisted));
 coldNoSession.deps.readLiveTab=async()=>null;
 await coldNoSession.ctrl.handle({type:'STOP'});
 assert.ok(coldNoSession.cancel.includes(7),'expected SC_CANCEL recovered from persisted state.tabId');

 // Verify volatileError is cleared after fallback persistence succeeds and after STOP
 const hErr=setup();const sErr=await start(hErr);await claim(hErr,sErr);
 let writes=0;const origWrite=hErr.deps.write;
 hErr.deps.write=async st=>{writes++;if(writes===1)throw Error('transient disk error');return origWrite(st);};
 const failed=await hErr.ctrl.handle({type:'PROGRESS',runId:sErr.runId,scan:scan(1,[1])},sender);
 assert.equal(failed.ok,false);
 assert.equal(hErr.data.status,'error');
 const st=await hErr.ctrl.handle({type:'STATUS'});
 assert.equal(st.state.status,'error');
 assert.match(st.state.logs.at(-1).code,/STORAGE_FAILED/);
 // Now ensure STOP clears volatileError even if fallback write had failed
 const hErr2=setup();const sErr2=await start(hErr2);await claim(hErr2,sErr2);
 hErr2.fail(true);
 await hErr2.ctrl.handle({type:'PROGRESS',runId:sErr2.runId,scan:scan(1,[1])},sender);
 hErr2.fail(false);
 await hErr2.ctrl.handle({type:'STOP'});
 const afterStop=await hErr2.ctrl.handle({type:'STATUS'});
 assert.equal(afterStop.state.status,'paused');
});
test('P0-2: TAB_URL strips Shopee tracking params and reports login/captcha as VERIFICATION_REQUIRED',async()=>{
 const h=setup();await start(h);
 await h.ctrl.handle({type:'TAB_URL',tabId:7,url:root+'?page=0&sp_atk=abc&xptdk=def&is_from_login=true&utm_source=ig'});
 assert.equal(h.data.status,'running');

 await h.ctrl.handle({type:'TAB_URL',tabId:7,url:'https://shopee.vn/buyer/login?next='+encodeURIComponent(root)});
 assert.equal(h.data.status,'error');
 assert.equal(h.data.logs.at(-1).code,'VERIFICATION_REQUIRED');

 const h2=setup();await start(h2);
 await h2.ctrl.handle({type:'TAB_URL',tabId:7,url:'https://shopee.vn/verify/captcha?foo=1'});
 assert.equal(h2.data.status,'error');
 assert.equal(h2.data.logs.at(-1).code,'VERIFICATION_REQUIRED');
});
test('P0-3 & P0-4: sharded storage isolates archived category rows and chrome.alarms watchdog fires NAVIGATION_TIMEOUT',async()=>{
 let meta=null,clock=1000,tabUrl=root;
 const shards=new Map(),reads=[],writes=[],alarms=[],cleared=[],wakes=[],nav=[];
 const ctrl=C.create({
  now:()=>clock,
  readMeta:async()=>structuredClone(meta),
  writeMeta:async s=>{meta=structuredClone(s);},
  readRows:async i=>{reads.push(i);return structuredClone(shards.get(i)||{rows:[],pages:{}});},
  writeRows:async(i,rows,pages)=>{writes.push(i);shards.set(i,structuredClone({rows,pages}));},
  clearRows:async n=>{for(let i=0;i<n;i++)shards.delete(i);},
  readAllGroups:async m=>m.categories.map((c,i)=>({name:c.name,url:c.url,status:i===m.categoryIndex?m.status:c.status,rows:(shards.get(i)?.rows)||[],pagesDone:Object.keys(shards.get(i)?.pages||{}).length,total:i===m.categoryIndex?m.total:c.total})),
  setNavAlarm:async ms=>{alarms.push(ms);},
  clearNavAlarm:async()=>{cleared.push(clock);},
  wake:async id=>{wakes.push(id);},
  sessionId:async()=>'browser1',uuid:(()=>{let n=0;return()=>'r'+(++n);})(),
  getTab:async()=>({id:7,url:tabUrl}),
  navigate:async(id,url)=>{nav.push(url);tabUrl=url;},
  cancel:async()=>{}
 });
 const r1=await ctrl.handle({type:'START',tabId:7,categories:batch});
 assert.equal(r1.ok,true);
 assert.equal(alarms.length,1);
 assert.equal(wakes.length,1);
 assert.equal(meta.rows,undefined);

 // STATUS must never read row shards
 reads.length=0;
 const st=await ctrl.handle({type:'STATUS'});
 assert.equal(reads.length,0);
 assert.equal(st.state.status,'running');

 // HELLO connects and clears alarm
 const hello=await ctrl.handle({type:'HELLO'},sender);
 assert.equal(hello.active,true);
 assert.equal(cleared.length,1);

 // Complete category 0 -> archives to shard 0 and advances to category 1
 const p1=await ctrl.handle({type:'PAGE',runId:r1.state.runId,scan:scan(1,[1],1)},sender);
 assert.equal(p1.state.categoryIndex,1);
 assert.equal(alarms.length,2);
 assert.deepEqual(writes,[0]);

 // Category 1 PROGRESS/PAGE must NEVER read or write shard 0
 reads.length=0;writes.length=0;
 const from2={...sender,url:second+'?page=0',documentId:'doc2'};
 await ctrl.handle({type:'HELLO'},from2);
 await ctrl.handle({type:'PAGE',runId:p1.state.runId,scan:scan(1,[2],1)},from2);
 assert.ok(!reads.includes(0),'archived shard 0 must not be read during category 1');
 assert.ok(!writes.includes(0),'archived shard 0 must not be rewritten during category 1');
 assert.equal(meta.status,'completed');

 // EXPORT reads all shards
 const exp=await ctrl.handle({type:'EXPORT'});
 assert.equal(exp.state.groups.length,2);
 assert.equal(exp.state.groups[0].rows[0].item_id,'1');
 assert.equal(exp.state.groups[1].rows[0].item_id,'2');

 // Alarm timeout check triggers NAVIGATION_TIMEOUT when popup is closed
 const r2=await ctrl.handle({type:'START',tabId:7,replace:true,categories:[batch[0]]});
 assert.equal(r2.state.status,'running');
 clock+=46000;
 const timeout=await ctrl.handle({type:'NAV_TIMEOUT_CHECK'});
 assert.equal(timeout.state.status,'error');
 assert.equal(timeout.state.logs.at(-1).code,'NAVIGATION_TIMEOUT');
});
