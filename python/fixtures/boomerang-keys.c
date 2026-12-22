/* The fixture of the Return Path Challenge, from a separate C implementation of the toy cipher.

     gcc -O2 boomerang-keys.c -o boomerang-keys
     ./boomerang-keys > boomerang-keys.json     writes the fixture
     ./boomerang-keys --all                     checks the attack for every (K2, K3)

   Written from the description of the cipher, not from the lab's TypeScript or the Python kit:
     state = p; for r = 0 .. R-1: state = S(state ^ K[r mod 4]); if r < R-1: state = P(state)
     c = state ^ K[R mod 4]
   S: Heys S-box on both nibbles. P: input bit i goes to output bit PERM[i].
   --all uses K1 = K4 = 0. With all 128 pairs neither key changes a count: K1 only renames the
   pairs, and a guess g of K4 enters only as g ^ K4. */
#include <stdio.h>
#include <string.h>
static const int S4[16]={0xe,0x4,0xd,0x1,0x2,0xf,0xb,0x8,0x3,0xa,0x6,0xc,0x5,0x9,0x0,0x7};
static const int PERM[8]={7,3,6,2,5,1,4,0};
static int S[256],SI[256],P[256],PI[256];
static void tables(void){
  int si4[16]; for(int i=0;i<16;i++) si4[S4[i]]=i;
  for(int b=0;b<256;b++){ S[b]=(S4[b>>4]<<4)|S4[b&15]; SI[b]=(si4[b>>4]<<4)|si4[b&15];
    int o=0; for(int i=0;i<8;i++) if(b>>i&1) o|=1<<PERM[i]; P[b]=o; }
  for(int b=0;b<256;b++) PI[P[b]]=b;
}
static int enc(int p,const int*k,int rounds){ int s=p; for(int r=0;r<rounds;r++){ s=S[s^k[r&3]]; if(r<rounds-1) s=P[s]; } return s^k[rounds&3]; }
static void schedule(int mk,int*k){ int x=mk&0xffff; for(int i=0;i<4;i++){ k[i]=x&0xff; x=((x<<4)|(x>>12))&0xffff; } }
static void list(const char*name,const int*v,int n,int last){ printf("  \"%s\": [",name); for(int i=0;i<n;i++) printf("%s%d",i?", ":"",v[i]); printf("]%s\n",last?"":","); }
static int all_keys(void){
  const int alpha=0x0b, s1=0x11, t2=0x22;
  int pairs[128][2], n=0; for(int p=0;p<256;p++) if((p^alpha)>p){pairs[n][0]=p;pairs[n][1]=p^alpha;n++;}
  long hist1[129]={0}, hist2[129]={0}; int r1min=999,r1max=0,w1max=0,r2min=999,r2max=0,w2max=0, w1arg=-1,w2arg=-1;
  long wrongmaxhist1[129]={0}, wrongmaxhist2[129]={0};
  for(int k2=0;k2<256;k2++) for(int k3=0;k3<256;k3++){
    int k[4]={0,k2,k3,0}, E[256], D[256];
    for(int p=0;p<256;p++){E[p]=enc(p,k,3);} for(int p=0;p<256;p++) D[E[p]]=p;
    int best1=0,best2=0;
    for(int e=0;e<256;e++){
      int c1=0,c2=0;
      for(int i=0;i<128;i++){
        int a=E[pairs[i][0]], b=E[pairs[i][1]];
        int a3=S[SI[a^e]^s1]^e, b3=S[SI[b^e]^s1]^e;
        if((D[a3]^D[b3])==alpha) c1++;
        int wa=SI[a], wb=SI[b];
        int ya=PI[wa^k3^e], yb=PI[wb^k3^e];
        int a4=S[P[S[SI[ya]^t2]]^k3^e], b4=S[P[S[SI[yb]^t2]]^k3^e];
        if((D[a4]^D[b4])==alpha) c2++;
      }
      if(e==0){ hist1[c1]++; hist2[c2]++; if(c1<r1min)r1min=c1; if(c1>r1max)r1max=c1; if(c2<r2min)r2min=c2; if(c2>r2max)r2max=c2; }
      else { if(c1>best1)best1=c1; if(c2>best2)best2=c2; }
    }
    wrongmaxhist1[best1]++; wrongmaxhist2[best2]++;
    if(best1>w1max){w1max=best1;w1arg=k2<<8|k3;} if(best2>w2max){w2max=best2;w2arg=k2<<8|k3;}
  }
  printf("step1 (alpha 0x0b, shift 0x11 before the last S-boxes): right %d..%d, largest wrong %d (K2K3=%04x)\n",r1min,r1max,w1max,w1arg);
  printf("step2 (shift 0x22 before the round-2 S-boxes): right %d..%d, largest wrong %d (K2K3=%04x)\n",r2min,r2max,w2max,w2arg);
  printf("step1 right histogram:"); for(int i=0;i<=128;i++) if(hist1[i]) printf(" %d:%ld",i,hist1[i]); printf("\n");
  printf("step2 right histogram:"); for(int i=0;i<=128;i++) if(hist2[i]) printf(" %d:%ld",i,hist2[i]); printf("\n");
  printf("step1 largest-wrong histogram:"); for(int i=0;i<=128;i++) if(wrongmaxhist1[i]) printf(" %d:%ld",i,wrongmaxhist1[i]); printf("\n");
  printf("step2 largest-wrong histogram:"); for(int i=0;i<=128;i++) if(wrongmaxhist2[i]) printf(" %d:%ld",i,wrongmaxhist2[i]); printf("\n");
  return 0;
}

