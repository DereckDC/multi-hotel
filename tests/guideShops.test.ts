import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideShops, nearestShops, guideCategory } from '../src/components/guideShops.mjs';
const hotel = {coordenadas:{lat:-2.2,lng:-80.96}};
const shops = [
 {name:'Mar',shop:'a',category:'Cafetería',city:'Salinas',sponsored:true,lat:-2.24,lng:-80.96},
 {name:'Sol',shop:'b',category:'Heladería',city:'La Libertad',sponsored:true,lat:-2.201,lng:-80.96},
 {name:'Luna',shop:'c',city:'Salinas',sponsored:false,lat:-2.2,lng:-80.96},
];
test('Guías: distancia desde la propiedad, incluso entre ciudades',()=>{
 const rows=nearestShops(shops,hotel);
 assert.deepEqual(rows.map(r=>r.shop),['b','a']);
 assert.ok(rows[0].km>0.11 && rows[0].km<0.12);
 assert.equal(nearestShops(shops,{})[0].km,null);
 assert.equal(nearestShops(shops,{coordenadas:{lat:-2.241,lng:-80.96}})[0].shop,'a');
});
test('Guías: manual por alojamiento, automática por ciudad y exclusión al vencer',()=>{
 assert.deepEqual(guideShops(shops,' SALINAS ').map(r=>r.shop),['a']);
 assert.deepEqual(guideShops(shops,'Salinas',[]),[]);
 assert.deepEqual(guideShops(shops,'Salinas',['b','b','c','missing']).map(r=>r.shop),['b']);
 assert.deepEqual(guideShops(shops.slice(0,1),'Salinas',['b']),[]);
});
test('Guías: categorización de negocios',()=>{
 assert.deepEqual(['Café','Taxi','Tours','Minimarket','Farmacia','Spa'].map(guideCategory),[2,4,5,6,7,12]);
});

test('El alojamiento de la guía no se recomienda a sí mismo ni se clasifica como tour',()=>{
  const rows=[{...shops[0],category:'Alojamiento'}];
  assert.equal(guideCategory('Alojamiento'),12);
  assert.deepEqual(guideShops(rows,'Salinas',undefined,'MAR'),[]);
  assert.deepEqual(guideShops(rows,'Salinas',['a'],'Mar'),[]);
  assert.equal(guideShops(rows,'Salinas',undefined,'Otro').length,1);
});
