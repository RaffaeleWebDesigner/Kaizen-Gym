import type { Exercise } from '../db';
import { guideFor } from '../lib/exerciseGuide';
import { motionFor } from '../lib/motion';
import MotionFigure from './MotionFigure';

/**
 * "Come si fa": figura animata del movimento in grande, poi muscoli e trucchi.
 * Il testo è quello salvato sull'esercizio, altrimenti quello della guida.
 */
export default function ExerciseGuide({ ex, open = false }: { ex: (Pick<Exercise, 'muscles' | 'howTo' | 'tips'> & { name?: string }) | undefined; open?: boolean }) {
  const g = ex?.name ? guideFor(ex.name) : undefined;
  const motion = motionFor(g?.key);
  const howTo = ex?.howTo || g?.howTo;
  const tips = ex?.tips?.length ? ex.tips : g?.tips ?? [];
  const muscles = ex?.muscles || g?.muscles;
  if (!howTo && !motion) return null;
  return (
    <details className="mb-3 bg-surface2 rounded-xl px-3 py-2 text-sm" open={open}>
      <summary className="cursor-pointer min-h-[36px] flex items-center gap-2 font-semibold text-accent"><span aria-hidden>▶</span> Come si fa</summary>
      {motion && <MotionFigure motion={motion} label={ex?.name} className="mb-2 max-w-sm mx-auto" />}
      {muscles && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {muscles.split(',').map((m) => <span key={m} className="text-[11px] px-2 py-0.5 rounded-full bg-accent/10 text-accent">{m.trim()}</span>)}
        </div>
      )}
      {howTo && <p className="mb-2 leading-relaxed">{howTo}</p>}
      {tips.length > 0 && (
        <ul className="space-y-1.5 pb-1">
          {tips.map((t, i) => <li key={i} className="flex gap-2"><span className="text-accent">›</span><span>{t}</span></li>)}
        </ul>
      )}
    </details>
  );
}
