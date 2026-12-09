const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/engine.js');
const stateApi = require('../src/state.js');

test('draft edits do not mutate the applied run snapshot or its exports', () => {
  const state = stateApi.createState(engine.defaults);
  stateApi.updateDraft(state, { patience: 45, count: 4 });
  const run = engine.run(state.draftConfig, 'baseline', 'snapshot-run');
  stateApi.applyRun(state, run);
  const originalSnapshot = structuredClone(state.runConfig);
  stateApi.updateDraft(state, { patience: 8, count: 1 });
  assert.deepEqual(state.runConfig, originalSnapshot);
  assert.deepEqual(state.run.manifest.parameters, originalSnapshot);
  assert.deepEqual(stateApi.configDiff(state), { patience: { applied: 45, draft: 8 }, count: { applied: 4, draft: 1 } });
});

test('stores Gap review by run and candidate and restores it from local storage', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  const state = stateApi.createState(engine.defaults, storage);
  stateApi.reviewGap(state, 'run-1', 'gap-1', 'rejected', '探索性绕路，不是负担');
  const restored = stateApi.createState(engine.defaults, storage);
  assert.deepEqual(stateApi.getGapReview(restored, 'run-1', 'gap-1'), {
    status: 'rejected', note: '探索性绕路，不是负担', updatedAt: stateApi.getGapReview(restored, 'run-1', 'gap-1').updatedAt,
  });
  assert.equal(stateApi.getGapReview(restored, 'run-2', 'gap-1'), null);
});

test('review storage failures fall back to in-memory state', () => {
  const storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const state = stateApi.createState(engine.defaults, storage);
  stateApi.reviewGap(state, 'run-1', 'gap-1', 'accepted', '需要后续真人核实');
  assert.equal(stateApi.getGapReview(state, 'run-1', 'gap-1').status, 'accepted');
});
