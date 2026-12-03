const ENV = require('./_env.js');
// v1.44: Air Defence & AEW roles follow the "Caccia" variant (CAP in volo → DCA, QRA da base → QRA)
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const errs=[];page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1500); const fail=[];
const r=await page.evaluate(()=>{ const o={f:[]}; const run=(ev,launch,lines)=>{ APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre('NE'); APP.setEvents(ev); APP.S.variants.AEW={launch}; APP.generateGeneric();
    const req=APP.reqTasks(), gen=APP.genFlights().map(f=>f.task); APP.S.roster={pilots:[],controllers:[]}; APP.parseLines(lines); APP.tailor(); return { req, gen, fl:APP.S.t.flights.map(f=>f.task) }; };
  let x=run(['AEW'],['CAP'],'2x EF-2000\n2x EF-2000\n1x G550 CAEW'); if(x.req.includes('QRA')||x.gen.includes('QRA')||x.fl.includes('QRA')||!x.req.includes('DCA')) o.f.push('CAP only '+JSON.stringify(x));
  x=run(['AEW'],['QRA'],'2x EF-2000\n2x EF-2000\n1x G550 CAEW'); if(x.req.includes('DCA')||x.gen.includes('DCA')||x.fl.includes('DCA')||!x.req.includes('QRA')) o.f.push('QRA only '+JSON.stringify(x));
  x=run(['AEW'],['CAP','QRA'],'2x EF-2000\n2x EF-2000\n1x G550 CAEW'); if(!x.req.includes('QRA')||!x.req.includes('DCA')) o.f.push('both '+JSON.stringify(x));
  x=run(['AEW','ID'],['CAP'],'2x EF-2000\n2x EF-2000\n1x G550 CAEW'); if(!x.req.includes('QRA')) o.f.push('AEW + ID keeps QRA '+JSON.stringify(x));
  return o; });
fail.push(...r.f); if(errs.length) fail.push(...errs);
console.log(fail.length?'FAIL\n'+fail.join('\n'):'PASS aewroles'); await b.close(); process.exit(fail.length?1:0);})();
