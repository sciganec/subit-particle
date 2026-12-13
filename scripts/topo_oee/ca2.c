#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* як ca.c, але зберігає знімки стану кожні 'every' кроків */
int run(int n,int T,int every,uint64_t seed,double dens,int B,int Sv,int*nb,uint8_t*snap){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint8_t*a=calloc(n,1),*b=calloc(n,1); for(int i=0;i<n;i++) a[i]=ur()<dens; int ns=0;
  for(int t=1;t<=T;t++){
    for(int i=0;i<n;i++){ int k=0; for(int m=0;m<8;m++) k+=a[nb[i*8+m]]; b[i]= a[i]? ((Sv>>k)&1) : ((B>>k)&1); }
    uint8_t*tm=a;a=b;b=tm;
    if(t%every==0){ for(int i=0;i<n;i++) snap[(size_t)ns*n+i]=a[i]; ns++; } }
  free(a);free(b); return ns; }
