import { cx } from '../utils/cx';

const Bloque = ({ className }: { className?: string }) => <div className={cx('rounded-lg bg-neutral-200', className)} />;

/**
 * Panel de administración o recepción mientras llegan sus datos: bloques con la forma del contenido,
 * para que nadie confunda «todavía cargando» con «no hay reservas».
 */
export function LoadingSkeletonView() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6" role="status">
      <span className="sr-only">Cargando tu información…</span>
      <div className="animate-pulse space-y-6" aria-hidden="true">
        <div className="space-y-2.5">
          <Bloque className="h-7 w-44" />
          <Bloque className="h-4 w-64 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4">
              <Bloque className="h-3 w-20" />
              <Bloque className="h-6 w-16" />
            </div>
          ))}
        </div>
        <div className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="flex items-center gap-4 p-4">
              <Bloque className="h-11 w-11 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Bloque className="h-4 w-2/5" />
                <Bloque className="h-3 w-3/5" />
              </div>
              <Bloque className="hidden h-8 w-24 sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
