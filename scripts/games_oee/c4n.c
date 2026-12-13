#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
static uint64_t hs(uint64_t k){ k^=k>>33; k*=0xff51afd7ed558ccdULL; k^=k>>33; k*=0xc4ceb9fe1a85ec53ULL; k^=k>>33; return k; }
static float jitter(uint64_t key,uint64_t seed,float noise){ if(noise<=0)return 0; uint64_t k=hs(key^(seed*0x9E3779B97F4A7C15ULL)); return noise*((int)(k&0xFFFF)-32768)/32768.0f; }
// ---------------- Connect-4 (7 cols x 6 rows) ----------------
#define C4W 7
#define C4H 6
typedef struct { signed char b[42]; int h[7]; } C4;   // b[c*6+r]: +1 first player, -1 second
#define C4NF (42*2+6)
static int c4win(const C4*s,int c,int r){ int p=s->b[c*6+r]; if(!p)return 0; static const int D[4][2]={{1,0},{0,1},{1,1},{1,-1}};
  for(int d=0;d<4;d++){ int n=1; for(int sg=-1;sg<=1;sg+=2){ int cc=c+sg*D[d][0],rr=r+sg*D[d][1]; while(cc>=0&&cc<7&&rr>=0&&rr<6&&s->b[cc*6+rr]==p){n++;cc+=sg*D[d][0];rr+=sg*D[d][1];} } if(n>=4)return 1; } return 0; }
static void c4feat(const C4*s,float*F){ // from first player's perspective: F[0..41]=own(+1) cells,[42..83]=opp cells,[84..89]: windows own 1,2,3 / opp 1,2,3
  for(int i=0;i<C4NF;i++)F[i]=0;
  for(int i=0;i<42;i++){ if(s->b[i]>0)F[i]=1; else if(s->b[i]<0)F[42+i]=1; }
  static const int D[4][2]={{1,0},{0,1},{1,1},{1,-1}};
  for(int c=0;c<7;c++)for(int r=0;r<6;r++)for(int d=0;d<4;d++){ int ec=c+3*D[d][0],er=r+3*D[d][1]; if(ec<0||ec>=7||er<0||er>=6)continue; int a=0,o=0; for(int k=0;k<4;k++){ int v=s->b[(c+k*D[d][0])*6+(r+k*D[d][1])]; if(v>0)a++; else if(v<0)o++; }
    if(a&&!o)F[84+a-1]+=1; if(o&&!a)F[87+o-1]+=1; } }
#define HID 8
static float c4nev(const C4*s,const float*W,int side,float noise,uint64_t seed){ float F[C4NF],X[90]; c4feat(s,F);
  if(side>0){ for(int i=0;i<84;i++)X[i]=F[i]; for(int k=0;k<6;k++)X[84+k]=F[84+k]*0.2f; }
  else { for(int i=0;i<42;i++){X[i]=F[42+i];X[42+i]=F[i];} for(int k=0;k<3;k++){X[84+k]=F[87+k]*0.2f;X[87+k]=F[84+k]*0.2f;} }
  const float*b1=W+90*HID,*w2=b1+HID,*b2=w2+HID; float v=*b2;
  for(int h=0;h<HID;h++){ float z=b1[h]; for(int i=0;i<90;i++)z+=W[h*90+i]*X[i]; v+=w2[h]*tanhf(z); }
  uint64_t key=0; for(int i=0;i<42;i++)key=key*3+(s->b[i]+1); return v+jitter(key,seed,noise); }
static float c4ab(C4*s,int side,int depth,float a,float b,const float*W,float noise,uint64_t seed,int lastc){ // value for 'side' to move... returns score from 'side' perspective
  static const int ord[7]={3,2,4,1,5,0,6};
  if(lastc>=0){ int r=s->h[lastc]-1; if(c4win(s,lastc,r)) return -1000.0f-depth; }
  int any=0; for(int c=0;c<7;c++) if(s->h[c]<6)any=1; if(!any)return 0;
  if(depth<=0) return c4nev(s,W,side,noise,seed);
  float best=-1e9f;
  for(int i=0;i<7;i++){ int c=ord[i]; if(s->h[c]>=6)continue; s->b[c*6+s->h[c]]=side; s->h[c]++; float v=-c4ab(s,-side,depth-1,-b,-a,W,noise,seed,c); s->h[c]--; s->b[c*6+s->h[c]]=0; if(v>best)best=v; if(best>a)a=best; if(a>=b)break; }
  return best; }
