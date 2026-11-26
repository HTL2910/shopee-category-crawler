(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.SCAdapter=api;})(globalThis,()=>{
 'use strict';
 const clean=v=>String(v||'').replace(/\s+/g,' ').trim();
 const BADGE_ALTS=new Set([
  '','flag-label','custom-overlay','promotion-label-icon','voucher-icon',
  'mall','shopee mall','yêu thích','yêu thích+','preferred','preferred+',
  'shopee choice','choice','flash sale','rẻ vô địch','freeship','free shipping',
  'freeship xtra','hàng quốc tế','shop xu hướng','live','video','extra','xtra',
  'top bán chạy','chính hãng','overlay','badge','label'
 ]);
 function isBadgeImg(img){
  const alt=clean(img?.alt).toLowerCase();
  if(BADGE_ALTS.has(alt))return true;
  if(/(?:badge|icon|overlay|label|voucher|flag)$/i.test(alt)&&alt.length<=24)return true;
  const src=(img?.getAttribute?.('data-src')||img?.getAttribute?.('src')||'').toLowerCase();
  if(/\/(?:badge|overlay|flag|icon|label)[-_]/i.test(src))return true;
  return false;
 }
 function price(text){
  const unknown={price_vnd:null,price_min:null,price_max:null};
  const t=clean(text).replace(/[₫đ\s]/gi,'');
  if(!t)return unknown;
  const nums=t.split(/[-–—~]/);
  if(nums.length>2||nums.some(x=>!/^\d+(?:[.,]\d{3})*$/.test(x)))return unknown;
  const values=nums.map(x=>Number(x.replace(/[.,]/g,'')));
  if(values.some(x=>!Number.isSafeInteger(x)))return unknown;
  if(values.length===2)return values[0]<=values[1]?{price_vnd:null,price_min:values[0],price_max:values[1]}:unknown;
  return {price_vnd:values[0],price_min:values[0],price_max:values[0]};
 }
 function sold(text){
  let t=clean(text).toLowerCase().replace(/\/(?:tháng|thang|month|mo)\b/g,'').replace(/đã bán|sold/g,'').trim();
  const m=t.match(/^(\d+(?:[.,]\d+)*)\s*(k|m|tr|nghìn|triệu)?\s*(\+)?$/);
  if(!m)return {sold_number:null,sold_kind:''};
  const scale=m[2]?(/^(?:m|tr|triệu)$/.test(m[2])?1e6:1e3):1;
  const raw=Number(scale===1?m[1].replace(/[.,]/g,''):m[1].replace(',','.'))*scale;
  const n=Number.isFinite(raw)?Math.round(raw):null;
  return {sold_number:n,sold_kind:n===null?'':m[3]?'at_least':m[2]?'approximate':'exact'};
 }
 function productUrl(raw,base){try{const u=new URL(raw,base);if(!['shopee.vn','www.shopee.vn'].includes(u.hostname)||u.protocol!=='https:')return null;const m=u.pathname.match(/-i\.(\d+)\.(\d+)(?:\/|$)/)||u.pathname.match(/^\/product\/(\d+)\/(\d+)\/?$/);return m?{shop_id:m[1],item_id:m[2],url:`https://shopee.vn/product/${m[1]}/${m[2]}`}:null;}catch{return null;}}
 function imageUrl(img,base){try{const raw=img?.getAttribute('data-src')||img?.getAttribute('src')||'';if(!raw)return '';const u=new URL(raw,base);return u.protocol==='https:'?u.href:'';}catch{return '';}}
 function isStrikethrough(el){
  for(let cur=el;cur;cur=cur.parentElement){
   const tag=cur.tagName?.toUpperCase();
   if(tag==='DEL'||tag==='S')return true;
   const cls=typeof cur.className==='string'?cur.className:'';
   if(/line-through|strikethrough|original-price/i.test(cls))return true;
   const aria=cur.getAttribute?.('aria-label')||'';
   if(/original price|giá gốc/i.test(aria))return true;
  }
  return false;
 }
 function extractPrice(link){
  const marker=link.querySelector('[aria-label="promotion price"],[aria-label="Giá khuyến mãi"],[aria-label="current price"],[aria-label="price"],[aria-label="Giá hiện tại"],[aria-label="Giá"]');
  if(marker){
   const parentText=clean(marker.parentElement?.textContent);
   const parsed=price(parentText);
   if(parsed.price_min!==null)return {priceText:parentText,prices:parsed};
   const nextText=clean(marker.nextElementSibling?.textContent);
   const nextParsed=price(nextText);
   if(nextParsed.price_min!==null)return {priceText:nextText,prices:nextParsed};
   if(marker.parentElement?.cloneNode){
    const clone=marker.parentElement.cloneNode(true);
    for(const el of clone.querySelectorAll('del,s,[aria-label*="original" i],[aria-label*="giá gốc" i],[class*="line-through"]'))el.remove();
    const cleaned=clean(clone.textContent);
    const cleanParsed=price(cleaned);
    if(cleanParsed.price_min!==null)return {priceText:cleaned,prices:cleanParsed};
   }
  }
  const candidates=[...link.querySelectorAll('div,span')].filter(el=>{
   if(isStrikethrough(el))return false;
   const t=clean(el.textContent);
   if(!t||t.length>40||!/[₫đ]/i.test(t)||/(?:giảm|voucher|hoàn|xu|%)/i.test(t))return false;
   return price(t).price_min!==null;
  });
  if(candidates.length){
   const leafFirst=candidates.find(el=>el.children.length<=2)||candidates[0];
   const t=clean(leafFirst.textContent);
   return {priceText:t,prices:price(t)};
  }
  return {priceText:'',prices:{price_vnd:null,price_min:null,price_max:null}};
 }
 function extractPagination(doc,section,url){
  const integer=s=>/^\d+$/.test(clean(s))?Number(clean(s)):null;
  const isDisabled=el=>!!el&&(el.getAttribute('aria-disabled')==='true'||el.hasAttribute('disabled')||el.classList.contains('disabled'));
  const mini=section?.querySelector('.shopee-mini-page-controller')||doc.querySelector('.shopee-mini-page-controller');
  let page=integer(mini?.querySelector('.shopee-mini-page-controller__current')?.textContent);
  let total=integer(mini?.querySelector('.shopee-mini-page-controller__total')?.textContent);
  let next=mini?.querySelector('.shopee-mini-page-controller__next-btn')||null;
  if(page===null||total===null||!next){
   const full=section?.querySelector('.shopee-page-controller')||doc.querySelector('.shopee-page-controller');
   if(full){
    if(page===null)page=integer(full.querySelector('.shopee-button-solid--primary,[aria-current="page"]')?.textContent);
    if(!next)next=full.querySelector('.shopee-icon-button--right,[aria-label*="Next" i],[aria-label*="Tiếp" i]')||null;
    if(total===null){
     const items=[...full.querySelectorAll('button,a')];
     const nums=items.map(el=>integer(el.textContent)).filter(n=>n!==null);
     const hasTrailingEllipsis=items.some(el=>/\.{3}|…/.test(clean(el.textContent)));
     const maxNum=nums.length?Math.max(...nums):null;
     if(maxNum!==null&&(!hasTrailingEllipsis||(page!==null&&page===maxNum&&isDisabled(next))))total=maxNum;
    }
   }
  }
  const disabled=isDisabled(next);
  let nextUrl=null;
  if(next&&!disabled){
   const href=next.getAttribute('href');
   if(href){
    try{const u=new URL(href,url);if(u.protocol==='https:'&&u.origin===new URL(url).origin)nextUrl=u.href;}catch{}
   }else if(page!==null&&total!==null&&page<total){
    try{const u=new URL(url);u.hash='';u.searchParams.set('page',String(page));if(u.protocol==='https:')nextUrl=u.href;}catch{}
   }
  }
  return {page,total,nextUrl,atEnd:!!page&&!!total&&page===total&&(!next||disabled)};
 }
 function scan(doc,url){
  const section=doc.querySelector('.shopee-search-item-result');
  const cards=[...(section?.querySelectorAll('.shopee-search-item-result__item')||[])];
  const {page,total,nextUrl,atEnd}=extractPagination(doc,section,url);
  const now=new Date().toISOString(),rows=[],diagnostics={cardsWithoutLink:0,cardsWithoutName:0,cardsWithoutPrice:0};let missing=0;
  for(const card of cards){
   const link=[...card.querySelectorAll('a[href]')].find(a=>productUrl(a.getAttribute('href'),url));const id=link&&productUrl(link.getAttribute('href'),url);
   if(!id){missing++;diagnostics.cardsWithoutLink++;continue;}
   const imgs=[...link.querySelectorAll('img[alt]')].filter(x=>!isBadgeImg(x));
   const img=imgs.find(x=>clean(x.alt).length>=4)||imgs[0]||null;
   const titleFallback=clean(link.querySelector('.line-clamp-2,[data-sqe="name"]')?.textContent);
   const ariaName=clean(card.querySelector('[aria-label^="Product card:"],[aria-label^="Thẻ sản phẩm:"]')?.getAttribute('aria-label')?.replace(/^(?:Product card|Thẻ sản phẩm):\s*/i,''));
   const name=clean(img?.alt||ariaName||titleFallback);
   const {priceText,prices}=extractPrice(link);
   const soldNode=[...link.querySelectorAll('div,span')].filter(el=>el.children.length===0&&/(?:sold|đã bán)/i.test(el.textContent)&&clean(el.textContent).length<=32&&sold(el.textContent).sold_number!==null).at(-1);
   const soldText=clean(soldNode?.textContent);
   if(!name)diagnostics.cardsWithoutName++;
   if(prices.price_min===null)diagnostics.cardsWithoutPrice++;
   if(!name||prices.price_min===null)missing++;
   rows.push({...id,name,price_text:priceText,...prices,sold_text:soldText,...sold(soldText),image_url:imageUrl(img,url),source_url:url,first_page:page,collected_at:now,updated_at:now});
  }
  return {rows,diagnostics,cardCount:cards.length,missing,page,total,nextUrl,atEnd,signature:rows.map(r=>r.shop_id+':'+r.item_id).sort().join('|')};
 }
 return {scan,price,sold,productUrl};
});
