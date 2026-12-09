const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/engine.js');
const selectors = require('../src/selectors.js');
const gaps = require('../src/gaps.js');
const stateApi = require('../src/state.js');
require('../src/world-renderer.js');
const microscope = require('../src/microscope.js');
const app = require('../src/app.js');

test('keeps all five modules and the V0.2 baseline route in the offline shell', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.deepEqual(app.modules.map(item => item.id), ['human', 'world', 'sim', 'discover', 'intervene']);
  assert.match(html, /prototype\/index\.html/);
  assert.doesNotMatch(html, /https?:\/\//);
  for (const source of ['src/schema.js', 'src/engine.js', 'src/gaps.js', 'src/microscope.js', 'src/world-renderer.js']) assert.match(html, new RegExp(source.replaceAll('.', '\\.')));
});

test('renders all six aligned tracks and event IDs from the generated run', () => {
  const run = engine.run({ ...engine.defaults, count: 2 }, 'baseline', 'ui-run');
  const state = stateApi.createState(engine.defaults, null);
  stateApi.applyRun(state, run);
  const agent = run.agents[0];
  const event = agent.events.find(item => item.track === 'digital');
  state.selected.scale = 'event';
  state.selected.eventId = event.eventId;
  state.playheadSec = event.startSec;
  const html = microscope.render(run, state, gaps.detect(run));
  for (const label of ['空间', '身体行为', '数字行为', '认知状态', '社会协作', '服务触点']) assert.ok(html.includes(label), label);
  assert.ok(html.includes(event.eventId));
  assert.ok(html.includes(event.actionLabel));
  assert.ok(html.includes('preconditions') || html.includes('前置条件'));
  assert.ok(html.includes('status-badge'));
  assert.ok(selectors.getAgentState(agent, event.startSec).event.eventId === event.eventId);
});
