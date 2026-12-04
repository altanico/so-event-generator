const ENV = require('./_env.js');
// v1.49: briefings in PowerPoint or landscape PDF (same IVAO style), GCI pack in the briefing format with fillable [....] fields,
// controllers of the event only and type of control worked out from the mission (staff 4 Dec)
const { chromium } = require(ENV.PW); const { execSync } = require('child_process'); const fs = require('fs');
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});
const ctx=await b.newContext({acceptDownloads:true,viewport:{width:1300,height:900}});const page=await ctx.newPage();const errs=[];
page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url();
 if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.includes('pptxgen'))return r.fulfill({path:ENV.PPTX}); if(u.includes('pdf-lib.min.js'))return r.fulfill({path:ENV.PDFLIB});
 if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(900);
const fail=[];
const info=await page.evaluate(()=>{ APP.S.custom=[]; APP.setTheatre('NE'); APP.S.resMode='auto'; APP.setEvents(['AEW','ID']); APP.S.meta.auth=null; APP.generateGeneric();
  APP.S.roster={pilots:[],controllers:[{id:'c1',name:'Mario',pref:'GCI'}]}; APP.parseLines('2x EF-2000\n2x EF-2000\n2x F-35A\n1x G550 CAEW\n1x C-27J'); APP.tailor(); APP.renderAll();
  const t=APP.S.t; return { gci:!!t.gci, ctl:APP.gciControl(t), pos:APP.gciPositions(t).map(r=>r.map(c=>typeof c==='object'?c.t:c)), c2:t.c2.length, tasks:t.flights.map(f=>f.task) }; });
if(!info.gci) fail.push('no GCI material');
if(!info.ctl.length||info.ctl.some(r=>!/CONTROL/.test(r[1]))) fail.push('type of control '+JSON.stringify(info.ctl));
if(info.tasks.includes('QRA')&&!info.ctl.some(r=>/QRA/.test(r[0])&&r[1]==='CLOSE CONTROL'&&/TALLY \/ JUDY/.test(r[2]))) fail.push('QRA not close control');
if(info.tasks.includes('DCA')&&!info.ctl.some(r=>/LOOSE CONTROL/.test(r[1]))) fail.push('CAP not loose control');
if(info.pos.length!==info.c2||info.pos.some(r=>!r[2])) fail.push('positions '+JSON.stringify(info.pos)); if(!info.pos.every(r=>['-','Assigned','Airborne C2 (aircrew)'].includes(r[4]))) fail.push('staffed column '+JSON.stringify(info.pos.map(r=>r[4])));
if(info.pos.some(r=>/LIRO_CRC/.test(r[0]))&&info.pos.some(r=>/LIVK_CRC/.test(r[0]))&&info.c2<3) fail.push('hard-coded positions');
// PDF of every deck through the real button / export path
const dl=async(fn,name)=>{ const [d]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.evaluate(fn)]); await d.saveAs(name); return name; };
await page.evaluate(()=>{ APP.TAB='export'; APP.renderAll(); });
await page.selectOption('#deckfmt','pdf'); if(await page.evaluate(()=>APP.S.meta.deckFmt)!=='pdf') fail.push('format not saved');
await dl(()=>{ document.getElementById('pptbrief').click(); },'dk_brief.pdf');
const tb=execSync('pdftotext -layout dk_brief.pdf -').toString(); const np=(tb.match(/\f/g)||[]).length;
if(!/MISSION BRIEFING/.test(tb)||!/Task allocation|BLUE order of battle/.test(tb)||np<6) fail.push('brief PDF '+np+' pages');
if(/Mario/.test(tb)) fail.push('name in the briefing PDF');
const sz=execSync('pdfinfo dk_brief.pdf').toString(); if(!/Page size:\s+842 x 473/.test(sz)) fail.push('not landscape 16:9 '+sz.split('\n').find(l=>/size/.test(l)));
await dl(()=>{ document.getElementById('pptgen').click(); },'dk_gen.pdf'); if(!/SCENARIO OVERVIEW/.test(execSync('pdftotext dk_gen.pdf -').toString())) fail.push('generic PDF');
// GCI pack PDF: briefing format, positions + type of control, fillable fields
await dl(()=>{ document.getElementById('gcipack').click(); },'dk_gci.pdf');
const tg=execSync('pdftotext -layout dk_gci.pdf -').toString().replace(/[ \t]+/g,' ');
for (const k of ['GCI PACK','STAFF AND CONTROLLERS ONLY','Controllers and type of control','Positions of this event','Type of control for this mission','CLOSE CONTROL','RAMROD']) if(!tg.includes(k)) fail.push('GCI pack missing '+k);
if(/Positions IVAO Italia/.test(tg)) fail.push('old hard-coded positions line');
if(!/842 x 473/.test(execSync('pdfinfo dk_gci.pdf').toString())) fail.push('GCI pack not landscape');
const nf=await page.evaluate(async()=>{ const p=await APP.deckGci(); APP.S.meta.deckFmt='pdf'; const by=await APP.pdfDeckSave(p); const d=await PDFLib.PDFDocument.load(by); return d.getForm().getFields().length; });
if(nf<3) fail.push('fillable fields '+nf);
// PowerPoint of the same decks
await page.selectOption('#deckfmt','pptx');
await dl(()=>{ document.getElementById('gcipack').click(); },'dk_gci.pptx');
const z=execSync('unzip -l dk_gci.pptx').toString(); const ns=(z.match(/ppt\/slides\/slide\d+\.xml/g)||[]).length; if(ns<5) fail.push('GCI pptx slides '+ns);
const sx=execSync('unzip -p dk_gci.pptx ppt/slides/slide2.xml').toString(); if(!/Controllers and type of control/.test(sx)||!/0D2C99/.test(sx)) fail.push('GCI pptx slide 2');
await dl(()=>{ document.getElementById('pptbrief').click(); },'dk_brief.pptx'); const s1=execSync('unzip -p dk_brief.pptx ppt/slides/slide1.xml').toString(); if(!/MISSION BRIEFING/.test(s1)) fail.push('brief pptx cover');
const lay=execSync('unzip -p dk_brief.pptx ppt/slideLayouts/slideLayout2.xml ppt/slideLayouts/slideLayout3.xml 2>/dev/null || true').toString(); if(/0B1220|070C17/.test(lay)) fail.push('old dark theme');
if(errs.length) fail.push(...errs);
console.log(fail.length?'"err": '+fail.join(' | '):'checks ok'); console.log(errs.join('\n')||'no errors'); await b.close();})();
