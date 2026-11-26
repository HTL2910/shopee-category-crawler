const fs=require('node:fs');const {JSDOM}=require('jsdom');
const d=new JSDOM(fs.readFileSync('../upload/Pasted text(4).txt','utf8')).window.document;
const section=d.querySelector('.shopee-search-item-result');
for(const node of section.querySelectorAll('script,style,iframe'))node.remove();
for(const node of section.querySelectorAll('*'))for(const a of [...node.attributes])if(!['class','href','src','alt','aria-label','aria-disabled','role','data-src'].includes(a.name))node.removeAttribute(a.name);
fs.writeFileSync('tests/fixtures/category.html','<!doctype html><html><body><main>'+section.outerHTML+'</main><footer><a href="/fake-i.1.2">Footer product</a></footer></body></html>');
console.log('Sanitized fixture:',section.querySelectorAll('.shopee-search-item-result__item').length,'slots',section.querySelectorAll('.shopee-search-item-result__item a[href]').length,'links');
