import { useEffect, useMemo, useState } from 'react';
import type { Review } from './types';

export function useHotelReviews(local: Review[]) {
  const [ratings, setRatings] = useState<Review[]>([]);
  useEffect(() => {
    let active = true;
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch('https://club.roomiapms.site/directory?ratings=1', {
          cache: 'no-store', signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) return;
        const rows = await response.json();
        const next: Review[] = [];
        for (const {hotelId, rating, fecha, n} of rows) {
          if (!hotelId || !fecha || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
              !Number.isSafeInteger(n) || n < 1 || n > 100000) continue;
          for (let i = 0; i < n; i++) {
            next.push({
              id: ['club', hotelId, fecha, rating, i].join(':'), hotelId, rating, fecha,
              source: 'club', guestId: '', reservationId: '', comentario: '', isAnonymous: true,
            });
          }
        }
        if (active) setRatings(next);
      } catch {
        // Si Club no responde, las opiniones locales siguen disponibles.
      } finally { busy = false; }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, []);
  return useMemo(() => [...local, ...ratings], [local, ratings]);
}
