import { BookOpen, ChartLine, CircleUser, Plus, Sun, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'wouter';

interface Tab {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Il tab è attivo anche per le sottopagine (es. /profilo/privacy). */
  matches: (path: string) => boolean;
}

export const TABS: readonly Tab[] = [
  { href: '/', label: 'Oggi', icon: Sun, matches: (p) => p === '/' },
  { href: '/diario', label: 'Diario', icon: BookOpen, matches: (p) => p.startsWith('/diario') },
  { href: '/aggiungi', label: 'Aggiungi', icon: Plus, matches: (p) => p.startsWith('/aggiungi') },
  { href: '/progressi', label: 'Progressi', icon: ChartLine, matches: (p) => p.startsWith('/progressi') },
  { href: '/profilo', label: 'Profilo', icon: CircleUser, matches: (p) => p.startsWith('/profilo') },
];

/** Barra inferiore, raggiungibile con il pollice. Rispetta la safe area dell'iPhone. */
export function TabBar() {
  const [location] = useLocation();
  return (
    <nav
      aria-label="Navigazione principale"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-separator bg-tabbar pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-around px-1">
        {TABS.map((tab) => {
          const active = tab.matches(location);
          const Icon = tab.icon;
          const isAdd = tab.href === '/aggiungi';
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={`group flex min-h-14 flex-col items-center justify-center gap-0.5 pt-1.5 pb-1 text-[0.6875rem] font-medium transition-opacity duration-150 active:opacity-60 ${
                  active ? 'text-accent' : 'text-text-2'
                }`}
              >
                {/* Al tocco l'icona si stringe un poco: la risposta si vede subito, prima del cambio di schermata. */}
                {isAdd ? (
                  <span
                    className="flex size-8 items-center justify-center rounded-full bg-accent text-accent-text transition-transform duration-150 group-active:scale-90"
                    aria-hidden="true"
                  >
                    <Plus className="size-5" strokeWidth={2.5} />
                  </span>
                ) : (
                  <span className="flex size-8 items-center justify-center transition-transform duration-150 group-active:scale-90" aria-hidden="true">
                    <Icon className="size-6" strokeWidth={active ? 2.25 : 1.75} />
                  </span>
                )}
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
