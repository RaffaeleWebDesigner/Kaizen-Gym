/**
 * Figure animate degli esercizi, disegnate dall'app (nessuna foto di terzi).
 * Ogni movimento è fatto di due pose (partenza e fine) descritte con gli angoli dei segmenti del corpo:
 * l'animazione passa da una all'altra interpolando gli angoli, così braccia e gambe si muovono come articolazioni vere.
 *
 * Angoli in gradi, come in SVG: 0 = verso destra, 90 = verso il basso, -90 = verso l'alto.
 * Vista di lato: la figura guarda a destra. Vista di fronte ("front"): braccia e gambe sono specchiate.
 */

export const LEN = { torso: 26, neck: 4, head: 5.5, upper: 14, fore: 13, thigh: 20, shin: 20, foot: 6 };

export interface Pose {
  /** bacino fisso */
  p?: [number, number];
  /** caviglia della gamba vicina appoggiata qui (il resto si calcola) */
  foot?: [number, number];
  /** mano della braccio vicino appoggiata qui (es. appeso alla sbarra) */
  hand?: [number, number];
  /** ginocchio vicino appoggiato qui (es. Nordic) */
  knee?: [number, number];
  t: number; // busto: dal bacino alle spalle
  k: number; // coscia vicina
  s: number; // tibia vicina
  u: number; // braccio vicino
  f: number; // avambraccio vicino
  k2?: number;
  s2?: number;
  u2?: number;
  f2?: number;
  /** piede: angolo (0 = in piano, verso destra) */
  fo?: number;
  fo2?: number;
  /** spalle sollevate (scrollate) */
  sh?: number;
  /** gambe accorciate (cosce viste di fronte, da seduto) */
  ls?: number;
}

type Pt = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: Pt, l: number, ang: number): Pt => [a[0] + l * Math.cos(rad(ang)), a[1] + l * Math.sin(rad(ang))];

export interface Joints {
  P: Pt; N: Pt; H: Pt; S: Pt;
  E: Pt; W: Pt; K: Pt; A: Pt; T: Pt;
  E2: Pt; W2: Pt; K2: Pt; A2: Pt; T2: Pt;
}

/** Calcola le articolazioni di una posa (vista di lato). */
export function solve(q: Pose): Joints {
  const ls = q.ls ?? 1;
  const legVec = (k: number, s: number): Pt => {
    const a = add([0, 0], LEN.thigh * ls, k);
    return add(a, LEN.shin, s);
  };
  const armVec = (u: number, f: number): Pt => add(add([0, 0], LEN.upper, u), LEN.fore, f);
  let P: Pt;
  if (q.p) P = q.p;
  else if (q.foot) {
    const v = legVec(q.k, q.s);
    P = [q.foot[0] - v[0], q.foot[1] - v[1]];
  } else if (q.knee) {
    const v = add([0, 0], LEN.thigh, q.k);
    P = [q.knee[0] - v[0], q.knee[1] - v[1]];
  } else if (q.hand) {
    const tor = add([0, 0], LEN.torso, q.t);
    const arm = armVec(q.u, q.f);
    P = [q.hand[0] - tor[0] - arm[0], q.hand[1] - tor[1] + (q.sh ?? 0) - arm[1]];
  } else P = [50, 50];
  const N = add(P, LEN.torso, q.t);
  const H = add(N, LEN.neck + LEN.head, q.t);
  const S: Pt = [N[0], N[1] - (q.sh ?? 0)];
  const E = add(S, LEN.upper, q.u);
  const W = add(E, LEN.fore, q.f);
  const K = add(P, LEN.thigh * ls, q.k);
  const A = add(K, LEN.shin, q.s);
  const T = add(A, LEN.foot, q.fo ?? 0);
  const E2 = add(S, LEN.upper, q.u2 ?? q.u);
  const W2 = add(E2, LEN.fore, q.f2 ?? q.f);
  const K2 = add(P, LEN.thigh * ls, q.k2 ?? q.k);
  const A2 = add(K2, LEN.shin, q.s2 ?? q.s);
  const T2 = add(A2, LEN.foot, q.fo2 ?? q.fo ?? 0);
  return { P, N, H, S, E, W, K, A, T, E2, W2, K2, A2, T2 };
}

