import type { DayMark, Exercise, ExerciseLog, Session, Template } from '../db';
import { addDays, dayName, diffDays, fmtDate, mondayOf, weekdayMon } from './dates';
import { infoOf, type Pattern } from './catalog';
import { estimate1RM } from './rank';
import { fmtNum, totalKg } from './units';
import type { AppSettings } from './settings';

/**
 * La stagione: 12 settimane del tuo programma giocate come un campionato, contro i nemici della costanza.
 * Tutto è calcolato dai dati già registrati (sedute, giorni segnati, test del salto):
 * niente tabelle nuove, così la sincronizzazione resta com'è e i dati vecchi non si toccano.
 */

export const SEASON_WEEKS = 12;
/** Medaglie: ogni 5% di massimale stimato in più (o +2 ripetizioni per gli esercizi a corpo libero). */
export const MEDAL_PCT = 0.05;
export const MEDAL_REPS = 2;
/** Giorni di palestra se nei promemoria non ce ne sono: lunedì, mercoledì, venerdì. */
export const PLAN_DAYS = [0, 2, 4];
export const RECOVERY_HOURS = 48;

export const POINTS = {
  session: 10,
  minima: 5,
  recovery: 5,
  mission: 50,
  medal: [20, 30, 50] as const, // bronzo, argento, oro (si sommano)
  boss: 100,
};

export const TROPHIES = [
  { min: 900, name: 'Coppa d’oro', icon: '🏆', color: '#ffd23f' },
  { min: 650, name: 'Coppa d’argento', icon: '🏆', color: '#d6dde3' },
  { min: 400, name: 'Coppa di bronzo', icon: '🏆', color: '#d39a52' },
  { min: 0, name: 'Maglia della stagione', icon: '👕', color: '#8a8f98' },
];

export const MEDAL_NAMES = ['Bronzo', 'Argento', 'Oro'] as const;
export const MEDAL_COLORS = ['#d39a52', '#d6dde3', '#ffd23f'];

export interface SeasonSetting {
  start: string; // lunedì della settimana 1
}

export interface JumpTest {
  date: string;
  cm: number;
}

export interface SeasonCtx {
  sessions: Session[];
  marks: DayMark[];
  exercises: Exercise[];
  settings: AppSettings;
  today: string;
  /** modelli A, B, C: da qui arrivano i 3 esercizi chiave */
  templates?: Template[];
}

// ---------- calendario della stagione ----------

/** Inizio: quello scelto, altrimenti il lunedì della settimana del primo giorno nell'app. */
export function seasonStartOf(settings: AppSettings): string | null {
  if (settings.season?.start) return settings.season.start;
  return settings.startDate ? mondayOf(settings.startDate) : null;
}

export const seasonEnd = (start: string) => addDays(start, SEASON_WEEKS * 7 - 1);
export const weekStart = (start: string, week: number) => addDays(start, (week - 1) * 7);

/** Settimana della stagione (1-12); 13 o più = stagione finita; 0 = non ancora iniziata. */
export function seasonWeek(start: string, today: string): number {
  if (today < start) return 0;
  return Math.floor(diffDays(today, start) / 7) + 1;
}

// ---------- esercizi chiave ----------

export interface KeyLift {
  key: string; // id dell'esercizio
  label: string;
  ids: Set<number>;
  reps: boolean; // a corpo libero: si misura in ripetizioni
}

const FAMILY: Partial<Record<Pattern, 'spinta' | 'gambe' | 'tirata'>> = {
  'spinta-orizzontale': 'spinta', 'spinta-verticale': 'spinta',
  squat: 'gambe', 'gamba-singola': 'gambe', cerniera: 'gambe',
  'tirata-verticale': 'tirata', rematore: 'tirata',
};

/**
 * I 3 esercizi chiave della stagione: il primo esercizio di spinta, di gambe e di tirata dei modelli A, B, C
 * (in quest'ordine). Preferiti quelli con un carico; senza, quelli a corpo libero (contano le ripetizioni).
 */
