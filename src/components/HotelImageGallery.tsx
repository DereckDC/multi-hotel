import React, { useState } from 'react';
import { MediaLightbox } from './ui/MediaLightbox';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, Maximize2, Image as ImageIcon } from 'lucide-react';
import { getMediaEmbed } from './RoomImageGallery';
import { useSwipe } from '../utils/useSwipe';

interface HotelImageGalleryProps {
  imagenes: string[];
  portada: string;
  hotelNombre: string;
  badgeTitle?: string;
  /** Si es el título principal de la página (ficha del hotel), se usa <h1> para los buscadores */
  isPageTitle?: boolean;
}

export function HotelImageGallery({ imagenes, portada, hotelNombre, badgeTitle, isPageTitle = false }: HotelImageGalleryProps) {
  const TitleTag = isPageTitle ? 'h1' : 'h3';
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [direction, setDirection] = useState(0); // -1 for left, 1 for right

  // If there are uploaded photos ('imagenes' array is not empty), we display only those photos
  // to prevent an extra default cover page ('portada') from showing up. Otherwise we fallback to portada.
  const unfilteredList = (imagenes && imagenes.filter(img => img && img.trim() !== '').length > 0)
    ? (imagenes || [])
    : [portada];
    
  const allImages = Array.from(new Set(unfilteredList.filter(img => img && img.trim() !== '')));
  
  // Fallback in case of empty list
  if (allImages.length === 0) {
    allImages.push('https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop');
  }

  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 300 : -300,
      opacity: 0,
      scale: 0.98
    }),
    center: {
      x: 0,
      opacity: 1,
      scale: 1,
      transition: {
        x: { type: 'spring', stiffness: 350, damping: 30 },
        opacity: { duration: 0.25 },
        scale: { duration: 0.25 }
      }
    },
    exit: (dir: number) => ({
      x: dir < 0 ? 300 : -300,
      opacity: 0,
      scale: 0.98,
      transition: {
        x: { type: 'spring', stiffness: 350, damping: 30 },
        opacity: { duration: 0.2 }
      }
    })
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDirection(-1);
    setActiveIndex(prev => (prev === 0 ? allImages.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDirection(1);
    setActiveIndex(prev => (prev === allImages.length - 1 ? 0 : prev + 1));
  };

  const goNext = () => { setDirection(1); setActiveIndex(prev => (prev === allImages.length - 1 ? 0 : prev + 1)); };
  const goPrev = () => { setDirection(-1); setActiveIndex(prev => (prev === 0 ? allImages.length - 1 : prev - 1)); };
  const swipe = useSwipe(goNext, goPrev);

  return (
    <div>
      {/* Foto principal: se toca para verla en grande y se desliza para cambiarla */}
      <div 
        className="relative rounded-2xl overflow-hidden h-72 sm:h-80 md:h-96 bg-neutral-900 shadow-xl border border-neutral-200 group cursor-pointer touch-pan-y"
        {...swipe.handlers}
        onClick={() => { if (swipe.consumeSwipe()) return; setIsLightboxOpen(true); }}
      >
        {/* Animated image container */}
        <div className="absolute inset-0 w-full h-full overflow-hidden">
          <AnimatePresence custom={direction} mode="wait">
            <motion.div
              key={activeIndex}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full h-full"
            >
              {getMediaEmbed(allImages[activeIndex], "w-full h-full object-cover select-none")}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Ambient Darkened Gradient vignette */}
        <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/80 via-black/20 to-neutral-950/20 pointer-events-none" />

        {/* Info Text Overlay */}
        <div className="absolute inset-x-0 bottom-0 p-5 md:p-7 flex justify-between items-end pointer-events-none">
          <div className="space-y-1 text-white">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-teal-500/90 text-micro font-bold uppercase tracking-wider border border-white/10 shadow-sm">
              <ImageIcon className="w-3 h-3" />
              <span>{badgeTitle || 'Galería Roomia'}</span>
            </div>
            <TitleTag className="text-xl md:text-3xl font-display font-semibold tracking-tight leading-tight text-white drop-shadow-sm">
              {hotelNombre}
            </TitleTag>
          </div>

          {/* Interactive Zoom pill */}
          <div className="hidden sm:flex items-center gap-1.5 bg-white/95 backdrop-blur-md text-neutral-800 font-semibold text-xs py-2 px-3.5 rounded-xl border border-neutral-100 shadow-sm group-hover:scale-105 duration-300 pointer-events-none">
            <Maximize2 className="w-3.5 h-3.5 text-teal-600" />
            <span>Expandir</span>
          </div>
        </div>

        {/* Action slide navigation controls */}
        {allImages.length > 1 && (
          <div className="absolute inset-x-4 inset-y-0 flex justify-between items-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none z-10">
            <button
              onClick={handlePrev}
              type="button"
              className="w-10 h-10 bg-white/95 hover:bg-white text-neutral-800 rounded-full flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer pointer-events-auto border border-neutral-100"
              title="Imagen Anterior"
            >
              <ChevronLeft className="w-5 h-5 text-neutral-700" />
            </button>
            <button
              onClick={handleNext}
              type="button"
              className="w-10 h-10 bg-white/95 hover:bg-white text-neutral-800 rounded-full flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer pointer-events-auto border border-neutral-100"
              title="Siguiente Imagen"
            >
              <ChevronRight className="w-5 h-5 text-neutral-700" />
            </button>
          </div>
        )}

        {/* Puntos: en qué foto vas (se ocultan si hay demasiadas) */}
        {allImages.length > 1 && allImages.length <= 15 && (
          <div className="absolute bottom-3 inset-x-0 z-10 flex justify-center gap-1.5 pointer-events-none">
            {allImages.map((_, idx) => (
              <span key={idx} className={`h-1.5 rounded-full transition-all duration-300 ${idx === activeIndex ? 'w-4 bg-brand-cyan' : 'w-1.5 bg-white/60'}`} />
            ))}
          </div>
        )}

        {/* Mini progress tracker index */}
        <div className="absolute top-4 right-4 bg-black/75 px-3 py-1 rounded-full text-micro font-mono text-white/90 font-bold border border-white/10 shadow-xl tracking-widest leading-none z-10">
          {activeIndex + 1} / {allImages.length}
        </div>
      </div>

      <MediaLightbox
        open={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        items={allImages}
        index={activeIndex}
        onIndexChange={setActiveIndex}
        title={hotelNombre}
        eyebrow={badgeTitle ? 'Galería de la habitación' : 'Galería del establecimiento'}
      />
    </div>
  );
}
