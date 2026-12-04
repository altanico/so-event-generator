const ENV = require('./_env.js');
// v1.49: OAT work area in field 15 drawn as a route point at its centre, option "Rotta senza DCT",
// Export tab map = overview of the event (no navigation points, flight-plan tracks, selectable layers), intro / background split (staff 4 Dec)
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1300,height:900}})).newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1200); const fail=[];
const r=await page.evaluate(async()=>{ const o={f:[]}; await APP.navInit();
  APP.S.custom=[]; APP.setTheatre('NE'); APP.S.resMode='auto'; APP.setEvents(['AEW','ID']); APP.generateGeneric(); APP.S.roster={pilots:[],controllers:[]}; APP.parseLines('2x EF-2000\n2x EF-2000\n2x F-35A\n1x G550 CAEW\n1x C-27J'); APP.tailor(); APP.renderAll();
  const t=APP.S.t; let f=null, s=null; for (const x of t.flights) { const q=APP.fplSuggest(x); if (q.oat && q.aid && q.W.kind!=='ROUTE' && q.W.areas.some(z=>z.poly)) { f=x; s=q; break; } }
  if(!f) { o.f.push('no OAT flight with a work area: '+t.flights.map(x=>{const q=APP.fplSuggest(x); return x.task+':'+q.oat+':'+q.aid+':'+q.W.kind;}).join(' ')); return o; }
  const z=s.W.areas.find(z=>z.poly), base=APP.ap(f.base), cen=[z.poly.reduce((a,p)=>a+p[0],0)/z.poly.length, z.poly.reduce((a,p)=>a+p[1],0)/z.poly.length];
  // two route points outside the area: one towards it, one on the way back
  const p1=[(base[0]*2+cen[0])/3+0.05,(base[1]*2+cen[1])/3], p2=[(base[0]+cen[0]*2)/3-0.6,(base[1]+cen[1]*2)/3-0.6];
  APP.routeInsertAt(f,{id:'',name:'PTA',pos:p1,k:''},0); APP.routeInsertAt(f,{id:'',name:'PTB',pos:p2,k:''},1);
  let P=APP.fplBuild(f); const R=APP.routeOf(f); o.aid=s.aid; o.pts=R.pts.map(p=>p.name+(p.area?'*':'')); o.f15=P.out.f15; o.legs=APP.routeLegs(f).map(l=>l.from+'>'+l.to);
  const ap=R.pts.find(p=>p.area); if(!ap) o.f.push('no area point '+JSON.stringify(o.pts)); else { if(Math.abs(ap.pos[0]-cen[0])>1e-6||Math.abs(ap.pos[1]-cen[1])>1e-6) o.f.push('area point not at the centre'); }
  if(!o.f15.includes(s.aid.split(' ')[0])) o.f.push('area not in field 15 '+o.f15);
  if((o.f15.match(new RegExp(s.aid.split(' ')[0],'g'))||[]).length!==1) o.f.push('area twice in field 15 '+o.f15);
  if(!o.legs.some(l=>l.endsWith('>'+ap.name))||!o.legs.some(l=>l.startsWith(ap.name+'>'))) o.f.push('area not a leg step '+o.legs);
  APP.fplBuild(f); if(APP.routeOf(f).pts.filter(p=>p.area).length!==1) o.f.push('area point duplicated on rebuild');
  // no DCT
  APP.fplMan(f).noDct=true; const P2=APP.fplBuild(f); o.f15n=P2.out.f15; if(/\bDCT\b/.test(P2.out.f15)) o.f.push('DCT still there '+P2.out.f15); if(P2.out.f15.split(' ').length!==4) o.f.push('points lost '+P2.out.f15);
  APP.fplMan(f).noDct=false; if(!/\bDCT\b/.test(APP.fplBuild(f).out.f15)) o.f.push('DCT not back');
  o.fid=f.id; return o; });
fail.push(...(r.f||[])); console.log(JSON.stringify({aid:r.aid,pts:r.pts,f15:r.f15,f15n:r.f15n}));
// checkbox in the flight-plan panel
await page.evaluate(id=>{ APP.TAB='fpl'; APP.S.fplSel=id; APP.renderAll(); }, r.fid);
const cb=await page.$(`[data-fplnodct="${r.fid}"]`); if(!cb) fail.push('no "Rotta senza DCT" checkbox'); else { await page.click(`[data-fplnodct="${r.fid}"]`); await page.waitForTimeout(200);
  const t=await page.evaluate(id=>document.querySelector(`[data-fpltxt="${id}"]`).textContent, r.fid); if(/\bDCT\b/.test(t)) fail.push('checkbox: DCT still in the plan'); }
