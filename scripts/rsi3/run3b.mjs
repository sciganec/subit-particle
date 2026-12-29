import fs from 'node:fs';
import {rng,int,episode,solve,randomMu,correctRule,mean} from './core.mjs';
import {run as op,isGood,HAND,L} from './operator.mjs';
const [arm,seed]=[process.argv[2],+process.argv[3]],G=+(process.argv[4]??150);
const CHECK=[0,10,25,50,100,150],held=Array.from({length:200},(_,i)=>930000+i).map(episode);
const AFF=Array.from({length:64},(_,c)=>c).filter(c=>((c&3)+((c>>2)&3)+((c>>4)&3))%4===1);
const r=rng(seed*1000+{H:5,R:6,F:7,S:8}[arm]),init=rng(seed+5000);
const field=(o,v)=>op(o,v[0],v[1],v[2]);
const randOp=g=>Array.from({length:L},()=>int(g,64));
function varyOp(o){ // спільне для F і S; R і H оператор не успадковують
  const n=o.slice();if(r()>=0.3)return n;
  const j=int(r,L);
  n[j]=(arm==='S'&&r()<0.5)?op(o,o[int(r,L)],o[int(r,L)],o[int(r,L)]):int(r,64);
  return n;
}
function pick(list,n){const a=list.slice(),o=[];while(o.length<n&&a.length)o.push(a.splice(int(r,a.length),1)[0]);return o}
let changed=0,made=0;
function mutate(t){
  if(r()<0.5){for(let n=1+int(r,4);n>0;n--)t[int(r,64)]=int(r,64)}
  else for(let n=1+int(r,2);n>0;n--){const k=int(r,16);for(let f=0;f<4;f++)t[4*k+f]=int(r,64)}
}
function child(p){
  const t=p.mu.slice(),used=[...Array(16).keys()].filter(k=>p.stats[k]>0);
  const o=(arm==='F'||arm==='S')?varyOp(p.op):p.op;
  if(r()<0.5||used.length<2)mutate(t);
  else{
    const free=[...Array(16).keys()].filter(k=>!p.stats[k]);
    for(const k of pick(free.length?free:[...Array(16).keys()],1+int(r,2))){
      const use=arm==='H'?HAND:arm==='R'?randOp(r):o;
      const src=[0,1,2].map(()=>used[int(r,used.length)]);
      for(let f=0;f<4;f++)t[4*k+f]=field(use,src.map(x=>p.mu[4*x+f]));
    }
  }
  made++;for(let i=0;i<64;i++)if(t[i]!==p.mu[i])changed++;
  return {mu:t,op:o};
}
const evaluate=({mu,op:o},tasks)=>{const stats=new Array(16).fill(0);return{mu,stats,op:o,fit:mean(tasks.map(e=>solve(mu,e,300,16,stats)))}};
let pop=Array.from({length:20},()=>({mu:randomMu(init),op:randOp(init)}));
const curve={},info={};let goodOps=0;
for(let g=0;g<=G;g++){
  const tasks=Array.from({length:8},(_,i)=>episode(seed*100000+g*8+i));
  pop=pop.map(p=>evaluate(p,tasks)).sort((a,b)=>b.fit-a.fit);
  if(CHECK.includes(g)){const b=pop[0];curve[g]=mean(held.map(e=>solve(b.mu,e)));
    info[g]=new Set([...Array(16).keys()].filter(k=>correctRule(b.mu,k)).map(k=>b.mu.slice(4*k,4*k+4).join())).size}
  if(g===G){goodOps=mean(pop.map(p=>+isGood(arm==='H'?HAND:p.op)));break;}
  const elite=pop.slice(0,5);
  pop=elite.concat(Array.from({length:15},()=>child(elite[int(r,5)])));
}
fs.mkdirSync(new URL('./results3b/',import.meta.url),{recursive:true});
fs.writeFileSync(new URL(`./results3b/${arm}_${seed}.json`,import.meta.url),JSON.stringify({arm,seed,curve,correctDistinct:info,changedPerChild:changed/made,goodOps}));
