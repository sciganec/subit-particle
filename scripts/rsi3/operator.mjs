// Оператор комбінування як програма: інструкція = субіт (op, dst, src); r0=A, r1=B, r2=C, r3=0; вихід r0.
import {ADD,SUB} from './core.mjs';
export const L=4;
export function run(o,a,b,c){
  const r=[a,b,c,0];
  for(const w of o){const op=w&3,d=(w>>2)&3,s=(w>>4)&3;r[d]=op===0?ADD[r[d]][r[s]]:op===1?SUB[r[d]][r[s]]:op===2?(r[d]&r[s]):(r[d]|r[s])}
  return r[0];
}
// добрий: афінна комбінація (Σc≡1), що залежить щонайменше від двох джерел
const probe=Array.from({length:40},(_,i)=>[(i*37+5)%64,(i*11+23)%64,(i*53+41)%64]);
const forms=[];
for(let x=0;x<4;x++)for(let y=0;y<4;y++)for(let z=0;z<4;z++)if((x+y+z)%4===1&&[x,y,z].filter(Boolean).length>1){
  const mul=(k,v)=>{let out=0;for(let j=0;j<k;j++)out=ADD[out][v];return out};
  forms.push(probe.map(([a,b,c])=>ADD[ADD[mul(x,a)][mul(y,b)]][mul(z,c)]).join());
}
const good=new Set(forms);
export const isGood=o=>good.has(probe.map(([a,b,c])=>run(o,a,b,c)).join());
export const HAND=[0|(0<<2)|(1<<4),1|(0<<2)|(2<<4),0|(3<<2)|(3<<4),0|(3<<2)|(3<<4)]; // A+B−C
