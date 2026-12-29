import fs from 'node:fs';
import {rng,int,episode,solve,randomMu,mean} from './core.mjs';
import {run as op,isGood,HAND,L} from './operator.mjs';
const [arm,seed]=[process.argv[2],+process.argv[3]],G=+(process.argv[4]??150);
const CHECK=[0,10,25,50,100,150],held=Array.from({length:200},(_,i)=>940000+i).map(episode);
const r=rng(seed*1000+{H:9,R:10,F:11,S:12}[arm]),init=rng(seed+5000);
const randOp=g=>Array.from({length:L},()=>int(g,64));
const pick=(list,n)=>{const a=list.slice(),o=[];while(o.length<n&&a.length)o.push(a.splice(int(r,a.length),1)[0]);return o};
const entry=code=>({code,hits:0,uses:0}),score=e=>e.hits/(e.uses+4);
const best=list=>list.reduce((a,b)=>score(b)>score(a)?b:a);
function mutate(t){
  if(r()<0.5){for(let n=1+int(r,4);n>0;n--)t[int(r,64)]=int(r,64)}
  else for(let n=1+int(r,2);n>0;n--){const k=int(r,16);for(let f=0;f<4;f++)t[4*k+f]=int(r,64)}
}
let popOps=[];
function child(p){
  const t=p.mu.slice(),used=[...Array(16).keys()].filter(k=>p.stats[k]>0),tags=[];
  if(r()<0.5||used.length<2){mutate(t);return{mu:t,tags}}
  const pooled=arm==='F'||arm==='S';
  const e=pooled?(r()<0.5?best(popOps):popOps[int(r,popOps.length)]):null;
  const free=[...Array(16).keys()].filter(k=>!p.stats[k]);
  const old=new Set([...Array(16).keys()].map(k=>p.mu.slice(4*k,4*k+4).join()));
  for(const k of pick(free.length?free:[...Array(16).keys()],1+int(r,2))){
    const code=arm==='H'?HAND:arm==='R'?randOp(r):e.code;
    const src=[0,1,2].map(()=>used[int(r,used.length)]);
    for(let f=0;f<4;f++){const v=src.map(x=>p.mu[4*x+f]);t[4*k+f]=op(code,v[0],v[1],v[2])}
    if(e)tags.push({k,e,novel:!old.has(t.slice(4*k,4*k+4).join())});
  }
  return{mu:t,tags};
}
function evaluate({mu,tags},tasks){
  const stats=new Array(16).fill(0),fit=mean(tasks.map(e=>solve(mu,e,300,16,stats)));
  for(const {k,e,novel} of tags){e.uses++;if(novel&&stats[k]>0)e.hits++}
  return{mu,stats,fit,tags:[]};
}
function refresh(){
  const worst=popOps.filter(e=>e.uses>=2).sort((a,b)=>score(a)-score(b)).slice(0,8),rest=popOps.filter(e=>!worst.includes(e));
  const fresh=worst.map(()=>{
    const a=rest[int(r,rest.length)],b=rest[int(r,rest.length)],o=(score(b)>score(a)?b:a).code,n=o.slice(),j=int(r,L);
    n[j]=(arm==='S'&&r()<0.5)?op(o,o[int(r,L)],o[int(r,L)],o[int(r,L)]):int(r,64);
    return entry(n);
  });
  popOps=rest.concat(fresh);
}
let pop=Array.from({length:20},()=>({mu:randomMu(init),tags:[]}));
popOps=Array.from({length:20},()=>entry(randOp(init)));
const curve={};let goodOps=0,bestGood=0;
for(let g=0;g<=G;g++){
  const tasks=Array.from({length:8},(_,i)=>episode(seed*100000+g*8+i));
  pop=pop.map(p=>evaluate(p,tasks)).sort((a,b)=>b.fit-a.fit);
  if(CHECK.includes(g))curve[g]=mean(held.map(e=>solve(pop[0].mu,e)));
  if(g===G){if(arm==='F'||arm==='S'){goodOps=mean(popOps.map(e=>+isGood(e.code)));bestGood=+isGood(best(popOps).code)}break}
  if(g&&g%5===0&&(arm==='F'||arm==='S'))refresh();
  const elite=pop.slice(0,5);
  pop=elite.concat(Array.from({length:15},()=>child(elite[int(r,5)])));
}
fs.mkdirSync(new URL('./results3c/',import.meta.url),{recursive:true});
fs.writeFileSync(new URL(`./results3c/${arm}_${seed}.json`,import.meta.url),JSON.stringify({arm,seed,curve,goodOps,bestGood}));
