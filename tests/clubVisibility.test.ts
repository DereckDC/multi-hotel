import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const component=(name:string)=>readFileSync('src/components/'+name+'.tsx','utf8');
test('Roomia Club aparece en el catálogo, la landing y la versión para buscadores',()=>{
  const landing=component('LandingPageView'), catalog=component('ClientView');
  const section=component('TourismNetwork'), html=readFileSync('src/seo/landingStatic.ts','utf8');
  assert.match(landing,/id: 'ecosistema', label: 'Roomia Club'/);
  assert.match(landing,/<TourismNetwork\s*\/>/);
  assert.match(catalog,/<TourismNetwork compact\s*\/>/);
  assert.doesNotMatch(catalog,/Descubre estadías extraordinarias/);
  for (const s of [section,html]) {
    for (const key of ['Roomia Club','Santa Elena','Ecuador','https://club.roomiapms.site/?discover','https://club.roomiapms.site/negocios'])assert.ok(s.includes(key),key);
  }
});