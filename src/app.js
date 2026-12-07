import {
  STORAGE_LANG_KEY,
  detectInitialLanguage,
  t,
} from './i18n/translations.js';
import {
  renderChemistry,
  renderClubs,
  renderCoachDossier,
  renderCoaches,
  renderCompare,
  renderDirectory,
  renderDiscoverySuggestions,
  renderDossier,
  renderModals,
  renderOverview,
  renderSidebar,
  renderTopbar,
} from './components/views.js';
import {
  addCustomSourceLive,
  analyzeCoachLive,
  analyzePlayerLive,
  deletePersistedCoach,
  deletePersistedPlayer,
  fetchApiHealth,
  fetchPersistedCoaches,
  fetchPersistedPlayers,
  generateChemistryBriefLive,
  persistTrackToggle,
  syncPlayerLive,
} from './services/api.js';
import {
  analyzeSquadArchetypeMix,
  classifyCoachArchetype,
  classifyPlayerArchetype,
  getPlayerCoachTypeMatch,
  getTypePairBonus,
} from './services/archetypes.js';
import {
  computeLiveChemistry,
  extractClubsFromData,
  normalizeClubKey,
  resolveChemistryClubAndSquad,
} from './services/chemistry.js';
import {
  computeLeagueSynergyRankings,
  simulateTransferImpact,
} from './services/synergy.js';

const CHEM_PREFS_KEY = 'pitchsignal_club_prefs';

