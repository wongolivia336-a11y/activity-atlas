/* global module */
(function attachGaps(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasGaps = api;
})(globalThis, function createGaps() {
  const version = '1.0.0';
  const hash = value => {
    let result = 2166136261;
    for (const char of String(value)) result = Math.imul(result ^ char.charCodeAt(0), 16777619);
    return (result >>> 0).toString(36);
  };
  const formatClock = seconds => {
    const time = Math.floor(seconds) + 18 * 3600;
    return [Math.floor(time / 3600) % 24, Math.floor(time / 60) % 60].map(part => String(part).padStart(2, '0')).join(':');
  };

  function detect(run) {
    if (!run || !Array.isArray(run.agents)) return [];
    const candidates = [];
    const seen = new Set();
    const rules = {
      'failure-recovery': { category: '流程缺口', title: '失败与恢复', condition: '事件结果为 failure；记录紧邻的同任务恢复事件作为上下文。' },
      'long-wait': { category: '时间缺口', title: '超过个体阈值的等待', condition: '动作属于等待，且持续时间超过 max(5 分钟, 个体排队容忍时间)。' },
      'touchpoint-transfer': { category: '触点缺口', title: '跨触点信息搬运', condition: '同目标、同任务中出现跨应用切换、复制或手动搬运动作。' },
      'goal-change': { category: '信息缺口', title: '活动目标发生变化', condition: '状态变化记录目标调整，或事件结果明确写出计划改变。' },
      'space-backtrack': { category: '空间缺口', title: '路径折返', condition: '连续移动回到前一空间区域，或动作明确记录折返。' },
      'repeated-action': { category: '流程缺口', title: '同任务重复操作', condition: '同目标和任务内相邻两次执行同一原子行为。' },
      'coordination-conflict': { category: '协作缺口', title: '需要反复协调的协作', condition: '协作轨出现反复协调、意见冲突等动作，且结果未成功。' },
    };

    function add(ruleId, events, hypothesis, counterEvidence = [], thresholdSec = null) {
      const relevant = [...new Map(events.filter(Boolean).map(event => [event.eventId, event])).values()];
      if (!relevant.length) return;
      const eventIds = relevant.map(event => event.eventId).sort();
      const identity = `${run.manifest.runId}|${ruleId}|${eventIds.join('|')}`;
      if (seen.has(identity)) return;
      seen.add(identity);
      const rule = rules[ruleId];
      const affectedAgentIds = [...new Set(relevant.map(event => event.agentId))];
      candidates.push({
        gapId: `${run.manifest.runId}:gap:${ruleId}:${hash(eventIds.join('|'))}`,
        runId: run.manifest.runId, category: rule.category, ruleId, ruleVersion: version,
        ruleTitle: rule.title, detectionCondition: rule.condition,
        eventIds, affectedAgentIds, hypothesis,
        evidence: relevant.map(event => `${formatClock(event.startSec)}–${formatClock(event.endSec)} ${event.actionLabel}（${event.outcome}）`),
        counterEvidence: counterEvidence.map(event => `${formatClock(event.startSec)} ${event.actionLabel}（${event.outcome}）`),
        burdenSec: relevant.reduce((sum, event) => sum + event.durationSec, 0),
        thresholdSec, status: 'candidate', reviewerNote: '',
        provenance: [{ kind: 'synthetic', ref: `gap-detector-${version}`, note: '可解释规则对合成事件流的候选标记，不是用户需求事实' }],
      });
    }

    for (const agent of run.agents) {
      const events = [...agent.events].sort((a, b) => a.startSec - b.startSec || a.eventId.localeCompare(b.eventId));
      const byTaskGoal = new Map();
      for (let index = 0; index < events.length; index += 1) {
        const event = events[index];
        const next = events[index + 1];
        const previous = events[index - 1];
        if (event.outcome === 'failure') {
          const recovery = next && next.taskId === event.taskId ? [event, next] : [event];
          const counter = recovery.length > 1 && recovery[1].outcome === 'success' ? [recovery[1]] : [];
          add('failure-recovery', recovery, '出现失败结果；后续事件用于判断是否恢复，不能据此断定存在服务需求。', counter);
        }

        const waitThreshold = Math.max(300, Math.round((Number(agent.traits && agent.traits.patience) || Number(run.manifest.parameters && run.manifest.parameters.patience) || 5) * 60));
        if ((event.outcome === 'waiting' || /等待/.test(event.actionLabel)) && event.durationSec > waitThreshold) {
          add('long-wait', [event], `等待持续 ${event.durationSec} 秒，超过个体阈值 ${waitThreshold} 秒。`, [], waitThreshold);
        }

        if (event.stateDelta && event.stateDelta.goalChanged || event.stateDelta && event.stateDelta.resultLabel === '计划改变') {
          add('goal-change', [event, next && next.goalId !== event.goalId ? next : null], '事件记录目标重规划；该变化可能是适应性选择，也可能增加了任务成本。');
        }

        if (previous && previous.taskId === event.taskId && previous.goalId === event.goalId) {
          if (previous.actionType === event.actionType || previous.actionLabel === event.actionLabel) {
            add('repeated-action', [previous, event], '同一任务中连续执行相同动作；需要结合情境判断是必要确认还是返工。');
          }
          if (previous.track === 'physical' && event.track === 'physical' && previous.fromZone === event.toZone && previous.toZone === event.fromZone && previous.fromZone !== previous.toZone) {
            add('space-backtrack', [previous, event], '连续移动回到前一空间区域；需结合探索目标和路线约束人工复核。');
          }
        }
        if (event.track === 'physical' && /折返|绕行|返回/.test(event.actionLabel)) {
          add('space-backtrack', [previous, event], '动作标签记录折返或绕行；检测器不判断此移动是否不必要。');
        }
        if (event.track === 'social' && /反复协调|意见不一致|协调失败|多次询问/.test(event.actionLabel) && event.outcome !== 'success') {
          add('coordination-conflict', [event, previous && previous.track === 'social' ? previous : null], '协作事件未以成功结果结束；需要对照参与者自述，避免把正常协商算作负担。');
        }

        const key = `${event.taskId}|${event.goalId}`;
        if (!byTaskGoal.has(key)) byTaskGoal.set(key, []);
        byTaskGoal.get(key).push(event);
      }

      for (const related of byTaskGoal.values()) {
        const transfer = related.filter(event => event.track === 'digital' && /切换|复制|粘贴|手动输入|返回.*小程序|跨/.test(event.actionLabel));
        const objects = new Set(related.filter(event => event.track === 'digital').flatMap(event => event.objectIds));
        if (transfer.length >= 2 && objects.size >= 2) {
          add('touchpoint-transfer', transfer, '同一目标涉及多个数字触点并出现信息搬运动作；是否造成额外负担仍待审核。');
        }
      }
    }

    return candidates.sort((a, b) => a.eventIds[0].localeCompare(b.eventIds[0]) || a.ruleId.localeCompare(b.ruleId));
  }

  return { version, detect };
});
