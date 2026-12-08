/* Безголовий запуск серії seed: node scripts/series_cli.cjs <контроль> <seed-ів> <кроків> <звіт.json> [ключ=значення …] [html=index.html]
   Контролі: neutral | noadh | noweb | nogene | plain. Ключі: gain cost div mut cap env loop drift adh hmut nc hgt web gmut start(1|3) off(зсув seed).
   Той самий seed і конфігурація дають побітово однаковий звіт (поле reportHash). */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const [ctrl,n,steps,out,...kv]=process.argv.slice(2);
(async()=>{
  const over={};let html='index.html';for(const s of kv){const[k,v]=s.split('=');if(k==='html')html=v;else over[k]=+v;}
  const b=await chromium.launch(),p=await b.newPage({viewport:{width:640,height:480}});
  p.on('pageerror',e=>console.log('ERR',e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());
  await p.goto('file://'+path.resolve(html));await p.waitForTimeout(500);
  const rep=await p.evaluate(async({ctrl,n,steps,over})=>{const S=window.__SUBIT__;S.state.running=false;
    const off=over.off||0,st=over.start;const o2={...over};delete o2.start;delete o2.off;
    Object.assign(S.EVO,{gain:0.03,cost:0.01,div:2,mut:0.05,cap:1500,env:0.5,loop:0.6,drift:0.1,adh:0.6,hmut:0,nc:0.5,hgt:0},o2);
    const start=st?(st===1?[27]:[27,42,5]):null;
    return await S.evoSeries(Array.from({length:+n},(_,i)=>off+101+i),+steps,ctrl,null,null,{start});},{ctrl,n,steps,over});
  fs.writeFileSync(out,JSON.stringify(rep));console.log('hash',rep.reportHash,'runs',rep.runs.A.length+rep.runs.C.length);
  await b.close();
})();
