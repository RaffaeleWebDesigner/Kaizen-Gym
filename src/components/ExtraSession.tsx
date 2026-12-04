import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Sheet } from './ui';
import type { AppData } from '../lib/useData';
import {
  EXTRA_HINT, REGION_LABEL, SPORT_TYPES, createExtraSession, extraIcon, extraLabel, footballAround, planExtra, suggestExtraType,
  type ExtraInfo, type ExtraType, type Level,
} from '../lib/extraSession';
import { GUIDE } from '../lib/exerciseGuide';
import { availableEquip } from '../lib/catalog';
import { sportOf } from '../lib/sport';
import { FigureThumb } from './MotionFigure';

export const LEVEL_TAG: Record<Level, { label: string; cls: string }> = {
  normale: { label: 'normale', cls: 'bg-accent/15 text-accent' },
  leggero: { label: 'leggero', cls: 'bg-sky-400/15 text-sky-300' },
  prevenzione: { label: 'prevenzione', cls: 'bg-minima/15 text-minima' },
};

/** Scelta della seduta extra, con anteprima costruita sui dati di adesso. */
export function ExtraPicker({ open, onClose, data, today }: { open: boolean; onClose: () => void; data: AppData; today: string }) {
  const nav = useNavigate();
  const sp = sportOf(data.settings);
  const sportOn = data.settings.sportEnabled;
  const types: ExtraType[] = sportOn ? ['riposati', ...SPORT_TYPES] : ['riposati'];
  const football = useMemo(() => (data.settings.sportEnabled ? footballAround(today, data.matches, data.settings, data.marks) : []), [today, data]);
  const suggested = suggestExtraType(today, football);
  const [type, setType] = useState<ExtraType | null>(null);
  const sel = type ?? suggested;
  const preview = useMemo(
    () => planExtra({ type: sel, date: today, sessions: data.sessions, football, catalog: data.exercises, have: availableEquip(data.settings), sport: sp }),
    [sel, today, data, football],
  );
  const busy = data.sessions.find((s) => s.status === 'in_progress');

  const go = async () => {
    if (busy) return nav(`/seduta/${busy.id}`);
    const id = await createExtraSession(sel, today);
    onClose();
    nav(`/seduta/${id}`);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Seduta extra">
      <p className="text-sm text-muted mb-3">Costruita adesso sulle ultime sedute. Non tocca i carichi della scheda.</p>
      <div className={`grid gap-2 mb-3 ${types.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {types.map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`text-left rounded-2xl p-3 border active:scale-[0.98] transition ${t === sel ? 'border-accent bg-accent/10' : 'border-line bg-surface2'} ${t === 'riposati' && types.length > 1 ? 'col-span-2' : ''}`}
          >
            <div className="font-bold text-sm"><span className="text-lg mr-1" aria-hidden>{extraIcon(t, sp)}</span>{extraLabel(t, sp)}</div>
            <div className="text-[11px] text-muted leading-snug mt-0.5">{EXTRA_HINT[t]}</div>
            {t === suggested && types.length > 1 && <div className="text-[10px] uppercase tracking-wide font-bold text-accent mt-1">consigliata oggi</div>}
          </button>
        ))}
      </div>
      <Card className="mb-3 !p-3">
        {preview.reasons.length > 0 && (
          <ul className="text-sm space-y-1 mb-2">
            {preview.reasons.map((r) => <li key={r} className="leading-snug">• {r}</li>)}
          </ul>
        )}
        <div className="space-y-1.5">
          {preview.items.map((it) => (
            <div key={it.key} className="flex items-center justify-between gap-2 text-sm">
              <FigureThumb name={GUIDE.find((g) => g.key === it.key)?.name} className="w-9 h-9 shrink-0" />
              <span className="min-w-0 truncate flex-1">{GUIDE.find((g) => g.key === it.key)?.name}</span>
              <span className="shrink-0 flex items-center gap-1.5">
                <span className="text-xs text-muted tabular">{it.sets}×</span>
                <span className={`text-[10px] font-bold uppercase rounded-full px-2 py-0.5 ${LEVEL_TAG[it.level].cls}`}>{LEVEL_TAG[it.level].label}</span>
              </span>
            </div>
          ))}
        </div>
        {preview.items.length > 0 && (
          <div className="text-xs text-muted mt-2">
            Muscoli: {[...new Set(preview.items.map((i) => REGION_LABEL[i.region]))].join(', ')} · circa {Math.max(15, Math.round((preview.items.reduce((a, i) => a + i.sets, 0) * 2 + 5) / 5) * 5)} min
          </div>
        )}
      </Card>
      <Button big variant="primary" className="w-full" disabled={!preview.items.length} onClick={go}>
        {busy ? 'Hai già una seduta in corso ›' : '▶ Inizia'}
      </Button>
    </Sheet>
  );
}

/** Riquadro in cima alla seduta extra: perché è fatta così. */
export function ExtraWhy({ info }: { info: ExtraInfo }) {
  return (
    <Card className="border-sky-400/40">
      <div className="font-bold">{extraIcon(info.type)} Extra · {extraLabel(info.type)}</div>
      <ul className="text-sm text-muted mt-1 space-y-1">
        {info.reasons.map((r) => <li key={r} className="leading-snug">• {r}</li>)}
      </ul>
    </Card>
  );
}
