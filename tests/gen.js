const ENV = require('./_env.js');
// v1.41: CAP inbound field arrows; CAPs in masterplan / slides / PDF map (generic and brief); generic flight plans per role without participants, taken over by the real flights
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const ctx=await b.newContext({viewport:{width:1280,height:900}});const page=await ctx.newPage();const errs=[];page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.includes('pptxgen'))return r.fulfill({path:ENV.PPTX}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1500); const fail=[];
await page.waitForFunction(()=>!!APP.NAV,{timeout:15000}).catch(()=>fail.push('navdb not loaded'));
const r=await page.evaluate(async()=>{ const o={f:[]}; APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre('NE'); APP.setEvents(['AEW']); APP.S.variants.AEW={launch:['CAP','QRA']}; APP.S.resMode='auto'; APP.generateGeneric(); APP.renderAll();
  const st=APP.capList()[0]; if(!st) { o.f.push('no CAP station'); return o; } APP.capFixApply(st.ckey,'GIPUK');
  // generic flight plans
  const gf=APP.genFlights(); if(!gf.some(f=>f.task==='DCA')||!gf.some(f=>f.task==='AEW')||gf.some(f=>f.task==='TARGET')) o.f.push('generic flights '+gf.map(f=>f.task));
  APP.TAB='fpl'; APP.renderAll(); if(!/Piani generici per ruolo/.test(document.querySelector('#panel').textContent)) o.f.push('generic banner');
  { APP.S.fplSel='G-DCA'; APP.renderAll(); const i=document.querySelector('#panel input[data-genac="DCA"]'); if(!i) o.f.push('no aircraft field in the generic plan'); else { i.value='EF-2000 Typhoon'; i.dispatchEvent(new Event('change',{bubbles:true})); const g=APP.genFlights().find(f=>f.task==='DCA'); if(g.type!=='EF-2000 Typhoon'||!/EF2K|EUFI/.test(APP.fplBuild(g).out.f9||'')) o.f.push('generic aircraft change '+g.type+' '+APP.fplBuild(g).out.f9); } }
  const d=gf.find(f=>f.task==='DCA');
  { // v1.42.3: the route tools of the panel work on the generic plans (paste button, point search, leg type, delete)
    APP.S.fplSel='G-QRA'; APP.renderAll(); const q=APP.genFlights().find(f=>f.task==='QRA');
    const ta=document.querySelector('#panel [data-fplpaste="G-QRA"]'), ok=document.querySelector('#panel [data-fplpasteok="G-QRA"]'); if(!ta||!ok) o.f.push('paste box missing');
    else { ta.value='N0420F250 TAQ DCT CHI'; ok.click(); if(APP.fplBuild(q).out.f15!=='N0420F250 TAQ DCT CHI') o.f.push('paste button: '+APP.fplBuild(q).out.f15); }
    const un=document.querySelector('#panel [data-fplundo="G-QRA"]'); if(un) un.click(); if(APP.fplBuild(q).pasted) o.f.push('undo button');
    const si=document.querySelector('#panel [data-fplq="G-QRA"]'); if(!si) o.f.push('point search missing'); else { si.value='GIPUK'; si.dispatchEvent(new Event('input',{bubbles:true})); const ad=document.querySelector('#fplres-G-QRA [data-fpladd]'); if(!ad) o.f.push('no search result'); else { ad.click(); if(!APP.fplBuild(q).pts.some(x=>x.name==='GIPUK')) o.f.push('search add'); } }
    const ls=document.querySelector('#panel select[data-rl^="G-QRA|"][data-k="type"]'); if(ls){ ls.value='IGAT'; ls.dispatchEvent(new Event('change',{bubbles:true})); if(!APP.fplBuild(q).legs.some(l=>l.type==='IGAT')) o.f.push('leg type change'); } else o.f.push('leg type select missing');
    const dl=document.querySelector('#panel [data-rpdel^="G-QRA|"]'); if(dl){ dl.click(); if(APP.fplBuild(q).pts.some(x=>x.name==='GIPUK')) o.f.push('delete point'); /* v1.49: the automatic area point goes with the last real point */ } else o.f.push('delete button missing'); }
  { // tabs and "Copia il piano" work on the generic plans
    APP.S.fplSel='G-AEW'; APP.renderAll(); const tb=document.querySelector('#panel [data-fplsel="G-DCA"]'); if(!tb) o.f.push('no tab for DCA 1'); else { tb.click(); if(APP.fplSelF().id!=='G-DCA') o.f.push('tab click does not select the generic plan'); }
    let copied=null; const w=navigator.clipboard&&navigator.clipboard.writeText; try { Object.defineProperty(navigator,'clipboard',{value:{writeText:x=>{copied=x;return Promise.resolve();}},configurable:true}); } catch(e){}
    const cb=document.querySelector('#panel [data-fplcopy]'); if(cb){ cb.click(); await new Promise(r=>setTimeout(r,50)); } if(!copied||!/^\(FPL-/.test(copied)) o.f.push('copy button: '+copied); } APP.S.fplSel=d.id; APP.renderAll(); APP.routeMapClick([45.5,12.0]); APP.routeMapClick([45.8,12.4]); const p=APP.fplBuild(d); if(!p.pts.length) o.f.push('generic route not created');
  const pts=p.pts.map(x=>x.name).join();
  // masterplan (generic): generic plans + CAP table with the fix; PDF map draws the CAP
  const P=PDFLib.PDFPage.prototype, od=P.drawText, t=[]; P.drawText=function(x,op){t.push(x); return od.call(this,x,op);}; try { const a=await APP.mpAssets(); await APP.buildMasterplanPdf(null,a,null); } finally { P.drawText=od; }
  const tx=t.join(' '); if(!/Generic flight plans/.test(tx)) o.f.push('masterplan: generic flight plans'); if(!/GIPUK/.test(tx)||!/to be assigned/.test(tx)) o.f.push('masterplan: CAP table');
  const rows=APP.capRow(APP.capList()[0]); if(!/^GIPUK \(/.test(rows[2])||rows[5]!=='to be assigned') o.f.push('cap row '+JSON.stringify(rows));
  // slides (generic deck): CAP slide and generic flight plans
  const deck=await APP.deckGeneric(); const seen=new WeakSet(), js=JSON.stringify(deck,(k,v)=>{ if(v&&typeof v==='object'){ if(seen.has(v)) return; seen.add(v);} return v; }) || '';
  if(!/"CAP"/.test(js)||!/GIPUK/.test(js)) o.f.push('deck: CAP slide'); if(!/Generic flight plans/.test(js)) o.f.push('deck: generic flight plans');
  // v1.42: "Adattamento" opened without participants (0 flights) → still the generic plans
  APP.S.roster={pilots:[],controllers:[]}; APP.tailor(); if(APP.S.t&&APP.S.t.flights.length) o.f.push('flights without participants?');
  if(!APP.genFlights().length||APP.fplAll().length!==gf.length) o.f.push('generic plans lost after an empty Adattamento '+APP.fplAll().length);
  APP.TAB='fpl'; APP.renderAll(); const pt=document.querySelector('#panel').textContent; if(!/Piani generici per ruolo/.test(pt)||!document.querySelector('#panel [data-fplsel]')) o.f.push('tab 4 after an empty Adattamento: '+pt.slice(0,120));
  if(APP.fplBuild(d).pts.map(x=>x.name).join()!==pts) o.f.push('generic route lost after an empty Adattamento');
  // participants: the real DCA flight takes over the generic route, with its callsign
  APP.S.roster={pilots:[],controllers:[]}; APP.parseLines('2x EF-2000\n1x G550 CAEW'); APP.tailor(); const dca=APP.S.t.flights.find(x=>x.task==='DCA'); const q=APP.fplBuild(dca);
  if(q.pts.map(x=>x.name).join()!==pts) o.f.push('route not taken over '+q.pts.map(x=>x.name)+' vs '+pts); if(/DCA1/.test(q.out.f7)) o.f.push('generic callsign kept '+q.out.f7);
  if(APP.genFlights().length) o.f.push('generic flights with participants');
  // brief masterplan: CAP of the flight with callsign
  const t2=[]; P.drawText=function(x,op){t2.push(x); return od.call(this,x,op);}; try { const a=await APP.mpAssets(); await APP.buildMasterplanPdf(null,a,null); } finally { P.drawText=od; }
  if(!t2.join(' ').includes(dca.cs)||!/GIPUK/.test(t2.join(' '))) o.f.push('brief masterplan CAP');
  return o; });
fail.push(...r.f);
// inbound field: both arrows, wrap 360 / 005
await page.evaluate(()=>{ APP.TAB='tailor'; APP.renderAll(); }); const rb=await page.$('[data-mapwin="cap"]'); if(rb) await rb.click(); await page.waitForTimeout(200);
const step=async(dir)=>page.evaluate(d=>{ const i=document.querySelector('#mapwin-cap input[data-capf$="|inb"]'); if(!i) return 'no field'; d>0?i.stepUp():i.stepDown(); i.dispatchEvent(new Event('change',{bubbles:true})); const k=i.dataset.capf.split('|')[0]; const a=APP.capList().find(x=>x.ckey===k); return APP.magOf(a.cap.inbound); },dir);
await page.evaluate(()=>{ const a=APP.capList()[0]; APP.capSet(a.ckey,{inb:APP.trueOf(75)}); });
let v=await step(1); if(v!==80) fail.push('up arrow 075 → '+v); v=await step(-1); v=await step(-1); if(v!==70) fail.push('down arrow 080 → '+v);
await page.evaluate(()=>{ const a=APP.capList()[0]; APP.capSet(a.ckey,{inb:APP.trueOf(360)}); }); v=await step(1); if(v!==5) fail.push('360 ↑ → '+v); v=await step(-1); if(v!==360&&v!==0) fail.push('005 ↓ → '+v);
if(errs.length) fail.push(...errs);
console.log(fail.length?'FAIL\n'+fail.join('\n'):'PASS gen'); await b.close(); process.exit(fail.length?1:0);})();
