'use strict';
const $=id=>document.getElementById(id);let state=null,busy=false,tab=null;
let uiLogs=[],logSignature='';
const messages={running:'ĐANG QUÉT',paused:'ĐÃ DỪNG',error:'CẦN KIỂM TRA',completed:'HOÀN TẤT'};
function error(text=''){
 $('error').textContent=text;$('error').hidden=!text;
 if(text){const last=uiLogs.at(-1);if(!last||last.message!==text||Date.now()-Date.parse(last.time)>30000){const entry={time:new Date().toISOString(),level:'error',code:'UI_ERROR',message:text,page:state?.expectedPage!=null?state.expectedPage+1:null,category:state?.categories?.[state.categoryIndex]?.name,details:{}};uiLogs=[...uiLogs,entry].slice(-50);renderLogs();chrome.runtime.sendMessage({channel:'SC',type:'UI_LOG',level:'error',code:'UI_ERROR',error:text}).then(r=>{if(r?.ok&&r.state?.logs){uiLogs=uiLogs.filter(x=>x!==entry);state={...state,logs:r.state.logs};renderLogs();}}).catch(()=>{});}}
}
function renderLogs(){
 const logs=[...(state?.logs||[]),...uiLogs].slice(-300);const count=logs.filter(x=>x.level==='warn'||x.level==='error').length;
 $('log-count').textContent=count;$('log-count').classList.toggle('issue',count>0);$('log-download').disabled=!logs.length;
 const filter=$('log-filter').value;const visible=logs.filter(x=>filter==='all'||x.level==='warn'||x.level==='error').reverse();
 const signature=JSON.stringify([filter,visible]);if(signature===logSignature)return;logSignature=signature;
 const list=$('log-list');list.replaceChildren();
 if(!visible.length){const li=document.createElement('li');li.className='log-empty';li.textContent='Chưa có cảnh báo hoặc lỗi. Chọn “Tất cả” để xem tiến trình chuyển trang.';list.append(li);return;}
 for(const entry of visible){const li=document.createElement('li');li.className=['warn','error'].includes(entry.level)?entry.level:'info';const meta=document.createElement('div');meta.className='log-meta';const severity=document.createElement('b'),when=document.createElement('span');severity.textContent=entry.level==='error'?'LỖI':entry.level==='warn'?'CẢNH BÁO':'THÔNG TIN';when.textContent=new Date(entry.time).toLocaleString('vi-VN')+(entry.page?' · Trang '+entry.page:'');meta.append(severity,when);const code=document.createElement('span');code.className='log-code';code.textContent=(entry.category?entry.category+' · ':'')+entry.code;const message=document.createElement('p');message.className='log-message';message.textContent=entry.message;li.append(meta,code,message);if(entry.details&&Object.keys(entry.details).length){const pre=document.createElement('pre');pre.className='log-details';pre.textContent=JSON.stringify(entry.details,null,2);li.append(pre);}list.append(li);}
}
function showPanel(log){$('crawl-panel').hidden=log;$('log-panel').hidden=!log;$('tab-crawl').setAttribute('aria-selected',String(!log));$('tab-log').setAttribute('aria-selected',String(log));}
$('tab-crawl').addEventListener('click',()=>showPanel(false));$('tab-log').addEventListener('click',()=>showPanel(true));$('log-filter').addEventListener('change',renderLogs);
$('log-download').addEventListener('click',()=>{
 try{const data={extension:'crawler Shoppe',version:'1.1.1',exported_at:new Date().toISOString(),status:state?.status||'idle',page:state?.expectedPage!=null?state.expectedPage+1:null,logs:[...(state?.logs||[]),...uiLogs].slice(-300)};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='crawler-Shoppe-log-'+Date.now()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){error(e.message);}
});
function selectedCategories(){
 const entries=[...document.querySelectorAll('#category-options input:checked')].map(el=>SCCategories.presets[Number(el.value)]);
 entries.push(...$('category-urls').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean));
 return entries.length?SCCategories.normalize(entries):undefined;
}
function selectionChanged(){
 const picked=[...document.querySelectorAll('#category-options input:checked')].map(el=>Number(el.value));
 const links=$('category-urls').value.split(/\r?\n/).filter(x=>x.trim()).length;
 $('selection-count').textContent=picked.length+links?'· '+(picked.length+links)+' mục/link':'· tab hiện tại';
 try{localStorage.setItem('category-selection',JSON.stringify({picked,urls:$('category-urls').value}));}catch{}
}
function initPicker(){
 let saved={};try{saved=JSON.parse(localStorage.getItem('category-selection')||'{}');}catch{}
 SCCategories.presets.forEach((category,index)=>{const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span');input.type='checkbox';input.value=index;input.checked=Array.isArray(saved.picked)&&saved.picked.includes(index);name.textContent=category.name;label.append(input,name);$('category-options').append(label);});
 $('category-urls').value=typeof saved.urls==='string'?saved.urls:'';
 $('category-options').addEventListener('change',selectionChanged);$('category-urls').addEventListener('input',selectionChanged);
 for(const [id,checked] of [['select-all',true],['select-none',false]])$(id).addEventListener('click',()=>{document.querySelectorAll('#category-options input').forEach(el=>el.checked=checked);if(!checked)$('category-urls').value='';selectionChanged();});selectionChanged();
}
function renderCategories(s){
 const categories=s?.categories||[];$('category-current').hidden=!categories.length;$('category-progress').hidden=!categories.length;
 if(!categories.length)return;
 const current=categories[s.categoryIndex||0];$('category-current').textContent=(s.categoryIndex+1)+' / '+categories.length+' · '+current.name;
 $('category-summary').textContent='Danh mục hoàn tất: '+(s.categoriesDone||0)+' / '+categories.length;
 const list=$('category-queue');list.replaceChildren();for(const c of categories){const li=document.createElement('li'),name=document.createElement('span'),status=document.createElement('b');name.textContent=c.name;status.textContent=(messages[c.status]||'CHỜ')+' · '+(c.count||0)+' SP';li.append(name,status);list.append(li);}
}
initPicker();
function render(s){state=s;renderLogs();const running=s?.status==='running',count=s?.count||0;renderCategories(s);$('category-picker').disabled=busy||running;
 $('badge').textContent=messages[s?.status]||'SẴN SÀNG';$('badge').className=s?.status||'';
 $('count').textContent=count.toLocaleString('vi-VN');$('pages').textContent=`${s?.pagesDone||0} / ${s?.total||'—'}`;$('missing').textContent=s?.missing||0;
 $('progress').max=s?.total||1;$('progress').value=s?.pagesDone||0;$('note').textContent=s?.note||'Mở danh mục Shopee rồi bấm Bắt đầu.';
 $('start').textContent=count?'Quét mới':'Bắt đầu quét';$('start').disabled=busy||running||!tab;
 $('stop').disabled=busy||!running;$('resume').hidden=!s||!['paused','error'].includes(s.status);$('resume').disabled=busy||!tab;
 $('xlsx').disabled=$('csv').disabled=busy||!count;
 const list=$('preview');list.replaceChildren();if(!s?.preview?.length){const li=document.createElement('li');li.className='empty';li.textContent='Chưa có dữ liệu. Sản phẩm sẽ hiện ở đây sau lượt quét đầu tiên.';list.append(li);}else for(const r of [...s.preview].reverse()){const li=document.createElement('li'),name=document.createElement('span'),price=document.createElement('b');name.textContent=r.name||'(Chưa có tên)';price.textContent=typeof r.price_vnd==='number'?r.price_vnd.toLocaleString('vi-VN')+' ₫':r.price_text||'—';li.append(name,price);list.append(li);}
}
async function send(type,extra={}){const r=await chrome.runtime.sendMessage({channel:'SC',type,...extra});if(!r?.ok)throw Error(r?.error||'Không thực hiện được thao tác. Hãy thử lại.');return r;}
async function refresh(){if(busy)return;try{render((await send('STATUS')).state);}catch(e){error(e.message);}}
async function act(type){if(busy)return;if(type==='START'&&state?.count&&!confirm('Quét mới sẽ xóa dữ liệu hiện có. Bạn đã xuất dữ liệu cần giữ chưa?'))return;busy=true;error();render(state);try{const [current]=await chrome.tabs.query({active:true,currentWindow:true});tab=current;const categories=type==='START'?selectedCategories():undefined;const r=await send(type,{tabId:tab?.id,replace:type==='START'&&!!state?.count,...(categories?{categories}:{})});if(type==='START')$('category-config').open=false;render(r.state);}catch(e){error(e.message);}finally{busy=false;render(state);}}
$('start').addEventListener('click',()=>act('START'));$('resume').addEventListener('click',()=>act('RESUME'));$('stop').addEventListener('click',()=>act('STOP'));$('refresh').addEventListener('click',refresh);
async function download(kind){if(busy)return;busy=true;error();render(state);try{const exported=(await send('EXPORT')).state;const groups=exported?.groups||SCCategories.groups(exported);if(!groups.some(g=>g.rows.length))throw Error('Chưa có sản phẩm để xuất.');const data=kind==='xlsx'?SCExport.xlsxGroups(groups):SCExport.csvGroups(groups);const blob=new Blob([data],{type:kind==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Shopee-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+kind;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){error(e.message);}finally{busy=false;render(state);}}
$('xlsx').addEventListener('click',()=>download('xlsx'));$('csv').addEventListener('click',()=>download('csv'));
(async()=>{render(null);try{[tab]=await chrome.tabs.query({active:true,currentWindow:true});$('site').textContent=tab?.url?new URL(tab.url).hostname:'Chưa chọn tab';await refresh();}catch(e){error(e.message);}})();
const poll=setInterval(refresh,1000);window.addEventListener('unload',()=>clearInterval(poll));
