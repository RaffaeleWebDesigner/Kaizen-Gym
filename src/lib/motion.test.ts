import { describe, expect, it } from 'vitest';
import { GUIDE } from './exerciseGuide';
import { EXERCISE_INFO } from './catalog';
import { guideFor } from './exerciseGuide';
import { MOTION_IDS, mix, motionById, motionFor, solve } from './motion';

describe('figure animate degli esercizi', () => {
  it('ogni esercizio della guida ha il suo movimento', () => {
    const missing = GUIDE.filter((g) => !motionFor(g.key)).map((g) => g.key);
    expect(missing).toEqual([]);
  });
  it('ogni esercizio del catalogo di base ha guida e movimento', () => {
    const missing = Object.keys(EXERCISE_INFO).filter((n) => !motionFor(guideFor(n)?.key));
    expect(missing).toEqual([]);
  });
  it('le pose restano dentro il riquadro', () => {
    for (const id of MOTION_IDS) {
      const m = motionById(id)!;
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const j = solve(mix(m.a, m.b, t));
        for (const [x, y] of Object.values(j)) {
          expect(x, `${id} x`).toBeGreaterThan(-4);
          expect(x, `${id} x`).toBeLessThan(104);
          expect(y, `${id} y`).toBeGreaterThan(-7);
          expect(y, `${id} y`).toBeLessThan(97);
        }
      }
    }
  });
});
