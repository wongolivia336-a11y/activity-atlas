const test = require('node:test');
const assert = require('node:assert/strict');
const gaps = require('../src/gaps.js');

function makeEvent(index, overrides = {}) {
  const startSec = index * 100;
  return {
    schemaVersion: '0.3', runId: 'gap-run', agentId: 'A001', eventId: `gap-run:A001:E${String(index + 1).padStart(4, '0')}`,
    parentId: 'gap-run:A001:T0001', activityId: 'gap-run:A001:A0001', activityLabel: '研究活动',
    taskId: 'gap-run:A001:T0001', taskLabel: '当前目标', goalId: 'goal-1', actionType: `digital.action.${index}`,
    actionLabel: '执行操作', track: 'digital', startSec, endSec: startSec + 10, durationSec: 10,
    fromZone: 'hall', toZone: 'hall', objectIds: ['手机 App'], preconditions: [], observations: [],
    goal: '完成任务', trigger: '规则触发', outcome: 'success', stateDelta: {}, dependsOn: [],
    provenance: [{ kind: 'synthetic', ref: 'fixture', note: '合成测试数据' }],
    ...overrides,
  };
}

function run(events, patience = 5) {
  const agent = { agentId: 'A001', startSec: events[0].startSec, endSec: events.at(-1).endSec, traits: { patience }, events };
  return { manifest: { schemaVersion: '0.3', runId: 'gap-run', parameters: { patience } }, agents: [agent], events };
}

test('detects failures, long waits, cross-touchpoint transfers, goal changes, backtracking, and coordination evidence', () => {
  const events = [
    makeEvent(0, { actionLabel: '走向错误通道', track: 'physical', fromZone: 'hall', toZone: 'food', outcome: 'failure' }),
    makeEvent(1, { actionLabel: '折返到楼层标识', track: 'physical', fromZone: 'food', toZone: 'hall' }),
    makeEvent(2, { actionLabel: '等待叫号', track: 'physical', durationSec: 600, endSec: 800, outcome: 'waiting' }),
    makeEvent(3, { actionLabel: '切换点评 App 查找排队信息', objectIds: ['点评 App'], taskId: 'task-transfer', goalId: 'goal-order' }),
    makeEvent(4, { actionLabel: '复制订单号并返回小程序', objectIds: ['剪贴板', '商场小程序'], taskId: 'task-transfer', goalId: 'goal-order' }),
    makeEvent(5, { actionLabel: '手动输入车牌及订单信息', objectIds: ['商场小程序'], taskId: 'task-transfer', goalId: 'goal-order' }),
    makeEvent(6, { actionLabel: '发现等待超过容忍阈值', track: 'cognitive', outcome: 'partial', stateDelta: { goalChanged: true } }),
    makeEvent(7, { actionLabel: '反复协调餐厅选择', track: 'social', durationSec: 35, endSec: 735, outcome: 'partial' }),
  ];
  const result = gaps.detect(run(events));
  const rules = new Set(result.map(candidate => candidate.ruleId));
  for (const expected of ['failure-recovery', 'long-wait', 'touchpoint-transfer', 'goal-change', 'space-backtrack', 'coordination-conflict']) assert.ok(rules.has(expected), expected);
  const eventIds = new Set(events.map(item => item.eventId));
  assert.ok(result.every(candidate => candidate.eventIds.length > 0 && candidate.eventIds.every(id => eventIds.has(id))));
  assert.ok(result.every(candidate => candidate.affectedAgentIds.includes('A001') && candidate.ruleVersion && candidate.evidence.length));
});

test('uses the individual tolerance threshold and ignores legacy gap labels', () => {
  const quiet = makeEvent(0, { actionLabel: '与朋友用餐', track: 'social', durationSec: 2400, endSec: 2400, gap: '协作缺口' });
  const shortWait = makeEvent(1, { actionLabel: '等待叫号', track: 'physical', durationSec: 120, endSec: 220, outcome: 'waiting' });
  const longWait = makeEvent(2, { actionLabel: '等待队列更新', track: 'physical', durationSec: 600, endSec: 800, outcome: 'waiting' });
  const result = gaps.detect(run([quiet, shortWait, longWait], 5));
  assert.equal(result.some(candidate => candidate.eventIds.includes(quiet.eventId)), false);
  assert.equal(result.some(candidate => candidate.eventIds.includes(shortWait.eventId)), false);
  assert.equal(result.some(candidate => candidate.ruleId === 'long-wait' && candidate.eventIds.includes(longWait.eventId)), true);
});

test('returns no Gap candidates for an event stream without matching detector rules', () => {
  const events = [makeEvent(0, { actionLabel: '浏览书架', track: 'physical' }), makeEvent(1, { actionLabel: '与朋友交谈', track: 'social' })];
  assert.deepEqual(gaps.detect(run(events)), []);
});