// v1.50: pasted plan with the area in field 15, "Rotta senza DCT" on a pasted plan, area from the point search
const ps=await page.evaluate(id=>{ const o={f:[]}, f=APP.S.t.flights.find(x=>x.id===id), aid=APP.fplSuggest(f).aid.split(' ')[0];
  APP.fplPasteApply(f, `N0420F250 4551N01220E DCT ${aid} DCT 4519N01158E`); let P=APP.fplBuild(f); const R=APP.routeOf(f);
  o.pts=R.pts.map(p=>p.name+(p.area?'*':'')); if(R.pts.length!==3||!R.pts[1].area) o.f.push('pasted area not a route point '+o.pts);
  if((P.out.f15.match(new RegExp(aid,'g'))||[]).length!==1) o.f.push('pasted f15 '+P.out.f15); if(P.warn.some(w=>w.includes(aid))) o.f.push('area reported as unknown');
  APP.fplMan(f).noDct=true; P=APP.fplBuild(f); if(/\bDCT\b/.test(P.out.f15)||!P.out.f15.includes(aid)) o.f.push('pasted no-DCT '+P.out.f15);
  APP.fplMan(f).noDct=false; if(!/\bDCT\b/.test(APP.fplBuild(f).out.f15)) o.f.push('pasted DCT not back');
  // v1.50.1: paste, then edit the route on the map -> field 15 follows the route, the other pasted fields stay
  APP.fplPasteApply(f, `(FPL-PASTE1-VM\n-2/EUFI/M-SDFGRY/S\n-${'LIPS'}1900\n-N0420F250 4551N01220E DCT ${aid} DCT 4519N01158E\n-LIPS0130\n-STS/STATE RMK/PASTED)`);
  const f7a=APP.fplBuild(f).out.f7; APP.routeInsertAt(f,{id:'',name:'PTC',pos:[45.2,12.0],k:''},3); P=APP.fplBuild(f);
  if(!P.out.f15.includes('4512N01200E')&&!/ PTC( |$)/.test(P.out.f15)) o.f.push('map edit not in field 15 '+P.out.f15); /* v1.51: on VFR legs a named point is written by its name */ if(P.out.f7!==f7a||f7a!=='PASTE1') o.f.push('pasted field 7 lost '+f7a+'/'+P.out.f7);
  if(!P.warn.some(w=>/modificato sulla mappa/.test(w))) o.f.push('no note on the edited pasted plan');
  // several areas written together (LIR21AB = R21A + R21B) are one route point
  const z2=APP.LIB().filter(z=>/^LI-R21[AB]$/.test(z.id)); if(z2.length===2){ APP.fplPasteApply(f,'N0420F250 4551N01220E DCT LIR21AB DCT 4519N01158E'); const R2=APP.routeOf(f); if(!R2.pts.some(p=>p.area&&p.name==='LIR21AB')) o.f.push('LIR21AB not read '+R2.pts.map(p=>p.name)); if(APP.fplBuild(f).warn.some(w=>/LIR21AB/.test(w))) o.f.push('LIR21AB reported as unknown'); }
  APP.fplPasteApply(f, `N0420F250 4551N01220E DCT ${aid} DCT 4519N01158E`); APP.fplMan(f).noDct=true; o.aid=aid; return o; }, r.fid);
fail.push(...ps.f);
await page.evaluate(id=>{ APP.TAB='fpl'; APP.S.fplSel=id; APP.renderAll(); }, r.fid);
if(!(await page.$(`[data-fplnodct="${r.fid}"]`))) fail.push('no-DCT checkbox hidden on a pasted plan');
// v1.50.2: a field 15 typed by hand (or pasted before) that no longer matches the map: button "Usa la rotta della mappa"; a map edit replaces it
await page.evaluate(id=>{ const f=APP.S.t.flights.find(x=>x.id===id); APP.fplPasteUndo(f); APP.fplMan(f).f15='N0420F250 GATE EAST GATE SOUTH ROSKA'; APP.S.fplSel=id; APP.renderAll(); }, r.fid);
const bm=await page.$(`[data-fpl15map="${r.fid}"]`); if(!bm) fail.push('no "Usa la rotta della mappa" button'); else { await bm.click(); await page.waitForTimeout(200);
  const st=await page.evaluate(id=>{ const f=APP.S.t.flights.find(x=>x.id===id), P=APP.fplBuild(f); return { man:APP.fplMan(f).f15, f15:P.out.f15, gen:P.sug.f15 }; }, r.fid);
  if(st.man!=null||st.f15.includes('GATE SOUTH')) fail.push('button did not use the map route '+JSON.stringify(st)); }
