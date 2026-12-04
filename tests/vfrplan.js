const ENV = require('./_env.js');
// v1.51: VFR flight plans as the real Italian military ones (staff 4 Dec): points by name also with spaces, no DCT by default,
// areas one by one or together, OPAREA/<areas> HR FM hhmm TO hhmm, paste of real plans (AFTN lines, GATE EST, AMC, CTR, R107AB, TREVISO)
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1200); const fail=[];
const r=await page.evaluate(async()=>{ const o={f:[]}; await APP.navInit();
  APP.S.custom=[]; APP.setTheatre('NE'); APP.S.resMode='auto'; APP.setEvents(['AEW','ID']); APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[]}; APP.parseLines('2x EF-2000\n2x EF-2000\n2x F-35A\n1x G550 CAEW\n1x C-27J'); APP.tailor();
  const f=APP.S.t.flights.find(x=>APP.ap(x.base)&&Math.abs(APP.ap(x.base)[1]-12.08)<0.01)||APP.S.t.flights[0]; o.fid=f.id;
  // 1. real plan GRAPP02 with the AFTN lines
  APP.fplPasteApply(f, `ZCZC IDX0006 061759\nFF LIIRZEZX LIPAZPZX LIPLZPZX LIMLZPZX\n061759 LIPSZPZX\n(FPL-GRAPP02-VO\n-01AMX/M-ULVIT/C\n-LIPS0955\n-N0420F195 GATE EST SPRESIANO LIR49A\nLIR49B LIR49C LIR49D LIR49E LIR49E AMC\nLIR49F LIR49F AMC GATE EST TREVISO\n-LIPH0100 LIPA LIPL\n-OPR/ITAF OPAREA/LIR49ABCDEF LIR49EF AMC\nHR FM 1000 TO 1050 RMK/FULL CAL SIGN IS GRAPPA02\nDOF/170207)\nNNNN`);
  let P=APP.fplBuild(f), R=APP.routeOf(f); o.p1=R.pts.map(p=>p.name+(p.area?'*':''));
  if(P.out.f7!=='GRAPP02'||P.out.f16!=='LIPH0100 LIPA LIPL'||!/^OPR\/ITAF OPAREA\/LIR49ABCDEF/.test(P.out.f18)||/NNNN/.test(P.out.f18)) o.f.push('AFTN plan fields '+JSON.stringify(P.out));
  if(R.pts[0].k!=='G'||!/SPRESIANO/.test(R.pts[1].name)||R.pts.filter(p=>p.area).length<6||R.pts[R.pts.length-1].name!=='TREVISO') o.f.push('AFTN plan points '+o.p1);
  if(P.warn.some(w=>/non trovato: (GATE|EST|SPRESIANO|AMC|LIR49|TREVISO)/.test(w))) o.f.push('points reported as unknown '+P.warn);
  if(R.legs.some(l=>/^I/.test(l.type))) o.f.push('VFR plan read as IFR '+R.legs.map(l=>l.type));
  // 2. edit on the map: field 15 rebuilt with VFR names, no DCT, areas
  APP.routeDel(f, R.pts.length-1); P=APP.fplBuild(f); o.f15=P.out.f15;
  if(/\bDCT\b/.test(P.out.f15)) o.f.push('DCT on a VFR plan '+P.out.f15); if(!/ GATE EAST SPRESIANO LIR49A /.test(P.out.f15)) o.f.push('VFR names '+P.out.f15); if(/\d{4}N\d{5}E/.test(P.out.f15)) o.f.push('coordinates for named points '+P.out.f15);
  if(P.out.f8!=='VO') o.f.push('pasted item 8 lost');
  // 3. second real plan: CTR, area without LI, OPAREA in RMK
  APP.fplPasteApply(f, `(FPL-LEO31-VO\n-02EUFI/M-ITUVZ/C\n-LIRS1000\n-N0400VFR CTR R107AB\n-LIRS0130 LIRP\n-DOF/190220 OPR/ITAF RMK/OPAREA LIR107 FM 1005 TO 1105\nMIX IAW LEO01 AND LEO11 COM/EXM833 )`);
  P=APP.fplBuild(f); R=APP.routeOf(f); if(!R.pts.some(p=>p.area&&/R107/.test(p.name))) o.f.push('R107AB not read '+R.pts.map(p=>p.name)); if(P.warn.some(w=>/non trovato: (CTR|R107AB)/.test(w))) o.f.push('CTR / R107AB unknown');
  if(!/^DOF\/190220 OPR\/ITAF RMK\/OPAREA LIR107 FM 1005 TO 1105/.test(P.out.f18)) o.f.push('second plan field 18 '+P.out.f18);
  APP.fplPasteUndo(f);
  // 4. generated OAT plan: OPAREA/… HR FM … TO …, areas one by one / together
  let g=null, s=null; for (const x of APP.S.t.flights) { const q=APP.fplSuggest(x); if (q.oat && q.W.kind!=='ROUTE' && q.W.areas.filter(z=>z.poly&&/^LI-/.test(z.id)).length) { g=x; s=q; break; } }
  if(!g) o.f.push('no OAT flight with areas'); else { const z=s.W.areas.find(z=>z.poly), c=[z.poly.reduce((a,p)=>a+p[0],0)/z.poly.length, z.poly.reduce((a,p)=>a+p[1],0)/z.poly.length], b0=APP.ap(g.base);
    APP.routeInsertAt(g,{id:'',name:'PTA',pos:[(b0[0]+c[0])/2,(b0[1]+c[1])/2+0.3],k:''},0); P=APP.fplBuild(g); o.f18=P.out.f18;
    if(!/OPAREA\/LI[A-Z0-9]+ HR FM \d{4} TO \d{4}/.test(P.out.f18)) o.f.push('OPAREA format '+P.out.f18);
    // join two areas with the same stem (when the event has them) or check the switch is harmless
    const two=s.W.areas.filter(z=>z.poly&&/^LI-/.test(z.id)); o.nAreas=two.length;
    if(two.length>1){ APP.fplMan(g).areaJoin=false; P=APP.fplBuild(g); const n1=APP.routeOf(g).pts.filter(p=>p.area).length; APP.fplMan(g).areaJoin=true; P=APP.fplBuild(g); const n2=APP.routeOf(g).pts.filter(p=>p.area).length; o.join=[n1,n2,P.out.f15];
      const can=new Set(two.map(z=>z.id.replace(/[A-Z]$/,''))).size===1; if(can&&!(n1===two.length&&n2===1)) o.f.push('areas one by one / together '+JSON.stringify(o.join)); } }
  // v1.52: military fixes of MIL.fix with the aerodrome prefix: PA-BRAVO / PI-RULFE written BRAVO / RULFE (IFR and VFR), found when pasted
  for (const rules of ['VM','IM']) { APP.fplPasteApply(f, `(FPL-TEST1-${rules}\n-2EUFI/M-SDFGRY/S\n-LIPS1000\n-N0420F150 BRAVO RULFE\n-LIPS0100)`); const R3=APP.routeOf(f);
    if(R3.pts.map(p=>p.id).join(' ')!=='PA-BRAVO PI-RULFE') o.f.push(rules+' paste BRAVO RULFE '+R3.pts.map(p=>p.id));
    APP.routeInsertAt(f,{id:'',name:'4530N01230E',pos:[45.5,12.5],k:''},1); const P3=APP.fplBuild(f); if(!/ BRAVO 4530N01230E RULFE$/.test(P3.out.f15.replace(/ DCT/g,''))) o.f.push(rules+' f15 '+P3.out.f15);
    if(/PA-|PI-|4532N01255E/.test(P3.out.f15)) o.f.push(rules+' prefix or coordinates '+P3.out.f15); if(R3.pts[0].name!=='BRAVO') o.f.push('leg name '+R3.pts[0].name); APP.fplPasteUndo(f); }
  { const zs=APP.LIB().filter(z=>/^LI-R49[A-F]$/.test(z.id)); if(zs.length===6&&APP.areaJoinTok(zs)!=='LIR49ABCDEF') o.f.push('areas together '+APP.areaJoinTok(zs)); if(APP.areaJoinTok(APP.LIB().filter(z=>/^LI-R(21A|49A)$/.test(z.id)))!==null) o.f.push('different stems joined'); }
  return o; });
fail.push(...r.f); console.log(JSON.stringify({p1:r.p1,f15:r.f15,f18:r.f18,join:r.join,n:r.nAreas}));
// UI: no-DCT checkbox checked by default on a VFR plan
await page.evaluate(id=>{ const f=APP.S.t.flights.find(x=>x.id===id); APP.fplPasteApply(f,'(FPL-GRAPP02-VO\n-01AMX/M-ULVIT/C\n-LIPS0955\n-N0420F195 GATE EST SPRESIANO LIR49A\n-LIPH0100 LIPA\n-OPR/ITAF)'); APP.TAB='fpl'; APP.S.fplSel=id; APP.renderAll(); }, r.fid);
const ck=await page.$eval(`[data-fplnodct="${r.fid}"]`, e=>e.checked).catch(()=>null); if(ck!==true) fail.push('no-DCT not checked by default on VFR: '+ck);
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
