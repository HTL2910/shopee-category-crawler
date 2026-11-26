const {test}=require('node:test');const assert=require('node:assert/strict');
let R;try{R=require('../extension/runner.js');}catch{}
const root='https://shopee.vn/Test-cat.1';
function fake({late=0,old=false,missing=false,stopOnSave=false,saveFail=false}={}){
 let now=0,read=0,clicked=0,cancelled=false;const calls=[];
 const state={runId:'a',expectedPage:0,scope:'-cat.1?',previousSignature:old?'1:1':null};
 const io={now:()=>now,sleep:async ms=>{now+=ms;},cancelled:()=>cancelled,scan:()=>{read++;return {page:1,total:2,rows:[{shop_id:'1',item_id:'1'}],signature:'1:1',missing:missing?1:read<late?1:0,cardCount:2,nextUrl:root+'?page=1',atEnd:false};},href:()=>root+'?page=0',atBottom:()=>true,scroll:()=>{},blocked:()=>false,send:async m=>{calls.push(m.type);if(m.type==='PAGE'){if(stopOnSave)cancelled=true;return saveFail?{ok:false,error:'quota'}:{ok:true,action:{type:'next',url:root+'?page=1'},state:{...state,expectedPage:1}};}return {ok:true,state};},navigate:async()=>{clicked++;}};
 return {io,state,calls,get clicked(){return clicked;},get reads(){return read;}};
}
test('runner available',()=>assert.equal(typeof R?.runPage,'function'));
test('late loaded cards are awaited before committing and navigating',async()=>{const h=fake({late:6});await R.runPage(h.state,h.io);assert.ok(h.reads>=8);assert.equal(h.clicked,0);assert.equal(h.calls.filter(x=>x==='PAGE').length,1);});
test('stop during save prevents the pending next click',async()=>{const h=fake({stopOnSave:true});await R.runPage(h.state,h.io);assert.equal(h.clicked,0);});
test('failed persistence never advances page',async()=>{const h=fake({saveFail:true});await assert.rejects(R.runPage(h.state,h.io),/quota/);assert.equal(h.clicked,0);});
test('unchanged prior page times out rather than copying stale rows',async()=>{const h=fake({old:true});await assert.rejects(R.runPage(h.state,h.io),/trang mới/);assert.equal(h.calls.includes('PAGE'),false);assert.equal(h.clicked,0);});
test('unfilled placeholders retain partial progress then report incomplete',async()=>{const h=fake({missing:true});await assert.rejects(R.runPage(h.state,h.io),/chưa tải đủ/);assert.equal(h.clicked,0);assert.ok(h.calls.includes('PROGRESS'));});
test('unexpected category/filter change stops immediately',async()=>{const h=fake();h.io.href=()=>root+'?sortBy=price';await assert.rejects(R.runPage(h.state,h.io),/bộ lọc/);assert.equal(h.clicked,0);});
test('partial teardown of old page cannot be committed before new products arrive',async()=>{
 const h=fake();h.state.previousSignature='1:1|1:2';const read=h.io.scan,send=h.io.send;let committedAt=null,committed=null;
 h.io.scan=()=>{const s=read();if(h.io.now()>=12000){s.rows=[{shop_id:'1',item_id:'3'},{shop_id:'1',item_id:'4'}];s.signature='1:3|1:4';}return s;};
 h.io.send=async m=>{if(m.type==='PAGE'){committedAt=h.io.now();committed=m.scan.signature;}return send(m);};
 await R.runPage(h.state,h.io);assert.ok(committedAt>=12000,`committed stale page at ${committedAt}`);assert.equal(committed,'1:3|1:4');
});
test('matching page with only placeholders scrolls to load cards before applying transition timeout',async()=>{
 const h=fake();const original=h.io.scan;let scrolls=0,y=0;h.io.atBottom=()=>y>=800;h.io.scroll=top=>{if(top)y=0;else{scrolls++;y=Math.min(800,y+400);}};
 h.io.scan=()=>scrolls>=18?original():{page:1,total:2,rows:[],signature:'',missing:30,cardCount:30,nextUrl:root+'?page=1',atEnd:false};
 await R.runPage(h.state,h.io);
 assert.ok(h.io.now()>30000);assert.equal(h.calls.filter(x=>x==='PAGE').length,1);assert.ok(scrolls>=18);
});
test('permanent placeholders report product loading failure with no false page completion',async()=>{
 const h=fake();h.io.scan=()=>({page:1,total:2,rows:[],signature:'',missing:30,cardCount:30});
 await assert.rejects(R.runPage(h.state,h.io),e=>e.code==='PRODUCTS_NOT_READY'&&e.level==='warn'&&/đúng trang 1/.test(e.message));
 assert.ok(h.io.now()>=180000);assert.equal(h.calls.includes('PAGE'),false);assert.ok(h.calls.includes('PROGRESS'));
});
test('P0-6: transition timeout resets after placeholder warming so overlapping first card does not fail immediately',async()=>{
 const h=fake();h.state.previousSignature='1:1';
 h.io.scan=()=>{
  const t=h.io.now();
  if(t<40000)return {page:1,total:2,rows:[],signature:'',missing:30,cardCount:30,nextUrl:root+'?page=1',atEnd:false};
  if(t<46000)return {page:1,total:2,rows:[{shop_id:'1',item_id:'1'}],signature:'1:1',missing:29,cardCount:30,nextUrl:root+'?page=1',atEnd:false};
  return {page:1,total:2,rows:[{shop_id:'1',item_id:'2'}],signature:'1:2',missing:0,cardCount:1,nextUrl:root+'?page=1',atEnd:false};
 };
 await R.runPage(h.state,h.io);
 assert.equal(h.calls.filter(x=>x==='PAGE').length,1);
 assert.ok(h.io.now()>=46000);
});
test('P0-6: reaching bottom with missing cards cycles scroll back to top to hydrate upper cards',async()=>{
 const h=fake();let y=0,scrollTops=0,hydrated=false;
 h.io.atBottom=()=>y>=800;
 h.io.scroll=top=>{
  if(top){scrollTops++;y=0;if(scrollTops>=2)hydrated=true;}
  else y=Math.min(800,y+400);
 };
 h.io.scan=()=>({page:1,total:2,rows:[{shop_id:'1',item_id:'1'}],signature:'1:1',missing:hydrated?0:3,cardCount:4,nextUrl:root+'?page=1',atEnd:false});
 await R.runPage(h.state,h.io);
 assert.ok(scrollTops>=2,'expected scroll(true) recovery cycle back to top');
 assert.equal(h.calls.filter(x=>x==='PAGE').length,1);
});
