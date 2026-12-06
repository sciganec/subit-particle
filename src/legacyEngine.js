
'use strict';
/* ============================================================
   Constants and limits (single source for UI, validator, tests)
   ============================================================ */
const ENGINE_VERSION='0.3.0';
const COMPAT_ENGINES=['0.1.5','0.1.6','0.1.7','0.2.0','0.2.1','0.3.0'];
const ONTOLOGY_VERSION='SUBIT-64';
const SCHEMA_VERSION=1;
const CONTEXTUAL_MODEL_VERSION='cross-product-v1';
const LIMITS={
  particles:[10,4000], radius:[5,500], maxSpeed:[0.05,50], simSpeed:[0.01,10],
  damping:[0.05,0.999], weight:[-2,2], matrix:[-10,10], world:[16,16384],
  genome:[-8,8], mutation:[0,1], f_cell:[1,16], f_divergence:[0,1.5],
};
const MIN_PARTICLES=LIMITS.particles[0], MAX_PARTICLES=LIMITS.particles[1];
const SEED_MAX=4294967295;
const BOUNDARIES=['TORUS','REFLECT'];
const ENGINES=['PAIR','FIELD'];
const FK=['cell'];
const FIELD_DEFAULTS={cell:6};
const LINEAGE_OPS=['random','mutate','cross','import','preset'];
const FIELD_CAP_K=6;   /* |field| <= FIELD_CAP_K * maxSpeed, enforced after every step */
const MODES=['SUBIT_CONTEXTUAL','SYMMETRIC','ASYMMETRIC','RANDOM','NEUTRAL'];
/* ε for the speed invariant: Float32 rounding of vx,vy gives ~1.2e-7 relative error; ε is 1e-6 relative.
   Anything larger is a real violation, not rounding. */
const SPEED_EPS_REL=1e-6;
const speedEps=m=>m*SPEED_EPS_REL+1e-9;

/* ============================================================
   Errors with defined codes
   ============================================================ */
class IntegrityError extends Error{constructor(code,msg){super(msg);this.name='IntegrityError';this.code=code;}}
const fail=(code,msg)=>{throw new IntegrityError(code,msg);};

/* ============================================================
   Float32 numerics
   ============================================================ */
const _f32=new Float32Array(1), _u32=new Uint32Array(_f32.buffer);
/* largest Float32 strictly below L (L > 0) */
function f32Below(L){const r=Math.fround(L);if(r<L)return r;_f32[0]=r;_u32[0]-=1;return _f32[0];}
function f32Value(v,name){
  if(typeof v!=='number')fail('E_TYPE',`${name}: очікується число, отримано ${v===null?'null':typeof v}`);
  if(!Number.isFinite(v))fail('E_NONFINITE',`${name}: не скінченне (${v})`);
  const f=Math.fround(v);
  if(!Number.isFinite(f))fail('E_F32_OVERFLOW',`${name}: переповнення Float32 (${v})`);
  return f;
}
function reqNum(v,name,min,max){
  if(v===undefined)fail('E_MISSING',`${name}: відсутнє`);
  if(typeof v!=='number')fail('E_TYPE',`${name}: очікується число, отримано ${v===null?'null':typeof v}`);
  if(!Number.isFinite(v))fail('E_NONFINITE',`${name}: не скінченне (${v})`);
  if(v<min||v>max)fail('E_RANGE',`${name}=${v} поза [${min}, ${max}]`);
  return v;
}
function reqInt(v,name,min,max){
  reqNum(v,name,min,max);
  if(!Number.isInteger(v))fail('E_NOT_INTEGER',`${name}: не ціле (${v})`);
  return v;
}
function reqSeed(v,name){
  if(v===undefined)fail('E_MISSING',`${name}: відсутнє`);
  if(typeof v!=='number')fail('E_SEED',`${name}: seed має бути числом, отримано ${v===null?'null':typeof v}`);
  if(!Number.isInteger(v)||v<0||v>SEED_MAX)fail('E_SEED',`${name}=${v} поза uint32 [0, ${SEED_MAX}]`);
  return v;
}
function reqObj(o,name){if(!o||typeof o!=='object'||Array.isArray(o))fail('E_STRUCT',`${name}: відсутній або не об'єкт`);return o;}
function reqEnum(v,list,name){
  if(v===undefined)fail('E_MISSING',`${name}: відсутнє`);
  if(typeof v!=='string'||!list.includes(v))fail('E_UNKNOWN_MODE',`Невідомий ${name}: ${JSON.stringify(v)}`);
  return v;
}
function parseSeedInput(s){
  if(typeof s!=='string')return null;
  const t=s.trim();if(!/^\d{1,10}$/.test(t))return null;
  const n=Number(t);return n<=SEED_MAX?n:null;
}

/* ============================================================
   SUBIT-64 and colour mapping (visual only)
   ============================================================ */
function decodeSubit(c){return{who:(c>>4)&3,where:(c>>2)&3,when:c&3};}
const COLOR_GROUPS=[
  {name:'Purple',hue:280,hex:'#9b6ddf'},{name:'Burgundy',hue:340,hex:'#b03a5b'},
  {name:'Red',hue:5,hex:'#e04a4a'},{name:'Orange',hue:25,hex:'#e89030'},
  {name:'Blue',hue:220,hex:'#4a8fe0'},{name:'Green',hue:140,hex:'#4ac27a'},
  {name:'Lime',hue:80,hex:'#a8d04a'},{name:'Yellow',hue:50,hex:'#e8d04a'},
];
let COLOR_MAPPING={
  id:'hypothesis-lowbit-v1',
  groupFor(code){const d=decodeSubit(code);return((d.who&1)<<2)|((d.where&1)<<1)|(d.when&1);},
};
const COLOR_STRINGS=new Array(16);
for(let g=0;g<8;g++){
  COLOR_STRINGS[g*2]=`hsl(${COLOR_GROUPS[g].hue},70%,46%)`;
  COLOR_STRINGS[g*2+1]=`hsl(${COLOR_GROUPS[g].hue},92%,66%)`;
}
const bucketForCode=c=>COLOR_MAPPING.groupFor(c)*2+((c>>5)&1);
const hopfApi=()=>window.__SUBIT_HOPF__;

/* ============================================================
   RNG
   ============================================================ */
function mulberry32(seed){let a=seed>>>0;return function(){
  a|=0;a=(a+0x6D2B79F5)|0;let t=a;t=Math.imul(t^(t>>>15),1|t);
  t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}

/* ============================================================
   State
   ============================================================ */
const WORLD={width:0,height:0,maxX:0,maxY:0};
function setWorld(w,h){WORLD.width=w;WORLD.height=h;WORLD.maxX=f32Below(w);WORLD.maxY=f32Below(h);invalidateGrid();}
const view={sx:1,sy:1};
const state={
  running:true,particleCount:1500,simSpeed:1.0,interactionRadius:60,damping:0.88,maxSpeed:2.2,
  boundary:'TORUS',interactionMode:'SUBIT_CONTEXTUAL',wWho:1.0,wWhere:0.8,wWhen:0.8,wCross:0.4,
  particleSeed:12345,matrixSeed:0x5EEDBEEF,
  engine:'PAIR',speciesSeed:0x5B17C0DE,
  f_cell:6,f_divergence:0.1,
};
let simStepCounter=0;
const matrix=new Float32Array(4096);
const P={capacity:0,count:0,x:null,y:null,vx:null,vy:null,fx:null,fy:null,code:null};
/* capacity === count by construction (spec 4.1) */
function allocParticles(n){
  P.capacity=n;P.count=n;
  P.x=new Float32Array(n);P.y=new Float32Array(n);P.vx=new Float32Array(n);P.vy=new Float32Array(n);
  P.fx=new Float32Array(n);P.fy=new Float32Array(n);P.code=new Uint8Array(n);
}

/* ============================================================
   Pure generators (used by live code and by PREPARE)
   ============================================================ */
function generateParticles(n,seed,W,H){
  const rng=mulberry32(seed>>>0);
  const maxX=f32Below(W),maxY=f32Below(H);
  const x=new Float32Array(n),y=new Float32Array(n),vx=new Float32Array(n),vy=new Float32Array(n),code=new Uint8Array(n);
  for(let i=0;i<n;i++){
    let fx=Math.fround(rng()*W),fy=Math.fround(rng()*H);
    if(fx>maxX)fx=maxX;if(fy>maxY)fy=maxY;   /* explicit Float32 rounding edge */
    x[i]=fx;y[i]=fy;code[i]=Math.floor(rng()*64);
  }
  return{count:n,x,y,vx,vy,code};
}
function relationTrig(a,b){const d=(a-b)*Math.PI/2;return Math.cos(d)+0.3*Math.sin(d);}
function contextualA(ci,cj,w){
  const a=decodeSubit(ci),b=decodeSubit(cj);
  const rW=relationTrig(a.who,b.who),rH=relationTrig(a.where,b.where),rT=relationTrig(a.when,b.when);
  const cross=(rW*rH+rH*rT+rT*rW)/3;
  return w.wWho*rW+w.wWhere*rH+w.wWhen*rT+w.wCross*cross;
}
function buildMatrix(mode,seed,w){
  const M=new Float32Array(4096),rng=mulberry32(seed>>>0);
  if(mode==='NEUTRAL'){/* zeros */}
  else if(mode==='RANDOM'){for(let i=0;i<4096;i++)M[i]=rng()*4-2;}
  else if(mode==='ASYMMETRIC'){
    for(let i=0;i<64;i++)for(let j=i;j<64;j++){
      const base=rng()*3-1.5;
      if(i===j)M[i*64+j]=base;else{const anti=rng()*2-1;M[i*64+j]=base+anti;M[j*64+i]=base-anti;}
    }
  }else if(mode==='SYMMETRIC'){
    for(let i=0;i<64;i++)for(let j=i;j<64;j++){const v=rng()*4-2;M[i*64+j]=v;M[j*64+i]=v;}
  }else{for(let i=0;i<64;i++)for(let j=0;j<64;j++)M[i*64+j]=contextualA(i,j,w);}
  for(let i=0;i<4096;i++){
    if(!Number.isFinite(M[i])||M[i]<LIMITS.matrix[0]||M[i]>LIMITS.matrix[1])fail('E_MATRIX',`matrix[${i}]=${M[i]} поза [−10, 10]`);
  }
  return M;
}
const weightsOf=s=>({wWho:s.wWho,wWhere:s.wWhere,wWhen:s.wWhen,wCross:s.wCross});
function rebuildMatrix(){matrix.set(buildMatrix(state.interactionMode,state.matrixSeed,weightsOf(state)));renderMatrixPreview();}
function initParticles(seed){
  const g=generateStart(state.particleCount,seed,WORLD.width,WORLD.height,state.engine,state.interactionRadius);
  allocParticles(g.count);P.x.set(g.x);P.y.set(g.y);P.vx.set(g.vx);P.vy.set(g.vy);P.code.set(g.code);
  simStepCounter=0;invalidateGrid();
}

/* ============================================================
   Spatial grid (CSR layout). range is always 1: cell size >= R by construction
   ============================================================ */
const GRID={};
function invalidateGrid(){GRID.cols=0;}
function buildGrid(xs,ys,n,R,W,H,g){
  g=g||{};
  const cols=Math.max(1,Math.floor(W/R)),rows=Math.max(1,Math.floor(H/R));
  const cellW=W/cols,cellH=H/rows,nc=cols*rows;
  if(!g.cellStart||g.cellStart.length<nc+1){g.cellStart=new Int32Array(nc+1);g.cursor=new Int32Array(nc);}
  if(!g.cellOf||g.cellOf.length<n){g.cellOf=new Int32Array(n);g.items=new Int32Array(n);}
  const cs=g.cellStart,cur=g.cursor,co=g.cellOf,it=g.items;
  cs.fill(0,0,nc+1);
  for(let i=0;i<n;i++){
    let cx=Math.floor(xs[i]/cellW),cy=Math.floor(ys[i]/cellH);
    if(cx<0)cx=0;else if(cx>=cols)cx=cols-1;
    if(cy<0)cy=0;else if(cy>=rows)cy=rows-1;
    const c=cx+cy*cols;co[i]=c;cs[c+1]++;
  }
  for(let c=0;c<nc;c++){cs[c+1]+=cs[c];cur[c]=cs[c];}
  for(let i=0;i<n;i++)it[cur[co[i]]++]=i;      /* stable: ascending index inside a cell */
  g.cols=cols;g.rows=rows;g.cellW=cellW;g.cellH=cellH;g.n=n;
  return g;
}
/* unique neighbouring cell coordinates on one axis (TORUS wraps, REFLECT does not) */
function axisCells(g,len,torus,out){
  let n=0;
  for(let d=-1;d<=1;d++){
    let c=g+d;
    if(torus)c=((c%len)+len)%len;else if(c<0||c>=len)continue;
    let dup=false;for(let k=0;k<n;k++)if(out[k]===c){dup=true;break;}
    if(!dup)out[n++]=c;
  }
  return n;
}
const _ax=new Int32Array(3),_ay=new Int32Array(3);

/* ============================================================
   Boundary transformations
   ============================================================ */
let _flip=false;
function wrapTorus(v,L){
  if(v>=0&&v<L)return v;
  let r=v-Math.floor(v/L)*L;
  if(r>=L||r<0)r=0;
  return r;
}
function reflectCoord(v,L){
  if(v>=0&&v<L){_flip=false;return v;}
  const period=2*L;let r=v-Math.floor(v/period)*period;
  if(r>=L){r=period-r;_flip=true;}else _flip=false;
  return r;
}
function guardPos(v,maxV){let f=Math.fround(v);if(f<0)f=0;else if(f>maxV)f=maxV;return f;} /* NaN passes on purpose: the monitor must see it */

/* ============================================================
   Force and step
   ============================================================ */
function forceMagnitude(d,R){
  if(d<=0||d>=R)return 0;
  const x=d/R,beta=0.3;
  if(x<beta)return x/beta-1;
  return Math.sin(((x-beta)/(1-beta))*Math.PI)*0.8;
}
function stepPair(dt){
  const N=P.count;if(N===0)return;
  const R=state.interactionRadius,R2=R*R,W=WORLD.width,H=WORLD.height,halfW=W*0.5,halfH=H*0.5;
  const torus=state.boundary==='TORUS';
  const g=buildGrid(P.x,P.y,N,R,W,H,GRID);
  const cols=g.cols,cs=g.cellStart,items=g.items,co=g.cellOf;
  const M=matrix,xs=P.x,ys=P.y,codes=P.code;
  for(let i=0;i<N;i++){
    const xi=xs[i],yi=ys[i],ci=codes[i]*64;
    const c0=co[i],gx=c0%cols,gy=(c0/cols)|0;
    const nx=axisCells(gx,cols,torus,_ax),ny=axisCells(gy,g.rows,torus,_ay);
    let fxA=0,fyA=0;
    for(let b=0;b<ny;b++){
      const rowBase=_ay[b]*cols;
      for(let a=0;a<nx;a++){
        const c=_ax[a]+rowBase;
        for(let k=cs[c],e=cs[c+1];k<e;k++){
          const j=items[k];if(j===i)continue;
          let dx=xs[j]-xi,dy=ys[j]-yi;
          if(torus){
            if(dx>halfW)dx-=W;else if(dx<-halfW)dx+=W;
            if(dy>halfH)dy-=H;else if(dy<-halfH)dy+=H;
          }
          const d2=dx*dx+dy*dy;
          if(d2<1e-6){
            const lo=i<j?i:j,hi=i<j?j:i;
            const h=((lo*73856093)^(hi*19349663))>>>0;
            const ang=(h/4294967296)*Math.PI*2,sg=i<j?1:-1;
            fxA+=Math.cos(ang)*0.15*sg;fyA+=Math.sin(ang)*0.15*sg;continue;
          }
          if(d2>=R2)continue;
          const d=Math.sqrt(d2);
          const F=M[ci+codes[j]]*forceMagnitude(d,R);
          const inv=F/d;fxA+=dx*inv;fyA+=dy*inv;
        }
      }
    }
    P.fx[i]=fxA;P.fy[i]=fyA;
  }
  const damping=state.damping,maxSpeed=state.maxSpeed,ms2=maxSpeed*maxSpeed,maxX=WORLD.maxX,maxY=WORLD.maxY;
  for(let i=0;i<N;i++){
    let vx=(P.vx[i]+P.fx[i]*dt)*damping,vy=(P.vy[i]+P.fy[i]*dt)*damping;
    const v2=vx*vx+vy*vy;
    if(v2>ms2){const s=maxSpeed/Math.sqrt(v2);vx*=s;vy*=s;}
    vx=Math.fround(vx);vy=Math.fround(vy);
    let nx=P.x[i]+vx*dt,ny=P.y[i]+vy*dt;
    if(torus){nx=wrapTorus(nx,W);ny=wrapTorus(ny,H);}
    else{
      nx=reflectCoord(nx,W);if(_flip)vx=-vx;
      ny=reflectCoord(ny,H);if(_flip)vy=-vy;
    }
    P.vx[i]=vx;P.vy[i]=vy;P.x[i]=guardPos(nx,maxX);P.y[i]=guardPos(ny,maxY);
  }
  simStepCounter++;
}
/* physical speed limit applied immediately, so the state never depends on the next step (spec 2.1) */
function enforceSpeedLimit(){
  const ms=state.maxSpeed,ms2=ms*ms;
  for(let i=0;i<P.count;i++){
    const v2=P.vx[i]*P.vx[i]+P.vy[i]*P.vy[i];
    if(v2>ms2){const s=ms/Math.sqrt(v2);P.vx[i]*=s;P.vy[i]*=s;}
  }
  if(state.engine==='FIELD')enforceFieldCap(FLD,FIELD_CAP_K*ms);
}

/* ============================================================
   BACT engine (v0.3): colonies of self-propelled cells. Replaces the v0.2 Fourier-trail rule.
   Mechanisms (published active-matter / microbiology models, nothing hand-drawn):
   run-and-tumble with rotational noise and chirality · chemotaxis to a self-secreted attractant (Keller–Segel type) ·
   nutrient depletion and chemotaxis towards food · alignment with neighbours · density-dependent slowing (motility-induced
   clustering) · soft steric repulsion. The strain is GLEN=14 genes stored in logit space; the SUBIT code shifts them: 64 strains.
   The field container is reused: fx = attractant (0..0.7·cap), fy = nutrient depletion (0..0.7·cap).
   ============================================================ */
const GLEN=14;
let GENOME=new Float32Array(GLEN);
const GTABLE=new Float32Array(64*GLEN);
let genomeVersion=0,gtKey='',lineage=[];
const compCache={seed:-1,comps:null};
function gauss(rng){let u=rng(),v=rng();if(u<1e-12)u=1e-12;const g=Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);return g>4?4:g<-4?-4:g;}
function reflectInto(v,lo,hi){
  const span=hi-lo;if(!(span>0)||!Number.isFinite(v))return lo;
  let r=(v-lo)%(2*span);if(r<0)r+=2*span;return r>span?hi-(r-span):lo+r;
}
function mutateGenome(G,seed,amount){
  const rng=mulberry32(seed>>>0),out=new Float32Array(GLEN),[lo,hi]=LIMITS.genome;
  for(let i=0;i<GLEN;i++)out[i]=reflectInto(G[i]+amount*3*gauss(rng),lo,hi);
  return out;
}
function genomeComponents(speciesSeed){
  if(compCache.seed===speciesSeed)return compCache.comps;
  const comps=[];
  for(let idx=0;idx<12;idx++){
    const rng=mulberry32((speciesSeed^Math.imul(idx+1,0x9E3779B1))>>>0),C=new Float32Array(GLEN);
    for(let i=0;i<GLEN;i++)C[i]=gauss(rng)*0.6;
    comps.push(C);
  }
  compCache.seed=speciesSeed;compCache.comps=comps;return comps;
}
function buildGenomeTable(out,G,div,speciesSeed){buildBactTable(out,G,div,speciesSeed);}
function ensureGenomeTable(){
  const key=genomeVersion+'|'+state.f_divergence+'|'+state.speciesSeed;
  if(key!==gtKey){buildGenomeTable(GTABLE,GENOME,state.f_divergence,state.speciesSeed);gtKey=key;}
}
function setGenome(arr,op,seed,amount){
  GENOME.set(arr);genomeVersion++;
  lineage.push({op,seed:seed>>>0,amount});if(lineage.length>64)lineage.shift();
}
const DEFAULT_GENOME_SEED=4242;
GENOME=new Float32Array(GLEN);lineage=[{op:'random',seed:DEFAULT_GENOME_SEED,amount:0}];

/* ---- field container ---- */
function allocField(F,gw,gh){
  const n=gw*gh;F.gw=gw;F.gh=gh;
  F.fx=new Float32Array(n);F.fy=new Float32Array(n);F.dx=new Float32Array(n);F.dy=new Float32Array(n);F.tx=new Float32Array(n);F.ty=new Float32Array(n);
  return F;
}
const FLD=allocField({},4,4);
function fieldDims(W,H,cell){return[Math.max(4,Math.min(2048,Math.round(W/cell))),Math.max(4,Math.min(2048,Math.round(H/cell)))];}
function resetField(){const[gw,gh]=fieldDims(WORLD.width,WORLD.height,state.f_cell);allocField(FLD,gw,gh);}
function enforceFieldCap(F,cap){
  const c2=cap*cap,n=F.gw*F.gh;
  for(let k=0;k<n;k++){const m2=F.fx[k]*F.fx[k]+F.fy[k]*F.fy[k];if(m2>c2){const s=cap/Math.sqrt(m2);F.fx[k]*=s;F.fy[k]*=s;}}
}

const _smp=new Float64Array(2);
function sampleF(F,gx,gy,torus,out){
  const gw=F.gw,gh=F.gh;
  let x0=Math.floor(gx),y0=Math.floor(gy);const tx=gx-x0,ty=gy-y0;let x1=x0+1,y1=y0+1;
  if(torus){x0=((x0%gw)+gw)%gw;x1=((x1%gw)+gw)%gw;y0=((y0%gh)+gh)%gh;y1=((y1%gh)+gh)%gh;}
  else{x0=x0<0?0:x0>=gw?gw-1:x0;x1=x1<0?0:x1>=gw?gw-1:x1;y0=y0<0?0:y0>=gh?gh-1:y0;y1=y1<0?0:y1>=gh?gh-1:y1;}
  const i00=y0*gw+x0,i10=y0*gw+x1,i01=y1*gw+x0,i11=y1*gw+x1,fx=F.fx,fy=F.fy;
  const w00=(1-tx)*(1-ty),w10=tx*(1-ty),w01=(1-tx)*ty,w11=tx*ty;
  out[0]=w00*fx[i00]+w10*fx[i10]+w01*fx[i01]+w11*fx[i11];
  out[1]=w00*fy[i00]+w10*fy[i10]+w01*fy[i01]+w11*fy[i11];
}
function checkField(F,cap){
  const v=[],n=F.gw*F.gh;
  if(F.fx.length!==n||F.fy.length!==n){v.push({code:'E_FIELD',index:-1,msg:`довжина поля ${F.fx.length} ≠ ${n}`});return v;}
  const lim=cap*(1+1e-5)+1e-9;
  for(let k=0;k<n&&v.length<10;k++){
    const a=F.fx[k],b=F.fy[k];
    if(!Number.isFinite(a)||!Number.isFinite(b))v.push({code:'E_FIELD',index:k,msg:`поле[${k}]=(${a}, ${b}) не скінченне`});
    else if(Math.hypot(a,b)>lim)v.push({code:'E_FIELD',index:k,msg:`|поле[${k}]|=${Math.hypot(a,b).toFixed(4)} > ${cap.toFixed(4)}`});
  }
  return v;
}
function f32ToB64(a){
  const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';
  for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
  return btoa(s);
}
function b64ToF32(str,len){
  let bin;try{bin=atob(str);}catch(e){fail('E_FIELD_B64','field.b64: некоректний base64');}
  if(bin.length!==len*4)fail('E_FIELD_LEN',`field.b64: ${bin.length} байт, очікується ${len*4}`);
  const u=new Uint8Array(len*4);for(let i=0;i<u.length;i++)u[i]=bin.charCodeAt(i);
  return new Float32Array(u.buffer);
}
function resampleField(fld,sx,sy,dW,dH,cell,cap){
  const[gwN,ghN]=fieldDims(dW,dH,cell),n=gwN*ghN,fx=new Float32Array(n),fy=new Float32Array(n),tmp=new Float64Array(2),c2=cap*cap;
  for(let j=0;j<ghN;j++)for(let i=0;i<gwN;i++){
    sampleF(fld,(i+0.5)/gwN*fld.gw-0.5,(j+0.5)/ghN*fld.gh-0.5,false,tmp);
    let a=tmp[0]*sx,b=tmp[1]*sy;const m2=a*a+b*b;
    if(m2>c2){const s=cap/Math.sqrt(m2);a*=s;b*=s;}
    a=Math.fround(a);b=Math.fround(b);
    if(!Number.isFinite(a)||!Number.isFinite(b))fail('E_F32_OVERFLOW','поле після масштабування');
    fx[j*gwN+i]=a;fy[j*gwN+i]=b;
  }
  return{gw:gwN,gh:ghN,fx,fy};
}

/* ============================================================
   BACT engine (v0.3): agent-based bacterial colonies.
   Mechanisms (all published, none hand-drawn): run-and-tumble with rotational noise and chirality, chemotaxis to a self-secreted
   attractant, nutrient depletion, alignment with neighbours, density-dependent slowing (motility-induced clustering), steric repulsion.
   The "strain" is 14 genes (logit space inside GENOME[0..13]); the SUBIT code shifts the genes, giving 64 strains.
   Field channels: fx = attractant, fy = nutrient depletion, both scaled so that |field| <= FIELD_CAP_K*maxSpeed.
   ============================================================ */