function loadClubPrefs() {
  try {
    const raw = localStorage.getItem(CHEM_PREFS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return {};
}

function saveClubPrefs(chemUi) {
  try {
    localStorage.setItem(
      CHEM_PREFS_KEY,
      JSON.stringify({
        clubId: chemUi.clubId,
        coachId: chemUi.coachId,
        squadIds: chemUi.squadIds,
        mediaPressure: chemUi.mediaPressure,
        targetRole: chemUi.targetRole,
      })
    );
  } catch (_) {}
}

const savedPrefs = loadClubPrefs();

const state = {
  lang: detectInitialLanguage(),
  activeView: 'overview', // overview | directory | dossier | coaches | coach-dossier | compare
  loadingInitial: true,
  apiHealth: {
    checked: false,
    apiReachable: false,
    mode: 'checking',
    openrouterConfigured: false,
    tavilyConfigured: false,
    supabaseConfigured: false,
  },
  players: [],
  coaches: [],
  coachTableReady: true,
  alerts: [],
  selectedPlayerId: null,
  selectedCoachId: null,
  compareIds: [],
  compareTab: 'ocean', // ocean | traits
  discovery: {
    query: '',
    scanning: false,
    targetName: '',
    step: 0,
    suggestOpen: false,
    noSources: null, // { name } when 0 public interviews exist
  },
  customSourceTargetName: '',
  coachDiscovery: {
    query: '',
    scanning: false,
    targetName: '',
    step: 0,
    suggestOpen: false,
  },
  dirFilters: {
    search: '',
    position: 'all',
    risk: 'all',
    freshness: 'all',
    archetype: 'all',
  },
  dossierUi: {
    timeframe: 'all',
    sourceFilter: 'all',
    contextFilter: 'all',
    traitFilter: '',
    profileTab: 'ocean', // ocean | radar
    showAllQuotes: false,
    showRegistry: false,
    syncing: false,
    syncStep: 0,
  },
  coachUi: {
    timeframe: 'all',
    sourceFilter: 'all',
    contextFilter: 'all',
    dimFilter: '',
    profileTab: 'ocean', // ocean | radar
    showAllQuotes: false,
    showRegistry: false,
    syncing: false,
    syncStep: 0,
  },
  chemistryUi: {
    leagueFilter: 'bundesliga', // bundesliga | all
    inspectClubId: '',
    clubId: savedPrefs.clubId ? normalizeClubKey(savedPrefs.clubId) : '',
    candidateId: null,
    coachId: savedPrefs.coachId || '',
    squadIds: Array.isArray(savedPrefs.squadIds) ? savedPrefs.squadIds : [],
    excludedSquadIds: [],
    showPairDetails: false,
    mediaPressure: savedPrefs.mediaPressure || 'moderate',
    targetRole: savedPrefs.targetRole || 'leader',
    loading: false,
    loadingStep: 0,
    brief: null,
  },
  picker: {
    openId: null,
    query: '',
    highlightIndex: 0,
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
  }, type === 'error' ? 7500 : 4000);
}

function setLang(lang) {
  state.lang = lang;
  try {
    localStorage.setItem(STORAGE_LANG_KEY, lang);
  } catch (_) {}
  document.documentElement.lang = lang;
  render();
}

function upsertPlayerInState(dossier, replacedId = null) {
  if (replacedId && replacedId !== dossier.id) {
    state.players = state.players.filter((p) => p.id !== replacedId);
    if (state.selectedPlayerId === replacedId) state.selectedPlayerId = dossier.id;
    if (state.chemistryUi.candidateId === replacedId) state.chemistryUi.candidateId = dossier.id;
    state.chemistryUi.squadIds = state.chemistryUi.squadIds.map((x) => (x === replacedId ? dossier.id : x));
  }
  const idx = state.players.findIndex((p) => p.id === dossier.id);
  if (idx >= 0) {
    state.players[idx] = dossier;
  } else {
    state.players.unshift(dossier);
  }
}

function upsertCoachInState(coach, replacedId = null) {
  if (replacedId && replacedId !== coach.id) {
    state.coaches = state.coaches.filter((c) => c.id !== replacedId);
    if (state.selectedCoachId === replacedId) state.selectedCoachId = coach.id;
    if (state.chemistryUi.coachId === replacedId) {
      state.chemistryUi.coachId = coach.id;
      saveClubPrefs(state.chemistryUi);
    }
  }
  const idx = state.coaches.findIndex((c) => c.id === coach.id);
  if (idx >= 0) {
    state.coaches[idx] = coach;
  } else {
    state.coaches.unshift(coach);
  }
}

function openCoach(id) {
  state.selectedCoachId = id;
  state.activeView = 'coach-dossier';
  state.coachUi.dimFilter = '';
  state.coachUi.sourceFilter = 'all';
  state.coachUi.contextFilter = 'all';
  state.coachUi.showAllQuotes = false;
  state.coachUi.showRegistry = false;
  state.coachDiscovery.suggestOpen = false;
  state.coachDiscovery.query = '';
  state.modal = null;
  state.cmdQuery = '';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function runCoachScan(rawName, forceRefresh = false) {
  const name = rawName.trim();
  if (!name || state.coachDiscovery.scanning) return;

  state.modal = null;
  state.cmdQuery = '';
  if (!forceRefresh) {
    state.activeView = 'coaches';
    state.coachDiscovery.query = name;
    state.coachDiscovery.targetName = name;
    state.coachDiscovery.scanning = true;
    state.coachDiscovery.step = 0;
  } else {
    state.coachUi.syncing = true;
    state.coachUi.syncStep = 0;
  }
  render();

  const timers = !forceRefresh
    ? [
        setTimeout(() => { state.coachDiscovery.step = 1; render(); }, 1000),
        setTimeout(() => { state.coachDiscovery.step = 2; render(); }, 3200),
        setTimeout(() => { state.coachDiscovery.step = 3; render(); }, 6000),
      ]
    : [
        setTimeout(() => { state.coachUi.syncStep = 1; render(); }, 1000),
        setTimeout(() => { state.coachUi.syncStep = 2; render(); }, 3500),
        setTimeout(() => { state.coachUi.syncStep = 3; render(); }, 7000),
      ];

  try {
    const res = await analyzeCoachLive(name, forceRefresh);
    timers.forEach(clearTimeout);
    state.coachDiscovery.scanning = false;
    state.coachUi.syncing = false;

    if (res.ok && res.data?.coach) {
      const coach = res.data.coach;
      upsertCoachInState(coach, res.data.replacedId || null);
      state.coachDiscovery.query = '';
      if (res.data.dbWarning) {
        state.coachTableReady = false;
      }
      openCoach(coach.id);
      if (res.data.cached) {
        showToast(
          state.lang === 'de'
            ? `Gespeichertes Trainer-Profil geladen (${coach.name}).`
            : `Loaded saved coach profile (${coach.name}).`
        );
      } else {
        showToast(
          state.lang === 'de'
            ? `Trainer-Analyse abgeschlossen: ${res.data.discoveredCount || coach.evidence.length} Quellen ausgewertet.`
            : `Coach analysis complete: ${res.data.discoveredCount || coach.evidence.length} sources reviewed.`
        );
      }
      return;
    }

    render();
    showToast(res.data?.error || `Coach API Error (HTTP ${res.status})`, 'error');
  } catch (err) {
    timers.forEach(clearTimeout);
    state.coachDiscovery.scanning = false;
    state.coachUi.syncing = false;
    render();
    showToast(`Coach analysis error: ${err.message}`, 'error');
  }
}

async function runChemistryBrief() {
  if (state.chemistryUi.loading) return;
  const candidate =
    state.players.find((p) => p.id === state.chemistryUi.candidateId) || state.players[0];
  if (!candidate) return;

  const coach = (state.coaches || []).find((c) => c.id === state.chemistryUi.coachId) || null;
  const { activeClub, activeSquad } = resolveChemistryClubAndSquad(
    state.players,
    state.coaches,
    state.chemistryUi,
    candidate
  );
  const squad = activeSquad.slice(0, 15);

  state.chemistryUi.loading = true;
  state.chemistryUi.loadingStep = 0;
  render();
  setTimeout(() => {
    document
      .getElementById('chemistry-loading-terminal')
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 30);

  const timers = [
    setTimeout(() => { state.chemistryUi.loadingStep = 1; render(); }, 1100),
    setTimeout(() => { state.chemistryUi.loadingStep = 2; render(); }, 3200),
    setTimeout(() => { state.chemistryUi.loadingStep = 3; render(); }, 6200),
  ];

  try {
    const candArch = classifyPlayerArchetype(candidate);
    const coachArch = coach ? classifyCoachArchetype(coach) : null;
    const liveChem = computeLiveChemistry(
      candidate,
      coach,
      squad,
      state.chemistryUi.mediaPressure,
      state.chemistryUi.targetRole,
      'en'
    );
    const typePairing = coachArch
      ? getPlayerCoachTypeMatch(candArch.primary.code, coachArch.primary.code, 'en', liveChem?.coachFit)
      : null;
    const typePairBonus = coachArch
      ? getTypePairBonus(candArch.primary.code, coachArch.primary.code)
      : 0;
    const squadMix = analyzeSquadArchetypeMix(squad, candidate, 'en');
    const squadTypeMixSummary = squadMix.entries
      .map((e) => `${e.count}x ${e.arch.code} (${e.arch.name.en})`)
      .join(', ');
    const activeLeagueLow = (activeClub?.league || '').toLowerCase();
    const clubLeagueFilter =
      activeLeagueLow.includes('bundesliga') && activeLeagueLow.includes('2.')
        ? 'bundesliga2'
        : activeLeagueLow.includes('bundesliga')
          ? 'bundesliga'
          : 'all';
    const rankings = computeLeagueSynergyRankings(
      state.players,
      state.coaches,
      'en',
      clubLeagueFilter
    );
    const impact = simulateTransferImpact(
      activeClub,
      rankings,
      candidate,
      state.chemistryUi.excludedSquadIds,
      coach,
      'en',
      state.chemistryUi.mediaPressure,
      squad
    );
    const transferImpactSummary = impact
      ? {
          overallGrade: impact.overallMatch.grade,
          coachGrade: impact.coachMatch.grade,
          squadGrade: impact.squadMatch ? impact.squadMatch.grade : null,
          envGrade: impact.envMatch.grade,
          beforeGrade: impact.before ? impact.before.overallGrade : null,
          afterGrade: impact.after ? impact.after.overallGrade : null,
          beforeRank: impact.beforeRank,
          afterRank: impact.afterRank,
          totalClubs: impact.totalClubs,
          impactLabel: impact.impactLabel,
          strongLinks: impact.strongLinks.slice(0, 5).map((p) => `${p.teammateName} (${p.grade})`),
          frictionLinks: impact.frictionLinks.slice(0, 4).map((p) => `${p.teammateName} (${p.grade})`),
        }
      : null;
    const res = await generateChemistryBriefLive({
      candidateId: candidate.id,
      clubName: activeClub?.name || '',
      coachId: coach?.id || '',
      squadIds: squad.map((s) => s.id),
      mediaPressure: state.chemistryUi.mediaPressure,
      targetRole: state.chemistryUi.targetRole,
      candidateArchetypeCode: `${candArch.primary.code} (${candArch.primary.name.en})`,
      coachArchetypeCode: coachArch ? `${coachArch.primary.code} (${coachArch.primary.name.en})` : '',
      typePairingVerdict: typePairing ? `${typePairing.level.toUpperCase()} (${typePairing.label})` : '',
      typePairBonus,
      squadTypeMixSummary,
      transferImpactSummary,
      candidatePayload: candidate,
      coachPayload: coach,
      squadPayload: squad,
    });
    timers.forEach(clearTimeout);
    state.chemistryUi.loading = false;

    if (res.ok && res.data?.brief) {
      state.chemistryUi.brief = res.data.brief;
      render();
      document
        .getElementById('chemistry-brief-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(
        state.lang === 'de'
          ? 'Chemie-Gutachten und Saison-Stresstest erstellt.'
          : 'Chemistry report and season stress test generated.'
      );
      return;
    }

    render();
    showToast(res.data?.error || `Chemistry API Error (HTTP ${res.status})`, 'error');
  } catch (err) {
    timers.forEach(clearTimeout);
    state.chemistryUi.loading = false;
    render();
    showToast(`Chemistry error: ${err.message}`, 'error');
  }
}

function openPlayer(id) {
  state.selectedPlayerId = id;
  state.activeView = 'dossier';
  state.discovery.suggestOpen = false;
  state.discovery.query = '';
  state.dossierUi.traitFilter = '';
  state.dossierUi.sourceFilter = 'all';
  state.dossierUi.contextFilter = 'all';
  state.dossierUi.showAllQuotes = false;
  state.dossierUi.showRegistry = false;
  state.coachDiscovery.suggestOpen = false;
  state.coachDiscovery.query = '';
  state.modal = null;
  state.cmdQuery = '';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function runDiscoveryScan(rawName, forceRefresh = false) {
  const name = rawName.trim();
  if (!name || state.discovery.scanning) return;

  state.modal = null;
  state.cmdQuery = '';
  state.activeView = 'overview';
  state.discovery.query = name;
  state.discovery.targetName = name;
  state.discovery.scanning = true;
  state.discovery.step = 0;
  state.discovery.noSources = null;
  render();

  const timers = [
    setTimeout(() => { state.discovery.step = 1; render(); }, 1000),
    setTimeout(() => { state.discovery.step = 2; render(); }, 3200),
    setTimeout(() => { state.discovery.step = 3; render(); }, 6000),
  ];

  try {
    const res = await analyzePlayerLive(name, forceRefresh);
    timers.forEach(clearTimeout);

    if (res.ok && res.data?.dossier) {
      const dossier = res.data.dossier;
      upsertPlayerInState(dossier, res.data.replacedId || null);
      state.discovery.scanning = false;
      state.discovery.query = '';
      openPlayer(dossier.id);

      if (res.data.cached) {
        showToast(
          state.lang === 'de'
            ? `Gespeichertes Dossier geladen (${dossier.name}).`
            : `Loaded saved dossier (${dossier.name}).`
        );
      } else {
        showToast(
          state.lang === 'de'
            ? `Analyse abgeschlossen: ${res.data.discoveredCount || dossier.evidence.length} Quellen ausgewertet.`
            : `Analysis complete: ${res.data.discoveredCount || dossier.evidence.length} sources reviewed.`
        );
      }
      return;
    }

    state.discovery.scanning = false;
    if (res.status === 404 && res.data?.code === 'NO_SOURCES_FOUND') {
      state.discovery.noSources = {
        name: res.data?.playerName || name,
      };
      render();
      return;
    }
    render();
    const errDetail =
      res.data?.error ||
      (res.status === 404 || res.status === 405
        ? state.lang === 'de'
          ? 'API-Endpoint /api/analyze nicht gefunden. Bitte auf deiner Vercel-Live-URL ausführen (nicht lokal mit python http.server).'
          : 'API endpoint /api/analyze not found. Run this on your Vercel deployment URL.'
        : `API Error (HTTP ${res.status})`);
    showToast(errDetail, 'error');
  } catch (err) {
    timers.forEach(clearTimeout);
    state.discovery.scanning = false;
    render();
    showToast(`Live scan network error: ${err.message}`, 'error');
  }
}

async function syncPlayerDelta(playerId) {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || state.dossierUi.syncing) return;

  state.dossierUi.syncing = true;
  state.dossierUi.syncStep = 0;
  render();

  const timers = [
    setTimeout(() => { state.dossierUi.syncStep = 1; render(); }, 1000),
    setTimeout(() => { state.dossierUi.syncStep = 2; render(); }, 3500),
    setTimeout(() => { state.dossierUi.syncStep = 3; render(); }, 7000),
  ];

  try {
    const existingUrls = (player.evidence || []).map((e) => e.url).filter(Boolean);
    const res = await syncPlayerLive(player.id, player.name, existingUrls);
    timers.forEach(clearTimeout);
    state.dossierUi.syncing = false;

    if (!res.ok) {
      render();
      showToast(res.data?.error || `Delta sync failed (HTTP ${res.status}).`, 'error');
      return;
    }

    if (res.data.updated && res.data.dossier) {
      upsertPlayerInState(res.data.dossier, res.data.replacedId || null);
      state.selectedPlayerId = res.data.dossier.id;
      showToast(
        state.lang === 'de'
          ? `Aktualisiert: ${res.data.newSourcesCount} neue Quelle(n) zum Report hinzugefügt.`
          : `Updated: ${res.data.newSourcesCount} new source(s) added to the report.`
      );
    } else {
      player.freshness = 'fresh';
      player.lastSyncedLabel = { en: 'just now', de: 'gerade eben' };
      showToast(t(state.lang, 'dossier.noDeltaToast'));
    }
  } catch (err) {
    timers.forEach(clearTimeout);
    state.dossierUi.syncing = false;
    render();
    showToast(`Delta sync error: ${err.message}`, 'error');
  }
}

async function bootstrapLiveBackend() {
  const health = await fetchApiHealth();
  state.apiHealth = health;

  if (health.supabaseConfigured) {
    const [persisted, persistedCoaches] = await Promise.all([
      fetchPersistedPlayers(),
      fetchPersistedCoaches(),
    ]);
    state.players = persisted.players || [];
    state.alerts = persisted.alerts || [];
    state.coaches = persistedCoaches.coaches || [];
    state.coachTableReady = persistedCoaches.tableReady !== false;
    if (state.players.length > 0) {
      state.selectedPlayerId = state.players[0].id;
      if (!state.chemistryUi.candidateId) {
        state.chemistryUi.candidateId = state.players[0].id;
      }
      state.compareIds = [
        state.players[0].id,
        state.players[1]?.id || state.players[0].id,
      ];
    }
    if (state.coaches.length > 0) {
      state.selectedCoachId = state.coaches[0].id;
    }
    const clubs = extractClubsFromData(state.players, state.coaches);
    const matchedClub = state.chemistryUi.clubId
      ? clubs.find((c) => c.id === state.chemistryUi.clubId)
      : null;
    if (matchedClub) {
      if (!state.chemistryUi.coachId && matchedClub.coach) {
        state.chemistryUi.coachId = matchedClub.coach.id;
      }
    } else if (!savedPrefs.clubId && clubs.length > 0) {
      // Default to the best-covered real club in the database instead of an empty custom slot
      const defaultClub = clubs[0];
      state.chemistryUi.clubId = defaultClub.id;
      state.chemistryUi.coachId = defaultClub.coach ? defaultClub.coach.id : '';
      state.chemistryUi.mediaPressure = defaultClub.mediaPressure;
    } else if (state.coaches.length > 0 && !state.coaches.some((c) => c.id === state.chemistryUi.coachId)) {
      state.chemistryUi.coachId = state.coaches[0].id;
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
  else if (state.activeView === 'coaches') mainContent = renderCoaches(state);
  else if (state.activeView === 'coach-dossier') mainContent = renderCoachDossier(state);
  else if (state.activeView === 'clubs') mainContent = renderClubs(state);
  else if (state.activeView === 'chemistry') mainContent = renderChemistry(state);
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

function applyPickerSelection(pickerId, id) {
  if (pickerId === 'compare-a') {
    state.compareIds[0] = id;
  } else if (pickerId === 'compare-b') {
    state.compareIds[1] = id;
  } else if (pickerId === 'clubs-league') {
    state.chemistryUi.leagueFilter = id || 'all';
    state.chemistryUi.inspectClubId = '';
  } else if (pickerId === 'clubs-jump') {
    state.chemistryUi.inspectClubId = id || '';
  } else if (pickerId === 'chem-candidate') {
    state.chemistryUi.candidateId = id;
    state.chemistryUi.squadIds = state.chemistryUi.squadIds.filter((x) => x !== id);
  } else if (pickerId === 'chem-coach') {
    state.chemistryUi.coachId = id;
    saveClubPrefs(state.chemistryUi);
  } else if (pickerId === 'chem-club') {
    state.chemistryUi.clubId = id;
    state.chemistryUi.excludedSquadIds = [];
    state.chemistryUi.showPairDetails = false;
    if (id) {
      const clubs = extractClubsFromData(state.players, state.coaches);
      const club = clubs.find((c) => c.id === id);
      if (club) {
        state.chemistryUi.coachId = club.coach ? club.coach.id : '';
        state.chemistryUi.mediaPressure = club.mediaPressure;
      }
    }
    saveClubPrefs(state.chemistryUi);
  } else if (pickerId === 'chem-squad-add') {
    if (id && !state.chemistryUi.squadIds.includes(id) && state.chemistryUi.squadIds.length < 12) {
      state.chemistryUi.squadIds = [...state.chemistryUi.squadIds, id];
      saveClubPrefs(state.chemistryUi);
    }
  }
  state.picker.openId = null;
  state.picker.query = '';
  state.picker.highlightIndex = 0;
  render();
}

function refreshSuggestBox(kind) {
  const el = document.getElementById(
    kind === 'coach' ? 'coach-discovery-suggest-box' : 'discovery-suggest-box'
  );
  if (el) {
    el.innerHTML = renderDiscoverySuggestions(kind, state);
  }
}

function closeSuggestBoxes() {
  if (state.discovery.suggestOpen) {
    state.discovery.suggestOpen = false;
    refreshSuggestBox('player');
  }
  if (state.coachDiscovery.suggestOpen) {
    state.coachDiscovery.suggestOpen = false;
    refreshSuggestBox('coach');
  }
}

// Event Delegation
document.addEventListener('click', (e) => {
  // Close open Apple search picker when clicking outside
  if (state.picker.openId && !e.target.closest('[data-picker-root]')) {
    state.picker.openId = null;
    state.picker.query = '';
    state.picker.highlightIndex = 0;
    render();
  }

  // Close live DB suggestion dropdown when clicking outside
  if (!e.target.closest('[data-suggest-root]')) {
    closeSuggestBoxes();
  }

  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  if (action === 'picker-toggle') {
    const pid = actionEl.dataset.picker;
    if (state.picker.openId === pid) {
      state.picker.openId = null;
      state.picker.query = '';
    } else {
      state.picker.openId = pid;
      state.picker.query = '';
      state.picker.highlightIndex = 0;
    }
    render();
    if (state.picker.openId) {
      setTimeout(() => document.getElementById(`picker-search-${pid}`)?.focus(), 10);
    }
    return;
  }

  if (action === 'picker-clear-query') {
    state.picker.query = '';
    state.picker.highlightIndex = 0;
    render();
    setTimeout(() => document.getElementById(`picker-search-${actionEl.dataset.picker}`)?.focus(), 10);
    return;
  }

  if (action === 'picker-select') {
    applyPickerSelection(actionEl.dataset.picker, actionEl.dataset.id);
    return;
  }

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

  if (action === 'open-coach') {
    openCoach(actionEl.dataset.id);
    return;
  }

  if (action === 'quick-scan') {
    runDiscoveryScan(actionEl.dataset.name);
    return;
  }

  if (action === 'quick-coach-scan') {
    runCoachScan(actionEl.dataset.name, false);
    return;
  }

  if (action === 'sync-coach') {
    runCoachScan(actionEl.dataset.name, true);
    return;
  }

  if (action === 'delete-coach') {
    e.stopPropagation();
    const id = actionEl.dataset.id;
    const target = state.coaches.find((c) => c.id === id);
    if (!target) return;
    state.coaches = state.coaches.filter((c) => c.id !== id);
    state.selectedCoachId = state.coaches[0]?.id || null;
    state.activeView = 'coaches';
    if (state.apiHealth.supabaseConfigured) {
      deletePersistedCoach(id);
    }
    showToast(
      state.lang === 'de'
        ? `Trainer-Profil „${target.name}“ wurde entfernt.`
        : `Deleted coach profile "${target.name}".`
    );
    return;
  }

  if (action === 'coach-timeframe') {
    state.coachUi.timeframe = actionEl.dataset.val;
    render();
    return;
  }

  if (action === 'coach-filter-source') {
    state.coachUi.sourceFilter = actionEl.dataset.val;
    render();
    return;
  }

  if (action === 'coach-filter-context') {
    state.coachUi.contextFilter = actionEl.dataset.val;
    render();
    return;
  }

  if (action === 'coach-filter-dim') {
    const dim = actionEl.dataset.dim;
    state.coachUi.dimFilter = state.coachUi.dimFilter === dim ? '' : dim;
    render();
    if (state.coachUi.dimFilter) {
      document.getElementById('coach-evidence-locker')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return;
  }

  if (action === 'coach-toggle-quotes') {
    state.coachUi.showAllQuotes = !state.coachUi.showAllQuotes;
    render();
    return;
  }

  if (action === 'coach-toggle-registry') {
    state.coachUi.showRegistry = !state.coachUi.showRegistry;
    render();
    return;
  }

  if (action === 'open-chemistry-for') {
    state.chemistryUi.candidateId = actionEl.dataset.id;
    state.chemistryUi.squadIds = state.chemistryUi.squadIds.filter((x) => x !== actionEl.dataset.id);
    state.activeView = 'chemistry';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (action === 'chem-league-filter') {
    const v = actionEl.dataset.val;
    state.chemistryUi.leagueFilter = v === 'all' ? 'all' : v === 'bundesliga2' ? 'bundesliga2' : 'bundesliga';
    render();
    return;
  }

  if (action === 'chem-inspect-club') {
    state.chemistryUi.inspectClubId = actionEl.dataset.club || '';
    render();
    const card = document.getElementById('club-room-card');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }

  if (action === 'chem-simulate-club') {
    const cid = actionEl.dataset.club || '';
    state.chemistryUi.clubId = cid;
    state.chemistryUi.excludedSquadIds = [];
    state.chemistryUi.showPairDetails = false;
    state.activeView = 'chemistry';
    if (cid) {
      const clubs = extractClubsFromData(state.players, state.coaches);
      const club = clubs.find((c) => c.id === cid);
      if (club) {
        state.chemistryUi.coachId = club.coach ? club.coach.id : '';
        state.chemistryUi.mediaPressure = club.mediaPressure;
        const curCand = state.players.find((p) => p.id === state.chemistryUi.candidateId);
        if (!curCand || normalizeClubKey(curCand.club) === cid) {
          const external = state.players.find((p) => normalizeClubKey(p.club) !== cid);
          if (external) state.chemistryUi.candidateId = external.id;
        }
      }
    }
    saveClubPrefs(state.chemistryUi);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (action === 'chem-toggle-pair-details') {
    state.chemistryUi.showPairDetails = !state.chemistryUi.showPairDetails;
    render();
    return;
  }

  if (action === 'dossier-profile-tab') {
    state.dossierUi.profileTab = actionEl.dataset.tab === 'radar' ? 'radar' : 'ocean';
    render();
    return;
  }

  if (action === 'coach-profile-tab') {
    state.coachUi.profileTab = actionEl.dataset.tab === 'radar' ? 'radar' : 'ocean';
    render();
    return;
  }

  if (action === 'compare-tab') {
    state.compareTab = actionEl.dataset.tab === 'traits' ? 'traits' : 'ocean';
    render();
    return;
  }

  if (action === 'chem-media') {
    state.chemistryUi.mediaPressure = actionEl.dataset.val;
    saveClubPrefs(state.chemistryUi);
    render();
    return;
  }

  if (action === 'chem-role') {
    state.chemistryUi.targetRole = actionEl.dataset.val;
    saveClubPrefs(state.chemistryUi);
    render();
    return;
  }

  if (action === 'chem-toggle-squad') {
    const id = actionEl.dataset.id;
    const exists = state.chemistryUi.squadIds.includes(id);
    if (exists) {
      state.chemistryUi.squadIds = state.chemistryUi.squadIds.filter((x) => x !== id);
    } else if (state.chemistryUi.squadIds.length < 12) {
      state.chemistryUi.squadIds = [...state.chemistryUi.squadIds, id];
    }
    saveClubPrefs(state.chemistryUi);
    render();
    return;
  }

  if (action === 'chem-toggle-exclude') {
    const id = actionEl.dataset.id;
    const exists = state.chemistryUi.excludedSquadIds.includes(id);
    if (exists) {
      state.chemistryUi.excludedSquadIds = state.chemistryUi.excludedSquadIds.filter((x) => x !== id);
    } else {
      state.chemistryUi.excludedSquadIds = [...state.chemistryUi.excludedSquadIds, id];
    }
    render();
    return;
  }

  if (action === 'chem-reset-excluded') {
    state.chemistryUi.excludedSquadIds = [];
    render();
    return;
  }

  if (action === 'chem-toggle-all-pairs') {
    state.chemistryUi.showAllPairwise = !state.chemistryUi.showAllPairwise;
    render();
    return;
  }

  if (action === 'chem-scan-club') {
    state.activeView = 'overview';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => document.getElementById('discovery-input')?.focus(), 40);
    return;
  }

  if (action === 'run-chemistry-brief') {
    runChemistryBrief();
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

  if (action === 'filter-context') {
    state.dossierUi.contextFilter = actionEl.dataset.val;
    render();
    return;
  }

  if (action === 'toggle-all-quotes') {
    state.dossierUi.showAllQuotes = !state.dossierUi.showAllQuotes;
    render();
    return;
  }

  if (action === 'toggle-registry') {
    state.dossierUi.showRegistry = !state.dossierUi.showRegistry;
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
    state.customSourceTargetName = '';
    state.modal = 'add-source';
    render();
    return;
  }

  if (action === 'open-add-source-new') {
    state.customSourceTargetName = actionEl.dataset.name || state.discovery.noSources?.name || '';
    state.modal = 'add-source';
    render();
    return;
  }

  if (action === 'dismiss-no-sources') {
    state.discovery.noSources = null;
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
  if (e.target.dataset.pickerInput) {
    state.picker.query = e.target.value;
    state.picker.highlightIndex = 0;
    render();
    return;
  }
  if (e.target.id === 'discovery-input') {
    state.discovery.query = e.target.value;
    state.discovery.suggestOpen = true;
    refreshSuggestBox('player');
    return;
  }
  if (e.target.id === 'coach-discovery-input') {
    state.coachDiscovery.query = e.target.value;
    state.coachDiscovery.suggestOpen = true;
    refreshSuggestBox('coach');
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

document.addEventListener('focusin', (e) => {
  if (e.target.id === 'discovery-input' && state.discovery.query.trim()) {
    state.discovery.suggestOpen = true;
    refreshSuggestBox('player');
  } else if (e.target.id === 'coach-discovery-input' && state.coachDiscovery.query.trim()) {
    state.coachDiscovery.suggestOpen = true;
    refreshSuggestBox('coach');
  }
});

document.addEventListener('change', (e) => {
  if (e.target.dataset.action === 'compare-select') {
    const slot = Number(e.target.dataset.slot);
    state.compareIds[slot] = e.target.value;
    render();
    return;
  }
  if (e.target.dataset.action === 'chem-select-candidate') {
    state.chemistryUi.candidateId = e.target.value;
    state.chemistryUi.squadIds = state.chemistryUi.squadIds.filter((x) => x !== e.target.value);
    render();
    return;
  }
  if (e.target.dataset.action === 'chem-select-coach') {
    state.chemistryUi.coachId = e.target.value;
    saveClubPrefs(state.chemistryUi);
    render();
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'discovery-form') {
    e.preventDefault();
    const input = document.getElementById('discovery-input');
    if (input && input.value.trim()) {
      state.discovery.suggestOpen = false;
      runDiscoveryScan(input.value);
    }
    return;
  }

  if (e.target.id === 'coach-discovery-form') {
    e.preventDefault();
    const input = document.getElementById('coach-discovery-input');
    if (input && input.value.trim()) {
      state.coachDiscovery.suggestOpen = false;
      runCoachScan(input.value, false);
    }
    return;
  }

  if (e.target.id === 'add-source-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const isNewTarget = Boolean(state.customSourceTargetName);
    const player = isNewTarget ? null : state.players.find((p) => p.id === state.selectedPlayerId);
    const targetName = isNewTarget ? state.customSourceTargetName : player?.name || '';
    if (!targetName) return;

    const sourceType = fd.get('sourceType') || 'youtube';
    const context = fd.get('context') || 'loss';
    const title = String(fd.get('title') || '').trim();
    const url = String(fd.get('url') || '').trim();
    const quote = String(fd.get('quote') || '').trim();

    state.modal = null;
    state.customSourceTargetName = '';
    render();

    showToast(
      state.lang === 'de'
        ? isNewTarget
          ? `Start-Profil für ${targetName} wird aus deiner Quelle erstellt...`
          : 'Quelle wird ausgelesen und analysiert...'
        : isNewTarget
          ? `Creating starter profile for ${targetName} from your source...`
          : 'Reading and analyzing source...'
    );
    try {
      const res = await addCustomSourceLive({
        playerId: player ? player.id : '',
        playerName: targetName,
        createIfMissing: isNewTarget,
        sourceType,
        context,
        title,
        url,
        quote,
      });
      if (res.ok && res.data?.createdDossier && res.data?.dossier) {
        const dossier = res.data.dossier;
        state.discovery.noSources = null;
        state.discovery.query = '';
        upsertPlayerInState(dossier);
        openPlayer(dossier.id);
        showToast(
          state.lang === 'de'
            ? `Start-Dossier für ${dossier.name} aus deiner Quelle erstellt (Begrenzte Datenbasis).`
            : `Starter dossier created for ${dossier.name} from your source (Limited Data).`
        );
        return;
      }
      if (res.ok && res.data?.evidence && player) {
        const ev = res.data.evidence;
        player.sourcesBreakdown[ev.sourceType] = (player.sourcesBreakdown[ev.sourceType] || 0) + 1;
        player.evidence.unshift(ev);
        showToast(t(state.lang, 'dossier.customAddedToast'));
        return;
      }
      showToast(res.data?.error || `Failed to add custom source (HTTP ${res.status}).`, 'error');
    } catch (err) {
      showToast(`Error adding source: ${err.message}`, 'error');
    }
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

  if (e.key === 'Escape' && (state.discovery.suggestOpen || state.coachDiscovery.suggestOpen)) {
    closeSuggestBoxes();
    return;
  }

  if (e.key === 'Escape' && state.picker.openId) {
    state.picker.openId = null;
    state.picker.query = '';
    state.picker.highlightIndex = 0;
    render();
    return;
  }

  if (state.picker.openId && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter')) {
    const opts = Array.from(document.querySelectorAll('.apple-picker-option'));
    if (!opts.length) return;
    e.preventDefault();
    if (e.key === 'ArrowDown') {
      state.picker.highlightIndex = (state.picker.highlightIndex + 1) % opts.length;
      render();
    } else if (e.key === 'ArrowUp') {
      state.picker.highlightIndex = (state.picker.highlightIndex - 1 + opts.length) % opts.length;
      render();
    } else if (e.key === 'Enter') {
      const chosen = opts[state.picker.highlightIndex] || opts[0];
      if (chosen) {
        applyPickerSelection(chosen.dataset.picker, chosen.dataset.id);
      }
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
