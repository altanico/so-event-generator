const ENV = require('./_env.js');
// v1.43: RED-held aerodromes optional, chosen by the planner; default only near the front
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const errs=[];page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.includes('pptxgen'))return r.fulfill({path:ENV.PPTX}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1500); const fail=[];
const r=await page.evaluate(()=>{ const o={f:[]}; const OPEN=()=>{ const tb=document.querySelector('[data-tab="scenario"]'); if(tb) tb.click(); APP.WOPEN='th'; APP.renderAll(); }; APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre('NE'); APP.setEvents(['SEAD']); APP.generateGeneric(); OPEN();
  const d=APP.redHeld(); if(d.includes('LIBA')||APP.redCands().filter(x=>x[1]>=250).some(x=>d.includes(x[0]))) o.f.push('default RED aerodrome far from the front '+d);
  let c=APP.redCands(); for(const th of ['NO','CT','SA','SI','PU','NE']) { if(c.length) break; APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre(th); APP.setEvents(['SEAD']); APP.generateGeneric(); OPEN(); c=APP.redCands();
    const dd=APP.redHeld(); if(c.filter(x=>x[1]>=250).some(x=>dd.includes(x[0]))) o.f.push(th+': far RED by default'); }
  const k=c[0]&&c[0][0]; if(!k) { o.f.push('no RED candidate at all'); return o; }
  if(!APP.redHeld().includes(k)) { OPEN(); const a0=document.querySelector(`[data-redadd="${k}"]`); if(a0) a0.click(); }
  OPEN(); const rm=document.querySelector(`[data-redrm="${k}"]`); if(!rm) o.f.push('no remove chip'); else { rm.click(); if(APP.redHeld().includes(k)) o.f.push('remove'); }
  OPEN(); const add=document.querySelector(`[data-redadd="${k}"]`); if(!add) o.f.push('no add button'); else { add.click(); if(!APP.redHeld().includes(k)) o.f.push('add'); }
  OPEN(); const nb=document.querySelector('[data-rednone]'); nb.checked=true; nb.dispatchEvent(new Event('change',{bubbles:true}));
  if(APP.redHeld().length||!APP.S.redNone) o.f.push('none still has RED');
  OPEN(); const pub=document.querySelector('#panel').textContent; if(!/Nessun aeroporto RED/.test(pub)) o.f.push('none message');
  OPEN(); const auto=document.querySelector('[data-redauto]'); if(!auto) o.f.push('no back-to-auto'); else { auto.click(); if(Array.isArray(APP.S.redMan)||APP.S.redNone) o.f.push('auto'); }
  return o; });
fail.push(...r.f);
// outputs with no RED aerodrome: no "holding"
const t=await page.evaluate(async()=>{ APP.S.redNone=true; const P=PDFLib.PDFPage.prototype, od=P.drawText, t=[]; P.drawText=function(x,op){t.push(x); return od.call(this,x,op);}; try { const a=await APP.mpAssets(); await APP.buildMasterplanPdf(null,a,null); } finally { P.drawText=od; } return t.join(' '); });
if(/holding/i.test(t.replace(/holdings?/gi,m=>m==='holdings'?'':m).replace(/\bholding fix\b/gi,''))) { if(/hostile forces, holding/.test(t)) fail.push('masterplan still "holding"'); }
// a theatre where RED aerodromes are near the front: proposed by default
const o2=await page.evaluate(()=>{ const out=[]; for(const th of ['NE','NO','CT','SA','SI','PU']) { try { APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre(th); APP.setEvents(['SEAD']); APP.generateGeneric(); const near=APP.redCands().filter(x=>x[1]<250); if(near.length){ out.push(th+':'+APP.redHeld().join('/')+':'+near[0][0]); } } catch(e){} } return out; });
if(o2.length && o2.some(x=>x.split(':')[1]==='')) fail.push('near RED aerodrome not proposed '+o2);
if(errs.length) fail.push(...errs);
console.log(fail.length?'FAIL\n'+fail.join('\n'):'PASS red'); await b.close(); process.exit(fail.length?1:0);})();