export function keyLifts(ctx: Pick<SeasonCtx, 'exercises' | 'templates'>): KeyLift[] {
  const byId = new Map(ctx.exercises.map((e) => [e.id!, e]));
  const tpls = [...(ctx.templates ?? [])].filter((t) => t.code !== 'MIN').sort((a, b) => a.code.localeCompare(b.code));
  const out: KeyLift[] = [];
  for (const fam of ['spinta', 'gambe', 'tirata'] as const) {
    const cands: Exercise[] = [];
    for (const t of tpls) for (const r of t.rows) {
      const ex = byId.get(r.exerciseId);
      const info = ex ? infoOf(ex) : null;
      if (ex && ex.type === 'reps' && info && FAMILY[info.pattern] === fam && !cands.includes(ex)) cands.push(ex);
    }
    const ex = cands.find((e) => !e.bodyweight) ?? cands[0];
    if (ex) out.push({ key: String(ex.id), label: ex.name, ids: new Set([ex.id!]), reps: !!ex.bodyweight });
  }
  return out;
}

interface Entry {
  date: string;
  session: Session;
  log: ExerciseLog;
}

function entries(ctx: SeasonCtx, ids: Set<number>, from: string, to: string): Entry[] {
  const out: Entry[] = [];
  for (const s of ctx.sessions) {
    if (s.status !== 'done' || s.date < from || s.date > to) continue;
    for (const log of s.exercises) if (ids.has(log.exerciseId) && log.sets.some((x) => x.done)) out.push({ date: s.date, session: s, log });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.session.endedAt ?? 0) - (b.session.endedAt ?? 0));
}

const doneIn = (ctx: SeasonCtx, from: string, to: string) =>
  ctx.sessions.filter((s) => s.status === 'done' && !s.extra && s.date >= from && s.date <= to);

// ---------- massimale stimato (mai test reali) ----------

/** Valore di una serie: massimale stimato in kg, oppure ripetizioni per il corpo libero. */
export function logScore(log: ExerciseLog, reps: boolean): number {
  if (!reps) return logE1RM(log);
  return log.sets.filter((x) => x.done).reduce((a, x) => Math.max(a, x.reps), 0);
}
const bestScore = (list: Entry[], reps: boolean) => list.reduce((a, e) => Math.max(a, logScore(e.log, reps)), 0);
/** Soglia della medaglia n (1-3) partendo da base. */
export const medalTarget = (base: number, n: number, reps: boolean) => (reps ? base + n * MEDAL_REPS : base * (1 + n * MEDAL_PCT));
const unitOf = (reps: boolean) => (reps ? 'ripetizioni' : 'kg stimati');

/** Massimale stimato della serie migliore di un esercizio, in kg. Manubri per mano: contano tutti e due. */
export function logE1RM(log: ExerciseLog): number {
  let best = 0;
  for (const set of log.sets) {
    if (!set.done || set.reps < 1 || set.reps > 12 || log.type !== 'reps') continue;
    const kg = totalKg(log, set.load) * (log.perHand ? 2 : 1);
    if (kg <= 0) continue;
    best = Math.max(best, estimate1RM(kg, set.reps, log.rir));
  }
  return best;
}


// ---------- medaglie di forza ----------

export interface MedalState {
  key: string;
  label: string;
  baseline: number | null; // kg stimati a inizio stagione
  current: number | null;
  tier: number; // 0 nessuna, 1 bronzo, 2 argento, 3 oro
  tierDates: string[]; // giorno in cui è arrivata ogni medaglia
  next: string | null;
  reps?: boolean; // misurata in ripetizioni (corpo libero)
}

/** Punto di partenza: la serie migliore delle 4 settimane prima della stagione, altrimenti la prima seduta della stagione. */
function liftBaseline(ctx: SeasonCtx, ids: Set<number>, start: string, reps: boolean): { value: number; date: string | null } | null {
  const before = bestScore(entries(ctx, ids, addDays(start, -28), addDays(start, -1)), reps);
  if (before > 0) return { value: before, date: null };
  const first = entries(ctx, ids, start, seasonEnd(start)).find((e) => logScore(e.log, reps) > 0);
  return first ? { value: logScore(first.log, reps), date: first.date } : null;
}

