import fs from 'node:fs';
import {mean,signP} from './core.mjs';
const G=[0,10,25,50,100,150],A=['H','R','F','S'],d={};
for(const a of A)d[a]=Array.from({length:20},(_,i)=>JSON.parse(fs.readFileSync(new URL(`./results3c/${a}_${i+201}.json`,import.meta.url))));
const auc=x=>mean(G.slice(1).map(g=>x.curve[g]));
const cmp=(a,b,f=auc)=>{let w=0,l=0;d[a].forEach((x,i)=>{const u=f(x),v=f(d[b][i]);if(u>v)w++;else if(u<v)l++});return{diff:+(mean(d[a].map(f))-mean(d[b].map(f))).toFixed(3),wins:w,losses:l,p:+signP(w,l).toPrecision(3)}};
const out={arms:{}};
for(const a of A)out.arms[a]={curve:Object.fromEntries(G.map(g=>[g,+mean(d[a].map(x=>x.curve[g])).toFixed(2)])),auc:+mean(d[a].map(auc)).toFixed(2),
  goodShare:+mean(d[a].map(x=>x.goodOps)).toFixed(3),seedsBestGood:d[a].reduce((s,x)=>s+x.bestGood,0)};
out.gates={'H-R':cmp('H','R'),'F-R':cmp('F','R'),'S-F':cmp('S','F'),'S-R':cmp('S','R')};
fs.writeFileSync(new URL('./stage3c_results.json',import.meta.url),JSON.stringify(out,null,2));
console.log(JSON.stringify(out));
