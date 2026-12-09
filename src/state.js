/* global module */
(function attachState(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtlasState = api;
})(globalThis, function createStateModule(root) {
  const STORAGE_KEY = 'activity-atlas:gap-reviews:v0.3';
  const engine = root.AtlasEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const clone = value => JSON.parse(JSON.stringify(value));

  function safeStorage(storage) {
    if (storage !== undefined) return storage;
    try { return root.localStorage; } catch { return null; }
  }

  function readReviews(storage) {
    try {
      const raw = storage && storage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }

  function createState(initialConfig = (engine ? engine.defaults : {}), storage) {
    const availableStorage = safeStorage(storage);
    return {
      draftConfig: clone(initialConfig),
      runConfig: null,
      run: null,
      page: 'sim',
      playheadSec: 0,
      playing: false,
      selected: { scale: 'population', agentId: null, activityId: null, taskId: null, eventId: null },
      filters: { query: '', track: 'all', taskId: 'all', outcome: 'all', gapOnly: false },
      reviews: readReviews(availableStorage),
      reviewStorage: availableStorage,
      reviewStorageAvailable: Boolean(availableStorage),
    };
  }

  function updateDraft(state, patch) {
    state.draftConfig = { ...state.draftConfig, ...clone(patch) };
    return state.draftConfig;
  }

  function deepFreeze(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
    return value;
  }

  function applyRun(state, run) {
    state.run = deepFreeze(clone(run));
    state.runConfig = deepFreeze(clone(run.manifest.parameters));
    state.playheadSec = 0;
    state.playing = false;
    const first = run.agents[0];
    state.selected = { scale: 'population', agentId: first ? first.agentId : null, activityId: null, taskId: null, eventId: null };
    state.filters = { query: '', track: 'all', taskId: 'all', outcome: 'all', gapOnly: false };
    return state.run;
  }

  function configDiff(state) {
    if (!state.runConfig) return {};
    const keys = new Set([...Object.keys(state.runConfig), ...Object.keys(state.draftConfig)]);
    const diff = {};
    for (const key of keys) {
      if (state.runConfig[key] !== state.draftConfig[key]) diff[key] = { applied: state.runConfig[key], draft: state.draftConfig[key] };
    }
    return diff;
  }

  function reviewKey(runId, gapId) {
    return `${runId}::${gapId}`;
  }

  function persistReviews(state) {
    try {
      if (!state.reviewStorage) return false;
      state.reviewStorage.setItem(STORAGE_KEY, JSON.stringify(state.reviews));
      state.reviewStorageAvailable = true;
      return true;
    } catch {
      state.reviewStorageAvailable = false;
      return false;
    }
  }

  function reviewGap(state, runId, gapId, status, note = '') {
    const allowed = new Set(['candidate', 'accepted', 'rejected', 'needs_evidence']);
    if (!allowed.has(status)) throw new Error(`Invalid Gap review status: ${status}`);
    const review = { status, note: String(note), updatedAt: new Date().toISOString() };
    state.reviews[reviewKey(runId, gapId)] = review;
    persistReviews(state);
    return review;
  }

  function getGapReview(state, runId, gapId) {
    return state.reviews[reviewKey(runId, gapId)] || null;
  }

  return { STORAGE_KEY, createState, updateDraft, applyRun, configDiff, reviewGap, getGapReview };
});