const BG=14;
const BACT_RANGES=[
  ['v0',0.35,1,'Швидкість',2],['tumble',0,0.03,'Переорієнтація',4],['rot',0,0.02,'Шум напряму',4],['omega',-0.3,0.3,'Хіральність',3],
  ['chi',0,1,'Тяжіння до сигналу',2],['sec',0.0004,0.004,'Секреція сигналу',4],['decay',0.003,0.03,'Розпад сигналу',3],['dif',0.05,0.24,'Дифузія сигналу',2],
  ['align',0,1,'Вирівнювання',2],['rmax',10,50,'Поріг щільності',0],['steric',0.1,0.8,'Жорсткість клітин',2],
  ['chn',0,1.2,'Тяжіння до їжі',2],['cons',0,0.02,'Споживання їжі',3],['nr',0,0.01,'Відновлення їжі',3],
];
const BACT_KEYS=BACT_RANGES.map(r=>r[0]);
const BTAB=new Float32Array(64*BG);
let btabKey='';
const sigm=x=>1/(1+Math.exp(-x));
const logit=p=>{p=p<1e-4?1e-4:p>1-1e-4?1-1e-4:p;return Math.log(p/(1-p));};
function buildBactTable(out,G,div,speciesSeed){
  const comps=genomeComponents(speciesSeed);
  for(let code=0;code<64;code++){
    const a=comps[(code>>4)&3],b=comps[4+((code>>2)&3)],c=comps[8+(code&3)];
    for(let i=0;i<BG;i++){const R=BACT_RANGES[i];out[code*BG+i]=R[1]+(R[2]-R[1])*sigm(G[i]+div*(a[i]+b[i]+c[i]));}
  }
}
function ensureBactTable(){
  const key=genomeVersion+'|'+state.f_divergence+'|'+state.speciesSeed+'B';
  if(key!==btabKey){buildBactTable(BTAB,GENOME,state.f_divergence,state.speciesSeed);btabKey=key;}
}
const geneValue=(G,i)=>BACT_RANGES[i][1]+(BACT_RANGES[i][2]-BACT_RANGES[i][1])*sigm(G[i]);
function genomeFromGenes(obj){
  const G=new Float32Array(GLEN);
  BACT_RANGES.forEach((R,i)=>{{const g=logit((obj[R[0]]-R[1])/(R[2]-R[1]));G[i]=g<-8?-8:g>8?8:g;}});
  return G;
}
const BACT_PRIOR={v0:0.9,tumble:0.002,rot:0.003,omega:0.1,chi:0.4,sec:0.002,decay:0.01,dif:0.2,align:0.3,rmax:26,steric:0.5,chn:0.3,cons:0.004,nr:0.002};
function bactGenomeFromSeed(seed){
  const rng=mulberry32(seed>>>0),G=genomeFromGenes(BACT_PRIOR);
  for(let i=0;i<BG;i++){let v=G[i]+gauss(rng)*0.9;G[i]=v<-5?-5:v>5?5:v;}
  return G;
}
function hrand(i,s,k){
  let h=Math.imul(i^0x9E3779B9,0x85EBCA6B)^Math.imul((s+Math.imul(k,0x27D4EB2F))|0,0xC2B2AE35);
  h^=h>>>16;h=Math.imul(h,0x7FEB352D);h^=h>>>15;h=Math.imul(h,0x846CA68B);h^=h>>>16;return(h>>>0)/4294967296;
}
function hgauss(i,s,k){const u=hrand(i,s,k)||1e-9,v=hrand(i,s,k+1);return Math.sqrt(-2*Math.log(u))*Math.cos(6.283185307179586*v);}
function makeBactScratch(S){
  const n=S.n;S.ux=new Float32Array(n);S.uy=new Float32Array(n);S.cnt=new Float32Array(n);S.sax=new Float32Array(n);S.say=new Float32Array(n);
  S.px=new Float32Array(n);S.py=new Float32Array(n);S.grid={};return S;
}
function bactGlobals(G){return{decay:geneValue(G,6),dif:geneValue(G,7),cons:geneValue(G,12),nr:geneValue(G,13)};}
const _bax=new Int32Array(3),_bay=new Int32Array(3);
function bactStep(S,tbl,gl,R,torus,speedCap,step){
  const F=S.F,n=S.n,W=S.W,H=S.H,gw=F.gw,gh=F.gh,cx=W/gw,cy=H/gh,cells=gw*gh,TAU=6.283185307179586;
  const CAPC=0.7*FIELD_CAP_K*speedCap;
  const xs=S.x,ys=S.y,vxs=S.vx,vys=S.vy,codes=S.code,ux=S.ux,uy=S.uy,cnt=S.cnt,sax=S.sax,say=S.say,pxA=S.px,pyA=S.py;
  for(let i=0;i<n;i++){
    const sp=Math.hypot(vxs[i],vys[i]);
    if(sp>1e-9){ux[i]=vxs[i]/sp;uy[i]=vys[i]/sp;}else{const a=hrand(i,step,7)*TAU;ux[i]=Math.cos(a);uy[i]=Math.sin(a);}
  }
  const g=buildGrid(xs,ys,n,R,W,H,S.grid),cols=g.cols,cs=g.cellStart,items=g.items,co=g.cellOf;
  const ksc=R*0.1,R2=R*R,rs=R*0.35,halfW=W*0.5,halfH=H*0.5;
  F.dx.fill(0);F.dy.fill(0);
  for(let i=0;i<n;i++){
    const xi=xs[i],yi=ys[i],base=codes[i]*BG,ks=tbl[base+10]*ksc;
    const c0=co[i],gx0=c0%cols,gy0=(c0/cols)|0;
    const nx=axisCells(gx0,cols,torus,_bax),ny=axisCells(gy0,g.rows,torus,_bay);
    let c=0,sx=0,sy=0,pxi=0,pyi=0;
    for(let b=0;b<ny;b++){
      const rowBase=_bay[b]*cols;
      for(let a=0;a<nx;a++){
        const cell=_bax[a]+rowBase;
        for(let k=cs[cell],e=cs[cell+1];k<e;k++){
          const j=items[k];if(j===i)continue;
          let dx=xs[j]-xi,dy=ys[j]-yi;
          if(torus){if(dx>halfW)dx-=W;else if(dx<-halfW)dx+=W;if(dy>halfH)dy-=H;else if(dy<-halfH)dy+=H;}
          const d2=dx*dx+dy*dy;
          if(d2>=R2)continue;
          c++;sx+=ux[j];sy+=uy[j];
          if(d2<rs*rs){
            if(d2<1e-8){const ang=hrand(i<j?i:j,i<j?j:i,9)*TAU,sg=i<j?1:-1;pxi+=Math.cos(ang)*ks*sg;pyi+=Math.sin(ang)*ks*sg;}
            else{const d=Math.sqrt(d2),f=(rs-d)/rs*ks;pxi-=dx/d*f;pyi-=dy/d*f;}
          }
        }
      }
    }
    cnt[i]=c;sax[i]=sx;say[i]=sy;pxA[i]=pxi;pyA[i]=pyi;
    const fcx=Math.min(gw-1,(xi/cx)|0),fcy=Math.min(gh-1,(yi/cy)|0),q=fcy*gw+fcx;
    F.dx[q]+=tbl[base+5];F.dy[q]+=1;
  }
  /* fields: attractant c (fx) and nutrient depletion d (fy), both stored scaled by CAPC */
  let fx=F.fx,fy=F.fy;const tx=F.tx,ty=F.ty,dep=F.dx,dens=F.dy,dc=gl.decay,df=gl.dif,cons=gl.cons,nr=gl.nr;
  for(let y=0;y<gh;y++){
    const ym=y===0?(torus?gh-1:0):y-1,yp=y===gh-1?(torus?0:y):y+1;
    for(let x=0;x<gw;x++){
      const xm=x===0?(torus?gw-1:0):x-1,xp=x===gw-1?(torus?0:x):x+1;
      const k=y*gw+x,kl=y*gw+xm,kr=y*gw+xp,ku=ym*gw+x,kd=yp*gw+x;
      const lapC=fx[kl]+fx[kr]+fx[ku]+fx[kd]-4*fx[k],lapD=fy[kl]+fy[kr]+fy[ku]+fy[kd]-4*fy[k];
      let cN=fx[k]*(1-dc)+dep[k]*CAPC+df*lapC;
      cN=cN<0?0:cN>CAPC?CAPC:cN;
      const dN0=fy[k]/CAPC;
      let dN=dN0+cons*dens[k]*(1-dN0)-nr*dN0+0.2*lapD/CAPC;
      dN=dN<0?0:dN>1?1:dN;
      tx[k]=Math.fround(cN);ty[k]=Math.fround(dN*CAPC);
    }
  }
  F.fx=tx;F.fy=ty;F.tx=fx;F.ty=fy;fx=F.fx;fy=F.fy;
  const kS=0.002,maxX=S.maxX,maxY=S.maxY;
  for(let i=0;i<n;i++){
    const base=codes[i]*BG;
    let t=Math.atan2(uy[i],ux[i]);
    const xi=xs[i],yi=ys[i],gi=Math.min(gw-1,(xi/cx)|0),gj=Math.min(gh-1,(yi/cy)|0);
    const il=gi===0?(torus?gw-1:0):gi-1,ir=gi===gw-1?(torus?0:gi):gi+1,jl=gj===0?(torus?gh-1:0):gj-1,jr=gj===gh-1?(torus?0:gj):gj+1;
    const chi=tbl[base+4];
    if(chi>0){
      const gxv=(fx[gj*gw+ir]-fx[gj*gw+il])/CAPC,gyv=(fx[jr*gw+gi]-fx[jl*gw+gi])/CAPC,gm=Math.hypot(gxv,gyv);
      if(gm>1e-9)t+=chi*Math.sin(Math.atan2(gyv,gxv)-t)*gm/(gm+kS);
    }
    const chn=tbl[base+11];
    if(chn>0){
      const gxv=-(fy[gj*gw+ir]-fy[gj*gw+il])/CAPC,gyv=-(fy[jr*gw+gi]-fy[jl*gw+gi])/CAPC,gm=Math.hypot(gxv,gyv);
      if(gm>1e-9)t+=chn*Math.sin(Math.atan2(gyv,gxv)-t)*gm/(gm+kS);
    }
    if(cnt[i]>0)t+=tbl[base+8]*Math.sin(Math.atan2(say[i],sax[i])-t);
    t+=tbl[base+3]+Math.sqrt(2*tbl[base+2])*hgauss(i,step,1);
    if(hrand(i,step,3)<tbl[base+1])t=hrand(i,step,4)*TAU;
    const vmax=speedCap*0.9999*tbl[base],floor=speedCap*1e-3;
    let v=vmax*(1-cnt[i]/tbl[base+9]);if(v<floor)v=floor;
    const ct=Math.cos(t),st=Math.sin(t);
    let mx=v*ct+pxA[i],my=v*st+pyA[i];
    const mm=Math.hypot(mx,my);if(mm>speedCap){const s=speedCap/mm;mx*=s;my*=s;}
    let vx=Math.fround(v*ct),vy=Math.fround(v*st);
    let nxp=xi+mx,nyp=yi+my;
    if(torus){nxp=wrapTorus(nxp,W);nyp=wrapTorus(nyp,H);}
    else{nxp=reflectCoord(nxp,W);if(_flip)vx=-vx;nyp=reflectCoord(nyp,H);if(_flip)vy=-vy;}
    vxs[i]=vx;vys[i]=vy;xs[i]=guardPos(nxp,maxX);ys[i]=guardPos(nyp,maxY);
  }
}
let BS=null;
function bactStepMain(){
  const need=fieldDims(WORLD.width,WORLD.height,state.f_cell);
  if(FLD.gw!==need[0]||FLD.gh!==need[1])allocField(FLD,need[0],need[1]);
  ensureBactTable();
  if(!BS||BS.n!==P.count){BS=makeBactScratch({n:P.count});BS.grid=GRID;}
  Object.assign(BS,{x:P.x,y:P.y,vx:P.vx,vy:P.vy,code:P.code,W:WORLD.width,H:WORLD.height,maxX:WORLD.maxX,maxY:WORLD.maxY,F:FLD});
  bactStep(BS,BTAB,bactGlobals(GENOME),state.interactionRadius,state.boundary==='TORUS',state.maxSpeed,simStepCounter);
  simStepCounter++;
}
/* initial layout for colonies: inoculation spots plus a dilute background, like a plated culture */
function generateInoculum(n,seed,W,H,R){
  const rng=mulberry32(seed>>>0),maxX=f32Below(W),maxY=f32Below(H),u=(R>0?R:10)/10;   /* lengths in units of the contact radius, so the dish looks the same at any scale */
  const K=Math.max(4,Math.round(Math.sqrt(W*H)/(42*u))),cx=[],cy=[],cr=[],cc=[];
  for(let k=0;k<K;k++){cx.push(rng()*W);cy.push(rng()*H);cr.push((12+rng()*30)*u);cc.push(((k&3)<<4)|((rng()*16)|0));}   /* each colony is one strain (WHO cycles through 4), like a stab-inoculated plate */
  const x=new Float32Array(n),y=new Float32Array(n),vx=new Float32Array(n),vy=new Float32Array(n),code=new Uint8Array(n);
  for(let i=0;i<n;i++){
    let px,py,bg=rng()<0.12,ck=0;
    if(bg){px=rng()*W;py=rng()*H;rng();rng();}
    else{const k=(rng()*K)|0;ck=k;const a=rng()*6.283185307179586,r=cr[k]*Math.sqrt(rng());px=wrapTorus(cx[k]+Math.cos(a)*r,W);py=wrapTorus(cy[k]+Math.sin(a)*r,H);}
    let fx=Math.fround(px),fy=Math.fround(py);if(fx>maxX)fx=maxX;if(fy>maxY)fy=maxY;
    x[i]=fx;y[i]=fy;code[i]=Math.floor(rng()*64);if(!bg&&rng()<0.9)code[i]=cc[ck];
  }
  return{count:n,x,y,vx,vy,code};
}
const generateStart=(n,seed,W,H,engine,R)=>engine==='FIELD'?generateInoculum(n,seed,W,H,R):generateParticles(n,seed,W,H);

/* ---- glue: genome = strain, dispatcher ---- */
const genomeFromSeed=bactGenomeFromSeed;
GENOME.set(genomeFromSeed(DEFAULT_GENOME_SEED));
function step(dt){if(state.engine==='FIELD')bactStepMain();else stepPair(dt);}

/* ============================================================
   Invariants (spec 4) and state hash
   ============================================================ */
function checkInvariants(S,count,W,H,maxSpeed){
  const v=[];const push=(code,index,msg)=>{if(v.length<20)v.push({code,index,msg});};
  for(const k of['x','y','vx','vy']){
    if(!S[k]||S[k].length!==count)push('E_ARRAY_LEN',-1,`${k}.length=${S[k]?S[k].length:'нема'} ≠ count=${count}`);
  }
  if(S.code&&S.code.length!==count)push('E_ARRAY_LEN',-1,`code.length=${S.code.length} ≠ count=${count}`);
  if(v.length)return v;
  const eps=speedEps(maxSpeed);
  for(let i=0;i<count;i++){
    const x=S.x[i],y=S.y[i],vx=S.vx[i],vy=S.vy[i];
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(vx)||!Number.isFinite(vy)){push('E_NONFINITE',i,`частинка ${i}: x=${x} y=${y} vx=${vx} vy=${vy}`);continue;}
    if(!(x>=0&&x<W))push('E_POS_X',i,`x[${i}]=${x} поза [0, ${W})`);
    if(!(y>=0&&y<H))push('E_POS_Y',i,`y[${i}]=${y} поза [0, ${H})`);
    if(Math.hypot(vx,vy)>maxSpeed+eps)push('E_SPEED',i,`speed[${i}]=${Math.hypot(vx,vy).toFixed(6)} > maxSpeed=${maxSpeed}`);
    if(S.code&&S.code[i]>63)push('E_CODE',i,`code[${i}]=${S.code[i]}`);
  }
  return v;
}
function liveCheck(){
  const v=checkInvariants(P,P.count,WORLD.width,WORLD.height,state.maxSpeed);
  if(P.count!==state.particleCount)v.push({code:'E_COUNT',index:-1,msg:`P.count=${P.count} ≠ state.particleCount=${state.particleCount}`});
  if(state.engine==='FIELD'){for(const e of checkField(FLD,FIELD_CAP_K*state.maxSpeed))v.push(e);for(const e of checkGenome(GENOME))v.push(e);}
  return v;
}
function fnv1a(arrs){
  let h=0x811c9dc5;
  for(const a of arrs){const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);for(let i=0;i<b.length;i++)h=Math.imul(h^b[i],16777619)>>>0;}
  return h.toString(16).padStart(8,'0');
}
const hashParticles=(x,y,vx,vy,code)=>fnv1a([x,y,vx,vy,code]);
function stateHash(){const n=P.count;return hashParticles(P.x.subarray(0,n),P.y.subarray(0,n),P.vx.subarray(0,n),P.vy.subarray(0,n),P.code.subarray(0,n));}

/* ============================================================
   Atomic anisotropic scaling (spec 8)
   ============================================================ */
function validateWorldDims(w,h,label){
  for(const[k,v]of[['width',w],['height',h]]){
    if(typeof v!=='number')fail('E_WORLD_TYPE',`${label}.${k}: очікується число, отримано ${typeof v}`);
    if(!Number.isFinite(v))fail('E_WORLD_NONFINITE',`${label}.${k}: не скінченне (${v})`);
    if(v<=0)fail('E_WORLD_RANGE',`${label}.${k}=${v} має бути додатним`);
    if(v<LIMITS.world[0]||v>LIMITS.world[1])fail('E_WORLD_RANGE',`${label}.${k}=${v} поза [${LIMITS.world[0]}, ${LIMITS.world[1]}]`);
  }
}
function computeScaling(src,R,maxSpeed,sW,sH,dW,dH){
  validateWorldDims(dW,dH,'новий світ');
  const sx=dW/sW,sy=dH/sH;
  if(!Number.isFinite(sx)||!Number.isFinite(sy)||sx<=0||sy<=0)fail('E_SCALE_FACTOR',`коефіцієнти sx=${sx} sy=${sy}`);
  const sm=Math.sqrt(sx*sy),R2=R*sm,ms2=maxSpeed*sm;
  if(R2<LIMITS.radius[0]||R2>LIMITS.radius[1])fail('E_SCALE_RANGE',`interactionRadius'=${R2.toFixed(3)} поза [${LIMITS.radius}]`);
  if(ms2<LIMITS.maxSpeed[0]||ms2>LIMITS.maxSpeed[1])fail('E_SCALE_RANGE',`maxSpeed'=${ms2.toFixed(4)} поза [${LIMITS.maxSpeed}]`);
  const n=src.count,x=new Float32Array(n),y=new Float32Array(n),vx=new Float32Array(n),vy=new Float32Array(n);
  const maxX=f32Below(dW),maxY=f32Below(dH),eps=speedEps(ms2);
  for(let i=0;i<n;i++){
    const xd=src.x[i]*sx,yd=src.y[i]*sy;
    if(!Number.isFinite(xd)||!Number.isFinite(yd))fail('E_NONFINITE',`координати частинки ${i} після масштабування`);
    if(xd<0||xd>=dW||yd<0||yd>=dH)fail('E_COORD_RANGE',`частинка ${i} поза новим світом`);
    let xf=Math.fround(xd),yf=Math.fround(yd);
    if(!Number.isFinite(xf)||!Number.isFinite(yf))fail('E_F32_OVERFLOW',`координати частинки ${i}`);
    if(xf>=dW)xf=maxX;if(yf>=dH)yf=maxY;            /* explicit Float32 rounding edge */
    let a=Math.fround(src.vx[i]*sx),b=Math.fround(src.vy[i]*sy);
    if(!Number.isFinite(a)||!Number.isFinite(b))fail('E_F32_OVERFLOW',`швидкість частинки ${i}`);
    const sp=Math.hypot(a,b);
    if(sp>ms2&&sp>0){const s=ms2/sp;a=Math.fround(a*s);b=Math.fround(b*s);}
    if(!Number.isFinite(a)||!Number.isFinite(b))fail('E_NONFINITE',`швидкість частинки ${i} після нормалізації`);
    if(Math.hypot(a,b)>ms2+eps)fail('E_SPEED',`частинка ${i}: швидкість перевищує maxSpeed'`);
    x[i]=xf;y[i]=yf;vx[i]=a;vy[i]=b;
  }
  return{particles:{count:n,x,y,vx,vy,code:src.code},R:R2,maxSpeed:ms2,info:{sx,sy,scaleMean:sm,srcW:sW,srcH:sH}};
}
function scaleWorld(dW,dH){
  const n=P.count;
  const sc=computeScaling({count:n,x:P.x,y:P.y,vx:P.vx,vy:P.vy,code:P.code},state.interactionRadius,state.maxSpeed,WORLD.width,WORLD.height,dW,dH);
  let fnew=null,cell2=state.f_cell;
  if(state.engine==='FIELD'){
    cell2=state.f_cell*sc.info.scaleMean;
    if(cell2<LIMITS.f_cell[0]||cell2>LIMITS.f_cell[1])fail('E_SCALE_RANGE',`клітина поля'=${cell2.toFixed(3)} поза [${LIMITS.f_cell}]`);
    fnew=resampleField(FLD,sc.info.sx,sc.info.sy,dW,dH,cell2,FIELD_CAP_K*sc.maxSpeed);
  }
  P.x.set(sc.particles.x);P.y.set(sc.particles.y);P.vx.set(sc.particles.vx);P.vy.set(sc.particles.vy);
  state.interactionRadius=sc.R;state.maxSpeed=sc.maxSpeed;setWorld(dW,dH);
  if(fnew){state.f_cell=cell2;allocField(FLD,fnew.gw,fnew.gh);FLD.fx.set(fnew.fx);FLD.fy.set(fnew.fy);}
  return sc.info;
}

/* ============================================================
   Snapshot / config: VALIDATE → PREPARE → COMMIT
   ============================================================ */
function validateMeta(d,warnings){
  if(!d||typeof d!=='object'||Array.isArray(d))fail('E_DOC','документ не є об\'єктом');
  if(d.type!=='config'&&d.type!=='snapshot')fail('E_TYPE_FIELD',`невідомий type=${JSON.stringify(d.type)}`);
  if(d.schema_version===undefined)fail('E_VERSION_MISSING','schema_version відсутня');
  if(d.schema_version!==SCHEMA_VERSION)fail('E_VERSION_INCOMPAT',`schema_version=${JSON.stringify(d.schema_version)}, очікується ${SCHEMA_VERSION}`);
  if(d.ontology_version===undefined)fail('E_VERSION_MISSING','ontology_version відсутня');
  if(d.ontology_version!==ONTOLOGY_VERSION)fail('E_VERSION_INCOMPAT',`ontology_version=${JSON.stringify(d.ontology_version)}`);
  if(d.contextual_model_version===undefined)fail('E_VERSION_MISSING','contextual_model_version відсутня');
  if(d.contextual_model_version!==CONTEXTUAL_MODEL_VERSION)fail('E_VERSION_INCOMPAT',`contextual_model_version=${JSON.stringify(d.contextual_model_version)}`);
  if(typeof d.engine_version!=='string')fail('E_VERSION_MISSING','engine_version відсутня');
  if(!COMPAT_ENGINES.includes(d.engine_version))fail('E_VERSION_INCOMPAT',`engine_version=${d.engine_version} не підтримується (${COMPAT_ENGINES.join(', ')})`);
  if(d.engine_version!==ENGINE_VERSION)warnings.push(`engine ${d.engine_version} → ${ENGINE_VERSION}`);
  if(d.color_mapping_version!==undefined&&d.color_mapping_version!==COLOR_MAPPING.id)warnings.push(`color_mapping ${d.color_mapping_version} → ${COLOR_MAPPING.id} (лише вигляд)`);
}
function validateParamsBase(d){
  const pp=reqObj(d.physics_parameters,'physics_parameters'),it=reqObj(d.interaction,'interaction'),L=LIMITS;
  return{
    particleCount:reqInt(pp.particleCount,'particleCount',...L.particles),
    simSpeed:reqNum(pp.simSpeed,'simSpeed',...L.simSpeed),
    interactionRadius:reqNum(pp.interactionRadius,'interactionRadius',...L.radius),
    damping:reqNum(pp.damping,'damping',...L.damping),
    maxSpeed:reqNum(pp.maxSpeed,'maxSpeed',...L.maxSpeed),
    boundary:reqEnum(pp.boundary,BOUNDARIES,'boundary'),
    mode:reqEnum(it.mode,MODES,'interaction mode'),
    wWho:reqNum(it.wWho,'wWho',...L.weight),wWhere:reqNum(it.wWhere,'wWhere',...L.weight),
    wWhen:reqNum(it.wWhen,'wWhen',...L.weight),wCross:reqNum(it.wCross,'wCross',...L.weight),
    particleSeed:reqSeed(d.particle_seed,'particle_seed'),matrixSeed:reqSeed(d.matrix_seed,'matrix_seed'),
  };
}
function validateMatrix(arr){
  if(!Array.isArray(arr))fail('E_STRUCT','matrix: має бути масив');
  if(arr.length!==4096)fail('E_ARRAY_LEN',`matrix: очікується 4096, отримано ${arr.length}`);
  const M=new Float32Array(4096);
  for(let i=0;i<4096;i++){
    const f=f32Value(arr[i],`matrix[${i}]`);
    if(f<LIMITS.matrix[0]||f>LIMITS.matrix[1])fail('E_RANGE',`matrix[${i}]=${f} поза [−10, 10]`);
    M[i]=f;
  }
  return M;
}
function validateParticles(ps,count,W,H,maxSpeed){
  const x=new Float32Array(count),y=new Float32Array(count),vx=new Float32Array(count),vy=new Float32Array(count),code=new Uint8Array(count);
  for(const k of['x','y','vx','vy','code']){
    if(!Array.isArray(ps[k]))fail('E_STRUCT',`particles.${k}: відсутній масив`);
    if(ps[k].length!==count)fail('E_ARRAY_LEN',`particles.${k}.length=${ps[k].length} ≠ count=${count}`);
  }
  const eps=speedEps(maxSpeed);
  for(let i=0;i<count;i++){
    const a=f32Value(ps.x[i],`x[${i}]`),b=f32Value(ps.y[i],`y[${i}]`);
    if(!(a>=0&&a<W))fail('E_COORD_RANGE',`x[${i}]=${a} поза [0, ${W}) з урахуванням Float32`);
    if(!(b>=0&&b<H))fail('E_COORD_RANGE',`y[${i}]=${b} поза [0, ${H}) з урахуванням Float32`);
    const c=f32Value(ps.vx[i],`vx[${i}]`),e=f32Value(ps.vy[i],`vy[${i}]`);
    if(Math.hypot(c,e)>maxSpeed+eps)fail('E_SPEED',`speed[${i}]=${Math.hypot(c,e).toFixed(5)} > maxSpeed=${maxSpeed}`);
    const q=ps.code[i];
    if(typeof q!=='number'||!Number.isInteger(q)||q<0||q>63)fail('E_CODE',`code[${i}]=${JSON.stringify(q)} має бути ціле [0, 63]`);
    x[i]=a;y[i]=b;vx[i]=c;vy[i]=e;code[i]=q;
  }
  return{count,x,y,vx,vy,code};
}
function prepareLoad(data){
  const warnings=[];
  validateMeta(data,warnings);
  const prov=validateProvenance(data);
  const p=validateParams(data);
  let userMatrix=null;
  if(data.matrix!==undefined)userMatrix=validateMatrix(data.matrix);
  else if(data.type==='snapshot')fail('E_MISSING','snapshot: matrix обов\'язкова');
  const prep={type:data.type,warnings,params:p,particles:null,simStep:0,scaled:null,matrix:null,fieldState:null,prov};
  if(data.type==='snapshot'){
    const ws=reqObj(data.world,'world');
    validateWorldDims(ws.width,ws.height,'world');
    const ps=reqObj(data.particles,'particles');
    const count=reqInt(ps.count,'particles.count',...LIMITS.particles);
    if(count!==p.particleCount)fail('E_COUNT_MISMATCH',`particles.count=${count} ≠ physics_parameters.particleCount=${p.particleCount}`);
    const parts=validateParticles(ps,count,ws.width,ws.height,p.maxSpeed);
    prep.simStep=reqInt(data.sim_step,'sim_step',0,Number.MAX_SAFE_INTEGER);
    if(data.state_hash!==undefined){
      if(typeof data.state_hash!=='string')fail('E_HASH_MISMATCH','state_hash має бути рядком');
      const h=hashParticles(parts.x,parts.y,parts.vx,parts.vy,parts.code);
      if(h!==data.state_hash)fail('E_HASH_MISMATCH',`state_hash ${data.state_hash} ≠ обчислений ${h}`);
    }else warnings.push('state_hash відсутній: цілісність вмісту не перевірена');
    prep.particles=parts;
    if(p.engine==='FIELD'&&data.field_state!==undefined)prep.fieldState=decodeFieldState(data,ws,p);
    else if(p.engine==='FIELD')warnings.push('field_state відсутній: поле починається порожнім');
    if(ws.width!==WORLD.width||ws.height!==WORLD.height){
      const sc=computeScaling(parts,p.interactionRadius,p.maxSpeed,ws.width,ws.height,WORLD.width,WORLD.height);
      prep.particles=sc.particles;p.interactionRadius=sc.R;p.maxSpeed=sc.maxSpeed;prep.scaled=sc.info;
      if(p.engine==='FIELD'){
        const cell2=p.field.cell*sc.info.scaleMean;
        if(cell2<LIMITS.f_cell[0]||cell2>LIMITS.f_cell[1])fail('E_SCALE_RANGE',`клітина поля'=${cell2.toFixed(3)} поза [${LIMITS.f_cell}]`);
        if(prep.fieldState)prep.fieldState=resampleField(prep.fieldState,sc.info.sx,sc.info.sy,WORLD.width,WORLD.height,cell2,FIELD_CAP_K*sc.maxSpeed);
        p.field.cell=cell2;
      }
    }
  }else{
    prep.particles=generateStart(p.particleCount,p.particleSeed,WORLD.width,WORLD.height,p.engine,p.interactionRadius);
  }
  prep.matrix=userMatrix||buildMatrix(p.mode,p.matrixSeed,weightsOf(p));
  return prep;
}
function captureFullState(){
  const n=P.count;
  return{state:{...state},simStepCounter,accumulator,lastTime,world:[WORLD.width,WORLD.height],view:{...view},matrix:new Float32Array(matrix),eng:captureEngine(),
    P:{count:n,x:P.x.slice(0,n),y:P.y.slice(0,n),vx:P.vx.slice(0,n),vy:P.vy.slice(0,n),code:P.code.slice(0,n)}};
}
function restoreFullState(s){
  Object.assign(state,s.state);simStepCounter=s.simStepCounter;accumulator=s.accumulator;lastTime=s.lastTime;
  setWorld(s.world[0],s.world[1]);view.sx=s.view.sx;view.sy=s.view.sy;matrix.set(s.matrix);
  restoreEngine(s.eng);
  allocParticles(s.P.count);P.x.set(s.P.x);P.y.set(s.P.y);P.vx.set(s.P.vx);P.vy.set(s.P.vy);P.code.set(s.P.code);
  renderMatrixPreview();invalidateGrid();
}
function commitLoad(prep,opts){
  const backup=captureFullState();
  try{
    const p=prep.params,pt=prep.particles;
    Object.assign(state,{simSpeed:p.simSpeed,damping:p.damping,maxSpeed:p.maxSpeed,interactionRadius:p.interactionRadius,
      boundary:p.boundary,interactionMode:p.mode,wWho:p.wWho,wWhere:p.wWhere,wWhen:p.wWhen,wCross:p.wCross,
      particleSeed:p.particleSeed,matrixSeed:p.matrixSeed,particleCount:pt.count,engine:p.engine});
    if(p.engine==='FIELD')applyFieldCommit(p,prep.fieldState);
    PROV={source:'import',presetId:prep.prov?prep.prov.presetId:''};
    allocParticles(pt.count);P.x.set(pt.x);P.y.set(pt.y);P.vx.set(pt.vx);P.vy.set(pt.vy);P.code.set(pt.code);
    simStepCounter=prep.simStep;matrix.set(prep.matrix);renderMatrixPreview();invalidateGrid();
    if(opts&&opts._testInjectFailure)throw new Error('test-injected commit failure');
    const sc=prep.scaled;
    return{warnings:prep.warnings,message:prep.type==='config'?`Config завантажено (N=${pt.count})`:
      sc?`Snapshot ${sc.srcW}×${sc.srcH} → ${WORLD.width}×${WORLD.height} (sx=${sc.sx.toFixed(3)}, sy=${sc.sy.toFixed(3)})`:`Snapshot завантажено (N=${pt.count}, step=${simStepCounter})`};
  }catch(err){restoreFullState(backup);throw err;}
}
function loadExperiment(data){
  let prep,extra=[];
  try{if(data&&data.type===CARD_TYPE){const c=cardToConfig(data);data=c.doc;extra=c.warnings;}prep=prepareLoad(data);prep.warnings.push(...extra);}
  catch(err){toast(`${err.code||'E_PARSE'}: ${err.message}`,'err');return false;}
  try{
    const r=commitLoad(prep);syncUI();
    toast(r.warnings.length?`${r.message} ⚠ ${r.warnings.join('; ')}`:r.message,r.warnings.length?'warn':'ok');
    return true;
  }catch(err){syncUI();toast(`COMMIT відкотено: ${err.message}`,'err');return false;}
}

