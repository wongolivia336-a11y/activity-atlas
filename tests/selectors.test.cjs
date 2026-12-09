const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/engine.js');
const selectors = require('../src/selectors.js');

test('uses half-open event intervals and reports before-entry and departed states', () => {
  const agent = engine.run({ count: 1, seed: 42 }, 'baseline', 'clock-check').agents[0];
  const first = agent.events[0];
  const second = agent.events[1];
  const last = agent.events.at(-1);
  assert.equal(selectors.getAgentState(agent, first.startSec - 1).status, 'before-entry');
  assert.equal(selectors.getCurrentEvent(agent, first.startSec).eventId, first.eventId);
  assert.equal(selectors.getCurrentEvent(agent, first.endSec).eventId, second.eventId);
  assert.equal(selectors.getAgentState(agent, last.endSec).status, 'departed');
  assert.equal(selectors.getCurrentEvent(agent, last.endSec), null);
});

test('derives actual visit duration and a nested activity/task/event tree from source events', () => {
  const agent = engine.run({ count: 1, seed: 42 }, 'baseline', 'tree-check').agents[0];
  assert.equal(selectors.visitDurationSec(agent), agent.endSec - agent.startSec);
  const tree = selectors.buildActivityTree(agent);
  assert.equal(tree.agentId, agent.agentId);
  assert.ok(tree.activities.length > 1);
  assert.ok(tree.activities.every(activity => activity.tasks.every(task => task.events.length > 0)));
  assert.equal(tree.activities.flatMap(activity => activity.tasks.flatMap(task => task.events)).length, agent.events.length);
});

test('filters by keyword, behavior track, task, outcome, and detected-gap evidence IDs', () => {
  const run = engine.run({ count: 1, seed: 42 }, 'baseline', 'filter-check');
  const item = run.events.find(e => e.track === 'digital');
  assert.ok(selectors.filterEvents(run.events, { track: 'digital' }).every(e => e.track === 'digital'));
  assert.ok(selectors.filterEvents(run.events, { query: item.actionLabel }).some(e => e.eventId === item.eventId));
  assert.ok(selectors.filterEvents(run.events, { taskId: item.taskId }).every(e => e.taskId === item.taskId));
  const evidence = new Set([item.eventId]);
  assert.deepEqual(selectors.filterEvents(run.events, { gapOnly: true, gapEventIds: evidence }).map(e => e.eventId), [item.eventId]);
});
