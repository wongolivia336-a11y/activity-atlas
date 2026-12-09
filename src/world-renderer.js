/* global module */
(function attachWorldRenderer(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasWorldRenderer = api;
})(globalThis, function createWorldRenderer(root) {
  const selectors = root.AtlasSelectors;
  const zones = selectors ? selectors.zonePoints : {};
  const escapeXml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]));
  const rooms = [
    { x: .35, y: .35, w: 3.8, h: 3.0, label: '01 餐厅 / DINING', color: '#e9d9bf' },
    { x: 5.7, y: .35, w: 3.8, h: 3.0, label: '02 咖啡 / CAFE', color: '#d4ded0' },
    { x: .35, y: 6.1, w: 3.8, h: 2.55, label: '03 停车 / PARKING', color: '#d5d8d2' },
    { x: 6.05, y: 4.45, w: 3.35, h: 3.0, label: '04 书店 / RETAIL', color: '#dbe2da' },
  ];
  const project = (x, y, z, view) => view === 'plan' ? [62 + x * 63, 28 + y * 42] : [380 + (x - y) * 34, 35 + (x + y) * 17 - z];
  const points = (items, view) => items.map(item => project(item[0], item[1], item[2] || 0, view).join(',')).join(' ');
  const polygon = (items, fill, view, stroke = '#8e9689') => `<polygon points="${points(items, view)}" fill="${fill}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>`;

  function baseScene(view) {
    let svg = polygon([[0, 0, 0], [10, 0, 0], [10, 9, 0], [0, 9, 0]], '#dfe2d7', view, '#91988c');
    svg += polygon([[0, 0, 8], [10, 0, 8], [10, 9, 8], [0, 9, 8]], '#edeee6', view, '#b7bdb0');
    for (let x = 0; x <= 10; x += 1) svg += `<path d="M${project(x, 0, 8, view).join(' ')}L${project(x, 9, 8, view).join(' ')}" stroke="#d4d7cb" stroke-width=".6"/>`;
    for (let y = 0; y <= 9; y += 1) svg += `<path d="M${project(0, y, 8, view).join(' ')}L${project(10, y, 8, view).join(' ')}" stroke="#d4d7cb" stroke-width=".6"/>`;
    for (const room of rooms) {
      const { x, y, w, h, label, color } = room;
      svg += polygon([[x, y, 9], [x + w, y, 9], [x + w, y + h, 9], [x, y + h, 9]], color, view, '#969e90');
      for (let i = 0; i < 3; i += 1) {
        const xx = x + .35 + i * ((w - .85) / 3);
        svg += polygon([[xx, y + .48, 10], [xx + .5, y + .48, 10], [xx + .5, y + h - .55, 10], [xx, y + h - .55, 10]], room.label.includes('PARKING') ? '#9aa89f' : '#c8c9bb', view, '#a1a79b');
      }
      const [tx, ty] = project(x + w / 2, y + h - .08, 11, view);
      svg += `<text x="${tx}" y="${ty}" text-anchor="middle" font-size="${view === 'iso' ? 9 : 11}" font-family="Arial,sans-serif" font-weight="bold" fill="#3e4941">${escapeXml(label)}</text>`;
    }
    const [lx, ly] = project(4.85, 6.35, 12, view);
    svg += `<rect x="${lx - 28}" y="${ly - 20}" width="56" height="32" fill="#c6d1ca" stroke="#76847b"/><text x="${lx}" y="${ly}" text-anchor="middle" font-size="9" fill="#35453d">LIFT</text>`;
    return svg;
  }

  function routeFor(agent) {
    const route = [];
    for (const event of agent.events) {
      if (!route.length) route.push(event.fromZone);
      if (event.fromZone !== event.toZone && route.at(-1) !== event.toZone) route.push(event.toZone);
    }
    return route.map(zone => zones[zone]).filter(Boolean);
  }

  function render(run, selectedAgentId, timeSec, options = {}) {
    if (!run || !selectors) return '<svg viewBox="0 0 760 450" aria-label="等待活动数据"></svg>';
    const view = options.view === 'plan' ? 'plan' : 'iso';
    const focusedId = selectedAgentId;
    const selected = run.agents.find(agent => agent.agentId === focusedId) || run.agents[0];
    const selectedState = selectors.getAgentState(selected, timeSec);
    let scene = baseScene(view);

    if (options.showPaths !== false) {
      for (const agent of run.agents) {
        if (options.population === false && agent.agentId !== focusedId) continue;
        const route = routeFor(agent);
        if (route.length < 2) continue;
        const color = agent.agentId === focusedId ? '#246c67' : '#80968b';
        const line = route.map(point => project(point[0], point[1], 11, view).join(',')).join(' ');
        scene += `<polyline points="${line}" fill="none" stroke="${color}" stroke-width="${agent.agentId === focusedId ? 2.1 : 1}" stroke-dasharray="5 4" opacity="${agent.agentId === focusedId ? .72 : .22}"/>`;
      }
    }

    const active = run.agents.map(agent => ({ agent, state: selectors.getAgentState(agent, timeSec) }))
      .filter(item => item.state.status === 'active' && item.state.position)
      .sort((a, b) => a.state.position[1] - b.state.position[1]);
    active.forEach(({ agent, state }, index) => {
      const selectedMarker = agent.agentId === focusedId;
      const pile = selectedMarker ? 0 : ((index % 5) - 2) * .09;
      const [x, y] = project(state.position[0] + pile, state.position[1] + pile, 14, view);
      const hasGap = options.gapEventIds && state.event && options.gapEventIds.has(state.event.eventId);
      const color = selectedMarker ? '#136d67' : hasGap ? '#b16a4d' : '#8a9b90';
      scene += `<g class="map-agent${selectedMarker ? ' selected' : ''}" data-action="select-agent" data-agent-id="${agent.agentId}" tabindex="0" role="button" aria-label="${agent.agentId} ${state.event ? escapeXml(state.event.actionLabel) : '活动中'}" style="cursor:pointer">`;
      if (selectedMarker) scene += `<ellipse cx="${x}" cy="${y}" rx="14" ry="7" fill="#247c76" opacity=".18" stroke="#247c76" stroke-dasharray="3 2"/>`;
      scene += `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.2" fill="#555" opacity=".22"/><path d="M${x - 2} ${y}v-5m4 5v-5" stroke="#414942" stroke-width="1.5"/><rect x="${x - 3.5}" y="${y - 12}" width="7" height="9" fill="${color}" stroke="#526358" stroke-width=".7"/><rect x="${x - 2.5}" y="${y - 17}" width="5" height="5" fill="#e5c3a0" stroke="#65584b" stroke-width=".7"/><title>${agent.agentId} · ${state.event ? escapeXml(state.event.actionLabel) : '活动中'}</title></g>`;
    });

    let badge = '';
    if (selectedState.status !== 'active') {
      badge = `<g><rect x="12" y="12" width="180" height="34" fill="#fffef3" stroke="#666"/><text x="20" y="33" font-size="12" fill="#333">${selectedState.status === 'before-entry' ? '未入场 · 当前位置在入口外' : '已离场 · 本次访问结束'}</text></g>`;
    } else if (selectedState.event) {
      const [x, y] = project(selectedState.position[0], selectedState.position[1], 14, view);
      const bx = Math.max(20, Math.min(x + 16, 565));
      const by = Math.max(56, Math.min(y - 42, 405));
      badge = `<g pointer-events="none"><path d="M${x} ${y - 14}L${bx} ${by + 22}" stroke="#245d57" fill="none"/><rect x="${bx}" y="${by}" width="175" height="34" fill="#fffef3" stroke="#245d57"/><rect x="${bx}" y="${by}" width="175" height="11" fill="#185f5d"/><text x="${bx + 5}" y="${by + 8}" font-size="8" fill="white" font-family="monospace">${selected.agentId} / ${formatTime(timeSec)}</text><text x="${bx + 5}" y="${by + 25}" font-size="10" fill="#203c35">${escapeXml(selectedState.event.actionLabel.slice(0, 22))}</text></g>`;
    }
    return `<svg viewBox="0 0 760 450" role="img" aria-label="合成商业空间与当前活动位置"><g transform="translate(380 225) scale(${Math.max(.7, Math.min(1.5, Number(options.zoom) || 1))}) translate(-380 -225)">${scene}${badge}</g></svg>`;
  }

  function formatTime(seconds) {
    const total = Math.floor(seconds) + 18 * 3600;
    return [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60].map(value => String(value).padStart(2, '0')).join(':');
  }

  return { render, rooms };
});
