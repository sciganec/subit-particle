// (s, ρ, μ): спільні означення. Субіт = 0..63 = три цифри ℤ₄.
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
export const int=(r,n)=>Math.floor(r()*n);
const dig=v=>[v&3,(v>>2)&3,(v>>4)&3];
const pack=(a,b,c)=>(a&3)|((b&3)<<2)|((c&3)<<4);
export const ADD=[],SUB=[],SCALE=[];
for(let a=0;a<64;a++){ADD[a]=[];SUB[a]=[];const x=dig(a);for(let b=0;b<64;b++){const y=dig(b);ADD[a][b]=pack(x[0]+y[0],x[1]+y[1],x[2]+y[2]);SUB[a][b]=pack(x[0]-y[0]+4,x[1]-y[1]+4,x[2]-y[2]+4)}}
for(let k=0;k<4;k++)SCALE[k]=Array.from({length:64},(_,a)=>{const x=dig(a);return pack(k*x[0],k*x[1],k*x[2])});

export function affineTask(seed){
  const r=rng(seed),M=[0,0,0].map(()=>int(r,64)),b=int(r,64); // M задано трьома стовпцями
  const f=new Uint8Array(64);
  for(let x=0;x<64;x++){let v=b;const d=dig(x);for(let i=0;i<3;i++)v=ADD[v][SCALE[d[i]][M[i]]];f[x]=v}
  return f;
}
function perm(r){const p=Array.from({length:64},(_,i)=>i);for(let i=63;i>0;i--){const j=int(r,i+1);[p[i],p[j]]=[p[j],p[i]]}return p}
const cache=new Map();
export function episode(seed){ // задача + спільні випадкові числа
  let e=cache.get(seed);
  if(!e){const r=rng(seed*7919+13);e={f:affineTask(seed),order:perm(r),guess:Array.from({length:64},()=>perm(r))};if(cache.size<5000)cache.set(seed,e)}
  return e;
}
// значення правила k таблиці t для адреси s за відомими V (−1 = невідомо); −1 = незастосовне
export function propose(t,k,s,V){
  const c=t[4*k];let v=0;
  for(let j=0;j<3;j++){const cj=(c>>(2*j))&3;if(!cj)continue;const u=V[SUB[s][t[4*k+1+j]]];if(u<0)return-1;v=ADD[v][SCALE[cj][u]]}
  return v;
}
export function solve(mu,ep,budget=300,rules=16,stats=null){
  const V=new Int8Array(64).fill(-1),T0=new Int32Array(64),T1=new Int32Array(64); // бітові маски перевірених значень
  let q=0,solved=0,next=0;
  const was=(s,v)=>(v<32?T0[s]>>>v:T1[s]>>>(v-32))&1;
  const ask=(s,v)=>{q++;if(v<32)T0[s]|=1<<v;else T1[s]|=1<<(v-32);if(ep.f[s]!==v)return false;V[s]=v;solved++;return true};
  const byRules=()=>{ // одна спроба за правилом; false, якщо жодне не застосовне
    for(let i=0;i<64;i++){const s=ep.order[i];if(V[s]>=0)continue;
      for(let k=0;k<rules;k++){const v=propose(mu,k,s,V);if(v<0||was(s,v))continue;if(ask(s,v)&&stats)stats[k]++;return true}}
    return false;
  };
  while(q<budget&&solved<64){
    if(byRules())continue;
    while(V[ep.order[next%64]]>=0)next++;
    const s=ep.order[next%64];
    for(const v of ep.guess[s]){if(was(s,v))continue;ask(s,v);break}
    // вгадуємо одну адресу до успіху; правила отримують чергу після кожного успіху
  }
  return solved;
}
export function handMu(){
  const e=[1,4,16],units=[...e,...e.map(x=>SCALE[3][x])],pairs=[];
  for(const a of e)for(const b of e)if(a<=b)pairs.push([a,b]);
  for(const a of units)for(const b of units)if(a<=b&&ADD[a][b]!==0&&!pairs.some(p=>p[0]===a&&p[1]===b))pairs.push([a,b]);
  const c=pack(1,1,3);
  return Uint8Array.from(pairs.slice(0,16).flatMap(([a,b])=>[c,a,b,ADD[a][b]]));
}
export const randomMu=r=>Uint8Array.from({length:64},()=>int(r,64));
export function correctRule(t,k){ // точне для всіх афінних f: Σc≡1 і Σc·d≡0
  const c=t[4*k];let sum=0,v=0;
  for(let j=0;j<3;j++){const cj=(c>>(2*j))&3;sum+=cj;if(cj&&!t[4*k+1+j])return false;v=ADD[v][SCALE[cj][t[4*k+1+j]]]}
  return sum%4===1&&v===0;
}
export function signP(wins,losses){const n=wins+losses;let p=0,l=-n*Math.LN2;for(let i=0;i<=n;i++){if(i>=wins)p+=Math.exp(l);l+=Math.log((n-i)/(i+1))}return Math.min(1,p)}
export const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
