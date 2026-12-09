/* global module */
(function attachMicroscope(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasMicroscope = api;
})(globalThis, function createMicroscope(root) {
  const selectors = root.AtlasSelectors || (typeof require === 'function' ? require('./selectors.js') : null);
  const world = root.AtlasWorldRenderer || (typeof require === 'function' ? require('./world-renderer.js') : null);
  if (!selectors || !world) throw new Error('Load selectors.js and world-renderer.js before microscope.js');

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const clock = seconds => {
    const total = Math.floor(seconds) + 18 * 3600;
    return [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60].map(value => String(value).padStart(2, '0')).join(':');
  };
  const duration = value => value >= 60 ? `${Math.floor(value / 60)}m ${String(Math.floor(value % 60)).padStart(2, '0')}s` : `${value}s`;
  const outcomeNames = { success: '完成', failure: '失败', partial: '部分完成', cancelled: '已取消', waiting: '等待' };
  const statusNames = { 'before-entry': '未入场', active: '活动中', departed: '已离场', unavailable: '不可用' };
  const scaleNames = [['population', '群体'], ['individual', '个体'], ['activity', '活动'], ['task', '任务'], ['event', '原子行为']];

  function selectedAgent(run, state) {
    return run.agents.find(agent => agent.agentId === state.selected.agentId) || run.agents[0];
  }

  function scopeEvents(run, state) {
    const scale = state.selected.scale;
    if (scale === 'population') return run.events;
    const agent = selectedAgent(run, state);
    if (!agent) return [];
    if (scale === 'individual') return agent.events;
    if (scale === 'activity') return agent.events.filter(event => event.activityId === state.selected.activityId);
    if (scale === 'task') return agent.events.filter(event => event.taskId === state.selected.taskId);
    return agent.events.filter(event => event.eventId === state.selected.eventId);
  }

  function renderTree(run, state, candidates) {
    const agent = selectedAgent(run, state);
    const populationGapIds = new Set(candidates.flatMap(candidate => candidate.affectedAgentIds));
    const trail = scaleNames.map(([scale, label]) => {
      const currentIndex = scaleNames.findIndex(item => item[0] === state.selected.scale);
      const index = scaleNames.findIndex(item => item[0] === scale);
      if (index > currentIndex) return '';
      return `<button class="crumb ${scale === state.selected.scale ? 'active' : ''}" data-action="select-scale" data-scale="${scale}">${label}</button>`;
    }).filter(Boolean).join('<span class="crumb-sep">›</span>');

    let rows = '';
    if (state.selected.scale === 'population') {
      rows = run.agents.map(person => {
        const personState = selectors.getAgentState(person, state.playheadSec);
        const count = person.events.filter(event => candidates.some(candidate => candidate.eventIds.includes(event.eventId))).length;
        return `<button class="tree-row agent-row ${person.agentId === agent.agentId ? 'selected' : ''}" data-action="select-agent" data-agent-id="${person.agentId}"><span class="tree-icon">${personState.status === 'active' ? '▣' : '□'}</span><span class="tree-main"><strong>${person.agentId}</strong><small>${statusNames[personState.status]} · ${person.events.length} 行为 · ${count} 条证据事件</small></span><span class="tree-tail">${clock(person.startSec)}</span></button>`;
      }).join('');
    } else if (state.selected.scale === 'individual') {
      const tree = selectors.buildActivityTree(agent);
      rows = tree.activities.map(activity => `<button class="tree-row" data-action="select-activity" data-activity-id="${activity.activityId}"><span class="tree-icon">▰</span><span class="tree-main"><strong>${escapeHtml(activity.label)}</strong><small>${activity.tasks.length} 个任务 · ${clock(activity.startSec)}–${clock(activity.endSec)}</small></span><span class="tree-tail">${activity.tasks.reduce((sum, task) => sum + task.events.length, 0)}</span></button>`).join('');
    } else if (state.selected.scale === 'activity') {
      const activity = selectors.buildActivityTree(agent).activities.find(item => item.activityId === state.selected.activityId);
      rows = activity ? activity.tasks.map(task => `<button class="tree-row" data-action="select-task" data-task-id="${task.taskId}"><span class="tree-icon">▱</span><span class="tree-main"><strong>${escapeHtml(task.label)}</strong><small>${clock(task.startSec)}–${clock(task.endSec)}</small></span><span class="tree-tail">${task.events.length}</span></button>`).join('') : '<p class="note">选择一项活动以查看任务。</p>';
    } else if (state.selected.scale === 'task') {
      const taskEvents = agent.events.filter(event => event.taskId === state.selected.taskId);
      rows = taskEvents.map(event => `<button class="tree-row atom-row ${state.selected.eventId === event.eventId ? 'selected' : ''}" data-action="select-event" data-event-id="${event.eventId}"><span class="tree-icon">·</span><span class="tree-main"><strong>${escapeHtml(event.actionLabel)}</strong><small>${clock(event.startSec)} · ${duration(event.durationSec)}</small></span><span class="tree-tail">${escapeHtml(outcomeNames[event.outcome])}</span></button>`).join('');
    } else {
      const event = run.events.find(item => item.eventId === state.selected.eventId);
      rows = event ? `<button class="tree-row atom-row selected" data-action="select-event" data-event-id="${event.eventId}"><span class="tree-icon">●</span><span class="tree-main"><strong>${escapeHtml(event.actionLabel)}</strong><small>${clock(event.startSec)}–${clock(event.endSec)} · ${duration(event.durationSec)}</small></span></button>` : '<p class="note">当前时刻没有活动中的原子行为。</p>';
    }
    return `<section class="window tree-window"><div class="titlebar">01 / Behavior Tree · 行为层级<span>□</span></div><div class="inner tree-inner"><div class="scale-crumbs" aria-label="语义缩放">${trail}</div><div class="tree-context"><strong>${state.selected.scale === 'population' ? `人群 / ${run.agents.length} agents` : `${agent.agentId} / ${statusNames[selectors.getAgentState(agent, state.playheadSec).status]}`}</strong><small>由当前运行数据聚合 · 点选可下钻</small></div><div class="tree-list">${rows || '<p class="note">此筛选下没有匹配行为。</p>'}</div><div class="tree-foot mono">${populationGapIds.size} 人涉及候选证据</div></div></section>`;
  }

  function compressedTime(value, waits) {
    let removed = 0;
    for (const wait of waits) {
      const length = wait.endSec - wait.startSec;
      const compressed = Math.min(length, Math.max(45, Math.round(length * .16)));
      if (value >= wait.endSec) removed += length - compressed;
      else if (value > wait.startSec) return wait.startSec - removed + ((value - wait.startSec) / length) * compressed;
      else break;
    }
    return value - removed;
  }

  function renderTimeline(run, state, candidates) {
    const scope = scopeEvents(run, state);
    const gapEventIds = new Set(candidates.flatMap(candidate => candidate.eventIds));
    const filtered = selectors.filterEvents(scope, { ...state.filters, gapEventIds });
    const agent = selectedAgent(run, state);
    const waitSource = state.selected.scale === 'population' ? [] : scope.filter(event => /等待/.test(event.actionLabel) || event.outcome === 'waiting');
    const waits = state.foldWaits ? waitSource.filter(event => event.durationSec > 300).map(event => ({ startSec: event.startSec, endSec: event.endSec })) : [];
    const timePosition = value => compressedTime(value, waits);
    const pxPerMinute = Math.max(3, Math.min(36, Number(state.timelineZoom) || 12));
    const pxPerSec = pxPerMinute / 60;
    const maxTime = Math.max(...run.agents.map(item => item.endSec), 60);
    const timelineWidth = Math.max(720, timePosition(maxTime) * pxPerSec + 40);
    const ticks = [];
    for (let sec = 0; sec <= maxTime; sec += 600) ticks.push(`<span class="tick" style="left:${Math.round(timePosition(sec) * pxPerSec)}px">${clock(sec).slice(0, 5)}</span>`);
    if (Math.floor(maxTime / 600) * 600 < maxTime) ticks.push(`<span class="tick" style="left:${Math.round(timePosition(maxTime) * pxPerSec)}px">${clock(maxTime).slice(0, 5)}</span>`);
    const laneRows = selectors.lanes.map(([id, label]) => {
      const items = filtered.filter(event => id === 'space' || event.track === id);
      const blocks = items.map(event => {
        const x = Math.round(timePosition(event.startSec) * pxPerSec);
        const width = Math.max(2, Math.round((timePosition(event.endSec) - timePosition(event.startSec)) * pxPerSec));
        const personIndex = Number(event.agentId.slice(1)) || 0;
        const top = state.selected.scale === 'population' ? `${(personIndex % 4) * 9 + 3}px` : '5px';
        const category = candidates.filter(candidate => candidate.eventIds.includes(event.eventId)).map(candidate => candidate.category).join('、');
        const zoneLabel = event.fromZone === event.toZone ? event.toZone : `${event.fromZone} → ${event.toZone}`;
        const title = `${event.eventId}\n${clock(event.startSec)}–${clock(event.endSec)} · ${duration(event.durationSec)}\n${event.actionLabel}\n${outcomeNames[event.outcome]} · ${zoneLabel}${category ? `\n候选 Gap：${category}` : ''}`;
        const label = width > 66 ? escapeHtml(event.actionLabel.slice(0, 16)) : '';
        return `<button class="timeline-block ${event.eventId === state.selected.eventId ? 'selected' : ''} ${gapEventIds.has(event.eventId) ? 'has-gap' : ''} outcome-${event.outcome}" style="left:${x}px;width:${width}px;top:${top}" data-action="select-event" data-event-id="${event.eventId}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title.replaceAll('\n', ' '))}">${label}</button>`;
      }).join('');
      const laneHeight = state.selected.scale === 'population' ? 44 : 27;
      return `<div class="track-row"><div class="track-label track-${id}"><span class="track-mark">${{ space: '⌖', physical: '↗', digital: '▤', cognitive: '◌', social: '♧', service: '▣' }[id]}</span>${label}</div><div class="track-canvas" data-track="${id}" style="width:${timelineWidth}px;height:${laneHeight}px">${blocks}</div></div>`;
    }).join('');
    const playheadX = Math.round(timePosition(state.playheadSec) * pxPerSec);
    const currentState = selectors.getAgentState(agent, state.playheadSec);
    const visibleCount = filtered.length;
    return `<section class="window timeline-window"><div class="titlebar">02 / Synchronized Activity Timeline · 六轨同步<span>${visibleCount} events / ${run.manifest.runId}</span></div><div class="inner timeline-inner">
      <div class="timeline-toolbar"><div class="buttonrow"><label class="filter-label">关键词 <input type="search" data-field="query" value="${escapeHtml(state.filters.query)}" placeholder="动作、目标或对象" aria-label="搜索活动事件"></label><label>行为轨<select data-field="track"><option value="all" ${state.filters.track === 'all' ? 'selected' : ''}>全部轨道</option>${selectors.lanes.slice(1).map(([id, name]) => `<option value="${id}" ${state.filters.track === id ? 'selected' : ''}>${name}</option>`).join('')}</select></label><label>结果<select data-field="outcome"><option value="all" ${state.filters.outcome === 'all' ? 'selected' : ''}>全部结果</option>${Object.entries(outcomeNames).map(([id, name]) => `<option value="${id}" ${state.filters.outcome === id ? 'selected' : ''}>${name}</option>`).join('')}</select></label><label>任务<select data-field="taskId"><option value="all" ${state.filters.taskId === 'all' ? 'selected' : ''}>全部任务</option>${(agent ? selectors.buildActivityTree(agent).activities.flatMap(activity => activity.tasks) : []).map(task => `<option value="${task.taskId}" ${state.filters.taskId === task.taskId ? 'selected' : ''}>${escapeHtml(task.label)}</option>`).join('')}</select></label></div><div class="buttonrow"><label class="check-label"><input type="checkbox" data-field="gapOnly" ${state.filters.gapOnly ? 'checked' : ''}> 仅候选证据</label><label class="check-label"><input type="checkbox" data-field="foldWaits" ${state.foldWaits ? 'checked' : ''}> 折叠长等待</label><label class="zoom-control">时间缩放 <input type="range" min="3" max="36" value="${pxPerMinute}" data-field="timelineZoom"><output>${pxPerMinute}px/min</output></label></div></div>
      ${state.foldWaits && waits.length ? '<p class="fold-note">显示折叠长等待的视图 · 原始秒数与导出数据未改变</p>' : ''}
      <div class="timeline-scroll"><div class="timeline-axis-row"><div class="track-label axis-label">18:00 / TIME</div><div class="time-axis" style="width:${timelineWidth}px">${ticks.join('')}<span class="playhead" style="left:${playheadX}px"></span></div></div>${laneRows || ''}<div class="timeline-cursor-row"><div class="track-label axis-label">当前时刻</div><div class="cursor-canvas" style="width:${timelineWidth}px"><span class="playhead-line" style="left:${playheadX}px"></span></div></div></div>
      <div class="play-controls"><div class="buttonrow"><button data-action="step-event" data-direction="-1" title="上一行为">◀|</button><button class="primary" data-action="toggle-play">${state.playing ? 'Ⅱ 暂停' : '▶ 播放'}</button><button data-action="step-event" data-direction="1" title="下一行为">|▶</button><span class="clock-label">${clock(state.playheadSec)}</span><label class="speed-select">速度<select data-field="speed"><option value="10">10×</option><option value="60" selected>60×</option><option value="300">300×</option><option value="600">600×</option></select></label></div><label class="seek-control">仿真时钟 <input type="range" min="0" max="${maxTime}" value="${state.playheadSec}" data-field="playheadSec"><output>${Math.round(state.playheadSec / Math.max(1, maxTime) * 100)}%</output></label><span class="status-badge">${agent.agentId} · ${statusNames[currentState.status]}</span></div>
    </div></section>`;
  }

  function renderInspector(run, state, candidates) {
    const agent = selectedAgent(run, state);
    const status = selectors.getAgentState(agent, state.playheadSec);
    const event = state.selected.eventId ? run.events.find(item => item.eventId === state.selected.eventId) : status.event;
    if (status.status !== 'active' || !event) {
      const title = status.status === 'before-entry' ? '尚未进入场景' : status.status === 'departed' ? '本次到访已结束' : '当前没有活动事件';
      const note = status.status === 'before-entry' ? '此 Agent 还未到达入口。时间轴不会把首个事件向前延伸。' : status.status === 'departed' ? '此 Agent 已离开空间。时间轴不会把最后一个事件延长到仿真结束。' : '当前时刻没有原子行为，地图、活动层级和时钟仍保持同步。';
      return `<section class="window inspector-window"><div class="titlebar">03 / Behavior Inspector · 事件检查器<span>□</span></div><div class="inner inspector-inner"><div class="idcard"><span class="agent-avatar">${agent.id}</span><div><span class="mono muted">${agent.agentId} / ${statusNames[status.status]}</span><strong>${agent.traits && agent.traits.familiar}% 空间熟悉度</strong></div></div><div class="event-title">${title}</div><p>${note}</p><dl class="facts"><dt>空间</dt><dd>${status.zone || '—'}</dd><dt>到访时长</dt><dd>${duration(agent.visitDurationSec)}</dd><dt>来源</dt><dd>synthetic / 合成规则</dd></dl><p class="note">数据为规则生成的行为模拟，不代表真人观察结果。</p></div></section>`;
    }
    const linked = candidates.filter(candidate => candidate.eventIds.includes(event.eventId));
    const facts = [
      ['活动 / 任务', `${event.activityLabel} / ${event.taskLabel}`], ['上层目标', event.goal],
      ['触发 / 合成假设', event.trigger], ['对象', event.objectIds.join('、') || '—'],
      ['空间转移', `${event.fromZone} → ${event.toZone}`], ['结果', outcomeNames[event.outcome]],
      ['前置条件', event.preconditions.join('；') || '—'],
      ['状态变化', JSON.stringify(event.stateDelta)],
      ['数据来源', event.provenance.map(source => `${source.kind} · ${source.ref}`).join('；')],
    ];
    return `<section class="window inspector-window"><div class="titlebar">03 / Behavior Inspector · 事件检查器<span>□</span></div><div class="inner inspector-inner">
      <div class="idcard"><span class="agent-avatar">${agent.id}</span><div><span class="mono muted">${event.agentId} / ${event.eventId.split(':').at(-1)}</span><strong>合成人类活动 · 自驾到访</strong><small>熟悉度 ${agent.traits.familiar}% · 排队容忍 ${Math.round(agent.traits.patience)} min</small></div></div>
      <span class="status-badge">${event.activityLabel} / ${event.track} / ${outcomeNames[event.outcome]}</span><h3 class="event-title">${escapeHtml(event.actionLabel)}</h3><div class="event-clock mono">${clock(event.startSec)} → ${clock(event.endSec)} · ${duration(event.durationSec)}</div>
      <dl class="facts">${facts.map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`).join('')}</dl>
      <div class="source-note"><strong>SYNTHETIC / 合成数据</strong><p>${escapeHtml(event.provenance.map(source => source.note).join('；'))}</p><p>认知触发为模型假设，不是系统直接观察到的事实。</p></div>
      ${linked.length ? `<div class="linked-gaps"><strong>关联候选 Gap · ${linked.length}</strong>${linked.map(candidate => `<button data-action="go-page" data-page="discover">${escapeHtml(candidate.category)} · ${escapeHtml(candidate.ruleTitle)}</button>`).join('')}</div>` : '<div class="no-gap-note">此事件没有匹配的 Gap 检测规则；这不表示没有问题。</div>'}
    </div></section>`;
  }

  function renderEventTable(run, state, candidates) {
    const events = selectors.filterEvents(scopeEvents(run, state), { ...state.filters, gapEventIds: new Set(candidates.flatMap(candidate => candidate.eventIds)) }).slice(0, 250);
    return `<section class="window event-table-window"><div class="titlebar">04 / Source Event Log · 可追溯事件记录 <span>${events.length} / 最多显示 250</span></div><div class="inner table-inner"><div class="scroll event-log-scroll"><table class="table"><thead><tr><th>Agent / Event ID</th><th>TIME</th><th>轨道 / 任务</th><th>原子行为</th><th>空间</th><th>耗时</th><th>结果</th><th>Gap</th></tr></thead><tbody>${events.map(event => {
      const flagged = candidates.filter(candidate => candidate.eventIds.includes(event.eventId));
      return `<tr class="${event.eventId === state.selected.eventId ? 'selected' : ''}" data-action="select-event" data-event-id="${event.eventId}"><td class="mono">${event.agentId}<br>${event.eventId.split(':').at(-1)}</td><td class="mono">${clock(event.startSec)}</td><td>${event.track} / ${escapeHtml(event.taskLabel)}</td><td>${escapeHtml(event.actionLabel)}</td><td>${event.fromZone} → ${event.toZone}</td><td>${duration(event.durationSec)}</td><td>${outcomeNames[event.outcome]}</td><td>${flagged.map(item => escapeHtml(item.category)).join('、') || '—'}</td></tr>`;
    }).join('')}</tbody></table></div></div></section>`;
  }

  function render(run, state, candidates) {
    const agent = selectedAgent(run, state);
    const statusCounts = selectors.populationStatus(run, state.playheadSec);
    const gapEventIds = new Set(candidates.flatMap(candidate => candidate.eventIds));
    const stateLabel = `未入场 ${statusCounts['before-entry']} · 活动中 ${statusCounts.active} · 已离场 ${statusCounts.departed}`;
    const map = world.render(run, agent.agentId, state.playheadSec, { view: state.mapView, showPaths: state.showPaths, population: state.selected.scale === 'population', gapEventIds, zoom: state.mapZoom });
    const controls = `<div class="microscope-head"><div><div class="subhead">BEHAVIOR MICROSCOPE / ${escapeHtml(run.manifest.runId)}</div><h2>从群体轨迹，缩放到一个原子行为。</h2><p>每条活动来自规则生成的合成日志，可追溯到人、时间、空间、目标、对象和模型来源。</p></div><div class="microscope-actions"><label>当前 Agent <select data-field="selectedAgentId">${run.agents.map(person => `<option value="${person.agentId}" ${person.agentId === agent.agentId ? 'selected' : ''}>${person.agentId}</option>`).join('')}</select></label><span class="status-badge">${stateLabel}</span><button class="primary" data-action="run">▶ 应用草稿并运行</button><button data-action="export" data-format="json">↓ JSON</button></div></div>
      ${Object.keys(root.AtlasState.configDiff(state)).length ? `<div class="data-warning">有 ${Object.keys(root.AtlasState.configDiff(state)).length} 个参数草稿与当前运行快照不同。当前视图、Gap 和导出仍使用 ${escapeHtml(run.manifest.runId)} 的已运行参数。</div>` : ''}
      <div class="microscope-grid">${renderTree(run, state, candidates)}<div class="microscope-middle"><section class="window world-window"><div class="titlebar">00 / Living World.exe · 空间轨 <div class="buttonrow"><button class="tiny ${state.mapView !== 'plan' ? 'pressed' : ''}" data-action="set-map" data-view="iso">轴测</button><button class="tiny ${state.mapView === 'plan' ? 'pressed' : ''}" data-action="set-map" data-view="plan">平面</button><button class="tiny" data-action="toggle-paths">路径 ${state.showPaths ? '✓' : '○'}</button></div></div><div class="inner world-inner"><div class="world-caption"><strong>晚间商业综合体</strong><span class="mono">SCENE 001 / SYNTHETIC · NOT TO SCALE</span></div><div class="map-svg">${map}</div><div class="map-legend"><span><i class="legend-dot selected-dot"></i>当前 Agent</span><span><i class="legend-dot group-dot"></i>其他在场 Agent</span><span><i class="legend-dot gap-dot"></i>匹配证据事件</span><span class="note">未入场 / 已离场个体不会显示为场景内活动</span></div></div></section>${renderTimeline(run, state, candidates)}</div>${renderInspector(run, state, candidates)}</div>
      ${renderEventTable(run, state, candidates)}`;
    return controls;
  }

  function timelineX(run, state, timeSec) {
    const scope = scopeEvents(run, state);
    const waits = state.foldWaits && state.selected.scale !== 'population'
      ? scope.filter(event => (/等待/.test(event.actionLabel) || event.outcome === 'waiting') && event.durationSec > 300)
        .map(event => ({ startSec: event.startSec, endSec: event.endSec }))
      : [];
    return compressedTime(timeSec, waits) * (Math.max(3, Math.min(36, Number(state.timelineZoom) || 12)) / 60);
  }

  return { render, renderTree, renderTimeline, renderInspector, renderEventTable, scopeEvents, timelineX, clock, duration };
});
