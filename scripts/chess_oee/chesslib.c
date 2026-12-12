// Minimal chess engine for OEE experiments: legal movegen, linear evaluation, alpha-beta + quiescence.
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
typedef struct { signed char b[64]; int side, castle, ep, half; } St;
typedef int Mv;
#define MFROM(m) ((m)&63)
#define MTO(m) (((m)>>6)&63)
#define MPRO(m) (((m)>>12)&7)
#define MFLG(m) (((m)>>15)&7)
static const int ND[8][2]={{1,2},{2,1},{2,-1},{1,-2},{-1,-2},{-2,-1},{-2,1},{-1,2}};
static const int KD[8][2]={{1,0},{1,1},{0,1},{-1,1},{-1,0},{-1,-1},{0,-1},{1,-1}};
static const int BASEV[7]={0,100,320,330,500,900,0};
static uint64_t ZOB[64][13]; static uint64_t ZSIDE,ZCAS[16],ZEP[65]; static int zinit=0;
static uint64_t sm(uint64_t*s){uint64_t z=(*s+=0x9E3779B97F4A7C15ULL);z=(z^(z>>30))*0xBF58476D1CE4E5B9ULL;z=(z^(z>>27))*0x94D049BB133111EBULL;return z^(z>>31);}
static void zi(void){ if(zinit)return; uint64_t s=12345; for(int i=0;i<64;i++)for(int j=0;j<13;j++)ZOB[i][j]=sm(&s); ZSIDE=sm(&s); for(int i=0;i<16;i++)ZCAS[i]=sm(&s); for(int i=0;i<65;i++)ZEP[i]=sm(&s); zinit=1;}
uint64_t st_key(const St*s){ zi(); uint64_t k=0; for(int i=0;i<64;i++) if(s->b[i]) k^=ZOB[i][s->b[i]+6]; if(s->side<0)k^=ZSIDE; k^=ZCAS[s->castle]; k^=ZEP[s->ep<0?64:s->ep]; return k;}
void st_init(St*s){ memset(s,0,sizeof(St)); int back[8]={4,2,3,5,6,3,2,4}; for(int f=0;f<8;f++){ s->b[f]=back[f]; s->b[8+f]=1; s->b[48+f]=-1; s->b[56+f]=-back[f]; } s->side=1; s->castle=15; s->ep=-1; s->half=0; }
static int attacked(const St*s,int sq,int by){ // is sq attacked by side 'by'
  int r=sq>>3,f=sq&7;
  int pr=r-by; // pawn of colour 'by' attacking sq stands one rank behind
  if(pr>=0&&pr<8){ if(f>0&&s->b[pr*8+f-1]==by*1)return 1; if(f<7&&s->b[pr*8+f+1]==by*1)return 1; }
  for(int i=0;i<8;i++){ int rr=r+ND[i][0],ff=f+ND[i][1]; if(rr>=0&&rr<8&&ff>=0&&ff<8&&s->b[rr*8+ff]==by*2)return 1; }
  for(int i=0;i<8;i++){ int rr=r+KD[i][0],ff=f+KD[i][1]; if(rr>=0&&rr<8&&ff>=0&&ff<8&&s->b[rr*8+ff]==by*6)return 1; }
  for(int i=0;i<8;i++){ int dr=KD[i][0],df=KD[i][1]; int rr=r+dr,ff=f+df; int diag=(dr!=0&&df!=0);
    while(rr>=0&&rr<8&&ff>=0&&ff<8){ int p=s->b[rr*8+ff]; if(p){ if(p*by>0){int t=abs(p); if(t==5||(diag&&t==3)||(!diag&&t==4))return 1;} break;} rr+=dr;ff+=df; } }
  return 0; }
static int kingsq(const St*s,int side){ for(int i=0;i<64;i++) if(s->b[i]==side*6) return i; return -1; }
int st_incheck(const St*s){ int k=kingsq(s,s->side); return k>=0&&attacked(s,k,-s->side); }
static void domove(St*s,Mv m){
  int f=MFROM(m),t=MTO(m),pro=MPRO(m),fl=MFLG(m); int p=s->b[f]; int side=s->side; int cap=s->b[t];
  s->b[t]=p; s->b[f]=0;
  if(fl==1){ s->b[t-8*side]=0; }
  if(pro) s->b[t]=side*pro;
  if(fl==2){ if(t>f){ s->b[t-1]=s->b[t+1]; s->b[t+1]=0; } else { s->b[t+1]=s->b[t-2]; s->b[t-2]=0; } }
  s->ep=-1; if(fl==3) s->ep=(f+t)/2;
  if(abs(p)==6){ if(side>0)s->castle&=~3; else s->castle&=~12; }
  if(f==0||t==0)s->castle&=~2; if(f==7||t==7)s->castle&=~1; if(f==56||t==56)s->castle&=~8; if(f==63||t==63)s->castle&=~4;
  if(abs(p)==1||cap) s->half=0; else s->half++;
  s->side=-side; }
