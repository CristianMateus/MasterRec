import test from 'node:test';
import assert from 'node:assert/strict';
import { createSurprise, pickSurprise } from '../web/surprise.mjs';
import { createTabFocus } from '../tab-focus.mjs';

test('Sorpresas sin repeticiones consecutivas ni opciones vacías', () => {
  assert.equal(pickSurprise('Bici\nMoto\nBici','Bici'), 'Moto');
  assert.equal(pickSurprise('  \n'), undefined);
  assert.equal(pickSurprise('Bici','Bici'), 'Bici');
});

test('Sorpresa espera durante el giro, conserva la misión y permite sustituirla', t => {
  const elements = {};
  globalThis.document = { getElementById: key => elements[key] ??= {} };
  t.after(() => { delete globalThis.document; });
  const state = {scene:{outputs:{horizontal:{enabled:true},vertical:{enabled:false}},
    streamTools:{surprise:{min:1,max:1,list:'Bici',seconds:30}}},goal:{name:'Llorona'}};
  const tool = createSurprise(()=>{},()=>{});
  tool.activate(state);
  const check = elements['surprise-enabled'];
  check.checked = true;
  check.onchange();
  const due = state.next;
  tool.tick(due-1,false);
  tool.tick(due,true);
  assert.ok(!state.extra);
  tool.tick(due+10,false);
  assert.ok(!state.extra);
  const next = state.next;
  tool.tick(next,false);
  assert.equal(state.extra.name,'Bici');
  assert.deepEqual([...state.extra.formats],['horizontal']);
  assert.equal(state.goal.name,'Llorona');
  tool.tick(next+30000,false);
  assert.ok(!state.extra);
  const select = elements['surprise-mode'];
  select.value = 'replace';
  select.onchange();
  elements['surprise-fire'].onclick();
  assert.equal(state.goal.description,'Bici');
  assert.equal(state.goal.surprise,true);
  elements['surprise-end'].onclick();
  assert.equal(state.goal,null);
});

test('Un enlace de LIVE no puede enfocar ni solicitar música', async () => {
  const service = createTabFocus();
  const {id,code} = service.studio({action:'pair',tiktok:true});
  const claim = params => service.extension({action:'claim',code,...params},'extension');
  assert.deepEqual(claim({music:true}),{});
  assert.deepEqual(claim({}),{});
  assert.ok(claim({tiktok:true}).key);
  assert.deepEqual(claim({tiktok:true}),{});
  for(const action of ['song','focus']) assert.equal((await service.studio({action,id})).ready,false);
});