// returns +1 if player A (first) wins, -1 if B wins, 0 draw. moves[] gets columns.
int play_c4n(const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ C4 s; memset(&s,0,sizeof s); int side=1; int n=0;
  while(n<42){ const float*W=side>0?Wa:Wb; int bestc=-1; float best=-1e9f; static const int ord[7]={3,2,4,1,5,0,6};
    for(int i=0;i<7;i++){ int c=ord[i]; if(s.h[c]>=6)continue; s.b[c*6+s.h[c]]=side; s.h[c]++; float v=-c4ab(&s,-side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL,c); s.h[c]--; s.b[c*6+s.h[c]]=0; v+=jitter((uint64_t)c+100*n,seed,noise*0.2f); if(v>best){best=v;bestc=c;} }
    s.b[bestc*6+s.h[bestc]]=side; s.h[bestc]++; moves[n++]=bestc; if(c4win(&s,bestc,s.h[bestc]-1)){ *np=n; return side; } side=-side; }
  *np=n; return 0; }
// ---------------- Othello 8x8 ----------------
typedef struct { signed char b[64]; } OT;
static const int OD[8][2]={{1,0},{-1,0},{0,1},{0,-1},{1,1},{1,-1},{-1,1},{-1,-1}};
static int oflips(const OT*s,int sq,int side,int*fl){ int n=0; if(s->b[sq])return 0; int r=sq>>3,c=sq&7; for(int d=0;d<8;d++){ int rr=r+OD[d][0],cc=c+OD[d][1],k=0; int tmp[8]; while(rr>=0&&rr<8&&cc>=0&&cc<8&&s->b[rr*8+cc]==-side){ tmp[k++]=rr*8+cc; rr+=OD[d][0];cc+=OD[d][1]; } if(k&&rr>=0&&rr<8&&cc>=0&&cc<8&&s->b[rr*8+cc]==side){ for(int i=0;i<k;i++) if(fl)fl[n++]=tmp[i]; else n++; } } return n; }
static int omoves(const OT*s,int side,int*mv){ int n=0; for(int i=0;i<64;i++) if(oflips(s,i,side,0)) mv[n++]=i; return n; }
static void odo(OT*s,int sq,int side){ int fl[32]; int n=oflips(s,sq,side,fl); s->b[sq]=side; for(int i=0;i<n;i++)s->b[fl[i]]=side; }
static float oeval(const OT*s,const float*W,int side,float noise,uint64_t seed){ float v=0; uint64_t key=0; for(int i=0;i<64;i++){ int p=s->b[i]*side; if(p>0)v+=W[i]; else if(p<0)v+=W[64+i]; key=key*3+(s->b[i]+1); }
  int mv[64]; int mo=omoves(s,side,mv), mp=omoves(s,-side,mv); v+=W[128]*(mo-mp); v+=jitter(key,seed,noise); return v; }
static float oab(OT*s,int side,int depth,float a,float b,const float*W,float noise,uint64_t seed,int passed){ int mv[64]; int n=omoves(s,side,mv);
  if(n==0){ int m2[64]; if(omoves(s,-side,m2)==0||passed){ int d=0; for(int i=0;i<64;i++)d+=s->b[i]*side; return d>0?1000.0f+d:d<0?-1000.0f+d:0; } return -oab(s,-side,depth,-b,-a,W,noise,seed,1); }
  if(depth<=0) return oeval(s,W,side,noise,seed);
  float best=-1e9f; for(int i=0;i<n;i++){ OT c=*s; odo(&c,mv[i],side); float v=-oab(&c,-side,depth-1,-b,-a,W,noise,seed,0); if(v>best)best=v; if(best>a)a=best; if(a>=b)break; } return best; }
int play_oth(const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ OT s; memset(&s,0,sizeof s); s.b[27]=-1;s.b[36]=-1;s.b[28]=1;s.b[35]=1; int side=1,n=0,passes=0; // black(+1)=A moves first
  while(passes<2&&n<120){ int mv[64]; int m=omoves(&s,side,mv); if(!m){ passes++; side=-side; continue; } passes=0; const float*W=side>0?Wa:Wb; int bi=0; float best=-1e9f;
    for(int i=0;i<m;i++){ OT c=s; odo(&c,mv[i],side); float v=-oab(&c,-side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL,0); v+=jitter(mv[i]+100*n,seed,noise*0.2f); if(v>best){best=v;bi=i;} }
    odo(&s,mv[bi],side); moves[n++]=mv[bi]; side=-side; }
  int d=0; for(int i=0;i<64;i++)d+=s.b[i]; *np=n; return d>0?1:d<0?-1:0; }
int nf_c4n(void){return 90*HID+HID+HID+1;}