static int gen(const St*s,Mv*out,int capsonly){ // pseudo-legal
  int n=0,side=s->side;
  for(int sq=0;sq<64;sq++){ int p=s->b[sq]; if(!p||p*side<0)continue; int t=abs(p); int r=sq>>3,f=sq&7;
    if(t==1){ int dr=side; int nr=r+dr; int prom=(nr==7||nr==0);
      if(nr>=0&&nr<8){
        if(!s->b[nr*8+f]){ if(prom){ if(!capsonly||1){ for(int q=5;q>=2;q--) out[n++]=sq|((nr*8+f)<<6)|(q<<12);} } else if(!capsonly){ out[n++]=sq|((nr*8+f)<<6); if(((side>0&&r==1)||(side<0&&r==6))&&!s->b[(nr+dr)*8+f]) out[n++]=sq|(((nr+dr)*8+f)<<6)|(3<<15); } }
        for(int df=-1;df<=1;df+=2){ int ff=f+df; if(ff<0||ff>7)continue; int to=nr*8+ff; int q=s->b[to];
          if(q*side<0){ if(prom){ for(int pr=5;pr>=2;pr--) out[n++]=sq|(to<<6)|(pr<<12);} else out[n++]=sq|(to<<6); }
          else if(to==s->ep) out[n++]=sq|(to<<6)|(1<<15); } }
    } else if(t==2||t==6){ for(int i=0;i<8;i++){ int rr=r+(t==2?ND[i][0]:KD[i][0]),ff=f+(t==2?ND[i][1]:KD[i][1]); if(rr<0||rr>7||ff<0||ff>7)continue; int to=rr*8+ff; int q=s->b[to]; if(q*side>0)continue; if(capsonly&&!q)continue; out[n++]=sq|(to<<6); }
      if(t==6&&!capsonly){ int home=side>0?4:60; if(sq==home&&!attacked(s,sq,-side)){
        if((s->castle&(side>0?1:4))&&!s->b[home+1]&&!s->b[home+2]&&s->b[home+3]==side*4&&!attacked(s,home+1,-side)&&!attacked(s,home+2,-side)) out[n++]=sq|((home+2)<<6)|(2<<15);
        if((s->castle&(side>0?2:8))&&!s->b[home-1]&&!s->b[home-2]&&!s->b[home-3]&&s->b[home-4]==side*4&&!attacked(s,home-1,-side)&&!attacked(s,home-2,-side)) out[n++]=sq|((home-2)<<6)|(2<<15); } }
    } else { for(int i=0;i<8;i++){ int dr=KD[i][0],df=KD[i][1]; int diag=(dr&&df); if(t==3&&!diag)continue; if(t==4&&diag)continue; int rr=r+dr,ff=f+df;
        while(rr>=0&&rr<8&&ff>=0&&ff<8){ int to=rr*8+ff; int q=s->b[to]; if(q*side>0)break; if(!(capsonly&&!q)) out[n++]=sq|(to<<6); if(q)break; rr+=dr;ff+=df; } } }
  } return n; }
int st_legal(const St*s,Mv*out,int capsonly){ Mv tmp[256]; int n=gen(s,tmp,capsonly); int k=0; for(int i=0;i<n;i++){ St c=*s; domove(&c,tmp[i]); int ks=kingsq(&c,s->side); if(ks>=0&&!attacked(&c,ks,-s->side)) out[k++]=tmp[i]; } return k; }
void st_do(St*s,Mv m){ domove(s,m); }
uint64_t perft(const St*s,int d){ if(d==0)return 1; Mv mv[256]; int n=st_legal(s,mv,0); if(d==1)return n; uint64_t c=0; for(int i=0;i<n;i++){ St x=*s; domove(&x,mv[i]); c+=perft(&x,d-1);} return c; }
void st_fen(St*s,const char*fen){ memset(s,0,sizeof(St)); int r=7,f=0; const char*c=fen; for(;*c&&*c!=' ';c++){ if(*c=='/'){r--;f=0;} else if(*c>='1'&&*c<='8') f+=*c-'0'; else { int sgn=(*c>='a')?-1:1; char l=*c|32; int t=l=='p'?1:l=='n'?2:l=='b'?3:l=='r'?4:l=='q'?5:6; s->b[r*8+f]=sgn*t; f++; } }
  c++; s->side=(*c=='w')?1:-1; c+=2; s->castle=0; for(;*c&&*c!=' ';c++){ if(*c=='K')s->castle|=1; if(*c=='Q')s->castle|=2; if(*c=='k')s->castle|=4; if(*c=='q')s->castle|=8; } c++; s->ep=-1; if(*c!='-'){ s->ep=(c[1]-'1')*8+(c[0]-'a'); } }
