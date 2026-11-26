(()=>{
 'use strict';if(globalThis.__shopeeCrawlerLoaded)return;globalThis.__shopeeCrawlerLoaded=true;
 let active=null,blockedRun=null,disconnected=false;
 const send=m=>chrome.runtime.sendMessage({channel:'SC',...m});
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 chrome.runtime.onMessage.addListener(m=>{if(m.type==='SC_CANCEL'&&active)active.cancelled=true;});
 addEventListener('pagehide',()=>{if(active)active.cancelled=true;});
 function blocked(){
  if(/\/(?:buyer\/login|verify|captcha)(?:\/|\?|$)/i.test(location.href))return true;
  const nodes=[...document.querySelectorAll('[role="dialog"],iframe[src*="captcha"],[id*="captcha"],[class*="captcha"]')];
  return nodes.some(n=>n.getClientRects().length&&(/captcha|xác minh|verify|verification|đăng nhập|log in|unusual traffic/i.test(n.textContent+' '+n.id+' '+n.getAttribute('src'))));
 }
 async function pulse(){
  if(active||disconnected)return;
  let response;try{response=await send({type:'HELLO'});}catch{disconnected=true;return;}
  const state=response?.state;if(!response?.ok||!state||state.status!=='running'||state.runId===blockedRun)return;
  const token={cancelled:false};active=token;let diagnostic={};
  const cancelled=()=>token.cancelled;
  const io={now:Date.now,sleep,cancelled,send,href:()=>location.href,scan:()=>{const scan=SCAdapter.scan(document,location.href);diagnostic={actualPage:scan.page,missing:scan.missing,cardCount:scan.cardCount,rows:scan.rows.length,...scan.diagnostics};return scan;},blocked,
   atBottom:()=>scrollY+innerHeight>=document.documentElement.scrollHeight-8,
   scroll:top=>window.scrollTo({top:top?0:scrollY+Math.max(400,Math.floor(innerHeight*.8)),behavior:'instant'}),

  };
  try{await SCRunner.runPage(state,io);}catch(e){
   if(!cancelled()){blockedRun=state.runId;try{await send({type:'ERROR',runId:state.runId,error:e.message,code:e.code||(/3 phút/.test(e.message)?'PAGE_TIMEOUT':/trang mới/.test(e.message)?'PAGE_TRANSITION_TIMEOUT':/xác minh/.test(e.message)?'VERIFICATION_REQUIRED':'CONTENT_ERROR'),level:e.level||(/chưa tải đủ|xác minh/.test(e.message)?'warn':'error'),details:{...diagnostic,expectedPage:state.expectedPage+1}});}catch{}}
  }finally{if(active===token)active=null;}
 }
 setInterval(pulse,1000);pulse();
})();