const ed=await page.evaluate(id=>{ const f=APP.S.t.flights.find(x=>x.id===id); APP.fplMan(f).f15='N0420F250 TYPED BY HAND'; APP.routeInsertAt(f,{id:'',name:'PTD',pos:[45.3,12.1],k:''},1); const P=APP.fplBuild(f); return { f15:P.out.f15, warn:P.warn }; }, r.fid);
if(/TYPED BY HAND/.test(ed.f15)||!ed.f15.includes('4518N01206E')) fail.push('map edit did not replace the typed field 15 '+ed.f15); if(!ed.warn.some(w=>/sostituito dalla rotta/.test(w))) fail.push('no note after replacing the typed field 15');

// point search on another flight: the area is offered and added where the user puts it, deletable
const g=await page.evaluate(()=>{ const f=APP.S.t.flights.find(x=>!APP.routeHas(x)&&x.task!=='AEW')||APP.S.t.flights[1]; APP.S.fplSel=f.id; APP.TAB='fpl'; APP.renderAll(); return f.id; });
await page.fill(`[data-fplq="${g}"]`, ps.aid.slice(0,5)); await page.waitForTimeout(200);
const ab=await page.$(`#fplres-${g} [data-fpladd^="${g}|a|"]`); if(!ab) fail.push('area not offered by the point search'); else { await ab.click(); await page.waitForTimeout(200);
  const st=await page.evaluate(id=>{ const R=APP.routeOf(APP.S.t.flights.find(x=>x.id===id)); return R.pts.map(p=>({n:p.name,a:!!p.area,m:!!p.man})); }, g);
  if(!st.some(p=>p.a&&p.m)) fail.push('area from the search not in the route '+JSON.stringify(st));
  const del=await page.$(`[data-rpdel="${g}|${st.findIndex(p=>p.a)}"]`); if(!del) fail.push('manual area point not deletable'); }
// Export tab: overview – no navigation points, flight-plan tracks drawn, layers selectable
const ov=await page.evaluate(()=>{ const o={}; APP.S.navOn=true; const cnt={n:0,area:0}; const L0=window.L, wrap=k=>{ const f=L0[k]; L0[k]=function(a,b){ cnt.n++; if(b&&b.color==='#7c3aed') cnt.area++; return f.apply(this,arguments); }; return ()=>{L0[k]=f;}; };
  const un=['circleMarker','marker','polyline','polygon'].map(wrap);
  APP.TAB='fpl'; APP.renderAll(); cnt.n=0; APP.drawMap(); o.fpl=cnt.n;
  APP.TAB='export'; APP.renderAll(); cnt.n=0; cnt.area=0; APP.drawMap(); o.exp=cnt.n; o.area=cnt.area; o.ov=APP.mapOv(); o.lays=APP.mapLayList().map(x=>x[0]);
  APP.S.mapLay={}; APP.mapLayList().forEach(([k])=>APP.S.mapLay[k]=false); cnt.n=0; APP.drawMap(); o.none=cnt.n; APP.S.mapLay={};
  un.forEach(f=>f()); o.ui=document.querySelectorAll('[data-maplay]').length; return o; });
console.log(JSON.stringify(ov));
if(!ov.ov) fail.push('export overview off'); if(!(ov.exp<ov.fpl)) fail.push('navigation points still drawn on Export '+ov.exp+' vs '+ov.fpl);
if(!ov.area) fail.push('area of the route not highlighted on Export'); if(!ov.lays.includes('fpl')||!ov.lays.includes('res')) fail.push('layers '+ov.lays);
if(!(ov.none<ov.exp)) fail.push('layers not switchable'); if(ov.ui!==ov.lays.length) fail.push('layer checkboxes '+ov.ui);
// intro and background switched separately in the masterplan mask
const m=await page.evaluate(()=>{ const html=document.querySelector('#panel').innerHTML; return { intro:/data-mps="intro"/.test(html), bg:/data-mps="bg"/.test(html), lab:/Testo introduttivo e background/.test(html) }; });
if(!m.intro||!m.bg||m.lab) fail.push('intro / background mask '+JSON.stringify(m));
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