// ---------------- evaluation ----------------
#define NF 40
// feature vector from the side-to-move's perspective (white-minus-black, then sign)
static void features(const St*s,float*F){
  for(int i=0;i<NF;i++)F[i]=0;
  int pawnsF[2][8]; memset(pawnsF,0,sizeof pawnsF); int cnt[2][7]; memset(cnt,0,sizeof cnt);
  int kr[2]={0,0},kf[2]={0,0};
  for(int sq=0;sq<64;sq++){ int p=s->b[sq]; if(!p)continue; int c=p>0?0:1; int t=abs(p); int r=sq>>3,f=sq&7; int sg=c?-1:1; int rel=c?7-r:r;
    cnt[c][t]++; if(t==1)pawnsF[c][f]++; if(t==6){kr[c]=rel;kf[c]=f;}
    float cen=3.5f-fmaxf(fabsf(r-3.5f),fabsf(f-3.5f)); // 0..3 centrality
    // F0-4 material P N B R Q
    if(t<=5)F[t-1]+=sg;
    // F5-10 advancement per type (rel rank), F11-16 centrality per type
    F[4+t]+=sg*(rel/7.0f); F[10+t]+=sg*(cen/3.0f);
  }
  // F17-18 bishop pair, rook on (semi)open file, F19 doubled pawns, F20 isolated, F21 passed, F22 king shield, F23 king centre, F24 castled-ish (king on g/c file back rank)
  for(int c=0;c<2;c++){ int sg=c?-1:1; if(cnt[c][3]>=2)F[17]+=sg;
    for(int f=0;f<8;f++){ if(pawnsF[c][f]>1)F[19]-=sg*(pawnsF[c][f]-1);
      if(pawnsF[c][f]&&!(f>0&&pawnsF[c][f-1])&&!(f<7&&pawnsF[c][f+1]))F[20]-=sg; }
  }
  for(int sq=0;sq<64;sq++){ int p=s->b[sq]; if(!p)continue; int c=p>0?0:1; int sg=c?-1:1; int t=abs(p); int r=sq>>3,f=sq&7; int rel=c?7-r:r;
    if(t==4){ int own=pawnsF[c][f],opp=pawnsF[1-c][f]; if(!own&&!opp)F[18]+=sg; else if(!own)F[18]+=0.5f*sg; }
    if(t==1){ int pass=1; for(int ff=f-1;ff<=f+1;ff++){ if(ff<0||ff>7)continue; for(int rr=r+(c?-1:1);rr>=0&&rr<8;rr+=(c?-1:1)) if(s->b[rr*8+ff]==(c?1:-1)){pass=0;break;} if(!pass)break;} if(pass)F[21]+=sg*(rel/6.0f); }
  }
  for(int c=0;c<2;c++){ int sg=c?-1:1; int ksq=-1; for(int sq=0;sq<64;sq++) if(s->b[sq]==(c?-6:6))ksq=sq; if(ksq<0)continue; int r=ksq>>3,f=ksq&7; int rel=c?7-r:r; int sh=0; for(int ff=f-1;ff<=f+1;ff++){ if(ff<0||ff>7)continue; int rr=r+(c?-1:1); if(rr>=0&&rr<8&&s->b[rr*8+ff]==(c?-1:1))sh++; }
    F[22]+=sg*sh/3.0f; float cen=3.5f-fmaxf(fabsf(r-3.5f),fabsf(f-3.5f)); int mat=cnt[1-c][5]*9+cnt[1-c][4]*5+cnt[1-c][3]*3+cnt[1-c][2]*3; float mid=mat>=15?1.0f:0.0f;
    F[23]-=sg*cen/3.0f*mid; F[24]+=sg*((rel==0&&(f==6||f==2))?1.0f:0.0f);
    F[25]+=sg*cen/3.0f*(1.0f-mid); }
  // F26-29 mobility (N,B,R,Q) and F30 total attacked squares near enemy king skipped; F30 tempo-ish pawn count, F31 development (minors off back rank)
  for(int sq=0;sq<64;sq++){ int p=s->b[sq]; if(!p)continue; int c=p>0?0:1; int sg=c?-1:1; int t=abs(p); int r=sq>>3,f=sq&7; int rel=c?7-r:r;
    if(t==2||t==3){ if(rel>0)F[31]+=sg*0.25f;
      if(t==2){ int m=0; for(int i=0;i<8;i++){int rr=r+ND[i][0],ff=f+ND[i][1]; if(rr>=0&&rr<8&&ff>=0&&ff<8&&s->b[rr*8+ff]*p<=0)m++;} F[26]+=sg*m/8.0f; } }
    if(t==3||t==4||t==5){ int m=0; for(int i=0;i<8;i++){ int dr=KD[i][0],df=KD[i][1]; int diag=(dr&&df); if(t==3&&!diag)continue; if(t==4&&diag)continue; int rr=r+dr,ff=f+df; while(rr>=0&&rr<8&&ff>=0&&ff<8){ int q=s->b[rr*8+ff]; if(q*p>0)break; m++; if(q)break; rr+=dr;ff+=df; } }
      F[t==3?27:t==4?28:29]+=sg*m/14.0f; }
    if(t==5&&rel>=2&&cnt[c][2]+cnt[c][3]>0&&rel<7){ /* early queen */ F[32]-=sg*0.5f*(cnt[c][2]+cnt[c][3]==4?1.0f:0.0f); }
  }
  // F33 side-to-move tempo, F34 castling rights, F35 pawn advancement centre pawns (d/e), F36 knights on rim, F37 pawn islands proxy, F38-39 space
  F[33]=1.0f*s->side;
  F[34]=((s->castle&3)!=0)-((s->castle&12)!=0);
  for(int c=0;c<2;c++){ int sg=c?-1:1; for(int sq=0;sq<64;sq++){ int p=s->b[sq]; if(!p||(p>0)!=(c==0))continue; int t=abs(p); int f=sq&7,r=sq>>3; int rel=c?7-r:r;
      if(t==1&&(f==3||f==4))F[35]+=sg*rel/6.0f; if(t==2&&(f==0||f==7))F[36]-=sg; if(t==1&&(f==0||f==7))F[37]+=sg*rel/6.0f; if(t==1&&rel>=4)F[38]+=sg*0.25f; if(t==1&&(f==2||f==5))F[39]+=sg*rel/6.0f; } }
}
static float W0[NF];
static int PHASE=0; void set_phase(int p){PHASE=p;}
static float evalw(const St*s,const float*W,float noise,uint64_t seed){ float F[NF]; features(s,F); float v=0;
  if(!PHASE){ for(int i=0;i<NF;i++)v+=W[i]*F[i]; }
  else { int m=0; for(int i=0;i<64;i++){ int t=abs(s->b[i]); if(t>=2&&t<=5) m+=BASEV[t]; } float ph=1.0f-fminf(1.0f,m/6200.0f); for(int i=0;i<NF;i++) v+=((1-ph)*W[i]+ph*W[NF+i])*F[i]; } // F is white-minus-black; v from white's view
  if(noise>0){ uint64_t k=st_key(s)^seed; k*=0x9E3779B97F4A7C15ULL; k^=k>>29; v+=noise*((int)(k&0xFFFF)-32768)/32768.0f; }
  return s->side>0?v:-v; }