export function medalStates(ctx: SeasonCtx, start: string): MedalState[] {
  const end = seasonEnd(start);
  const upTo = ctx.today < end ? ctx.today : end;
  return keyLifts(ctx).map(({ key, label, ids, reps }) => {
    const base = liftBaseline(ctx, ids, start, reps);
    if (!base) return { key, label, baseline: null, current: null, tier: 0, tierDates: [], next: 'Fallo una volta: da lì parte la misura.', reps };
    const list = entries(ctx, ids, start, upTo);
    let current = base.value;
    const tierDates: string[] = [];
    for (const e of list) {
      current = Math.max(current, logScore(e.log, reps));
      while (tierDates.length < 3 && current >= medalTarget(base.value, tierDates.length + 1, reps) - 1e-6) tierDates.push(e.date);
    }
    const tier = tierDates.length;
    const goal = medalTarget(base.value, tier + 1, reps);
    const next = tier >= 3 ? null : `${MEDAL_NAMES[tier]} a ${fmtNum(goal)} ${unitOf(reps)}: mancano ${fmtNum(Math.max(reps ? 1 : 0.1, goal - current))}.`;
    return { key, label, baseline: base.value, current, tier, tierDates, next, reps };
  });
}

// ---------- boss ----------

export const BOSSES = [
  { n: 1, key: 'scusa', week: 4, name: 'La Scusa', need: 2, final: false, text: 'Batti la settimana 1 su 2 esercizi chiave su 3.' },
  { n: 2, key: 'fretta', week: 6, name: 'La Fretta', need: 2, final: false, text: 'Batti la settimana 3 su 2 esercizi chiave su 3.' },
  { n: 3, key: 'plateau', week: 8, name: 'Il Plateau', need: 2, final: false, text: 'Batti la settimana 5 su 2 esercizi chiave su 3.' },
  { n: 4, key: 'distrazione', week: 10, name: 'La Distrazione', need: 2, final: false, text: 'Batti la settimana 7 su 2 esercizi chiave su 3.' },
  { n: 5, key: 'te', week: 12, name: 'Il Te di inizio stagione', need: 3, final: true, text: 'Batti l’inizio della stagione su tutti e 3 gli esercizi chiave.' },
] as const;

export const BOSS_HOWTO =
  'Nella settimana del boss, all’ultima serie degli esercizi chiave fai tutte le ripetizioni che puoi tenendone 2 in riserva. Mai al cedimento. Se non basta, hai ancora la settimana dopo.';

export interface BossState {
  n: number;
  key: string;
  final: boolean;
  name: string;
  week: number;
  text: string;
  status: 'future' | 'open' | 'beaten' | 'missed';
  from: string;
  to: string; // ultimo giorno utile (settimana del boss + una di recupero)
  beatenOn: string | null;
  lifts: { key: string; label: string; ref: number | null; best: number | null; ok: boolean; reps?: boolean }[];
}

export function bossStates(ctx: SeasonCtx, start: string): BossState[] {
  const medals = medalStates(ctx, start);
  return BOSSES.map((b) => {
    const from = weekStart(start, b.week);
    const to = addDays(from, 13);
    const refFrom = weekStart(start, b.week - 3);
    const window = new Map<string, Entry[]>();
    const keys = keyLifts(ctx);
    const lifts = keys.map(({ key, label, ids, reps }) => {
      let ref: number | null;
      if (b.final) ref = medals.find((m) => m.key === key)?.baseline ?? null;
      else {
        const block = entries(ctx, ids, refFrom, addDays(from, -1));
        const firstWeek = block.filter((e) => e.date <= addDays(refFrom, 6));
        const r = bestScore(firstWeek.length ? firstWeek : block.slice(0, 1), reps);
        ref = r > 0 ? r : null;
      }
      const list = entries(ctx, ids, from, to < ctx.today ? to : ctx.today);
      window.set(key, list);
      const best = bestScore(list, reps);
      return { key, label, ref, best: best > 0 ? best : null, ok: best > 0 && (ref === null || best > ref + 1e-6), reps };
    });
    const repsOf = new Map(keys.map((k) => [k.key, k.reps]));
    // giorno in cui il boss cade: la prima seduta dopo la quale gli esercizi migliorati bastano
    let beatenOn: string | null = null;
    const days = [...new Set([...window.values()].flat().map((e) => e.date))].sort();
    for (const d of days) {
      const okCount = lifts.filter((l) => {
        const best = bestScore((window.get(l.key) ?? []).filter((e) => e.date <= d), !!repsOf.get(l.key));
        return best > 0 && (l.ref === null || best > l.ref + 1e-6);
      }).length;
      if (okCount >= Math.min(b.need, Math.max(1, lifts.length))) {
        beatenOn = d;
        break;
      }
    }
    const status: BossState['status'] = beatenOn ? 'beaten' : ctx.today < from ? 'future' : ctx.today > to ? 'missed' : 'open';
    return { n: b.n, key: b.key, final: b.final, name: b.name, week: b.week, text: b.text, status, from, to, beatenOn, lifts };
  });
}

