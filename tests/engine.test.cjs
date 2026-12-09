const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/engine.js');
const { defaults } = require('../src/legacy-engine.js');
const schema = require('../src/schema.js');

test('normalizes the deterministic V0.2 rules into traceable V0.3 behavior events', () => {
  const first = engine.run(defaults, 'baseline', 'run-test');
  const second = engine.run(defaults, 'baseline', 'run-test');
  assert.deepEqual(first, second);
  assert.equal(first.manifest.schemaVersion, '0.3');
  assert.equal(first.agents.length, 24);
  assert.equal(first.events.length, 1389);
  assert.deepEqual(schema.validateRun(first), { valid: true, errors: [] });
  assert.ok(first.events.every(e => !Object.hasOwn(e, 'gap')));
  assert.ok(first.events.every(e => e.eventId && e.activityId && e.taskId && e.goalId && e.preconditions.length && e.provenance.length));
  assert.equal(new Set(first.events.map(e => e.eventId)).size, first.events.length);
});

test('records visit duration from first event to last event, excluding arrival offset', () => {
  const run = engine.run(defaults, 'baseline', 'duration-check');
  const agent = run.agents[0];
  assert.equal(agent.visitDurationSec, agent.endSec - agent.startSec);
  assert.ok(agent.visitDurationSec < agent.endSec);
  assert.equal(run.metrics.meanVisitDurationSec, run.agents.reduce((sum, a) => sum + a.visitDurationSec, 0) / run.agents.length);
});

test('population, seed, and existing behavior parameters change the generated run', () => {
  const baseline = engine.run(defaults, 'baseline', 'same');
  const fewer = engine.run({ ...defaults, count: 3 }, 'baseline', 'same');
  const otherSeed = engine.run({ ...defaults, seed: 43 }, 'baseline', 'same');
  const noQueue = engine.run({ ...defaults, queue: 0 }, 'baseline', 'same');
  const noNetwork = engine.run({ ...defaults, network: 0 }, 'baseline', 'same');
  assert.equal(fewer.agents.length, 3);
  assert.notDeepEqual(baseline.events, otherSeed.events);
  assert.notDeepEqual(baseline.events, noQueue.events);
  assert.notDeepEqual(baseline.events, noNetwork.events);
});

test('converts V0.2 source events without carrying their preassigned gap field', () => {
  const run = engine.run(defaults, 'baseline', 'migration-check');
  const source = run.events.find(e => e.actionLabel === '拍摄车位编号');
  assert.ok(source);
  assert.equal(source.provenance[0].kind, 'synthetic');
  assert.match(source.provenance[0].ref, /v0\.2/);
  assert.equal(source.outcome, 'success');
});

test('distinguishes normal phase-goal transitions from explicit plan changes', () => {
  const run = engine.run(defaults, 'baseline', 'goal-change-check');
  const ordinaryTransition = run.events.find(event => event.stateDelta.goalChanged && event.stateDelta.resultLabel === '完成');
  const explicitChange = run.events.find(event => event.stateDelta.resultLabel === '计划改变');
  assert.equal(ordinaryTransition, undefined);
  assert.ok(explicitChange);
  assert.equal(explicitChange.stateDelta.goalChanged, true);
});