/* ============================================================
   Export
   ============================================================ */
function baseMetadata(){
  return{schema_version:SCHEMA_VERSION,engine_version:ENGINE_VERSION,ontology_version:ONTOLOGY_VERSION,
    color_mapping_version:COLOR_MAPPING.id,contextual_model_version:CONTEXTUAL_MODEL_VERSION,created_at:new Date().toISOString(),
    implementation:'html-single-file',provenance:{source:PROV.source,preset_id:PROV.presetId}};
}
const physicsBlock=()=>({particleCount:state.particleCount,simSpeed:state.simSpeed,interactionRadius:state.interactionRadius,damping:state.damping,maxSpeed:state.maxSpeed,boundary:state.boundary});
const interactionBlock=()=>({mode:state.interactionMode,wWho:state.wWho,wWhere:state.wWhere,wWhen:state.wWhen,wCross:state.wCross});
function buildConfig(){
  return{type:'config',...baseMetadata(),physics_parameters:physicsBlock(),interaction:interactionBlock(),...engineBlocks(),
    particle_seed:state.particleSeed,matrix_seed:state.matrixSeed,matrix:Array.from(matrix)};
}
function buildSnapshot(){
  const n=P.count;
  return{type:'snapshot',...baseMetadata(),physics_parameters:physicsBlock(),interaction:interactionBlock(),...engineBlocks(),
    particle_seed:state.particleSeed,matrix_seed:state.matrixSeed,matrix:Array.from(matrix),sim_step:simStepCounter,
    world:{width:WORLD.width,height:WORLD.height},state_hash:stateHash(),...fieldSnapBlock(),
    particles:{count:n,x:Array.from(P.x),y:Array.from(P.y),vx:Array.from(P.vx),vy:Array.from(P.vy),code:Array.from(P.code)}};
}
let _downloads;
async function getDownloads(){
  if(_downloads!==undefined)return _downloads;
  try{_downloads=(window.claude&&claude.use)?await claude.use('downloads'):null;}catch(e){_downloads=null;}
  return _downloads;
}
async function saveJSON(data,filename){
  const text=JSON.stringify(data);
  const dl=await getDownloads();
  if(dl){
    try{await dl.save({filename,data:text});toast('Файл збережено','ok');return;}
    catch(e){if(e&&e.code==='declined'){toast('Збереження скасовано');return;}}
  }
  openJsonSheet('Експорт',`${filename} · ${(text.length/1024).toFixed(0)} КБ`,text,filename,false);
}

/* ============================================================
   Renderer
   ============================================================ */
const canvas=document.getElementById('canvas');
const ctx=canvas.getContext('2d',{alpha:false});
const BUCKETS=Array.from({length:16},()=>({xs:new Float32Array(MAX_PARTICLES),ys:new Float32Array(MAX_PARTICLES),count:0}));
let dpr=1;

/* ============================================================
   Diagnostics, monitor, matrix preview, legend
   ============================================================ */
const $=id=>document.getElementById(id);
let fpsAccum=0,fpsFrames=0,fpsValue=0,stepTimeMs=0,statCounter=0,lastViolation=null,lastCheckStep=0;
function setIntegrityBadge(ok,text){
  const b=$('integrityBadge');b.classList.toggle('bad',!ok);$('integrityText').textContent=text;
}
function runMonitor(manual){
  const v=liveCheck();lastCheckStep=simStepCounter;
  if(v.length){
    lastViolation=v[0];state.running=false;syncRunButtons();
    setIntegrityBadge(false,`VIOLATION ${v[0].code} #${v[0].index}`);
    toast(`${v[0].code}: ${v[0].msg}`,'err');
  }else{
    lastViolation=null;setIntegrityBadge(true,`INTEGRITY OK · step ${simStepCounter}`);
    if(manual)toast('Усі інваріанти виконано','ok');
  }
  return v;
}
function updateDiagnostics(){
  $('d-fps').textContent=fpsValue.toFixed(1);
  $('d-count').textContent=P.count;
  $('d-step').textContent=stepTimeMs.toFixed(2)+' ms';
  $('d-simstep').textContent=simStepCounter;
  $('d-grid').textContent=GRID.cols?`${GRID.cols}×${GRID.rows}`:'–';
  $('d-world').textContent=`${WORLD.width}×${WORLD.height}`+(view.sx!==1||view.sy!==1?' (вигляд розтягнуто)':'');
  $('hudLine').textContent=`${state.engine==='FIELD'?'FIELD g'+lineage[lineage.length-1].seed:state.interactionMode} · ${state.boundary} · N=${P.count} · p=${state.particleSeed} m=${state.matrixSeed} · step=${simStepCounter}`;
  if(!P.count)return;
  const counts=new Uint32Array(64),wc=new Uint32Array(4),hc=new Uint32Array(4),tc=new Uint32Array(4);
  let sumV=0,maxV=0;
  for(let i=0;i<P.count;i++){
    const c=P.code[i];counts[c]++;const d=decodeSubit(c);wc[d.who]++;hc[d.where]++;tc[d.when]++;
    const sp=Math.hypot(P.vx[i],P.vy[i]);sumV+=sp;if(sp>maxV)maxV=sp;
  }
  const H=(a,bits)=>{let h=0;for(let i=0;i<a.length;i++)if(a[i]>0){const p=a[i]/P.count;h-=p*Math.log2(p);}return(h/bits).toFixed(3);};
  $('d-vavg').textContent=(sumV/P.count).toFixed(2);
  $('d-vmax').textContent=`${maxV.toFixed(3)} / ${state.maxSpeed.toFixed(2)}`;
  $('d-hw').textContent=`${H(wc,2)} / ${H(hc,2)} / ${H(tc,2)}`;
  $('d-hsubit').textContent=H(counts,6);
  const hopf=hopfApi();
  if(hopf){
    const hd=hopf.hopfDiagnostics(Array.from(P.code));
    $('hopf-hfull').textContent=hd.Hfull.toFixed(3)+' bits';
    $('hopf-hbase').textContent=hd.Hbase.toFixed(3)+' bits';
    $('hopf-hfiber').textContent=hd.Hfiber.toFixed(3)+' bits';
    $('hopf-pop').textContent=`${P.count} частинок · ${hd.baseCounts.filter(n=>n>0).length}/16 базових класів · ${hd.fiberCounts.filter(n=>n>0).length}/4 фаз`;
    const grid=$('hopf-base-grid');
    if(grid){grid.textContent='';hd.baseCounts.forEach((count,index)=>{
      const cell=document.createElement('span');cell.className='hopf-base-cell';
      cell.textContent=`${(index>>2)},${index&3}: ${count}`;cell.title=`(w=${index>>2}, d=${index&3})`;
      cell.style.borderColor=hopfBaseColor(index);grid.appendChild(cell);
    });}
  }
  $('d-hash').textContent=stateHash();
  updateExtraDiag();renderObservables();
  const v=lastViolation;const el=$('d-integrity');
  el.textContent=v?`${v.code} #${v.index}`:'OK';el.className='v '+(v?'bad':'ok');
}
function renderMatrixPreview(){
  const c=$('matrixPreview'),m=c.getContext('2d'),img=m.createImageData(64,64),data=img.data;
  let maxAbs=0.001;for(let i=0;i<4096;i++){const a=Math.abs(matrix[i]);if(a>maxAbs)maxAbs=a;}
  for(let i=0;i<64;i++)for(let j=0;j<64;j++){
    const t=Math.max(-1,Math.min(1,matrix[i*64+j]/maxAbs)),px=(i*64+j)*4;
    if(t<0){data[px]=30;data[px+1]=80+(-t)*140;data[px+2]=180+(-t)*70;}
    else if(t>0){data[px]=180+t*70;data[px+1]=100-t*60;data[px+2]=40;}
    else{data[px]=data[px+1]=data[px+2]=60;}
    data[px+3]=255;
  }
  m.putImageData(img,0,0);
}
function buildLegend(){
  const root=$('legend');root.textContent='';
  COLOR_GROUPS.forEach((cg,g)=>{
    const d=document.createElement('div');const sw=document.createElement('span');sw.className='swatch';sw.style.background=cg.hex;
    d.appendChild(sw);d.appendChild(document.createTextNode(cg.name));d.title=`група ${g.toString(2).padStart(3,'0')}`;root.appendChild(d);
  });
  $('cmap-version').textContent=COLOR_MAPPING.id;
  const g=COLOR_GROUPS[COLOR_MAPPING.groupFor(0b010001)].name;
  $('cmap-note').textContent=`Це гіпотеза, не канон. Контрольна відповідність 010001 → Red/Burgundy: карта дає ${g}, тобто не виконана. Кольори не впливають на фізику (T31).`;
  const hopf=hopfApi(),audit=$('hopf-axis-audit');
  if(hopf&&audit)audit.textContent=hopf.axisPermutationAudit().map(row=>`${row.name}: ${row.preserves?'зберігає ΔZ₄':'не зберігає ΔZ₄'}`).join(' · ');
}

/* ============================================================
   Viewport and loop
   ============================================================ */
let accumulator=0,lastTime=0;
function resize(){
  dpr=Math.min(window.devicePixelRatio||1,look.hires?2:1);
  const w=window.innerWidth,h=window.innerHeight;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  if(!WORLD.width||!P.count){setWorld(w,h);view.sx=view.sy=1;return;}
  if(w===WORLD.width&&h===WORLD.height){view.sx=view.sy=1;return;}
  /* mobile toolbars change the viewport by a few percent: stretch the view instead of rescaling the world */
  if(Math.abs(w/WORLD.width-1)<0.04&&Math.abs(h/WORLD.height-1)<0.1){view.sx=w/WORLD.width;view.sy=h/WORLD.height;return;}
  try{scaleWorld(w,h);view.sx=view.sy=1;syncParamSliders();accumulator=0;}
  catch(err){
    view.sx=w/WORLD.width;view.sy=h/WORLD.height;
    toast(`Масштабування відхилено (${err.code}): світ збережено`,'warn');
  }
}
let lastDraw=0;
const STEP_DT=1/60,MAX_ACCUMULATOR=STEP_DT*5,MAX_SUBSTEPS=4;
function loop(now){
  requestAnimationFrame(loop);
  if(look.saver&&lastDraw&&now-lastDraw<30)return;
  lastDraw=now;
  if(!lastTime)lastTime=now;
  let dtReal=(now-lastTime)/1000;lastTime=now;
  if(dtReal>0.1)dtReal=0.1;if(dtReal<0)dtReal=0;
  fpsAccum+=dtReal;fpsFrames++;
  if(fpsAccum>=0.5){fpsValue=fpsFrames/fpsAccum;fpsAccum=0;fpsFrames=0;}
  if(state.running){
    accumulator=Math.min(accumulator+dtReal*state.simSpeed,MAX_ACCUMULATOR);
    let sub=0;const t0=performance.now();
    while(accumulator>=STEP_DT&&sub<MAX_SUBSTEPS){step(STEP_DT);accumulator-=STEP_DT;sub++;}
    if(sub===MAX_SUBSTEPS&&accumulator>=STEP_DT)accumulator=0;
    if(sub>0)stepTimeMs=(performance.now()-t0)/sub;
    if(simStepCounter-lastCheckStep>=30)runMonitor(false);
  }else accumulator=0;
  render();
  if(++statCounter%12===0)updateDiagnostics();
}
let toastTimer=0;
function toast(msg,kind){
  const el=$('toast');el.textContent=msg;el.className='show'+(kind?' '+kind:'');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.className='';},kind==='err'?5200:3200);
}

/* ============================================================
   JSON sheet (export fallback, paste import)
   ============================================================ */
let jsonSheetName='subit.json';
function openJsonSheet(title,sub,text,filename,importMode){
  $('json-title').textContent=title;$('json-sub').textContent=sub;$('json-text').value=text;
  $('json-text').readOnly=!importMode;$('json-apply').hidden=!importMode;$('json-file').hidden=importMode?true:false;
  jsonSheetName=filename||'subit.json';$('json-overlay').classList.add('show');
  if(importMode)setTimeout(()=>$('json-text').focus(),50);
}

/* ============================================================
   SELF-TESTS T01–T31 (all run on production code)
   ============================================================ */
const TESTS=[];
const T=(id,name,fn)=>TESTS.push({id,name,fn});
const sig=()=>JSON.stringify({s:state,w:[WORLD.width,WORLD.height],c:P.count,st:simStepCounter,h:stateHash(),m:fnv1a([matrix]),e:fieldFullHash(),l:lineage,g:[FLD.gw,FLD.gh]});
function sandbox(fn){const b=captureFullState();try{return fn();}finally{restoreFullState(b);}}
function errOf(fn){try{fn();return null;}catch(e){return e;}}
function rejects(fn,code){const e=errOf(fn);return !!e&&e instanceof IntegrityError&&(!code||e.code===code);}
const codeOf=fn=>{const e=errOf(fn);return e?(e.code||'NON_INTEGRITY: '+e.message):'NO_THROW';};
const cloneSnap=()=>JSON.parse(JSON.stringify(buildSnapshot()));
function prime(n,seed,mode,boundary){
  state.engine='PAIR';state.particleCount=n;state.particleSeed=seed;state.matrixSeed=seed;state.interactionMode=mode||'ASYMMETRIC';state.boundary=boundary||'TORUS';
  initParticles(seed);rebuildMatrix();
}
function setParticles(list){
  const n=list.length;allocParticles(n);state.particleCount=n;
  list.forEach((p,i)=>{P.x[i]=p[0];P.y[i]=p[1];P.vx[i]=p[2]||0;P.vy[i]=p[3]||0;P.code[i]=p[4]||0;});invalidateGrid();
}
function minImage(dx,dy,torus,W,H){
  if(torus){if(dx>W/2)dx-=W;else if(dx<-W/2)dx+=W;if(dy>H/2)dy-=H;else if(dy<-H/2)dy+=H;}
  return dx*dx+dy*dy;
}
/* production grid path: buildGrid + axisCells, visiting every directed candidate */
function gridPairs(xs,ys,n,R,boundary,W,H){
  const g=buildGrid(xs,ys,n,R,W,H,{}),torus=boundary==='TORUS',R2=R*R;
  const set=new Set(),directed=new Set();let dupDirected=0,selfEmitted=0;
  const ax=new Int32Array(3),ay=new Int32Array(3);
  for(let i=0;i<n;i++){
    const gx=g.cellOf[i]%g.cols,gy=(g.cellOf[i]/g.cols)|0;
    const nx=axisCells(gx,g.cols,torus,ax),ny=axisCells(gy,g.rows,torus,ay);
    for(let b=0;b<ny;b++)for(let a=0;a<nx;a++){
      const c=ax[a]+ay[b]*g.cols;
      for(let k=g.cellStart[c];k<g.cellStart[c+1];k++){
        const j=g.items[k];if(j===i)continue;
        const key=i*65536+j;if(directed.has(key))dupDirected++;directed.add(key);
        if(minImage(xs[j]-xs[i],ys[j]-ys[i],torus,W,H)<R2){set.add(Math.min(i,j)*65536+Math.max(i,j));}
      }
    }
  }
  return{set,directed,dupDirected,selfEmitted,grid:g};
}
function brutePairs(xs,ys,n,R,boundary,W,H){
  const set=new Set(),torus=boundary==='TORUS',R2=R*R;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(minImage(xs[j]-xs[i],ys[j]-ys[i],torus,W,H)<R2)set.add(i*65536+j);
  return set;
}
function diffSets(a,b){
  if(a.size!==b.size)return`розмір ${a.size} ≠ ${b.size}`;
  for(const k of a)if(!b.has(k))return`пара ${k>>16}-${k&65535} лише у сітці`;
  return null;
}
function f32arr(list){return Float32Array.from(list);}
function scenarioSets(){
  const out=[];const mk=(name,W,H,R,n,gen,seed)=>{
    const rng=mulberry32(seed),xs=new Float32Array(n),ys=new Float32Array(n),mx=f32Below(W),my=f32Below(H);
    for(let i=0;i<n;i++){const p=gen(rng,i,W,H,R);xs[i]=Math.min(mx,Math.max(0,Math.fround(p[0])));ys[i]=Math.min(my,Math.max(0,Math.fround(p[1])));}
    out.push({name,W,H,R,n,xs,ys});
  };
  const uni=(r,i,W,H)=>[r()*W,r()*H];
  mk('рівномірний 800×600 R=60',800,600,60,250,uni,1);
  mk('рівномірний 1000×700 R=73.3',1000,700,73.3,250,uni,2);
  mk('скупчення',900,600,45,260,(r,i,W,H)=>{const c=[[100,100],[450,300],[850,550]][i%3];return[(c[0]+(r()+r()+r()-1.5)*60+W)%W,(c[1]+(r()+r()+r()-1.5)*60+H)%H];},3);
  mk('межі клітинок',1000,700,70,240,(r,i,W,H,R)=>{const cw=W/Math.floor(W/R),ch=H/Math.floor(H/R);return[(1+Math.floor(r()*13))*cw+(r()-0.5)*1e-3,(1+Math.floor(r()*9))*ch+(r()-0.5)*1e-3];},4);
  mk('межі світу',800,600,60,200,(r,i,W,H)=>{const e=[0,1e-7,W-1e-4,W-1e-6];const f=[0,1e-7,H-1e-4,H-1e-6];return i%2?[e[i%4],r()*H]:[r()*W,f[i%4]];},5);
  mk('1 клітинка (R>W/2)',100,100,60,120,uni,6);
  mk('2 клітинки',100,100,40,120,uni,7);
  mk('2×2 R=34',100,100,34,120,uni,8);
  mk('3×3 R=33',100,100,33,120,uni,9);
  mk('R > світ',200,150,300,120,uni,10);
  mk('великий R=250',900,600,250,200,uni,11);
  mk('тонка смуга',1200,40,35,150,uni,12);
  for(let s=0;s<14;s++){
    const r=mulberry32(100+s);
    mk(`випадкова #${s}`,200+Math.floor(r()*1200),120+Math.floor(r()*800),5+r()*150,60+Math.floor(r()*200),uni,200+s);
  }
  return out;
}

