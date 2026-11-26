const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {JSDOM}=require('jsdom');
const pause=()=>new Promise(r=>setImmediate(r));
async function ui(){assert.ok(fs.existsSync('extension/popup.html'),'popup must exist');const dom=new JSDOM(fs.readFileSync('extension/popup.html','utf8'),{runScripts:'outside-only',url:'https://extension.test/popup.html'});const w=dom.window;const calls=[];w.confirm=()=>true;w.chrome={tabs:{query:async()=>[{id:7,url:'https://shopee.vn/Test-cat.1'}]},runtime:{sendMessage:async m=>{calls.push(m);return {ok:true,state:m.type==='START'?{status:'running',count:2,pagesDone:0,total:5,expectedPage:0,preview:[],note:'Đang quét'}:null};}}};for(const file of ['policy.js','categories.js','popup.js'])w.eval(fs.readFileSync('extension/'+file,'utf8'));await pause();return {dom,w,calls};}
test('popup starts a run on active tab and enables Stop while running',async()=>{const h=await ui();try{h.w.document.getElementById('start').click();await pause();assert.ok(h.calls.some(c=>c.type==='START'&&c.tabId===7));assert.equal(h.w.document.getElementById('stop').disabled,false);h.w.document.getElementById('stop').click();await pause();assert.ok(h.calls.some(c=>c.type==='STOP'));}finally{h.dom.window.close();}});
test('popup renders page content as text, never HTML',async()=>{const h=await ui();try{h.w.chrome.runtime.sendMessage=async()=>({ok:true,state:{status:'paused',count:1,preview:[{name:'<img src=x onerror=alert(1)>',price_vnd:0}],pagesDone:1,expectedPage:1,total:5}});h.w.document.getElementById('refresh').click();await pause();assert.equal(h.w.document.querySelector('#preview img'),null);assert.ok(h.w.document.getElementById('preview').textContent.includes('<img'));}finally{h.dom.window.close();}});
test('Log tab defaults to warnings/errors, supports all events and displays safe details',async()=>{
 const h=await ui();try{
  h.w.chrome.runtime.sendMessage=async()=>({ok:true,state:{status:'error',count:60,pagesDone:1,expectedPage:1,total:4,logs:[{time:'2026-10-24T02:50:00Z',level:'info',code:'PAGE_SAVED',page:1,message:'Đã lưu 60 sản phẩm',details:{}},{time:'2026-10-24T02:51:00Z',level:'warn',code:'PAGE_TIMEOUT',page:2,message:'<img src=x> Chưa tải đủ',details:{missing:3}},{time:'2026-10-24T02:52:00Z',level:'error',code:'NAVIGATION_FAILED',page:2,message:'Không chuyển được trang',details:{}}]}});
  h.w.document.getElementById('refresh').click();await pause();
  const tab=h.w.document.getElementById('tab-log');assert.ok(tab,'Log tab exists');tab.click();
  assert.equal(h.w.document.getElementById('log-panel').hidden,false);assert.equal(h.w.document.getElementById('crawl-panel').hidden,true);
  assert.equal(h.w.document.querySelectorAll('#log-list li').length,2);assert.equal(h.w.document.querySelector('#log-list img'),null);assert.ok(h.w.document.getElementById('log-list').textContent.includes('PAGE_TIMEOUT'));
  const filter=h.w.document.getElementById('log-filter');filter.value='all';filter.dispatchEvent(new h.w.Event('change'));assert.equal(h.w.document.querySelectorAll('#log-list li').length,3);
  assert.equal(h.w.document.getElementById('log-download').disabled,false);
 }finally{h.dom.window.close();}
});

test('popup selects presets and pasted URLs in a single validated queue',async()=>{
 const h=await ui();try{
  const boxes=h.w.document.querySelectorAll('#category-options input');assert.equal(boxes.length,27);
  boxes[0].checked=true;boxes[1].checked=true;
  h.w.document.getElementById('category-urls').value='https://shopee.vn/Beauty-cat.11036279\nhttps://shopee.vn/Men-Clothes-cat.11035567?page=2';
  h.w.document.getElementById('start').click();await pause();
  const call=h.calls.find(x=>x.type==='START');assert.equal(call.categories.length,3);assert.equal(call.categories[0].name,'Men Clothes');assert.equal(call.categories[2].name,'Beauty');
  assert.equal(h.w.document.getElementById('category-picker').disabled,true);
 }finally{h.dom.window.close();}
});
test('popup rejects an invalid pasted URL instead of silently running a partial selection',async()=>{
 const h=await ui();try{
  const input=h.w.document.getElementById('category-urls');assert.ok(input);input.value='https://shopee.vn/Beauty-cat.11036279\nhttps://example.com';
  h.w.document.getElementById('start').click();await pause();assert.ok(!h.calls.some(x=>x.type==='START'));assert.equal(h.w.document.getElementById('error').hidden,false);
 }finally{h.dom.window.close();}
});
