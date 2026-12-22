import test from 'node:test';
import assert from 'node:assert/strict';
import { stepsFrom, newGoal, progress, advance, drawGoals } from '../web/live-goals.mjs';
import { filteredSpeech } from '../web/chat-policy.mjs';

const make = (metric,hold=0) => newGoal({ metric, hold, steps:[3,5,10], auto:true, title:'Reto' });

test('small staircases require increasing positive integers', () => {
  assert.deepEqual(stepsFrom('2, 3, 5, 10'), [2,3,5,10]);
  for (const invalid of ['', '0','2,,3','-1','3,3','5,4','2.5','1e2']) assert.equal(stepsFrom(invalid),undefined);
});

test('audience hold breaks on data loss and audience dips, a completed level stays completed', () => {
  const g = make('viewers',2);
  const sample = (time,viewers) => progress(g,{stats:{viewers}},time);
  sample(0,3); sample(1000,4); sample(2000,undefined);
  assert.equal(g.value,4);
  sample(3000,3); sample(4000,2); sample(5000,3); sample(6000,3);
  assert.equal(g.pending,false);
  sample(7000,4);
  assert.equal(g.pending,true);
  advance(g); sample(8000,1); sample(9000,3); sample(10000,3); sample(11000,4);
  assert.equal(g.pending,false);
  assert.equal(g.index,1);
  sample(12000,5); sample(18000,5);
  assert.equal(g.pending,false);
});

test('manual input pauses live counters and lets the operator correct pending goals', () => {
  const g = make('likes');
  progress(g,{manual:3},0);
  assert.ok(g.pending);
  progress(g,{manual:2},1);
  progress(g,{stats:{likes:8}},2);
  assert.equal(g.value,2);
  assert.ok(!g.pending);
  g.paused=false;
  progress(g,{stats:{likes:8}},3);
  assert.ok(g.pending);
});

test('TikTok followers and participants counted once by name and independently of comments', () => {
  const goals = ['people','comments','followers'].map(m=>make(m));
  for (const [name, follower, type='tiktok'] of [['Ana'],['@ANA'],['Luis'],['Bea',true],['Bea',true],['José',false,'kick']]) {
    for (const g of goals) progress(g,{item:{name,follower,type}},0);
  }
  assert.deepEqual(goals.map(g=>g.value),[2,3,1]);
  assert.ok(goals[1].pending);
});

test('both formats draw the same rotating three goals without advancing progress', () => {
  const goals = ['people','comments','followers','likes'].map(m=>make(m));
  const labels = [];
  const ctx = { save(){}, restore(){},translate(){},scale(){},beginPath(){},roundRect(){},fill(){},fillRect(){},fillText(v){labels.push(v);} };
  const before = structuredClone(goals);
  drawGoals(ctx,goals,0,0,400,250,0);
  assert.ok(!labels.includes('Likes'));
  labels.length=0;
  drawGoals(ctx,goals,0,0,600,400,6000);
  assert.ok(labels.includes('Likes'));
  assert.ok(!labels.includes('Participantes'));
  assert.deepEqual(goals,before);
});

test('filtered free speech keeps normal messages and rejects profanity, links, disguised abuse and contacts', () => {
  for (const text of ['Sí','Vamos por otra ronda','¿Qué computador usas?', 'Buena partida hoy']) assert.equal(filteredSpeech(text),text);
  for (const text of ['p.u.t.4','h1ju3put4','m1erd4','p\u200but4','@usuario','https://example.com','310 123 45 67',
    '🍆','idiota','te voy a matar','vete a la mierda','hola 🤬','c u l o','hola punto com']) assert.equal(filteredSpeech(text),undefined,text);
});
