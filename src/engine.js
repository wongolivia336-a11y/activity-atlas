/* global module */
(function attachEngine(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasEngine = api;
})(globalThis, function createEngine(root) {
  const schema = root.AtlasSchema || (typeof require === 'function' ? require('./schema.js') : null);
  const v02 = root.AtlasV02 || (typeof require === 'function' ? require('./legacy-engine.js') : null);
  if (!schema || !v02) throw new Error('Load schema.js and legacy-engine.js before engine.js');

  const tracks = { '身体': 'physical', '数字': 'digital', '认知': 'cognitive', '协作': 'social', '服务': 'service' };
  const pad = (value, width = 3) => String(value).padStart(width, '0');
  const hash = value => {
    let result = 2166136261;
    for (const char of String(value)) result = Math.imul(result ^ char.charCodeAt(0), 16777619);
    return (result >>> 0).toString(36);
  };
  const deepClone = value => JSON.parse(JSON.stringify(value));

  function makeEvent(source, agentId, runId, previous, group) {
    const sequence = ++group.sequence;
    if (group.phase !== source.phase) {
      group.phase = source.phase;
      group.activity = `${runId}:${agentId}:A${pad(++group.activityIndex)}`;
      group.taskIndex = 0;
      group.goal = null;
    }
    if (group.goal !== source.goal) {
      group.goal = source.goal;
      group.task = `${runId}:${agentId}:T${pad(++group.taskIndex)}-${pad(group.activityIndex)}`;
    }
    const eventId = `${runId}:${agentId}:E${pad(sequence, 4)}`;
    const fromZone = schema.zones.has(source.from) ? source.from : 'entry';
    const toZone = schema.zones.has(source.location) ? source.location : fromZone;
    const goalId = `${runId}:${agentId}:G${hash(source.goal)}`;
    const track = tracks[source.track] || 'physical';
    const trigger = source.reason && source.reason !== '推进当前任务'
      ? source.reason
      : previous ? `阶段规则：${previous.actionLabel} 结束后继续当前目标` : '本次到访初始化';
    return {
      schemaVersion: '0.3', runId, agentId, eventId,
      parentId: group.task, activityId: group.activity, activityLabel: source.phase,
      taskId: group.task, taskLabel: source.goal, goalId,
      actionType: `${track}.${hash(source.action)}`, actionLabel: source.action, track,
      startSec: source.start, endSec: source.end, durationSec: source.duration,
      fromZone, toZone, objectIds: source.object ? [source.object] : [],
      preconditions: previous ? [`${previous.eventId} 已结束，可按规则继续`] : ['本次到访初始状态已创建'],
      observations: [], goal: source.goal, trigger,
      outcome: schema.mapV02Outcome(source.result),
      stateDelta: {
        location: { from: fromZone, to: toZone },
        goalChanged: source.result === '计划改变',
        resultLabel: source.result,
      },
      dependsOn: previous ? [previous.eventId] : [],
      provenance: [{ kind: 'synthetic', ref: 'synthetic_rule_v0.2', note: '从 V0.2 规则生成器迁移；非真人观察或研究结果' }],
    };
  }

  function run(inputConfig = {}, policy = 'baseline', runId) {
    const config = { ...v02.defaults, ...deepClone(inputConfig) };
    config.count = Math.max(1, Math.min(100, Math.round(Number(config.count) || 1)));
    config.seed = Math.max(0, Math.min(999999, Math.round(Number(config.seed) || 0)));
    const selectedPolicy = ['baseline', 'smart', 'robot'].includes(policy) ? policy : 'baseline';
    const id = runId || `run-${config.seed}-${selectedPolicy}-${config.count}`;
    const legacyAgents = v02.generate(config, selectedPolicy);
    const agents = legacyAgents.map((legacy, index) => {
      const agentId = `A${pad(index + 1)}`;
      const group = { sequence: 0, phase: null, activityIndex: 0, taskIndex: 0, goal: null, activity: null, task: null };
      let previous = null;
      const events = legacy.events.map(source => {
        const event = makeEvent(source, agentId, id, previous, group);
        previous = event;
        return event;
      });
      const startSec = events[0].startSec;
      const endSec = events.at(-1).endSec;
      return {
        id: legacy.id, agentId, startSec, endSec, visitDurationSec: endSec - startSec,
        traits: deepClone(legacy.traits), switched: Boolean(legacy.switched), events,
      };
    });
    const events = agents.flatMap(agent => agent.events);
    const run = {
      manifest: {
        schemaVersion: '0.3', runId: id, modelVersion: 'v0.2-rules-normalized-v0.3',
        policy: selectedPolicy, seed: config.seed, parameters: deepClone(config),
        sourceMode: 'synthetic', mapVersion: 'mall-001-zones-v1',
      },
      agents, events,
      metrics: {
        agentCount: agents.length, eventCount: events.length,
        meanVisitDurationSec: agents.reduce((sum, agent) => sum + agent.visitDurationSec, 0) / agents.length,
        switchedAgentCount: agents.filter(agent => agent.switched).length,
      },
    };
    const validation = schema.validateRun(run);
    if (!validation.valid) throw new Error(`Generated run failed schema validation: ${validation.errors.join('; ')}`);
    return run;
  }

  return { run, defaults: deepClone(v02.defaults), zones: deepClone(v02.zones) };
});
