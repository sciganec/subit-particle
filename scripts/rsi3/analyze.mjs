import fs from 'node:fs';
import {mean,signP} from './core.mjs';
const G=[0,10,25,50,100,150],A=['M','C','E','S'],d={};
for(const a of A)d[a]=Array.from({length:20},(_,i)=>JSON.parse(fs.readFileSync(new URL(`./results/${a}_${i+1}.json`,import.meta.url))));
const auc=x=>mean(G.slice(1).map(g=>x.curve[g]));
const cmp=(x,y)=>{let w=0,l=0;x.forEach((v,i)=>{if(v>y[i])w++;else if(v<y[i])l++});return{diff:+(mean(x)-mean(y)).toFixed(3),wins:w,losses:l,p:+signP(w,l).toPrecision(3)}};
const out={arms:{}};
for(const a of A)out.arms[a]={curve:Object.fromEntries(G.map(g=>[g,+mean(d[a].map(x=>x.curve[g])).toFixed(2)])),
  correct150:+mean(d[a].map(x=>x.correctDistinct[150])).toFixed(2),auc:+mean(d[a].map(auc)).toFixed(2),changed:+mean(d[a].map(x=>x.changedPerChild)).toFixed(2)};
out.gate2=cmp(d.M.map(x=>x.curve[150]),d.M.map(x=>x.curve[0]));
out.gate3=Object.fromEntries(['M','C','E'].map(a=>['S-'+a,cmp(d.S.map(auc),d[a].map(auc))]));
out.other={'E-M':cmp(d.E.map(auc),d.M.map(auc)),'E-C':cmp(d.E.map(auc),d.C.map(auc)),'C-M':cmp(d.C.map(auc),d.M.map(auc)),'S-E_at150':cmp(d.S.map(x=>x.curve[150]),d.E.map(x=>x.curve[150]))};
fs.writeFileSync(new URL('./stage3_results.json',import.meta.url),JSON.stringify(out,null,2));
console.log(JSON.stringify(out));
