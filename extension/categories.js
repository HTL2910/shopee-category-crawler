(function(root,factory){const api=factory(typeof module==='object'?require('./policy.js'):root.SCPolicy);if(typeof module==='object')module.exports=api;else root.SCCategories=api;})(globalThis,P=>{
 'use strict';
 const presets=[
  {
    "name": "Men Clothes",
    "url": "https://shopee.vn/Men-Clothes-cat.11035567"
  },
  {
    "name": "Women Clothes",
    "url": "https://shopee.vn/Women-Clothes-cat.11035639"
  },
  {
    "name": "Mobile & Gadgets",
    "url": "https://shopee.vn/Mobile-Gadgets-cat.11036030"
  },
  {
    "name": "Moms, Kids & Babies",
    "url": "https://shopee.vn/Moms-Kids-Babies-cat.11036194"
  },
  {
    "name": "Consumer Electronics",
    "url": "https://shopee.vn/Consumer-Electronics-cat.11036132"
  },
  {
    "name": "Home & Living",
    "url": "https://shopee.vn/Home-Living-cat.11036670"
  },
  {
    "name": "Computer & Accessories",
    "url": "https://shopee.vn/Computer-Accessories-cat.11035954"
  },
  {
    "name": "Beauty",
    "url": "https://shopee.vn/Beauty-cat.11036279"
  },
  {
    "name": "Cameras",
    "url": "https://shopee.vn/Cameras-cat.11036101"
  },
  {
    "name": "Health",
    "url": "https://shopee.vn/Health-cat.11036345"
  },
  {
    "name": "Watches",
    "url": "https://shopee.vn/Watches-cat.11035788"
  },
  {
    "name": "Women Shoes",
    "url": "https://shopee.vn/Women-Shoes-cat.11035825"
  },
  {
    "name": "Men Shoes",
    "url": "https://shopee.vn/Men-Shoes-cat.11035801"
  },
  {
    "name": "Women Bags",
    "url": "https://shopee.vn/Women-Bags-cat.11035761"
  },
  {
    "name": "Home Appliances",
    "url": "https://shopee.vn/Home-Appliances-cat.11036971"
  },
  {
    "name": "Fashion Accessories",
    "url": "https://shopee.vn/Fashion-Accessories-cat.11035853"
  },
  {
    "name": "Sport & Outdoor",
    "url": "https://shopee.vn/Sport-Outdoor-cat.11035478"
  },
  {
    "name": "Grocery",
    "url": "https://shopee.vn/Grocery-cat.11036525"
  },
  {
    "name": "Automotive",
    "url": "https://shopee.vn/Automotive-cat.11036793"
  },
  {
    "name": "Books & Stationery",
    "url": "https://shopee.vn/Books-Stationery-cat.11036863"
  },
  {
    "name": "Men Bags",
    "url": "https://shopee.vn/Men-Bags-cat.11035741"
  },
  {
    "name": "Kid Fashion",
    "url": "https://shopee.vn/Kid-Fashion-cat.11036382"
  },
  {
    "name": "Toys",
    "url": "https://shopee.vn/Toys-cat.11036932"
  },
  {
    "name": "Home care",
    "url": "https://shopee.vn/Home-care-cat.11036624"
  },
  {
    "name": "Pets",
    "url": "https://shopee.vn/Pets-cat.11036478"
  },
  {
    "name": "Tickets, Vouchers & Services",
    "url": "https://shopee.vn/Tickets-Vouchers-Services-cat.11035898"
  },
  {
    "name": "Tools & Home Improvement",
    "url": "https://shopee.vn/Tools-Home-Improvement-cat.11116484"
  }
];
 function nameOf(url){
  const cat=P.category(url);
  if(cat){const known=presets.find(x=>P.category(x.url)===cat);if(known)return known.name;}
  try{const path=new URL(url).pathname;return decodeURIComponent(path.split('/').pop().replace(/-cat\..*$/,'')).replace(/-/g,' ').trim()||'Danh mục';}catch{return 'Danh mục';}
 }
 function allowedTab(url){try{const u=new URL(url);return u.protocol==='https:'&&['shopee.vn','www.shopee.vn'].includes(u.hostname)&&!u.username&&!u.password&&!u.port;}catch{return false;}}
 function normalize(entries){
  if(!Array.isArray(entries)||!entries.length)throw Error('Chọn ít nhất một danh mục hoặc mở một trang danh mục Shopee.');
  const seen=new Set(),out=[];
  for(const [index,entry] of entries.entries()){
   const raw=typeof entry==='string'?entry:entry?.url;
   if(typeof raw!=='string'||!P.category(raw.trim()))throw Error('URL danh mục số '+(index+1)+' không hợp lệ. Chỉ nhận link danh mục https://shopee.vn/...-cat.…');
   const url=P.firstUrl(raw.trim()),scope=P.scope(url);if(seen.has(scope))continue;seen.add(scope);
   const name=(typeof entry?.name==='string'?entry.name.trim():'')||nameOf(url);out.push({name:name.slice(0,120),url,scope,status:'pending'});
  }
  return out;
 }
 function migrate(s){
  if(!s||s.categories?.length)return s;
  return {...s,categoryIndex:0,categories:[{name:nameOf(s.sourceUrl),url:s.sourceUrl,scope:s.scope,status:s.status==='completed'?'completed':'pending'}]};
 }
 function groups(state){
  const s=migrate(state);if(!s)return [];
  return s.categories.map((c,i)=>{const current=i===s.categoryIndex;return {name:c.name,url:c.url,status:current?s.status:c.status,rows:current?s.rows||[]:c.rows||[],pagesDone:Object.keys(current?s.pages||{}:c.pages||{}).length,total:current?s.total:c.total};});
 }
 return {presets,nameOf,normalize,migrate,groups,allowedTab};
});
