const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');

const P=require('../extension/policy.js');
const A=require('../extension/adapter.js');
const E=require('../extension/export.js');

function unzipStore(data){
 const b=Buffer.from(data),files={};let p=0;
 while(b.readUInt32LE(p)===0x04034b50){
  const n=b.readUInt16LE(p+26),e=b.readUInt16LE(p+28),size=b.readUInt32LE(p+18);
  const name=b.subarray(p+30,p+30+n).toString('utf8');
  files[name]=b.subarray(p+30+n+e,p+30+n+e+size).toString('utf8');
  p+=30+n+e+size;
 }
 return files;
}

// Lightweight zero-dep fake DOM node helper for testing SCAdapter without jsdom
function el(tag,attrs={},children=[],text=''){
 const node={
  tagName:tag.toUpperCase(),
  attrs:{...attrs},
  children:[],
  parentElement:null,
  get className(){return this.attrs.class||'';},
  get alt(){return this.attrs.alt||'';},
  get textContent(){return text||this.children.map(c=>c.textContent).join('');},
  classList:{contains:cls=>(attrs.class||'').split(/\s+/).includes(cls)},
  getAttribute:k=>Object.hasOwn(node.attrs,k)?node.attrs[k]:null,
  hasAttribute:k=>Object.hasOwn(node.attrs,k),
  get nextElementSibling(){
   if(!this.parentElement)return null;
   const i=this.parentElement.children.indexOf(this);
   return i>=0?this.parentElement.children[i+1]||null:null;
  },
  cloneNode(){
   const copy=el(tag,{...node.attrs},[],text);
   copy.children=node.children.map(c=>{const cc=c.cloneNode(true);cc.parentElement=copy;return cc;});
   return copy;
  },
  remove(){
   if(!this.parentElement)return;
   const idx=this.parentElement.children.indexOf(this);
   if(idx>=0)this.parentElement.children.splice(idx,1);
   this.parentElement=null;
  },
  matches(sel){
   return sel.split(',').some(part=>{
    const s=part.trim();
    if(!s)return false;
    if(s.startsWith('.'))return this.classList.contains(s.slice(1));
    if(s==='a[href]')return this.tagName==='A'&&this.hasAttribute('href');
    if(s==='img[alt]')return this.tagName==='IMG'&&this.hasAttribute('alt');
    if(s==='div'||s==='span'||s==='button'||s==='a'||s==='del'||s==='s')return this.tagName===s.toUpperCase();
    const mEq=s.match(/^\[([a-zA-Z0-9_-]+)="([^"]+)"\]$/);
    if(mEq)return this.getAttribute(mEq[1])===mEq[2];
    const mPre=s.match(/^\[([a-zA-Z0-9_-]+)\^="([^"]+)"\]$/);
    if(mPre)return (this.getAttribute(mPre[1])||'').startsWith(mPre[2]);
    const mSub=s.match(/^\[([a-zA-Z0-9_-]+)\*="([^"]+)"(?:\s+i)?\]$/);
    if(mSub)return (this.getAttribute(mSub[1])||'').toLowerCase().includes(mSub[2].toLowerCase());
    return false;
   });
  },
  querySelectorAll(sel){
   const out=[];
   const walk=n=>{for(const c of n.children){if(c.matches(sel))out.push(c);walk(c);}};
   walk(this);
   return out;
  },
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
 };
 for(const c of children){c.parentElement=node;node.children.push(c);}
 return node;
}

test('P0-2: SCPolicy strips Shopee tracking params and detects verification URLs',()=>{
 const base='https://shopee.vn/Men-Clothes-cat.11035567';
 assert.equal(
  P.scope(base+'?sortBy=sales&sp_atk=123&xptdk=456&is_from_login=true&utm_source=fb&utm_campaign=x'),
  P.scope(base+'?sortBy=sales')
 );
 assert.equal(
  P.firstUrl(base+'?page=3&sortBy=sales&sp_atk=999&utm_medium=cpc'),
  base+'?sortBy=sales&page=0'
 );
 assert.equal(P.isVerificationUrl('https://shopee.vn/buyer/login?next=abc'),true);
 assert.equal(P.isVerificationUrl('https://shopee.vn/verify/captcha'),true);
 assert.equal(P.isVerificationUrl('https://www.shopee.vn/verify/traffic'),true);
 assert.equal(P.isVerificationUrl(base),false);
 assert.equal(P.isVerificationUrl('https://evil.test/buyer/login'),false);
});