/** Angolo intermedio lungo la strada più corta. */
function lerpAng(a: number, b: number, t: number): number {
  let d = ((b - a + 540) % 360) - 180;
  if (Math.abs(d) === 180) d = b - a; // ambiguo: segue il verso scritto
  return a + d * t;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPt = (a: Pt | undefined, b: Pt | undefined, t: number): Pt | undefined => (a && b ? [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] : a ?? b);

const ANG = ['t', 'k', 's', 'u', 'f', 'k2', 's2', 'u2', 'f2', 'fo', 'fo2'] as const;
export function mix(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = { ...a, p: lerpPt(a.p, b.p, t), foot: lerpPt(a.foot, b.foot, t), hand: lerpPt(a.hand, b.hand, t), knee: lerpPt(a.knee, b.knee, t), sh: lerp(a.sh ?? 0, b.sh ?? 0, t) };
  for (const k of ANG) {
    const va = a[k] ?? (k.endsWith('2') ? a[k.slice(0, -1) as 'k'] : k.startsWith('fo') ? 0 : undefined);
    const vb = b[k] ?? (k.endsWith('2') ? b[k.slice(0, -1) as 'k'] : k.startsWith('fo') ? 0 : undefined);
    if (va === undefined || vb === undefined) continue;
    (out as unknown as Record<string, number>)[k] = lerpAng(va, vb, t);
  }
  return out;
}

/** Attrezzi disegnati attorno alla figura. */
export type Prop =
  | { kind: 'bar'; at: 'W' | 'S' | 'P' } // bilanciere visto di lato (disco)
  | { kind: 'db'; at: 'W' | 'W2' } // manubrio
  | { kind: 'bench'; x1: number; y1: number; x2: number; y2: number } // panca (segmento)
  | { kind: 'floor' }
  | { kind: 'pullbar'; x: number; y: number } // sbarra fissa
  | { kind: 'cable'; from: Pt; at: 'W' | 'A' } // cavo dalla puleggia alla mano
  | { kind: 'pad'; at: 'A' | 'K'; r?: number } // rullo della macchina
  | { kind: 'plate'; at: 'T' }; // pedana della leg press

export interface Motion {
  view: 'side' | 'front';
  a: Pose;
  b: Pose;
  props?: Prop[];
  /** secondi per un'andata e ritorno */
  period?: number;
  /** pausa (frazione) in fondo al movimento */
  hold?: number;
}

const STAND = { t: -90, k: 90, s: 90, u: 90, f: 90 };
const G = 88; // pavimento
const FLOOR: Prop = { kind: 'floor' };

// ---------- movimenti ----------
const M: Record<string, Motion> = {
  // squat
  squat_bil: {
    view: 'side', props: [FLOOR, { kind: 'bar', at: 'S' }],
    a: { foot: [52, G], ...STAND, u: 150, f: -35 },
    b: { foot: [52, G], t: -52, k: 8, s: 116, u: 160, f: -20 },
  },
  goblet: {
    view: 'side', props: [FLOOR, { kind: 'db', at: 'W' }],
    a: { foot: [52, G], ...STAND, u: 100, f: -70 },
    b: { foot: [52, G], t: -62, k: 8, s: 116, u: 118, f: -55 },
  },
  squat_corpo: {
    view: 'side', props: [FLOOR],
    a: { foot: [52, G], ...STAND, u: 70, f: 70 },
    b: { foot: [52, G], t: -58, k: 6, s: 116, u: 0, f: 0 },
  },
  legpress: {
    view: 'side', props: [{ kind: 'bench', x1: 18, y1: 40, x2: 42, y2: 66 }, { kind: 'plate', at: 'T' }],
    a: { p: [42, 64], t: -132, k: -28, s: -28, u: 60, f: 20, fo: -118 },
    b: { p: [42, 64], t: -132, k: -78, s: 10, u: 60, f: 20, fo: -100 },
  },
  // cerniera
  stacco: {
    view: 'side', props: [FLOOR, { kind: 'bar', at: 'W' }],
    a: { foot: [50, G - 2], t: -28, k: 12, s: 100, u: 96, f: 96 },
    b: { foot: [50, G - 2], ...STAND },
    hold: 0.15,
  },
  rdl_bar: {
    view: 'side', props: [FLOOR, { kind: 'bar', at: 'W' }],
    a: { foot: [52, G - 2], ...STAND },
    b: { foot: [52, G - 2], t: -12, k: 102, s: 84, u: 90, f: 90 },
  },
  rdl_db: {
    view: 'side', props: [FLOOR, { kind: 'db', at: 'W' }],
    a: { foot: [52, G], ...STAND },
    b: { foot: [52, G], t: -12, k: 102, s: 84, u: 90, f: 90 },
  },
  pullthrough: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [8, 84], at: 'W' }],
    a: { foot: [56, G], t: -15, k: 104, s: 84, u: 105, f: 120 },
    b: { foot: [56, G], ...STAND, u: 95, f: 95 },
  },
  hipthrust: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 14, y1: 64, x2: 30, y2: 64 }, { kind: 'bar', at: 'P' }],
    a: { foot: [72, G], t: -150, k: -15, s: 100, u: 40, f: 10, fo: 0 },
    b: { foot: [72, G], t: -178, k: -2, s: 92, u: 30, f: 0, fo: 0 },
    hold: 0.2,
  },
  ponte: {
    view: 'side', props: [FLOOR],
    a: { foot: [70, G], t: 178, k: -30, s: 110, u: 175, f: 178 },
    b: { foot: [70, G], t: 160, k: -12, s: 100, u: 168, f: 178 },
    hold: 0.2,
  },
  // una gamba
  affondi_db: {
    view: 'side', props: [FLOOR, { kind: 'db', at: 'W' }],
    a: { foot: [60, G], t: -90, k: 78, s: 96, k2: 112, s2: 112, u: 90, f: 90, fo2: 30 },
    b: { foot: [60, G], t: -86, k: 8, s: 96, k2: 98, s2: 172, u: 90, f: 90, fo2: 40 },
  },
  affondi_corpo: {
    view: 'side', props: [FLOOR],
    a: { foot: [60, G], t: -90, k: 78, s: 96, k2: 112, s2: 112, u: 120, f: -20, fo2: 30 },
    b: { foot: [60, G], t: -86, k: 8, s: 96, k2: 98, s2: 172, u: 120, f: -20, fo2: 40 },
  },
  bulgaro: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 4, y1: 68, x2: 24, y2: 68 }, { kind: 'db', at: 'W' }],
    a: { foot: [60, G], t: -88, k: 84, s: 96, k2: 118, s2: 150, u: 90, f: 90, fo2: 180 },
    b: { foot: [60, G], t: -76, k: 12, s: 98, k2: 92, s2: 168, u: 90, f: 90, fo2: 180 },
  },
  step: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 52, y1: 79, x2: 82, y2: 79 }, { kind: 'db', at: 'W' }],
    a: { foot: [62, 78], t: -82, k: -5, s: 100, k2: 125, s2: 100, u: 90, f: 90 },
    b: { foot: [62, 78], ...STAND, k2: 60, s2: 100, u: 90, f: 90 },
  },
  // macchine gambe
  legext: {
    view: 'side', props: [{ kind: 'bench', x1: 22, y1: 62, x2: 46, y2: 62 }, { kind: 'pad', at: 'A' }],
    a: { p: [42, 60], t: -100, k: 0, s: 95, u: 70, f: 40 },
    b: { p: [42, 60], t: -100, k: 0, s: 5, u: 70, f: 40 },
    hold: 0.15,
  },
  legcurl: {
    view: 'side', props: [{ kind: 'bench', x1: 22, y1: 62, x2: 46, y2: 62 }, { kind: 'pad', at: 'A' }],
    a: { p: [42, 60], t: -100, k: 0, s: 5, u: 70, f: 40 },
    b: { p: [42, 60], t: -100, k: 0, s: 105, u: 70, f: 40 },
  },
  calf: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 50, y1: 86, x2: 64, y2: 86 }],
    a: { foot: [52, 87], ...STAND, fo: 15 },
    b: { foot: [52, 79], ...STAND, fo: 60 },
    hold: 0.2,
  },
  squat_jump: {
    view: 'side', props: [FLOOR],
    a: { foot: [52, G], t: -60, k: 10, s: 115, u: 140, f: 140 },
    b: { foot: [52, G - 4], ...STAND, u: -40, f: -40, fo: 50 },
    period: 1.6,
  },
  skater: {
    view: 'front', props: [FLOOR],
    a: { foot: [30, G], t: -80, k: 95, s: 95, k2: 60, s2: 120, u: 150, f: 150, u2: 40, f2: 40 },
    b: { foot: [70, G], t: -100, k: 85, s: 85, k2: 120, s2: 60, u: 40, f: 40, u2: 150, f2: 150 },
    period: 1.8,
  },
  nordic: {
    view: 'side', props: [FLOOR],
    a: { knee: [30, 84], t: -90, k: 90, s: 180, u: 90, f: 70, fo: 180 },
    b: { knee: [30, 84], t: -28, k: 158, s: 180, u: 30, f: 30, fo: 180 },
    period: 4,
  },
  // petto
  panca_bar: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 18, y1: 66, x2: 60, y2: 66 }, { kind: 'bar', at: 'W' }],
    a: { p: [55, 63], t: 180, k: 30, s: 100, u: -90, f: -90 },
    b: { p: [55, 63], t: 180, k: 30, s: 100, u: 75, f: -95 },
  },
  panca_db: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 18, y1: 66, x2: 60, y2: 66 }, { kind: 'db', at: 'W' }],
    a: { p: [55, 63], t: 180, k: 30, s: 100, u: -90, f: -90 },
    b: { p: [55, 63], t: 180, k: 30, s: 100, u: 70, f: -100 },
  },
  panca_incl_db: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 30, y1: 44, x2: 54, y2: 66 }, { kind: 'db', at: 'W' }],
    a: { p: [54, 63], t: -138, k: 15, s: 100, u: -65, f: -65 },
    b: { p: [54, 63], t: -138, k: 15, s: 100, u: 95, f: -80 },
  },
  panca_incl_bar: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 30, y1: 44, x2: 54, y2: 66 }, { kind: 'bar', at: 'W' }],
    a: { p: [54, 63], t: -138, k: 15, s: 100, u: -65, f: -65 },
    b: { p: [54, 63], t: -138, k: 15, s: 100, u: 95, f: -80 },
  },
  chest: {
    view: 'side', props: [{ kind: 'bench', x1: 30, y1: 34, x2: 36, y2: 64 }],
    a: { p: [40, 62], t: -96, k: 0, s: 95, u: 175, f: 0 },
    b: { p: [40, 62], t: -96, k: 0, s: 95, u: 0, f: 0 },
  },
  croci: {
    view: 'front', props: [],
    a: { p: [50, 58], t: -90, k: 100, s: 90, ls: 0.35, u: -5, f: -15 },
    b: { p: [50, 58], t: -90, k: 100, s: 90, ls: 0.35, u: 60, f: 180 },
  },
  push: {
    view: 'side', props: [FLOOR],
    a: { foot: [8, G], t: -24, k: 156, s: 156, u: 90, f: 90, fo: -60 },
    b: { foot: [8, G], t: -12, k: 168, s: 168, u: 150, f: 45, fo: -60 },
  },
  pike: {
    view: 'side', props: [FLOOR],
    a: { foot: [30, G], t: 40, k: 118, s: 118, u: 92, f: 92, fo: -40 },
    b: { foot: [30, G], t: 50, k: 118, s: 118, u: 150, f: 80, fo: -40 },
  },
  dip: {
    view: 'side', props: [{ kind: 'pullbar', x: 52, y: 52 }],
    a: { hand: [52, 52], t: -88, k: 100, s: 130, u: 90, f: 90 },
    b: { hand: [52, 52], t: -75, k: 100, s: 130, u: 160, f: 70 },
  },
  dip_sedia: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 18, y1: 62, x2: 36, y2: 62 }],
    a: { hand: [34, 61], t: -88, k: 0, s: 90, u: 90, f: 90 },
    b: { hand: [34, 61], t: -84, k: 15, s: 85, u: 150, f: 60 },
  },
  pullover: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 18, y1: 66, x2: 60, y2: 66 }, { kind: 'db', at: 'W' }],
    a: { p: [55, 63], t: 180, k: 30, s: 100, u: -85, f: -95 },
    b: { p: [55, 63], t: 180, k: 30, s: 100, u: -165, f: -175 },
  },
  // schiena
  lat: {
    view: 'front', props: [{ kind: 'pullbar', x: 50, y: 10 }],
    a: { p: [50, 62], t: -90, k: 100, s: 90, ls: 0.35, u: -70, f: -80 },
    b: { p: [50, 62], t: -90, k: 100, s: 90, ls: 0.35, u: 25, f: -82 },
  },
  trazioni: {
    view: 'front', props: [{ kind: 'pullbar', x: 50, y: 12 }],
    a: { hand: [64, 12], t: -90, k: 90, s: 135, ls: 0.8, u: -75, f: -82 },
    b: { hand: [64, 12], t: -90, k: 90, s: 135, ls: 0.8, u: 20, f: -84 },
  },
  rematore: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 46, y1: 62, x2: 76, y2: 62 }, { kind: 'db', at: 'W' }],
    a: { foot: [36, G], t: -12, k: 85, s: 95, u: 90, f: 90, k2: 20, s2: 90 },
    b: { foot: [36, G], t: -12, k: 85, s: 95, u: 160, f: 85, k2: 20, s2: 90 },
  },
  rem_bil: {
    view: 'side', props: [FLOOR, { kind: 'bar', at: 'W' }],
    a: { foot: [52, G - 2], t: -30, k: 100, s: 80, u: 90, f: 90 },
    b: { foot: [52, G - 2], t: -30, k: 100, s: 80, u: 155, f: 75 },
  },
  rem_incl: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 34, y1: 62, x2: 58, y2: 44 }, { kind: 'db', at: 'W' }],
    a: { foot: [26, G], t: -38, k: 60, s: 110, u: 90, f: 90 },
    b: { foot: [26, G], t: -38, k: 60, s: 110, u: 165, f: 80 },
  },
  pulley: {
    view: 'side', props: [{ kind: 'bench', x1: 26, y1: 72, x2: 46, y2: 72 }, { kind: 'cable', from: [92, 70], at: 'W' }],
    a: { p: [40, 70], t: -80, k: -5, s: 5, u: 15, f: 5, fo: -90 },
    b: { p: [40, 70], t: -95, k: -5, s: 5, u: 150, f: 0, fo: -90 },
  },
  rem_inverso: {
    view: 'side', props: [FLOOR, { kind: 'pullbar', x: 36, y: 52 }],
    a: { hand: [36, 52], t: 165, k: -15, s: -15, u: -80, f: -90, fo: -90 },
    b: { hand: [36, 52], t: 172, k: -8, s: -8, u: 40, f: -60, fo: -90 },
  },
  straight_pd: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [92, 8], at: 'W' }],
    a: { foot: [46, G], t: -70, k: 95, s: 85, u: -35, f: -35 },
    b: { foot: [46, G], t: -70, k: 95, s: 85, u: 85, f: 85 },
  },
  face: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [92, 18], at: 'W' }],
    a: { foot: [44, G], ...STAND, u: -8, f: -8 },
    b: { foot: [44, G], ...STAND, u: -175, f: -10 },
    hold: 0.15,
  },
  shrug: {
    view: 'front', props: [FLOOR, { kind: 'db', at: 'W' }, { kind: 'db', at: 'W2' }],
    a: { foot: [58, G], ...STAND, u: 90, f: 90, sh: 0 },
    b: { foot: [58, G], ...STAND, u: 90, f: 90, sh: 5 },
    hold: 0.2,
  },
  // spalle
  press: {
    view: 'front', props: [FLOOR, { kind: 'db', at: 'W' }, { kind: 'db', at: 'W2' }],
    a: { foot: [58, G], ...STAND, u: 10, f: -88 },
    b: { foot: [58, G], ...STAND, u: -72, f: -86 },
  },
  press_seduto: {
    view: 'front', props: [{ kind: 'db', at: 'W' }, { kind: 'db', at: 'W2' }],
    a: { p: [50, 60], t: -90, k: 100, s: 90, ls: 0.35, u: 10, f: -88 },
    b: { p: [50, 60], t: -90, k: 100, s: 90, ls: 0.35, u: -72, f: -86 },
  },
  military: {
    view: 'side', props: [FLOOR, { kind: 'bar', at: 'W' }],
    a: { foot: [52, G], ...STAND, u: 115, f: -75 },
    b: { foot: [52, G], ...STAND, u: -88, f: -90 },
  },
  alzate: {
    view: 'front', props: [FLOOR, { kind: 'db', at: 'W' }, { kind: 'db', at: 'W2' }],
    a: { foot: [58, G], ...STAND, u: 82, f: 86 },
    b: { foot: [58, G], ...STAND, u: -4, f: 2 },
  },
  alzate_post: {
    view: 'front', props: [FLOOR, { kind: 'db', at: 'W' }, { kind: 'db', at: 'W2' }],
    a: { foot: [58, G], t: -90, k: 85, s: 95, u: 95, f: 95 },
    b: { foot: [58, G], t: -90, k: 85, s: 95, u: -15, f: -10 },
  },
  // braccia
  curl: {
    view: 'side', props: [FLOOR, { kind: 'db', at: 'W' }],
    a: { foot: [52, G], ...STAND, u: 92, f: 88 },
    b: { foot: [52, G], ...STAND, u: 85, f: -72 },
  },
  curl_bar: {
    view: 'side', props: [FLOOR, { kind: 'bar', at: 'W' }],
    a: { foot: [52, G], ...STAND, u: 92, f: 88 },
    b: { foot: [52, G], ...STAND, u: 85, f: -72 },
  },
  curl_cavo: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [70, 86], at: 'W' }],
    a: { foot: [46, G], ...STAND, u: 92, f: 80 },
    b: { foot: [46, G], ...STAND, u: 85, f: -72 },
  },
  pushdown: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [72, 6], at: 'W' }],
    a: { foot: [48, G], t: -84, k: 92, s: 88, u: 98, f: -20 },
    b: { foot: [48, G], t: -84, k: 92, s: 88, u: 96, f: 88 },
  },
  french_ez: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 18, y1: 66, x2: 60, y2: 66 }, { kind: 'bar', at: 'W' }],
    a: { p: [55, 63], t: 180, k: 30, s: 100, u: -100, f: -95 },
    b: { p: [55, 63], t: 180, k: 30, s: 100, u: -105, f: 160 },
  },
  french_cavo: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [6, 82], at: 'W' }],
    a: { foot: [58, G], t: -78, k: 100, s: 80, k2: 70, s2: 105, u: -78, f: 165 },
    b: { foot: [58, G], t: -78, k: 100, s: 80, k2: 70, s2: 105, u: -72, f: -68 },
  },
  // addome
  plank: {
    view: 'side', props: [FLOOR],
    a: { foot: [10, G], t: -6, k: 174, s: 174, u: 90, f: 0, fo: -60 },
    b: { foot: [10, G], t: -8, k: 172, s: 172, u: 90, f: 0, fo: -60 },
    period: 3,
  },
  plank_lat: {
    view: 'side', props: [FLOOR],
    a: { foot: [10, G], t: -6, k: 174, s: 174, u: 90, f: 0, u2: -90, f2: -90, fo: -60 },
    b: { foot: [10, G], t: -12, k: 168, s: 168, u: 90, f: 0, u2: -90, f2: -90, fo: -60 },
    period: 3,
  },
  copenhagen: {
    view: 'side', props: [FLOOR, { kind: 'bench', x1: 10, y1: 66, x2: 30, y2: 66 }],
    a: { foot: [24, 65], t: -4, k: 176, s: 176, u: 90, f: 0, k2: 150, s2: 150, fo: -60 },
    b: { foot: [24, 65], t: -10, k: 172, s: 172, u: 90, f: 0, k2: 172, s2: 172, fo: -60 },
    period: 3,
  },
  knee: {
    view: 'side', props: [{ kind: 'pullbar', x: 50, y: 8 }],
    a: { hand: [50, 8], t: 92, k: 90, s: 90, u: -90, f: -90 },
    b: { hand: [50, 8], t: 96, k: -5, s: 90, u: -90, f: -90 },
  },
  leg_raise: {
    view: 'side', props: [{ kind: 'pullbar', x: 50, y: 8 }],
    a: { hand: [50, 8], t: 92, k: 90, s: 90, u: -90, f: -90 },
    b: { hand: [50, 8], t: 98, k: -8, s: -8, u: -90, f: -90 },
  },
  crunch_cavo: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [70, 4], at: 'W' }],
    a: { knee: [44, 86], t: -84, k: 90, s: 180, u: -60, f: 110, fo: 180 },
    b: { knee: [44, 86], t: -20, k: 90, s: 180, u: 40, f: 160, fo: 180 },
  },
  pallof: {
    view: 'side', props: [FLOOR, { kind: 'cable', from: [92, 56], at: 'W' }],
    a: { knee: [44, 86], t: -90, k: 90, s: 180, u: 95, f: -10, fo: 180 },
    b: { knee: [44, 86], t: -90, k: 90, s: 180, u: 0, f: 0, fo: 180 },
    hold: 0.3,
  },
  deadbug: {
    view: 'side', props: [FLOOR],
    a: { p: [52, 84], t: 180, k: -90, s: 0, u: -90, f: -90, k2: -90, s2: 0, u2: -90, f2: -90 },
    b: { p: [52, 84], t: 180, k: -5, s: 0, u: -180, f: -180, k2: -90, s2: 0, u2: -90, f2: -90 },
  },
  superman: {
    view: 'side', props: [FLOOR],
    a: { p: [52, 84], t: 180, k: 0, s: 0, u: 180, f: 180, fo: 90 },
    b: { p: [52, 83], t: -168, k: -8, s: -8, u: -165, f: -165, fo: 90 },
    hold: 0.3,
  },
};

