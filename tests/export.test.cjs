const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/engine.js');
const exportsApi = require('../src/exports.js');

test('JSON and CSV exports use the applied run snapshot and include source evidence links', () => {
  const run = engine.run({ ...engine.defaults, count: 2, patience: 35 }, 'baseline', 'export-run');
  const candidate = {
    gapId: 'export-run:gap:test', runId: run.manifest.runId, category: '流程缺口', ruleId: 'failure-recovery',
    ruleVersion: '1.0.0', eventIds: [run.events[0].eventId], affectedAgentIds: [run.events[0].agentId],
    hypothesis: '检查失败后的恢复', evidence: ['evidence'], counterEvidence: [], burdenSec: 10, status: 'candidate',
    provenance: [{ kind: 'synthetic', ref: 'gap-detector-1.0.0', note: '合成候选' }],
  };
  const reviews = { [`${run.manifest.runId}::${candidate.gapId}`]: { status: 'rejected', note: '需要真人资料复核', updatedAt: '2026-01-01T00:00:00.000Z' } };
  const json = JSON.parse(exportsApi.toJSON(run, [candidate], reviews));
  const csv = exportsApi.toCSV(run, [candidate], reviews);
  assert.deepEqual(json.manifest.parameters, run.manifest.parameters);
  assert.equal(json.gaps[0].status, 'rejected');
  assert.equal(json.gaps[0].reviewerNote, '需要真人资料复核');
  assert.match(csv.split('\n')[0], /eventId/);
  assert.match(csv, new RegExp(run.events[0].eventId.replaceAll(':', '\\:')));
  assert.match(csv, /failure-recovery/);
  assert.match(csv, /rejected/);
});
