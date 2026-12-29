import fs from 'node:fs';
import {rng,int,episode,solve,randomMu,correctRule,mean} from './core.mjs';
const [arm,seed]=[process.argv[2],+process.argv[3]],G=+(process.argv[4]??150);
const CHECK=[0,10,25,50,100,150],held=Array.from({length:200},(_,i)=>920000+i).map(episode);
const AFF=Array.from({length:64},(_,c)=>c).filter(c=>((c&3)+((c>>2)&3)+((c>>4)&3))%4===1);
const r=rng(seed*1000+{M:1,C:2,E:3,S:4}[arm]),init=rng(seed+5000);
function combine(c,vals){let out=0;for(let d=0;d<3;d++){let s=0;for(let j=0;j<3;j++)s+=((c>>(2*j))&3)*((vals[j]>>(2*d))&3);out|=(s&3)<<(2*d)}return out}
function pick(list,n){const a=list.slice(),o=[];while(o.length<n&&a.length)o.push(a.splice(int(r,a.length),1)[0]);return o}
let changed=0,made=0;
function mutate(t){
  if(r()<0.5){for(let n=1+int(r,4);n>0;n--)t[int(r,64)]=int(r,64)}
  else for(let n=1+int(r,2);n>0;n--){const k=int(r,16);for(let f=0;f<4;f++)t[4*k+f]=int(r,64)}
}
function child(p){
  const t=p.mu.slice(),used=[...Array(16).keys()].filter(k=>p.stats[k]>0);
  if(r()<0.5||(arm!=='M'&&used.length<2))mutate(t);
  else{
    const free=[...Array(16).keys()].filter(k=>!p.stats[k]);
    for(const k of pick(free.length?free:[...Array(16).keys()],1+int(r,2))){
      if(arm==='M'){for(let f=0;f<4;f++)t[4*k+f]=int(r,64);continue}
      const src=[0,1,2].map(()=>used[int(r,used.length)]);
      const c=arm==='E'?AFF[int(r,AFF.length)]:arm==='S'?p.mu[4*used[int(r,used.length)]]:0;
      for(let f=0;f<4;f++)t[4*k+f]=arm==='C'?p.mu[4*used[int(r,used.length)]+f]:combine(c,src.map(s=>p.mu[4*s+f]));
    }
  }
  made++;for(let i=0;i<64;i++)if(t[i]!==p.mu[i])changed++;
  return t;
}
const evaluate=(mu,tasks)=>{const stats=new Array(16).fill(0);return{mu,stats,fit:mean(tasks.map(e=>solve(mu,e,300,16,stats)))}};
let pop=Array.from({length:20},()=>({mu:randomMu(init)}));
const curve={},info={};
for(let g=0;g<=G;g++){
  const tasks=Array.from({length:8},(_,i)=>episode(seed*100000+g*8+i));
  pop=pop.map(p=>evaluate(p.mu,tasks)).sort((a,b)=>b.fit-a.fit);
  if(CHECK.includes(g)){const b=pop[0];curve[g]=mean(held.map(e=>solve(b.mu,e)));
    info[g]=new Set([...Array(16).keys()].filter(k=>correctRule(b.mu,k)).map(k=>b.mu.slice(4*k,4*k+4).join())).size}
  if(g===G)break;
  const elite=pop.slice(0,5);
  pop=elite.concat(Array.from({length:15},()=>({mu:child(elite[int(r,5)])})));
}
fs.mkdirSync(new URL('./results/',import.meta.url),{recursive:true});
fs.writeFileSync(new URL(`./results/${arm}_${seed}.json`,import.meta.url),JSON.stringify({arm,seed,curve,correctDistinct:info,changedPerChild:changed/made}));
