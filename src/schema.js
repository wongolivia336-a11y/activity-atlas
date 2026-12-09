/* global module */
(function attachSchema(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasSchema = api;
})(globalThis, function createSchema() {
  /** @typedef {'physical'|'digital'|'cognitive'|'social'|'service'} BehaviorTrack */
  /** @typedef {'success'|'failure'|'partial'|'cancelled'|'waiting'} EventOutcome */
  /** @typedef {{kind:'observed'|'self_report'|'literature'|'synthetic'|'hypothesis', ref?:string, note?:string}} Provenance */
  /**
   * @typedef {object} BehaviorEvent
   * @property {'0.3'} schemaVersion
   * @property {string} runId
   * @property {string} agentId
   * @property {string} eventId
   * @property {string|null} parentId
   * @property {string} activityId
   * @property {string} taskId
   * @property {string} goalId
   * @property {string} actionType
   * @property {string} actionLabel
   * @property {BehaviorTrack} track
   * @property {number} startSec
   * @property {number} endSec
   * @property {number} durationSec
   * @property {string} fromZone
   * @property {string} toZone
   * @property {string[]} objectIds
   * @property {string[]} preconditions
   * @property {string[]} observations
   * @property {string} goal
   * @property {string} trigger
   * @property {EventOutcome} outcome
   * @property {Record<string, unknown>} stateDelta
   * @property {string[]} dependsOn
   * @property {Provenance[]} provenance
   */

  const zones = new Set(['entry', 'parking', 'lift', 'hall', 'food', 'cafe', 'shop', 'exit']);
  const tracks = new Set(['physical', 'digital', 'cognitive', 'social', 'service']);
  const outcomes = new Set(['success', 'failure', 'partial', 'cancelled', 'waiting']);
  const provenanceKinds = new Set(['observed', 'self_report', 'literature', 'synthetic', 'hypothesis']);
  const requiredStringFields = [
    'runId', 'agentId', 'eventId', 'activityId', 'activityLabel', 'taskId', 'taskLabel', 'goalId', 'actionType', 'actionLabel',
    'fromZone', 'toZone', 'goal', 'trigger',
  ];

  function validateEvent(event, path = 'event') {
    const errors = [];
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      return { valid: false, errors: [`${path} must be an object`] };
    }
    if (event.schemaVersion !== '0.3') errors.push(`${path}.schemaVersion must be 0.3`);
    for (const key of requiredStringFields) {
      if (typeof event[key] !== 'string' || event[key].trim() === '') errors.push(`${path}.${key} is required`);
    }
    if (!(event.parentId === null || (typeof event.parentId === 'string' && event.parentId.length > 0))) {
      errors.push(`${path}.parentId must be a string or null`);
    }
    if (!tracks.has(event.track)) errors.push(`${path}.track is invalid`);
    if (!outcomes.has(event.outcome)) errors.push(`${path}.outcome is invalid`);
    if (!Number.isFinite(event.startSec) || event.startSec < 0) errors.push(`${path}.startSec must be a non-negative number`);
    if (!Number.isFinite(event.endSec) || !Number.isFinite(event.durationSec) || event.durationSec <= 0) {
      errors.push(`${path}.duration must be a positive number`);
    } else if (Math.abs((event.endSec - event.startSec) - event.durationSec) > 1e-6) {
      errors.push(`${path}.duration must equal endSec - startSec`);
    }
    if (!zones.has(event.fromZone)) errors.push(`${path}.fromZone is invalid`);
    if (!zones.has(event.toZone)) errors.push(`${path}.toZone is invalid`);
    for (const key of ['objectIds', 'preconditions', 'observations', 'dependsOn']) {
      if (!Array.isArray(event[key]) || event[key].some(item => typeof item !== 'string')) errors.push(`${path}.${key} must be a string array`);
    }
    if (!event.stateDelta || typeof event.stateDelta !== 'object' || Array.isArray(event.stateDelta)) {
      errors.push(`${path}.stateDelta must be an object`);
    }
    if (!Array.isArray(event.provenance) || event.provenance.length === 0 || event.provenance.some(
      item => !item || !provenanceKinds.has(item.kind) || (item.ref !== undefined && typeof item.ref !== 'string') || (item.note !== undefined && typeof item.note !== 'string'),
    )) errors.push(`${path}.provenance must include a valid source`);
    if (Object.prototype.hasOwnProperty.call(event, 'gap')) errors.push(`${path}.gap is forbidden; Gap detection must run independently`);
    return { valid: errors.length === 0, errors };
  }

  function validateRun(run) {
    const errors = [];
    if (!run || typeof run !== 'object') return { valid: false, errors: ['run must be an object'] };
    if (!run.manifest || run.manifest.schemaVersion !== '0.3') errors.push('run.manifest.schemaVersion must be 0.3');
    if (!run.manifest || typeof run.manifest.runId !== 'string' || run.manifest.runId.length === 0) errors.push('run.manifest.runId is required');
    if (!Array.isArray(run.agents) || run.agents.length === 0) errors.push('run.agents must contain at least one agent');
    if (!Array.isArray(run.events) || run.events.length === 0) errors.push('run.events must contain at least one event');
    if (errors.length) return { valid: false, errors };

    const agentIds = new Set();
    for (const agent of run.agents) {
      if (!agent || typeof agent.agentId !== 'string' || agent.agentId.length === 0) errors.push('each agent needs an agentId');
      else if (agentIds.has(agent.agentId)) errors.push(`duplicate agentId ${agent.agentId}`);
      else agentIds.add(agent.agentId);
      if (!Array.isArray(agent.events)) errors.push(`agent ${agent && agent.agentId} needs an events array`);
    }
    const eventIds = new Set();
    for (let i = 0; i < run.events.length; i += 1) {
      const item = run.events[i];
      const result = validateEvent(item, `run.events[${i}]`);
      errors.push(...result.errors);
      if (item && typeof item.eventId === 'string') {
        if (eventIds.has(item.eventId)) errors.push(`duplicate eventId ${item.eventId}`);
        eventIds.add(item.eventId);
        if (item.runId !== run.manifest.runId) errors.push(`event ${item.eventId} belongs to a different run`);
        if (!agentIds.has(item.agentId)) errors.push(`event ${item.eventId} references a missing agent`);
      }
    }
    for (const item of run.events) {
      if (item && Array.isArray(item.dependsOn)) {
        for (const dependencyId of item.dependsOn) if (!eventIds.has(dependencyId)) errors.push(`event ${item.eventId} references missing dependency ${dependencyId}`);
      }
    }
    for (const agent of run.agents) {
      if (Array.isArray(agent.events)) {
        for (const item of agent.events) if (!eventIds.has(item.eventId)) errors.push(`agent ${agent.agentId} contains an event missing from run.events`);
      }
    }
    return { valid: errors.length === 0, errors };
  }

  function mapV02Outcome(result) {
    const value = String(result || '').trim();
    if (value.includes('超时') || value.includes('失败') || value.includes('未找到')) return 'failure';
    if (value.includes('计划改变') || value.includes('不确定') || value.includes('信息不完整') || value.includes('部分')) return 'partial';
    if (value.includes('等待')) return 'waiting';
    if (value.includes('取消')) return 'cancelled';
    return 'success';
  }

  return { zones, tracks, outcomes, validateEvent, validateRun, mapV02Outcome };
});