// ---------- mai due volte ----------

export interface MissDay {
  date: string;
  recoveredOn: string | null; // seduta fatta entro 48 ore
  double: boolean; // seconda occasione saltata di fila
}

/**
 * Giorni saltati della stagione (fino a ieri): una seduta segnata come saltata, oppure un giorno di palestra
 * senza seduta quando la settimana non ha ancora raggiunto il previsto. Malattia esclusa.
 */
export function missedDays(ctx: SeasonCtx, start: string): MissDay[] {
  const end = seasonEnd(start);
  const last = addDays(ctx.today, -1) < end ? addDays(ctx.today, -1) : end;
  const gymDays = ctx.settings.gymDays.length ? ctx.settings.gymDays : PLAN_DAYS;
  const goal = ctx.settings.weeklyGoal || 3;
  const doneDates = new Set(ctx.sessions.filter((s) => s.status === 'done').map((s) => s.date));
  const out: MissDay[] = [];
  let prev: 'done' | 'missed' | null = null;
  for (let d = start; d <= last; d = addDays(d, 1)) {
    const marks = ctx.marks.filter((m) => m.date === d);
    if (doneDates.has(d)) {
      prev = 'done';
      continue;
    }
    if (marks.some((m) => m.type === 'sick')) continue;
    let missed = marks.some((m) => m.type === 'skipped');
    if (!missed && gymDays.includes(weekdayMon(d))) {
      const mon = mondayOf(d);
      const weekDone = ctx.sessions.filter((s) => s.status === 'done' && s.date >= mon && s.date < d).length;
      missed = weekDone < goal;
    }
    if (!missed) continue;
    const recovered = [1, 2].map((i) => addDays(d, i)).find((x) => x <= ctx.today && doneDates.has(x)) ?? null;
    out.push({ date: d, recoveredOn: recovered, double: prev === 'missed' });
    prev = 'missed';
  }
  return out;
}

/** Seduta saltata da recuperare adesso (ieri o l'altro ieri, senza sedute dopo). */
export function pendingRecovery(ctx: SeasonCtx, start: string): { date: string; until: string } | null {
  const m = missedDays(ctx, start).filter((x) => !x.recoveredOn && x.date >= addDays(ctx.today, -2)).pop();
  if (!m) return null;
  if (ctx.sessions.some((s) => s.status === 'done' && s.date === ctx.today)) return null;
  return { date: m.date, until: addDays(m.date, 2) };
}

export function recoveryText(p: { date: string; until: string }, today: string): string {
  const when = p.until === today ? 'entro stasera' : `entro ${dayName(p.until)}`;
  return `Hai saltato ${dayName(p.date)}: fai una seduta ${when} (anche la minima) e prendi +${POINTS.recovery} punti stagione per il ritorno lampo.`;
}

// ---------- missioni ----------

export interface MissionState {
  key: string;
  icon: string;
  title: string;
  text: string;
  current: number;
  target: number;
  progressText: string;
  done: boolean;
  doneOn: string | null;
}

function weeksOf(start: string, upTo: string): { n: number; from: string; to: string; closed: boolean }[] {
  const out = [];
  const last = Math.min(SEASON_WEEKS, seasonWeek(start, upTo));
  for (let n = 1; n <= last; n++) {
    const from = weekStart(start, n);
    const to = addDays(from, 6);
    out.push({ n, from, to, closed: to < upTo });
  }
  return out;
}

const mission = (m: Omit<MissionState, 'progressText' | 'done'> & { unit: string }): MissionState => ({
  key: m.key, icon: m.icon, title: m.title, text: m.text, current: Math.min(m.current, m.target), target: m.target, doneOn: m.doneOn,
  done: !!m.doneOn, progressText: m.doneOn ? 'fatto' : `${Math.min(m.current, m.target)} di ${m.target} ${m.unit}`,
});