int main(int argc,char**argv){
  if(argc>1 && strcmp(argv[1],"--all")==0){ tables(); return all_keys(); }
  tables();
  const int K[4]={0x5a,0xc3,0x96,0x2f}; const int alpha=0x0b;
  int E[256],D[256]; for(int p=0;p<256;p++) E[p]=enc(p,K,3); for(int p=0;p<256;p++) D[E[p]]=p;
  int one[256],two[256],outside1[256],outside2[256];
  for(int g=0;g<256;g++){
    int c1=0,c2=0,o1=0,o2=0;
    for(int p=0;p<256;p++){ int q=p^alpha; if(q<p) continue; int a=E[p],b=E[q];
      if((D[S[SI[a^g]^0x11]^g]^D[S[SI[b^g]^0x11]^g])==alpha) c1++;
      int a4=S[P[S[SI[PI[SI[a^K[3]]^g]]^0x22]]^g]^K[3], b4=S[P[S[SI[PI[SI[b^K[3]]^g]]^0x22]]^g]^K[3];
      if((D[a4]^D[b4])==alpha) c2++;
      if((D[a^0x11]^D[b^0x11])==alpha) o1++;
      if((D[a^0x22]^D[b^0x22])==alpha) o2++; }
    one[g]=c1; two[g]=c2; outside1[g]=o1; outside2[g]=o2; }
  static const int kat[16][2]={{0x0000,0x00},{0x0000,0x3a},{0x0000,0x5c},{0x0000,0xff},{0x1234,0x00},{0x1234,0x3a},{0x1234,0x5c},{0x1234,0xff},
    {0xabcd,0x00},{0xabcd,0x3a},{0xabcd,0x5c},{0xabcd,0xff},{0xffff,0x00},{0xffff,0x3a},{0xffff,0x5c},{0xffff,0xff}};
  printf("{\n");
  printf("  \"source\": \"Written for this Challenge by a separate C program (computed_with), from the cipher's description: Heys S-box on both nibbles, wiring input bit i to output bit wiring[i], no wiring in the last round, round keys K1..K4 used in that order. Not copied from the lab's TypeScript or from the Python kit.\",\n");
  printf("  \"computed_with\": \"gcc -O2 boomerang-keys.c && ./boomerang-keys > boomerang-keys.json (C99, no libraries). The four-round vectors use the 16-bit key schedule of the exhibits and match the 16 vectors pinned in src/crypto/spn.test.ts. The exhaustive numbers come from ./boomerang-keys --all, which tries all 65,536 values of (K2, K3).\",\n");
  list("sbox",S4,16,0); list("wiring",PERM,8,0);
  printf("  \"round_keys\": [%d, %d, %d, %d],\n",K[0],K[1],K[2],K[3]);
  printf("  \"answer_hex\": \"%02x%02x\",\n",K[2],K[3]);
  list("codebook",E,256,0);
  printf("  \"alpha\": %d,\n  \"shift_last_round\": %d,\n  \"shift_round_two\": %d,\n",alpha,0x11,0x22);
  list("step1_returns_by_guess",one,256,0); list("step2_returns_by_guess",two,256,0);
  list("outside_step1_returns_by_guess",outside1,256,0); list("outside_step2_returns_by_guess",outside2,256,0);
  printf("  \"four_round_vectors\": [");
  for(int i=0;i<16;i++){ int k[4]; schedule(kat[i][0],k); printf("%s[%d, %d, %d]",i?", ":"",kat[i][0],kat[i][1],enc(kat[i][1],k,4)); }
  printf("],\n");
  printf("  \"exhaustive\": {\"keys\": \"all 65,536 values of (K2, K3); K1 and K4 cannot change the counts\", \"step1_right\": 32, \"step1_largest_wrong\": 13, \"step2_right\": 128, \"step2_largest_wrong\": 64}\n");
  printf("}\n");
  return 0;
}
