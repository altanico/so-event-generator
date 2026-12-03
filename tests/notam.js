const ENV = require('./_env.js');
// v1.45: NOTAM – areas with the same limits / type / ATS unit in one NOTAM; a merged area has only its own NOTAM
const { chromium } = require(ENV.PW);
(async()=>{const b=await chromium.launch({executablePath:ENV.CHROME,args:['--no-sandbox']});const page=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const errs=[];page.on('pageerror',e=>errs.push('PAGEERR '+e.message));
await page.route('**/*',r=>{const u=r.request().url(); if(u.includes('leaflet.min.js'))return r.fulfill({path:ENV.LMOCK}); if(u.startsWith(ENV.BASE))return r.continue(); return r.abort();});
await page.goto(ENV.BASE+'/index.html#staff'); await page.waitForTimeout(1500); const fail=[];
const r=await page.evaluate(()=>{ const o={f:[]}; APP.S=APP.newScenario(); APP.S.kind='official'; APP.setTheatre('NE'); APP.setEvents(['ID']); APP.generateGeneric();
  const L=APP.LIB(), a=L.find(z=>z.id==='LI-R21A'), b2=L.find(z=>z.id==='LI-R21B'); if(!a||!b2) { o.f.push('R21A / R21B not in the data '+L.filter(z=>/R21/.test(z.id)).map(z=>z.id)); return o; }
  o.lim=[a.lower,a.upper,b2.lower,b2.upper].join();
  APP.S.resMode='manual'; APP.S.reserved=[a.id,b2.id]; APP.S.custom=[];
  let N=APP.notamList(); if(N.length!==1||!/LI R21A SARA, LI R21B SARA/.test(N[0].text)||!/AVOID THE AREAS/.test(N[0].text)) o.f.push('same limits → 1 NOTAM: '+N.length+' '+(N[0]&&N[0].text.split('\n')[3]));
  // a third area with different limits → separate
  const c=L.find(z=>z.type===a.type&&!z.custom&&z.id!==a.id&&z.id!==b2.id&&(z.lower!==a.lower||z.upper!==a.upper)&&z.type!=='COR'); if(c){ APP.S.reserved=[a.id,b2.id,c.id]; N=APP.notamList(); if(N.length!==2) o.f.push('different limits → 2 NOTAM: '+N.length); }
  // v1.46: same limits but far apart → separate NOTAMs; a chain of adjacent areas → one
  const key=z=>[z.type,z.lower,z.upper,(APP.zoneAts(z)||{}).unit||''].join('|'), cen=z=>[z.poly.reduce((a,p)=>a+p[0],0)/z.poly.length,z.poly.reduce((a,p)=>a+p[1],0)/z.poly.length], km=(p,q)=>Math.hypot((p[0]-q[0])*111,(p[1]-q[1])*111*Math.cos(p[0]*Math.PI/180));
  const pub=L.filter(z=>!z.custom&&z.type!=='COR'&&z.type!=='P'&&z.poly&&z.poly.length>2);
  let far=null; for(const x of pub){ for(const y of pub){ if(x!==y&&key(x)===key(y)&&km(cen(x),cen(y))>150){ far=[x,y]; break; } } if(far) break; }
  if(far){ APP.S.reserved=far.map(z=>z.id); APP.S.custom=[]; N=APP.notamList(); if(N.length!==2) o.f.push('far apart, same limits → 2 NOTAM: '+N.length+' '+far.map(z=>z.id)); } else o.f.push('no far pair found in the data');
  const touch=(A,B)=>A.poly.some(p=>B.poly.some(q=>km(p,q)<1.5)); let chain=null;
  for(const x of pub){ for(const y of pub){ if(x===y||key(x)!==key(y)||!touch(x,y)) continue; for(const z of pub){ if(z===x||z===y||key(z)!==key(x)||!touch(y,z)||touch(x,z)) continue; chain=[x,y,z]; break; } if(chain) break; } if(chain) break; }
  if(chain){ APP.S.reserved=chain.map(z=>z.id); N=APP.notamList(); if(N.length!==1) o.f.push('chain of adjacent areas → 1 NOTAM: '+N.length+' '+chain.map(z=>z.id)); } else o.chain='no chain in the data';
  APP.S.custom=[];
  // merged area of the two → 1 NOTAM (only the merged one)
  APP.S.reserved=[a.id,b2.id]; const m=APP.cusFromParts([a.id,b2.id]); N=APP.notamList(); if(N.length!==1||!/FORMED BY LI R21A SARA, LI R21B SARA/.test(N[0].text)) o.f.push('merged → 1 NOTAM: '+N.length+' '+N.map(n=>n.text.split('\n')[3].slice(0,80)).join(' / '));
  if(!/^\([A-Z]\d{4}\/\d{2} NOTAMN\nQ\) [A-Z]{4}\/Q[A-Z]{4}\/IV\/BO\/W\/\d{3}\/\d{3}\/\d{4}[NS]\d{5}[EW]\d{3}/.test(N[0].text)) o.f.push('format '+N[0].text.split('\n')[1]);
  return o; });
fail.push(...r.f); if(errs.length) fail.push(...errs);
console.log(fail.length?'FAIL\n'+fail.join('\n'):'PASS notam'); await b.close(); process.exit(fail.length?1:0);})();
