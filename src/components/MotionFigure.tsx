import { useEffect, useRef, useState } from 'react';
import { LEN, mix, motionFor, solve, type Joints, type Motion, type Prop } from '../lib/motion';
import { guideFor } from '../lib/exerciseGuide';

type Pt = [number, number];
const BODY = '#c6ff00';
const FAR = '#5f7a12';
const GEAR = '#8a8f98';

/** Da vista di lato a vista di fronte: il lato "vicino" va a destra, quello lontano è specchiato a sinistra. */
function frontify(j: Joints): { near: Joints; far: Joints; shoulders: [Pt, Pt]; hips: [Pt, Pt] } {
  const cx = j.P[0];
  const SW = 8;
  const HW = 4.5;
  const shift = (p: Pt, dx: number): Pt => [p[0] + dx, p[1]];
  const mirror = (p: Pt): Pt => [2 * cx - p[0], p[1]];
  // braccia e gambe partono dalle spalle e dalle anche, non dal centro
  const near: Joints = { ...j, S: shift(j.S, SW), E: shift(j.E, SW), W: shift(j.W, SW), K: shift(j.K, HW), A: shift(j.A, HW), T: shift(j.T, HW) };
  const far: Joints = {
    ...j,
    S: mirror(shift(j.S, SW)), E: mirror(shift(j.E2, SW)), W: mirror(shift(j.W2, SW)),
    K: mirror(shift(j.K2, HW)), A: mirror(shift(j.A2, HW)), T: mirror(shift(j.T2, HW)),
  };
  return { near, far, shoulders: [far.S, near.S], hips: [mirror(shift(j.P, HW)), shift(j.P, HW)] };
}

function seg(a: Pt, b: Pt, color: string, w: number, key: string) {
  return <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={w} strokeLinecap="round" />;
}

function limbs(j: Pick<Joints, 'S' | 'E' | 'W' | 'P' | 'K' | 'A' | 'T'>, color: string, tag: string, legFrom?: Pt) {
  return [
    seg(legFrom ?? j.P, j.K, color, 5, `${tag}t`), seg(j.K, j.A, color, 4.5, `${tag}s`), seg(j.A, j.T, color, 3.5, `${tag}f`),
    seg(j.S, j.E, color, 4.2, `${tag}u`), seg(j.E, j.W, color, 3.8, `${tag}a`),
  ];
}

function propEl(p: Prop, j: Joints, front: { near: Joints; far: Joints } | null, i: number) {
  const at = (name: 'W' | 'W2' | 'S' | 'P' | 'A' | 'K' | 'T'): Pt => {
    if (front) {
      if (name === 'W2') return front.far.W;
      if (name === 'W' || name === 'A' || name === 'K' || name === 'T' || name === 'S') return front.near[name];
    }
    return j[name === 'W2' ? 'W2' : name];
  };
  switch (p.kind) {
    case 'floor':
      return <line key={i} x1={2} y1={89.5} x2={98} y2={89.5} stroke="#2a2a2a" strokeWidth={1.5} />;
    case 'bench':
      return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={GEAR} strokeWidth={3.5} strokeLinecap="round" opacity={0.7} />;
    case 'pullbar':
      return <line key={i} x1={p.x - 18} y1={p.y} x2={p.x + 18} y2={p.y} stroke={GEAR} strokeWidth={2.5} strokeLinecap="round" />;
    case 'bar': {
      const c = at(p.at);
      if (front) {
        const l = front.far.W;
        return (
          <g key={i}>
            <line x1={l[0] - 12} y1={l[1]} x2={c[0] + 12} y2={c[1]} stroke={GEAR} strokeWidth={1.6} />
            <rect x={l[0] - 12} y={l[1] - 6} width={3} height={12} rx={1} fill={GEAR} />
            <rect x={c[0] + 9} y={c[1] - 6} width={3} height={12} rx={1} fill={GEAR} />
          </g>
        );
      }
      const y = p.at === 'S' ? c[1] - 1.5 : p.at === 'P' ? c[1] - 4 : c[1];
      return (
        <g key={i}>
          <circle cx={c[0]} cy={y} r={7} fill="none" stroke={GEAR} strokeWidth={2.4} />
          <circle cx={c[0]} cy={y} r={1.6} fill={GEAR} />
        </g>
      );
    }
    case 'db': {
      const c = at(p.at);
      return (
        <g key={i}>
          <line x1={c[0] - 4} y1={c[1]} x2={c[0] + 4} y2={c[1]} stroke={GEAR} strokeWidth={1.6} />
          <rect x={c[0] - 5.5} y={c[1] - 3} width={2.6} height={6} rx={1} fill={GEAR} />
          <rect x={c[0] + 2.9} y={c[1] - 3} width={2.6} height={6} rx={1} fill={GEAR} />
        </g>
      );
    }
    case 'cable': {
      const c = at(p.at);
      return (
        <g key={i}>
          <circle cx={p.from[0]} cy={p.from[1]} r={2} fill={GEAR} />
          <line x1={p.from[0]} y1={p.from[1]} x2={c[0]} y2={c[1]} stroke={GEAR} strokeWidth={0.9} strokeDasharray="2 1.5" />
        </g>
      );
    }
    case 'pad': {
      const c = at(p.at);
      return <circle key={i} cx={c[0]} cy={c[1]} r={p.r ?? 3} fill={GEAR} opacity={0.8} />;
    }
    case 'plate': {
      const c = at('T');
      const a = j.A;
      const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
      const nx = -Math.sin(ang) * 0 + Math.cos(ang + Math.PI / 2);
      const ny = Math.sin(ang + Math.PI / 2);
      const m: Pt = [(a[0] + c[0]) / 2 + Math.cos(ang) * 1.5, (a[1] + c[1]) / 2 + Math.sin(ang) * 1.5];
      return <line key={i} x1={m[0] - nx * 9} y1={m[1] - ny * 9} x2={m[0] + nx * 9} y2={m[1] + ny * 9} stroke={GEAR} strokeWidth={3} strokeLinecap="round" />;
    }
  }
}

