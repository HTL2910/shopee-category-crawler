(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.SCExport=api;})(globalThis,()=>{
 'use strict';
 const columns=[['shop_id','Mã shop'],['item_id','Mã sản phẩm'],['name','Tên sản phẩm'],['price_text','Giá hiển thị'],['price_vnd','Giá VND'],['price_min','Giá thấp nhất'],['price_max','Giá cao nhất'],['sold_text','Đã bán (gốc)'],['sold_number','Đã bán (quy đổi)'],['sold_kind','Độ chính xác số bán'],['url','Link sản phẩm'],['image_url','Link ảnh'],['source_url','Danh mục nguồn'],['first_page','Trang đầu tiên'],['collected_at','Thu thập lúc'],['updated_at','Cập nhật lúc']];
 const numberKeys=new Set(['price_vnd','price_min','price_max','sold_number','first_page']);
 function csv(rows,fields=columns){const cell=(v,key)=>{let s=String(v??'');if(/^\s*[=+\-@]/.test(s)||['shop_id','item_id'].includes(key)&&s)s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};return '\ufeff'+[fields.map(c=>cell(c[1])).join(','),...rows.map(r=>fields.map(c=>cell(r[c[0]],c[0])).join(','))].join('\r\n');}
 const encoder=new TextEncoder();
 const wellFormed=v=>{const s=String(v??'');return typeof s.toWellFormed==='function'?s.toWellFormed():s;};
 const excelText=v=>wellFormed(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/_x([0-9a-fA-F]{4})_/g,'_x005F_x$1_');
 const xml=v=>excelText(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
 const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
 function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
 function zip(files){const parts=[],central=[];let offset=0,centralLength=0;for(const [name,text] of Object.entries(files)){
  const n=encoder.encode(name),data=encoder.encode(text),checksum=crc(data);const local=new Uint8Array(30+n.length);const v=new DataView(local.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,checksum,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);local.set(n,30);parts.push(local,data);
  const c=new Uint8Array(46+n.length),d=new DataView(c.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,checksum,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);c.set(n,46);central.push(c);centralLength+=c.length;offset+=local.length+data.length;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,centralLength,true);v.setUint32(16,offset,true);const out=new Uint8Array(offset+centralLength+22);let p=0;for(const b of [...parts,...central,end]){out.set(b,p);p+=b.length;}return out;}
 const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 function worksheet(rows){
  if(rows.length>1048575)throw Error('Vượt số dòng tối đa của một sheet Excel. Hãy xuất CSV.');
  const cell=(value,key,c,r,header=false)=>{const ref=col(c)+r;if(value===null||value===undefined||value==='')return `<c r="${ref}"/>`;if(!header&&numberKeys.has(key)&&typeof value==='number'&&Number.isFinite(value))return `<c r="${ref}" s="2"><v>${value}</v></c>`;const text=excelText(value);if(text.length>32767)throw Error('Có ô vượt giới hạn 32.767 ký tự của Excel. Hãy xuất CSV.');return `<c r="${ref}" t="inlineStr"${header?' s="1"':''}><is><t xml:space="preserve">${text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}</t></is></c>`;};
  const sheetRows=[`<row r="1">${columns.map((c,i)=>cell(c[1],c[0],i,1,true)).join('')}</row>`,...rows.map((r,i)=>`<row r="${i+2}">${columns.map((c,j)=>cell(r[c[0]],c[0],j,i+2)).join('')}</row>`)];
  return `<worksheet xmlns="${main}"><dimension ref="A1:P${rows.length+1}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="2" width="24" customWidth="1"/><col min="3" max="3" width="65" customWidth="1"/><col min="4" max="16" width="24" customWidth="1"/></cols><sheetData>${sheetRows.join('')}</sheetData><autoFilter ref="A1:P${rows.length+1}"/></worksheet>`;
 }
 function sheetNames(groups){
  const used=new Set();return groups.map((g,index)=>{
   const base=wellFormed(g.name||'Danh mục '+(index+1)).replace(/[\ufffe\uffff]/g,'').replace(/[\[\]:*?\/\\\x00-\x1f]/g,'_').trim().replace(/^[\s']+|[\s']+$/g,'').trim()||'Danh mục';
   const cut=(s,n)=>s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'').replace(/[\s']+$/,'')||'Danh mục';
   let name=cut(base,31),suffix=1;
   while(used.has(name.toLowerCase())||name.toLowerCase()==='history'){const tail=' ('+(++suffix)+')';name=cut(base,31-tail.length)+tail;}
   used.add(name.toLowerCase());return name;
  });
 }
 function xlsxGroups(groups){
  if(!groups.length)throw Error('Chưa có danh mục để xuất.');
  const names=sheetNames(groups);
  const files={
   '[Content_Types].xml':`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${groups.map((g,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
   '_rels/.rels':`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
   'xl/workbook.xml':`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names.map((name,i)=>`<sheet name="${xml(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,
   'xl/_rels/workbook.xml.rels':`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${groups.map((g,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${groups.length+1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
   'xl/styles.xml':`<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEE4D2D"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  };
  groups.forEach((g,i)=>{files['xl/worksheets/sheet'+(i+1)+'.xml']=worksheet(g.rows||[]);});return zip(files);
 }
 function xlsx(rows){return xlsxGroups([{name:'Sản phẩm',rows}]);}
 function csvGroups(groups){return csv(groups.flatMap(g=>(g.rows||[]).map(r=>({...r,category_name:g.name,category_url:g.url}))),[...columns,['category_name','Tên danh mục'],['category_url','URL danh mục']]);}
 return {csv,xlsx,xlsxGroups,csvGroups,columns,sheetNames,xml};
});
