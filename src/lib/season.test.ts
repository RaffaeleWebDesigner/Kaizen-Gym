import { describe, expect, it } from 'vitest';
import type { DayMark, Exercise, ExerciseLog, Session, SessionKind, Template } from '../db';
import { DEFAULT_SETTINGS } from './settings';
import { keyLifts, missedDays, pendingRecovery, seasonStartOf, seasonSummary, seasonWeek, type SeasonCtx } from './season';

const base = { type: 'reps', unit: 'kg', bodyweight: false, isBarbell: false, barWeight: null, perHand: false, increment: 1, stackStep: null, restSec: 90, cues: [], substituteIds: [] } as const;
const ex = (id: number, name: string, p: Partial<Exercise> = {}): Exercise => ({ ...base, id, name, group: 'gambe', ...p } as Exercise);
const panca = ex(1, 'Panca piana con bilanciere', { group: 'spinta', isBarbell: true, barWeight: 10 });
const bulgaro = ex(2, 'Split squat bulgaro con manubri', { perHand: true, pattern: 'gamba-singola' });
const rdl = ex(3, 'Rematore con manubrio', { group: 'tirata' });
const nordic = ex(4, 'Nordic curl', { bodyweight: true, increment: 0 });
const cop = ex(5, 'Copenhagen plank', { group: 'core', type: 'time', bodyweight: true });
const exercises = [panca, bulgaro, rdl, nordic, cop];

function log(e: Exercise, load: number, reps: number[], rir = 2): ExerciseLog {
  return {
    uid: Math.random().toString(), exerciseId: e.id!, name: e.name, group: e.group, type: e.type, unit: e.unit, bodyweight: e.bodyweight, isBarbell: e.isBarbell,
    barWeight: e.barWeight, perHand: e.perHand, increment: e.increment, stackStep: null, repMin: 6, repMax: 10, restSec: 90, cues: [],
    sets: reps.map((r) => ({ reps: r, load, done: true })), rir, pain: false, stopped: false, notes: '', target: null,
  };
}
let sid = 1;
const ses = (date: string, kind: SessionKind, logs: ExerciseLog[] = []): Session => ({ id: sid++, date, kind, status: 'done', startedAt: null, endedAt: null, durationMin: null, feeling: null, notes: '', exercises: logs });

const START = '2026-11-30'; // lunedì
const settings = { ...DEFAULT_SETTINGS, gymDays: [0, 1, 6], season: { start: START } };
const templates = [{ id: 1, code: 'A', name: 'A', rows: [1, 2, 3].map((exerciseId) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12, startLoad: 0, restSec: 90 })) }] as unknown as Template[];
const ctx = (sessions: Session[], today: string, marks: DayMark[] = [], extra = {}): SeasonCtx => ({ sessions, marks, exercises, settings: { ...settings, ...extra }, today, templates });

