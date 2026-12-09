/* global module */
(function attachExports(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasExports = api;
})(globalThis, function createExports() {
  const reviewFor = (reviews, candidate) => reviews[`${candidate.runId}::${candidate.gapId}`] || null;

  function snapshot(run, candidates = [], reviews = {}) {
    if (!run) throw new Error('No applied run is available to export');
    const gaps = candidates.map(candidate => {
      const review = reviewFor(reviews, candidate);
      return { ...candidate, status: review ? review.status : candidate.status, reviewerNote: review ? review.note : (candidate.reviewerNote || '') };
    });
    return {
      schemaVersion: '0.3', source: 'synthetic_rule_based', manifest: run.manifest,
      parameters: run.manifest.parameters, policy: run.manifest.policy,
      metrics: run.metrics, agents: run.agents, events: run.events, gaps,
    };
  }

  function toJSON(run, candidates = [], reviews = {}) {
    return JSON.stringify(snapshot(run, candidates, reviews), null, 2);
  }

  function toCSV(run, candidates = [], reviews = {}) {
    if (!run || !Array.isArray(run.events) || run.events.length === 0) throw new Error('No events are available to export');
    const gapByEvent = new Map();
    for (const candidate of candidates) {
      const review = reviewFor(reviews, candidate);
      const item = `${candidate.gapId} | ${candidate.ruleId} [${review ? review.status : candidate.status}]`;
      for (const eventId of candidate.eventIds) gapByEvent.set(eventId, [...(gapByEvent.get(eventId) || []), item]);
    }
    const columns = [
      'schemaVersion', 'runId', 'agentId', 'eventId', 'activityId', 'activityLabel', 'taskId', 'taskLabel', 'goalId',
      'actionType', 'actionLabel', 'track', 'startSec', 'endSec', 'durationSec', 'fromZone', 'toZone', 'objectIds',
      'preconditions', 'observations', 'goal', 'trigger', 'outcome', 'stateDelta', 'dependsOn', 'provenance', 'gapCandidates',
    ];
    const encode = value => {
      const plain = Array.isArray(value) || (value && typeof value === 'object') ? JSON.stringify(value) : String(value ?? '');
      return `"${plain.replaceAll('"', '""')}"`;
    };
    const rows = run.events.map(event => columns.map(column => encode(column === 'gapCandidates' ? gapByEvent.get(event.eventId) || [] : event[column])).join(','));
    return `\ufeff${columns.join(',')}\n${rows.join('\n')}`;
  }

  return { snapshot, toJSON, toCSV };
});
