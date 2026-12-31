// E1: час до першого повтору (μ+λ) з точністю до спільного зсуву фаз. Протокол: PROTOCOL_E1.md.
// Аргументи: правило n насіння ліміт [dump T]; правило = "T:<64 символи -0+>" або "H:r,moore,thr,back,dir".
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
static int n, N, K, table[3][64], mode = 'c', tabled, R, moore, thr, back, dir = 1, nbn, *nbi;
static const int BK[50] = {0,1,2,2,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3};
static void step(const uint8_t *s, uint8_t *o) {
  for (int k = 0; k < K; k++) {
    const uint8_t *a = s + k * N, *g = s + ((k + 2) % 3 % K) * N;
    for (int i = 0; i < N; i++) {
      int q = a[i], ah = (q + dir + 4) & 3, bh = (q - dir + 4) & 3, f = 0, b = 0, d;
      const int *x = nbi + i * nbn;
      for (int j = 0; j < nbn; j++) { int v = a[x[j]]; f += v == ah; b += v == bh; }
      if (tabled) { // звʼязок: c кільцевий, h ієрархія WHO→WHERE→WHEN, i осі незалежні
        int c = mode == 'i' || (mode == 'h' && k == 0) ? 0 : (g[i] - q) & 3;
        d = table[k][c * 16 + BK[f] * 4 + BK[b]]; }
      else d = f >= thr ? dir : (back > 0 && b >= back ? -dir : 0);
      o[k * N + i] = (q + d + 4) & 3;
    }
  }
}
static void canon(uint8_t *s) { int c = s[0]; if (c) for (int i = 0; i < K * N; i++) s[i] = (s[i] - c) & 3; }
static void next(uint8_t *s, uint8_t *tmp) { step(s, tmp); canon(tmp); memcpy(s, tmp, K * N); }
static uint64_t rs;
static unsigned rnd(void) { rs += 0x9e3779b97f4a7c15ULL; uint64_t z = rs; z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL; z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL; return z ^ (z >> 31); }
int main(int argc, char **argv) {
  const char *rule = argv[1];
  n = atoi(argv[2]); N = n * n;
  uint64_t seed = strtoull(argv[3], 0, 10), cap = strtoull(argv[4], 0, 10);
  if (rule[0] == 'T' || rule[0] == 'M') { // T:<64> одна таблиця, M:<c|h|i>:<192> по таблиці на вісь
    tabled = 1; K = 3; R = 1; moore = 1; if (rule[0] == 'M') mode = rule[2];
    for (int k = 0; k < 3; k++) for (int i = 0; i < 64; i++) { char ch = rule[rule[0] == 'M' ? 4 + k * 64 + i : 2 + i]; table[k][i] = ch == '-' ? -1 : ch == '+' ? 1 : 0; } }
  else { K = 1; sscanf(rule + 2, "%d,%d,%d,%d,%d", &R, &moore, &thr, &back, &dir); }
  if (argc > 6 && !strcmp(argv[argc - 2], "axes")) K = atoi(argv[argc - 1]); // лише перші K осей (замикання в ієрархії)
  nbi = malloc(sizeof(int) * N * 49);
  for (int dy = -R; dy <= R; dy++) for (int dx = -R; dx <= R; dx++) if ((dx || dy) && (moore || abs(dx) + abs(dy) <= R)) nbn++;
  for (int i = 0; i < N; i++) { int j = 0, x = i % n, y = i / n;
    for (int dy = -R; dy <= R; dy++) for (int dx = -R; dx <= R; dx++) if ((dx || dy) && (moore || abs(dx) + abs(dy) <= R))
      nbi[i * nbn + j++] = ((y + dy + n) % n) * n + (x + dx + n) % n; }
  uint8_t *x0 = malloc(K * N), *tort = malloc(K * N), *hare = malloc(K * N), *tmp = malloc(K * N);
  if (argc > 6 && !strcmp(argv[5], "dump")) { // перевірка паритету: стан зі stdin, T кроків без нормування
    if (fread(x0, 1, K * N, stdin) != (size_t)(K * N)) return 1;
    for (int t = atoi(argv[6]); t > 0; t--) { step(x0, tmp); memcpy(x0, tmp, K * N); }
    fwrite(x0, 1, K * N, stdout); return 0;
  }
  rs = seed * 1000003ULL + n;
  for (int i = 0; i < K * N; i++) x0[i] = rnd() & 3;
  canon(x0);
  uint64_t power = 1, lam = 1, steps = 1;
  memcpy(tort, x0, K * N); memcpy(hare, x0, K * N); next(hare, tmp);
  while (memcmp(tort, hare, K * N)) {
    if (power == lam) { memcpy(tort, hare, K * N); power *= 2; lam = 0; }
    next(hare, tmp); lam++;
    if (++steps > cap) { puts("censored"); return 0; }
  }
  uint64_t mu = 0;
  memcpy(tort, x0, K * N); memcpy(hare, x0, K * N);
  for (uint64_t i = 0; i < lam; i++) next(hare, tmp);
  while (memcmp(tort, hare, K * N)) { next(tort, tmp); next(hare, tmp); mu++; }
  // частка клітин, що відрізняються від фону, на одному кроці всередині циклу
  step(tort, tmp); int h[4] = {0}; for (int i = 0; i < K * N; i++) h[(tmp[i] - tort[i]) & 3]++;
  int m = 0; for (int d = 1; d < 4; d++) if (h[d] > h[m]) m = d;
  printf("%llu %llu %.4f\n", (unsigned long long)mu, (unsigned long long)lam, 1.0 - (double)h[m] / (K * N));
  return 0;
}
