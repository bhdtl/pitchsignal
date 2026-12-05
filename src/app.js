import { generateSimulatedPlayer } from './data/players.js';
import {
  STORAGE_LANG_KEY,
  detectInitialLanguage,
  t,
} from './i18n/translations.js';
import {
  renderCompare,
  renderDirectory,
  renderDossier,
  renderModals,
  renderOverview,
  renderSidebar,
  renderTopbar,
} from './components/views.js';
import {
  addCustomSourceLive,
  analyzePlayerLive,
  deletePersistedPlayer,
  fetchApiHealth,
  fetchPersistedPlayers,
  persistTrackToggle,
  syncPlayerLive,
} from './services/api.js';

const state = {
  lang: detectInitialLanguage(),
  activeView: 'overview', // overview | directory | dossier | compare
  loadingInitial: true,
  apiHealth: {
    mode: 'prototype',
    openrouterConfigured: false,
    tavilyConfigured: false,
    supabaseConfigured: false,
  },
  players: [],
  alerts: [],
  selectedPlayerId: null,
  compareIds: [],
  discovery: {
    query: '',
    scanning: false,
    targetName: '',
    step: 0,
  },
  dirFilters: {
    search: '',
    position: 'all',
    risk: 'all',
    freshness: 'all',
  },
  dossierUi: {
    timeframe: 'all',
    sourceFilter: 'all',
    traitFilter: '',
    syncing: false,
  },
  modal: null, // null | 'cmd' | 'add-source'
  cmdQuery: '',
  toast: null, // { message, type: 'ok' | 'error' }
};

let toastTimer = null;

function showToast(message, type = 'ok') {
  state.toast = { message, type };
  render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    state.toast = null;
    render();
  }, type === 'error' ? 5800 : 3800);
}

function setLang(lang) {
  state.lang = lang;
  try {
    localStorage.setItem(STORAGE_LANG_KEY, lang);
  } catch (_) {}
  document.documentElement.lang = lang;
  render();
}

function upsertPlayerInState(dossier) {
  const idx = state.players.findIndex((p) => p.id === dossier.id);
  if (idx >= 0) {
    state.players[idx] = dossier;
  } else {
    state.players.unshift(dossier);
  }
}

