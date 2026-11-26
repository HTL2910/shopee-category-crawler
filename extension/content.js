(()=>{
 'use strict';if(globalThis.__shopeeCrawlerLoaded)return;globalThis.__shopeeCrawlerLoaded=true;
 let active=null,blockedRun=null,disconnected=false,timer=null,activeTabSession=false;
 const send=m=>chrome.runtime.sendMessage({channel:'SC',...m});
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 function clearTimer(){if(timer!==null){clearTimeout(timer);timer=null;}}
 function schedule(ms=1000){if(disconnected||timer!==null)return;timer=setTimeout(()=>{timer=null;pulse();},ms);}
 chrome.runtime.onMessage.addListener(m=>{
  if(m?.type==='SC_CANCEL'){activeTabSession=false;clearTimer();if(active)active.cancelled=true;}
  if(m?.type==='SC_WAKE'&&!disconnected){clearTimer();pulse();}
 });
 addEventListener('pagehide',()=>{clearTimer();if(active)active.cancelled=true;});
 function blocked(){
  if(globalThis.SCPolicy?.isVerificationUrl?SCPolicy.isVerificationUrl(location.href):/\/(?:buyer\/login|verify|captcha)(?:\/|\?|$)/i.test(location.href))return true;
  const nodes=[...document.querySelectorAll('[role="dialog"],iframe[src*="captcha"],[id*="captcha"],[class*="captcha"]')];
  return nodes.some(n=>n.getClientRects().length&&(/captcha|xác minh|verify|verification|đăng nhập|log in|unusual traffic/i.test(n.textContent+' '+n.id+' '+n.getAttribute('src'))));
 }
 async function pulse(){
  if(active||disconnected)return;
  clearTimer();
  let response;
  try{response=await send({type:'HELLO'});}
  catch(e){
   if(/Extension context invalidated/i.test(String(e?.message||e))){disconnected=true;activeTabSession=false;return;}
   if(activeTabSession)schedule(1500);
   return;
  }
  const state=response?.state;
  if(!response?.ok||!state||state.status!=='running'||state.runId===blockedRun){
   activeTabSession=Boolean(response?.active&&state?.runId!==blockedRun);
   if(activeTabSession)schedule(1000);
   return;
  }
  activeTabSession=true;
  const token={cancelled:false};active=token;let diagnostic={};
  const cancelled=()=>token.cancelled;
  const io={now:Date.now,sleep,cancelled,send,href:()=>location.href,scan:()=>{const scan=SCAdapter.scan(document,location.href);diagnostic={actualPage:scan.page,missing:scan.missing,cardCount:scan.cardCount,rows:scan.rows.length,...scan.diagnostics};return scan;},blocked,
   atBottom:()=>scrollY+innerHeight>=document.documentElement.scrollHeight-8,
   scroll:top=>window.scrollTo({top:top?0:scrollY+Math.max(400,Math.floor(innerHeight*.8)),behavior:'instant'})
  };
  try{await SCRunner.runPage(state,io);}catch(e){
   if(!cancelled()){blockedRun=state.runId;activeTabSession=false;try{await send({type:'ERROR',runId:state.runId,error:e.message,code:e.code||(/3 phút/.test(e.message)?'PAGE_TIMEOUT':/trang mới/.test(e.message)?'PAGE_TRANSITION_TIMEOUT':/xác minh/.test(e.message)?'VERIFICATION_REQUIRED':'CONTENT_ERROR'),level:e.level||(/chưa tải đủ|xác minh/.test(e.message)?'warn':'error'),details:{...diagnostic,expectedPage:state.expectedPage+1}});}catch{}}
  }finally{
   if(active===token)active=null;
   if(!cancelled()&&!disconnected&&activeTabSession)schedule(1000);
  }
 }
 pulse();
})();
