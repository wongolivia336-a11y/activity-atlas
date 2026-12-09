/* global module, document, setInterval, clearInterval */
(function attachApp(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasApp = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', api.boot, { once: true });
    else api.boot();
  }
})(globalThis, function createApp(root) {
  const engine = root.AtlasEngine;
  const stateApi = root.AtlasState;
  const selectors = root.AtlasSelectors;
  const gapsApi = root.AtlasGaps;
  const microscope = root.AtlasMicroscope;
  const world = root.AtlasWorldRenderer;
  const exportsApi = root.AtlasExports;
  const $ = id => typeof document !== 'undefined' ? document.getElementById(id) : null;

  const modules = [
    { id: 'human', num: '01', label: 'Human Studio', zh: '捏人', icon: 'human' },
    { id: 'world', num: '02', label: 'World Builder', zh: '捏世界', icon: 'world' },
    { id: 'sim', num: '03', label: 'Simulation', zh: '仿真', icon: 'sim' },
    { id: 'discover', num: '04', label: 'Gap Explorer', zh: '发现', icon: 'discover' },
    { id: 'intervene', num: '05', label: 'Service Lab', zh: '实验', icon: 'intervene' },
  ];
  const parameters = [
    { key: 'familiar', label: '空间熟悉度', min: 0, max: 100, step: 5, unit: '%', area: 'human', effect: '影响陌生路径的核对与找车分支。' },
    { key: 'patience', label: '排队容忍时间', min: 5, max: 60, step: 1, unit: ' min', area: 'human', effect: '决定是否更换餐厅，并为等待检测提供个体阈值。' },
    { key: 'skill', label: '数字工具熟练度', min: 0, max: 100, step: 5, unit: '%', area: 'human', effect: '影响多来源信息比较的耗时。' },
    { key: 'explore', label: '探索倾向', min: 0, max: 100, step: 5, unit: '%', area: 'human', effect: '影响用餐后的继续探索分支。' },
    { key: 'social', label: '同行协调倾向', min: 0, max: 100, step: 5, unit: '%', area: 'human', effect: '影响同行者是否进入重复协调分支。' },
    { key: 'signage', label: '标识清晰度', min: 0, max: 100, step: 5, unit: '%', area: 'world', effect: '与熟悉度共同决定是否触发寻路核对。' },
    { key: 'queue', label: '餐厅排队时长', min: 0, max: 60, step: 1, unit: ' min', area: 'world', effect: '改变等待时间与更换餐厅的可能路径。' },
    { key: 'crowd', label: '拥挤程度', min: 0, max: 100, step: 5, unit: '%', area: 'world', effect: '影响驶过满位区域并重新找位的分支。' },
    { key: 'network', label: '网络稳定性', min: 0, max: 100, step: 5, unit: '%', area: 'world', effect: '影响点餐页面超时与重新扫码。' },
    { key: 'parking', label: '停车权益系统割裂', min: 0, max: 100, step: 5, unit: '%', area: 'world', effect: '影响跨 App 查询、复制和手工输入路径。' },
    { key: 'incident', label: '突发 / 转场概率', min: 0, max: 100, step: 5, unit: '%', area: 'world', effect: '与探索倾向共同影响购物转场分支。' },
  ];
  const effects = Object.fromEntries(parameters.map(item => [item.key, item.effect]));
  const names = { accepted: '接受', rejected: '拒绝', needs_evidence: '待补证', candidate: '未审核' };
  let state = null;
  let runSequence = 0;
  let intervalId = null;
  let toastTimer = null;
  let booted = false;

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  const duration = value => value >= 60 ? `${Math.floor(value / 60)}m ${String(Math.floor(value % 60)).padStart(2, '0')}s` : `${value}s`;
  const percent = (value, total) => total ? Math.round(value / total * 100) : 0;

  function formatClock(seconds, withSeconds = true) {
    const total = Math.floor(seconds) + 18 * 3600;
    const parts = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60];
    if (withSeconds) parts.push(total % 60);
    return parts.map(value => String(value).padStart(2, '0')).join(':');
  }

  function icon(name) {
    const content = {
      human: '<rect x="5" y="4" width="25" height="26" fill="#e6e5d7" stroke="#222"/><rect x="8" y="7" width="19" height="17" fill="#185e91" stroke="#111"/><circle cx="17" cy="12" r="4" fill="#edc3a3"/><path d="M11 23V20Q17 13 23 20V23" fill="#d3d6b8"/>',
      world: '<path d="M3 11L17 3 31 11V26L17 33 3 26Z" fill="#d9d9c9" stroke="#222"/><path d="M3 11L17 19 31 11M17 19V33" stroke="#555" fill="none"/><path d="M9 12l8-5 8 5-8 5z" fill="#087d7e"/>',
      sim: '<rect x="3" y="3" width="28" height="23" fill="#d9d9d9" stroke="#111"/><rect x="6" y="6" width="22" height="16" fill="#001477"/><path d="M9 19l5-7 4 4 6-8" stroke="#76d0b3" stroke-width="2" fill="none"/><path d="M13 26V30H7V32H27V30H21V26" fill="#c5c5c5" stroke="#222"/>',
      discover: '<rect x="4" y="3" width="21" height="26" fill="#fffde8" stroke="#222"/><path d="M8 9H20M8 13H20M8 17H17M8 21H15" stroke="#555"/><circle cx="23" cy="23" r="8" fill="#9ad0d0" stroke="#111" stroke-width="2"/>',
      intervene: '<path d="M4 9H29V29H4Z" fill="#c5c5c5" stroke="#222"/><path d="M10 9V5H23V9M4 15H29M10 23H23" fill="none" stroke="#222" stroke-width="2"/>',
      data: '<rect x="4" y="3" width="26" height="29" fill="#234b88" stroke="#111"/><rect x="9" y="4" width="17" height="11" fill="#d7d7d7" stroke="#111"/><path d="M11 24H23M11 27H23" stroke="#666"/>',
    }[name] || '';
    return `<svg viewBox="0 0 35 35" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
  }

  function renderChrome() {
    const tabs = $('module-tabs');
    const rail = $('desktop-rail');
    const menu = $('classic-menu');
    const start = $('start-menu');
    if (!tabs || !rail || !menu || !start) return;
    tabs.innerHTML = modules.map(item => `<button class="${state.page === item.id ? 'active' : ''}" data-action="go-page" data-page="${item.id}" role="tab" aria-selected="${state.page === item.id}"><span class="num">${item.num}</span>${item.label} / ${item.zh}</button>`).join('');
    rail.innerHTML = [...modules, { id: 'export', label: 'Dataset.csv', zh: '数据', icon: 'data' }, { id: 'help', label: 'Readme.txt', zh: '说明', icon: 'data' }].map(item => `<button class="shortcut ${state.page === item.id ? 'selected' : ''}" data-action="${item.id === 'export' ? 'export' : item.id === 'help' ? 'show-help' : 'go-page'}" data-page="${item.id}" data-format="csv">${icon(item.icon)}<span>${item.label}<br>${item.zh}</span></button>`).join('');
    const menuItems = [
      ['File', [['新建仿真 / Reset', 'reset'], ['导出 CSV', 'export-csv'], ['导出 JSON', 'export-json']]],
      ['View', modules.map(item => [item.label, `page:${item.id}`])],
      ['Run', [['应用草稿并运行', 'run'], ['播放 / 暂停', 'toggle-play'], ['重置时间', 'reset-time']]],
      ['Help', [['关于 Activity Atlas', 'show-help']]],
    ];
    menu.innerHTML = menuItems.map(([name, entries]) => `<div class="classic-menu-item"><button data-action="menu-toggle" data-menu="${name}"><u>${name[0]}</u>${name.slice(1)}</button>${state.openMenu === name ? `<div class="menu-pop">${entries.map(([label, action]) => `<button data-action="menu-command" data-command="${action}">${label}</button>`).join('')}</div>` : ''}</div>`).join('');
    start.innerHTML = `<div class="subhead">ACTIVITY ATLAS / PROGRAMS</div>${modules.map(item => `<button data-action="go-page" data-page="${item.id}">${item.num} / ${item.label} · ${item.zh}</button>`).join('')}<button data-action="export" data-format="json">Dataset.json / 导出数据</button><button data-action="show-help">Readme.txt / 使用说明</button>`;
    const run = state.run;
    const clock = $('desktop-clock');
    if (clock) clock.textContent = formatClock(state.playheadSec, false);
    const footer = $('footer-status');
    if (footer) footer.textContent = run ? `${run.manifest.runId} · ${run.metrics.eventCount} synthetic events · ${run.manifest.policy}` : 'Synthetic data · Local only';
  }

  function paramControl(item, compact = false) {
    const value = state.draftConfig[item.key];
    return `<div class="param"><div class="line"><label for="p-${item.key}">${item.label}</label><output id="output-${item.key}">${esc(value)}${item.unit}</output></div><input id="p-${item.key}" type="range" min="${item.min}" max="${item.max}" step="${item.step}" value="${value}" data-field="parameter" data-key="${item.key}">${compact ? '' : `<p class="field-help">${esc(item.effect)}</p>`}</div>`;
  }

  function renderHuman() {
    const human = parameters.filter(item => item.area === 'human');
    return `<div class="section-head"><div class="subhead">01 / HUMAN STUDIO</div><h2>定义一个人，也定义一种可能性。</h2><p>这些是研究者设定的合成行为参数，不是人口属性测量。运行前会固化为实验快照。</p></div>
      <div class="window-grid"><section class="window"><div class="titlebar">Population.cfg / 人群设置<span>−</span></div><div class="inner"><fieldset class="group"><legend>到访群体</legend><div class="form-grid"><label>Agent 数量<input type="number" min="1" max="100" value="${state.draftConfig.count}" data-field="parameter-number" data-key="count"><small class="field-help">1–100 人，每人使用可复现随机流。</small></label><label>随机种子<input type="number" min="0" max="999999" value="${state.draftConfig.seed}" data-field="parameter-number" data-key="seed"><small class="field-help">同参数与种子重复运行会产生相同本地规则事件。</small></label></div><label class="line" style="margin-top:9px">同行关系<select data-field="parameter-select" data-key="group"><option value="friends" ${state.draftConfig.group === 'friends' ? 'selected' : ''}>朋友同行</option><option value="alone" ${state.draftConfig.group === 'alone' ? 'selected' : ''}>独自到访</option></select></label></fieldset><fieldset class="group"><legend>Individual traits / 个体状态</legend>${human.map(item => paramControl(item)).join('')}</fieldset><div class="buttonrow"><button class="primary" data-action="run">Apply & Run →</button><button data-action="preset" data-preset="first">首次到访</button><button data-action="preset" data-preset="efficient">效率导向</button><button data-action="preset" data-preset="explore">探索导向</button></div></div></section>
      <section class="window"><div class="titlebar">Persona Library / 样本与证据<span>□</span></div><div class="inner"><div class="paper" style="padding:13px"><div class="idcard"><span class="agent-avatar">A</span><div><strong>晚间到访者 / Evening visitor</strong><small>自定义 Persona · 未经访谈校准</small></div></div><p>目标假设：用餐、与朋友相处、管理时间并顺利离场。参数影响规则生成分支，不代表任何真实个体。</p><div class="sep"></div><strong>Research notes / 研究者备注</strong><textarea data-field="research-notes" placeholder="粘贴访谈摘要、观察记录或研究假设（当前版本只在本机保存备注，不自动提取参数）">${esc(readNotes())}</textarea><p class="note">资料来源仍需人工区分：观察、自述、文献、合成数据或研究假设。</p></div><div class="callout"><strong>Model state / 模型边界</strong><p>当前 14 项 V0.2 参数会影响规则路径；参数使用固定值。概率分布、成组实验和多随机流隔离属于下一轮模型迭代。</p></div></div></section></div>`;
  }

  function renderWorld() {
    const fields = parameters.filter(item => item.area === 'world');
    const agent = state.run.agents.find(item => item.agentId === state.selected.agentId) || state.run.agents[0];
    const map = world.render(state.run, agent.agentId, state.playheadSec, { view: state.mapView, showPaths: state.showPaths, population: true, zoom: state.mapZoom });
    return `<div class="section-head"><div class="subhead">02 / WORLD BUILDER</div><h2>让环境成为实验变量。</h2><p>使用固定的 Mall_001 空间拓扑，把环境参数直接送入规则生成器；移动仍是区域级抽象，不模拟导航网格。</p></div><div class="window-grid"><section class="window"><div class="titlebar">Environment.cfg / 环境参数<span>−</span></div><div class="inner"><fieldset class="group"><legend>空间与服务条件</legend>${fields.map(item => paramControl(item)).join('')}</fieldset><div class="buttonrow"><button class="primary" data-action="run">Apply & Run →</button><button data-action="go-page" data-page="sim">查看当前快照</button></div></div></section><section class="window"><div class="titlebar">Mall_001 / Spatial Renderer<span>□</span></div><div class="inner"><div class="world-caption"><strong>晚间商业综合体</strong><span class="mono">SYNTHETIC ZONES / NOT TO SCALE</span></div><div class="map-svg">${map}</div><div class="callout"><strong>渲染与仿真分离</strong><p>空间坐标由事件的 fromZone / toZone 提供，SVG 只绘制位置与路径。后续可替换 Three.js 渲染器而不改变事件契约。</p></div></div></section></div>`;
  }

  function renderSimulation() {
    const candidates = gapsApi.detect(state.run);
    return microscope.render(state.run, state, candidates);
  }

  function candidateStatus(candidate) {
    const review = stateApi.getGapReview(state, candidate.runId, candidate.gapId);
    return review ? review.status : candidate.status;
  }

  function renderDiscover() {
    const candidates = gapsApi.detect(state.run);
    const filtered = candidates.filter(candidate => {
      const categoryMatch = state.gapFilters.category === 'all' || candidate.category === state.gapFilters.category;
      const statusMatch = state.gapFilters.status === 'all' || candidateStatus(candidate) === state.gapFilters.status;
      return categoryMatch && statusMatch;
    });
    const uniqueAgents = new Set(candidates.flatMap(candidate => candidate.affectedAgentIds)).size;
    const evidenceIds = new Set(candidates.flatMap(candidate => candidate.eventIds));
    const categories = [...new Set(candidates.map(candidate => candidate.category))];
    const cards = filtered.map(candidate => {
      const review = stateApi.getGapReview(state, candidate.runId, candidate.gapId) || { status: 'candidate', note: '' };
      const evidence = candidate.eventIds.map((eventId, index) => {
        const event = state.run.events.find(item => item.eventId === eventId);
        return event ? `<li><button class="evidence-link" data-action="inspect-event" data-event-id="${event.eventId}">${formatClock(event.startSec)} · ${event.agentId} · ${esc(event.actionLabel)} (${duration(event.durationSec)})</button></li>` : `<li>${esc(candidate.evidence[index] || eventId)}</li>`;
      }).join('');
      const counter = candidate.counterEvidence.length ? `<p><strong>反例 / 后续证据：</strong>${candidate.counterEvidence.map(esc).join('；')}</p>` : '<p><strong>反例：</strong>当前日志未找到同一规则 episode 的后续反例；缺少反例不等于需求成立。</p>';
      return `<article class="gap-candidate ${review.status !== 'candidate' ? 'reviewed' : ''}"><div class="gap-meta">${esc(candidate.ruleId)} · RULE ${esc(candidate.ruleVersion)} · ${candidate.affectedAgentIds.length} agents</div><h3>${esc(candidate.category)} / ${esc(candidate.ruleTitle)}</h3><p><strong>候选解释：</strong>${esc(candidate.hypothesis)}</p><p><strong>检测条件：</strong>${esc(candidate.detectionCondition)}</p><p><strong>影响范围：</strong>${candidate.affectedAgentIds.map(esc).join(', ')} · 支持事件 ${candidate.eventIds.length} · 关联时长 ${duration(candidate.burdenSec)}</p><div><strong>支持证据（点击跳回显微镜）：</strong><ul class="gap-evidence">${evidence}</ul></div>${counter}<div class="gap-meta">来源：synthetic / ${esc(candidate.provenance[0].ref)} · 当前审核：${names[review.status] || '未审核'}</div><div class="review-actions"><button class="primary" data-action="review-gap" data-gap-id="${candidate.gapId}" data-status="accepted">接受</button><button data-action="review-gap" data-gap-id="${candidate.gapId}" data-status="rejected">拒绝</button><button data-action="review-gap" data-gap-id="${candidate.gapId}" data-status="needs_evidence">待补证</button><button data-action="review-gap" data-gap-id="${candidate.gapId}" data-status="candidate">清除审核</button></div><label>研究者备注<textarea data-field="review-note" data-gap-id="${candidate.gapId}" placeholder="记录判断依据、反例或需要的真人验证">${esc(review.note)}</textarea></label></article>`;
    }).join('');
    return `<div class="section-head"><div class="subhead">04 / GAP EXPLORER</div><h2>从事件证据里提出可复核的服务假设。</h2><p>检测器读取合成事件本身，不读取 V0.2 预设 Gap 字段。候选表示检测规则命中，不表示真实用户需求。</p></div>
      <div class="candidate-counts"><span>EVENTS <strong>${state.run.events.length}</strong></span><span>CANDIDATES <strong>${candidates.length}</strong></span><span>AFFECTED AGENTS <strong>${uniqueAgents}</strong> / ${state.run.agents.length}</span><span>EVIDENCE EVENTS <strong>${evidenceIds.size}</strong></span></div>
      <div class="gap-filterbar"><label>Gap 类别<select data-field="gap-category"><option value="all">全部类别</option>${categories.map(item => `<option value="${esc(item)}" ${state.gapFilters.category === item ? 'selected' : ''}>${esc(item)}</option>`).join('')}</select></label><label>审核状态<select data-field="gap-status"><option value="all">全部状态</option>${Object.entries(names).map(([id, label]) => `<option value="${id}" ${state.gapFilters.status === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label><button data-action="export" data-format="csv">Export event log ↓</button><button data-action="export" data-format="json">Export run + Gap JSON</button></div>
      <div class="callout"><strong>候选检测机制 / RULE ENGINE ${gapsApi.version}</strong><p>当前规则覆盖失败恢复、超阈值等待、跨触点搬运、目标变化、路径折返、同任务重复动作和协作冲突。探索、社交停留和没有匹配规则的事件仍保留在活动日志中。</p></div>
      <div class="gap-list">${cards || `<div class="empty-state">当前筛选没有候选 Gap。原始活动仍保留在事件日志中；“没有规则命中”不等于“没有服务问题”。</div>`}</div>
      <section class="window" style="margin-top:8px"><div class="titlebar">Unflagged Activity / 没有候选标记的活动仍在日志中<span>${state.run.events.length - evidenceIds.size}</span></div><div class="inner"><p>Gap 检测独立运行在原始事件之后；未命中规则的行为不会从数据中删除。审阅状态和备注保存在本机浏览器中，并按 run / gap ID 隔离。</p><button data-action="go-page" data-page="sim">打开 Behavior Microscope →</button></div></section>`;
  }

  function meanMinutes(run) { return Math.round(run.metrics.meanVisitDurationSec / 60); }

  function renderServiceLab() {
    const config = state.runConfig || state.draftConfig;
    const policy = state.servicePolicy || 'smart';
    const baseline = engine.run(config, 'baseline', `${state.run.manifest.runId}-compare-base`);
    const intervention = engine.run(config, policy, `${state.run.manifest.runId}-compare-${policy}`);
    const baseGaps = gapsApi.detect(baseline);
    const nextGaps = gapsApi.detect(intervention);
    const counts = categories => Object.fromEntries([...new Set([...baseGaps.map(item => item.category), ...nextGaps.map(item => item.category)])].map(category => [category, [categories[0].filter(item => item.category === category).length, categories[1].filter(item => item.category === category).length]]));
    const byCategory = counts([baseGaps, nextGaps]);
    const draftDiff = stateApi.configDiff(state);
    const policyNames = { smart: 'AI 卡片联动（规则假设）', robot: '服务机器人协助（规则假设）' };
    const rows = Object.entries(byCategory).map(([category, values]) => {
      const max = Math.max(1, values[0], values[1]);
      return `<div><div class="line"><strong>${esc(category)}</strong><span class="mono">${values[0]} → ${values[1]}</span></div><div class="compare-bar"><span style="width:${percent(values[0], max)}%;background:#809b92"></span></div><div class="compare-bar" style="margin-top:3px"><span style="width:${percent(values[1], max)}%"></span></div></div>`;
    }).join('');
    return `<div class="section-head"><div class="subhead">05 / SERVICE LAB</div><h2>在同一个参数快照里比较候选介入。</h2><p>比较仅执行本地规则反事实；候选服务的触发、授权和效果都是模型假设，没有经过真人或服务系统验证。</p></div>
      <div class="module-toolbar"><label>候选方案<select data-field="service-policy"><option value="smart" ${policy === 'smart' ? 'selected' : ''}>AI 卡片联动</option><option value="robot" ${policy === 'robot' ? 'selected' : ''}>服务机器人协助</option></select></label><span class="status-badge">APPLIED RUN / ${esc(state.run.manifest.runId)} · seed ${config.seed}</span><button data-action="run-service" class="primary">在此快照中运行方案 →</button></div>
      ${Object.keys(draftDiff).length ? `<div class="data-warning">草稿有 ${Object.keys(draftDiff).length} 项未应用参数。下面 A/B 比较使用 ${esc(state.run.manifest.runId)} 的已运行快照。</div>` : ''}
      <div class="comparison-grid"><section class="window"><div class="titlebar">A / Baseline · 当前服务<span>□</span></div><div class="inner"><div class="compare-number">${baseGaps.length}</div><span class="note">独立规则候选</span><div class="sep"></div><p>Agent：${baseline.agents.length}</p><p>原子事件：${baseline.events.length}</p><p>平均到访耗时：${meanMinutes(baseline)} min（首事件至末事件）</p><p>候选影响 Agent：${new Set(baseGaps.flatMap(item => item.affectedAgentIds)).size}</p></div></section>
      <section class="window"><div class="titlebar">B / ${esc(policyNames[policy])}<span>□</span></div><div class="inner"><div class="compare-number">${nextGaps.length}</div><span class="note">独立规则候选 (${nextGaps.length - baseGaps.length > 0 ? '+' : ''}${nextGaps.length - baseGaps.length})</span><div class="sep"></div><p>Agent：${intervention.agents.length}</p><p>原子事件：${intervention.events.length}</p><p>平均到访耗时：${meanMinutes(intervention)} min（首事件至末事件）</p><p>候选影响 Agent：${new Set(nextGaps.flatMap(item => item.affectedAgentIds)).size}</p></div></section></div>
      <section class="window" style="margin-top:8px"><div class="titlebar">Gap candidates / By detected category<span>□</span></div><div class="inner" style="display:grid;gap:10px">${rows || '<p>暂无检测到的候选。</p>'}<p class="note">灰绿 = 基线；棕色 = 候选方案。数量变化只是模拟规则输出，不表示现实服务效果。</p></div></section>
      <div class="callout"><strong>实验解释 / Assumptions</strong><p>${policy === 'smart' ? '卡片路径假设用户授权保存车位、查询排队与停车权益，且接口可用。' : '机器人路径假设公共区域有可用设备，且用户授权路线与停车协助。'} 同一初始种子下规则分支会改变后续随机数消费；两组用于探索路径，不构成严格配对实验。候选成功效果、成本和拒绝服务还未建模。</p><p class="note">对照配置来自已应用运行快照；导出时标记 sourceMode=synthetic。</p></div>`;
  }

  function renderHelp() {
    return `<div class="section-head"><div class="subhead">ABOUT / ACTIVITY ATLAS</div><h2>A microscope for human activity.</h2><p>同济大学用户研究课程中的探索性工具，不是消费者 App、聊天机器人或通用数据后台。</p></div><div class="window-grid"><section class="window"><div class="titlebar">使用说明 / Quick Start<span>□</span></div><div class="inner"><ol><li>在 Human Studio / World Builder 编辑参数草稿。</li><li>选择 Apply & Run 生成本地规则事件和新的运行快照。</li><li>在 Simulation 中从群体、个人、活动、任务缩放到原子行为。</li><li>在 Gap Explorer 审核独立规则给出的候选，并记录反例。</li><li>在 Service Lab 比较明确标注假设的方案。</li></ol><p>V0.2 单页原型保存在 <a href="prototype/index.html">prototype/index.html</a>，只读基线标签为 v0.2.0。</p></div></section><section class="window"><div class="titlebar">研究边界 / Data Notice<span>□</span></div><div class="inner"><p><strong>当前所有事件均为本地规则生成的合成数据。</strong>没有导入定位、支付、访谈或真实参与者资料；没有接入 LLM 或机器人。</p><p>认知触发是模型假设；检测器命中不证明服务需求。人工接受 / 拒绝仅作为研究者审核记录，不会把候选转成现实证据。</p></div></section></div>`;
  }

  function renderModule(page = 'sim', currentState = state) {
    if (!currentState || !currentState.run) return '<div class="loading-state">等待本地模拟数据。</div>';
    if (page === 'human') return renderHuman();
    if (page === 'world') return renderWorld();
    if (page === 'sim') return renderSimulation();
    if (page === 'discover') return renderDiscover();
    if (page === 'intervene') return renderServiceLab();
    return renderHelp();
  }

  function render() {
    if (!$('app')) return;
    renderChrome();
    $('app').innerHTML = renderModule(state.page, state);
    $('app').scrollTop = 0;
  }

  function showToast(message) {
    const element = $('toast');
    if (!element) return;
    element.textContent = message;
    element.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.add('hidden'), 4200);
  }

  function currentCandidate(gapId) {
    return gapsApi.detect(state.run).find(candidate => candidate.gapId === gapId);
  }

  function performRun(config = state.draftConfig, policy = state.policy || 'baseline') {
    runSequence += 1;
    const run = engine.run(config, policy, `run-${String(runSequence).padStart(3, '0')}`);
    state.policy = policy;
    stateApi.applyRun(state, run);
    state.gapFilters = { category: 'all', status: 'all' };
    state.selected.scale = 'population';
    state.selected.agentId = run.agents[0].agentId;
    state.selected.eventId = run.agents[0].events[0].eventId;
    state.playheadSec = run.agents[0].events[0].startSec;
    state.foldWaits = false;
    render();
    showToast(`Run ${run.manifest.runId} · ${run.events.length} 条合成行为事件已生成。`);
    return run;
  }

  function selectEvent(eventId) {
    const event = state.run.events.find(item => item.eventId === eventId);
    if (!event) return;
    state.selected = { scale: 'event', agentId: event.agentId, activityId: event.activityId, taskId: event.taskId, eventId: event.eventId };
    state.playheadSec = event.startSec;
    state.page = 'sim';
    state.playing = false;
    state.openMenu = null;
    render();
  }

  function selectAgent(agentId) {
    const agent = state.run.agents.find(item => item.agentId === agentId);
    if (!agent) return;
    const event = agent.events.find(item => state.playheadSec >= item.startSec && state.playheadSec < item.endSec) || agent.events[0];
    state.selected = { scale: 'individual', agentId, activityId: null, taskId: null, eventId: event ? event.eventId : null };
    if (event) state.playheadSec = event.startSec;
    state.page = 'sim';
    state.playing = false;
    render();
  }

  function chooseScale(scale) {
    const allowed = new Set(['population', 'individual', 'activity', 'task', 'event']);
    if (!allowed.has(scale)) return;
    if (scale === 'population') state.selected = { ...state.selected, scale, activityId: null, taskId: null, eventId: null };
    if (scale === 'individual') state.selected = { ...state.selected, scale, activityId: null, taskId: null };
    if (scale === 'activity' && state.selected.activityId) state.selected = { ...state.selected, scale, taskId: null };
    if (scale === 'task' && state.selected.taskId) state.selected = { ...state.selected, scale };
    if (scale === 'event' && state.selected.eventId) state.selected = { ...state.selected, scale };
    render();
  }

  function seekEventStep(direction) {
    const agent = state.run.agents.find(item => item.agentId === state.selected.agentId);
    if (!agent) return;
    const current = agent.events.findIndex(event => event.eventId === state.selected.eventId);
    const next = Math.max(0, Math.min(agent.events.length - 1, (current < 0 ? 0 : current) + direction));
    selectEvent(agent.events[next].eventId);
  }

  function updateTime(value, renderAll = false) {
    const maxTime = Math.max(...state.run.agents.map(agent => agent.endSec));
    state.playheadSec = Math.max(0, Math.min(maxTime, Number(value) || 0));
    const agent = state.run.agents.find(item => item.agentId === state.selected.agentId) || state.run.agents[0];
    const current = selectors.getCurrentEvent(agent, state.playheadSec);
    state.selected.eventId = current ? current.eventId : null;
    if (current) {
      state.selected.activityId = current.activityId;
      state.selected.taskId = current.taskId;
    }
    if (renderAll) return render();
    const clock = $('app')?.querySelector('.clock-label');
    if (clock) clock.textContent = formatClock(state.playheadSec);
    const output = $('app')?.querySelector('.seek-control output');
    if (output) output.textContent = `${percent(state.playheadSec, maxTime)}%`;
    const desktop = $('desktop-clock');
    if (desktop) desktop.textContent = formatClock(state.playheadSec, false);
    const playheadX = microscope.timelineX ? microscope.timelineX(state.run, state, state.playheadSec) : state.playheadSec * (Number(state.timelineZoom) || 12) / 60;
    $('app')?.querySelectorAll('.playhead,.playhead-line').forEach(node => { node.style.left = `${Math.round(playheadX)}px`; });
    $('app')?.querySelectorAll('.timeline-block.selected').forEach(node => node.classList.remove('selected'));
    if (current) $('app')?.querySelector(`[data-event-id="${CSS.escape(current.eventId)}"]`)?.classList.add('selected');
    const mapNode = $('app')?.querySelector('.map-svg');
    if (mapNode) {
      const candidates = gapsApi.detect(state.run);
      mapNode.innerHTML = world.render(state.run, agent.agentId, state.playheadSec, { view: state.mapView, showPaths: state.showPaths, population: state.selected.scale === 'population', gapEventIds: new Set(candidates.flatMap(candidate => candidate.eventIds)), zoom: state.mapZoom });
    }
    const inspector = $('app')?.querySelector('.inspector-window');
    if (inspector) inspector.outerHTML = microscope.renderInspector(state.run, state, gapsApi.detect(state.run));
    const status = $('app')?.querySelector('.play-controls .status-badge');
    if (status) status.textContent = `${agent.agentId} · ${selectors.getAgentState(agent, state.playheadSec).status === 'active' ? '活动中' : selectors.getAgentState(agent, state.playheadSec).status === 'departed' ? '已离场' : '未入场'}`;
  }

  function download(format) {
    if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') return;
    const candidates = gapsApi.detect(state.run);
    const content = format === 'csv' ? exportsApi.toCSV(state.run, candidates, state.reviews) : exportsApi.toJSON(state.run, candidates, state.reviews);
    const mime = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `activity-atlas-${state.run.manifest.runId}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`已导出 ${state.run.events.length} 条事件和 ${candidates.length} 个候选的 ${format.toUpperCase()} 快照。`);
  }

  function readNotes() {
    try { return root.localStorage.getItem('activity-atlas:research-notes') || ''; } catch { return ''; }
  }

  function saveNotes(value) {
    try { root.localStorage.setItem('activity-atlas:research-notes', value); } catch { /* Offline review remains available in the current page. */ }
  }

  function setPreset(name) {
    if (name === 'first') stateApi.updateDraft(state, { familiar: 10, skill: 60, explore: 50 });
    if (name === 'efficient') stateApi.updateDraft(state, { familiar: 65, patience: 10, explore: 15 });
    if (name === 'explore') stateApi.updateDraft(state, { familiar: 35, patience: 45, explore: 90 });
    render();
  }

  function runService() {
    const policy = state.servicePolicy || 'smart';
    performRun(state.runConfig, policy);
  }

  function onClick(event) {
    const target = event.target.closest('[data-action]');
    if (!target) {
      if (!event.target.closest('.classic-menu-item') && state.openMenu) { state.openMenu = null; renderChrome(); }
      return;
    }
    const action = target.dataset.action;
    if (action === 'go-page') { state.page = target.dataset.page; state.openMenu = null; state.playing = false; render(); }
    if (action === 'run') performRun();
    if (action === 'select-scale') chooseScale(target.dataset.scale);
    if (action === 'select-agent') selectAgent(target.dataset.agentId);
    if (action === 'select-event' || action === 'inspect-event') selectEvent(target.dataset.eventId);
    if (action === 'select-activity') {
      const agent = state.run.agents.find(item => item.agentId === state.selected.agentId);
      const event = agent.events.find(item => item.activityId === target.dataset.activityId);
      if (event) { state.selected = { ...state.selected, scale: 'activity', activityId: event.activityId, taskId: null, eventId: event.eventId }; state.playheadSec = event.startSec; render(); }
    }
    if (action === 'select-task') {
      const agent = state.run.agents.find(item => item.agentId === state.selected.agentId);
      const event = agent.events.find(item => item.taskId === target.dataset.taskId);
      if (event) { state.selected = { ...state.selected, scale: 'task', taskId: event.taskId, eventId: event.eventId }; state.playheadSec = event.startSec; render(); }
    }
    if (action === 'step-event') seekEventStep(Number(target.dataset.direction));
    if (action === 'toggle-play') { state.playing = !state.playing; if (state.playheadSec >= Math.max(...state.run.agents.map(agent => agent.endSec))) state.playheadSec = 0; render(); }
    if (action === 'toggle-paths') { state.showPaths = !state.showPaths; render(); }
    if (action === 'set-map') { state.mapView = target.dataset.view; render(); }
    if (action === 'export') download(target.dataset.format || 'json');
    if (action === 'export-csv') download('csv');
    if (action === 'export-json') download('json');
    if (action === 'reset') { state.draftConfig = { ...engine.defaults }; performRun(state.draftConfig, 'baseline'); }
    if (action === 'reset-time') { updateTime(0, true); }
    if (action === 'preset') setPreset(target.dataset.preset);
    if (action === 'review-gap') {
      const candidate = currentCandidate(target.dataset.gapId);
      if (candidate) stateApi.reviewGap(state, candidate.runId, candidate.gapId, target.dataset.status, stateApi.getGapReview(state, candidate.runId, candidate.gapId)?.note || '');
      render();
    }
    if (action === 'run-service') runService();
    if (action === 'menu-toggle') { state.openMenu = state.openMenu === target.dataset.menu ? null : target.dataset.menu; renderChrome(); }
    if (action === 'menu-command') {
      const command = target.dataset.command;
      state.openMenu = null;
      if (command.startsWith('page:')) state.page = command.slice(5);
      if (command === 'run') performRun();
      if (command === 'reset') { state.draftConfig = { ...engine.defaults }; performRun(state.draftConfig, 'baseline'); }
      if (command === 'export-csv') download('csv');
      if (command === 'export-json') download('json');
      if (command === 'toggle-play') state.playing = !state.playing;
      if (command === 'reset-time') state.playheadSec = 0;
      render();
    }
    if (action === 'show-help') { state.page = 'help'; state.openMenu = null; render(); }
    if (action === 'toggle-start') $('start-menu')?.classList.toggle('hidden');
    if (action === 'restore-window') $('workbench')?.classList.remove('window-minimized');
    if (action === 'window-control') {
      const shell = $('workbench');
      if (target.dataset.command === 'minimize' || target.dataset.command === 'close') shell?.classList.add('window-minimized');
      if (target.dataset.command === 'maximize') shell?.classList.toggle('window-maximized');
      if (target.dataset.command !== 'maximize') state.playing = false;
    }
  }

  function clampParameter(key, value) {
    if (key === 'count') return Math.max(1, Math.min(100, Math.round(Number(value) || 1)));
    if (key === 'seed') return Math.max(0, Math.min(999999, Math.round(Number(value) || 0)));
    if (key === 'group') return value === 'alone' ? 'alone' : 'friends';
    const meta = parameters.find(item => item.key === key);
    if (!meta) return value;
    return Math.max(meta.min, Math.min(meta.max, Number(value)));
  }

  function onInput(event) {
    const target = event.target;
    const field = target.dataset.field;
    if (field === 'parameter') {
      const value = clampParameter(target.dataset.key, target.value);
      stateApi.updateDraft(state, { [target.dataset.key]: value });
      const output = $(`output-${target.dataset.key}`);
      const meta = parameters.find(item => item.key === target.dataset.key);
      if (output) output.textContent = `${value}${meta.unit}`;
      const footer = $('footer-status');
      if (footer) footer.textContent = 'Draft parameters edited · Run simulation to apply';
    }
    if (field === 'search') {
      state.filters.query = target.value;
    }
    if (field === 'playheadSec') {
      updateTime(target.value, false);
    }
    if (field === 'timelineZoom') {
      state.timelineZoom = Number(target.value);
      const output = target.parentElement.querySelector('output');
      if (output) output.textContent = `${state.timelineZoom}px/min`;
    }
  }

  function onChange(event) {
    const target = event.target;
    const field = target.dataset.field;
    if (field === 'parameter-number') {
      const value = clampParameter(target.dataset.key, target.value);
      stateApi.updateDraft(state, { [target.dataset.key]: value });
      render();
    } else if (field === 'parameter-select') {
      stateApi.updateDraft(state, { [target.dataset.key]: clampParameter(target.dataset.key, target.value) });
      render();
    } else if (field === 'query') {
      state.filters.query = target.value;
      render();
    } else if (field === 'track' || field === 'taskId' || field === 'outcome') {
      state.filters[field] = target.value;
      render();
    } else if (field === 'gapOnly' || field === 'foldWaits') {
      if (field === 'gapOnly') state.filters.gapOnly = target.checked;
      else state.foldWaits = target.checked;
      render();
    } else if (field === 'timelineZoom') {
      state.timelineZoom = Number(target.value);
      render();
    } else if (field === 'playheadSec') {
      updateTime(target.value, true);
    } else if (field === 'selectedAgentId') {
      selectAgent(target.value);
    } else if (field === 'gap-category') {
      state.gapFilters.category = target.value;
      render();
    } else if (field === 'gap-status') {
      state.gapFilters.status = target.value;
      render();
    } else if (field === 'service-policy') {
      state.servicePolicy = target.value;
      render();
    } else if (field === 'review-note') {
      const candidate = currentCandidate(target.dataset.gapId);
      if (candidate) {
        const previous = stateApi.getGapReview(state, candidate.runId, candidate.gapId);
        stateApi.reviewGap(state, candidate.runId, candidate.gapId, previous ? previous.status : 'candidate', target.value);
      }
    } else if (field === 'research-notes') {
      saveNotes(target.value);
    }
  }

  function onKeyDown(event) {
    if (event.code === 'Escape' && state.openMenu) { state.openMenu = null; renderChrome(); }
    if (event.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
      event.preventDefault(); state.playing = !state.playing; render();
    }
    if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) && state.page === 'sim') {
      event.preventDefault(); seekEventStep(event.key === 'ArrowRight' ? 1 : -1);
    }
  }

  function tick() {
    if (!state || !state.playing || state.page !== 'sim') return;
    const speed = Number($('app')?.querySelector('[data-field="speed"]')?.value || 60);
    const maxTime = Math.max(...state.run.agents.map(agent => agent.endSec));
    const next = Math.min(maxTime, state.playheadSec + speed * .1);
    updateTime(next, false);
    if (next >= maxTime) { state.playing = false; render(); }
  }

  function boot() {
    if (booted || typeof document === 'undefined' || !engine || !stateApi) return;
    booted = true;
    state = stateApi.createState(engine.defaults);
    state.page = 'sim';
    state.mapView = 'iso';
    state.mapZoom = 1;
    state.showPaths = true;
    state.timelineZoom = 12;
    state.foldWaits = false;
    state.gapFilters = { category: 'all', status: 'all' };
    state.servicePolicy = 'smart';
    state.policy = 'baseline';
    runSequence = 1;
    const run = engine.run(state.draftConfig, 'baseline', `run-${String(runSequence).padStart(3, '0')}`);
    stateApi.applyRun(state, run);
    state.selected.scale = 'population';
    state.selected.agentId = run.agents[0].agentId;
    state.selected.eventId = run.agents[0].events[0].eventId;
    state.playheadSec = run.agents[0].events[0].startSec;
    render();
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKeyDown);
    $('start-button')?.addEventListener('click', () => $('start-menu')?.classList.toggle('hidden'));
    document.querySelector('.taskbar [data-open="discover"]')?.addEventListener('click', () => { state.page = 'discover'; render(); });
    intervalId = setInterval(tick, 100);
  }

  return { modules, parameters, renderModule, boot, getState: () => state };
});