function openPlayer(id) {
  state.selectedPlayerId = id;
  state.activeView = 'dossier';
  state.dossierUi.traitFilter = '';
  state.dossierUi.sourceFilter = 'all';
  state.modal = null;
  state.cmdQuery = '';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function runDiscoveryScan(rawName) {
  const name = rawName.trim();
  if (!name || state.discovery.scanning) return;

  state.modal = null;
  state.cmdQuery = '';
  state.activeView = 'overview';
  state.discovery.query = name;
  state.discovery.targetName = name;
  state.discovery.scanning = true;
  state.discovery.step = 0;
  render();

  // Live Pipeline Mode (Vercel /api/analyze -> Tavily + YouTube Transcripts + OpenRouter + Supabase)
  if (state.apiHealth.mode === 'live') {
    const timers = [
      setTimeout(() => { state.discovery.step = 1; render(); }, 900),
      setTimeout(() => { state.discovery.step = 2; render(); }, 2800),
      setTimeout(() => { state.discovery.step = 3; render(); }, 5200),
    ];

    try {
      const res = await analyzePlayerLive(name, false);
      timers.forEach(clearTimeout);

      if (res.ok && res.data?.dossier) {
        const dossier = res.data.dossier;
        upsertPlayerInState(dossier);
        state.discovery.scanning = false;
        state.discovery.query = '';
        openPlayer(dossier.id);

        if (res.data.cached) {
          showToast(
            state.lang === 'de'
              ? `Aus Supabase-Cache geladen (${dossier.name}) · 0 API-Credits verbraucht.`
              : `Loaded fresh dossier from Supabase cache (${dossier.name}) · 0 API credits used.`
          );
        } else {
          showToast(
            state.lang === 'de'
              ? `Live-Scan abgeschlossen: ${res.data.discoveredCount || dossier.evidence.length} echte Quellen analysiert.`
              : `Live scan complete: ${res.data.discoveredCount || dossier.evidence.length} real sources synthesized.`
          );
        }
        return;
      }

      state.discovery.scanning = false;
      render();
      showToast(res.data?.error || 'Live discovery failed. Check Vercel API logs.', 'error');
      return;
    } catch (err) {
      timers.forEach(clearTimeout);
      state.discovery.scanning = false;
      render();
      showToast(`Network error during live scan: ${err.message}`, 'error');
      return;
    }
  }

  // Prototype Simulation Fallback (when running locally without API keys)
  const existing = state.players.find(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  );

  const stepDelays = [350, 750, 1200, 1650];
  stepDelays.forEach((ms, idx) => {
    setTimeout(() => {
      state.discovery.step = idx;
      render();
    }, ms);
  });

  setTimeout(() => {
    let target = existing;
    if (!target) {
      target = generateSimulatedPlayer(name);
      state.players.unshift(target);
    }
    state.discovery.scanning = false;
    state.discovery.query = '';
    openPlayer(target.id);
  }, 2050);
}

async function syncPlayerDelta(playerId) {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || state.dossierUi.syncing) return;

  state.dossierUi.syncing = true;
  render();

  if (state.apiHealth.mode === 'live') {
    try {
      const existingUrls = (player.evidence || []).map((e) => e.url).filter(Boolean);
      const res = await syncPlayerLive(player.id, player.name, existingUrls);
      state.dossierUi.syncing = false;

      if (!res.ok) {
        render();
        showToast(res.data?.error || 'Delta sync failed.', 'error');
        return;
      }

      if (res.data.updated && res.data.dossier) {
        upsertPlayerInState(res.data.dossier);
        showToast(
          state.lang === 'de'
            ? `Delta-Sync: ${res.data.newSourcesCount} neue Quelle(n) indexiert & eingerechnet.`
            : `Delta sync: ${res.data.newSourcesCount} new source(s) indexed and merged.`
        );
      } else {
        player.freshness = 'fresh';
        player.lastSyncedLabel = { en: 'just now', de: 'gerade eben' };
        showToast(t(state.lang, 'dossier.noDeltaToast'));
      }
      return;
    } catch (err) {
      state.dossierUi.syncing = false;
      render();
      showToast(`Delta sync error: ${err.message}`, 'error');
      return;
    }
  }

  // Prototype fallback
  setTimeout(() => {
    const wasStale = player.freshness === 'stale';
    player.freshness = 'fresh';
    player.lastSyncedLabel = { en: 'just now', de: 'gerade eben' };

    if (wasStale) {
      player.sourcesBreakdown.youtube += 1;
      player.evidence.unshift({
        id: `ev-sync-${Date.now()}`,
        sourceType: 'youtube',
        outlet: 'Sky Sport DE (Delta Sync)',
        title: `${player.name} · Latest Post-Match Flash Interview`,
        timestamp: '01:12',
        date: '2026-12-01',
        within12m: true,
        context: 'win',
        traits: ['composure', 'teamOrientation', 'accountability'],
        quoteOriginal:
          '„Wir sind heute ruhig geblieben, auch als es hektisch wurde. Genau diese Reife brauchen wir über die nächsten Wochen.“',
        quoteTranslated:
          '"We stayed calm today even when things got hectic. That is the exact maturity we need over the coming weeks."',
        signalNote: {
          en: 'Fresh delta interview indexed automatically without re-running older sources.',
          de: 'Neues Delta-Interview automatisch ergänzt, ohne ältere Quellen neu zu analysieren.',
        },
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(player.name + ' post match interview')}`,
      });
      state.alerts = state.alerts.filter((a) => a.playerId !== player.id);
      state.dossierUi.syncing = false;
      showToast(t(state.lang, 'dossier.deltaToast'));
    } else {
      state.dossierUi.syncing = false;
      showToast(t(state.lang, 'dossier.noDeltaToast'));
    }
  }, 950);
}

async function bootstrapLiveBackend() {
  const health = await fetchApiHealth();
  state.apiHealth = health;

  if (health.supabaseConfigured) {
    const persisted = await fetchPersistedPlayers();
    state.players = persisted.players || [];
    state.alerts = persisted.alerts || [];
    if (state.players.length > 0) {
      state.selectedPlayerId = state.players[0].id;
      state.compareIds = [
        state.players[0].id,
        state.players[1]?.id || state.players[0].id,
      ];
    }
  }
  state.loadingInitial = false;
  render();
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const activeEl = document.activeElement;
  const focusId = activeEl && activeEl.id ? activeEl.id : null;
  const selStart = focusId && 'selectionStart' in activeEl ? activeEl.selectionStart : null;

  let mainContent = '';
  if (state.activeView === 'overview') mainContent = renderOverview(state);
  else if (state.activeView === 'directory') mainContent = renderDirectory(state);
  else if (state.activeView === 'dossier') mainContent = renderDossier(state);
  else if (state.activeView === 'compare') mainContent = renderCompare(state);

  root.innerHTML = `
    <div class="app-shell">
      ${renderSidebar(state)}
      <div class="main-column">
        ${renderTopbar(state)}
        <main class="content-container">
          ${mainContent}
        </main>
      </div>
    </div>
    ${renderModals(state)}
    ${
      state.toast
        ? `<div class="toast ${state.toast.type === 'error' ? 'error' : ''}"><span style="color:${state.toast.type === 'error' ? 'var(--accent-coral)' : 'var(--accent-emerald)'}">${state.toast.type === 'error' ? '!' : '✓'}</span><span>${state.toast.message}</span></div>`
        : ''
    }
  `;

  if (focusId) {
    const nextEl = document.getElementById(focusId);
    if (nextEl) {
      nextEl.focus();
      if (selStart !== null && nextEl.setSelectionRange) {
        nextEl.setSelectionRange(selStart, selStart);
      }
    }
  }
}

// Event Delegation
document.addEventListener('click', (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  if (action === 'close-modal-backdrop') {
    if (e.target === actionEl) {
      state.modal = null;
      state.cmdQuery = '';
      render();
    }
    return;
  }

  if (action === 'close-modal') {
    state.modal = null;
    state.cmdQuery = '';
    render();
    return;
  }

  if (action === 'nav') {
    state.activeView = actionEl.dataset.view;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (action === 'set-lang') {
    setLang(actionEl.dataset.lang);
    return;
  }

  if (action === 'open-player') {
    openPlayer(actionEl.dataset.id);
    return;
  }

  if (action === 'quick-scan') {
    runDiscoveryScan(actionEl.dataset.name);
    return;
  }

  if (action === 'toggle-track') {
    e.stopPropagation();
    const p = state.players.find((x) => x.id === actionEl.dataset.id);
    if (p) {
      p.tracked = !p.tracked;
      render();
      if (state.apiHealth.supabaseConfigured) {
        persistTrackToggle(p.id, p.tracked);
      }
    }
    return;
  }

  if (action === 'compare-with') {
    e.stopPropagation();
    const id = actionEl.dataset.id;
    const other = state.players.find((p) => p.id !== id)?.id || id;
    state.compareIds = [id, other];
    state.activeView = 'compare';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (action === 'delete-player') {
    e.stopPropagation();
    const id = actionEl.dataset.id;
    const target = state.players.find((p) => p.id === id);
    if (!target) return;
    state.players = state.players.filter((p) => p.id !== id);
    state.alerts = state.alerts.filter((a) => a.playerId !== id);
    state.selectedPlayerId = state.players[0]?.id || null;
    if (!state.selectedPlayerId) state.activeView = 'overview';
    if (state.apiHealth.supabaseConfigured) {
      deletePersistedPlayer(id);
    }
    showToast(
      state.lang === 'de'
        ? `Profil „${target.name}“ wurde entfernt.`
        : `Deleted profile "${target.name}".`
    );
    return;
  }

  if (action === 'dir-filter') {
    state.dirFilters[actionEl.dataset.key] = actionEl.dataset.val;
    render();
    return;
  }

  if (action === 'set-timeframe') {
    state.dossierUi.timeframe = actionEl.dataset.val;
    render();
    return;
  }

  if (action === 'filter-source') {
    state.dossierUi.sourceFilter = actionEl.dataset.val;
    render();
    return;
  }

  if (action === 'filter-trait') {
    const tr = actionEl.dataset.trait;
    state.dossierUi.traitFilter = state.dossierUi.traitFilter === tr ? '' : tr;
    render();
    if (state.dossierUi.traitFilter) {
      document.getElementById('evidence-locker')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return;
  }

  if (action === 'sync-player') {
    syncPlayerDelta(actionEl.dataset.id);
    return;
  }

  if (action === 'open-add-source') {
    state.modal = 'add-source';
    render();
    return;
  }

  if (action === 'open-cmd') {
    state.modal = 'cmd';
    state.cmdQuery = '';
    render();
    setTimeout(() => document.getElementById('cmd-input')?.focus(), 10);
    return;
  }

  if (action === 'print-brief') {
    window.print();
    return;
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'discovery-input') {
    state.discovery.query = e.target.value;
    return;
  }
  if (e.target.id === 'dir-search-input') {
    state.dirFilters.search = e.target.value;
    render();
    return;
  }
  if (e.target.id === 'cmd-input') {
    state.cmdQuery = e.target.value;
    render();
    return;
  }
});

document.addEventListener('change', (e) => {
  if (e.target.dataset.action === 'compare-select') {
    const slot = Number(e.target.dataset.slot);
    state.compareIds[slot] = e.target.value;
    render();
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'discovery-form') {
    e.preventDefault();
    const input = document.getElementById('discovery-input');
    if (input && input.value.trim()) {
      runDiscoveryScan(input.value);
    }
    return;
  }

  if (e.target.id === 'add-source-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const player = state.players.find((p) => p.id === state.selectedPlayerId);
    if (!player) return;

    const sourceType = fd.get('sourceType') || 'youtube';
    const context = fd.get('context') || 'loss';
    const title = String(fd.get('title') || '').trim();
    const url = String(fd.get('url') || '').trim();
    const quote = String(fd.get('quote') || '').trim();

    state.modal = null;
    render();

    if (state.apiHealth.mode === 'live') {
      showToast(
        state.lang === 'de'
          ? 'Quelle wird extrahiert & mit OpenRouter ausgewertet...'
          : 'Extracting transcript & analyzing source via OpenRouter...'
      );
      try {
        const res = await addCustomSourceLive({
          playerId: player.id,
          playerName: player.name,
          sourceType,
          context,
          title,
          url,
          quote,
        });
        if (res.ok && res.data?.evidence) {
          const ev = res.data.evidence;
          player.sourcesBreakdown[ev.sourceType] = (player.sourcesBreakdown[ev.sourceType] || 0) + 1;
          player.evidence.unshift(ev);
          showToast(t(state.lang, 'dossier.customAddedToast'));
          return;
        }
        showToast(res.data?.error || 'Failed to add custom source.', 'error');
        return;
      } catch (err) {
        showToast(`Error adding source: ${err.message}`, 'error');
        return;
      }
    }

    // Prototype fallback
    player.sourcesBreakdown[sourceType] = (player.sourcesBreakdown[sourceType] || 0) + 1;
    player.evidence.unshift({
      id: `ev-custom-${Date.now()}`,
      sourceType,
      outlet: 'Scout Custom Source',
      title,
      timestamp: sourceType === 'youtube' ? 'CUSTOM' : 'LINK',
      date: new Date().toISOString().slice(0, 10),
      within12m: true,
      context,
      traits: ['accountability', 'composure'],
      quoteOriginal:
        quote ||
        (state.lang === 'de'
          ? 'Manuell hinzugefügte Scouting-Quelle – bereit für OpenRouter-Transkription im Live-Modus.'
          : 'Manually submitted scouting source — queued for live OpenRouter transcript extraction.'),
      quoteTranslated: quote || null,
      signalNote: {
        en: 'Added manually by scouting staff to refine behavioral profile.',
        de: 'Manuell vom Scouting-Team zur Profil-Schärfung ergänzt.',
      },
      url,
    });

    showToast(t(state.lang, 'dossier.customAddedToast'));
  }
});

// Keyboard shortcuts: Cmd/Ctrl+K, '/', Escape, Enter inside cmd palette
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    state.modal = state.modal === 'cmd' ? null : 'cmd';
    state.cmdQuery = '';
    render();
    if (state.modal === 'cmd') {
      setTimeout(() => document.getElementById('cmd-input')?.focus(), 10);
    }
    return;
  }

  if (e.key === 'Escape' && state.modal) {
    state.modal = null;
    state.cmdQuery = '';
    render();
    return;
  }

  if (e.key === 'Enter' && state.modal === 'cmd' && state.cmdQuery.trim()) {
    e.preventDefault();
    runDiscoveryScan(state.cmdQuery);
    return;
  }

  if (
    e.key === '/' &&
    !state.modal &&
    document.activeElement.tagName !== 'INPUT' &&
    document.activeElement.tagName !== 'TEXTAREA'
  ) {
    if (state.activeView === 'directory') {
      e.preventDefault();
      document.getElementById('dir-search-input')?.focus();
    } else if (state.activeView === 'overview') {
      e.preventDefault();
      document.getElementById('discovery-input')?.focus();
    }
  }
});

document.documentElement.lang = state.lang;
render();
bootstrapLiveBackend();