/* --- T01–T04 invariants --- */
T('T01','Узгодженість масивів і state.count',()=>{
  const live=liveCheck();
  const lens=[P.x,P.y,P.vx,P.vy,P.code].every(a=>a.length===P.count)&&P.count===state.particleCount;
  const bad={x:new Float32Array(10),y:new Float32Array(9),vx:new Float32Array(10),vy:new Float32Array(10),code:new Uint8Array(10)};
  const v=checkInvariants(bad,10,100,100,1);
  const bad2=liveCheck.call(null).length;
  return[live.length===0&&lens&&v.some(e=>e.code==='E_ARRAY_LEN')&&bad2===0,`live=${live.length} порушень; пошкоджені масиви → ${v[0]?v[0].code:'не виявлено'}`,`N=${P.count}`];
});
T('T02','Скінченність: NaN / ±Infinity у всіх масивах',()=>{
  const n=20,mk=()=>({x:new Float32Array(n).fill(5),y:new Float32Array(n).fill(5),vx:new Float32Array(n),vy:new Float32Array(n),code:new Uint8Array(n)});
  const res=[];for(const k of['x','y','vx','vy'])for(const bad of[NaN,Infinity,-Infinity]){const S=mk();S[k][7]=bad;const v=checkInvariants(S,n,100,100,1);res.push(v.length>0&&v[0].code==='E_NONFINITE'&&v[0].index===7);}
  return[res.every(Boolean)&&liveCheck().length===0,`${res.filter(Boolean).length}/${res.length} підстановок виявлено, індекс локалізовано`,'4 масиви × 3 значення'];
});
T('T03','Інваріант швидкості maxSpeed + ε',()=>{
  const S={x:new Float32Array(3).fill(1),y:new Float32Array(3).fill(1),vx:Float32Array.of(2.2,2.2,1.5),vy:Float32Array.of(0,0.01,1.5),code:new Uint8Array(3)};
  const v=checkInvariants(S,3,100,100,2.2);
  prime(300,31,'ASYMMETRIC');for(let k=0;k<60;k++)step(STEP_DT);
  const live=liveCheck();
  const oldMax=state.maxSpeed;state.maxSpeed=oldMax/4;enforceSpeedLimit();const afterLimit=liveCheck();
  return[v.length===1&&v[0].index===1&&live.length===0&&afterLimit.length===0,`ε=${speedEps(2.2).toExponential(1)}; перевищення 2.2→(2.2,0.01) виявлено; зниження maxSpeed застосовано негайно`,'N=300, 60 кроків, seed 31'];
});
T('T04','Інваріант позицій 0 ≤ x < W',()=>{
  const W=800,H=600,mk=(x,y)=>({x:Float32Array.of(x),y:Float32Array.of(y),vx:Float32Array.of(0),vy:Float32Array.of(0),code:Uint8Array.of(0)});
  const bad=[mk(800,1),mk(-0.001,1),mk(1,600),mk(Math.fround(800-1e-9),1)].map(S=>checkInvariants(S,1,W,H,1).length>0);
  const good=[mk(0,0),mk(f32Below(W),f32Below(H))].map(S=>checkInvariants(S,1,W,H,1).length===0);
  return[bad.every(Boolean)&&good.every(Boolean),`некоректні ${bad.filter(Boolean).length}/4 виявлено, межі 0 і f32Below(W) прийнято; fround(W−1e-9)=${Math.fround(800-1e-9)}`,'W=800 H=600'];
});
T('T05','Float32 overflow відхиляється до commit',()=>{
  prime(100,5,'ASYMMETRIC');const s0=sig();const res=[];
  const a=cloneSnap();a.particles.vx[0]=1e39;res.push(codeOf(()=>prepareLoad(a)));
  const b=cloneSnap();b.particles.x[3]=3.5e38*3;res.push(codeOf(()=>prepareLoad(b)));
  const c=cloneSnap();c.matrix[0]=1e40;res.push(codeOf(()=>prepareLoad(c)));
  const ok=res.every(r=>r==='E_F32_OVERFLOW');
  return[ok&&sig()===s0,`коди: ${res.join(', ')}; стан не змінено`,'1e39, 1.05e39, 1e40 (скінченні у JS)'];
});
/* --- T06–T08 boundaries --- */
function boundaryRig(boundary){
  const W=WORLD.width,H=WORLD.height;state.boundary=boundary;state.interactionMode='NEUTRAL';matrix.fill(0);
  state.damping=0.999;state.maxSpeed=50;state.interactionRadius=20;
  setParticles([[W-0.1,H/2,40,0],[0.1,H/4,-40,0],[W/2,H-0.1,0,40],[W/3,0.1,0,-40]]);
  const k=0.999*40/60;step(STEP_DT);return{W,H,k};
}
T('T06','TORUS: перехід через межу в обох напрямках',()=>{
  const{W,H,k}=boundaryRig('TORUS'),near=(a,b)=>Math.abs(a-b)<2e-3;
  const ok=near(P.x[0],k-0.1)&&near(P.x[1],W-(k-0.1))&&near(P.y[2],k-0.1)&&near(P.y[3],H-(k-0.1))&&P.vx[0]>0&&P.vx[1]<0&&liveCheck().length===0;
  return[ok,`x0=${P.x[0].toFixed(4)} (очік. ${(k-0.1).toFixed(4)}), x1=${P.x[1].toFixed(3)}; знак vx збережено`,`${W}×${H}, NEUTRAL, v=40`];
});
T('T07','REFLECT: координата і знак швидкості',()=>{
  const{W,H,k}=boundaryRig('REFLECT'),near=(a,b)=>Math.abs(a-b)<2e-3;
  const ok=near(P.x[0],W-(k-0.1))&&P.vx[0]<0&&near(P.x[1],k-0.1)&&P.vx[1]>0&&near(P.y[2],H-(k-0.1))&&P.vy[2]<0&&near(P.y[3],k-0.1)&&P.vy[3]>0
    &&Math.abs(Math.abs(P.vx[0])-39.96)<1e-3&&liveCheck().length===0;
  return[ok,`x0=${P.x[0].toFixed(4)} vx0=${P.vx[0].toFixed(3)}; x1=${P.x[1].toFixed(4)} vx1=${P.vx[1].toFixed(3)}; |v| не зросла`,`${W}×${H}, v=±40, 4 стіни`];
});
T('T08','Вихід за межі більш ніж на один розмір світу',()=>{
  const L=800,vals=[-3.7,-2.2,-1.3,-0.0001,0.5,1.5,2.5,5.3,17.9,100.1].map(m=>m*L);let bad=[];
  for(const v of vals){
    let p=v,fl=0;while(p<0||p>=L){if(p<0){p=-p;fl++;}else{p=2*L-p;fl++;}}
    const r=reflectCoord(v,L),f=_flip;if(Math.abs(r-p)>1e-6||f!==(fl%2===1))bad.push('R'+v);
    let q=v;while(q<0)q+=L;while(q>=L)q-=L;if(Math.abs(wrapTorus(v,L)-q)>1e-6)bad.push('T'+v);
  }
  const edge=[reflectCoord(L,L),wrapTorus(L,L),wrapTorus(-1e-20,L)];
  const guard=[guardPos(edge[0],f32Below(L)),guardPos(edge[1],f32Below(L)),guardPos(edge[2],f32Below(L))].every(x=>x>=0&&x<L);
  return[bad.length===0&&guard,bad.length?'розбіжності: '+bad.join(','):`${vals.length} значень × 2 моделі збігаються з ітеративним еталоном; точні межі → у [0,L)`,'L=800, від −3.7L до 100.1L'];
});
/* --- T09–T12 scaling --- */
const scaleSrc=()=>({count:3,x:f32arr([100,200,300]),y:f32arr([50,100,150]),vx:f32arr([1,-1,0.5]),vy:f32arr([0.5,1,-1]),code:Uint8Array.of(1,2,3)});
T('T09','Ізотропне масштабування',()=>{
  const s=scaleSrc(),r=computeScaling(s,60,2.2,800,600,1600,1200),p=r.particles;
  const ok=[0,1,2].every(i=>p.x[i]===s.x[i]*2&&p.y[i]===s.y[i]*2&&p.vx[i]===s.vx[i]*2&&p.vy[i]===s.vy[i]*2)&&Math.abs(r.R-120)<1e-9&&Math.abs(r.maxSpeed-4.4)<1e-9;
  return[ok,`sx=sy=2: x,y,vx,vy ×2; R'=${r.R}; maxSpeed'=${r.maxSpeed}`,'800×600 → 1600×1200'];
});
T('T10','Анізотропне масштабування',()=>{
  const s=scaleSrc(),r=computeScaling(s,60,2.2,800,600,1600,300),p=r.particles;
  const a=[0,1,2].every(i=>p.x[i]===s.x[i]*2&&p.y[i]===s.y[i]*0.5&&p.vx[i]===s.vx[i]*2&&p.vy[i]===s.vy[i]*0.5)&&Math.abs(r.R-60)<1e-9&&Math.abs(r.maxSpeed-2.2)<1e-9;
  const r2=computeScaling(s,60,2.2,800,600,1200,480),q=r2.particles;
  const near=(u,v)=>Math.abs(u-v)<1e-5*Math.max(1,Math.abs(v));
  const b=[0,1,2].every(i=>near(q.x[i],s.x[i]*1.5)&&near(q.y[i],s.y[i]*0.8)&&near(q.vx[i],s.vx[i]*1.5)&&near(q.vy[i],s.vy[i]*0.8))&&near(r2.R,60*Math.sqrt(1.2));
  return[a&&b,`2×0.5: R'=${r.R} (scaleMean=1); 1.5×0.8: R'=${r2.R.toFixed(3)}`,'sx≠sy, дві конфігурації'];
});
T('T11','Після масштабування швидкості ≤ maxSpeed′',()=>{
  const s={count:3,x:f32arr([10,20,30]),y:f32arr([10,20,30]),vx:f32arr([2.2,0,-2.2]),vy:f32arr([0,0,2.2]),code:new Uint8Array(3)};
  const r=computeScaling(s,60,2.2,800,600,1600,150),p=r.particles;
  const sp=i=>Math.hypot(p.vx[i],p.vy[i]);
  const ok=[0,1,2].every(i=>sp(i)<=r.maxSpeed+speedEps(r.maxSpeed))&&p.vx[0]>0&&p.vy[0]===0&&p.vx[1]===0&&p.vy[1]===0&&p.vx[2]<0&&p.vy[2]>0;
  return[ok,`maxSpeed′=${r.maxSpeed.toFixed(4)}; швидкості ${sp(0).toFixed(4)}, ${sp(1)}, ${sp(2).toFixed(4)}; напрямок збережено, нуль не нормалізується`,'sx=2, sy=0.25'];
});
T('T12','Rollback некоректного масштабування',()=>{
  prime(150,12,'ASYMMETRIC');for(let k=0;k<5;k++)step(STEP_DT);
  state.interactionRadius=6;const s0=sig(),W=WORLD.width,H=WORLD.height,res=[];
  for(const[w,h]of[[NaN,500],[1e9,600],[W*0.2,H*0.2],[-5,300],[Infinity,300]]){res.push(codeOf(()=>scaleWorld(w,h)));if(sig()!==s0)return[false,`стан змінено після scaleWorld(${w},${h})`,''];}
  return[res.every(r=>r!=='NO_THROW'&&!r.startsWith('NON_')),`відмови: ${res.join(', ')}; стан і світ не змінені`,'5 некоректних запитів'];
});
/* --- T13–T21 snapshot validation --- */
T('T13','Snapshot: world обов\'язковий',()=>{
  prime(60,13);const rs=[];
  let a=cloneSnap();delete a.world.width;rs.push(rejects(()=>prepareLoad(a)));
  a=cloneSnap();delete a.world.height;rs.push(rejects(()=>prepareLoad(a)));
  a=cloneSnap();delete a.world;rs.push(rejects(()=>prepareLoad(a)));
  return[rs.every(Boolean),`відсутні width / height / world: ${rs.map(Number).join('')}`,'N=60'];
});
T('T14','Snapshot: рядки замість чисел у world',()=>{
  prime(60,14);const a=cloneSnap();a.world.width=String(a.world.width);
  const b=cloneSnap();b.world.height=String(b.world.height);
  const ca=codeOf(()=>prepareLoad(a)),cb=codeOf(()=>prepareLoad(b));
  return[ca==='E_WORLD_TYPE'&&cb==='E_WORLD_TYPE',`коди ${ca}, ${cb}`,'"800"-подібні значення'];
});
T('T15','Snapshot: нульові, від\'ємні, нескінченні, надмірні world',()=>{
  prime(60,15);const vals=[0,-100,NaN,Infinity,-Infinity,1e9,5],res=[];
  for(const v of vals){const a=cloneSnap();a.world.width=v;res.push(rejects(()=>prepareLoad(a)));}
  return[res.every(Boolean),`відхилено ${res.filter(Boolean).length}/${vals.length}: ${vals.join(', ')}`,`діапазон світу [${LIMITS.world}]`];
});
T('T16','Snapshot: координати поза вихідним світом',()=>{
  prime(60,16);const W=WORLD.width,H=WORLD.height,res=[];
  for(const[k,v]of[['x',W],['x',-1],['x',W+5],['y',H],['y',-500],['x',W-1e-9]]){const a=cloneSnap();a.particles[k][1]=v;res.push(codeOf(()=>prepareLoad(a)));}
  const a=cloneSnap();a.world.width=W/2;res.push(codeOf(()=>prepareLoad(a)));
  return[res.every(r=>r==='E_COORD_RANGE'),`коди: ${res.join(', ')}; x=W−1e-9 → Float32 = W, відхилено явно`,`world ${W}×${H}`];
});
T('T17','Snapshot: швидкість понад maxSpeed',()=>{
  prime(60,17);const ms=state.maxSpeed;
  const a=cloneSnap();a.particles.vx[0]=ms*1.5;a.particles.vy[0]=0;
  const b=cloneSnap();b.particles.vx[2]=ms;b.particles.vy[2]=0;delete b.state_hash;
  const ra=codeOf(()=>prepareLoad(a)),rb=codeOf(()=>prepareLoad(b));
  return[ra==='E_SPEED'&&rb==='NO_THROW',`1.5×maxSpeed → ${ra}; рівно maxSpeed → ${rb} (прийнято)`,`maxSpeed=${ms}`];
});
T('T18','Snapshot: версії',()=>{
  prime(60,18);const res=[];
  for(const k of['schema_version','ontology_version','contextual_model_version','engine_version']){const a=cloneSnap();delete a[k];res.push(codeOf(()=>prepareLoad(a))==='E_VERSION_MISSING');}
  for(const[k,v]of[['schema_version',2],['ontology_version','SUBIT-32'],['contextual_model_version','x'],['engine_version','9.9.9']]){const a=cloneSnap();a[k]=v;res.push(codeOf(()=>prepareLoad(a))==='E_VERSION_INCOMPAT');}
  const w=cloneSnap();w.color_mapping_version='other';w.engine_version='0.1.5';const pr=errOf(()=>prepareLoad(w))?null:prepareLoad(w);
  return[res.every(Boolean)&&pr&&pr.warnings.length===2,`відсутні ×4, несумісні ×4 відхилено; colour/engine 0.1.5 → ${pr?pr.warnings.length:'?'} попередження`,'compat: '+COMPAT_ENGINES.join(', ')];
});
T('T19','Невідомі boundary / interaction mode',()=>{
  prime(60,19,'ASYMMETRIC','REFLECT');const s0=sig(),res=[];
  for(const v of['FOO','torus','',null,5]){const a=cloneSnap();a.physics_parameters.boundary=v;res.push(rejects(()=>prepareLoad(a)));}
  for(const v of['FOO','neutral',null]){const a=cloneSnap();a.interaction.mode=v;res.push(rejects(()=>prepareLoad(a)));}
  const a=cloneSnap();delete a.physics_parameters.boundary;res.push(rejects(()=>prepareLoad(a),'E_MISSING'));
  return[res.every(Boolean)&&sig()===s0&&state.boundary==='REFLECT',`відхилено ${res.filter(Boolean).length}/${res.length}; режим не підставлено мовчки`,'REFLECT/ASYMMETRIC активні'];
});
T('T20','Межі seed (uint32)',()=>{
  prime(60,20);const base=JSON.parse(JSON.stringify(buildConfig())),vals=[[0,true],[4294967295,true],[-1,false],[4294967296,false],[1.5,false],[Infinity,false],[NaN,false],['123',false],[null,false]];
  const bad=[];for(const[v,ok]of vals){const a={...base,particle_seed:v};const e=errOf(()=>prepareLoad(a));if(ok!==(e===null)||(e&&e.code!=='E_SEED'))bad.push(String(v));}
  const ui=[parseSeedInput('0')===0,parseSeedInput('4294967295')===4294967295,parseSeedInput('-1')===null,parseSeedInput('4294967296')===null,parseSeedInput('1.5')===null,parseSeedInput('Infinity')===null,parseSeedInput('12abc')===null].every(Boolean);
  return[bad.length===0&&ui,bad.length?'помилки: '+bad.join(', '):'0 і 4294967295 прийнято; −1, 4294967296, 1.5, ∞, NaN, "123", null → E_SEED; UI-парсер строгий','без unsigned coercion'];
});
T('T21','Межі кількості частинок: UI = validator = рушій',()=>{
  const s=$('s-count'),okUI=Number(s.min)===MIN_PARTICLES&&Number(s.max)===MAX_PARTICLES;
  const mkSnap=n=>sandbox(()=>{prime(n,21,'NEUTRAL');return JSON.parse(JSON.stringify(buildSnapshot()));});
  const lo=mkSnap(MIN_PARTICLES),hi=mkSnap(MAX_PARTICLES);
  const accept=[lo,hi].map(sn=>errOf(()=>prepareLoad(sn))===null);
  const rej=[];for(const n of[MIN_PARTICLES-1,MAX_PARTICLES+1]){const a=JSON.parse(JSON.stringify(lo));a.physics_parameters.particleCount=n;a.particles.count=n;rej.push(rejects(()=>prepareLoad(a),'E_RANGE'));}
  const cfg=JSON.parse(JSON.stringify(buildConfig()));const r2=[9,4001].map(n=>{const c={...cfg,physics_parameters:{...cfg.physics_parameters,particleCount:n}};return rejects(()=>prepareLoad(c),'E_RANGE');});
  const bounded=sandbox(()=>{state.particleCount=MAX_PARTICLES;initParticles(1);return P.count===MAX_PARTICLES&&liveCheck().length===0;});
  return[okUI&&accept.every(Boolean)&&rej.every(Boolean)&&r2.every(Boolean)&&bounded,`UI [${s.min},${s.max}]; snapshot ${MIN_PARTICLES}/${MAX_PARTICLES} прийнято, ${MIN_PARTICLES-1}/${MAX_PARTICLES+1} відхилено; рушій тримає ${MAX_PARTICLES}`,'MIN=10 MAX=4000'];
});
/* --- T22–T26 spatial grid --- */
T('T22','Spatial Grid ≡ Brute Force (виробничий buildGrid)',()=>{
  const sc=scenarioSets();let checked=0,pairs=0;
  for(const s of sc)for(const b of BOUNDARIES){
    const g=gridPairs(s.xs,s.ys,s.n,s.R,b,s.W,s.H),br=brutePairs(s.xs,s.ys,s.n,s.R,b,s.W,s.H),d=diffSets(g.set,br);
    checked++;pairs+=br.size;if(d)return[false,`${s.name} / ${b}: ${d}`,`W=${s.W} H=${s.H} R=${s.R} n=${s.n}`];
  }
  return[true,`${checked} порівнянь (${sc.length} розміщень × 2 межі), ${pairs} пар збігаються повністю`,'uniform, cluster, cell/world edges, 1–3 cells, R>world, random'];
});
T('T23','Spatial Grid TORUS: сусідство через межі',()=>{
  const W=800,H=600,R=50,xs=f32arr([5,795,5,795,400,5]),ys=f32arr([5,595,300,300,300,595]);
  const g=gridPairs(xs,ys,6,R,'TORUS',W,H),b=brutePairs(xs,ys,6,R,'TORUS',W,H);
  const need=[[0,1],[2,3],[0,5],[1,5]].map(([i,j])=>g.set.has(i*65536+j));
  const W2=100,xs2=f32arr([2,98]),ys2=f32arr([50,50]),g2=gridPairs(xs2,ys2,2,40,'TORUS',W2,100);
  return[need.every(Boolean)&&!diffSets(g.set,b)&&g2.set.size===1,`кутове, вертикальне, горизонтальне сусідство знайдено; 2 клітинки: ${g2.set.size} пара`,'W=800 H=600 R=50'];
});
T('T24','Spatial Grid REFLECT: без періодичного сусідства',()=>{
  const W=800,H=600,R=50,xs=f32arr([5,795,5,795,400,5]),ys=f32arr([5,595,300,300,300,595]);
  const g=gridPairs(xs,ys,6,R,'REFLECT',W,H),b=brutePairs(xs,ys,6,R,'REFLECT',W,H);
  const none=[[0,1],[2,3],[0,5],[1,5]].every(([i,j])=>!g.set.has(i*65536+j));
  const xs2=f32arr([2,98]),ys2=f32arr([50,50]),g2=gridPairs(xs2,ys2,2,40,'REFLECT',100,100);
  return[none&&!diffSets(g.set,b)&&g2.set.size===0,`протилежні межі не з'єднані; пар=${g.set.size}, еталон=${b.size}`,'ті самі позиції, що в T23'];
});
T('T25','Межі клітинок: частинки по обидва боки',()=>{
  const cfg=[[800,600,100],[1000,700,70],[1234,777,91.7]];let n=0;
  for(const[W,H,R]of cfg)for(const b of BOUNDARIES){
    const cols=Math.floor(W/R),rows=Math.floor(H/R),cw=W/cols,ch=H/rows,xs=[],ys=[];
    for(let c=1;c<cols;c++){xs.push(Math.fround(c*cw-1e-3),Math.fround(c*cw+1e-3));ys.push(100,100);}
    for(let r=1;r<rows;r++){xs.push(50,50);ys.push(Math.fround(r*ch-1e-3),Math.fround(r*ch+1e-3));}
    xs.push(Math.fround(cw-1e-3),Math.fround(cw+1e-3));ys.push(Math.fround(ch-1e-3),Math.fround(ch+1e-3)); /* діагональ */
    const X=f32arr(xs),Y=f32arr(ys),g=gridPairs(X,Y,X.length,R,b,W,H),br=brutePairs(X,Y,X.length,R,b,W,H),d=diffSets(g.set,br);
    if(d||br.size<cols+rows-2)return[false,`${W}×${H} R=${R} ${b}: ${d||'замало пар'}`,''];n+=br.size;
  }
  return[true,`${cfg.length*2} конфігурацій, ${n} пар через межі клітинок (в т.ч. діагональ і нецілий cellW)`,'відстань між частинками 0.002'];
});
T('T26','Без самопар і дублікатів',()=>{
  const sc=scenarioSets().filter((s,i)=>i%2===0||s.W<=200);let dup=0,asym=0,self=0;
  for(const s of sc)for(const b of BOUNDARIES){
    const g=gridPairs(s.xs,s.ys,s.n,s.R,b,s.W,s.H);dup+=g.dupDirected;self+=g.selfEmitted;
    for(const k of g.directed){const i=Math.floor(k/65536),j=k%65536;if(i===j)self++;if(!g.directed.has(j*65536+i)&&g.set.has(Math.min(i,j)*65536+Math.max(i,j)))asym++;}
  }
  return[dup===0&&asym===0&&self===0,`повторні відвідини=${dup}, самопари=${self}, несиметричні=${asym} (${sc.length*2} прогонів, включно з 1–2 клітинки TORUS)`,'канонізація min/max'];
});
/* --- T27–T31 transactions and determinism --- */
T('T27','Snapshot round-trip: Export → Import → Export',()=>{
  prime(200,555,'ASYMMETRIC');for(let k=0;k<10;k++)step(STEP_DT);
  const s1=JSON.parse(JSON.stringify(buildSnapshot()));
  prime(50,9999,'RANDOM','REFLECT');matrix.fill(0);state.damping=0.5;
  commitLoad(prepareLoad(s1));
  const s2=JSON.parse(JSON.stringify(buildSnapshot()));delete s1.created_at;delete s2.created_at;delete s1.provenance;delete s2.provenance;
  const same=JSON.stringify(s1)===JSON.stringify(s2);
  return[same,same?`ідентично: N=${s1.particles.count}, step=${s1.sim_step}, hash=${s1.state_hash}`:'експорти відрізняються','JSON.stringify/parse між кроками'];
});
T('T28','Snapshot transaction: rollback, активний стан збережено',()=>{
  prime(120,28,'SYMMETRIC','REFLECT');for(let k=0;k<5;k++)step(STEP_DT);
  const good=cloneSnap();const s0=sig(),res=[];
  prime(120,28,'SYMMETRIC','REFLECT');for(let k=0;k<5;k++)step(STEP_DT);
  const cases=[a=>{a.particles.x[100]=-5;},a=>{a.particles.vy[3]=1e39;},a=>{a.physics_parameters.boundary='X';},a=>{a.matrix[7]=99;},a=>{a.state_hash='deadbeef';},a=>{a.particles.y.pop();},a=>{a.particle_seed=-1;}];
  const s1=sig();
  for(const c of cases){const a=JSON.parse(JSON.stringify(good));c(a);const ok=loadExperimentQuiet(a)===false&&sig()===s1;res.push(ok);}
  const prep=prepareLoad(good);prime(77,1,'RANDOM','TORUS');const s2=sig();
  const e=errOf(()=>commitLoad(prep,{_testInjectFailure:true}));
  return[res.every(Boolean)&&!!e&&sig()===s2,`${res.filter(Boolean).length}/${cases.length} некоректних Snapshot відхилено без змін; збій commit відкотив стан`,'VALIDATE/PREPARE та COMMIT'];
});
function loadExperimentQuiet(d){try{commitLoad(prepareLoad(d));return true;}catch(e){return false;}}
function replay(seed,n,steps,boundary){
  prime(n,seed,'SUBIT_CONTEXTUAL',boundary);const h0=stateHash(),hs=[];
  for(let k=0;k<steps;k++){step(STEP_DT);if(k%20===19)hs.push(stateHash());}
  return{h0,hs,end:stateHash(),m:fnv1a([matrix])};
}
T('T29','Детермінований replay',()=>{
  const r=[];for(const b of BOUNDARIES){const a=replay(777,300,200,b),c=replay(777,300,200,b);r.push(JSON.stringify(a)===JSON.stringify(c));}
  const d=replay(778,300,200,'TORUS'),e=replay(777,300,200,'TORUS');
  return[r.every(Boolean)&&d.end!==e.end,`повтор збігається побітово для 10 контрольних точок × 2 межі; інший seed дає інший стан`,'seed 777, N=300, 200 кроків, те саме середовище'];
});
T('T30','Довгий прогін: інваріанти зберігаються',()=>{
  const rng=mulberry32(30);let checks=0;
  for(const b of BOUNDARIES){
    prime(350,30,'ASYMMETRIC',b);
    for(let k=1;k<=600;k++){
      step(STEP_DT);
      if(k%50===0){ /* поштовх як у UI, потім негайне обмеження швидкості */
        for(let i=0;i<P.count;i+=3){P.vx[i]+=(rng()-0.5)*40;P.vy[i]+=(rng()-0.5)*40;}enforceSpeedLimit();
      }
      if(k===300){const W=WORLD.width,H=WORLD.height;scaleWorld(W*0.9,H*1.1);}
      if(k%25===0){const v=liveCheck();checks++;if(v.length)return[false,`${b} крок ${k}: ${v[0].code} ${v[0].msg}`,'seed 30'];}
    }
  }
  return[true,`2 межі × 600 кроків, ${checks} перевірок, масштабування посеред прогону, поштовхи кожні 50 кроків`,'N=350, ASYMMETRIC'];
});
T('T31','Кольори не впливають на фізику',()=>{
  const run=()=>{prime(250,31,'SUBIT_CONTEXTUAL','TORUS');for(let k=0;k<80;k++){step(STEP_DT);if(k%10===0)render();}return stateHash();};
  const a=run();const orig=COLOR_MAPPING;
  COLOR_MAPPING={id:'test-inverted',groupFor:c=>7-orig.groupFor(c)};
  let b;try{b=run();}finally{COLOR_MAPPING=orig;}
  prime(100,3,'ASYMMETRIC');const h=stateHash();render();const h2=stateHash();
  return[a===b&&h===h2,`хеш однаковий (${a}) з іншою картою; render() стан не змінює`,'інвертована карта кольорів'];
});

