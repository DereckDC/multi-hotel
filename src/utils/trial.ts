/** Días de prueba que da el superadministrador. */
import type { SubscriptionDates } from '../../supabase/functions/_shared/plans.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const ECUADOR_MS = 5 * 60 * 60 * 1000; // UTC-5, sin horario de verano

export const TRIAL_PRESETS = [15, 30, 45];
export const MAX_TRIAL_DAYS = 365;

/** Fecha (AAAA-MM-DD) en Ecuador, para los campos de fecha */
export const toDateInput = (iso: string | null | undefined): string =>
  iso ? new Date(new Date(iso).getTime() - ECUADOR_MS).toISOString().slice(0, 10) : '';

/** Fin de ese día en Ecuador */
export const fromDateInput = (value: string): string | null => (value ? new Date(`${value}T23:59:59-05:00`).toISOString() : null);

/** Con un período pagado vigente no se da prueba: perdería lo que ya pagó */
export const canGiveTrial = (s: SubscriptionDates, now: number = Date.now()): boolean =>
  !s.currentPeriodEnd || new Date(s.currentPeriodEnd).getTime() < now;

/** ¿Tiene una prueba que todavía no termina? */
export const trialRunning = (s: SubscriptionDates, now: number = Date.now()): boolean =>
  s.status === 'prueba' && !s.currentPeriodEnd && !!s.trialEndsAt && new Date(s.trialEndsAt).getTime() > now;

/** Nuevo fin de la prueba: suma a la vigente, o cuenta desde hoy si ya terminó */
export function extendTrial(s: SubscriptionDates, days: number, now: number = Date.now()): string {
  const base = trialRunning(s, now) ? new Date(s.trialEndsAt!).getTime() : now;
  return fromDateInput(toDateInput(new Date(base + days * DAY_MS).toISOString()))!;
}

/** Días válidos: enteros de 1 a 365 */
export const validTrialDays = (days: number): boolean => Number.isInteger(days) && days >= 1 && days <= MAX_TRIAL_DAYS;