test('P0-7: SCPolicy.mergeRows updates sold_text/sold_number/sold_kind atomically',()=>{
 const old={shop_id:'1',item_id:'2',sold_text:'8 sold',sold_number:8,sold_kind:'exact'};
 const updated=P.mergeRows([old],[{shop_id:'1',item_id:'2',sold_text:'Mới mở bán',sold_number:null,sold_kind:''}])[0];
 assert.equal(updated.sold_text,'Mới mở bán');
 assert.equal(updated.sold_number,null);
 assert.equal(updated.sold_kind,'');

 const missing=P.mergeRows([old],[{shop_id:'1',item_id:'2',sold_text:'',sold_number:null,sold_kind:''}])[0];
 assert.equal(missing.sold_number,8);
 assert.equal(missing.sold_kind,'exact');
});

test('P0-5: SCAdapter.sold and SCAdapter.price handle Vietnamese monthly/tr suffixes, float rounding, and em-dash',()=>{
 assert.deepEqual(A.sold('Đã bán 1,2k/tháng'),{sold_number:1200,sold_kind:'approximate'});
 assert.deepEqual(A.sold('10k+ sold/month'),{sold_number:10000,sold_kind:'at_least'});
 assert.deepEqual(A.sold('Đã bán 1,5tr+'),{sold_number:1500000,sold_kind:'at_least'});
 assert.deepEqual(A.sold('0,29k sold'),{sold_number:290,sold_kind:'approximate'});
 assert.deepEqual(A.price('₫10.000 — ₫25.000'),{price_vnd:null,price_min:10000,price_max:25000});
});

test('P0-5: SCAdapter.scan handles regular non-promo prices, badge icons, sold-in-title trap, and button pager fallback',()=>{
 const card=el('div',{class:'shopee-search-item-result__item'},[
  el('a',{href:'/Ao-Thun-i.55.99'},[
   el('img',{alt:'Mall',src:'https://down-vn.img.susercontent.com/mall-icon.png'}),
   el('img',{alt:'Freeship Xtra',src:'https://down-vn.img.susercontent.com/fs.png'}),
   el('img',{alt:'Áo thun cotton Sold Out Edition',src:'https://down-vn.img.susercontent.com/real-product.jpg'}),
   el('div',{class:'line-clamp-2'},[],'Áo thun cotton Sold Out Edition'),
   el('span',{},[],'Giảm ₫5k'),
   el('del',{},[],'₫250.000'),
   el('span',{},[],'₫149.000')
  ])
 ]);
 const bottomPager=el('div',{class:'shopee-page-controller'},[
  el('button',{class:'shopee-button-solid--primary','aria-current':'page'},[],'1'),
  el('button',{},[],'2'),
  el('button',{},[],'3'),
  el('button',{class:'shopee-icon-button--right','aria-label':'Next'},[],'>')
 ]);
 const section=el('section',{class:'shopee-search-item-result'},[card,bottomPager]);
 const doc=el('div',{},[section]);
 const url='https://shopee.vn/Men-Clothes-cat.11035567?sortBy=pop';
 const res=A.scan(doc,url);

 assert.equal(res.missing,0);
 assert.equal(res.rows.length,1);
 assert.equal(res.rows[0].name,'Áo thun cotton Sold Out Edition');
 assert.equal(res.rows[0].image_url,'https://down-vn.img.susercontent.com/real-product.jpg');
 assert.equal(res.rows[0].price_vnd,149000);
 assert.equal(res.rows[0].sold_text,'');
 assert.equal(res.rows[0].sold_number,null);
 assert.equal(res.page,1);
 assert.equal(res.total,3);
 assert.equal(res.atEnd,false);
 assert.equal(res.nextUrl,'https://shopee.vn/Men-Clothes-cat.11035567?sortBy=pop&page=1');
});