const GATES=[
  ['Фізичні інваріанти перевіряються',['T01','T02','T03','T04','T30']],
  ['Float32 safety підтверджена',['T05']],
  ['Spatial Grid ≡ Brute Force',['T22','T23','T24','T25','T26']],
  ['TORUS і REFLECT окремо',['T06','T07','T08','T23','T24']],
  ['Анізотропне масштабування зберігає інваріанти',['T09','T10','T11','T12']],
  ['Сувора валідація Snapshot',['T13','T14','T15','T16','T17','T18','T19','T27']],
  ['Rollback транзакції',['T12','T28']],
  ['Сувора валідація seed',['T20']],
  ['Узгоджені межі UI / Snapshot',['T21']],
  ['FIELD: геном, детермінізм, симетрія, інваріанти',['F01','F02','F03','F04','F05']],
  ['FIELD: Snapshot, масштабування, rollback, сумісність',['F06','F07','F08','F09']],
  ['FIELD: вигляд, інструменти, галерея, UI = валідатор',['F10','F11','F12','F13']],
  ['Міст до репозиторію: картка, метрики, provenance',['F14','F15','F16']],
  ['Усі обов\'язкові тести пройшли',null],
];
const manual={browser:false,docs:false};
let lastResults=[];
function runSelfTests(){
  const results=[];
  for(const t of TESTS){
    const t0=performance.now();let r;
    try{
      const out=sandbox(()=>{if(t.id[0]!=='F')state.engine='PAIR';return t.fn();});
      if(out[0]==='SKIP')r={status:'SKIP',detail:out[1]||'',scenario:''};
      else r={status:out[0]?'PASS':'FAIL',detail:out[1]||'',scenario:out[2]||''};
    }catch(e){r={status:'FAIL',detail:'виняток: '+(e&&e.message),scenario:''};}
    r.id=t.id;r.name=t.name;r.ms=performance.now()-t0;results.push(r);
  }
  lastResults=results;window.__subitResults=results;
  showTestResults(results);updateGateTag();
  return results;
}
function gateStatus(results){
  const by=Object.fromEntries(results.map(r=>[r.id,r.status]));
  const gates=GATES.map(([name,ids])=>{
    const ok=ids?ids.every(i=>by[i]==='PASS'):results.length===TESTS.length&&results.every(r=>r.status==='PASS');
    return{name,ok};
  });
  gates.push({name:'Фактичний запуск у браузері (ручне підтвердження)',ok:manual.browser,manual:'browser'});
  gates.push({name:'Результати задокументовані (ручне підтвердження)',ok:manual.docs,manual:'docs'});
  const auto=gates.slice(0,GATES.length).every(g=>g.ok),all=gates.every(g=>g.ok);
  return{gates,auto,all};
}
function updateGateTag(){
  const tag=$('gate-tag');
  if(!lastResults.length){tag.textContent='тести не запускались';return;}
  const g=gateStatus(lastResults);
  tag.textContent=g.all?'INTEGRITY VERIFIED':g.auto?'авто-ворота пройдено':'NOT VERIFIED';
}
function showTestResults(results){
  const pass=results.filter(r=>r.status==='PASS').length,failN=results.filter(r=>r.status==='FAIL').length,skip=results.filter(r=>r.status==='SKIP').length;
  const g=gateStatus(results);
  const verdictClass=g.all?'ok':(failN||skip)?'bad':'pend';
  const verdict=g.all?'INTEGRITY VERIFIED':(failN||skip)?'SPECIFICATION DRAFT / IMPLEMENTATION NOT VERIFIED':'АВТОМАТИЧНІ ВОРОТА ПРОЙДЕНО · очікується ручне підтвердження Gate 3 і 5';
  const sheet=$('test-sheet');sheet.textContent='';
  const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
  sheet.appendChild(el('h3','',`SUBIT-PARTICLE ${ENGINE_VERSION} · регресійний набір`));
  sheet.appendChild(el('div','sub',`${navigator.userAgent.slice(0,90)} · світ ${WORLD.width}×${WORLD.height} · ${new Date().toISOString()}`));
  const sum=el('div','summary');sum.appendChild(el('span','st PASS',`PASS ${pass}`));sum.appendChild(el('span','st FAIL',`FAIL ${failN}`));sum.appendChild(el('span','st SKIP',`SKIP ${skip}`));
  sum.appendChild(el('span','',`з ${results.length} · SKIP не вважається успіхом`));sheet.appendChild(sum);
  sheet.appendChild(el('div','verdict '+verdictClass,verdict));
  for(const r of results){
    const row=el('div','t-row');row.appendChild(el('span','id',r.id));row.appendChild(el('span','st '+r.status,r.status));
    const c=el('div');c.appendChild(el('div','',r.name));c.appendChild(el('div','det',r.detail+(r.scenario?`  ·  сценарій: ${r.scenario}`:'')));row.appendChild(c);sheet.appendChild(row);
  }
  sheet.appendChild(el('h3','','Definition of Done'));sheet.lastChild.style.marginTop='14px';
  g.gates.forEach((gt,i)=>{
    const row=el('div','gate');
    if(gt.manual){const cb=document.createElement('input');cb.type='checkbox';cb.id='manual-'+gt.manual;cb.checked=manual[gt.manual];
      cb.addEventListener('change',()=>{manual[gt.manual]=cb.checked;showTestResults(lastResults);updateGateTag();});row.appendChild(cb);}
    else row.appendChild(el('b','',gt.ok?'✓':'✗'));
    const lab=el('label','',`${i+1}. ${gt.name}`);if(gt.manual)lab.htmlFor='manual-'+gt.manual;row.appendChild(lab);sheet.appendChild(row);
  });
  const btns=el('div','btn-row');btns.style.marginTop='12px';
  const copy=el('button','btn','Копіювати звіт (JSON)'),rerun=el('button','btn','Запустити знову'),close=el('button','btn primary','Закрити');
  copy.addEventListener('click',async()=>{
    const rep=JSON.stringify({engine:ENGINE_VERSION,ua:navigator.userAgent,world:[WORLD.width,WORLD.height],at:new Date().toISOString(),results:lastResults.map(({id,name,status,detail,scenario})=>({id,name,status,detail,scenario}))},null,1);
    try{await navigator.clipboard.writeText(rep);toast('Звіт скопійовано','ok');}catch(e){openJsonSheet('Звіт тестів','скопіюйте вручну',rep,'subit-test-report.json',false);}
  });
  rerun.addEventListener('click',()=>{runSelfTests();});
  close.addEventListener('click',()=>$('test-overlay').classList.remove('show'));
  btns.append(copy,rerun,close);sheet.appendChild(btns);
  $('test-overlay').classList.add('show');
  console.log(`SUBIT-PARTICLE ${ENGINE_VERSION}: PASS ${pass} FAIL ${failN} SKIP ${skip}`);
  results.filter(r=>r.status!=='PASS').forEach(r=>console.log(r.status,r.id,r.name,r.detail));
}

function setRange(id,min,max){const e=$(id);e.min=min;e.max=max;}
/* ============================================================
   Presets: bundles of existing parameters, applied through the same validators
   ============================================================ */
const PRESETS=[
  {name:'Базовий',tag:'1500',p:{particleCount:1500,interactionRadius:60,damping:0.88,maxSpeed:2.2,boundary:'TORUS',mode:'SUBIT_CONTEXTUAL',wWho:1.0,wWhere:0.8,wWhen:0.8,wCross:0.4}},
  {name:'Спокій',tag:'800',p:{particleCount:800,interactionRadius:70,damping:0.92,maxSpeed:1.2,boundary:'TORUS',mode:'SUBIT_CONTEXTUAL',wWho:0.8,wWhere:0.6,wWhen:0.6,wCross:0.2}},
  {name:'Рій',tag:'2500',p:{particleCount:2500,interactionRadius:45,damping:0.8,maxSpeed:3.5,boundary:'TORUS',mode:'ASYMMETRIC',wWho:1.0,wWhere:0.8,wWhen:0.8,wCross:0.4}},
  {name:'Кристал',tag:'1200',p:{particleCount:1200,interactionRadius:90,damping:0.95,maxSpeed:1.0,boundary:'REFLECT',mode:'SYMMETRIC',wWho:1.0,wWhere:0.8,wWhen:0.8,wCross:0.4}},
  {name:'Хаос',tag:'3000',p:{particleCount:3000,interactionRadius:35,damping:0.7,maxSpeed:5,boundary:'TORUS',mode:'RANDOM',wWho:1.0,wWhere:0.8,wWhen:0.8,wCross:0.4}},
  {name:'Щільний',tag:'4000',p:{particleCount:4000,interactionRadius:30,damping:0.85,maxSpeed:2.5,boundary:'REFLECT',mode:'SUBIT_CONTEXTUAL',wWho:1.5,wWhere:1.0,wWhen:1.0,wCross:0.6}},
  {name:'Нейтральний',tag:'1000',p:{particleCount:1000,interactionRadius:60,damping:0.9,maxSpeed:2.0,boundary:'TORUS',mode:'NEUTRAL',wWho:1.0,wWhere:0.8,wWhen:0.8,wCross:0.4}},

  {name:'Колонії',tag:'2700',engine:'FIELD',p:{particleCount:2700,interactionRadius:10,damping:0.88,maxSpeed:2.5,boundary:'TORUS',mode:'NEUTRAL',wWho:1,wWhere:0.8,wWhen:0.8,wCross:0.4,engine:'FIELD',field:{...FIELD_DEFAULTS},genes:{"v0": 0.9, "tumble": 0.01, "rot": 0.01, "omega": 0, "chi": 0.6, "sec": 0.002, "decay": 0.02, "dif": 0.2, "align": 0.1, "rmax": 14, "steric": 0.5, "chn": 0.3, "cons": 0.004, "nr": 0.002},genomeSeed:11,speciesSeed:0x5B17C0DE,divergence:0.15}},
  {name:'Краплі',tag:'2700',engine:'FIELD',p:{particleCount:2700,interactionRadius:10,damping:0.88,maxSpeed:2.5,boundary:'TORUS',mode:'NEUTRAL',wWho:1,wWhere:0.8,wWhen:0.8,wCross:0.4,engine:'FIELD',field:{...FIELD_DEFAULTS},genes:{"v0": 0.9, "tumble": 0.01, "rot": 0.01, "omega": 0.1, "chi": 0.5, "sec": 0.002, "decay": 0.02, "dif": 0.2, "align": 0.3, "rmax": 20, "steric": 0.5, "chn": 0.3, "cons": 0.004, "nr": 0.002},genomeSeed:12,speciesSeed:0x5B17C0DE,divergence:0.15}},
  {name:'Черви',tag:'2700',engine:'FIELD',p:{particleCount:2700,interactionRadius:10,damping:0.88,maxSpeed:2.5,boundary:'TORUS',mode:'NEUTRAL',wWho:1,wWhere:0.8,wWhen:0.8,wCross:0.4,engine:'FIELD',field:{...FIELD_DEFAULTS},genes:{"v0": 0.9, "tumble": 0, "rot": 0.002, "omega": 0.3, "chi": 0.45, "sec": 0.002, "decay": 0.02, "dif": 0.2, "align": 0.9, "rmax": 50, "steric": 0.8, "chn": 0.3, "cons": 0.004, "nr": 0.002},genomeSeed:13,speciesSeed:0x5B17C0DE,divergence:0.15}},
  {name:'Дуги',tag:'2700',engine:'FIELD',p:{particleCount:2700,interactionRadius:10,damping:0.88,maxSpeed:2.5,boundary:'TORUS',mode:'NEUTRAL',wWho:1,wWhere:0.8,wWhen:0.8,wCross:0.4,engine:'FIELD',field:{...FIELD_DEFAULTS},genes:{"v0": 0.9, "tumble": 0.001, "rot": 0.003, "omega": 0.2, "chi": 0.55, "sec": 0.002, "decay": 0.02, "dif": 0.2, "align": 0.8, "rmax": 40, "steric": 0.5, "chn": 0.3, "cons": 0.004, "nr": 0.002},genomeSeed:14,speciesSeed:0x5B17C0DE,divergence:0.15}},
  {name:'Ройова',tag:'2700',engine:'FIELD',p:{particleCount:2700,interactionRadius:10,damping:0.88,maxSpeed:2.5,boundary:'TORUS',mode:'NEUTRAL',wWho:1,wWhere:0.8,wWhen:0.8,wCross:0.4,engine:'FIELD',field:{...FIELD_DEFAULTS},genes:{"v0": 0.9, "tumble": 0.001, "rot": 0.01, "omega": -0.2, "chi": 0.55, "sec": 0.002, "decay": 0.02, "dif": 0.1, "align": 0.6, "rmax": 45, "steric": 0.8, "chn": 0.3, "cons": 0.004, "nr": 0.002},genomeSeed:15,speciesSeed:0x5B17C0DE,divergence:0.15}},
  {name:'Плями',tag:'2700',engine:'FIELD',p:{particleCount:2700,interactionRadius:10,damping:0.88,maxSpeed:2.5,boundary:'TORUS',mode:'NEUTRAL',wWho:1,wWhere:0.8,wWhen:0.8,wCross:0.4,engine:'FIELD',field:{...FIELD_DEFAULTS},genes:{"v0": 0.9, "tumble": 0.01, "rot": 0.01, "omega": 0.1, "chi": 0.35, "sec": 0.002, "decay": 0.02, "dif": 0.2, "align": 0.3, "rmax": 14, "steric": 0.5, "chn": 0.3, "cons": 0.004, "nr": 0.002},genomeSeed:16,speciesSeed:0x5B17C0DE,divergence:0.15}},
];
function validatePresetBase(p){
  const L=LIMITS;
  return{
    particleCount:reqInt(p.particleCount,'particleCount',...L.particles),
    interactionRadius:reqNum(p.interactionRadius,'interactionRadius',...L.radius),
    damping:reqNum(p.damping,'damping',...L.damping),
    maxSpeed:reqNum(p.maxSpeed,'maxSpeed',...L.maxSpeed),
    boundary:reqEnum(p.boundary,BOUNDARIES,'boundary'),
    mode:reqEnum(p.mode,MODES,'interaction mode'),
    wWho:reqNum(p.wWho,'wWho',...L.weight),wWhere:reqNum(p.wWhere,'wWhere',...L.weight),
    wWhen:reqNum(p.wWhen,'wWhen',...L.weight),wCross:reqNum(p.wCross,'wCross',...L.weight),
  };
}
function applyPreset(preset){
  const v=validatePreset(preset.p);                       /* VALIDATE */
  const matrixNew=buildMatrix(v.mode,state.matrixSeed,weightsOf(v));   /* PREPARE */
  const gen=generateStart(v.particleCount,state.particleSeed,WORLD.width,WORLD.height,v.engine,v.interactionRadius);
  Object.assign(state,{particleCount:v.particleCount,interactionRadius:v.interactionRadius,damping:v.damping,maxSpeed:v.maxSpeed,   /* COMMIT */
    boundary:v.boundary,interactionMode:v.mode,wWho:v.wWho,wWhere:v.wWhere,wWhen:v.wWhen,wCross:v.wCross,engine:v.engine});
  if(v.engine==='FIELD')commitPresetField(v);
  PROV={source:'preset',presetId:preset.name||''};
  allocParticles(gen.count);P.x.set(gen.x);P.y.set(gen.y);P.vx.set(gen.vx);P.vy.set(gen.vy);P.code.set(gen.code);
  simStepCounter=0;matrix.set(matrixNew);renderMatrixPreview();invalidateGrid();
}

/* ============================================================
   Visual settings (never part of physics or Snapshot)
   ============================================================ */
const LOOK_DEFAULT={colorMode:'strain',glow:true,size:2.4,trail:0,vectors:false,grid:false,ring:true,hud:true,hires:true,saver:false,
  tool:'push',toolRadius:120,toolStrength:6,tab:'sim',fieldLayer:false,fieldGain:1,fieldParticles:true};
const LOOK_LIMITS={size:[1,6],trail:[0,0.95],toolRadius:[40,300],toolStrength:[1,20],fieldGain:[0.2,4]};
const COLOR_MODES={hypo:'Гіпотеза lowbit',who:'WHO',where:'WHERE',when:'WHEN',speed:'Швидкість',mono:'Моно',dir:'Напрямок руху',bio:'Біо (напрямок, зелено-блакитний)',strain:'Штами (флуоресцентні)',hopfBase:'Hopf observable · (w,d)',hopfX:'Hopf · X',hopfY:'Hopf · Y',hopfZ:'Hopf · Z'};
const TOOLS=['off','push','pull','swirl','draw','feed'];
const TOOL_NAMES={off:'Інструмент вимкнено',push:'Відштовхування',pull:'Притягання',swirl:'Вихор',draw:'Додати сигнал',feed:'Додати їжу'};
const TABS=['sim','phys','field','look','data','check','hopf'];
let look={...LOOK_DEFAULT};
function loadLook(){
  try{
    const o=JSON.parse(localStorage.getItem('subit.look.v3')||'null');if(!o||typeof o!=='object')return;
    for(const k of Object.keys(LOOK_DEFAULT)){
      const v=o[k],d=LOOK_DEFAULT[k];if(typeof v!==typeof d)continue;
      if(k==='colorMode'&&!(v in COLOR_MODES))continue;
      if(k==='tool'&&!TOOLS.includes(v))continue;
      if(k==='tab'&&!TABS.includes(v))continue;
      if(LOOK_LIMITS[k]&&!(Number.isFinite(v)&&v>=LOOK_LIMITS[k][0]&&v<=LOOK_LIMITS[k][1]))continue;
      look[k]=v;
    }
  }catch(e){}
}
function saveLook(){try{localStorage.setItem('subit.look.v3',JSON.stringify(look));}catch(e){}}
const PAL={};
function buildPalettes(){
  const hs=[200,285,345,45],shade=(h,k)=>`hsl(${h},${58+k*11}%,${38+k*9}%)`;
  PAL.hypo=COLOR_STRINGS;
  PAL.who=Array.from({length:16},(_,b)=>shade(hs[b>>2],b&3));
  PAL.where=PAL.who;PAL.when=PAL.who;
  PAL.speed=Array.from({length:16},(_,b)=>`hsl(${225-b*13},85%,${40+b*1.6}%)`);
  PAL.mono=new Array(16).fill('hsl(190,28%,78%)');
  PAL.strain=Array.from({length:16},(_,b)=>`hsl(${[158,42,322,208][b>>2]},${64+(b&3)*3}%,${46+(b&3)*4}%)`);
  PAL.dir=Array.from({length:16},(_,b)=>`hsl(${b*22.5},85%,62%)`);
  PAL.bio=Array.from({length:16},(_,b)=>{const t=Math.abs(Math.sin(b/16*Math.PI));return `hsl(${150+t*55},${62+t*14}%,${52+t*10}%)`;});
  PAL.hopfBase=Array.from({length:16},(_,b)=>hopfBaseColor(b));
  PAL.hopfX=Array.from({length:16},(_,b)=>`hsl(${220-b*13},78%,${40+b*2}%)`);
  PAL.hopfY=Array.from({length:16},(_,b)=>`hsl(${150-b*9},78%,${40+b*2}%)`);
  PAL.hopfZ=Array.from({length:16},(_,b)=>`hsl(${35+b*10},78%,${40+b*2}%)`);
}
function hopfBaseColor(index){return `hsl(${(index>>2)*90},72%,${42+(index&3)*8}%)`;}

/* ============================================================
   Renderer (reads look only)
   ============================================================ */
