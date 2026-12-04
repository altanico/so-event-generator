const ENV = require('./_env.js');
// v1.46: slides – text sized to fit, continuation slides, no duplicate SPINS; GCI pack checklists only when needed
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const errs=[];page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB}); if(u.includes('pptxgen'))return r.fulfill({path:ENV.PPTX}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1500); const fail=[];
const r=await page.evaluate(async()=>{ const o={f:[]}; APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre('NE'); APP.setEvents(['AEW']); APP.S.variants.AEW={launch:['CAP']}; APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[{id:'c1',name:'M',pref:'GCI'}]}; APP.parseLines('2x EF-2000\n2x EF-2000\n1x G550 CAEW'); APP.tailor();
  // CAP edits rebuild the GCI pack: SPINS must not repeat
  const a=APP.S.t.airspace.find(x=>x.type==='CAP'); for(let i=0;i<4;i++) APP.capSet(a.ckey,{leg:10+i});
  const sp=APP.S.t.spins; if(new Set(sp).size!==sp.length) o.f.push('duplicate SPINS '+sp.filter((x,i)=>sp.indexOf(x)!==i).map(x=>x.slice(0,30)));
  // long SPINS: continuation slide, every text box fits (estimate with the same rule)
  for(let i=0;i<14;i++) APP.S.t.spins.push(`Extra instruction number ${i+1}: a long line of special instructions for the participants that needs room on the slide.`);
  const deck=await APP.deckBrief(); const seen=new WeakSet(), js=JSON.stringify(deck,(k,v)=>{ if(v&&typeof v==='object'){ if(seen.has(v)) return; seen.add(v);} return v; })||'';
  if(!/SPINS \(cont\.\)/.test(js)) o.f.push('no SPINS continuation slide'); if(!/Extra instruction number 14/.test(js)) o.f.push('last SPINS item lost');
  if(/"shrink"/.test(js)) o.f.push('text boxes still rely on shrink');
  // GCI pack: no AAR checklist without a tanker; CAP checklist with a CAP
  const P=PDFLib.PDFPage.prototype, od=P.drawText, t=[]; P.drawText=function(x,op){t.push(x); return od.call(this,x,op);}; try { const as=await APP.mpAssets(); APP.S.meta.deckFmt='pdf'; await APP.pdfDeckSave(await APP.deckGci()); } finally { P.drawText=od; }
  const tx=t.join(' '); if(/AAR control/.test(tx)) o.f.push('AAR checklist without a tanker'); if(!/CAP control/.test(tx)) o.f.push('no CAP checklist with a CAP');
  // with a tanker: AAR checklist
  APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre('NE'); APP.setEvents(['AEW','AAR']); APP.S.variants.AEW={launch:['CAP']}; APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[{id:'c1',name:'M',pref:'GCI'}]}; APP.parseLines('2x EF-2000\n1x KC-767\n1x G550 CAEW'); APP.tailor();
  const t2=[]; P.drawText=function(x,op){t2.push(x); return od.call(this,x,op);}; try { const as=await APP.mpAssets(); APP.S.meta.deckFmt='pdf'; await APP.pdfDeckSave(await APP.deckGci()); } finally { P.drawText=od; }
  if(APP.S.t.flights.some(x=>x.task==='AAR')&&!/AAR control/.test(t2.join(' '))) o.f.push('no AAR checklist with a tanker');
  return o; });
fail.push(...r.f); if(errs.length) fail.push(...errs);
console.log(fail.length?'FAIL\n'+fail.join('\n'):'PASS deck'); await b.close(); process.exit(fail.length?1:0);})();
