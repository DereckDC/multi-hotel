import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canGiveTrial, extendTrial, fromDateInput, toDateInput, trialRunning, validTrialDays } from '../src/utils/trial.ts';
import { effectiveStatus, type SubscriptionDates } from '../supabase/functions/_shared/plans.ts';

const NOW = Date.parse('2026-12-25T15:00:00Z');
const sub = (over: Partial<SubscriptionDates> = {}): SubscriptionDates => ({
  status: 'prueba', trialEndsAt: '2026-12-29T04:59:59.000Z', currentPeriodEnd: null, graceDays: 7, ...over
});

test('los días se suman a la prueba vigente', () => {
  assert.deepEqual([15, 30, 45].map(d => toDateInput(extendTrial(sub(), d, NOW))), ['2027-01-12', '2027-01-27', '2027-02-11']);
});

test('si la prueba o el plan ya terminaron, cuentan desde hoy', () => {
  assert.equal(toDateInput(extendTrial(sub({ trialEndsAt: '2026-11-01T00:00:00Z' }), 15, NOW)), '2027-01-09');
  assert.equal(toDateInput(extendTrial(sub({ status: 'activa', currentPeriodEnd: '2026-12-01T00:00:00Z' }), 15, NOW)), '2027-01-09');
  assert.equal(toDateInput(extendTrial(sub({ status: 'suspendida' }), 15, NOW)), '2027-01-09');
});

test('dar la prueba vuelve a habilitar una cuenta vencida', () => {
  const old = sub({ status: 'activa', currentPeriodEnd: '2026-11-01T00:00:00Z' });
  assert.equal(effectiveStatus(old, NOW), 'suspendida');
  const next = sub({ trialEndsAt: extendTrial(old, 15, NOW) });
  assert.equal(effectiveStatus(next, NOW), 'prueba');
  assert.equal(trialRunning(next, NOW), true);
});

test('un plan pagado vigente no se convierte en prueba', () => {
  assert.equal(canGiveTrial(sub({ status: 'activa', currentPeriodEnd: '2027-01-20T00:00:00Z' }), NOW), false);
  assert.equal(canGiveTrial(sub(), NOW), true);
});

test('guardar una fecha y volver a abrirla no la corre un día', () => {
  assert.equal(toDateInput(fromDateInput('2027-01-12')), '2027-01-12');
});

test('solo días enteros entre 1 y 365', () => {
  assert.deepEqual([0, 1, 365, 366, 1.5, NaN].map(validTrialDays), [false, true, true, false, false, false]);
});