typedef struct { const float*W; float noise; uint64_t seed; long nodes; long maxn; } Ctx;
static float qs(const St*s,Ctx*cx,float a,float b,int qd){ cx->nodes++; float sc=evalw(s,cx->W,cx->noise,cx->seed); if(sc>=b||qd<=0||cx->nodes>cx->maxn)return sc; if(sc>a)a=sc; Mv mv[256]; int n=st_legal(s,mv,1); 
  // order by captured value (MVV)
  int key[256]; for(int i=0;i<n;i++){ key[i]=abs(s->b[MTO(mv[i])])*10-abs(s->b[MFROM(mv[i])]); } for(int i=1;i<n;i++){ int k=key[i];Mv m=mv[i];int j=i-1; while(j>=0&&key[j]<k){key[j+1]=key[j];mv[j+1]=mv[j];j--;} key[j+1]=k;mv[j+1]=m; }
  for(int i=0;i<n;i++){ St c=*s; domove(&c,mv[i]); float v=-qs(&c,cx,-b,-a,qd-1); if(v>=b)return v; if(v>a)a=v; } return a; }
static float ab(const St*s,Ctx*cx,int d,float a,float b,int ply){ cx->nodes++; Mv mv[256]; int n=st_legal(s,mv,0); if(n==0){ return st_incheck(s)?-10000.0f+ply:0.0f; } if(d<=0)return qs(s,cx,a,b,4); if(cx->nodes>cx->maxn) return evalw(s,cx->W,cx->noise,cx->seed);
  int key[256]; for(int i=0;i<n;i++){ key[i]=abs(s->b[MTO(mv[i])])*10-abs(s->b[MFROM(mv[i])])+(MPRO(mv[i])?50:0); } for(int i=1;i<n;i++){ int k=key[i];Mv m=mv[i];int j=i-1; while(j>=0&&key[j]<k){key[j+1]=key[j];mv[j+1]=mv[j];j--;} key[j+1]=k;mv[j+1]=m; }
  float best=-1e9f; for(int i=0;i<n;i++){ St c=*s; domove(&c,mv[i]); float v=-ab(&c,cx,d-1,-b,-a,ply+1); if(v>best)best=v; if(best>a)a=best; if(a>=b)break; } return best; }
