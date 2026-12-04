import { Link } from 'react-router-dom';
import { Card, Header, toast } from '../components/ui';
import { setSetting, useSettings, type AppSettings } from '../lib/settings';
import { SPORTS, sportOf } from '../lib/sport';

/** Accendi solo quello che ti serve: ogni modulo spento sparisce da tutta l'app. */
const MODULES: { key: 'sportEnabled' | 'suppEnabled' | 'rankEnabled'; icon: string; title: string; text: string; to: string }[] = [
  { key: 'sportEnabled', icon: '🏅', title: 'Altro sport', text: 'Partite, gare e allenamenti: la palestra si organizza attorno', to: '/sport' },
  { key: 'suppEnabled', icon: '💊', title: 'Proteine e creatina', text: 'Quante proteine ti servono, dosi del giorno', to: '/integratori' },
  { key: 'rankEnabled', icon: '💎', title: 'Rank di forza', text: 'Livello stimato da Rame a Super Lega', to: '/rank' },
];

export default function ModulesPage() {
  const s = useSettings();
  if (!s) return null;
  const toggle = async (key: (typeof MODULES)[number]['key'], v: boolean) => {
    await setSetting(key, v as AppSettings[typeof key]);
    toast(v ? 'Acceso' : 'Spento');
  };
  return (
    <div className="pb-nav">
      <Header title="Moduli" back="/altro" />
      <div className="p-4 space-y-3">
        <p className="text-sm text-muted px-1">Accendi solo quello che ti serve.</p>
        {MODULES.map((m) => {
          const on = !!s[m.key];
          const icon = m.key === 'sportEnabled' && on ? sportOf(s).icon : m.icon;
          return (
            <Card key={m.key} className={`transition ${on ? 'border-accent/50' : ''}`}>
              <button type="button" role="switch" aria-checked={on} onClick={() => toggle(m.key, !on)} className="w-full flex items-center gap-3 text-left">
                <span className={`w-14 h-14 rounded-2xl grid place-items-center text-3xl shrink-0 transition ${on ? 'bg-accent/15 kz-pop' : 'bg-surface2 grayscale opacity-60'}`} key={String(on)} aria-hidden>{icon}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold">{m.title}</span>
                  <span className="block text-xs text-muted">{m.text}</span>
                </span>
                <span className={`w-12 h-7 rounded-full relative transition shrink-0 ${on ? 'bg-accent' : 'bg-line'}`}>
                  <span className={`absolute top-1 w-5 h-5 rounded-full bg-bg transition-all ${on ? 'left-6' : 'left-1'}`} />
                </span>
              </button>
              {m.key === 'sportEnabled' && on && <SportPicker />}
              {on && <Link to={m.to} className="block text-sm text-accent font-semibold mt-3 text-right">Apri ›</Link>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/** Griglia di sport a icone; "Altro" lascia scrivere il nome. */
export function SportPicker() {
  const s = useSettings();
  if (!s) return null;
  const cur = sportOf(s);
  const custom = !SPORTS.some((x) => x.name === cur.name);
  return (
    <div className="mt-3">
      <div className="grid grid-cols-4 gap-2">
        {SPORTS.map((x) => (
          <button key={x.name} onClick={() => setSetting('sportName', x.name)}
            className={`rounded-2xl py-2 flex flex-col items-center gap-0.5 text-[11px] transition active:scale-95 ${x.name === cur.name ? 'bg-accent text-black font-bold' : 'bg-surface2 border border-line text-muted'}`}>
            <span className="text-2xl leading-none" aria-hidden>{x.icon}</span>
            {x.name}
          </button>
        ))}
      </div>
      <input
        className="mt-2 w-full bg-surface2 border border-line rounded-xl px-3 min-h-[44px] text-base outline-none focus:border-accent"
        placeholder="🏅 Un altro? Scrivilo"
        defaultValue={custom ? cur.name : ''}
        onBlur={(e) => e.target.value.trim() && setSetting('sportName', e.target.value.trim())}
      />
    </div>
  );
}
