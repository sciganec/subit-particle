#include <stdint.h>
#include <string.h>
#include <stdlib.h>
typedef signed char sc;
typedef struct { sc b[64]; int code; } Mv;
#define NFC 129
static uint64_t hs(uint64_t k){ k^=k>>33; k*=0xff51afd7ed558ccdULL; k^=k>>33; k*=0xc4ceb9fe1a85ec53ULL; k^=k>>33; return k; }
static float jit(uint64_t key,uint64_t seed,float noise){ if(noise<=0)return 0; uint64_t k=hs(key^(seed*0x9E3779B97F4A7C15ULL)); return noise*((int)(k&0xFFFF)-32768)/32768.0f; }
// piece values: +-1 man, +-2 king. side +1 moves +row, promotes at row 7; side -1 moves -row, promotes row 0
static void jumps(const sc*b,int r,int c,int side,int king,int code0,Mv*out,int*n){
  static const int D[4][2]={{1,1},{1,-1},{-1,1},{-1,-1}}; int found=0;
  for(int d=0;d<4;d++){ int dr=D[d][0],dc=D[d][1]; if(!king&&dr!=side)continue;
    int r1=r+dr,c1=c+dc,r2=r+2*dr,c2=c+2*dc; if(r2<0||r2>7||c2<0||c2>7)continue;
    int m=b[r1*8+c1]; if(m*side>=0)continue; if(b[r2*8+c2])continue;
    sc nb[64]; memcpy(nb,b,64); int pc=nb[r*8+c]; nb[r*8+c]=0; nb[r1*8+c1]=0; int prom=0;
    if(!king&&((side>0&&r2==7)||(side<0&&r2==0))){ pc=2*side; prom=1; } nb[r2*8+c2]=pc; found=1;
    if(prom){ if(*n<96){ memcpy(out[*n].b,nb,64); out[*n].code=code0*64+r2*8+c2; (*n)++; } }
    else jumps(nb,r2,c2,side,king,code0,out,n); }
  if(!found&&code0>=0){ /* chain ended: record only if at least one jump made, handled by caller via depth flag */ }
}
// wrapper that records terminal positions of chains: track via 'jumped' flag
static void jchain(const sc*b,int r,int c,int side,int king,int code0,Mv*out,int*n,int jumped){
  static const int D[4][2]={{1,1},{1,-1},{-1,1},{-1,-1}}; int found=0;
  for(int d=0;d<4;d++){ int dr=D[d][0],dc=D[d][1]; if(!king&&dr!=side)continue;
    int r1=r+dr,c1=c+dc,r2=r+2*dr,c2=c+2*dc; if(r2<0||r2>7||c2<0||c2>7)continue;
    int m=b[r1*8+c1]; if(m*side>=0)continue; if(b[r2*8+c2])continue;
    sc nb[64]; memcpy(nb,b,64); int pc=nb[r*8+c]; nb[r*8+c]=0; nb[r1*8+c1]=0; int prom=0;
    if(!king&&((side>0&&r2==7)||(side<0&&r2==0))){ pc=2*side; prom=1; } nb[r2*8+c2]=pc; found=1;
    if(prom){ if(*n<96){ memcpy(out[*n].b,nb,64); out[*n].code=code0*64+r2*8+c2; (*n)++; } }
    else jchain(nb,r2,c2,side,king,code0,out,n,1); }
  if(!found&&jumped){ if(*n<96){ memcpy(out[*n].b,b,64); out[*n].code=code0*64+r*8+c; (*n)++; } }
}
static int gen(const sc*b,int side,Mv*out){ int n=0;
  for(int r=0;r<8;r++)for(int c=0;c<8;c++){ int p=b[r*8+c]; if(p*side<=0)continue; jchain(b,r,c,side,abs(p)==2,r*8+c,out,&n,0); }
  if(n)return n;
  static const int D[4][2]={{1,1},{1,-1},{-1,1},{-1,-1}};
  for(int r=0;r<8;r++)for(int c=0;c<8;c++){ int p=b[r*8+c]; if(p*side<=0)continue; int king=abs(p)==2;
    for(int d=0;d<4;d++){ int dr=D[d][0],dc=D[d][1]; if(!king&&dr!=side)continue; int r2=r+dr,c2=c+dc; if(r2<0||r2>7||c2<0||c2>7||b[r2*8+c2])continue;
      if(n>=96)continue; memcpy(out[n].b,b,64); out[n].b[r*8+c]=0; int pc=p; if(!king&&((side>0&&r2==7)||(side<0&&r2==0)))pc=2*side; out[n].b[r2*8+c2]=pc; out[n].code=(r*8+c)*64+r2*8+c2; n++; } }
  return n; }
static float ev(const sc*b,const float*W,int side,float noise,uint64_t seed,int nm,int no){ float v=0; uint64_t key=0;
  for(int r=0;r<8;r++)for(int c=0;c<8;c++){ int p=b[r*8+c]; key=key*5+(p+2); if(!p)continue; int rr=side>0?r:7-r; int cc=side>0?c:7-c; int ix=rr*4+cc/2; int own=p*side>0; int k=abs(p)==2;
    int base=(own?0:2)*32+(k?32:0)+0; /* own man 0..31, own king 32..63, opp man 64..95, opp king 96..127 */
    base=(own?(k?32:0):(k?96:64)); v+=W[base+ix]*(own?1:-1)*0+W[base+ix]; }
  v+=W[128]*(nm-no); return v+jit(key,seed,noise); }
static float ab(const sc*b,int side,int depth,float a,float bb,const float*W,float noise,uint64_t seed){
  Mv mv[96]; int n=gen(b,side,mv); if(!n) return -1000.0f-depth; if(depth<=0){ Mv t[96]; int no=gen(b,-side,t); return ev(b,W,side,noise,seed,n,no); }
  float best=-1e9f; for(int i=0;i<n;i++){ float v=-ab(mv[i].b,-side,depth-1,-bb,-a,W,noise,seed); if(v>best)best=v; if(best>a)a=best; if(a>=bb)break; } return best; }
int play_chk(const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ sc b[64]; memset(b,0,64);
  for(int r=0;r<8;r++)for(int c=0;c<8;c++) if((r+c)%2==1){ if(r<3)b[r*8+c]=1; else if(r>4)b[r*8+c]=-1; }
  int side=1,n=0; while(n<120){ const float*W=side>0?Wa:Wb; Mv mv[96]; int m=gen(b,side,mv); if(!m){ *np=n; return -side; }
    int bi=0; float best=-1e9f; for(int i=0;i<m;i++){ float v=-ab(mv[i].b,-side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL); v+=jit(mv[i].code+100*n,seed,noise*0.2f); if(v>best){best=v;bi=i;} }
    memcpy(b,mv[bi].b,64); moves[n++]=mv[bi].code%4096; side=-side; }
  *np=n; return 0; }
int nf_chk(void){return NFC;}