Mv st_search(const St*s,const float*W,int depth,float noise,uint64_t seed,long maxn){ Ctx cx={W,noise,seed,0,maxn}; Mv mv[256]; int n=st_legal(s,mv,0); if(n==0)return 0; Mv bm=mv[0]; float best=-1e9f; float a=-1e9f;
  for(int i=0;i<n;i++){ St c=*s; domove(&c,mv[i]); float v=-ab(&c,&cx,depth-1,-1e9f,-a,1); if(v>best){best=v;bm=mv[i];} if(best>a)a=best; } return bm; }
// ---------------- games ----------------
// returns result from white's view: 1, 0, -1. moves written into mv_out (max maxply), nplies returned via *np.
static int play_core(St s,const float*Ww,const float*Wb,int depth,float noise,uint64_t seed,int maxply,long maxn,int*mv_out,int*np,int*caps,int*chk);
int play_game(const float*Ww,const float*Wb,int depth,float noise,uint64_t seed,int maxply,long maxn,int*mv_out,int*np,int*caps,int*chk){ St s; st_init(&s); return play_core(s,Ww,Wb,depth,noise,seed,maxply,maxn,mv_out,np,caps,chk); }
// start from a custom 16-square army (ranks 1-2, a1..h2), mirrored for black; no castling
int play_variant(const signed char*army,const float*Ww,const float*Wb,int depth,float noise,uint64_t seed,int maxply,long maxn,int*mv_out,int*np,int*caps,int*chk){
  St s; memset(&s,0,sizeof s); for(int i=0;i<16;i++){ s.b[i]=army[i]; s.b[63-((i&7)+8*(1-(i>>3)))-0]=0; }
  for(int i=0;i<16;i++){ int f=i&7,r=i>>3; s.b[(7-r)*8+f]=-army[i]; }
  s.side=1; s.castle=0; s.ep=-1; s.half=0; return play_core(s,Ww,Wb,depth,noise,seed,maxply,maxn,mv_out,np,caps,chk); }
static int play_core(St s,const float*Ww,const float*Wb,int depth,float noise,uint64_t seed,int maxply,long maxn,int*mv_out,int*np,int*caps,int*chk){
  uint64_t keys[1024]; int nk=0; keys[nk++]=st_key(&s); int ply=0; int ncap=0,nchk=0;
  while(ply<maxply){ Mv lm[256]; int n=st_legal(&s,lm,0); if(n==0){ *np=ply; *caps=ncap; *chk=nchk; return st_incheck(&s)?(s.side>0?-1:1):0; }
    if(s.half>=100){ break; }
    const float*W=s.side>0?Ww:Wb; Mv m=st_search(&s,W,depth,noise,seed+ply*7919ULL,maxn); if(s.b[MTO(m)]||MFLG(m)==1)ncap++; mv_out[ply++]=m; domove(&s,m); if(st_incheck(&s))nchk++;
    uint64_t k=st_key(&s); int rep=0; for(int i=0;i<nk;i++) if(keys[i]==k)rep++; if(rep>=2){ *np=ply; *caps=ncap; *chk=nchk; return 0; } keys[nk++]=k; }
  *np=ply; *caps=ncap; *chk=nchk; // adjudicate by material
  int mat=0; for(int i=0;i<64;i++){ int p=s.b[i]; if(p) mat+=(p>0?1:-1)*BASEV[abs(p)]; }
  if(mat>=300)return 1; if(mat<=-300)return -1; return 0; }
int nfeat(void){return NF;}
void st_features(const St*s,float*F){ features(s,F); }