const ptr={x:0,y:0,active:false};
function render(){
  ctx.setTransform(dpr*view.sx,0,0,dpr*view.sy,0,0);
  const W=WORLD.width,H=WORLD.height,n=P.count,mode=look.colorMode;
  const fieldOn=state.engine==='FIELD'&&look.fieldLayer;
  ctx.fillStyle=(look.trail>0&&!fieldOn)?`rgba(6,8,12,${(1-look.trail).toFixed(3)})`:'#06080c';ctx.fillRect(0,0,W,H);
  if(fieldOn)drawFieldLayer(W,H);
  for(let i=0;i<16;i++)BUCKETS[i].count=0;
  const ms=state.maxSpeed;
  for(let i=0;i<n;i++){
    const c=P.code[i];let b;
    if(mode==='hypo')b=bucketForCode(c);
    else if(mode==='who')b=(((c>>4)&3)<<2)|((c>>2)&3);
    else if(mode==='where')b=(((c>>2)&3)<<2)|(c&3);
    else if(mode==='when')b=((c&3)<<2)|((c>>4)&3);
    else if(mode==='strain')b=(((c>>4)&3)<<2)|((c>>2)&3);
    else if(mode.startsWith('hopf')){
      const api=hopfApi(),s=api?.codeToWPT(c);
      if(mode==='hopfBase'&&s){const base=api.baseClass(s);b=base.w*4+base.d;}
      else if(s){const pt=api.hopfAnalytic(s),axis=mode==='hopfX'?'x':mode==='hopfY'?'y':'z';b=Math.max(0,Math.min(15,Math.floor((pt[axis]+1)*8)));}
      else b=0;
    }
    else if(mode==='dir'||mode==='bio'){let a=Math.floor((Math.atan2(P.vy[i],P.vx[i])+Math.PI)/(2*Math.PI)*16);if(!(a>=0))a=0;if(a>15)a=15;b=a;}
    else if(mode==='speed'){b=Math.floor(Math.hypot(P.vx[i],P.vy[i])/ms*16);if(b>15)b=15;if(!(b>=0))b=0;}
    else b=0;
    const bk=BUCKETS[b];bk.xs[bk.count]=P.x[i];bk.ys[bk.count]=P.y[i];bk.count++;
  }
  const r=look.size*(state.engine==='FIELD'?0.55*state.interactionRadius/10:1),pal=PAL[mode]||PAL.hypo,skipP=fieldOn&&!look.fieldParticles;
  const glow=state.engine==='FIELD'&&look.glow;if(glow)ctx.globalCompositeOperation='lighter';
  for(let b=0;b<16;b++){
    const bk=BUCKETS[b];if(!bk.count||skipP)continue;
    ctx.fillStyle=pal[b];
    if(glow){ctx.globalAlpha=0.09;ctx.beginPath();for(let k=0;k<bk.count;k++){ctx.moveTo(bk.xs[k]+r*2.8,bk.ys[k]);ctx.arc(bk.xs[k],bk.ys[k],r*2.8,0,Math.PI*2);}ctx.fill();ctx.globalAlpha=1;}
    ctx.beginPath();
    for(let k=0;k<bk.count;k++){ctx.moveTo(bk.xs[k]+r,bk.ys[k]);ctx.arc(bk.xs[k],bk.ys[k],r,0,Math.PI*2);}
    ctx.fill();
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  if(look.vectors){
    ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;ctx.beginPath();
    for(let i=0;i<n;i++){ctx.moveTo(P.x[i],P.y[i]);ctx.lineTo(P.x[i]+P.vx[i]*8,P.y[i]+P.vy[i]*8);}
    ctx.stroke();
  }
  if(look.grid&&GRID.cols){
    ctx.strokeStyle='rgba(92,200,192,.2)';ctx.lineWidth=1;ctx.beginPath();
    for(let c=1;c<GRID.cols;c++){ctx.moveTo(c*GRID.cellW,0);ctx.lineTo(c*GRID.cellW,H);}
    for(let r2=1;r2<GRID.rows;r2++){ctx.moveTo(0,r2*GRID.cellH);ctx.lineTo(W,r2*GRID.cellH);}
    ctx.stroke();
  }
  if(look.ring&&ptr.active&&look.tool!=='off'){
    ctx.strokeStyle='rgba(92,200,192,.6)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(ptr.x,ptr.y,look.toolRadius,0,Math.PI*2);ctx.stroke();
  }
}

/* ============================================================
   Touch tools: velocity changes only, always limited to maxSpeed at once
   ============================================================ */
function applyTool(px,py,tool,radius,strength,mx,my){
  if(tool==='off')return;
  if(state.engine==='FIELD')return applyToolField(px,py,tool,radius,strength,mx||0,my||0);
  const r2=radius*radius,torus=state.boundary==='TORUS',W=WORLD.width,H=WORLD.height,ms=state.maxSpeed,ms2=ms*ms;
  for(let i=0;i<P.count;i++){
    let dx=P.x[i]-px,dy=P.y[i]-py;
    if(torus){if(dx>W/2)dx-=W;else if(dx<-W/2)dx+=W;if(dy>H/2)dy-=H;else if(dy<-H/2)dy+=H;}
    const d2=dx*dx+dy*dy;if(d2>r2||d2<1e-4)continue;
    const d=Math.sqrt(d2),s=(1-d/radius)*strength;
    let ax,ay;
    if(tool==='push'){ax=dx/d*s;ay=dy/d*s;}
    else if(tool==='pull'){ax=-dx/d*s;ay=-dy/d*s;}
    else if(tool==='swirl'){ax=-dy/d*s;ay=dx/d*s;}
    else{const m=Math.hypot(mx||0,my||0);if(!(m>1e-6))continue;ax=mx/m*s;ay=my/m*s;}
    let vx=P.vx[i]+ax,vy=P.vy[i]+ay;
    const v2=vx*vx+vy*vy;if(v2>ms2){const k=ms/Math.sqrt(v2);vx*=k;vy*=k;}
    P.vx[i]=vx;P.vy[i]=vy;
  }
}

/* ============================================================
   Extra tests (X01–X03) for v0.1.7 additions
   ============================================================ */
T('X01','Пресети проходять сувору валідацію й зберігають інваріанти',()=>{
  const bad=[];
  for(const pr of PRESETS){
    sandbox(()=>{
      try{
        applyPreset(pr);let v=liveCheck();
        for(let k=0;k<40;k++)step(STEP_DT);v=v.concat(liveCheck());
        const cfg=JSON.parse(JSON.stringify(buildConfig()));prepareLoad(cfg);   /* придатні до експорту й імпорту */
        if(v.length)bad.push(`${pr.name}: ${v[0].code}`);
      }catch(e){bad.push(`${pr.name}: ${e.code||e.message}`);}
    });
  }
  const neg=[{...PRESETS[0].p,particleCount:9},{...PRESETS[0].p,boundary:'torus'},{...PRESETS[0].p,damping:1.5}].map(p=>rejects(()=>validatePreset(p)));
  return[bad.length===0&&neg.every(Boolean),bad.length?bad.join('; '):`${PRESETS.length} пресетів × 40 кроків, експорт Config придатний; некоректні пресети відхиляються`,'7 пресетів, обидві межі'];
});
T('X02','Інструменти дотику не порушують maxSpeed',()=>{
  const res=[];
  for(const b of BOUNDARIES)for(const tool of['push','pull','swirl']){
    prime(300,32,'ASYMMETRIC',b);for(let k=0;k<10;k++)step(STEP_DT);
    for(const[px,py]of[[0,0],[WORLD.width-1,WORLD.height-1],[WORLD.width/2,WORLD.height/2]])applyTool(px,py,tool,300,20);
    res.push(liveCheck().length===0);
    for(let k=0;k<10;k++)step(STEP_DT);res.push(liveCheck().length===0);
  }
  return[res.every(Boolean),`${res.length} перевірок (3 інструменти × 2 межі × 3 точки, сила 20, радіус 300)`,'N=300'];
});
T('X03','Налаштування вигляду не змінюють фізику',()=>{
  const run=()=>{prime(250,33,'SUBIT_CONTEXTUAL','TORUS');for(let k=0;k<60;k++){step(STEP_DT);render();}return stateHash();};
  const saved={...look};let base,hs=[];
  try{
    base=run();
    for(const cm of Object.keys(COLOR_MODES)){look={...saved,colorMode:cm,size:5,trail:0.9,vectors:true,grid:true,ring:true};hs.push(run());}
  }finally{look=saved;}
  return[hs.every(h=>h===base),`${hs.length} режимів кольору з шлейфом, векторами й сіткою: хеш ${base} однаковий`,'seed 33, 60 кроків'];
});

/* ============================================================
   v0.2 FIELD: validators, snapshot blocks, genome operations, layer rendering, field tools, gallery
   ============================================================ */
function applyFieldDefaults(o){const d=o||FIELD_DEFAULTS;for(const k of FK)state['f_'+k]=d[k];}
const fieldBlock=()=>{const o={};for(const k of FK)o[k]=state['f_'+k];return o;};
const fieldFullHash=()=>fnv1a([FLD.fx,FLD.fy,GENOME]);
function checkGenome(G){
  const v=[],[lo,hi]=LIMITS.genome;
  if(G.length!==GLEN)v.push({code:'E_GENOME',index:-1,msg:`геном: довжина ${G.length} ≠ ${GLEN}`});
  for(let i=0;i<G.length&&v.length<5;i++)if(!Number.isFinite(G[i])||G[i]<lo||G[i]>hi)v.push({code:'E_GENOME',index:i,msg:`геном[${i}]=${G[i]} поза [${lo}, ${hi}]`});
  return v;
}
function validateGenomeB64(str){
  if(typeof str!=='string')fail('E_GENOME','genome.b64: очікується рядок');
  const a=b64ToF32(str,GLEN),[lo,hi]=LIMITS.genome;
  for(let i=0;i<GLEN;i++)if(!Number.isFinite(a[i])||a[i]<lo||a[i]>hi)fail('E_RANGE',`genome[${i}]=${a[i]} поза [${lo}, ${hi}]`);
  return a;
}
function validateLineage(l){
  if(!Array.isArray(l))fail('E_STRUCT','genome.lineage: має бути масив');
  if(l.length<1||l.length>64)fail('E_ARRAY_LEN',`genome.lineage: довжина ${l.length} поза [1, 64]`);
  return l.map((e,i)=>{
    reqObj(e,`lineage[${i}]`);
    return{op:reqEnum(e.op,LINEAGE_OPS,`lineage[${i}].op`),seed:reqSeed(e.seed,`lineage[${i}].seed`),amount:reqNum(e.amount,`lineage[${i}].amount`,...LIMITS.mutation)};
  });
}
function validateParams(d){
  const p=validateParamsBase(d);
  p.engine=d.engine===undefined?'PAIR':reqEnum(d.engine,ENGINES,'engine');
  p.field=null;p.genome=null;
  if(p.engine==='FIELD'){
    const fp=reqObj(d.field_parameters,'field_parameters');p.field={};
    for(const k of FK)p.field[k]=reqNum(fp[k],'field.'+k,...LIMITS['f_'+k]);
    const g=reqObj(d.genome,'genome');
    p.genome={speciesSeed:reqSeed(g.species_seed,'species_seed'),divergence:reqNum(g.divergence,'divergence',...LIMITS.f_divergence),
      values:validateGenomeB64(g.b64),lineage:validateLineage(g.lineage)};
    if(g.hash!==undefined&&g.hash!==fnv1a([p.genome.values]))fail('E_HASH_MISMATCH','genome.hash не збігається');
  }
  return p;
}
function decodeFieldState(data,ws,p){
  const fs=reqObj(data.field_state,'field_state');
  const gw=reqInt(fs.gw,'field_state.gw',4,2048),gh=reqInt(fs.gh,'field_state.gh',4,2048);
  const[ew,eh]=fieldDims(ws.width,ws.height,p.field.cell);
  if(gw!==ew||gh!==eh)fail('E_FIELD_DIM',`field_state ${gw}×${gh} ≠ очікуваного ${ew}×${eh}`);
  const fx=b64ToF32(fs.fx,gw*gh),fy=b64ToF32(fs.fy,gw*gh),F={gw,gh,fx,fy};
  const viol=checkField(F,FIELD_CAP_K*p.maxSpeed);
  if(viol.length)fail('E_FIELD',viol[0].msg);
  if(data.field_hash!==undefined&&data.field_hash!==fnv1a([fx,fy]))fail('E_HASH_MISMATCH','field_hash не збігається');
  return F;
}
function engineBlocks(){
  const o={engine:state.engine};
  if(state.engine==='FIELD'){
    o.field_parameters=fieldBlock();
    o.genome={species_seed:state.speciesSeed,divergence:state.f_divergence,b64:f32ToB64(GENOME),hash:fnv1a([GENOME]),lineage:lineage.map(e=>({...e}))};
  }
  return o;
}
function fieldSnapBlock(){
  if(state.engine!=='FIELD')return{};
  return{field_state:{gw:FLD.gw,gh:FLD.gh,fx:f32ToB64(FLD.fx),fy:f32ToB64(FLD.fy)},field_hash:fnv1a([FLD.fx,FLD.fy])};
}
function applyFieldCommit(p,fieldState){
  for(const k of FK)state['f_'+k]=p.field[k];
  state.f_divergence=p.genome.divergence;state.speciesSeed=p.genome.speciesSeed;
  GENOME.set(p.genome.values);lineage=p.genome.lineage.map(e=>({...e}));genomeVersion++;gtKey='';
  if(fieldState){allocField(FLD,fieldState.gw,fieldState.gh);FLD.fx.set(fieldState.fx);FLD.fy.set(fieldState.fy);}
  else resetField();
}
function captureEngine(){
  return{prov:{...PROV},genome:GENOME.slice(),lineage:lineage.map(e=>({...e})),gw:FLD.gw,gh:FLD.gh,fx:FLD.fx.slice(),fy:FLD.fy.slice()};
}
function restoreEngine(e){
  PROV={...e.prov};GENOME.set(e.genome);lineage=e.lineage.map(o=>({...o}));genomeVersion++;gtKey='';
  allocField(FLD,e.gw,e.gh);FLD.fx.set(e.fx);FLD.fy.set(e.fy);
}
const worldScale=()=>Math.max(0.6,Math.min(3,Math.sqrt(WORLD.width*WORLD.height)/480));
const clampTo=(v,[lo,hi])=>v<lo?lo:v>hi?hi:v;
function validatePreset(p){
  const v=validatePresetBase(p);
  v.engine=p.engine===undefined?'PAIR':reqEnum(p.engine,ENGINES,'engine');
  if(v.engine==='FIELD'){
    reqObj(p.field,'preset.field');v.field={};
    for(const k of FK)v.field[k]=reqNum(p.field[k],'field.'+k,...LIMITS['f_'+k]);
    v.genomeSeed=reqSeed(p.genomeSeed,'genomeSeed');v.speciesSeed=reqSeed(p.speciesSeed,'speciesSeed');
    v.divergence=reqNum(p.divergence,'divergence',...LIMITS.f_divergence);
    v.genes=null;
    if(p.genes!==undefined){
      reqObj(p.genes,'preset.genes');v.genes={};
      BACT_RANGES.forEach(r=>{v.genes[r[0]]=p.genes[r[0]]===undefined?BACT_PRIOR[r[0]]:reqNum(p.genes[r[0]],'genes.'+r[0],r[1],r[2]);});
    }
    /* presets are written for a 480-px dish; lengths, speed and count follow the world so the pattern keeps its look */
    const wsc=worldScale(),sc=wsc<1?wsc:Math.max(1,wsc*Math.sqrt(v.particleCount/LIMITS.particles[1]));   /* lengths grow only as far as the 4000-cell budget allows; the rest is more dish */
    v.interactionRadius=clampTo(v.interactionRadius*sc,LIMITS.radius);v.maxSpeed=clampTo(v.maxSpeed*sc,LIMITS.maxSpeed);
    v.field.cell=clampTo(v.field.cell*sc,LIMITS.f_cell);v.particleCount=clampTo(Math.round(v.particleCount*(wsc/sc)*(wsc/sc)),LIMITS.particles);
  }
  return v;
}
function commitPresetField(v){
  for(const k of FK)state['f_'+k]=v.field[k];
  state.f_divergence=v.divergence;state.speciesSeed=v.speciesSeed;
  GENOME.set(v.genes?genomeFromGenes(v.genes):genomeFromSeed(v.genomeSeed));lineage=[{op:'preset',seed:v.genomeSeed,amount:0}];genomeVersion++;gtKey='';
  resetField();
}

/* ---- genome operations ---- */
const genomeHistory=[];
function crossGenomes(A,B,seed){
  const rng=mulberry32(seed>>>0),out=new Float32Array(GLEN);
  for(let i=0;i<GLEN;i++)out[i]=rng()<0.5?A[i]:B[i];
  return out;
}
function setGenomeUI(arr,op,seed,amount){
  PROV={...PROV,source:'genome-edit'};
  genomeHistory.push({g:GENOME.slice(),l:lineage.map(e=>({...e}))});if(genomeHistory.length>24)genomeHistory.shift();
  setGenome(arr,op,seed,amount);
}
function genomeBack(){
  const h=genomeHistory.pop();if(!h)return false;
  GENOME.set(h.g);lineage=h.l;genomeVersion++;return true;
}
const genomeString=()=>`SUBITB1:${f32ToB64(GENOME)}:${state.speciesSeed}:${state.f_divergence}`;
function parseGenomeString(s){
  if(typeof s!=='string')fail('E_GENOME','геном: очікується рядок');
  const parts=s.trim().split(':');
  if(parts.length!==4||parts[0]!=='SUBITB1')fail('E_GENOME','формат: SUBITB1:<base64>:<species_seed>:<divergence>');
  const arr=validateGenomeB64(parts[1]);
  const sp=parseSeedInput(parts[2]);if(sp===null)fail('E_SEED','species_seed має бути цілим uint32');
  if(!/^\d+(\.\d+)?$/.test(parts[3]))fail('E_TYPE','divergence: некоректне число');
  const dv=reqNum(Number(parts[3]),'divergence',...LIMITS.f_divergence);
  return{arr,speciesSeed:sp,divergence:dv};
}
function importGenomeString(s){
  const g=parseGenomeString(s);
  setGenomeUI(g.arr,'import',g.speciesSeed,0);state.speciesSeed=g.speciesSeed;state.f_divergence=g.divergence;
}
function setEngine(e){
  reqEnum(e,ENGINES,'engine');if(state.engine===e)return;
  state.engine=e;if(e==='FIELD')resetField();invalidateGrid();
}

/* ---- field layer rendering (visual only) ---- */
function fieldToImage(F,data,gain,speedCap){
  /* agar plate: warm where food is left, dark where it is eaten, a teal haze where cells have signalled */
  const n=F.gw*F.gh,cap=0.7*FIELD_CAP_K*speedCap,k=2/cap,fx=F.fx,fy=F.fy,g=Math.min(2,gain);
  for(let i=0,o=0;i<n;i++,o+=4){
    const s=Math.sqrt(Math.min(1,fx[i]*k)),d=Math.min(1,fy[i]/cap),f=1-d;
    data[o]=(30*f+14*s)*g;data[o+1]=(21*f+78*s)*g;data[o+2]=(9*f+70*s)*g;data[o+3]=255;
  }
}
let fcv=null,fctx=null,fimg=null;
function drawFieldLayer(W,H){
  const F=FLD;
  if(!fcv||fcv.width!==F.gw||fcv.height!==F.gh){fcv=document.createElement('canvas');fcv.width=F.gw;fcv.height=F.gh;fctx=fcv.getContext('2d');fimg=fctx.createImageData(F.gw,F.gh);}
  fieldToImage(F,fimg.data,look.fieldGain,state.maxSpeed);fctx.putImageData(fimg,0,0);
  ctx.imageSmoothingEnabled=true;ctx.drawImage(fcv,0,0,W,H);
}

/* ---- touch tools on the field: vectors are added to the field and limited to the cap at once ---- */
function applyToolField(px,py,tool,radius,strength,mx,my){
  const W=WORLD.width,H=WORLD.height,torus=state.boundary==='TORUS',r2=radius*radius,amp=strength*0.12*state.maxSpeed;
  if(tool==='draw'||tool==='feed'){
    const F=FLD,gw=F.gw,gh=F.gh,cx=W/gw,cy=H/gh,cap=0.7*FIELD_CAP_K*state.maxSpeed;
    const i0=Math.floor((px-radius)/cx),i1=Math.floor((px+radius)/cx),j0=Math.floor((py-radius)/cy),j1=Math.floor((py+radius)/cy);
    for(let j=j0;j<=j1;j++){let jj=j;if(torus)jj=((j%gh)+gh)%gh;else if(j<0||j>=gh)continue;
      for(let i=i0;i<=i1;i++){let ii=i;if(torus)ii=((i%gw)+gw)%gw;else if(i<0||i>=gw)continue;
        const dx=(i+0.5)*cx-px,dy=(j+0.5)*cy-py,d2=dx*dx+dy*dy;if(d2>r2)continue;
        const k=jj*gw+ii,w=1-Math.sqrt(d2)/radius;
        if(tool==='feed'){const a=F.fy[k]*(1-Math.min(1,w*strength*0.12));F.fy[k]=Math.fround(a<0?0:a);}   /* fresh agar: depletion goes down */
        else{const a=F.fx[k]+w*strength*0.05*cap;F.fx[k]=Math.fround(a>cap?cap:a);}}}
    return;
  }
  /* push / pull / swirl move the cells themselves (a pipette): a position nudge, wrapped or reflected like any step */
  const xs=P.x,ys=P.y;
  for(let i=0;i<P.count;i++){
    let dx=xs[i]-px,dy=ys[i]-py;
    if(torus){if(dx>W/2)dx-=W;else if(dx<-W/2)dx+=W;if(dy>H/2)dy-=H;else if(dy<-H/2)dy+=H;}
    const d2=dx*dx+dy*dy;if(d2>r2||d2<1e-9)continue;
    const d=Math.sqrt(d2),w=(1-d/radius)*amp;let ax,ay;
    if(tool==='push'){ax=dx/d*w;ay=dy/d*w;}else if(tool==='pull'){ax=-dx/d*w;ay=-dy/d*w;}else{ax=-dy/d*w;ay=dx/d*w;}
    let nx=xs[i]+ax,ny=ys[i]+ay;
    if(torus){nx=wrapTorus(nx,W);ny=wrapTorus(ny,H);}else{nx=reflectCoord(nx,W);ny=reflectCoord(ny,H);}
    xs[i]=guardPos(nx,WORLD.maxX);ys[i]=guardPos(ny,WORLD.maxY);
  }
}

/* ---- gallery: small isolated simulations, one per candidate genome ---- */
function previewOrganism(G,seed,steps){
  const gw=72,gh=72,cell=state.f_cell,W=gw*cell,H=gh*cell;
  const cellsMain=Math.max(1,Math.round(WORLD.width/cell)*Math.round(WORLD.height/cell));
  const n=Math.max(150,Math.min(700,Math.round(state.particleCount*gw*gh/cellsMain)));
  const g=generateInoculum(n,seed>>>0,W,H,state.interactionRadius);
  const S=makeBactScratch({n,x:g.x,y:g.y,vx:g.vx,vy:g.vy,code:g.code,W,H,maxX:f32Below(W),maxY:f32Below(H),F:allocField({},gw,gh)});
  const tbl=new Float32Array(64*GLEN);buildGenomeTable(tbl,G,state.f_divergence,state.speciesSeed);
  const gl=bactGlobals(G);
  for(let k=0;k<steps;k++)bactStep(S,tbl,gl,state.interactionRadius,true,state.maxSpeed,k);
  return S;
}
function drawPreview(c2,S,cw,ch){
  c2.fillStyle='#06080c';c2.fillRect(0,0,cw,ch);c2.fillStyle='#8fd9c8';
  const sx=cw/S.W,sy=ch/S.H;
  for(let i=0;i<S.n;i++)c2.fillRect(Math.floor(S.x[i]*sx),Math.floor(S.y[i]*sy),1,1);
}
const GAL={mode:'mut',cands:[],amount:0.15,ctx:[],img:null};
const randSeed=()=>Math.floor(Math.random()*(SEED_MAX+1));
function galleryGenerate(){
  const parent=GENOME.slice();GAL.cands=[];
  for(let k=0;k<6;k++){
    const s=randSeed();let g,op,amount=0;
    if(GAL.mode==='mut'){g=mutateGenome(parent,s,GAL.amount);op='mutate';amount=GAL.amount;}
    else if(GAL.mode==='cross'){g=crossGenomes(parent,genomeFromSeed(s),(s^0xA5A5A5A5)>>>0);op='cross';}
    else{g=genomeFromSeed(s);op='random';}
    GAL.cands.push({g,op,seed:s,amount});
  }
  const root=$('gal');
  for(let k=0;k<6;k++){
    const cv=root.children[k],c2=cv.getContext('2d');c2.fillStyle='#000';c2.fillRect(0,0,cv.width,cv.height);
    cv.dataset.busy='1';
    setTimeout(()=>{
      if(GAL.cands[k]===undefined)return;
      const S=previewOrganism(GAL.cands[k].g,1000+k,260);drawPreview(c2,S,72,72);cv.dataset.busy='';
    },30+k*40);
  }
}
function adoptCandidate(k){
  const c=GAL.cands[k];if(!c)return;
  setGenomeUI(c.g,c.op,c.seed,c.amount);syncFieldUI();toast(`Геном прийнято: ${c.op} #${c.seed}`,'ok');
  galleryGenerate();
}

/* ---- statistics for the Data tab ---- */
const HIST={order:[],occ:[]};
function fieldStats(){
  let sum=0,mx=0;const n=FLD.gw*FLD.gh;
  for(let k=0;k<n;k++){const m=Math.hypot(FLD.fx[k],FLD.fy[k]);sum+=m;if(m>mx)mx=m;}
  return{mean:sum/n,max:mx};
}
function orderParam(){
  let sx=0,sy=0,s=0;
  for(let i=0;i<P.count;i++){sx+=P.vx[i];sy+=P.vy[i];s+=Math.hypot(P.vx[i],P.vy[i]);}
  return s>1e-9?Math.hypot(sx,sy)/s:0;
}
function occupancyEntropy(){
  const B=16,c=new Uint32Array(B*B),W=WORLD.width,H=WORLD.height;
  for(let i=0;i<P.count;i++){const a=Math.min(B-1,(P.x[i]/W*B)|0),b=Math.min(B-1,(P.y[i]/H*B)|0);c[b*B+a]++;}
  let h=0;for(let i=0;i<c.length;i++)if(c[i]){const p=c[i]/P.count;h-=p*Math.log2(p);}
  return h/Math.log2(B*B);
}
function drawSpark(){
  const cv=$('spark'),c=cv.getContext('2d'),w=cv.width,h=cv.height;c.clearRect(0,0,w,h);
  c.strokeStyle='#222c3a';c.lineWidth=1;c.beginPath();c.moveTo(0,h-0.5);c.lineTo(w,h-0.5);c.stroke();
  for(const[arr,col]of[[HIST.order,'#5cc8c0'],[HIST.occ,'#e6b455']]){
    if(arr.length<2)continue;c.strokeStyle=col;c.lineWidth=1.5;c.beginPath();
    arr.forEach((v,i)=>{const x=i/(150-1)*w,y=h-2-Math.max(0,Math.min(1,v))*(h-4);i?c.lineTo(x,y):c.moveTo(x,y);});c.stroke();
  }
}
function updateExtraDiag(){
  const f=state.engine==='FIELD';
  $('d-engine').textContent=f?'BACT (бактерії)':'PAIR (парна сила)';
  if(f){const s=fieldStats(),cap=FIELD_CAP_K*state.maxSpeed;$('d-field').textContent=`сигнал+їжа ${FLD.gw}×${FLD.gh} · ⟨|f|⟩=${s.mean.toFixed(3)} · max ${(s.max/cap*100).toFixed(0)}% cap`;}
  else $('d-field').textContent='–';
  $('d-genome').textContent=f?`g${lineage.length} ${lineage[lineage.length-1].op} #${lineage[lineage.length-1].seed} · ${fnv1a([GENOME])}`:'–';
  if(!P.count)return;
  const o=orderParam(),oc=occupancyEntropy();
  $('d-order').textContent=o.toFixed(3);$('d-occ').textContent=oc.toFixed(3);
  HIST.order.push(o);HIST.occ.push(oc);if(HIST.order.length>150){HIST.order.shift();HIST.occ.shift();}
  drawSpark();
}

/* ---- UI ---- */
const GENE_GROUP={v0:'move',tumble:'move',rot:'move',omega:'move',chi:'sig',sec:'sig',decay:'sig',dif:'sig',align:'int',rmax:'int',steric:'int',chn:'food',cons:'food',nr:'food'};
const FIELD_UI=[
  ...BACT_RANGES.map((r,i)=>[GENE_GROUP[r[0]],r[0],r[3],(r[2]-r[1])/400,r[4],i]),
  ['food','divergence','Розбіжність штамів',0.01,2],['food','cell','Клітина сигналу, px',0.5,1],
];
const geneSet=(i,v)=>{const R=BACT_RANGES[i];let g=logit((v-R[1])/(R[2]-R[1]));g=g<-8?-8:g>8?8:g;GENOME[i]=Math.fround(g);genomeVersion++;gtKey='';PROV={...PROV,source:'genome-edit'};};
function syncFieldUI(){
  syncSeg('seg-engine',state.engine);
  $('presets').hidden=state.engine==='FIELD';$('presets-field').hidden=state.engine!=='FIELD';
  $('h-pairpresets').hidden=state.engine==='FIELD';$('h-fieldpresets').hidden=state.engine!=='FIELD';
  for(const[,key,,,dg,gi]of FIELD_UI){const v=gi===undefined?state['f_'+key]:geneValue(GENOME,gi);$('s-f-'+key).value=v;$('v-f-'+key).textContent=v.toFixed(dg);}
  $('s-sseed').value=state.speciesSeed;
  const l=lineage[lineage.length-1];
  $('g-info').textContent=`покоління ${lineage.length} · ${l.op} #${l.seed} · ${fnv1a([GENOME])}`;
  $('s-fieldgain').value=look.fieldGain;$('v-fieldgain').textContent=look.fieldGain.toFixed(1);
  $('s-mut').value=GAL.amount;$('v-mut').textContent=GAL.amount.toFixed(2);
  syncSeg('seg-gal',GAL.mode);
}
function setupFieldUI(){
  for(const[grp,key,label,step,dg,gi]of FIELD_UI){
    const row=document.createElement('div');row.className='row';
    const lb=document.createElement('label');lb.htmlFor='s-f-'+key;lb.textContent=label;
    const inp=document.createElement('input');inp.type='range';inp.id='s-f-'+key;inp.step=step;
    const lim=gi===undefined?LIMITS['f_'+key]:[BACT_RANGES[gi][1],BACT_RANGES[gi][2]];inp.min=lim[0];inp.max=lim[1];
    const sp=document.createElement('span');sp.className='val';sp.id='v-f-'+key;
    row.append(lb,inp,sp);$('fg-'+grp).appendChild(row);
    inp.addEventListener('input',()=>{
      const v=parseFloat(inp.value);
      if(gi===undefined)state['f_'+key]=v;else geneSet(gi,v);
      sp.textContent=v.toFixed(dg);
    });
  }
  setRange('s-mut',...LIMITS.mutation);$('s-mut').step=0.01;
  setRange('s-fieldgain',...LOOK_LIMITS.fieldGain);
  $('s-mut').addEventListener('input',()=>{GAL.amount=parseFloat($('s-mut').value);$('v-mut').textContent=GAL.amount.toFixed(2);});
  $('s-fieldgain').addEventListener('input',()=>{look.fieldGain=parseFloat($('s-fieldgain').value);$('v-fieldgain').textContent=look.fieldGain.toFixed(1);saveLook();});
  $('seg-engine').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;setEngine(b.dataset.v);initParticles(state.particleSeed);syncUI();runMonitor(false);toast(b.dataset.v==='FIELD'?'Рушій: бактерії':'Рушій: парні сили');});
  $('seg-gal').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;GAL.mode=b.dataset.v;syncSeg('seg-gal',GAL.mode);galleryGenerate();});
  $('btn-gal').addEventListener('click',galleryGenerate);
  const root=$('gal');
  for(let k=0;k<6;k++){const cv=document.createElement('canvas');cv.width=72;cv.height=72;cv.setAttribute('role','button');cv.setAttribute('aria-label','Кандидат '+(k+1));cv.addEventListener('click',()=>adoptCandidate(k));root.appendChild(cv);}
  $('btn-g-new').addEventListener('click',()=>{const s=randSeed();setGenomeUI(genomeFromSeed(s),'random',s,0);syncFieldUI();toast('Новий організм #'+s,'ok');});
  $('btn-g-mut').addEventListener('click',()=>{const s=randSeed();setGenomeUI(mutateGenome(GENOME,s,GAL.amount),'mutate',s,GAL.amount);syncFieldUI();toast('Мутація #'+s);});
  $('btn-g-back').addEventListener('click',()=>{if(genomeBack()){syncFieldUI();toast('Повернено попередній геном');}else toast('Історія порожня');});
  $('btn-g-clear').addEventListener('click',()=>{resetField();toast('Поле очищено');});
  $('btn-g-copy').addEventListener('click',async()=>{
    const s=genomeString();
    try{await navigator.clipboard.writeText(s);toast('Геном скопійовано','ok');}catch(e){openJsonSheet('Геном','скопіюйте рядок SUBITB1',s,'subit-genome.txt',false);}
  });
  $('btn-g-paste').addEventListener('click',()=>openJsonSheet('Імпорт геному','Вставте рядок SUBITB1:… або JSON Config/Snapshot','',null,true));
  $('s-sseed').addEventListener('change',e=>{
    const v=parseSeedInput(e.target.value);
    if(v===null){toast(`E_SEED: "${e.target.value}" не є цілим uint32`,'err');e.target.value=state.speciesSeed;return;}
    state.speciesSeed=v;toast('species seed: '+v);
  });
  $('btn-sseed').addEventListener('click',()=>{state.speciesSeed=randSeed();$('s-sseed').value=state.speciesSeed;toast('species seed: '+state.speciesSeed);});
  $('spark').width=300;$('spark').height=56;
}

/* ============================================================
   FIELD tests F01–F13 (production code)
   ============================================================ */
