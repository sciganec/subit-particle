import fs from 'node:fs';
import {rng,episode,solve,handMu,randomMu,correctRule,mean,signP} from './core.mjs';
const tasks=Array.from({length:500},(_,i)=>910000+i).map(episode);
const run=mu=>tasks.map(e=>solve(mu,e));
const hand=handMu(),h=run(hand),none=tasks.map(e=>solve(hand,e,300,0));
const rr=Array.from({length:20},(_,i)=>run(randomMu(rng(100+i))));
const rand=h.map((_,j)=>mean(rr.map(x=>x[j])));
const cmp=(a,b)=>{let w=0,l=0;a.forEach((v,i)=>{if(v>b[i])w++;else if(v<b[i])l++});return{diff:mean(a)-mean(b),wins:w,losses:l,p:signP(w,l)}};
const out={handCorrectRules:Array.from({length:16},(_,k)=>correctRule(hand,k)).filter(Boolean).length,
  hand:mean(h),random:mean(rand),guess:mean(none),vsGuess:cmp(h,none),vsRandom:cmp(h,rand)};
out.pass=[out.vsGuess,out.vsRandom].every(c=>c.diff>=10&&c.p<0.01);
fs.writeFileSync(new URL('./stage1b_results.json',import.meta.url),JSON.stringify(out,null,2));
console.log(out);
