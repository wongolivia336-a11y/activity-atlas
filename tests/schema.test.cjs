const test = require('node:test');
const assert = require('node:assert/strict');
const schema = require('../src/schema.js');

function event(overrides = {}) {
  return {
    schemaVersion: '0.3', runId: 'run-001', agentId: 'A001', eventId: 'run-001:A001:E0001',
    parentId: 'run-001:A001:T0001', activityId: 'run-001:A001:A0001', activityLabel: '寻路', taskId: 'run-001:A001:T0001', taskLabel: '找到入口',
    goalId: 'run-001:A001:G0001', actionType: 'digital.lookup', actionLabel: '查看地图',
    track: 'digital', startSec: 10, endSec: 20, durationSec: 10, fromZone: 'entry', toZone: 'entry',
    objectIds: ['地图 App'], preconditions: ['到访情境已初始化'], observations: [], goal: '找到入口',
    trigger: '到访初始化', outcome: 'success', stateDelta: { location: { from: 'entry', to: 'entry' } },
    dependsOn: [], provenance: [{ kind: 'synthetic', ref: 'rule-engine-v0.3', note: '合成规则生成' }],
    ...overrides,
  };
}

function run(events = [event()]) {
  return {
    manifest: { schemaVersion: '0.3', runId: 'run-001', modelVersion: 'rules-v0.3', policy: 'baseline', seed: 42, parameters: { count: 1 } },
    agents: [{ agentId: 'A001', startSec: 10, endSec: 20, traits: { patience: 20 }, events }],
    events,
  };
}

test('accepts a complete synthetic event and run', () => {
  assert.deepEqual(schema.validateEvent(event()), { valid: true, errors: [] });
  assert.deepEqual(schema.validateRun(run()), { valid: true, errors: [] });
});

test('rejects missing traceability, invalid duration, invalid zone and real-looking provenance', () => {
  const bad = event({ eventId: '', durationSec: 0, toZone: 'unknown-zone', provenance: [] });
  const result = schema.validateEvent(bad);
  assert.equal(result.valid, false);
  assert.match(result.errors.join(' '), /eventId/);
  assert.match(result.errors.join(' '), /duration/);
  assert.match(result.errors.join(' '), /toZone/);
  assert.match(result.errors.join(' '), /provenance/);
});

test('maps V0.2 results into the explicit V0.3 outcome vocabulary', () => {
  assert.equal(schema.mapV02Outcome('超时'), 'failure');
  assert.equal(schema.mapV02Outcome('计划改变'), 'partial');
  assert.equal(schema.mapV02Outcome('等待叫号'), 'waiting');
  assert.equal(schema.mapV02Outcome('完成'), 'success');
});
