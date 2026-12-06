// SUBIT-HOPF v0.2 helpers: Gray code <-> (w,p,t) in Z4^3, embedding E, Hopf projection H.
// Presentation/diagnostics only; does not alter particle physics.

export interface WPT { w: number; p: number; t: number; }
export interface S3 { z1r: number; z1i: number; z2r: number; z2i: number; }
export interface S2 { x: number; y: number; z: number; }

const GRAY_TO_Z4: Record<string, number> = { "00": 0, "10": 1, "11": 2, "01": 3 };
const Z4_TO_GRAY: string[] = ["00", "10", "11", "01"];

export function codeToBits(code: number): string {
  const c = ((code % 64) + 64) % 64;
  return c.toString(2).padStart(6, "0");
}

export function bitsToWPT(bits: string): WPT {
  if (bits.length !== 6) throw new Error("Expected 6-bit string");
  return {
    w: GRAY_TO_Z4[bits.slice(0, 2)],
    p: GRAY_TO_Z4[bits.slice(2, 4)],
    t: GRAY_TO_Z4[bits.slice(4, 6)],
  };
}

export function wptToBits(s: WPT): string {
  return Z4_TO_GRAY[s.w] + Z4_TO_GRAY[s.p] + Z4_TO_GRAY[s.t];
}

export function codeToWPT(code: number): WPT {
  return bitsToWPT(codeToBits(code));
}

export function wptToCode(s: WPT): number {
  return parseInt(wptToBits(s), 2);
}

export function baseClass(s: WPT): { w: number; d: number } {
  return { w: s.w, d: ((s.t - s.p) % 4 + 4) % 4 };
}

export function fiberPhase(s: WPT): number {
  return s.p % 4;
}

export function embedV02(s: WPT): S3 {
  const eta = ((2 * s.w + 1) * Math.PI) / 16.0;
  const xi1 = (s.p * Math.PI) / 2.0;
  const xi2 = (s.t * Math.PI) / 2.0;
  return {
    z1r: Math.cos(eta) * Math.cos(xi1),
    z1i: Math.cos(eta) * Math.sin(xi1),
    z2r: Math.sin(eta) * Math.cos(xi2),
    z2i: Math.sin(eta) * Math.sin(xi2),
  };
}

export function hopfProject(pt: S3): S2 {
  const prodR = pt.z1r * pt.z2r + pt.z1i * pt.z2i;
  const prodI = pt.z1r * pt.z2i - pt.z1i * pt.z2r;
  const z1sq = pt.z1r * pt.z1r + pt.z1i * pt.z1i;
  const z2sq = pt.z2r * pt.z2r + pt.z2i * pt.z2i;
  return { x: 2 * prodR, y: 2 * prodI, z: z1sq - z2sq };
}

export function hopfAnalytic(s: WPT): S2 {
  const eta = ((2 * s.w + 1) * Math.PI) / 16.0;
  const diff = (Math.PI * (s.t - s.p)) / 2.0;
  return {
    x: Math.sin(2 * eta) * Math.cos(diff),
    y: Math.sin(2 * eta) * Math.sin(diff),
    z: Math.cos(2 * eta),
  };
}

export type Perm = [number, number, number];
export const PERMUTATIONS: { name: string; perm: Perm }[] = [
  { name: "id", perm: [0, 1, 2] },
  { name: "swap(p,t)", perm: [0, 2, 1] },
  { name: "swap(w,p)", perm: [1, 0, 2] },
  { name: "swap(w,t)", perm: [2, 1, 0] },
  { name: "cycle(w->p->t)", perm: [1, 2, 0] },
  { name: "cycle(w->t->p)", perm: [2, 0, 1] },
];

function applyPerm(s: WPT, perm: Perm): WPT {
  const arr = [s.w, s.p, s.t];
  return { w: arr[perm[0]], p: arr[perm[1]], t: arr[perm[2]] };
}

export function axisPermutationAudit(): { name: string; preserves: boolean }[] {
  // The Z4 gauge direction is (0, 1, 1). A coordinate permutation preserves
  // the fiber symmetry exactly when it leaves this direction unchanged.
  const gauge: WPT = { w: 0, p: 1, t: 1 };
  return PERMUTATIONS.map(({ name, perm }) => {
    const moved = applyPerm(gauge, perm);
    return { name, preserves: moved.w === 0 && moved.p === 1 && moved.t === 1 };
  });
}

export function hopfDiagnostics(codes: number[]): {
  baseCounts: number[];
  fiberCounts: number[];
  Hfull: number;
  Hbase: number;
  Hfiber: number;
} {
  const baseCounts = new Array(16).fill(0);
  const fiberCounts = new Array(4).fill(0);
  const codeCounts = new Array(64).fill(0);
  for (const c of codes) {
    const code = ((Math.trunc(c) % 64) + 64) % 64;
    const s = codeToWPT(code);
    const bc = baseClass(s);
    const idx = bc.w * 4 + bc.d;
    baseCounts[idx]++;
    fiberCounts[fiberPhase(s)]++;
    codeCounts[code]++;
  }
  const entropy = (counts: number[]) => {
    if (!codes.length) return 0;
    return counts.reduce((h, n) => {
      if (!n) return h;
      const p = n / codes.length;
      return h - p * Math.log2(p);
    }, 0);
  };
  const Hfull = entropy(codeCounts);
  const Hbase = entropy(baseCounts);
  // Since phase plus base uniquely determine the full code, this difference
  // is the conditional entropy of fiber phase given the observable base.
  const Hfiber = Hfull - Hbase;
  return { baseCounts, fiberCounts, Hfull, Hbase, Hfiber };
}