/** Miglior valore (carico × 1000 + ripetizioni) di ogni esercizio fino a ieri, per riconoscere i record. */
function recordWeeks(ctx: SeasonCtx, start: string, upTo: string): { weeks: Set<number>; last: string | null } {
  const best = new Map<number, number>();
  const weeks = new Set<number>();
  let last: string | null = null;
  const done = ctx.sessions.filter((s) => s.status === 'done' && s.date <= upTo).sort((a, b) => a.date.localeCompare(b.date) || (a.endedAt ?? 0) - (b.endedAt ?? 0));
  for (const s of done) {
    for (const e of s.exercises) {
      const ok = e.sets.filter((x) => x.done);
      if (!ok.length) continue;
      const top = Math.max(...ok.map((x) => (x.load ?? 0) * 1000 + (x.reps ?? 0)));
      const prev = best.get(e.exerciseId);
      if (prev !== undefined && top > prev && s.date >= start) {
        weeks.add(seasonWeek(start, s.date));
        last = s.date;
      }
      if (prev === undefined || top > prev) best.set(e.exerciseId, top);
    }
  }
  return { weeks, last };
}

export function missionStates(ctx: SeasonCtx, start: string): MissionState[] {
  const end = seasonEnd(start);
  const upTo = ctx.today < end ? ctx.today : end;
  const weeks = weeksOf(start, ctx.today);
  const goal = ctx.settings.weeklyGoal || 3;
  const gymDays = ctx.settings.gymDays.length ? ctx.settings.gymDays : PLAN_DAYS;
  const out: MissionState[] = [];

  // 1. Settimana piena: obiettivo settimanale raggiunto 4 volte
  {
    let count = 0;
    let doneOn: string | null = null;
    for (const w of weeks) {
      const s = doneIn(ctx, w.from, w.to);
      if (s.length >= goal) {
        count++;
        if (count === 4 && !doneOn) doneOn = s.map((x) => x.date).sort()[goal - 1];
      }
    }
    out.push(mission({ key: 'piena', icon: '🔥', title: 'Settimana piena', text: `${goal} sedute in una settimana, 4 volte.`, current: count, target: 4, doneOn, unit: 'settimane' }));
  }

  // 2. Sempre avanti: un record in 6 settimane diverse
  {
    const r = recordWeeks(ctx, start, upTo);
    out.push(mission({ key: 'avanti', icon: '📈', title: 'Sempre avanti', text: 'Un record (carico o ripetizioni) in 6 settimane diverse.', current: r.weeks.size, target: 6, doneOn: r.weeks.size >= 6 ? r.last : null, unit: 'settimane' }));
  }

  // 3. Mattoni: 24 sedute nella stagione
  {
    const s = doneIn(ctx, start, upTo).sort((a, b) => a.date.localeCompare(b.date));
    out.push(mission({ key: 'mattoni', icon: '🧱', title: '24 mattoni', text: '24 sedute in tutta la stagione, anche minime.', current: s.length, target: 24, doneOn: s.length >= 24 ? s[23].date : null, unit: 'sedute' }));
  }

  // 4. Puntuale: 10 sedute nel giorno previsto
  {
    const s = doneIn(ctx, start, upTo).filter((x) => gymDays.includes(weekdayMon(x.date))).sort((a, b) => a.date.localeCompare(b.date));
    const days = [...new Set(s.map((x) => x.date))];
    out.push(mission({ key: 'puntuale', icon: '⏰', title: 'Puntuale', text: '10 sedute nel giorno che avevi scelto.', current: days.length, target: 10, doneOn: days.length >= 10 ? days[9] : null, unit: 'sedute' }));
  }

  // 5. Mai due volte: 8 settimane di fila senza saltare due volte di fila
  {
    const misses = missedDays(ctx, start);
    let run = 0;
    let doneOn: string | null = null;
    for (const w of weeks) {
      if (!w.closed) break;
      const bad = misses.some((m) => m.double && m.date >= w.from && m.date <= w.to);
      run = bad ? 0 : run + 1;
      if (run >= 8 && !doneOn) doneOn = w.to;
    }
    out.push(mission({ key: 'maiduevolte', icon: '🔁', title: 'Mai due volte', text: '8 settimane senza saltare due volte di fila.', current: doneOn ? 8 : run, target: 8, doneOn, unit: 'settimane' }));
  }

  return out;
}

// ---------- punti e trofeo ----------

