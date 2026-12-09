/* global module */
(function attachSelectors(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasSelectors = api;
})(globalThis, function createSelectors(root) {
  const zonePoints = {
    entry: [0, 5], parking: [1.8, 7.8], lift: [4.5, 6.5], hall: [5, 4.5],
    food: [2.2, 1.7], cafe: [6.8, 1.7], shop: [8, 5.4], exit: [10, 7.5],
  };

  function getCurrentEvent(agent, timeSec) {
    if (!agent || !Array.isArray(agent.events)) return null;
    return agent.events.find(event => timeSec >= event.startSec && timeSec < event.endSec) || null;
  }

  function getAgentState(agent, timeSec) {
    if (!agent || !agent.events.length) return { status: 'unavailable', event: null, zone: null, position: null };
    const first = agent.events[0];
    const last = agent.events.at(-1);
    if (timeSec < agent.startSec) return { status: 'before-entry', event: null, zone: first.fromZone, position: zonePoints[first.fromZone] };
    if (timeSec >= agent.endSec) return { status: 'departed', event: null, zone: last.toZone, position: zonePoints[last.toZone] };
    const event = getCurrentEvent(agent, timeSec);
    if (!event) {
      const previous = [...agent.events].reverse().find(item => item.endSec <= timeSec);
      const zone = previous ? previous.toZone : first.fromZone;
      return { status: 'active', event: null, zone, position: zonePoints[zone] };
    }
    let position = zonePoints[event.toZone];
    if (event.track === 'physical' && event.fromZone !== event.toZone) {
      const start = zonePoints[event.fromZone];
      const end = zonePoints[event.toZone];
      const ratio = Math.max(0, Math.min(1, (timeSec - event.startSec) / event.durationSec));
      position = [start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio];
    }
    return { status: 'active', event, zone: event.toZone, position };
  }

  function visitDurationSec(agent) {
    return agent ? Math.max(0, agent.endSec - agent.startSec) : 0;
  }

  function buildActivityTree(agent) {
    const activities = [];
    const byActivity = new Map();
    for (const event of agent.events) {
      let activity = byActivity.get(event.activityId);
      if (!activity) {
        activity = { activityId: event.activityId, label: event.activityLabel, startSec: event.startSec, endSec: event.endSec, tasks: [] };
        byActivity.set(event.activityId, activity);
        activities.push(activity);
      }
      activity.endSec = Math.max(activity.endSec, event.endSec);
      let task = activity.tasks.find(item => item.taskId === event.taskId);
      if (!task) {
        task = { taskId: event.taskId, label: event.taskLabel, startSec: event.startSec, endSec: event.endSec, events: [] };
        activity.tasks.push(task);
      }
      task.endSec = Math.max(task.endSec, event.endSec);
      task.events.push(event);
    }
    return { agentId: agent.agentId, startSec: agent.startSec, endSec: agent.endSec, activities };
  }

  function filterEvents(events, filters = {}) {
    const query = String(filters.query || '').trim().toLocaleLowerCase();
    const gapIds = filters.gapEventIds ? new Set(filters.gapEventIds) : null;
    return events.filter(event => {
      if (filters.track && filters.track !== 'all' && event.track !== filters.track) return false;
      if (filters.taskId && filters.taskId !== 'all' && event.taskId !== filters.taskId && event.activityId !== filters.taskId) return false;
      if (filters.outcome && filters.outcome !== 'all' && event.outcome !== filters.outcome) return false;
      if (filters.gapOnly && (!gapIds || !gapIds.has(event.eventId))) return false;
      if (query) {
        const haystack = [event.actionLabel, event.goal, event.taskLabel, event.activityLabel, ...event.objectIds].join(' ').toLocaleLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function populationStatus(run, timeSec) {
    return run.agents.reduce((counts, agent) => {
      const { status } = getAgentState(agent, timeSec);
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, { 'before-entry': 0, active: 0, departed: 0 });
  }

  const lanes = [
    ['space', '空间'], ['physical', '身体行为'], ['digital', '数字行为'],
    ['cognitive', '认知状态'], ['social', '社会协作'], ['service', '服务触点'],
  ];

  function buildTimelineTracks(events) {
    return lanes.map(([id, label]) => ({
      id, label,
      intervals: events.filter(event => id === 'space' || event.track === id).map(event => ({
        eventId: event.eventId, startSec: event.startSec, endSec: event.endSec,
        durationSec: event.durationSec, track: id,
        fromZone: event.fromZone, toZone: event.toZone,
        label: event.actionLabel, outcome: event.outcome,
      })),
    }));
  }

  return { getCurrentEvent, getAgentState, visitDurationSec, buildActivityTree, filterEvents, populationStatus, buildTimelineTracks, lanes, zonePoints };
});
