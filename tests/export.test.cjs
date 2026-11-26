const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {JSDOM}=require('jsdom');
let E;try{E=require('../extension/export.js');}catch{}
const rows=[{shop_id:'999999999999999999',item_id:'123456789012345678',name:'=HYPERLINK("x")\nMèo & Chuột',price_vnd:0,price_min:0,price_max:0,sold_text:'100k+ sold',sold_number:100000,sold_kind:'at_least',url:'https://shopee.vn/product/1/2'}];
function unzip(data){const b=Buffer.from(data),files={};let p=0;while(b.readUInt32LE(p)===0x04034b50){const n=b.readUInt16LE(p+26),e=b.readUInt16LE(p+28),size=b.readUInt32LE(p+18),name=b.subarray(p+30,p+30+n).toString();assert.equal(b.readUInt16LE(p+8),0);files[name]=b.subarray(p+30+n+e,p+30+n+e+size).toString();p+=30+n+e+size;}assert.equal(b.readUInt32LE(p),0x02014b50);return files;}
test('export functions available',()=>assert.equal(typeof E?.xlsx,'function'));
test('CSV has BOM, escapes multiline quotes and guards formulas and IDs',()=>{
 const csv=E.csv(rows);assert.ok(csv.startsWith('\ufeff'));assert.ok(csv.includes("'=HYPERLINK("));assert.ok(csv.includes('""x""'));assert.ok(csv.includes("'999999999999999999"));assert.ok(csv.includes('100k+ sold'));
});
test('XLSX is valid ZIP/XML with IDs as strings and zero as number, not formulas',()=>{
 const bytes=E.xlsx(rows);const files=unzip(bytes);for(const [name,xml] of Object.entries(files)){const d=new JSDOM(xml,{contentType:'text/xml'}).window.document;assert.equal(d.querySelector('parsererror'),null,name);}
 const d=new JSDOM(files['xl/worksheets/sheet1.xml'],{contentType:'text/xml'}).window.document;
 assert.equal(d.querySelector('c[r="A2"]').getAttribute('t'),'inlineStr');assert.equal(d.querySelector('c[r="A2"] t').textContent,rows[0].shop_id);assert.equal(d.querySelector('c[r="E2"] v').textContent,'0');assert.equal(d.querySelectorAll('f').length,0);assert.ok(d.querySelector('c[r="C2"] t').textContent.startsWith('=HYPERLINK'));
 fs.mkdirSync('output',{recursive:true});fs.writeFileSync('output/validation.xlsx',bytes);
});
test('XML control characters are removed; valid Unicode remains',()=>{const files=unzip(E.xlsx([{...rows[0],name:'A\u0000B 🐈'}]));assert.ok(files['xl/worksheets/sheet1.xml'].includes('AB 🐈'));});
test('grouped XLSX creates distinct sheets with shared products and empty pending categories',()=>{
 assert.equal(typeof E.xlsxGroups,'function');
 const groups=[{name:'Men Clothes',rows},{name:'Beauty',rows},{name:'Pending',rows:[]}];const bytes=E.xlsxGroups(groups),files=unzip(bytes);
 const doc=new JSDOM(files['xl/workbook.xml'],{contentType:'text/xml'}).window.document;
 assert.deepEqual([...doc.querySelectorAll('sheet')].map(s=>s.getAttribute('name')),['Men Clothes','Beauty','Pending']);
 for(const index of [1,2]){const d=new JSDOM(files[`xl/worksheets/sheet${index}.xml`],{contentType:'text/xml'}).window.document;assert.equal(d.querySelector('c[r="B2"] t').textContent,'123456789012345678');}
 assert.equal(new JSDOM(files['xl/worksheets/sheet3.xml'],{contentType:'text/xml'}).window.document.querySelectorAll('row').length,1);
 fs.writeFileSync('output/multi-validation.xlsx',bytes);
});
test('grouped workbook sheet names are valid unique and relationship targets exist',()=>{
 assert.equal(typeof E.xlsxGroups,'function');
 const files=unzip(E.xlsxGroups([{name:'a/b',rows:[]},{name:'a?b',rows:[]},{name:'A_B',rows:[]},{name:"''",rows:[]},{name:'X'.repeat(60),rows:[]},{name:'X'.repeat(60),rows:[]}]));
 const d=new JSDOM(files['xl/workbook.xml'],{contentType:'text/xml'}).window.document,names=[...d.querySelectorAll('sheet')].map(s=>s.getAttribute('name'));
 assert.equal(new Set(names.map(n=>n.toLowerCase())).size,6);assert.ok(names.every(n=>n.length>0&&n.length<=31&&!/[\[\]:*?\/\\]/.test(n)&&!/^'|'$/.test(n)));
 for(const [name,xml] of Object.entries(files)){const doc=new JSDOM(xml,{contentType:'text/xml'}).window.document;assert.equal(doc.querySelector('parsererror'),null,name);}
 const rel=new JSDOM(files['xl/_rels/workbook.xml.rels'],{contentType:'text/xml'}).window.document;for(const r of rel.querySelectorAll('Relationship'))assert.ok(files['xl/'+r.getAttribute('Target')]);
});
test('combined CSV keeps category labels for repeated products and guards formulas',()=>{
 assert.equal(typeof E.csvGroups,'function');const csv=E.csvGroups([{name:'=unsafe',url:'https://shopee.vn/A-cat.1',rows},{name:'Beauty',url:'https://shopee.vn/B-cat.2',rows}]);
 assert.ok(csv.includes("'=unsafe"));assert.ok(csv.includes('Beauty'));assert.equal(csv.split("'123456789012345678").length-1,2);
});
test('XML-invalid characters cannot cause duplicate or empty serialized sheet names',()=>{
 const groups=[{name:'A\ufffe',rows:[]},{name:'A',rows:[]},{name:'\uffff',rows:[]}];
 const files=unzip(E.xlsxGroups(groups));const d=new JSDOM(files['xl/workbook.xml'],{contentType:'text/xml'}).window.document;
 const names=[...d.querySelectorAll('sheet')].map(s=>s.getAttribute('name'));
 assert.equal(new Set(names.map(n=>n.toLowerCase())).size,3);assert.ok(names.every(n=>n.trim().length));
});
