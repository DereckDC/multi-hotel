import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paymentSummary,paidStay, bookingTab, stayProgram} from '../src/components/stay.mjs';
const paid={estado:'confirmada',total:65,montoPagado:65,montoPendiente:0};
test('Solo hospedajes activos con pago completo en centavos',()=>{
  assert.ok(paidStay(paid));
  assert.ok(paidStay({...paid,estado:'ocupada',montoPagado:64.99999999}));
  for(const diff of [{montoPendiente:0.01},{montoPagado:64.99},{montoPagado:undefined},{estado:'pendiente'},{estado:'cancelada'},{estado:'finalizada'},{total:0},{reservationType:'venta'},{reservationType:'alquiler_mensual'}])
    assert.equal(paidStay({...paid,...diff}),false);
});
test('Las reservas se distribuyen por estado',()=>{
  assert.deepEqual(['confirmada','pendiente','ocupada','finalizada','cancelada'].map(estado=>bookingTab({estado})),['Próximas','Próximas','En estadía','Historial','Historial']);
});
test('Club nunca sustituye un programa por otro ni muestra un saldo compartido',()=>{
  const data={role:'guest',hotels:[{id:'A',shop:'uno'},{id:'B',shop:'dos'},{id:'C',shop:'tres',pool:'uno'}],stays:[{id:'res',hotel:'B',state:'paid',paid:6500,gross:6500}]};
  assert.equal(stayProgram(data,'res','B')?.shop,'dos');
  assert.equal(stayProgram(data,'res','A'),undefined);
  assert.equal(stayProgram(data,'r2','C'),undefined);
  assert.equal(stayProgram(data,'r2','D'),undefined);
  assert.equal(stayProgram(data,'r2','B'),undefined);
  assert.equal(stayProgram({...data,stays:[{...data.stays[0],gross:undefined}]},'res','B'),undefined);
  data.stays[0].paid=100;
  assert.equal(stayProgram(data,'res','B'),undefined);
});

test('La suma de pagos se limita a la reserva, ignora fallidos y bloquea discrepancias',()=>{
  const tx=[{reservationId:'A',status:'completado',amount:13},{reservationId:'A',status:'fallido',amount:52},{reservationId:'B',status:'completado',amount:65}];
  const booking={id:'A',estado:'confirmada',total:65};
  assert.equal(paidStay(paymentSummary([booking],tx)[0]),false);
  assert.equal(paidStay(paymentSummary([{...booking,...paid}],tx)[0]),false);
  tx.push({reservationId:'A',status:'completado',amount:52});
  assert.equal(paidStay(paymentSummary([booking],tx)[0]),true);
  assert.equal(paymentSummary([{...booking,...paid}],tx)[0].montoPagado,65);
});
