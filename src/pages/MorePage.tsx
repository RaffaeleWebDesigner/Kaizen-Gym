import { Link } from 'react-router-dom';
import { Card } from '../components/ui';
import { IconChevron } from '../components/icons';
import { useSync } from '../sync';
import { useData } from '../lib/useData';
import { doneSessions } from '../lib/stats';
import { fmtDateFull } from '../lib/dates';
import { APP_VERSION, feedbackMailto } from '../lib/feedback';
import type { AppSettings } from '../lib/settings';
import { sportOf } from '../lib/sport';

type Item = { to: string; icon: string; title: string; text: string };

function groups(s: AppSettings): { title: string; items: Item[] }[] {
  const sp = sportOf(s);
  const modules: Item[] = [
    { to: '/moduli', icon: '🧩', title: 'Moduli', text: 'Accendi solo quello che ti serve' },
    ...(s.sportEnabled ? [{ to: '/sport', icon: sp.icon, title: sp.name, text: `Allenamenti e ${sp.events}` }] : []),
    ...(s.suppEnabled ? [{ to: '/integratori', icon: '💊', title: 'Proteine e creatina', text: 'Obiettivo del giorno' }] : []),
  ];
  return [
    {
      title: 'Allenamento',
      items: [
        { to: '/promemoria', icon: '⏰', title: 'Promemoria e piano', text: 'Giorni, orari e "se… allora"' },
        { to: '/suoni', icon: '🔊', title: 'Suoni', text: 'Fine recupero' },
        { to: '/attrezzatura', icon: '🏋️', title: 'Attrezzatura e programma', text: 'Cosa hai a disposizione' },
      ],
    },
    { title: 'Moduli', items: modules },
    {
      title: 'Motivazione',
      items: [{ to: '/lettera', icon: '✉️', title: 'Lettera del giorno 1', text: 'Il tuo perché' }],
    },
    {
      title: 'Dati',
      items: [
        { to: '/account', icon: '🔄', title: 'Account', text: 'Stessi progressi su più dispositivi' },
        { to: '/dati', icon: '💾', title: 'Dati e backup', text: 'JSON, CSV, riepilogo' },
        { to: '/impostazioni', icon: '⚙️', title: 'Impostazioni', text: 'Obiettivo settimanale e altro' },
        { to: '/privacy', icon: '🔒', title: 'Privacy', text: 'Informativa e consenso' },
      ],
    },
  ];
}

export default function MorePage() {
  const sync = useSync();
  const data = useData();
  const done = data ? doneSessions(data.sessions).length : 0;
  if (!data) return null;
  const installed = !!window.matchMedia?.('(display-mode: standalone)').matches;
  return (
    <div className="pb-nav">
      <header className="sticky top-0 z-20 bg-bg/90 backdrop-blur-xl border-b border-line pt-safe"><h1 className="h-14 px-4 flex items-center text-2xl font-bold tracking-tight">Tu</h1></header>
      <div className="p-4 space-y-4">
        <Card className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-accent text-black grid place-items-center text-2xl font-black shrink-0">K</div>
          <div className="min-w-0">
            <div className="font-bold truncate">{sync.email ?? 'Kaizen-Gym'}</div>
            <div className="text-sm text-muted">
              {done} sedute{` dal ${fmtDateFull(data.settings.startDate)}`}
            </div>
            <div className={`text-xs mt-0.5 ${sync.phase === 'ok' ? 'text-accent' : 'text-muted'}`}>
              {sync.phase === 'ok' ? '● sincronizzato' : sync.phase === 'error' ? '● errore di sincronizzazione' : sync.phase === 'signedOut' || sync.phase === 'notLinked' ? '○ solo su questo dispositivo' : ''}
            </div>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-2">
          <a href={feedbackMailto('problema', { installed })} className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-surface border border-line font-semibold text-sm active:scale-[0.98] transition"><span className="text-xl" aria-hidden>🐞</span> Un problema</a>
          <a href={feedbackMailto('idea', { installed })} className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-surface border border-line font-semibold text-sm active:scale-[0.98] transition"><span className="text-xl" aria-hidden>💡</span> Un’idea</a>
        </div>
        {groups(data.settings).map((g) => (
          <section key={g.title}>
            <h2 className="text-xs uppercase tracking-widest text-muted px-1 mb-2">{g.title}</h2>
            <Card className="p-0 divide-y divide-line overflow-hidden">
              {g.items.map((i) => (
                <Link key={i.to} to={i.to} className="flex items-center gap-3 px-4 min-h-[64px] active:bg-surface2">
                  <span className="text-xl w-8 text-center" aria-hidden>{i.icon}</span>
                  <div className="flex-1 min-w-0 py-2">
                    <div className="font-semibold">{i.title}</div>
                    <div className="text-xs text-muted">{i.text}</div>
                  </div>
                  <IconChevron size={18} className="text-muted" />
                </Link>
              ))}
            </Card>
          </section>
        ))}
        <Card className="grid grid-cols-2 gap-3 text-center">
          <div><div className="text-2xl" aria-hidden>🐢</div><div className="text-xs text-muted mt-1"><b className="text-ink">Kaizen decide quanto</b><br />+1 ripetizione alla volta</div></div>
          <div><div className="text-2xl" aria-hidden>👟</div><div className="text-xs text-muted mt-1"><b className="text-ink">Presentarsi decide se</b><br />nei giorni no c’è la minima</div></div>
        </Card>
        <p className="text-xs text-muted text-center pt-2">Kaizen-Gym {APP_VERSION}</p>
      </div>
    </div>
  );
}