test('P0-7: SCExport hardens xml() with toWellFormed/_xHHHH_ escaping and sheetNames() trims around quotes',()=>{
 // Lone surrogate + literal Excel escape sequence
 const lone='Hi \uD800 _x000D_ & <ok>';
 const escaped=E.xml(lone);
 assert.ok(!escaped.includes('\uD800'));
 assert.ok(escaped.includes('\uFFFD'));
 assert.ok(escaped.includes('_x005F_x000D_'));
 assert.ok(escaped.includes('&amp; &lt;ok&gt;'));

 // sheetNames trims whitespace BEFORE and AFTER stripping leading/trailing quotes
 const names=E.sheetNames([{name:" 'Test' "},{name:" ' ' "},{name:"  A'B  "},{name:" 'Test' "}]);
 assert.deepEqual(names,['Test','Danh mục',"A'B",'Test (2)']);

 // Serialized XLSX worksheet preserves escaped _x000D_ and well-formed XML
 const bytes=E.xlsxGroups([{name:" 'Shopee' ",rows:[{shop_id:'1',item_id:'2',name:lone,price_vnd:0}]}]);
 const files=unzipStore(bytes);
 assert.ok(files['xl/workbook.xml'].includes('name="Shopee"'));
 assert.ok(files['xl/worksheets/sheet1.xml'].includes('_x005F_x000D_'));
 assert.ok(!files['xl/worksheets/sheet1.xml'].includes('\uD800'));

 // 32,767 limit checked after _xHHHH_ expansion
 assert.throws(()=>E.xlsx([{shop_id:'1',item_id:'2',name:'_x000D_'.repeat(3000)}]),/32\.767/);
});

test('P0-1, P0-3, P0-4: background.js migrates legacy crawl to shards, triggers alarm timeout, and recovers cold-restart activeTab',async()=>{
 const store={
  crawl:{
   sourceUrl:'https://shopee.vn/Men-Clothes-cat.11035567?page=0',
   scope:'-cat.11035567?',
   status:'paused',
   expectedPage:1,
   checkpointUrl:'https://shopee.vn/Men-Clothes-cat.11035567?page=1',
   rows:[{shop_id:'1',item_id:'100',name:'Legacy Item',price_vnd:50000}],
   pages:{0:'1:100'},
   total:3,
   tabId:9,
   logs:[]
  }
 };
 const session={browserSession:'sess-1',activeTab:9};
 let onMessage,onAlarm;
 const alarmsCreated=[],alarmsCleared=[],tabMessages=[];
 function bootBackground(nowRef){
  const chrome={
   runtime:{id:'ext',onMessage:{addListener:fn=>onMessage=fn}},
   storage:{
    local:{
     get:async k=>({[k]:structuredClone(store[k])}),
     set:async obj=>Object.assign(store,structuredClone(obj)),
     remove:async ks=>{for(const k of [].concat(ks))delete store[k];}
    },
    session:{
     get:async k=>({[k]:session[k]}),
     set:async obj=>Object.assign(session,obj)
    }
   },
   tabs:{
    get:async id=>({id,url:'https://shopee.vn/Men-Clothes-cat.11035567?page=1'}),
    update:async()=>{},
    sendMessage:async(id,m)=>{tabMessages.push({id,m});},
    onRemoved:{addListener:()=>{}},
    onUpdated:{addListener:()=>{}}
   },
   alarms:{
    create:async(name,info)=>{alarmsCreated.push({name,info});},
    clear:async name=>{alarmsCleared.push(name);},
    onAlarm:{addListener:fn=>onAlarm=fn}
   }
  };
  const DateProxy=class extends Date{static now(){return nowRef.now;}};
  const ctx=vm.createContext({chrome,URL,Date:DateProxy,crypto:{randomUUID}});
  ctx.importScripts=(...files)=>files.forEach(f=>vm.runInContext(fs.readFileSync('extension/'+f,'utf8'),ctx));
  vm.runInContext(fs.readFileSync('extension/background.js','utf8'),ctx);
 }
 const clock={now:10000};
 bootBackground(clock);
 const send=(m,sender={id:'ext'})=>new Promise(r=>onMessage({channel:'SC',...m},sender,r));

 // Legacy 'crawl' migrates cleanly to 'crawl:meta' + 'crawl:rows:0'
 const status=await send({type:'STATUS'});
 assert.equal(status.ok,true);
 assert.equal(status.state.count,1);
 assert.equal(store.crawl,undefined);
 assert.ok(store['crawl:meta']);
 assert.equal(store['crawl:meta'].rows,undefined);
 assert.equal(store['crawl:rows:0'].rows.length,1);

 // Resume schedules alarm watchdog
 const res=await send({type:'RESUME',tabId:9});
 assert.equal(res.state.status,'running');
 assert.equal(alarmsCreated.length,1);
 assert.equal(alarmsCreated[0].name,'sc-nav-timeout');

 // Cold restart SW -> STOP recovers activeTab from chrome.storage.session and cancels tab 9
 tabMessages.length=0;
 bootBackground(clock);
 const stopRes=await send({type:'STOP'});
 assert.equal(stopRes.state.status,'paused');
 assert.ok(tabMessages.some(x=>x.id===9&&x.m.type==='SC_CANCEL'));

 // Resume again and fire alarm after 46s -> NAVIGATION_TIMEOUT without popup STATUS poll
 await send({type:'RESUME',tabId:9});
 clock.now+=46000;
 await onAlarm({name:'sc-nav-timeout'});
 assert.equal(store['crawl:meta'].status,'error');
 assert.equal(store['crawl:meta'].logs.at(-1).code,'NAVIGATION_TIMEOUT');
});

