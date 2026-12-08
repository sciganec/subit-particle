/* Самотести застосунку без браузерного інтерфейсу: node scripts/selftest.cjs [index.html]
   Потрібно: npm i --no-save playwright && npx playwright install chromium. Код виходу 1, якщо є невдалі тести. */
const {chromium}=require('playwright');const path=require('path');
(async()=>{
  const file=path.resolve(process.argv[2]||'index.html');
  const b=await chromium.launch(),p=await b.newPage({viewport:{width:1280,height:720}});
  let err=0;p.on('pageerror',e=>{err++;console.log('PAGEERR',e.message);});
  await p.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());
  await p.goto('file://'+file);await p.waitForTimeout(800);
  const rs=await p.evaluate(()=>window.__SUBIT__.runSelfTests());
  const bad=rs.filter(r=>r.status!=='PASS');
  console.log(`тестів: ${rs.length}, невдалих: ${bad.length}`);for(const r of bad)console.log(' ',r.id,r.status,r.detail);
  await b.close();process.exit(bad.length||err?1:0);
})();
