const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {JSDOM}=require('jsdom');
let A,P;try{A=require('../extension/adapter.js');P=require('../extension/policy.js');}catch{}
const url='https://shopee.vn/Computer-Accessories-cat.11035954';
const doc=html=>new JSDOM(html,{url}).window.document;
const fixture=()=>doc(fs.readFileSync('tests/fixtures/category.html','utf8'));
test('adapter and policy are available',()=>assert.ok(A&&P));
test('provided DOM: 45 real product cards, footer excluded, pager 1 of 5',()=>{
 const s=A.scan(fixture(),url);assert.equal(s.rows.length,45);assert.equal(s.page,1);assert.equal(s.total,5);assert.equal(s.nextUrl,url+'?page=1');assert.equal(s.atEnd,false);
 const r=s.rows[0];assert.equal(r.shop_id,'1006220775');assert.equal(r.item_id,'26789483354');assert.equal(r.price_vnd,95832);assert.equal(r.sold_text,'100k+ sold');assert.equal(r.sold_number,100000);assert.equal(r.sold_kind,'at_least');assert.ok(r.name.startsWith('Điều khiển'));assert.ok(r.image_url.includes('sg-11134301'));assert.equal(s.rows[2].price_vnd,0);
 assert.ok(!s.rows.some(r=>r.item_id==='2'));
});
test('range price, malformed and empty price stay distinct from zero',()=>{
 assert.deepEqual(A.price('₫10.000 - ₫20.000'),{price_vnd:null,price_min:10000,price_max:20000});assert.equal(A.price('0₫').price_vnd,0);assert.equal(A.price('').price_vnd,null);assert.equal(A.price('Liên hệ').price_vnd,null);
});
test('sold quantities retain approximation and precision semantics',()=>{
 assert.deepEqual(A.sold('Đã bán 1,2k+'),{sold_number:1200,sold_kind:'at_least'});assert.equal(A.sold('20k sold').sold_kind,'approximate');assert.equal(A.sold('8 đã bán').sold_number,8);assert.equal(A.sold('unknown').sold_number,null);
});
test('pagination needs current total and an end signal; arbitrary missing next is not complete',()=>{
 const d=fixture();d.querySelector('.shopee-mini-page-controller__next-btn').remove();assert.equal(A.scan(d,url).atEnd,false);
 d.querySelector('.shopee-mini-page-controller__current').textContent='5';assert.equal(A.scan(d,url+'?page=4').atEnd,true);
});
test('URL policy preserves filters but rejects external hosts and different categories',()=>{
 assert.equal(P.firstUrl(url+'?page=4&sortBy=price&order=asc'),url+'?sortBy=price&order=asc&page=0');
 assert.equal(P.category('https://shopee.vn.evil.test/a-cat.11035954'),null);assert.equal(P.scope(url+'?page=2&sortBy=price'),P.scope(url+'?sortBy=price&page=4'));
 assert.notEqual(P.scope(url+'?sortBy=price'),P.scope(url+'?sortBy=pop'));
});
test('merge does not lose 0, first source, Unicode name or string IDs',()=>{
 const a={shop_id:'999999999999999999',item_id:'2',name:'Mèo',price_vnd:30,source_url:'a',first_page:1};
 const r=P.mergeRows([a],[{...a,price_vnd:0,source_url:'b',first_page:2}]);assert.equal(r.length,1);assert.equal(r[0].price_vnd,0);assert.equal(r[0].source_url,'a');assert.equal(r[0].first_page,1);assert.equal(r[0].shop_id,a.shop_id);
});
test('new range quote replaces prior scalar price as one coherent price observation',()=>{
 const old={shop_id:'1',item_id:'2',price_text:'10.000₫',price_vnd:10000,price_min:10000,price_max:10000};
 const fresh={shop_id:'1',item_id:'2',price_text:'20.000₫ - 30.000₫',price_vnd:null,price_min:20000,price_max:30000};
 const row=P.mergeRows([old],[fresh])[0];assert.equal(row.price_vnd,null);assert.equal(row.price_min,20000);assert.equal(row.price_max,30000);
 const missing={shop_id:'1',item_id:'2',price_text:'',price_vnd:null,price_min:null,price_max:null};assert.equal(P.mergeRows([old],[missing])[0].price_vnd,10000);
});
test('scan diagnoses absent product links separately from missing name and price',()=>{
 const {JSDOM}=require('jsdom');const doc=new JSDOM(`<section class="shopee-search-item-result"><div class="shopee-search-item-result__item"></div><div class="shopee-search-item-result__item"><a href="/p-i.1.2"><img alt="Product"></a></div><div class="shopee-search-item-result__item"><a href="/p-i.1.3"><span><i aria-label="promotion price"></i>10.000 ₫</span></a></div></section>`).window.document;
 const A=require('../extension/adapter.js');const result=A.scan(doc,'https://shopee.vn/Test-cat.1');
 assert.deepEqual(result.diagnostics,{cardsWithoutLink:1,cardsWithoutName:1,cardsWithoutPrice:1});
});
