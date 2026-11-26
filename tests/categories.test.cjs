const {test}=require('node:test');const assert=require('node:assert/strict');
let C;try{C=require('../extension/categories.js');}catch{}
test('category URLs normalize pages, preserve filters and reject invalid mixed lists',()=>{
 assert.equal(typeof C?.normalize,'function');
 const list=C.normalize([{name:'Men Clothes',url:'https://shopee.vn/Men-Clothes-cat.11035567?page=3&sortBy=price'},'https://shopee.vn/Other-name-cat.11035567?sortBy=price&page=1','https://shopee.vn/Beauty-cat.11036279']);
 assert.equal(list.length,2);assert.equal(list[0].url,'https://shopee.vn/Men-Clothes-cat.11035567?sortBy=price&page=0');assert.equal(list[1].name,'Beauty');
 assert.throws(()=>C.normalize(['https://shopee.vn/A-cat.1','https://evil.test/A-cat.2']));assert.throws(()=>C.normalize([]));
});
test('legacy export and multi-category groups keep the current rows only in their own category',()=>{
 assert.equal(typeof C?.groups,'function');const rows=[{item_id:'1'}];
 assert.equal(C.groups({sourceUrl:'https://shopee.vn/Men-Clothes-cat.11035567',rows,status:'paused'})[0].name,'Men Clothes');
 const groups=C.groups({categories:[{name:'Men Clothes',url:'https://shopee.vn/A-cat.1',rows,status:'completed'},{name:'Beauty',url:'https://shopee.vn/B-cat.2',status:'pending'}],categoryIndex:1,rows:[{item_id:'2'}],status:'running'});
 assert.equal(groups[0].rows[0].item_id,'1');assert.equal(groups[1].rows[0].item_id,'2');
});
test('nameOf handles invalid or empty URLs safely and normalize strips tracking params',()=>{
 assert.equal(C.nameOf(''),'Danh mục');
 assert.equal(C.nameOf(null),'Danh mục');
 assert.equal(C.nameOf('not-a-valid-url'),'Danh mục');
 const list=C.normalize([
  'https://shopee.vn/Men-Clothes-cat.11035567?sortBy=price&sp_atk=abc&utm_source=fb&is_from_login=true',
  'https://shopee.vn/Men-Clothes-cat.11035567?sortBy=price&xptdk=xyz&page=2'
 ]);
 assert.equal(list.length,1);
 assert.equal(list[0].url,'https://shopee.vn/Men-Clothes-cat.11035567?sortBy=price&page=0');
});
