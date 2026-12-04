/**
 * Solo per l'anteprima (build con VITE_PREVIEW=1): una persona di prova su un archivio separato,
 * niente service worker e sincronizzazione spenta. Non entra mai nella build normale.
 * Profilo di prova: palestra, intermedio, 3 giorni, padel acceso per mostrare il modulo "altro sport".
 */
import { db } from './db';
import { createSession } from './lib/sessionUtils';
import { setSetting } from './lib/settings';
import { applyOnboarding, type Profile } from './lib/onboarding';
import { PRIVACY_VERSION } from './lib/privacy';
import { addDays, mondayOf, todayISO } from './lib/dates';

export async function seedPreview(): Promise<void> {
  if (await db.settings.get('previewSeeded')) return;
  const profile: Profile = {
    goal: 'massa', experience: 'intermedio', place: 'palestra', equipment: [], unit: 'kg',
    machineStep: { value: 5, unit: 'kg' }, days: 3, program: 'fullbody', gymDays: [0, 2, 4], safetyFlags: [], acceptedAt: Date.now(),
  };
  await applyOnboarding(profile);
  await setSetting('consent', { version: PRIVACY_VERSION, acceptedAt: Date.now(), age: true, health: false });
  await setSetting('letterPrompted', true);
  await setSetting('letterCurrent', { text: 'Voglio sentirmi forte e avere energia tutto il giorno.', at: Date.now() });
  await setSetting('lastBackupAt', Date.now());
  await setSetting('letterShownOn', todayISO());
  const today = todayISO();
  const monday = mondayOf(today);
  await setSetting('startDate', addDays(monday, -21));
  await setSetting('season', { start: addDays(monday, -21) });
  await setSetting('sportEnabled', true);
  await setSetting('sportName', 'Padel');
  await setSetting('trainingWeekday', 1);
  await setSetting('suppEnabled', true);
  // ultime settimane: lun A, mer B, ven C (qualcuna saltata, per realismo), carichi che salgono piano
  const plan: [number, 'A' | 'B' | 'C' | 'MIN'][] = [[-21, 'A'], [-19, 'B'], [-17, 'C'], [-14, 'A'], [-12, 'B'], [-10, 'MIN'], [-7, 'A'], [-5, 'B'], [-3, 'C'], [0, 'A'], [2, 'B']];
  let w = 0;
  for (const [d, kind] of plan) {
    const date = addDays(monday, d);
    if (date >= today) continue;
    const id = await createSession(kind, date, { past: true });
    const s = await db.sessions.get(id);
    if (!s) continue;
    w++;
    await db.sessions.put({
      ...s, status: 'done', endedAt: new Date(date + 'T19:30').getTime(), durationMin: kind === 'MIN' ? 14 : 42, feeling: 4,
      exercises: s.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((x) => ({ ...x, load: (x.load || (e.increment ? e.increment * 8 : 0)) + Math.floor(w / 3) * (e.increment || 1), reps: Math.max(x.reps, e.repMin + (w % 3)), done: true })),
      })),
    });
  }
  await db.matches.add({ date: addDays(monday, 5), time: '18:00', venue: 'casa' });
  await db.measurements.add({ date: addDays(monday, -7), weight: 74.2 });
  for (let i = 1; i <= 6; i++) {
    const date = addDays(today, -i);
    const at = (h: number) => new Date(`${date}T${String(h).padStart(2, '0')}:15`).getTime();
    await db.settings.put({ key: `supp:${date}`, value: { creatine: [at(8)], protein: [{ g: 30, at: at(13) }, { g: 35, at: at(20) }, { g: 25, at: at(17), shake: true }] } });
  }
  await db.settings.put({ key: `supp:${today}`, value: { creatine: [], protein: [{ g: 30, at: new Date(`${today}T13:00`).getTime() }] } });
  try { localStorage.setItem('kz-level-seen', '3'); } catch { /* niente */ }
  await db.settings.put({ key: 'previewSeeded', value: true });
}
