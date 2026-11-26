(function(root,factory){const api=factory(typeof module==='object'?require('./policy.js'):root.SCPolicy);if(typeof module==='object')module.exports=api;else root.SCRunner=api;})(globalThis,P=>{
 'use strict';
 async function runPage(state,io){
  const started=io.now();let transitionStarted=started,stable=0,last='',lastSaved='',seenReady=false,warming=false;
  while(!io.cancelled()){
   if(P.scope(io.href())!==state.scope)throw Object.assign(Error('Danh mục hoặc bộ lọc đã đổi. Bấm Tiếp tục để trở lại phiên cũ.'),{code:'SCOPE_CHANGED',level:'warn'});
   if(io.blocked())throw Object.assign(Error('Trang yêu cầu đăng nhập/xác minh hoặc đang hạn chế truy cập. Xử lý trên Shopee rồi bấm Tiếp tục.'),{code:'VERIFICATION_REQUIRED',level:'warn'});
   const scan=io.scan();
   const pageMatches=P.pageIndex(io.href())===state.expectedPage&&scan.page===state.expectedPage+1;
   // A matching pager with no product IDs is a loading state, not a stale-page transition.
   // Scroll before requiring IDs: lazy-loaded placeholders otherwise never become readable.
   if(pageMatches&&!scan.signature){
    const fingerprint=JSON.stringify(['loading',scan.cardCount,scan.missing,scan.total]);
    if(fingerprint!==lastSaved){const r=await io.send({type:'PROGRESS',runId:state.runId,scan});if(io.cancelled()||r.cancelled||r.ignored)return;if(!r.ok)throw Error(r.error||'Không lưu được tiến độ tải sản phẩm.');lastSaved=fingerprint;}
    if(io.now()-started>180000)throw Object.assign(Error(`Đã ở đúng trang ${scan.page} nhưng chưa đọc được link sản phẩm trong ${scan.cardCount} ô sau 3 phút. Trang có thể chưa tải xong hoặc cấu trúc thẻ đã thay đổi. Dữ liệu cũ được giữ lại.`),{code:'PRODUCTS_NOT_READY',level:'warn'});
    io.scroll(!warming||io.atBottom());warming=true;stable=0;last='';await io.sleep(2000);transitionStarted=io.now();continue;
   }
   const ready=pageMatches&&P.fresh(scan.signature,state.previousSignature);
   if(!ready){
    if(io.now()-transitionStarted>30000||io.now()-started>180000)throw Object.assign(Error('Chưa xác nhận được trang mới sau 30 giây. Dữ liệu cũ được giữ lại.'),{code:'PAGE_TRANSITION_TIMEOUT',level:'error'});
    await io.sleep(1000);continue;
   }
   if(!seenReady){seenReady=true;io.scroll(true);}
   const fingerprint=JSON.stringify([scan.signature,scan.cardCount,scan.missing,scan.rows.map(r=>[r.price_text,r.image_url,r.sold_text])]);
   if(fingerprint!==lastSaved){const r=await io.send({type:'PROGRESS',runId:state.runId,scan});if(io.cancelled()||r.cancelled||r.ignored)return;if(!r.ok)throw Error(r.error||'Không lưu được dữ liệu.');lastSaved=fingerprint;}
   stable=io.atBottom()&&fingerprint===last?stable+1:0;last=fingerprint;
   if(stable>=3&&scan.missing===0){
    const r=await io.send({type:'PAGE',runId:state.runId,scan});if(io.cancelled()||r.cancelled||r.ignored)return;if(!r.ok)throw Error(r.error||'Không lưu được trang.');
    if(r.state?.status==='error')return;
    return;
   }
   if(io.now()-started>180000)throw Object.assign(Error(`Trang còn ${scan.missing} ô chưa tải đủ hoặc danh sách chưa ổn định sau 3 phút. Đã giữ dữ liệu đọc được; bấm Tiếp tục để thử lại.`),{code:'PAGE_TIMEOUT',level:'warn'});
   // If at bottom with missing cards still unhydrated, cycle back to top to re-trigger lazy loaders.
   if(io.atBottom()&&scan.missing>0&&stable>=2){io.scroll(true);stable=0;}
   else io.scroll(false);
   await io.sleep(2000);
  }
 }
 return {runPage};
});