function primeField(n,seed,boundary,gSeed,over){
  prime(n,seed,'NEUTRAL',boundary);
  state.engine='FIELD';state.maxSpeed=2.2;state.interactionRadius=10;applyFieldDefaults();state.f_divergence=0.35;state.speciesSeed=0x5B17C0DE;
  if(over)Object.assign(state,over);
  setGenome(genomeFromSeed(gSeed),'random',gSeed,0);resetField();
}
const fieldRun=(n,seed,b,g,steps)=>{primeField(n,seed,b,g);for(let k=0;k<steps;k++)step(STEP_DT);return fieldFullHash()+'/'+stateHash();};
T('F01','Штам: детермінізм, діапазони, мутація, SUBIT-таблиця',()=>{
  const a=genomeFromSeed(5),b=genomeFromSeed(5),c=genomeFromSeed(6);
  const same=fnv1a([a])===fnv1a([b])&&fnv1a([a])!==fnv1a([c]);
  let ok=true;const lo=LIMITS.genome[0],hi=LIMITS.genome[1];
  for(let s=0;s<200&&ok;s++){
    const g=genomeFromSeed(s*7919),m=mutateGenome(g,s,1);
    if(checkGenome(g).length||checkGenome(m).length)ok=false;
  }
  const m0=mutateGenome(a,99,0),zero=fnv1a([m0])===fnv1a([a]);
  const m1=mutateGenome(a,99,0.2),m2=mutateGenome(a,99,0.2),det=fnv1a([m1])===fnv1a([m2])&&fnv1a([m1])!==fnv1a([a]);
  const refl=[-7.5,6.5,-6,6,0,13].map(v=>{const r=reflectInto(v,lo,hi);return r>=lo&&r<=hi;}).every(Boolean);
  const T1=new Float32Array(64*GLEN),T2=new Float32Array(64*GLEN);buildGenomeTable(T1,a,0.35,77);buildGenomeTable(T2,a,0.35,77);
  let inr=true;for(let code=0;code<64;code++)for(let i=0;i<BG;i++){const v=T1[code*BG+i],R=BACT_RANGES[i];if(!(v>=R[1]&&v<=R[2]))inr=false;}
  const dv=T1.subarray(0,GLEN).some((v,i)=>v!==T1[63*GLEN+i]);
  return[same&&ok&&zero&&det&&refl&&fnv1a([T1])===fnv1a([T2])&&inr&&dv&&GLEN===BG,`200 штамів і мутацій (amount=1) у [${lo}, ${hi}]; amount=0 тотожна; 64 SUBIT-штами детерміновані, всі гени в біологічних межах, штами різні`,'GLEN=14'];
});
T('F02','FIELD: детермінований replay',()=>{
  const r=[];for(const b of BOUNDARIES){r.push(fieldRun(300,777,b,4242,120)===fieldRun(300,777,b,4242,120));}
  const d=fieldRun(300,777,'TORUS',4243,120)!==fieldRun(300,777,'TORUS',4242,120);
  const d2=fieldRun(300,778,'TORUS',4242,120)!==fieldRun(300,777,'TORUS',4242,120);
  return[r.every(Boolean)&&d&&d2,'повтор збігається побітово (частинки + поле + геном) для 2 меж; інший геном чи seed дає інший стан','seed 777, N=300, 120 кроків'];
});
T('F03','FIELD: довгий прогін зберігає інваріанти',()=>{
  const rng=mulberry32(33);let checks=0;
  for(const b of BOUNDARIES){
    primeField(350,30,b,31);
    for(let k=1;k<=500;k++){
      step(STEP_DT);
      if(k%50===0)applyToolField(rng()*WORLD.width,rng()*WORLD.height,['push','pull','swirl','draw'][(k/50)%4|0],200,20,rng()-0.5,rng()-0.5);
      if(k===200)setGenome(mutateGenome(GENOME,5,0.5),'mutate',5,0.5);
      if(k===300)scaleWorld(WORLD.width*0.9,WORLD.height*1.1);
      if(k%25===0){const v=liveCheck();checks++;if(v.length)return[false,`${b} крок ${k}: ${v[0].code} ${v[0].msg}`,'seed 30'];}
    }
  }
  return[true,`2 межі × 500 кроків, ${checks} перевірок (частинки, поле, геном), мутація й масштабування посеред прогону, інструменти кожні 50 кроків`,'N=350'];
});
T('F04','Фізика: щільність гальмує, секреція створює сигнал',()=>{
  const n=200,W=200,H=200,mk=(spread,chi)=>{
    const rng=mulberry32(4),x=new Float32Array(n),y=new Float32Array(n),vx=new Float32Array(n),vy=new Float32Array(n),code=new Uint8Array(n);
    for(let i=0;i<n;i++){x[i]=Math.fround(100+(rng()-0.5)*spread);y[i]=Math.fround(100+(rng()-0.5)*spread);}
    const S=makeBactScratch({n,x,y,vx,vy,code,W,H,maxX:f32Below(W),maxY:f32Below(H),F:allocField({},40,40)});
    const G=genomeFromGenes({...BACT_PRIOR,chi,tumble:0,rot:0,omega:0,align:0});const tbl=new Float32Array(64*BG);
    for(let c=0;c<64;c++)for(let i=0;i<BG;i++)tbl[c*BG+i]=geneValue(G,i);
    for(let k=0;k<20;k++)bactStep(S,tbl,bactGlobals(G),10,true,2,k);
    let sp=0;for(let i=0;i<n;i++)sp+=Math.hypot(S.vx[i],S.vy[i]);let sig=0;for(let k=0;k<S.F.fx.length;k++)sig+=S.F.fx[k];
    return{sp:sp/n/2,sig};
  };
  const dense=mk(14,0.3),dilute=mk(190,0.3);
  return[dense.sp<dilute.sp*0.5&&dense.sig>0&&dilute.sig>0,`щільна колонія повільніша (${dense.sp.toFixed(3)} vs ${dilute.sp.toFixed(3)} від v max); сигнал секретується (${dense.sig.toExponential(1)})`,'200 клітин, 20 кроків'];
});
T('F05','Крайні гени й параметри лишаються скінченними',()=>{
  const out=[];
  for(const b of BOUNDARIES)for(const ms of[0.05,2.2,50])for(const gv of[8,-8]){
    primeField(300,50,b,50,{f_cell:4,maxSpeed:ms});
    GENOME.fill(gv);genomeVersion++;
    for(let k=0;k<120;k++)step(STEP_DT);
    const v=liveCheck();out.push(v.length===0);if(v.length)return[false,`${b} maxSpeed=${ms} гени=${gv}: ${v[0].code} ${v[0].msg}`,''];
  }
  return[out.every(Boolean),`${out.length} прогонів × 120 кроків: усі гени на верхній/нижній межі, maxSpeed 0.05/2.2/50, 2 межі`,'N=300'];
});
T('F06','FIELD: Snapshot туди-назад, відмови, rollback',()=>{
  primeField(200,60,'TORUS',61);for(let k=0;k<40;k++)step(STEP_DT);
  const snap=JSON.parse(JSON.stringify(buildSnapshot())),h0=fieldFullHash()+stateHash();
  primeField(80,1,'REFLECT',2);
  const loaded=loadExperimentQuiet(snap),same=loaded&&fieldFullHash()+stateHash()===h0&&state.engine==='FIELD';
  const bad=[];const mut=(fn)=>{const a=JSON.parse(JSON.stringify(snap));fn(a);return a;};
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.engine='FLUID';})),'E_UNKNOWN_MODE'));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.field_hash='00000000';})),'E_HASH_MISMATCH'));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.field_state.fx=a.field_state.fx.slice(8);})),null));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.field_state.gw=a.field_state.gw+1;})),'E_FIELD_DIM'));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.genome.hash='deadbeef';})),'E_HASH_MISMATCH'));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.genome.species_seed='5';})),'E_SEED'));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.field_parameters.cell=99;})),'E_RANGE'));
  bad.push(rejects(()=>prepareLoad(mut(a=>{delete a.field_parameters;})),null));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.genome.lineage=[];})),'E_ARRAY_LEN'));
  bad.push(rejects(()=>prepareLoad(mut(a=>{a.genome.lineage[0].op='magic';})),'E_UNKNOWN_MODE'));
  primeField(90,62,'TORUS',63);const s1=sig(),prep=prepareLoad(snap);
  primeField(90,62,'TORUS',63);const s2=sig(),e=errOf(()=>commitLoad(prep,{_testInjectFailure:true}));
  return[same&&bad.every(Boolean)&&!!e&&sig()===s2,`круговий шлях побітовий; ${bad.filter(Boolean).length}/${bad.length} пошкоджень відхилено; збій commit відкотив поле, геном і частинки`,'N=200 → 80'];
});
T('F07','FIELD: масштабування світу зберігає поле й інваріанти',()=>{
  primeField(250,70,'TORUS',71);for(let k=0;k<60;k++)step(STEP_DT);
  const W=WORLD.width,H=WORLD.height,snap=JSON.parse(JSON.stringify(buildSnapshot())),res=[];
  for(const[sx,sy]of[[1.3,0.8],[0.7,1.2],[1,1.6]]){
    setWorld(W*sx,H*sy);const ok=loadExperimentQuiet(snap);
    res.push(ok&&liveCheck().length===0&&FLD.gw===fieldDims(WORLD.width,WORLD.height,state.f_cell)[0]);
    for(let k=0;k<10;k++)step(STEP_DT);res.push(liveCheck().length===0);
    setWorld(W,H);
  }
  const before=fieldStats?1:0;
  const r2=errOf(()=>scaleWorld(W*0.01,H*0.01));
  return[res.every(Boolean)&&!!r2&&before===1,`${res.length} перевірок (3 анізотропні масштаби, +10 кроків після кожного); недопустимий масштаб відхилено (${r2&&r2.code})`,'N=250'];
});
T('F08','Сумісність: Config без engine = PAIR; чужий engine відхиляється',()=>{
  prime(120,80,'SUBIT_CONTEXTUAL','TORUS');const cfg=JSON.parse(JSON.stringify(buildConfig()));
  delete cfg.engine;cfg.engine_version='0.1.7';
  const ok=loadExperimentQuiet(cfg)&&state.engine==='PAIR';
  const a=JSON.parse(JSON.stringify(buildConfig()));a.engine='fluid';
  const rej=rejects(()=>prepareLoad(a),'E_UNKNOWN_MODE');
  primeField(100,81,'TORUS',82);const c2=JSON.parse(JSON.stringify(buildConfig()));
  const ok2=loadExperimentQuiet(c2)&&state.engine==='FIELD'&&fieldFullHash()!==undefined;
  return[ok&&rej&&ok2,'Config v0.1.7 без engine → PAIR; engine=fluid відхилено; FIELD Config відтворює геном і параметри','схема 1'];
});
T('F09','Геном: схрещення, історія, рядок SUBITB1',()=>{
  const A=genomeFromSeed(1),B=genomeFromSeed(2),c1=crossGenomes(A,B,9),c2=crossGenomes(A,B,9);
  const cross=fnv1a([c1])===fnv1a([c2])&&checkGenome(c1).length===0&&fnv1a([c1])!==fnv1a([A]);
  primeField(60,90,'TORUS',91);const h0=fnv1a([GENOME]),l0=lineage.length;
  setGenomeUI(mutateGenome(GENOME,3,0.3),'mutate',3,0.3);const grew=lineage.length===l0+1&&fnv1a([GENOME])!==h0;
  const back=genomeBack()&&fnv1a([GENOME])===h0&&lineage.length===l0;
  const s=genomeString(),g=parseGenomeString(s),rt=fnv1a([g.arr])===h0&&g.speciesSeed===state.speciesSeed;
  const r=b=>rejects(()=>parseGenomeString(b));
  const arr=Array.from(s.split(':'));
  const bad=[r('hello'),r('SUBITB1:abc:1:0.3'),r(`SUBITB1:${arr[1]}:x:0.3`),r(`SUBITB1:${arr[1]}:5:9`),r(`SUBITB1:${arr[1]}:5`),r(5)];
  const hi=new Float32Array(GLEN).fill(50),bigStr=`SUBITB1:${f32ToB64(hi)}:5:0.3`;bad.push(r(bigStr));
  return[cross&&grew&&back&&rt&&bad.every(Boolean),`схрещення детерміноване; lineage +1 і повернення; рядок туди-назад; ${bad.filter(Boolean).length}/${bad.length} некоректних рядків відхилено`,'SUBITG1'];
});
T('F10','Шар поля й режими кольору не змінюють стан',()=>{
  primeField(250,100,'TORUS',101);for(let k=0;k<30;k++)step(STEP_DT);
  const s0=sig(),saved={...look};
  try{for(const cm of Object.keys(COLOR_MODES))for(const fl of[true,false]){look={...saved,colorMode:cm,fieldLayer:fl,fieldGain:3,fieldParticles:!fl};render();}}finally{look=saved;}
  return[sig()===s0,`${Object.keys(COLOR_MODES).length*2} комбінацій вигляду: хеш стану й поля незмінний`,'seed 100'];
});
T('F11','Інструменти: піпетка й сигнал зберігають інваріанти',()=>{
  const res=[];
  for(const b of BOUNDARIES)for(const tool of['push','pull','swirl','draw','feed']){
    primeField(200,110,b,111);for(let k=0;k<20;k++)step(STEP_DT);
    for(const[px,py]of[[0,0],[WORLD.width-1,WORLD.height-1],[WORLD.width/2,WORLD.height/2]])for(let r=0;r<20;r++)applyToolField(px,py,tool,300,20,0.7,-0.3);
    res.push(liveCheck().length===0);
    for(let k=0;k<10;k++)step(STEP_DT);res.push(liveCheck().length===0);
  }
  primeField(50,111,'TORUS',3);const s=sig();applyToolField(10,10,'draw',100,10,0,0);const dr=sig()!==s;
  primeField(50,111,'TORUS',3);const h=fnv1a([FLD.fx,FLD.fy]);applyToolField(10,10,'push',100,10,0,0);const pu=fnv1a([FLD.fx,FLD.fy])===h;
  return[res.every(Boolean)&&dr&&pu,`${res.length} перевірок (5 інструментів × 2 межі × 3 точки × 20 застосувань, сила 20); draw додає сигнал, push/pull/swirl рухають лише клітини`,'N=200'];
});
T('F12','Галерея: ізольована й детермінована',()=>{
  primeField(150,120,'TORUS',121);for(let k=0;k<10;k++)step(STEP_DT);const s0=sig();
  const G1=genomeFromSeed(8),G2=genomeFromSeed(9);
  const a=previewOrganism(G1,1000,60),b=previewOrganism(G1,1000,60),c=previewOrganism(G2,1000,60);
  const ha=fnv1a([a.x,a.y,a.F.fx]),hb=fnv1a([b.x,b.y,b.F.fx]),hc=fnv1a([c.x,c.y,c.F.fx]);
  return[sig()===s0&&ha===hb&&ha!==hc&&checkField(a.F,FIELD_CAP_K*state.maxSpeed).length===0,`основний стан не змінено; повтор збігається (${ha}); інший штам дає іншу картину`,'72×72 клітини'];
});
T('F13','UI = валідатор для слайдерів штаму; пресети',()=>{
  const bad=[];
  for(const[,key,,,,gi]of FIELD_UI){const e=$('s-f-'+key),L=gi===undefined?LIMITS['f_'+key]:[BACT_RANGES[gi][1],BACT_RANGES[gi][2]];if(Number(e.min)!==L[0]||Number(e.max)!==L[1])bad.push('UI '+key);}
  const fp=PRESETS.filter(p=>p.engine==='FIELD');if(fp.length<4)bad.push('мало пресетів');
  for(const pr of fp){
    sandbox(()=>{try{applyPreset(pr);for(let k=0;k<60;k++)step(STEP_DT);const v=liveCheck();if(v.length)bad.push(pr.name+': '+v[0].code);
      prepareLoad(JSON.parse(JSON.stringify(buildSnapshot())));}catch(e){bad.push(pr.name+': '+(e.code||e.message));}});
  }
  const neg=rejects(()=>validatePreset({...fp[0].p,field:{...fp[0].p.field,cell:99}}),'E_RANGE')&&rejects(()=>validatePreset({...fp[0].p,genomeSeed:-1}),'E_SEED');
  return[bad.length===0&&neg,bad.length?bad.join('; '):`${FIELD_UI.length} слайдерів = межі генів/LIMITS; ${fp.length} пресетів × 60 кроків, експорт придатний; некоректні відхиляються`,'пресети'];
});
/* ============================================================
   v0.2.1 "repo bridge": status vocabulary, observables registry, provenance, Experiment Card interop
   (vocabulary and card schema follow github.com/sciganec/subit-particle v0.3.4; see spec notes)
   ============================================================ */
const STATUSES=['DEFINED','TESTED','IMPLEMENTED','EMPIRICAL','ANALOGY','DRAFT'];
const PROV_SOURCES=['preset','manual','import','genome-edit'];
let PROV={source:'preset',presetId:''};
const statusTag=s=>{const e=document.createElement('span');e.className='tag st-'+s;e.textContent=s;return e;};

const entropyOf=(counts,n,bits)=>{let h=0;for(let i=0;i<counts.length;i++)if(counts[i]>0){const p=counts[i]/n;h-=p*Math.log2(p);}return h/bits;};
function codeEntropy(field,mod){
  const c=new Uint32Array(mod);for(let i=0;i<P.count;i++){const d=decodeSubit(P.code[i]);c[field===null?P.code[i]:d[field]]++;}
  return entropyOf(c,P.count,Math.log2(mod));
}
/* colonies: bins of one contact radius, a bin is dense with >=3 cells, 8-connected dense bins form a cluster, a colony has >=12 cells */
function colonyStats(){
  const n=P.count,W=WORLD.width,H=WORLD.height,R=Math.max(state.interactionRadius,Math.max(W,H)/128);
  const gx=Math.max(1,Math.floor(W/R)),gy=Math.max(1,Math.floor(H/R)),cnt=new Uint16Array(gx*gy);
  for(let i=0;i<n;i++){const a=Math.min(gx-1,(P.x[i]/W*gx)|0),c=Math.min(gy-1,(P.y[i]/H*gy)|0);cnt[c*gx+a]++;}
  const lab=new Int32Array(gx*gy).fill(-1),stack=[];let colonies=0,largest=0,inCol=0;
  for(let s=0;s<gx*gy;s++){
    if(cnt[s]<3||lab[s]>=0)continue;
    let tot=0;lab[s]=s;stack.push(s);
    while(stack.length){
      const q=stack.pop();tot+=cnt[q];const x=q%gx,y=(q/gx)|0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const nx=(x+dx+gx)%gx,ny=(y+dy+gy)%gy,k=ny*gx+nx;
        if(cnt[k]>=3&&lab[k]<0){lab[k]=s;stack.push(k);}
      }
    }
    if(tot>=12){colonies++;inCol+=tot;if(tot>largest)largest=tot;}
  }
  return{colonies,largest:n?largest/n:0,solitary:n?1-inCol/n:0};
}
const OBSERVABLES=[
  {id:'H_WHO',name:'Ентропія WHO',def:'Шеннонівська ентропія розподілу 2-бітного поля WHO за частинками, нормована на log₂4.',unit:'—',range:[0,1],status:'IMPLEMENTED',engine:'both',fn:()=>codeEntropy('who',4)},
  {id:'H_WHERE',name:'Ентропія WHERE',def:'Те саме для поля WHERE.',unit:'—',range:[0,1],status:'IMPLEMENTED',engine:'both',fn:()=>codeEntropy('where',4)},
  {id:'H_WHEN',name:'Ентропія WHEN',def:'Те саме для поля WHEN.',unit:'—',range:[0,1],status:'IMPLEMENTED',engine:'both',fn:()=>codeEntropy('when',4)},
  {id:'H_SUBIT64',name:'Ентропія SUBIT-64',def:'Ентропія розподілу повного 6-бітного коду, нормована на log₂64. N і коди незмінні, тож метрика змінюється лише через ініціалізацію.',unit:'—',range:[0,1],status:'IMPLEMENTED',engine:'both',fn:()=>codeEntropy(null,64)},
  {id:'SPEED_MEAN',name:'Середня швидкість',def:'Середнє |v| за частинками, поділене на maxSpeed.',unit:'частка maxSpeed',range:[0,1.000001],status:'IMPLEMENTED',engine:'both',
    fn:()=>{let s=0;for(let i=0;i<P.count;i++)s+=Math.hypot(P.vx[i],P.vy[i]);return s/P.count/state.maxSpeed;}},
  {id:'ORDER',name:'Порядок (вирівнювання)',def:'|Σv| / Σ|v|: 1 — усі рухаються в один бік, 0 — напрямки взаємно гасяться. Не відрізняє колективний рух від обертання.',unit:'—',range:[0,1.000001],status:'EMPIRICAL',engine:'both',fn:()=>orderParam()},
  {id:'OCC_H',name:'Ентропія зайнятості',def:'Ентропія розподілу частинок за сіткою 16×16, нормована на log₂256. Залежить від роздільності сітки.',unit:'—',range:[0,1.000001],status:'EMPIRICAL',engine:'both',fn:()=>occupancyEntropy()},
  {id:'COLONIES',name:'Колонії: кількість',def:'Кількість зв\'язних скупчень (клітинки розміром з радіус контакту, щільні при ≥3 клітинах, 8-зв\'язність) із ≥12 клітин.',unit:'шт.',range:[0,4000],status:'EMPIRICAL',engine:'FIELD',fn:()=>colonyStats().colonies},
  {id:'COL_LARGEST',name:'Колонії: найбільша',def:'Частка клітин у найбільшій колонії.',unit:'частка N',range:[0,1.000001],status:'EMPIRICAL',engine:'FIELD',fn:()=>colonyStats().largest},
  {id:'COL_SOLITARY',name:'Одинаки',def:'Частка клітин поза колоніями («газ»).',unit:'частка N',range:[0,1.000001],status:'EMPIRICAL',engine:'FIELD',fn:()=>colonyStats().solitary},
  {id:'FIELD_MEAN',name:'Агар: середнє |f|',def:'Середня довжина вектора поля, поділена на межу FIELD_CAP_K·maxSpeed.',unit:'частка межі',range:[0,1.00001],status:'IMPLEMENTED',engine:'FIELD',fn:()=>fieldStats().mean/(FIELD_CAP_K*state.maxSpeed)},
  {id:'FIELD_PEAK',name:'Агар: максимум |f|',def:'Максимальна довжина вектора поля, поділена на межу FIELD_CAP_K·maxSpeed. Значення 1 означає, що обмежувач активний.',unit:'частка межі',range:[0,1.00001],status:'IMPLEMENTED',engine:'FIELD',fn:()=>fieldStats().max/(FIELD_CAP_K*state.maxSpeed)},
];
function computeObservables(){
  const out={};
  for(const o of OBSERVABLES){
    if(o.engine==='FIELD'&&state.engine!=='FIELD'){out[o.id]=null;continue;}
    out[o.id]=P.count?o.fn():null;
  }
  return out;
}
let obsBuilt=false;
function renderObservables(){
  const root=$('obs-list');if(!root)return;
  if(!obsBuilt){
    for(const o of OBSERVABLES){
      const d=document.createElement('details');d.className='obs';d.id='obs-'+o.id;
      const s=document.createElement('summary');
      const n=document.createElement('span');n.className='n';n.textContent=o.name;
      const v=document.createElement('span');v.className='v';v.id='obsv-'+o.id;v.textContent='–';
      s.append(n,v,statusTag(o.status));
      const b=document.createElement('div');b.className='note';b.textContent=`${o.id} · ${o.def} Одиниці: ${o.unit}. Діапазон: [${o.range[0]}, ${Math.round(o.range[1])}]. Рушій: ${o.engine}.`;
      d.append(s,b);root.appendChild(d);
    }
    obsBuilt=true;
  }
  const vals=computeObservables();
  for(const o of OBSERVABLES){const e=$('obsv-'+o.id);if(e)e.textContent=vals[o.id]===null?'–':vals[o.id].toFixed(3);}
}
function observablesMarkdown(){
  const L=['# Observables registry (SUBIT-PARTICLE HTML, v'+ENGINE_VERSION+')','','Статуси: '+STATUSES.join(' / ')+'.','',
    '| ID | Назва | Визначення | Одиниці | Діапазон | Рушій | Статус |','|---|---|---|---|---:|---|---|'];
  for(const o of OBSERVABLES)L.push(`| \`${o.id}\` | ${o.name} | ${o.def} | ${o.unit} | [${o.range[0]}, ${Math.round(o.range[1])}] | ${o.engine} | ${o.status} |`);
  return L.join('\n');
}

/* ---- provenance (optional block in Config/Snapshot) ---- */
function validateProvenance(d){
  if(d.provenance===undefined)return null;
  const p=reqObj(d.provenance,'provenance');
  if(typeof p.source!=='string'||!PROV_SOURCES.includes(p.source))fail('E_UNKNOWN_MODE',`provenance.source: ${JSON.stringify(p.source)}`);
  if(p.preset_id!==undefined&&typeof p.preset_id!=='string')fail('E_TYPE','provenance.preset_id: очікується рядок');
  return{source:p.source,presetId:p.preset_id||''};
}

/* ---- Experiment Card (repo schema v1 + optional extensions) ---- */
const CARD_TYPE='subit-particle-experiment-card';
const CARD_GEN_DEFAULT={velScale:1,jitter:0,angle:0,codeShift:0,flipX:false,flipY:false,seedOffset:0,symmetry:'none',codeLayout:'uniform'};
const CARD_SYMMETRY=['none','mirrorX','mirrorY','radial2','radial4'];
const CARD_LAYOUT=['uniform','by-ring','by-cluster','by-quadrant','gradient-x','gradient-y','checker'];
function buildCard(){
  const card={
    type:CARD_TYPE,version:1,presetId:'',presetGen:{...CARD_GEN_DEFAULT},
    seeds:{pSeed:state.particleSeed,mSeed:state.matrixSeed},
    config:{boundary:state.boundary,radius:state.interactionRadius,mode:state.interactionMode,
      weights:{wWho:state.wWho,wWhere:state.wWhere,wWhen:state.wWhen,wCross:state.wCross},
      maxSpeed:state.maxSpeed,damping:state.damping,simSpeed:state.simSpeed,particleCount:state.particleCount},
    presentation:{fractalMode:'off',fractalOpacity:0,audioVolume:0,colorMode:look.colorMode},
    engine:{ENGINE_VERSION,PRESET_ENGINE_VERSION:'html-preset-v1',implementation:'html-single-file'},
    provenance:{source:PROV.source,preset_id:PROV.presetId},
  };
  if(state.engine==='FIELD'){const b=engineBlocks();card.field={engine:'FIELD',field_parameters:b.field_parameters,genome:b.genome};}
  return card;
}
function cardToConfig(c){
  reqObj(c,'card');
  if(c.type!==CARD_TYPE)fail('E_TYPE_FIELD',`type=${JSON.stringify(c.type)}, очікується ${CARD_TYPE}`);
  if(c.version===undefined)fail('E_VERSION_MISSING','version відсутня');
  if(c.version!==1)fail('E_VERSION_INCOMPAT',`version=${JSON.stringify(c.version)}, підтримується 1`);
  const warnings=[];
  let presetId='';
  if(c.presetId!==undefined){if(typeof c.presetId!=='string')fail('E_TYPE','presetId: очікується рядок');presetId=c.presetId;}
  let genDefault=true;
  if(c.presetGen!==undefined){
    const g=reqObj(c.presetGen,'presetGen');
    reqNum(g.velScale,'presetGen.velScale',0,3);reqNum(g.jitter,'presetGen.jitter',0,20);reqNum(g.angle,'presetGen.angle',-1000,1000);
    reqInt(g.codeShift,'presetGen.codeShift',0,63);reqInt(g.seedOffset,'presetGen.seedOffset',-9999,9999);
    for(const k of['flipX','flipY'])if(typeof g[k]!=='boolean')fail('E_TYPE',`presetGen.${k}: очікується boolean`);
    reqEnum(g.symmetry,CARD_SYMMETRY,'presetGen.symmetry');
    const layout=g.codeLayout===undefined?'uniform':reqEnum(g.codeLayout,CARD_LAYOUT,'presetGen.codeLayout');
    genDefault=Object.keys(CARD_GEN_DEFAULT).every(k=>(k==='codeLayout'?layout:g[k])===CARD_GEN_DEFAULT[k]);
  }
  const sd=reqObj(c.seeds,'seeds'),pSeed=reqSeed(sd.pSeed,'seeds.pSeed'),mSeed=reqSeed(sd.mSeed,'seeds.mSeed');
  const cfg=reqObj(c.config,'config'),L=LIMITS;
  const boundary=reqEnum(cfg.boundary,BOUNDARIES,'boundary'),radius=reqNum(cfg.radius,'radius',...L.radius),mode=reqEnum(cfg.mode,MODES,'mode');
  const w=reqObj(cfg.weights,'config.weights'),W={};
  for(const k of['wWho','wWhere','wWhen','wCross']){
    try{W[k]=reqNum(w[k],k,...L.weight);}
    catch(e){if(e.code==='E_RANGE')e.message+=` (репозиторій v0.3.4 допускає ±10, тут допустимо ±${L.weight[1]}; значення не обрізається мовчки)`;throw e;}
  }
  const opt=(v,name,lim,int)=>v===undefined?undefined:(int?reqInt(v,name,...lim):reqNum(v,name,...lim));
  const maxSpeed=opt(cfg.maxSpeed,'maxSpeed',L.maxSpeed),damping=opt(cfg.damping,'damping',L.damping),simSpeed=opt(cfg.simSpeed,'simSpeed',L.simSpeed),count=opt(cfg.particleCount,'particleCount',L.particles,true);
  if(presetId)warnings.push(`presetId «${presetId}»: геометрію пресета не відтворено, частинки генеруються з pSeed`);
  if(!genDefault)warnings.push('presetGen не застосовано (трансформації пресетів репо тут відсутні)');
  if(mode!=='RANDOM'&&c.field===undefined&&c.config.particleCount===undefined)warnings.push('матриця будується за mode (repo-імпорт будує випадкову з mSeed незалежно від mode)');
  const doc={type:'config',schema_version:SCHEMA_VERSION,engine_version:ENGINE_VERSION,ontology_version:ONTOLOGY_VERSION,contextual_model_version:CONTEXTUAL_MODEL_VERSION,
    color_mapping_version:COLOR_MAPPING.id,
    physics_parameters:{particleCount:count===undefined?state.particleCount:count,simSpeed:simSpeed===undefined?state.simSpeed:simSpeed,interactionRadius:radius,
      damping:damping===undefined?state.damping:damping,maxSpeed:maxSpeed===undefined?state.maxSpeed:maxSpeed,boundary},
    interaction:{mode,...W},particle_seed:pSeed,matrix_seed:mSeed,provenance:{source:'import',preset_id:presetId}};
  if(c.field!==undefined){
    const f=reqObj(c.field,'field');
    doc.engine=reqEnum(f.engine,ENGINES,'field.engine');
    if(doc.engine==='FIELD'){doc.field_parameters=f.field_parameters;doc.genome=f.genome;}
  }
  return{doc,warnings};
}

