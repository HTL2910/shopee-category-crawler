(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.SCAdapter=api;})(globalThis,()=>{
 'use strict';
 const clean=v=>String(v||'').replace(/\s+/g,' ').trim();
 function price(text){const unknown={price_vnd:null,price_min:null,price_max:null};const t=clean(text).replace(/[₫đ\s]/gi,'');if(!t)return unknown;const nums=t.split(/[-–~]/);if(nums.length>2||nums.some(x=>!/^\d+(?:[.,]\d{3})*$/.test(x)))return unknown;const values=nums.map(x=>Number(x.replace(/[.,]/g,'')));if(values.some(x=>!Number.isSafeInteger(x)))return unknown;if(values.length===2)return values[0]<=values[1]?{price_vnd:null,price_min:values[0],price_max:values[1]}:unknown;return {price_vnd:values[0],price_min:values[0],price_max:values[0]};}
 function sold(text){let t=clean(text).toLowerCase().replace(/đã bán|sold/g,'').trim();const m=t.match(/^(\d+(?:[.,]\d+)*)\s*(k|m|nghìn|triệu)?\s*(\+)?$/);if(!m)return {sold_number:null,sold_kind:''};const scale=m[2]?(/m|triệu/.test(m[2])?1e6:1e3):1;const n=Number(scale===1?m[1].replace(/[.,]/g,''):m[1].replace(',','.'))*scale;return {sold_number:Number.isFinite(n)?n:null,sold_kind:m[3]?'at_least':m[2]?'approximate':'exact'};}
 function productUrl(raw,base){try{const u=new URL(raw,base);if(!['shopee.vn','www.shopee.vn'].includes(u.hostname)||u.protocol!=='https:')return null;const m=u.pathname.match(/-i\.(\d+)\.(\d+)(?:\/|$)/)||u.pathname.match(/^\/product\/(\d+)\/(\d+)\/?$/);return m?{shop_id:m[1],item_id:m[2],url:`https://shopee.vn/product/${m[1]}/${m[2]}`}:null;}catch{return null;}}
 function imageUrl(img,base){try{const u=new URL(img?.getAttribute('data-src')||img?.getAttribute('src')||'',base);return u.protocol==='https:'&&img&&(img.getAttribute('data-src')||img.getAttribute('src'))?u.href:'';}catch{return '';}}
 function scan(doc,url){
  const section=doc.querySelector('.shopee-search-item-result');
  const cards=[...(section?.querySelectorAll('.shopee-search-item-result__item')||[])];
  const controller=section?.querySelector('.shopee-mini-page-controller')||doc.querySelector('.shopee-mini-page-controller');
  const integer=s=>/^\d+$/.test(clean(s))?Number(clean(s)):null;
  const page=integer(controller?.querySelector('.shopee-mini-page-controller__current')?.textContent),total=integer(controller?.querySelector('.shopee-mini-page-controller__total')?.textContent);
  const next=controller?.querySelector('.shopee-mini-page-controller__next-btn');
  const disabled=!!next&&(next.getAttribute('aria-disabled')==='true'||next.hasAttribute('disabled')||next.classList.contains('disabled'));
  let nextUrl=null;if(next&&!disabled&&next.getAttribute('href'))try{const u=new URL(next.getAttribute('href'),url);if(u.protocol==='https:'&&u.origin===new URL(url).origin)nextUrl=u.href;}catch{}
  const now=new Date().toISOString(),rows=[],diagnostics={cardsWithoutLink:0,cardsWithoutName:0,cardsWithoutPrice:0};let missing=0;
  for(const card of cards){
   const link=[...card.querySelectorAll('a[href]')].find(a=>productUrl(a.getAttribute('href'),url));const id=link&&productUrl(link.getAttribute('href'),url);
   if(!id){missing++;diagnostics.cardsWithoutLink++;continue;}
   const img=[...link.querySelectorAll('img[alt]')].find(x=>!['flag-label','custom-overlay','promotion-label-icon','voucher-icon',''].includes(x.alt));
   const name=clean(img?.alt||card.querySelector('[aria-label^="Product card:"]')?.getAttribute('aria-label')?.replace(/^Product card:\s*/,''));
   const priceMarker=link.querySelector('[aria-label="promotion price"],[aria-label="Giá khuyến mãi"]');
   const priceText=clean(priceMarker?.parentElement?.textContent);
   const prices=price(priceText);
   const soldNode=[...link.querySelectorAll('div,span')].filter(el=>el.children.length===0&&/(?:sold|đã bán)/i.test(el.textContent)).at(-1);
   const soldText=clean(soldNode?.textContent);
   if(!name)diagnostics.cardsWithoutName++;
   if(prices.price_min===null)diagnostics.cardsWithoutPrice++;
   if(!name||prices.price_min===null)missing++;
   rows.push({...id,name,price_text:priceText,...prices,sold_text:soldText,...sold(soldText),image_url:imageUrl(img,url),source_url:url,first_page:page,collected_at:now,updated_at:now});
  }
  return {rows,diagnostics,cardCount:cards.length,missing,page,total,nextUrl,atEnd:!!page&&!!total&&page===total&&(!next||disabled),signature:rows.map(r=>r.shop_id+':'+r.item_id).sort().join('|')};
 }
 return {scan,price,sold,productUrl};
});