describe('stagione', () => {
  it('parte dal lunedì della settimana del primo giorno nell\'app', () => {
    expect(seasonStartOf({ ...DEFAULT_SETTINGS, startDate: '2026-12-02', season: null })).toBe('2026-11-30');
    expect(seasonStartOf({ ...DEFAULT_SETTINGS, startDate: '2026-12-02', season: { start: '2026-12-07' } })).toBe('2026-12-07');
    expect(seasonWeek(START, '2026-12-13')).toBe(2);
  });

  it('punti: seduta 10, minima 5', () => {
    const s = seasonSummary(ctx([ses('2026-11-30', 'A'), ses('2026-12-01', 'MIN')], '2026-12-02'), START);
    expect(s.points).toBe(15);
    expect(s.trophy.name).toBe('Maglia della stagione');
  });

  it('esercizi chiave: spinta, gambe, tirata dai modelli', () => {
    expect(keyLifts({ exercises, templates }).map((k) => k.label)).toEqual(['Panca piana con bilanciere', 'Split squat bulgaro con manubri', 'Rematore con manubrio']);
  });

  it('medaglie ogni 5% di massimale stimato', () => {
    // partenza: 30 kg + bilanciere 10 × 8 RIR 2 → 40 × (1 + 10/30) = 53,3
    const first = ses('2026-11-30', 'A', [log(panca, 30, [8, 8, 8])]);
    const later = ses('2026-12-21', 'A', [log(panca, 33, [8, 8, 8])]); // 43 × 1,333 = 57,3 → +7,5%: bronzo
    const s = seasonSummary(ctx([first, later], '2026-12-22'), START);
    const m = s.medals.find((x) => x.key === '1')!;
    expect(m.tier).toBe(1);
    expect(m.tierDates).toEqual(['2026-12-21']);
    expect(m.next).toContain('Argento');
  });

  it('boss 1: settimana 4 migliore della settimana 1 su 2 esercizi su 3', () => {
    const w1 = ses('2026-11-30', 'A', [log(panca, 30, [8, 8, 8]), log(bulgaro, 6, [8, 8, 8]), log(rdl, 10, [8, 8, 8])]);
    const w4 = ses('2026-12-21', 'A', [log(panca, 30, [10, 9, 9]), log(bulgaro, 6, [10, 9, 8]), log(rdl, 10, [8, 8, 8])]);
    const s = seasonSummary(ctx([w1, w4], '2026-12-22'), START);
    const b = s.bosses[0];
    expect(b.status).toBe('beaten');
    expect(b.beatenOn).toBe('2026-12-21');
    expect(s.bosses[1].status).toBe('future');
    const notYet = seasonSummary(ctx([w1], '2026-12-22'), START);
    expect(notYet.bosses[0].status).toBe('open');
    expect(seasonSummary(ctx([w1], '2027-01-04'), START).bosses[0].status).toBe('missed');
  });

  it('mai due volte: ritorno lampo entro 48 ore e doppio salto', () => {
    // lun 30 saltato, mer 2 seduta → recupero. dom 6 e lun 7 saltati → due di fila
    const sessions = [ses('2026-12-02', 'A'), ses('2026-12-01', 'B')];
    const m = missedDays(ctx(sessions, '2026-12-09'), START);
    expect(m.map((x) => x.date)).toEqual(['2026-11-30', '2026-12-06', '2026-12-07', '2026-12-08']);
    expect(m[0].recoveredOn).toBe('2026-12-01');
    expect(m[2].double).toBe(true);
    const p = pendingRecovery(ctx(sessions, '2026-12-09'), START);
    expect(p).toEqual({ date: '2026-12-08', until: '2026-12-10' });
  });

  it('un giorno di palestra non è saltato se la settimana ha già le sue sedute', () => {
    const sessions = [ses('2026-11-30', 'A'), ses('2026-12-01', 'B'), ses('2026-12-05', 'C')];
    expect(missedDays(ctx(sessions, '2026-12-07'), START)).toEqual([]);
  });

  it('la malattia non è un giorno saltato', () => {
    const marks: DayMark[] = [{ id: 1, date: '2026-11-30', type: 'sick' }];
    expect(missedDays(ctx([ses('2026-12-01', 'B')], '2026-12-02', marks), START)).toEqual([]);
  });

  it('missioni: settimana piena, mattoni, puntuale, mai due volte', () => {
    const sessions: Session[] = [];
    for (let w = 0; w < 4; w++) {
      const mon = new Date(2026, 10, 30 + w * 7);
      const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const day = (n: number) => iso(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + n));
      sessions.push(ses(day(0), 'A', [log(panca, 30 + w, [8, 8])]), ses(day(1), 'B'), ses(day(6), 'C'));
    }
    const s = seasonSummary(ctx(sessions, '2026-12-28'), START);
    const byKey = Object.fromEntries(s.missions.map((m) => [m.key, m]));
    expect(byKey.piena.done).toBe(true);
    expect(byKey.piena.doneOn).toBe('2026-12-27');
    expect(byKey.mattoni.current).toBe(12);
    expect(byKey.puntuale.done).toBe(true); // 12 sedute nei giorni scelti (lun, mar, dom)
    expect(byKey.avanti.current).toBe(3); // record di panca nelle settimane 2, 3, 4
    expect(byKey.maiduevolte.done).toBe(false);
    expect(byKey.maiduevolte.current).toBe(4);
  });
});