/* ---- UI ---- */
function setupBridgeUI(){
  $('btn-card-copy').addEventListener('click',async()=>{
    const s=JSON.stringify(buildCard(),null,1);
    try{await navigator.clipboard.writeText(s);toast('Experiment Card скопійовано','ok');}catch(e){openJsonSheet('Experiment Card','скопіюйте JSON',s,'subit-experiment-card.json',false);}
  });
  $('btn-card-paste').addEventListener('click',()=>openJsonSheet('Імпорт Experiment Card','Вставте картку (repo v1) або Config/Snapshot','',null,true));
  const sl=$('status-line');
  for(const[k,s]of[['Бактеріальний рушій','IMPLEMENTED'],['тести F01–F16','TESTED'],['зв\'язок з активною матерією (MIPS, хемотаксис)','ANALOGY'],['метрики порядку й ентропії','EMPIRICAL'],['перенос чисел між платформами','DRAFT']]){
    const sp=document.createElement('span');sp.className='stl';sp.append(document.createTextNode(k+' '),statusTag(s));sl.appendChild(sp);
  }
}

/* ============================================================
   Bridge tests F14–F16
   ============================================================ */
T('F14','Experiment Card: туди-назад і сувора валідація',()=>{
  primeField(120,140,'TORUS',141);for(let k=0;k<20;k++)step(STEP_DT);
  const gh=fnv1a([GENOME]),card=JSON.parse(JSON.stringify(buildCard()));
  const c=cardToConfig(card);prepareLoad(c.doc);
  primeField(60,1,'REFLECT',2);const okLoad=loadExperimentQuiet(c.doc)&&state.engine==='FIELD'&&fnv1a([GENOME])===gh&&state.particleSeed===140&&state.boundary==='TORUS'&&state.particleCount===120;
  const mut=fn=>{const a=JSON.parse(JSON.stringify(card));fn(a);return a;};
  const neg=[
    rejects(()=>cardToConfig(mut(a=>{a.type='other';})),'E_TYPE_FIELD'),
    rejects(()=>cardToConfig(mut(a=>{a.version=2;})),'E_VERSION_INCOMPAT'),
    rejects(()=>cardToConfig(mut(a=>{delete a.version;})),'E_VERSION_MISSING'),
    rejects(()=>cardToConfig(mut(a=>{a.seeds.pSeed='5';})),'E_SEED'),
    rejects(()=>cardToConfig(mut(a=>{a.seeds.mSeed=-1;})),'E_SEED'),
    rejects(()=>cardToConfig(mut(a=>{a.config.boundary='torus';})),'E_UNKNOWN_MODE'),
    rejects(()=>cardToConfig(mut(a=>{a.config.weights.wWho=5;})),'E_RANGE'),
    rejects(()=>cardToConfig(mut(a=>{a.config.radius=1000;})),'E_RANGE'),
    rejects(()=>cardToConfig(mut(a=>{a.presetGen.symmetry='x';})),'E_UNKNOWN_MODE'),
    rejects(()=>cardToConfig(mut(a=>{a.presetGen.codeShift=64;})),'E_RANGE'),
    rejects(()=>cardToConfig(mut(a=>{a.presetGen.flipX='no';})),'E_TYPE'),
    rejects(()=>prepareLoad(cardToConfig(mut(a=>{a.field.genome.hash='deadbeef';})).doc),'E_HASH_MISMATCH'),
    rejects(()=>cardToConfig(mut(a=>{a.field.engine='FLUID';})),'E_UNKNOWN_MODE'),
  ];
  /* картка у форматі репозиторію v0.3.4 (без розширень) */
  const repoCard={type:CARD_TYPE,version:1,presetId:'GLIDER_GUN',presetGen:{velScale:1.5,jitter:2,angle:0.3,codeShift:4,flipX:true,flipY:false,seedOffset:3,symmetry:'mirrorX'},
    seeds:{pSeed:32001,mSeed:33001},config:{boundary:'TORUS',radius:42,mode:'SUBIT_CONTEXTUAL',weights:{wWho:1,wWhere:0.8,wWhen:0.8,wCross:0.4}},
    presentation:{fractalMode:'off',fractalOpacity:0,audioVolume:0},engine:{ENGINE_VERSION:'0.3.4',PRESET_ENGINE_VERSION:'preset-v2'}};
  const rc=cardToConfig(repoCard);
  const repoOk=loadExperimentQuiet(rc.doc)&&state.engine==='PAIR'&&state.particleSeed===32001&&state.interactionRadius===42&&rc.warnings.length===3&&PROV.presetId==='GLIDER_GUN';
  return[okLoad&&neg.every(Boolean)&&repoOk,`круговий шлях FIELD-картки: геном, seeds, межі; ${neg.filter(Boolean).length}/${neg.length} некоректних карток відхилено; картка репо v0.3.4 (GLIDER_GUN) імпортована з ${rc.warnings.length} попередженнями`,'repo card v1'];
});
T('F15','Реєстр метрик: повнота й діапазони',()=>{
  const ids=new Set(),bad=[];
  for(const o of OBSERVABLES){
    if(ids.has(o.id))bad.push('дубль '+o.id);ids.add(o.id);
    if(!o.name||!o.def||!o.unit||!Array.isArray(o.range)||o.range.length!==2||!STATUSES.includes(o.status)||!['both','FIELD'].includes(o.engine))bad.push('неповний '+o.id);
  }
  const check=(label)=>{const v=computeObservables();for(const o of OBSERVABLES){const x=v[o.id];if(x===null)continue;if(!Number.isFinite(x)||x<o.range[0]||x>o.range[1])bad.push(`${label}: ${o.id}=${x}`);}return v;};
  primeField(300,150,'TORUS',151);for(let k=0;k<60;k++)step(STEP_DT);const vf=check('FIELD');
  prime(300,151,'ASYMMETRIC','REFLECT');for(let k=0;k<30;k++)step(STEP_DT);const vp=check('PAIR');
  const gating=vf.FIELD_MEAN!==null&&vp.FIELD_MEAN===null;
  const md=observablesMarkdown();
  return[bad.length===0&&gating&&OBSERVABLES.length>=9&&md.includes('H_SUBIT64'),bad.length?bad.join('; '):`${OBSERVABLES.length} метрик: визначення, одиниці, діапазон, статус; значення в діапазоні для FIELD і PAIR; польові метрики вимкнені в PAIR`,'реєстр'];
});
T('F16','Provenance та implementation у Config/Snapshot',()=>{
  primeField(80,160,'TORUS',161);PROV={source:'genome-edit',presetId:'Нитки'};
  const cfg=JSON.parse(JSON.stringify(buildConfig()));
  const has=cfg.implementation==='html-single-file'&&cfg.provenance&&cfg.provenance.source==='genome-edit'&&cfg.provenance.preset_id==='Нитки';
  const mut=fn=>{const a=JSON.parse(JSON.stringify(cfg));fn(a);return a;};
  const neg=[rejects(()=>prepareLoad(mut(a=>{a.provenance.source='magic';})),'E_UNKNOWN_MODE'),rejects(()=>prepareLoad(mut(a=>{a.provenance='x';})),'E_STRUCT'),rejects(()=>prepareLoad(mut(a=>{a.provenance.preset_id=5;})),'E_TYPE')];
  const old=mut(a=>{delete a.provenance;delete a.implementation;});
  const oldOk=loadExperimentQuiet(old)&&PROV.source==='import';
  const rt=loadExperimentQuiet(cfg)&&PROV.presetId==='Нитки';
  return[has&&neg.every(Boolean)&&oldOk&&rt,'provenance експортується й перевіряється суворо; документи без нього (v0.1.7) завантажуються; джерело стає import','статус: '+PROV.source];
});

/* ============================================================
   UI wiring
   ============================================================ */
const ICON={
  play:'<svg class="ico" viewBox="0 0 24 24"><path class="f" d="M8 5v14l11-7z"/></svg>',
  pause:'<svg class="ico" viewBox="0 0 24 24"><path class="f" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  step:'<svg class="ico" viewBox="0 0 24 24"><path class="f" d="M6 5v14l9-7z"/><path d="M18.5 5v14"/></svg>',
  reset:'<svg class="ico" viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/></svg>',
  gear:'<svg class="ico" viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  close:'<svg class="ico" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  eye:'<svg class="ico" viewBox="0 0 24 24"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  off:'<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M6.3 6.3l11.4 11.4"/></svg>',
  push:'<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/></svg>',
  pull:'<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M12 2v6M12 22v-6M2 12h6M22 12h-6"/></svg>',
  draw:'<svg class="ico" viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
  swirl:'<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.6"/><path d="M12 6.5a5.5 5.5 0 1 1-5.5 5.5"/><path d="M12 2.5a9.5 9.5 0 1 1-9.5 9.5"/></svg>',
};
function syncRunButtons(){
  const run=state.running;
  $('dk-play').innerHTML=run?ICON.pause:ICON.play;$('dk-play').setAttribute('aria-label',run?'Пауза':'Старт');
  $('sh-play').innerHTML=run?ICON.pause:ICON.play;$('sh-play').setAttribute('aria-label',run?'Пауза':'Старт');
}
function syncToolButton(){$('dk-tool').innerHTML=ICON[look.tool];$('dk-tool').setAttribute('aria-label',TOOL_NAMES[look.tool]);}
function syncSeg(id,value){document.querySelectorAll('#'+id+' button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===value)));}
function syncParamSliders(){
  $('s-radius').value=state.interactionRadius;$('v-radius').textContent=state.interactionRadius.toFixed(0);
  $('s-maxspeed').value=state.maxSpeed;$('v-maxspeed').textContent=state.maxSpeed.toFixed(2);
}
function syncLookUI(){
  $('s-color').value=look.colorMode;
  $('s-size').value=look.size;$('v-size').textContent=look.size.toFixed(1);
  $('s-trail').value=look.trail;$('v-trail').textContent=look.trail.toFixed(2);
  $('s-toolr').value=look.toolRadius;$('v-toolr').textContent=look.toolRadius;
  $('s-tools').value=look.toolStrength;$('v-tools').textContent=look.toolStrength.toFixed(1);
  for(const[id,k]of[['c-vectors','vectors'],['c-grid','grid'],['c-ring','ring'],['c-hud','hud'],['c-hires','hires'],['c-saver','saver'],['c-fieldlayer','fieldLayer'],['c-fieldparts','fieldParticles'],['c-glow','glow']])$(id).checked=look[k];
  syncSeg('seg-tool',look.tool);syncToolButton();$('hud').hidden=!look.hud;
}
function syncUI(){
  $('s-count').value=state.particleCount;$('v-count').textContent=state.particleCount;
  $('s-simspeed').value=state.simSpeed;$('v-simspeed').textContent=state.simSpeed.toFixed(2);
  $('s-damping').value=state.damping;$('v-damping').textContent=state.damping.toFixed(3);
  syncParamSliders();syncSeg('seg-boundary',state.boundary);$('s-mode').value=state.interactionMode;
  for(const k of['Who','Where','When','Cross']){$('s-w'+k.toLowerCase()).value=state['w'+k];$('v-w'+k.toLowerCase()).textContent=state['w'+k].toFixed(1);}
  $('s-pseed').value=state.particleSeed;$('s-mseed').value=state.matrixSeed;
  syncRunButtons();syncLookUI();syncFieldUI();
}
const isPhone=()=>window.matchMedia('(max-width:720px)').matches;
let sheetOpen=false,sheetSnap='half';
function setSnap(s){sheetSnap=s;$('sheet').style.setProperty('--sh',s==='full'?'90%':'54%');}
function openSheet(open,tab){
  sheetOpen=open;$('sheet').classList.toggle('open',open);
  $('dock').classList.toggle('hide',open&&isPhone());
  if(open&&tab)showTab(tab);
  if(!open&&document.activeElement&&$('sheet').contains(document.activeElement))document.activeElement.blur();
}
function showTab(name){
  if(!TABS.includes(name))name='sim';look.tab=name;saveLook();
  if(name==='field'&&!GAL.cands.length)setTimeout(galleryGenerate,60);
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===name));
  document.querySelectorAll('.tabbtn').forEach(b=>{const on=b.dataset.tab===name;b.setAttribute('aria-selected',String(on));if(on)b.scrollIntoView({block:'nearest',inline:'nearest'});});
  $('sheet-body').scrollTop=0;
}
function setupUI(){
  setRange('s-count',...LIMITS.particles);setRange('s-simspeed',...LIMITS.simSpeed);setRange('s-radius',...LIMITS.radius);
  setRange('s-damping',...LIMITS.damping);setRange('s-maxspeed',...LIMITS.maxSpeed);
  for(const k of['wwho','wwhere','wwhen','wcross'])setRange('s-'+k,...LIMITS.weight);
  setRange('s-size',...LOOK_LIMITS.size);setRange('s-trail',...LOOK_LIMITS.trail);setRange('s-toolr',...LOOK_LIMITS.toolRadius);setRange('s-tools',...LOOK_LIMITS.toolStrength);
  $('ui-toggle').innerHTML=ICON.eye;$('dk-step').innerHTML=ICON.step;$('dk-reset').innerHTML=ICON.reset;$('dk-gear').innerHTML=ICON.gear;$('sh-close').innerHTML=ICON.close;
  const sc=$('s-color');for(const[k,v]of Object.entries(COLOR_MODES)){const o=document.createElement('option');o.value=k;o.textContent=v;sc.appendChild(o);}
  PRESETS.forEach(p=>{
    const pr=$(p.engine==='FIELD'?'presets-field':'presets');
    const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=p.name;
    const s=document.createElement('small');s.textContent=p.tag;b.appendChild(s);
    b.addEventListener('click',()=>{try{applyPreset(p);syncUI();runMonitor(false);toast(`Пресет «${p.name}»`,'ok');}catch(e){toast(`${e.code||'ERR'}: ${e.message}`,'err');}});
    pr.appendChild(b);
  });

  const toggleRun=()=>{state.running=!state.running;if(!state.running)accumulator=0;else if(lastViolation)runMonitor(false);syncRunButtons();};
  $('dk-play').addEventListener('click',toggleRun);$('sh-play').addEventListener('click',toggleRun);
  $('dk-step').addEventListener('click',()=>{for(let k=0;k<3;k++)step(STEP_DT);accumulator=0;runMonitor(false);});
  $('dk-reset').addEventListener('click',()=>{initParticles(state.particleSeed);runMonitor(false);toast('Частинки переініціалізовано');});
  $('dk-tool').addEventListener('click',()=>{look.tool=TOOLS[(TOOLS.indexOf(look.tool)+1)%TOOLS.length];saveLook();syncLookUI();toast(TOOL_NAMES[look.tool]);});
  $('dk-gear').addEventListener('click',()=>openSheet(true));
  $('sh-close').addEventListener('click',()=>openSheet(false));
  $('ui-toggle').addEventListener('click',()=>{document.body.classList.toggle('immersive');if(document.body.classList.contains('immersive'))openSheet(false);});
  $('integrityBadge').addEventListener('click',()=>openSheet(true,'check'));
  document.querySelectorAll('.tabbtn').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
  $('btn-check').addEventListener('click',()=>runMonitor(true));
  $('btn-selftest').addEventListener('click',()=>{toast('Виконую тести…');setTimeout(runSelfTests,30);});

  /* bottom-sheet drag */
  const sheet=$('sheet'),grab=$('grab');let y0=0,dragging=false,dyNow=0;
  grab.addEventListener('pointerdown',e=>{dragging=true;y0=e.clientY;dyNow=0;grab.setPointerCapture(e.pointerId);sheet.classList.add('dragging');});
  grab.addEventListener('pointermove',e=>{if(!dragging)return;dyNow=e.clientY-y0;sheet.style.transform=`translateY(${Math.max(dyNow,-60)}px)`;});
  const endDrag=()=>{
    if(!dragging)return;dragging=false;sheet.classList.remove('dragging');sheet.style.transform='';
    if(Math.abs(dyNow)<6)setSnap(sheetSnap==='full'?'half':'full');
    else if(dyNow>90){if(sheetSnap==='full')setSnap('half');else openSheet(false);}
    else if(dyNow<-50)setSnap('full');
  };
  grab.addEventListener('pointerup',endDrag);grab.addEventListener('pointercancel',endDrag);
  window.matchMedia('(max-width:720px)').addEventListener('change',()=>openSheet(sheetOpen));

  /* simulation controls */
  const sCount=$('s-count');
  sCount.addEventListener('input',()=>{$('v-count').textContent=sCount.value;});
  sCount.addEventListener('change',()=>{state.particleCount=parseInt(sCount.value,10);initParticles(state.particleSeed);runMonitor(false);});
  const bind=(id,key,vid,fmt,after)=>{$(id).addEventListener('input',()=>{state[key]=parseFloat($(id).value);$(vid).textContent=fmt(state[key]);if(after)after();});};
  bind('s-simspeed','simSpeed','v-simspeed',v=>v.toFixed(2));
  bind('s-radius','interactionRadius','v-radius',v=>v.toFixed(0));
  bind('s-damping','damping','v-damping',v=>v.toFixed(3));
  bind('s-maxspeed','maxSpeed','v-maxspeed',v=>v.toFixed(2),enforceSpeedLimit);
  $('seg-boundary').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;state.boundary=b.dataset.v;syncSeg('seg-boundary',state.boundary);});
  $('s-mode').addEventListener('change',e=>{state.interactionMode=e.target.value;rebuildMatrix();});
  for(const k of['Who','Where','When','Cross']){
    bind('s-w'+k.toLowerCase(),'w'+k,'v-w'+k.toLowerCase(),v=>v.toFixed(1),()=>{if(state.interactionMode==='SUBIT_CONTEXTUAL')rebuildMatrix();});
  }
  const seedField=(id,key,apply)=>{
    $(id).addEventListener('change',e=>{
      const v=parseSeedInput(e.target.value);
      if(v===null){toast(`E_SEED: "${e.target.value}" не є цілим uint32 [0, ${SEED_MAX}]`,'err');e.target.value=state[key];return;}
      state[key]=v;e.target.value=v;apply();toast(`${key}: ${v}`);
    });
  };
  seedField('s-pseed','particleSeed',()=>{initParticles(state.particleSeed);runMonitor(false);});
  seedField('s-mseed','matrixSeed',rebuildMatrix);
  const rand=()=>Math.floor(Math.random()*(SEED_MAX+1));
  $('btn-pseed').addEventListener('click',()=>{state.particleSeed=rand();$('s-pseed').value=state.particleSeed;initParticles(state.particleSeed);runMonitor(false);toast('Particle seed: '+state.particleSeed);});
  $('btn-mseed').addEventListener('click',()=>{state.matrixSeed=rand();$('s-mseed').value=state.matrixSeed;rebuildMatrix();toast('Matrix seed: '+state.matrixSeed);});

  /* look settings */
  const bindLook=(id,key,vid,fmt)=>$(id).addEventListener('input',()=>{look[key]=parseFloat($(id).value);$(vid).textContent=fmt(look[key]);saveLook();});
  bindLook('s-size','size','v-size',v=>v.toFixed(1));bindLook('s-trail','trail','v-trail',v=>v.toFixed(2));
  bindLook('s-toolr','toolRadius','v-toolr',v=>String(v));bindLook('s-tools','toolStrength','v-tools',v=>v.toFixed(1));
  $('s-color').addEventListener('change',e=>{look.colorMode=e.target.value;saveLook();});
  for(const[id,k]of[['c-vectors','vectors'],['c-grid','grid'],['c-ring','ring'],['c-hud','hud'],['c-hires','hires'],['c-saver','saver'],['c-fieldlayer','fieldLayer'],['c-fieldparts','fieldParticles'],['c-glow','glow']]){
    $(id).addEventListener('change',e=>{look[k]=e.target.checked;saveLook();if(k==='hud')$('hud').hidden=!look.hud;if(k==='hires')resize();});
  }
  setupFieldUI();setupBridgeUI();
  $('seg-tool').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;look.tool=b.dataset.v;saveLook();syncLookUI();});

  /* data */
  $('btn-save-config').addEventListener('click',()=>saveJSON(buildConfig(),`subit-config-p${state.particleSeed}-m${state.matrixSeed}.json`));
  $('btn-save-snapshot').addEventListener('click',()=>saveJSON(buildSnapshot(),`subit-snapshot-p${state.particleSeed}-m${state.matrixSeed}-s${simStepCounter}.json`));
  $('btn-load').addEventListener('click',()=>$('file-input').click());
  $('file-input').addEventListener('change',e=>{
    const f=e.target.files[0];if(!f)return;const rd=new FileReader();
    rd.onload=()=>{try{loadExperiment(JSON.parse(rd.result));}catch(err){toast('JSON: '+err.message,'err');}};
    rd.readAsText(f);e.target.value='';
  });
  $('btn-paste').addEventListener('click',()=>openJsonSheet('Імпорт JSON','Вставте вміст Config або Snapshot','',null,true));
  $('json-close').addEventListener('click',()=>$('json-overlay').classList.remove('show'));
  $('json-copy').addEventListener('click',async()=>{const t=$('json-text');try{await navigator.clipboard.writeText(t.value);toast('Скопійовано','ok');}catch(e){t.select();toast('Виділено: натисніть «Копіювати» у меню iOS');}});
  $('json-file').addEventListener('click',()=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([$('json-text').value],{type:'application/json'}));
    a.download=jsonSheetName;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  });
  $('json-apply').addEventListener('click',()=>{
    const raw=$('json-text').value.trim();
    if(raw.startsWith('SUBITG1:')){try{importGenomeString(raw);setEngine('FIELD');syncUI();runMonitor(false);$('json-overlay').classList.remove('show');toast('Геном імпортовано','ok');}catch(err){toast(`${err.code||'ERR'}: ${err.message}`,'err');}return;}
    let d;try{d=JSON.parse(raw);}catch(err){toast('JSON: '+err.message,'err');return;}
    if(loadExperiment(d))$('json-overlay').classList.remove('show');
  });

  /* canvas pointer: tool application with pointer capture (multi-touch works through separate pointers) */
  const toWorld=e=>{const r=canvas.getBoundingClientRect();return[(e.clientX-r.left)/view.sx,(e.clientY-r.top)/view.sy];};
  canvas.addEventListener('pointerdown',e=>{
    try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    if(sheetOpen&&isPhone())openSheet(false);
    const[x,y]=toWorld(e);ptr.x=x;ptr.y=y;ptr.active=true;applyTool(x,y,look.tool,look.toolRadius,look.toolStrength);
  });
  canvas.addEventListener('pointermove',e=>{
    const[x,y]=toWorld(e);
    if(e.buttons||e.pointerType==='touch'&&ptr.active){const mx=x-ptr.x,my=y-ptr.y;ptr.x=x;ptr.y=y;ptr.active=true;applyTool(x,y,look.tool,look.toolRadius,look.toolStrength,mx,my);}
  });
  const up=()=>{ptr.active=false;};
  canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  for(const g of['gesturestart','gesturechange'])document.addEventListener(g,e=>e.preventDefault());

  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){state.running=false;syncRunButtons();accumulator=0;lastTime=0;}else{lastTime=0;accumulator=0;}
  });
  let rt=0;const onResize=()=>{clearTimeout(rt);rt=setTimeout(resize,120);};
  window.addEventListener('resize',onResize);
  window.addEventListener('orientationchange',()=>setTimeout(resize,200));
}

function init(){
  loadLook();buildPalettes();
  resize();
  /* first launch: a sensible particle count for the screen area */
  state.particleCount=Math.max(MIN_PARTICLES,Math.min(1500,Math.round(WORLD.width*WORLD.height/600/10)*10));
  buildLegend();setupUI();rebuildMatrix();initParticles(state.particleSeed);
  try{const fp=PRESETS.find(p=>p.engine==='FIELD');if(fp&&!new URLSearchParams(location.search).get('pair'))applyPreset(fp);}catch(e){console.error(e);}
  syncUI();
  showTab(look.tab);openSheet(window.innerWidth>=900);
  runMonitor(false);updateDiagnostics();updateGateTag();requestAnimationFrame(loop);
  if(new URLSearchParams(location.search).get('test')==='1')setTimeout(runSelfTests,100);
}
window.__SUBIT__={runSelfTests,state,P,WORLD,look,step,buildSnapshot,prepareLoad,commitLoad,gridPairs,brutePairs,liveCheck,applyTool,applyPreset,PRESETS,get lab(){return{FLD,GENOME,genomeFromSeed,previewOrganism,setGenome,setEngine,fieldFullHash,fieldStats,orderParam,occupancyEntropy,fieldToImage,GLEN};}};
init();