/** Esercizio della guida → movimento. */
const BY_KEY: Record<string, string> = {
  panca: 'panca_bar', panca_stretta: 'panca_bar', panca_man: 'panca_incl_db', panca_piana_man: 'panca_db', panca_incl_bil: 'panca_incl_bar',
  chest: 'chest', croci_mac: 'croci', croci_man: 'croci', dip: 'dip', dip_sedia: 'dip_sedia', push: 'push', push_stretti: 'push', pike: 'pike',
  pullover: 'pullover', lat: 'lat', trazioni: 'trazioni', chin: 'trazioni', rematore: 'rematore', rem_incl: 'rem_incl', rem_bil: 'rem_bil',
  pulley: 'pulley', straight_pd: 'straight_pd', face: 'face', stacco: 'stacco', shrug: 'shrug', shoulder: 'press_seduto', lento: 'press',
  military: 'military', alzate: 'alzate', alzate_cavo: 'alzate', alzate_post: 'alzate_post', curl: 'curl_bar', curl_man: 'curl',
  curl_incl: 'curl', hammer: 'curl', curl_cavo: 'curl_cavo', french_cavo: 'french_cavo', french_ez: 'french_ez', pushdown: 'pushdown',
  goblet: 'goblet', bulgaro: 'bulgaro', split: 'affondi_db', affondi: 'affondi_db', affondi_corpo: 'affondi_corpo', step: 'step',
  legext: 'legext', legcurl: 'legcurl', rdl: 'rdl_db', rdl_bil: 'rdl_bar', hipthrust: 'hipthrust', ponte: 'ponte', pullthrough: 'pullthrough',
  calf: 'calf', calf_due: 'calf', squat_jump: 'squat_jump', skater: 'skater', nordic: 'nordic', copenhagen: 'copenhagen', plank: 'plank',
  plank_lat: 'plank_lat', knee: 'knee', leg_raise: 'leg_raise', crunch_cavo: 'crunch_cavo', pallof: 'pallof', deadbug: 'deadbug',
  superman: 'superman', squat_bil: 'squat_bil', legpress: 'legpress', squat_corpo: 'squat_corpo', rem_inverso: 'rem_inverso',
};

export function motionFor(key: string | undefined): Motion | null {
  if (!key) return null;
  const id = BY_KEY[key];
  return id ? M[id] ?? null : null;
}

export const MOTION_IDS = Object.keys(M);
export const motionById = (id: string): Motion | undefined => M[id];
export const MOTION_KEYS = Object.keys(BY_KEY);