test('P0-3 & P0-6: content.js does not poll idle tabs and survives transient SW wakeup errors until invalidated',async()=>{
 let onMsg,timers=0,hellos=0,mode='idle';
 const ctx=vm.createContext({
  location:{href:'https://shopee.vn/'},
  document:{querySelectorAll:()=>[],documentElement:{scrollHeight:800}},
  window:{scrollTo:()=>{}},
  scrollY:0,innerHeight:800,
  addEventListener:()=>{},
  setTimeout:()=>{timers++;return timers;},
  clearTimeout:()=>{},
  chrome:{
   runtime:{
    onMessage:{addListener:fn=>onMsg=fn},
    sendMessage:async m=>{
     if(m.type==='HELLO'){
      hellos++;
      if(mode==='idle')return {ok:true,state:null,active:false};
      if(mode==='transient')throw Error('Could not establish connection. Receiving end does not exist.');
      if(mode==='invalidated')throw Error('Extension context invalidated.');
     }
     return {ok:true};
    }
   }
  }
 });
 vm.runInContext(fs.readFileSync('extension/policy.js','utf8'),ctx);
 vm.runInContext(fs.readFileSync('extension/content.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));

 // Idle tab sends exactly 1 HELLO and schedules 0 polling timers
 assert.equal(hellos,1);
 assert.equal(timers,0);

 // Transient error on wake does NOT permanently disconnect
 mode='transient';
 onMsg({type:'SC_WAKE'});
 await new Promise(r=>setImmediate(r));
 assert.equal(hellos,2);

 mode='idle';
 onMsg({type:'SC_WAKE'});
 await new Promise(r=>setImmediate(r));
 assert.equal(hellos,3,'expected content.js to stay alive after transient error');

 // Extension context invalidated permanently disconnects
 mode='invalidated';
 onMsg({type:'SC_WAKE'});
 await new Promise(r=>setImmediate(r));
 assert.equal(hellos,4);

 mode='idle';
 onMsg({type:'SC_WAKE'});
 await new Promise(r=>setImmediate(r));
 assert.equal(hellos,4,'expected permanent disconnect after Extension context invalidated');
});
