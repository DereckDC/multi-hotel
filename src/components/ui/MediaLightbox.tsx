import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Eye, Grid3x3, Image as ImageIcon, PlayCircle, X } from 'lucide-react';
import { getMediaEmbed, isVideoUrl } from '../RoomImageGallery';
import { onImageError } from '../../utils/images';
import { useSwipe } from '../../utils/useSwipe';

/**
 * Visor de fotos a pantalla completa (galería del establecimiento y de cada habitación).
 *
 * Detalle: la foto no tiene tamaño fijo. Solo tiene límites máximos (62 % del alto en el
 * teléfono, 66 % en pantallas grandes, y el ancho disponible) y se centra con object-contain:
 * una foto horizontal queda ancha y baja, una vertical alta y angosta, siempre completa y con
 * el borde redondeado ajustado a su forma real. Los videos sí usan un marco 16:9.
 *
 * Mosaico: todas las fotos en cuadrícula (proporción fija con object-cover) para elegir una.
 */
interface MediaLightboxProps {
  open: boolean;
  onClose: () => void;
  items: string[];
  index: number;
  onIndexChange: (index: number) => void;
  title: string;
  /** Texto pequeño sobre el título, p. ej. "Galería del establecimiento" */
  eyebrow?: string;
}

export function MediaLightbox({ open, onClose, items, index, onIndexChange, title, eyebrow = 'Galería' }: MediaLightboxProps) {
  const [view, setView] = useState<'detalle' | 'mosaico'>('detalle');
  const [direction, setDirection] = useState(0);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const total = items.length;
  const current = items[index] ?? items[0];
  const isVideo = isVideoUrl(current);

  const go = (next: number, dir: number) => {
    setDirection(dir);
    onIndexChange((next + total) % total);
  };
  const goNext = () => go(index + 1, 1);
  const goPrev = () => go(index - 1, -1);
  const swipe = useSwipe(goNext, goPrev);

  // Al abrir: vista de detalle, sin desplazar la página de fondo, y teclado (Esc y flechas).
  useEffect(() => {
    if (!open) return;
    setView('detalle');
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (view === 'detalle' && total > 1 && event.key === 'ArrowRight') goNext();
      else if (view === 'detalle' && total > 1 && event.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // La miniatura activa siempre a la vista.
  useEffect(() => {
    if (!open || view !== 'detalle') return;
    const active = thumbsRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    active?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [index, open, view]);

  if (typeof document === 'undefined') return null;

  const viewButton = (value: 'detalle' | 'mosaico', label: string, Icon: typeof Eye) => (
    <button
      type="button"
      onClick={() => setView(value)}
      aria-pressed={view === value}
      title={label}
      className={`flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
        view === value ? 'bg-brand-cyan text-brand-navy2' : 'text-neutral-300 hover:text-white hover:bg-white/10'
      }`}
    >
      <Icon className="w-4 h-4" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );

  const thumb = (src: string, className: string) =>
    isVideoUrl(src) ? (
      <div className={`${className} bg-neutral-900 flex items-center justify-center text-white`}>
        <PlayCircle className="w-6 h-6 opacity-80" />
      </div>
    ) : (
      <img src={src} alt="" loading="lazy" className={`${className} object-cover`} referrerPolicy="no-referrer" onError={onImageError} />
    );

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="media-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-critical bg-neutral-950 text-white flex flex-col select-none"
          style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {/* Encabezado */}
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 sm:pt-5">
            <div className="flex items-center gap-3 pb-3 sm:pb-4 border-b border-white/10">
              <div className="hidden sm:flex w-11 h-11 shrink-0 rounded-xl bg-brand-cyan/10 border border-brand-cyan/30 items-center justify-center text-brand-cyan">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-micro font-bold uppercase tracking-wider text-brand-cyan truncate">{eyebrow}</span>
                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-white/10 text-micro font-mono font-bold text-neutral-200">
                    {index + 1} de {total}
                  </span>
                </div>
                <h2 className="font-display font-semibold text-base sm:text-xl leading-tight truncate">{title}</h2>
              </div>
              {total > 1 && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                  {viewButton('detalle', 'Detalle', Eye)}
                  {viewButton('mosaico', 'Mosaico', Grid3x3)}
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                title="Cerrar"
                className="flex items-center gap-1.5 h-11 px-3 rounded-xl bg-white/5 border border-white/10 text-neutral-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
                <span className="hidden sm:inline text-sm font-semibold">Cerrar</span>
              </button>
            </div>
          </div>

          {view === 'detalle' ? (
            <>
              {/* Foto o video actual */}
              <div className="relative flex-1 min-h-0 w-full max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-center touch-pan-y" {...swipe.handlers}>
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.div
                    key={index}
                    custom={direction}
                    className="w-full flex items-center justify-center"
                    initial={{ opacity: 0, x: direction * 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -40 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                  >
                    {isVideo ? (
                      <div className="w-full max-w-4xl aspect-video rounded-2xl overflow-hidden bg-neutral-900 shadow-2xl">
                        {getMediaEmbed(current, 'w-full h-full')}
                      </div>
                    ) : (
                      <img
                        src={current}
                        alt={`${title}: foto ${index + 1} de ${total}`}
                        className="max-h-[62vh] sm:max-h-[66vh] max-w-full w-auto h-auto object-contain rounded-2xl shadow-2xl"
                        referrerPolicy="no-referrer"
                        onError={onImageError}
                        draggable={false}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>

                {total > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={goPrev}
                      title="Anterior"
                      className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-neutral-900/80 border border-white/10 flex items-center justify-center hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer z-10"
                    >
                      <ChevronLeft className="w-6 h-6" />
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      title="Siguiente"
                      className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-neutral-900/80 border border-white/10 flex items-center justify-center hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer z-10"
                    >
                      <ChevronRight className="w-6 h-6" />
                    </button>
                  </>
                )}
              </div>

              {/* Miniaturas */}
              {total > 1 && (
                <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pb-3 sm:pb-5">
                  <div ref={thumbsRef} className="flex justify-start sm:justify-center gap-2 overflow-x-auto pt-3 pb-1 border-t border-white/10">
                    {items.map((src, idx) => (
                      <button
                        key={`${src}-${idx}`}
                        type="button"
                        data-active={idx === index}
                        onClick={() => go(idx, idx > index ? 1 : -1)}
                        title={`Ver foto ${idx + 1}`}
                        className={`relative shrink-0 w-16 h-12 sm:w-24 sm:h-16 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                          idx === index ? 'border-brand-cyan' : 'border-white/10 opacity-50 hover:opacity-100'
                        }`}
                      >
                        {thumb(src, 'w-full h-full')}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Mosaico: elegir una foto */
            <div className="flex-1 min-h-0 overflow-y-auto w-full max-w-6xl mx-auto px-4 sm:px-6 py-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
                {items.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => { go(idx, idx > index ? 1 : -1); setView('detalle'); }}
                    title={`Ver foto ${idx + 1}`}
                    className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all cursor-pointer group ${
                      idx === index ? 'border-brand-cyan' : 'border-transparent hover:border-white/30'
                    }`}
                  >
                    {thumb(src, 'w-full h-full group-hover:scale-105 transition-transform duration-300')}
                    <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-micro font-mono font-bold">
                      {idx + 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
