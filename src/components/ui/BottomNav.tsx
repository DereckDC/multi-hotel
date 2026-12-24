import type { ComponentType } from 'react';
import { Menu, X } from 'lucide-react';
import { cx } from '../../utils/cx';

export interface BottomNavItem {
  icon: ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  onClick: () => void;
}

/** Barra inferior del teléfono: lo de cada día al alcance del pulgar y el menú completo al final */
export function BottomNav({ items, menuOpen, onMenu }: { items: BottomNavItem[]; menuOpen: boolean; onMenu: () => void }) {
  const boton = (activo: boolean) => cx(
    'relative flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-micro font-semibold transition-colors focus:outline-none focus-visible:bg-white/10',
    activo ? 'text-brand-cyan' : 'text-neutral-300'
  );
  return (
    <nav
      id="barra-inferior"
      aria-label="Accesos rápidos"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-neutral-950 md:hidden print:hidden"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
    >
      <div className="flex h-15">
        {items.map(({ icon: Icon, label, active, onClick }) => (
          <button key={label} type="button" onClick={onClick} aria-current={active && !menuOpen ? 'page' : undefined} className={boton(active && !menuOpen)}>
            {active && !menuOpen && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand-cyan" />}
            <Icon className="h-5 w-5" />
            <span className="max-w-full truncate px-0.5">{label}</span>
          </button>
        ))}
        <button type="button" onClick={onMenu} aria-expanded={menuOpen} aria-controls="mobile-dropdown-menu" className={boton(menuOpen)}>
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          <span>Menú</span>
        </button>
      </div>
    </nav>
  );
}
