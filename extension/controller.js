(function(root,factory){const api=factory(typeof module==='object'?require('./policy.js'):root.SCPolicy,typeof module==='object'?require('./categories.js'):root.SCCategories);if(typeof module==='object')module.exports=api;else root.SCController=api;})(globalThis,(P,C)=>{
 'use strict';
 function create(deps){
  let queue=Promise.resolve(),epoch=0,liveTab=null,volatileError='',volatileLogs=[];
  const now=()=>deps.now?deps.now():Date.now();
  const safeMessage=v=>String(v||'').replace(/https?:\/\/\S+/g,'[URL]').slice(0,600);
  function log(s,level,code,message,details={}){
   const clean={};for(const k of ['page','expectedPage','actualPage','missing','cardCount','rows','pagesDone','attempt','phase','cardsWithoutLink','cardsWithoutName','cardsWithoutPrice'])if(['string','number','boolean'].includes(typeof details[k]))clean[k]=typeof details[k]==='string'?details[k].slice(0,80):details[k];
   const item={time:new Date(now()).toISOString(),level:['info','warn','error'].includes(level)?level:'error',code:String(code||'UNKNOWN').replace(/[^A-Z_0-9]/g,'').slice(0,60),message:safeMessage(message),page:details.page??s.expectedPage+1,category:s.categories?.[s.categoryIndex]?.name||C.nameOf(s.sourceUrl),details:clean};
   s.logs=[...(s.logs||[]),item].slice(-300);return s;
  }
  async function load(){
   let s=C.migrate(await deps.read());
   if(s?.status==='running'&&s.browserSession!==await deps.sessionId()){
    s={...s,status:'paused',note:'Chrome đã khởi động lại. Bấm Tiếp tục để quét tiếp.'};log(s,'warn','BROWSER_RESTART',s.note);await deps.write(s);
   }
   if(s?.status==='running'&&s.navigationStartedAt!=null&&now()-s.navigationStartedAt>45000){
    s={...s,status:'error',navigationStartedAt:null,note:'Không nhận được xác nhận trang mới sau 45 giây. Tiến độ đã lưu; bấm Tiếp tục để mở lại trang.'};log(s,'error','NAVIGATION_TIMEOUT',s.note);await deps.write(s);
   }
   if(s)liveTab=s.tabId;return s;
  }
  const result=s=>({ok:true,state:s});
  async function navigate(s,stamp){
   if(stamp!==epoch)return {ok:false,cancelled:true};
   try{
    const tab=await deps.getTab(s.tabId);
    if(stamp!==epoch)return {ok:false,cancelled:true};
    if(P.scope(tab.url)!==(s.navigationFromScope||s.scope)&&['navigating','category-loading'].includes(s.phase))throw Error('Tab đã đổi danh mục hoặc bộ lọc trước khi chuyển trang.');
    // Destination was validated by page policy and saved durably before this call.
    await deps.navigate(s.tabId,s.checkpointUrl);
    return result(s);
   }catch(e){
    s={...s,status:'error',navigationStartedAt:null,note:'Không mở được trang '+(s.expectedPage+1)+': '+safeMessage(e.message)};log(s,'error','NAVIGATION_FAILED',s.note);await deps.write(s);return result(s);
   }
  }
  async function process(m,from,stamp){
   let s=await load();
   if(m.type==='STATUS'||m.type==='EXPORT')return result(volatileError&&s?{...s,status:'error',note:volatileError,logs:[...(s.logs||[]),...volatileLogs].slice(-300)}:s);
   if(m.type==='START'||m.type==='RESUME'){
    if(m.type==='START'&&s&&C.groups(s).some(g=>g.rows.length)&&!m.replace)throw Error('Dữ liệu đang có sẽ bị xóa. Hãy xác nhận Quét mới.');
    if(m.type==='RESUME'&&(!s||s.status==='completed'))throw Error('Không có phiên đang dở để tiếp tục.');
    if(s?.status==='running')throw Error('Dừng phiên đang chạy trước.');
    const tab=await deps.getTab(m.tabId);if(!C.allowedTab(tab.url))throw Error('Mở một tab Shopee rồi thử lại.');
    const categories=m.type==='START'?C.normalize(m.categories||[tab.url]):s.categories;
    volatileError='';volatileLogs=[];const time=new Date(now()).toISOString();
    if(m.type==='START')s={categories,categoryIndex:0,runId:deps.uuid(),status:'running',phase:'loading',tabId:tab.id,browserSession:await deps.sessionId(),sourceUrl:categories[0].url,scope:categories[0].scope,expectedPage:0,checkpointUrl:categories[0].url,pages:{},rows:[],logs:[],previousSignature:null,total:null,missing:0,startedAt:time,owner:null,retired:[],navigationStartedAt:now(),note:'Đang mở trang 1…'};
    else s={...s,runId:deps.uuid(),status:'running',phase:'loading',tabId:tab.id,browserSession:await deps.sessionId(),owner:null,retired:[],navigationStartedAt:now(),note:'Đang trở lại trang '+(s.expectedPage+1)+'…'};
    log(s,'info',m.type==='START'?'RUN_STARTED':'RUN_RESUMED',s.note);
    await deps.write(s);liveTab=s.tabId;return navigate(s,stamp);
   }
   if(!s)return result(null);
   if(m.type==='STOP'||m.type==='TAB_CLOSED'||m.type==='TAB_URL'){
    if(m.type!=='STOP'&&m.tabId!==s.tabId)return result(s);
    if(m.type==='TAB_URL'&&(s.status!=='running'||P.scope(m.url)===s.scope))return result(s);
    if(s.status==='running'){
     s={...s,status:'paused',navigationStartedAt:null,note:m.type==='TAB_URL'?'Bạn đã đổi danh mục hoặc bộ lọc. Tiến độ được giữ lại.':'Đã dừng. Dữ liệu và tiến độ được giữ lại.'};
     log(s,m.type==='STOP'?'info':'warn',m.type==='STOP'?'USER_STOPPED':m.type==='TAB_URL'?'SCOPE_CHANGED':'TAB_CLOSED',s.note);await deps.write(s);
    }
    return result(s);
   }
   if(m.type==='UI_LOG'&&!from.tab){log(s,m.level,m.code,m.error);await deps.write(s);return result(s);}
   if(from?.tab?.id!==s.tabId||from.frameId!==0||from.documentLifecycle&&from.documentLifecycle!=='active')return {ok:false,ignored:true};
   if(m.type==='HELLO'){
    if(s.status!=='running'||volatileError||P.scope(from.url)!==s.scope||P.pageIndex(from.url)!==s.expectedPage)return result(null);
    const owner=from.documentId;if(!owner||s.retired.includes(owner))return {ok:false,ignored:true};
    if(s.owner!==owner||s.navigationStartedAt!=null){
     s={...s,retired:[...s.retired,...(s.owner&&s.owner!==owner?[s.owner]:[])].slice(-100),owner,phase:'reading',navigationStartedAt:null,navigationFromScope:null};log(s,'info','PAGE_CONNECTED','Đã kết nối trang '+(s.expectedPage+1)+'. Đang chờ danh sách sản phẩm.');await deps.write(s);
    }
    return result(s);
   }
   if(s.status!=='running'||volatileError||m.runId!==s.runId||s.owner!==from.documentId)return {ok:false,ignored:true};
   if(m.type==='ERROR'){
    // A successful full navigation can close the old message channel before its response.
    if(['navigating','category-loading'].includes(s.phase)&&(P.pageIndex(from.url)!==s.expectedPage||P.scope(from.url)!==s.scope))return {ok:false,ignored:true};
    s={...s,status:'error',navigationStartedAt:null,note:safeMessage(m.error||'Không đọc được trang.')};log(s,m.level||'error',m.code||'CONTENT_ERROR',s.note,m.details);await deps.write(s);return result(s);
   }
   if(!['PROGRESS','PAGE'].includes(m.type)||P.scope(from.url)!==s.scope||P.pageIndex(from.url)!==s.expectedPage)return {ok:false,ignored:true};
   const scan=m.scan;if(!scan||scan.page!==s.expectedPage+1||!Array.isArray(scan.rows)||scan.rows.length>1000)return {ok:false,ignored:true};
   if(scan.signature&&!P.fresh(scan.signature,s.previousSignature)){
    if(m.type==='PAGE'){s={...s,status:'error',note:'Danh sách sản phẩm lặp lại; chưa xác nhận được trang mới.'};log(s,'warn','STALE_PAGE',s.note);await deps.write(s);return result(s);}return {ok:false,ignored:true};
   }
   const rows=scan.rows.map(r=>({...r,source_url:s.sourceUrl,first_page:scan.page}));
   s={...s,rows:P.mergeRows(s.rows,rows),total:scan.total,missing:scan.missing,phase:'scanning',navigationStartedAt:null,note:`Đang quét trang ${scan.page}${scan.total?' / '+scan.total:''} · ${scan.rows.length} sản phẩm trên trang${scan.missing?' · '+scan.missing+' ô chưa đủ dữ liệu':''}.`};
   let action=null;
   if(m.type==='PAGE'){
    try{
     action=P.decide(s,scan);s.pages={...s.pages,[s.expectedPage]:scan.signature};s.previousSignature=scan.signature;
     log(s,'info','PAGE_SAVED','Đã lưu trang '+scan.page+'.',{page:scan.page,rows:scan.rows.length,pagesDone:Object.keys(s.pages).length});
     if(action.type==='complete'){
      const categories=[...s.categories];const current=categories[s.categoryIndex];
      log(s,'info','CATEGORY_COMPLETED','Hoàn tất '+current.name+'.',{rows:s.rows.length,pagesDone:Object.keys(s.pages).length});
      if(s.categoryIndex+1<categories.length){
       categories[s.categoryIndex]={...current,status:'completed',rows:s.rows,pages:s.pages,total:s.total};
       const index=s.categoryIndex+1,next=categories[index],oldScope=s.scope;
       s={...s,categories,categoryIndex:index,runId:deps.uuid(),sourceUrl:next.url,scope:next.scope,checkpointUrl:next.url,expectedPage:0,rows:[],pages:{},previousSignature:null,total:null,missing:0,owner:null,retired:[],phase:'category-loading',navigationFromScope:oldScope,navigationStartedAt:now(),note:'Đang mở danh mục '+next.name+' ('+(index+1)+'/'+categories.length+')…'};
       action={type:'next',url:next.url};log(s,'info','CATEGORY_STARTED',s.note);
      }else{
       categories[s.categoryIndex]={...current,status:'completed'};s.categories=categories;s.status='completed';s.phase='done';
       s.note=`Hoàn tất ${categories.length} danh mục · ${C.groups(s).reduce((n,g)=>n+g.rows.length,0)} sản phẩm theo danh mục.`;log(s,'info','RUN_COMPLETED',s.note);
      }
     }
     else{s.expectedPage++;s.checkpointUrl=action.url;s.phase='navigating';s.navigationStartedAt=now();s.note=`Đã lưu trang ${scan.page}. Đang mở trang ${scan.page+1} qua Chrome…`;log(s,'info','NAVIGATION_REQUESTED',s.note);}
    }catch(e){s.status='error';s.note=e.message;log(s,'warn','PAGE_VALIDATION_FAILED',s.note);}
   }
   await deps.write(s);if(stamp!==epoch)return {ok:false,cancelled:true};
   if(action?.type==='next'&&s.status==='running')return {...await navigate(s,stamp),action};
   return {...result(s),action};
  }
  function handle(m,from={}){
   if(['STOP','START','RESUME'].includes(m.type)){epoch++;if(liveTab!==null)Promise.resolve(deps.cancel(liveTab)).catch(()=>{});}
   const stamp=epoch;
   const task=queue.then(()=>process(m,from,stamp)).catch(async e=>{
    if(!['START','RESUME'].includes(m.type)){
     volatileError='Không lưu/đọc được tiến độ: '+safeMessage(e.message);
     try{const s=await deps.read();if(s){log(s,'error','STORAGE_FAILED',volatileError);volatileLogs=s.logs.slice(-1);await deps.write({...s,status:'error',note:volatileError});volatileLogs=[];}}catch{}
    }
    return {ok:false,error:e.message};
   });queue=task.then(()=>{});return task;
  }
  return {handle};
 }
 return {create};
});