/** Disegna la figura in una posa (t tra 0 e 1). */
export function Figure({ motion, t }: { motion: Motion; t: number }) {
  const pose = mix(motion.a, motion.b, t);
  const j = solve(pose);
  const props = motion.props ?? [];
  if (motion.view === 'front') {
    const fr = frontify(j);
    const head: Pt = [j.P[0], j.N[1] - LEN.neck - LEN.head + 1 - (pose.sh ?? 0) * 0.2];
    return (
      <g>
        {props.filter((p) => p.kind === 'floor' || p.kind === 'bench' || p.kind === 'pullbar' || p.kind === 'cable').map((p, i) => propEl(p, j, fr, i))}
        {limbs(fr.far, BODY, 'l', fr.hips[0])}
        {limbs(fr.near, BODY, 'r', fr.hips[1])}
        <path d={`M${fr.shoulders[0][0]} ${fr.shoulders[0][1]} L${fr.shoulders[1][0]} ${fr.shoulders[1][1]} L${fr.hips[1][0]} ${fr.hips[1][1]} L${fr.hips[0][0]} ${fr.hips[0][1]} Z`} fill={BODY} stroke={BODY} strokeWidth={4} strokeLinejoin="round" />
        <circle cx={head[0]} cy={head[1]} r={LEN.head} fill={BODY} />
        {props.filter((p) => p.kind === 'db' || p.kind === 'bar' || p.kind === 'pad' || p.kind === 'plate').map((p, i) => propEl(p, j, fr, 100 + i))}
      </g>
    );
  }
  const far = { S: j.S, E: j.E2, W: j.W2, P: j.P, K: j.K2, A: j.A2, T: j.T2 };
  return (
    <g>
      {props.filter((p) => p.kind === 'floor' || p.kind === 'bench' || p.kind === 'pullbar' || p.kind === 'cable').map((p, i) => propEl(p, j, null, i))}
      {limbs(far, FAR, 'f')}
      {seg(j.P, j.N, BODY, 7, 'torso')}
      <circle cx={j.H[0]} cy={j.H[1]} r={LEN.head} fill={BODY} />
      {limbs(j, BODY, 'n')}
      {props.filter((p) => p.kind === 'db' || p.kind === 'bar' || p.kind === 'pad' || p.kind === 'plate').map((p, i) => propEl(p, j, null, 100 + i))}
    </g>
  );
}

const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2;

/** Ciclo: partenza → fine (con pausa) → ritorno. */
export function phase(motion: Motion, sec: number): number {
  const period = motion.period ?? 2.6;
  const hold = motion.hold ?? 0.08;
  const x = (sec % period) / period;
  const move = (1 - 2 * hold) / 2;
  if (x < move) return ease(x / move);
  if (x < move + hold) return 1;
  if (x < 2 * move + hold) return 1 - ease((x - move - hold) / move);
  return 0;
}

/** Figura animata dell'esercizio. Tocca per fermarla. Con "riduci movimento" parte ferma. */
export default function MotionFigure({ motion, label, className = '' }: { motion: Motion; label?: string; className?: string }) {
  const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [paused, setPaused] = useState(reduce);
  const [t, setT] = useState(reduce ? 1 : 0);
  const start = useRef<number | null>(null);
  const offset = useRef(0);
  useEffect(() => {
    if (paused) return;
    let raf = 0;
    const tick = (now: number) => {
      if (start.current === null) start.current = now - offset.current * 1000;
      const sec = (now - start.current) / 1000;
      offset.current = sec;
      setT(phase(motion, sec));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      start.current = null;
    };
  }, [paused, motion]);
  return (
    <button
      type="button"
      onClick={() => setPaused((p) => !p)}
      aria-label={`${label ?? 'Esercizio'}: ${paused ? 'riprendi' : 'ferma'} animazione`}
      className={`relative block w-full rounded-xl overflow-hidden bg-[#0f0f0f] border border-line ${className}`}
    >
      <svg viewBox="0 -7 100 101" className="w-full h-auto block" role="img" aria-hidden>
        <Figure motion={motion} t={t} />
      </svg>
      {paused && <span className="absolute right-2 top-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/60 text-muted">❚❚</span>}
    </button>
  );
}

/** Miniatura ferma dell'esercizio (posa a metà movimento), per elenchi e schede. */
export function FigureThumb({ name, className = '' }: { name: string | undefined; className?: string }) {
  const m = name ? motionFor(guideFor(name)?.key) : null;
  if (!m) return <span className={`grid place-items-center rounded-lg bg-surface2 text-muted text-xs ${className}`} aria-hidden>•</span>;
  return (
    <svg viewBox="0 -7 100 101" className={`rounded-lg bg-[#0f0f0f] ${className}`} aria-hidden>
      <Figure motion={m} t={0.85} />
    </svg>
  );
}
