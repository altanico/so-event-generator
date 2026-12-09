const ENV = require('./_env.js');
// v1.60 (staff 9 Dec): downloaded mission map – route drawn and framed, relief over the whole image, lagoon not white, fewer place names
const { chromium } = require(ENV.PW); const fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html'); await page.waitForTimeout(1500); const fail=[];
await page.waitForFunction(()=>!!APP.NAV,{timeout:15000}).catch(()=>fail.push('navdb not loaded'));
await page.evaluate(()=>{ APP.S=APP.newScenario(); APP.renderAll(); }); await page.click('[data-kind="free"]');
await page.evaluate(()=>{ const F=APP.FREE(); F.mis='AIRMOB'; F.sub='AIRDROP'; F.flights=[{id:'a1',cs:'ATLAS 1',type:'C-130J',size:1,dep:'LIPS',arr:'LIPS',task:'AIRDROP'}]; F.areas=null; F.built=0; F.date='12 DEC 2026'; F.hh='10:00'; F.step=2; APP.renderAll(); });
await page.click('.b.primary[data-fstep="3"]'); await page.waitForTimeout(800);
await page.click('#fcuscirc'); await page.waitForTimeout(150);
const r=await page.evaluate(async()=>{ APP.onMapClick([46.44,12.39]); APP.freeBuild(); const f=APP.S.t.flights[0]; APP.fplBuild(f);
  APP.routeAppend(f,{id:'',name:'VITTORIO VENETO',pos:[45.99,12.30],k:'P'}); APP.fplBuild(f); APP.S.mapStyle='tint'; APP.S.placesOn=true;
  const url=await APP.renderMap('brief',{light:true,w:1400,h:900}); if(!url) return {err:'no image'};
  const img=new Image(); await new Promise(res=>{img.onload=res; img.src=url;}); const cv=document.createElement('canvas'); cv.width=1400; cv.height=900; const c=cv.getContext('2d'); c.drawImage(img,0,0);
  const px=(x,y)=>Array.from(c.getImageData(x,y,1,1).data);
  // count route-blue pixels in the image
  const d=c.getImageData(0,0,1400,900).data; let blue=0, white=0; for(let i=0;i<d.length;i+=4){ if(d[i]<60&&d[i+1]>50&&d[i+1]<110&&d[i+2]>190) blue++; }
  // corners: not pure white (relief / sea everywhere) – sample 20x20 blocks in the four corners, inner 40 px from the edge
  const corner=(x,y)=>{ const q=c.getImageData(x,y,20,20).data; let w=0; for(let i=0;i<q.length;i+=4) if(q[i]>250&&q[i+1]>250&&q[i+2]>250) w++; return w/400; };
  return { blue, corners:[corner(40,40),corner(1340,40),corner(40,840),corner(1340,840)], url:url.length, st:APP.S.mapStyle }; });
console.log(JSON.stringify(r));
if(r.err) fail.push(r.err); else { if(r.blue<300) fail.push('route not drawn '+r.blue); if(r.corners.some(x=>x>0.5)) fail.push('white corner (relief missing) '+r.corners); }
// kneeboard: one route-map page per flight (staff 9 Dec)
const kb=await page.evaluate(async()=>{ const P=PDFLib.PDFPage.prototype, o=P.drawImage; let n=0, over=0; P.drawImage=function(im,op){ n++; if(op.x<0||op.x+op.width>this.getWidth()+0.5||op.y<0) over++; return o.call(this,im,op); };
  try { const pdf=await APP.kneeboardPdf(); return { n, over, pages:pdf.getPageCount() }; } finally { P.drawImage=o; } });
if(kb.n!==1||kb.over) fail.push('kneeboard map '+JSON.stringify(kb));
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