export interface SeasonSummary {
  start: string;
  end: string;
  week: number;
  over: boolean;
  points: number;
  breakdown: { label: string; points: number }[];
  missions: MissionState[];
  medals: MedalState[];
  bosses: BossState[];
  misses: MissDay[];
  recovery: { date: string; until: string } | null;
  trophy: (typeof TROPHIES)[number];
  nextTrophy: (typeof TROPHIES)[number] | null;
}

export function trophyFor(points: number) {
  return TROPHIES.find((t) => points >= t.min)!;
}

export function seasonSummary(ctx: SeasonCtx, start: string): SeasonSummary {
  const end = seasonEnd(start);
  const week = seasonWeek(start, ctx.today);
  const sessions = doneIn(ctx, start, end);
  const full = sessions.filter((s) => s.kind !== 'MIN').length;
  const minima = sessions.length - full;
  const misses = missedDays(ctx, start);
  const recovered = misses.filter((m) => m.recoveredOn).length;
  const missions = missionStates(ctx, start);
  const medals = medalStates(ctx, start);
  const bosses = bossStates(ctx, start);
  const medalPts = medals.reduce((a, m) => a + POINTS.medal.slice(0, m.tier).reduce((x, y) => x + y, 0), 0);
  const breakdown = [
    { label: `${full} sedute × ${POINTS.session}`, points: full * POINTS.session },
    { label: `${minima} minime × ${POINTS.minima}`, points: minima * POINTS.minima },
    { label: `${recovered} ritorni lampo × ${POINTS.recovery}`, points: recovered * POINTS.recovery },
    { label: `${missions.filter((m) => m.done).length} missioni × ${POINTS.mission}`, points: missions.filter((m) => m.done).length * POINTS.mission },
    { label: `${medals.reduce((a, m) => a + m.tier, 0)} medaglie`, points: medalPts },
    { label: `${bosses.filter((b) => b.status === 'beaten').length} boss × ${POINTS.boss}`, points: bosses.filter((b) => b.status === 'beaten').length * POINTS.boss },
  ];
  const points = breakdown.reduce((a, b) => a + b.points, 0);
  const trophy = trophyFor(points);
  const idx = TROPHIES.indexOf(trophy);
  return {
    start, end, week, over: ctx.today > end, points, breakdown, missions, medals, bosses, misses,
    recovery: ctx.today <= addDays(end, 2) ? pendingRecovery(ctx, start) : null,
    trophy, nextTrophy: idx > 0 ? TROPHIES[idx - 1] : null,
  };
}

/** Riga breve per la schermata Oggi. */
export function seasonHeadline(s: SeasonSummary): string {
  if (s.over) return `Stagione finita: ${s.trophy.name} con ${s.points} punti.`;
  const open = s.bosses.find((b) => b.status === 'open');
  if (open) return `Settimana del boss: ${open.name}. Hai tempo fino a ${fmtDate(open.to)}.`;
  const next = s.bosses.find((b) => b.status === 'future');
  if (next) {
    const w = next.week - s.week;
    return w <= 0 ? `Prossimo boss: ${next.name}.` : `Prossimo boss: ${next.name} tra ${w} ${w === 1 ? 'settimana' : 'settimane'}.`;
  }
  return `Ultime settimane: punta alla ${s.nextTrophy?.name ?? s.trophy.name}.`;
}

export const SEASON_RULES = [
  `Seduta A, B, C o libera: ${POINTS.session} punti. Minima: ${POINTS.minima}.`,
  `Ritorno lampo: se salti, una seduta entro ${RECOVERY_HOURS} ore vale +${POINTS.recovery}. Meno che non saltare: non conviene mai saltare.`,
  `Missione completata: ${POINTS.mission}. Boss battuto: ${POINTS.boss}.`,
  `Medaglie di forza: ogni +${Math.round(MEDAL_PCT * 100)}% di massimale stimato (o +${MEDAL_REPS} ripetizioni a corpo libero) rispetto all’inizio. Bronzo ${POINTS.medal[0]}, argento +${POINTS.medal[1]}, oro +${POINTS.medal[2]}.`,
  `Trofeo a fine stagione: ${TROPHIES.slice(0, 3).reverse().map((t) => `${t.name.replace('Coppa ', '')} da ${t.min}`).join(', ')} punti.`,
];
