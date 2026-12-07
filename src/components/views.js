import { COACH_DIM_META, TRAIT_META } from '../data/players.js';
import { t } from '../i18n/translations.js';
import {
  COACH_ARCHETYPES,
  PLAYER_ARCHETYPES,
  PLAYER_ARCHETYPE_LIST,
  analyzeSquadArchetypeMix,
  classifyCoachArchetype,
  classifyPlayerArchetype,
  getPlayerCoachTypeMatch,
} from '../services/archetypes.js';
import {
  computeLiveChemistry,
  extractClubsFromData,
  resolveChemistryClubAndSquad,
} from '../services/chemistry.js';
import {
  BIG_FIVE_META,
  analyzePsycholinguistics,
  classifyRiskNuance,
  computeBigFive,
  computeCoachBigFive,
  computeCoachGrades,
} from '../services/psychometrics.js';
import {
  computeLeagueSynergyRankings,
  computePairSynergy,
  extractLeaguesFromData,
  gradeColor,
  leadershipToGrade,
  normalizeLeagueKey,
  resilienceToGrade,
  scoreToGrade,
  simulateTransferImpact,
} from '../services/synergy.js';
import { renderCoachRadarSvg, renderContextBars, renderRadarSvg } from './charts.js';
import { renderSearchPicker } from './picker.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanProse(str) {
  return String(str ?? '')
    .replace(/\s*;\s*([a-zA-ZäöüÄÖÜß])/g, (_, ch) => `. ${ch.toUpperCase()}`)
    .replace(/;/g, '.')
    .replace(/\s+[—–]\s+([a-zA-ZäöüÄÖÜß])/g, (_, ch) => `. ${ch.toUpperCase()}`)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function totalSources(player) {
  const s = player.sourcesBreakdown;
  return s.youtube + s.press + s.pk;
}

function getTopTraits(player) {
  return [...TRAIT_META]
    .sort((a, b) => player.traits[b.key] - player.traits[a.key])
    .slice(0, 3);
}

function getLeadership(player) {
  if (player.leadership && typeof player.leadership.resilienceScore === 'number') {
    return player.leadership;
  }
  const tr = player.traits || {};
  const lx = player.lexicon || {};
  const acc = Number(tr.accountability ?? 65);
  const cou = Number(tr.courage ?? 65);
  const team = Number(tr.teamOrientation ?? 65);
  const comp = Number(tr.composure ?? 65);
  const med = Number(tr.mediaDiscipline ?? 65);
  const vol = Number(tr.volatility ?? 40);
  const dir = Number(lx.directnessIndex ?? 68);
  const weRatio = Number(lx.weRatio ?? 35);
  const lossComp = Number(player.contextEmotionality?.loss?.composure ?? comp);
  const presComp = Number(player.contextEmotionality?.pressure?.composure ?? comp);
  const winComp = Number(player.contextEmotionality?.win?.composure ?? comp);

  const norm = (v, floor, ceil) => Math.max(0, Math.min(100, ((v - floor) / (ceil - floor)) * 100));
  const vocalAuth = norm(cou, 58, 96) * 0.52 + norm(dir, 60, 92) * 0.48;
  const accS = norm(acc, 56, 96);
  const colS = norm(team, 60, 96) * 0.68 + norm(weRatio, 14, 65) * 0.32;
  const effCri = Math.max(lossComp, team >= 78 ? acc * 0.9 : lossComp);
  const criS = norm(effCri, 46, 92) * 0.65 + norm(Math.max(comp, cou * 0.85), 54, 95) * 0.35;

  let raw = accS * 0.33 + vocalAuth * 0.33 + colS * 0.22 + criS * 0.12;
  if (vol > 50 && !(acc >= 84 && team >= 80)) {
    raw -= Math.min(24, (vol - 50) * 0.5);
  }
  if (med < 50) raw -= Math.min(10, (50 - med) * 0.35);

  const score = Math.max(24, Math.min(95, Math.round(raw)));
  const tier = score >= 82 ? 'captain' : score >= 67 ? 'core' : score >= 51 ? 'emerging' : 'individual';
  const labels = {
    captain: { en: 'CAPTAIN MATERIAL', de: 'KAPITÄNS-KALIBER' },
    core: { en: 'LEADERSHIP CORE', de: 'FÜHRUNGSACHSE' },
    emerging: { en: 'EMERGING VOICE', de: 'WACHSENDE STIMME' },
    individual: { en: 'INDIVIDUAL FOCUS', de: 'EINZELSPIELER-FOKUS' },
  };

  const effPres = Math.max(presComp, acc >= 84 ? (cou * 0.55 + acc * 0.45) * 0.9 : presComp);
  let rawRes =
    norm(cou, 56, 96) * 0.34 +
    norm(effPres, 44, 94) * 0.28 +
    norm(acc, 52, 96) * 0.2 +
    norm(comp, 46, 95) * 0.18;
  if (vol > 72 && acc < 78) rawRes -= Math.min(16, (vol - 72) * 0.65);
  const resScore = Math.max(25, Math.min(96, Math.round(rawRes)));
  const resTier = resScore >= 80 ? 'proven' : resScore >= 64 ? 'ready' : resScore >= 50 ? 'sensitive' : 'volatile';
  const resLabels = {
    proven: { en: 'HIGH COMPOSURE', de: 'NERVENSTARK' },
    ready: { en: 'STEADY', de: 'STABIL' },
    sensitive: { en: 'VARIABLE', de: 'SCHWANKEND' },
    volatile: { en: 'VOLATILE', de: 'ANFÄLLIG' },
  };

  return {
    score,
    tier,
    label: labels[tier],
    vocalAuthority: Math.round(vocalAuth),
    crisisStability: Math.round(criS),
    crisisDelta: Math.round(lossComp - winComp),
    collectiveAlignment: Math.round(colS),
    resilienceScore: resScore,
    resilienceTier: resTier,
    resilienceLabel: resLabels[resTier],
  };
}

function resilienceColor(tier) {
  if (tier === 'proven') return 'var(--accent-emerald)';
  if (tier === 'ready') return 'var(--accent-sky)';
  if (tier === 'sensitive') return 'var(--accent-amber)';
  return 'var(--accent-coral)';
}

function leadershipColor(tier) {
  if (tier === 'captain') return 'var(--accent-emerald)';
  if (tier === 'core') return 'var(--accent-sky)';
  if (tier === 'emerging') return 'var(--accent-amber)';
  return 'var(--text-secondary)';
}

const ICONS = {
  radar: `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><line x1="12" y1="3" x2="12" y2="12"/><line x1="12" y1="12" x2="18.5" y2="8"/></svg>`,
  grid: `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`,
  file: `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`,
  compare: `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="3" x2="12" y2="21"/><polyline points="6 8 3 12 6 16"/><polyline points="18 8 21 12 18 16"/></svg>`,
  search: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  print: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
  refresh: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
  bookmark: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
  bookmarkFilled: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
  plus: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  swap: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="16 3 21 8 16 13"/><line x1="21" y1="8" x2="9" y2="8"/><polyline points="8 21 3 16 8 11"/><line x1="3" y1="16" x2="15" y2="16"/></svg>`,
  trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  coach: `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="14" rx="1"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/><circle cx="9" cy="10" r="1.5"/><path d="M13 13l3-3m0 0h-2.5m2.5 0v2.5"/></svg>`,
  clubs: `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"/><line x1="9" y1="11" x2="15" y2="11"/><line x1="9" y1="14.5" x2="13" y2="14.5"/></svg>`,
  chemistry: `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><line x1="8.7" y1="10.7" x2="15.3" y2="7.3"/><line x1="8.7" y1="13.3" x2="15.3" y2="16.7"/></svg>`,
};

function foldSearch(str) {
  return String(str ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .trim();
}

export function renderDiscoverySuggestions(kind, state) {
  const { lang, players, coaches, discovery, coachDiscovery } = state;
  const isCoach = kind === 'coach';
  const box = isCoach ? coachDiscovery : discovery;
  const rawQuery = (box?.query || '').trim();

  if (!rawQuery || box?.scanning || !box?.suggestOpen) return '';

  const q = foldSearch(rawQuery);
  const items = isCoach ? (coaches || []) : (players || []);
  const matches = items
    .filter((item) => {
      const hay = foldSearch(`${item.name} ${item.club || ''} ${item.league || ''} ${item.position || ''}`);
      return hay.includes(q);
    })
    .slice(0, 5);

  const exactMatch = matches.some((m) => foldSearch(m.name) === q);

  return `
    <div class="discovery-suggest-panel">
      ${
        matches.length
          ? `
        <div class="discovery-suggest-group">
          <div class="discovery-suggest-label">
            <span>${lang === 'de' ? 'BEREITS IN DEINER DATENBANK' : 'ALREADY IN YOUR DATABASE'}</span>
            <span>${matches.length} ${lang === 'de' ? (matches.length === 1 ? 'TREFFER' : 'TREFFER') : (matches.length === 1 ? 'MATCH' : 'MATCHES')}</span>
          </div>
          ${matches
            .map((item) => {
              const arch = isCoach
                ? classifyCoachArchetype(item).primary
                : classifyPlayerArchetype(item).primary;
              const openAction = isCoach ? 'open-coach' : 'open-player';
              const sub = isCoach
                ? `${item.club} · ${item.league}`
                : `${item.position} · ${item.club} · ${item.age}`;
              return `
            <button type="button" class="discovery-suggest-item" data-action="${openAction}" data-id="${esc(item.id)}">
              <span class="apple-picker-value">
                <span class="status-dot ${esc(item.riskLevel)}"></span>
                <span class="picker-mini-avatar">${esc(item.initials)}</span>
                <span class="picker-text-group">
                  <span class="picker-title">${esc(item.name)}</span>
                  <span class="picker-sub">${esc(sub)} · ${arch.code}</span>
                </span>
              </span>
              <span class="discovery-suggest-badge">
                ${lang === 'de' ? 'IN DB · ÖFFNEN ↗' : 'IN DB · OPEN ↗'}
              </span>
            </button>
          `;
            })
            .join('')}
        </div>
      `
          : ''
      }

      ${
        !exactMatch
          ? `
        <div class="discovery-suggest-group">
          <div class="discovery-suggest-label">
            <span>
              ${
                matches.length
                  ? (lang === 'de' ? 'ODER NEU ANALYSIEREN' : 'OR ANALYZE NEW')
                  : (lang === 'de' ? 'NOCH NICHT IN DER DATENBANK' : 'NOT IN YOUR DATABASE YET')
              }
            </span>
          </div>
          <button
            type="button"
            class="discovery-suggest-item"
            data-action="${isCoach ? 'quick-coach-scan' : 'quick-scan'}"
            data-name="${esc(rawQuery)}"
          >
            <span class="apple-picker-value">
              <span class="picker-mini-avatar" style="color:var(--text-secondary);">+</span>
              <span class="picker-text-group">
                <span class="picker-title">„${esc(rawQuery)}“ ${lang === 'de' ? 'jetzt live analysieren' : 'analyze live now'}</span>
                <span class="picker-sub">
                  ${
                    isCoach
                      ? (lang === 'de' ? 'Pressekonferenzen, Führungsstil & aktuellen Verein auswerten' : 'Analyze press conferences, leadership & current club')
                      : (lang === 'de' ? 'YouTube-Interviews, PKs, Charakterprofil & Risiken auswerten' : 'Analyze YouTube interviews, pressers, character & risks')
                  }
                </span>
              </span>
            </span>
            <span class="discovery-suggest-badge new-scan">
              ${lang === 'de' ? 'ANALYSIEREN ↗' : 'ANALYZE ↗'}
            </span>
          </button>
        </div>
      `
          : ''
      }
    </div>
  `;
}

function renderSignalPulse(dark = false) {
  return `<span class="signal-pulse ${dark ? 'dark' : ''}" aria-hidden="true"><span></span><span></span><span></span><span></span></span>`;
}

function renderProgressTerminal({ id = '', label, target, step = 0, steps = [] }) {
  const total = Math.max(1, steps.length);
  const clampedStep = Math.min(total - 1, Math.max(0, step));
  const activeStepText = steps[clampedStep] || label;
  return `
    <div class="ps-loader" ${id ? `id="${esc(id)}"` : ''} style="margin-bottom:18px;">
      <div class="ps-loader-top">
        <div class="ps-loader-title">
          ${renderSignalPulse(false)}
          <span class="mono-label" style="color:var(--text-primary);">${esc(label)}</span>
          ${target ? `<span class="ps-loader-target">${esc(target)}</span>` : ''}
        </div>
        <span class="mono-label" style="font-size:10px;color:var(--text-muted);">${clampedStep + 1} / ${total}</span>
      </div>
      <div class="ps-loader-rail">
        ${steps
          .map((_, idx) => {
            const cls = idx < clampedStep ? 'done' : idx === clampedStep ? 'active' : '';
            return `<span class="ps-loader-seg ${cls}"></span>`;
          })
          .join('')}
      </div>
      <div class="ps-loader-step">${esc(activeStepText)}</div>
    </div>
  `;
}

export function renderSidebar(state) {
  const { lang, activeView, players, coaches, selectedPlayerId } = state;
  const trackedPlayers = players.filter((p) => p.tracked);

  return `
    <aside class="sidebar">
      <div class="sidebar-brand">
        <button class="brand-lockup" data-action="nav" data-view="overview">
          <div class="brand-mark">
            <span></span><span></span><span></span><span></span>
          </div>
          <div>
            <div class="brand-title">PITCHSIGNAL</div>
          </div>
        </button>
        <span class="brand-badge">v0.1</span>
      </div>

      <div class="sidebar-search-wrap">
        <button class="sidebar-search-btn" data-action="open-cmd">
          <span style="display:flex;align-items:center;gap:7px;">
            ${ICONS.search}
            <span>${esc(t(lang, 'nav.searchTrigger'))}</span>
          </span>
          <span class="kbd">⌘K</span>
        </button>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">${esc(t(lang, 'nav.workspace'))}</div>
        <div class="nav-list">
          <button class="nav-item ${activeView === 'overview' ? 'active' : ''}" data-action="nav" data-view="overview">
            <span class="nav-item-left">${ICONS.radar}<span>${esc(t(lang, 'nav.overview'))}</span></span>
          </button>
          <button class="nav-item ${activeView === 'directory' || activeView === 'dossier' ? 'active' : ''}" data-action="nav" data-view="directory">
            <span class="nav-item-left">${ICONS.grid}<span>${esc(t(lang, 'nav.directory'))}</span></span>
            <span class="kbd">${players.length}</span>
          </button>
          <button class="nav-item ${activeView === 'coaches' || activeView === 'coach-dossier' ? 'active' : ''}" data-action="nav" data-view="coaches">
            <span class="nav-item-left">${ICONS.coach}<span>${esc(t(lang, 'nav.coaches'))}</span></span>
            <span class="kbd">${(coaches || []).length}</span>
          </button>
          <button class="nav-item ${activeView === 'clubs' ? 'active' : ''}" data-action="nav" data-view="clubs">
            <span class="nav-item-left">${ICONS.clubs}<span>${esc(t(lang, 'nav.clubs'))}</span></span>
            <span class="kbd">${extractClubsFromData(players, coaches).filter((c) => c.players.length >= 3).length}</span>
          </button>
          <button class="nav-item ${activeView === 'chemistry' ? 'active' : ''}" data-action="nav" data-view="chemistry">
            <span class="nav-item-left">${ICONS.chemistry}<span>${esc(t(lang, 'nav.chemistry'))}</span></span>
          </button>
          <button class="nav-item ${activeView === 'compare' ? 'active' : ''}" data-action="nav" data-view="compare">
            <span class="nav-item-left">${ICONS.compare}<span>${esc(t(lang, 'nav.compare'))}</span></span>
          </button>
        </div>
      </div>

      <div class="sidebar-section">
        <div class="sidebar-label">${esc(t(lang, 'nav.watchlist'))} (${trackedPlayers.length})</div>
        <div class="nav-list">
          ${
            trackedPlayers.length
              ? trackedPlayers
                  .map(
                    (p) => `
            <button class="watchlist-item ${activeView === 'dossier' && selectedPlayerId === p.id ? 'active' : ''}" data-action="open-player" data-id="${esc(p.id)}">
              <span class="watchlist-left">
                <span class="status-dot ${esc(p.riskLevel)}"></span>
                <span class="watchlist-name">${esc(p.name)}</span>
              </span>
              <span class="mono-label" style="font-size:9.5px">${esc(p.position)}</span>
            </button>
          `
                  )
                  .join('')
              : `<div style="padding:4px 10px;font-family:var(--font-mono);font-size:10.5px;color:var(--text-faint);">${lang === 'de' ? 'Noch keine Spieler beobachtet' : 'No tracked players yet'}</div>`
          }
        </div>
      </div>

      <div class="sidebar-footer">
        ${
          (activeView === 'dossier' && players.length > 0) ||
          (activeView === 'coach-dossier' && (coaches || []).length > 0) ||
          (activeView === 'chemistry' && state.chemistryUi?.brief)
            ? `<button class="btn" style="width:100%" data-action="print-brief">${ICONS.print}<span>${esc(t(lang, 'nav.printBrief'))}</span></button>`
            : ''
        }
        <div style="display:flex;align-items:center;justify-content:space-between;padding:2px 4px;">
          <span class="mono-label" style="font-size:9.5px">${esc(t(lang, 'brandSub'))}</span>
          <div class="lang-toggle">
            <button class="lang-btn ${lang === 'en' ? 'active' : ''}" data-action="set-lang" data-lang="en">EN</button>
            <button class="lang-btn ${lang === 'de' ? 'active' : ''}" data-action="set-lang" data-lang="de">DE</button>
          </div>
        </div>
      </div>
    </aside>
  `;
}

export function renderTopbar(state) {
  const { lang, activeView, players, coaches, selectedPlayerId, selectedCoachId, apiHealth } = state;
  const currentPlayer = players.find((p) => p.id === selectedPlayerId) || players[0];
  const currentCoach = (coaches || []).find((c) => c.id === selectedCoachId) || (coaches || [])[0];

  let trail = '';
  if (activeView === 'overview') trail = lang === 'de' ? 'ÜBERSICHT / SUCHE' : 'OVERVIEW / SEARCH';
  else if (activeView === 'directory') trail = lang === 'de' ? 'VERZEICHNIS / ALLE SPIELER' : 'DIRECTORY / ALL PLAYERS';
  else if (activeView === 'compare') trail = lang === 'de' ? 'VERGLEICH / DIREKT' : 'COMPARE / HEAD-TO-HEAD';
  else if (activeView === 'clubs') trail = lang === 'de' ? 'KLUBS & LIGA / SYNERGIE-RANKING' : 'CLUBS & LEAGUE / SYNERGY RANKING';
  else if (activeView === 'chemistry') trail = lang === 'de' ? 'TRANSFER-CHEMIE / SIMULATOR' : 'TRANSFER CHEMISTRY / SIMULATOR';
  else if (activeView === 'coaches') trail = lang === 'de' ? 'TRAINER / PROFILE' : 'COACHES / PROFILES';
  else if (activeView === 'coach-dossier') {
    trail = currentCoach
      ? `${lang === 'de' ? 'TRAINER' : 'COACH'} / ${currentCoach.name.toUpperCase()}`
      : 'COACH';
  } else if (activeView === 'dossier') {
    trail = currentPlayer
      ? `${lang === 'de' ? 'DOSSIER' : 'DOSSIER'} / ${currentPlayer.name.toUpperCase()}`
      : 'DOSSIER';
  }

  const statusText = !apiHealth?.checked
    ? (lang === 'de' ? 'VERBINDE...' : 'CONNECTING...')
    : apiHealth.mode === 'live'
      ? (lang === 'de' ? 'LIVE · BEREIT' : 'LIVE · READY')
      : apiHealth.apiReachable
        ? (lang === 'de' ? 'KONFIGURATION FEHLT' : 'CONFIG REQUIRED')
        : (lang === 'de' ? 'SERVER NICHT ERREICHBAR' : 'SERVICE OFFLINE');

  const statusPillClass =
    apiHealth?.mode === 'live'
      ? 'status-pill live'
      : !apiHealth?.checked
        ? 'status-pill'
        : 'status-pill pill-high';

  return `
    <header class="topbar">
      <div class="breadcrumb">
        <span>&gt; PITCHSIGNAL</span>
        <span>/</span>
        <span class="breadcrumb-active">${esc(trail)}</span>
      </div>
      <div class="topbar-right">
        <span class="${statusPillClass}">
          <span class="pulse" style="${apiHealth?.checked && apiHealth?.mode !== 'live' ? 'background:var(--accent-coral)' : ''}"></span>
          <span>${esc(statusText)}</span>
        </span>
        <div class="lang-toggle">
          <button class="lang-btn ${lang === 'en' ? 'active' : ''}" data-action="set-lang" data-lang="en">EN</button>
          <button class="lang-btn ${lang === 'de' ? 'active' : ''}" data-action="set-lang" data-lang="de">DE</button>
        </div>
      </div>
    </header>
  `;
}

export function renderPlayerCard(player, lang) {
  const topTraits = getTopTraits(player);
  const srcCount = totalSources(player);
  const lead = getLeadership(player);
  const leadCol = leadershipColor(lead.tier);
  const { primary: arch, secondary: secArch } = classifyPlayerArchetype(player);
  const riskNuance = classifyRiskNuance(player);

  return `
    <article class="player-card">
      <div class="player-card-top" data-action="open-player" data-id="${esc(player.id)}">
        <div class="player-card-head">
          <div class="player-id-wrap">
            <div class="avatar-box" style="border-color:${arch.color}66">${esc(player.initials)}</div>
            <div>
              <div class="player-name">${esc(player.name)}</div>
              <div class="player-meta">${esc(player.position)} · ${esc(player.club)} · ${player.age}</div>
            </div>
          </div>
          <span class="pill ${riskNuance.pillClass}">${esc(riskNuance.label[lang])}</span>
        </div>

        <div style="margin-top:8px;display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
          <span class="type-code-pill" style="color:${arch.color};border-color:${arch.color}55;background:${arch.color}14;">
            <strong>${arch.code}</strong> · ${esc(arch.name[lang])}
          </span>
          <span class="mono-label" style="font-size:9.5px;color:var(--text-muted);">
            + ${secArch.code}
          </span>
        </div>

        <div class="trait-chip-row">
          ${topTraits
            .map(
              (tr) => `
            <span class="trait-micro">
              <span class="trait-square" style="background:${tr.color}"></span>
              <span>${esc(t(lang, `traits.${tr.key}`).split(' ')[0])}</span>
              <strong>${player.traits[tr.key]}</strong>
            </span>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="kv-rows">
        <div class="kv-row">
          <span class="kv-key">${lang === 'de' ? 'FÜHRUNG' : 'LEADERSHIP'}</span>
          <span class="kv-val" style="display:flex;align-items:center;gap:8px;">
            ${renderGradeBadge(leadershipToGrade(lead.score), 'xs')}
            <span style="color:var(--text-muted);font-size:10px;">${esc(lead.label[lang])}</span>
          </span>
        </div>
        <div class="kv-row">
          <span class="kv-key">${lang === 'de' ? 'DRUCKRESISTENZ' : 'PRESSURE RESILIENCE'}</span>
          <span class="kv-val" style="display:flex;align-items:center;gap:8px;">
            ${renderGradeBadge(resilienceToGrade(lead.resilienceScore), 'xs')}
            <span style="color:var(--text-muted);font-size:10px;">${esc((lead.resilienceLabel || { en: 'STEADY', de: 'STABIL' })[lang])}</span>
          </span>
        </div>
        <div class="kv-row">
          <span class="kv-key">${lang === 'de' ? 'QUELLENBASIS' : 'SOURCES'}</span>
          <span class="kv-val">${srcCount} ${esc(t(lang, 'directory.sources'))} (${player.sourcesBreakdown.youtube} YT · ${player.sourcesBreakdown.press} Press)</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">${lang === 'de' ? 'AKTUALITÄT' : 'FRESHNESS'}</span>
          <span class="kv-val">
            <span class="pill pill-${esc(player.freshness)}" style="font-size:9.5px;padding:1px 6px;">
              ${esc(t(lang, `freshness.${player.freshness}`))} · ${esc(player.lastSyncedLabel[lang])}
            </span>
          </span>
        </div>
      </div>

      <div class="player-card-actions">
        <div style="display:flex;gap:6px;">
          <button class="btn" style="padding:5px 9px;font-size:11.5px;" data-action="toggle-track" data-id="${esc(player.id)}">
            ${player.tracked ? ICONS.bookmarkFilled : ICONS.bookmark}
            <span>${player.tracked ? esc(t(lang, 'directory.tracked')) : esc(t(lang, 'directory.track'))}</span>
          </button>
          <button class="btn btn-ghost" style="padding:5px 9px;font-size:11.5px;" data-action="compare-with" data-id="${esc(player.id)}">
            ${ICONS.swap}
            <span>${esc(t(lang, 'directory.compare'))}</span>
          </button>
        </div>
        <button class="btn btn-emerald" style="padding:5px 10px;font-size:11.5px;" data-action="open-player" data-id="${esc(player.id)}">
          ${esc(t(lang, 'overview.openDossier'))} ↗
        </button>
      </div>
    </article>
  `;
}

export function renderOverview(state) {
  const { lang, players, alerts, discovery, loadingInitial, apiHealth } = state;
  const totalSrc = players.reduce((acc, p) => acc + totalSources(p), 0);
  const scanSteps = t(lang, 'overview.scanSteps');

  const uniqueAlerts = [];
  const seenAlertPlayers = new Set();
  for (const a of alerts) {
    if (seenAlertPlayers.has(a.playerId)) continue;
    seenAlertPlayers.add(a.playerId);
    uniqueAlerts.push(a);
  }

  const confScoreMap = { high: 92, moderate: 72, low: 45 };
  const avgConfidence = players.length
    ? `${Math.round(players.reduce((acc, p) => acc + (confScoreMap[p.confidence] || 70), 0) / players.length)}%`
    : '—';

  const diagBanner =
    apiHealth.checked && apiHealth.mode !== 'live'
      ? `
      <div class="simulated-banner" style="border-color:var(--accent-coral-border);background:var(--accent-coral-dim);color:var(--accent-coral);margin-bottom:16px;">
        <strong>! ${lang === 'de' ? 'LIVE-PIPELINE NICHT AKTIV' : 'LIVE PIPELINE NOT ACTIVE'}</strong> ·
        ${
          !apiHealth.apiReachable
            ? (lang === 'de'
                ? `Backend /api/health nicht erreichbar (HTTP ${apiHealth.status}). Öffne deine Vercel-Live-URL (nicht den lokalen statischen Server) und prüfe die Vercel Function Logs.`
                : `Backend /api/health unreachable (HTTP ${apiHealth.status}). Open your Vercel deployment URL and check Vercel Function Logs.`)
            : `ENV: ${esc(apiHealth.vercelEnv || 'unknown')} · OPENROUTER: ${apiHealth.openrouterConfigured ? '✓' : '✕'} · TAVILY: ${apiHealth.tavilyConfigured ? '✓' : '✕'} · SUPABASE_URL: ${apiHealth.supabaseUrlConfigured ? '✓' : '✕'} · SUPABASE_KEY: ${apiHealth.supabaseKeyConfigured ? '✓' : '✕'} · ${
                lang === 'de' ? 'Gefundene Variablen in dieser Vercel-Runtime' : 'Detected env vars in this Vercel runtime'
              }: ${(apiHealth.detectedCustomKeys || []).length ? esc(apiHealth.detectedCustomKeys.join(', ')) : 'NONE (0)'}`
        }
      </div>
    `
      : '';

  return `
    ${diagBanner}
    <section class="discovery-hero">
      <div class="hero-eyebrow">
        <span>◆</span>
        <span>${esc(t(lang, 'overview.eyebrow'))}</span>
      </div>
      <h1 class="hero-title">${esc(t(lang, 'overview.heroTitle'))}</h1>
      <p class="hero-subtitle">${esc(t(lang, 'overview.heroSubtitle'))}</p>

      <form class="discovery-form" id="discovery-form">
        <div class="discovery-input-wrap" data-suggest-root="player">
          <span class="discovery-input-icon">${ICONS.search}</span>
          <input
            type="text"
            class="discovery-input"
            id="discovery-input"
            value="${esc(discovery.query)}"
            placeholder="${esc(t(lang, 'overview.inputPlaceholder'))}"
            autocomplete="off"
          />
          <div class="discovery-suggest-box" id="discovery-suggest-box">
            ${renderDiscoverySuggestions('player', state)}
          </div>
        </div>
        <button type="submit" class="btn btn-primary" ${discovery.scanning ? 'disabled' : ''}>
          ${esc(t(lang, 'overview.scanCta'))} ↗
        </button>
      </form>

      <div class="quick-chips">
        <span class="mono-label">${esc(t(lang, 'overview.tryQuick'))}</span>
        <button type="button" class="quick-chip" data-action="quick-scan" data-name="Florian Wirtz">Florian Wirtz</button>
        <button type="button" class="quick-chip" data-action="quick-scan" data-name="Jude Bellingham">Jude Bellingham</button>
        <button type="button" class="quick-chip" data-action="quick-scan" data-name="Joshua Kimmich">Joshua Kimmich</button>
        <button type="button" class="quick-chip" data-action="quick-scan" data-name="Jamal Musiala">Jamal Musiala</button>
        <button type="button" class="quick-chip" data-action="quick-scan" data-name="Vinícius Júnior">Vinícius Júnior</button>
      </div>

      ${
        discovery.scanning
          ? renderProgressTerminal({
              label: t(lang, 'overview.scanningLabel'),
              target: discovery.targetName,
              step: discovery.step,
              steps: scanSteps,
            })
          : discovery.noSources
            ? `
          <div class="no-sources-card">
            <div class="no-sources-head">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="pill pill-moderate">${lang === 'de' ? 'KEINE DATENBASIS · 0 INTERVIEWS' : 'NO DATA BASIS · 0 INTERVIEWS'}</span>
                <strong style="font-size:14px;color:var(--text-primary);">${esc(discovery.noSources.name)}</strong>
              </div>
              <button type="button" class="btn btn-ghost" style="padding:4px 8px;font-size:12px;" data-action="dismiss-no-sources">✕</button>
            </div>
            <p class="no-sources-desc">
              ${
                lang === 'de'
                  ? `Für ${esc(discovery.noSources.name)} wurden keine belastbaren öffentlichen Interviews gefunden. PitchSignal erstellt bewusst kein geschätztes Charakterprofil ohne verifizierte Originalzitate.`
                  : `No verifiable public interviews were found for ${esc(discovery.noSources.name)}. PitchSignal intentionally does not fabricate character profiles without primary quotes.`
              }
            </p>
            <div class="no-sources-actions">
              <button type="button" class="btn btn-primary" data-action="open-add-source-new" data-name="${esc(discovery.noSources.name)}">
                + ${lang === 'de' ? 'Eigene Interview-Quelle / YouTube-Link einspeisen' : 'Add Custom Interview / YouTube Link'}
              </button>
              <button type="button" class="btn" data-action="quick-scan" data-name="${esc(discovery.noSources.name)}">
                ${lang === 'de' ? 'Erneut suchen' : 'Retry Search'}
              </button>
            </div>
          </div>
        `
            : ''
      }
    </section>

    <div class="stat-bar">
      <div class="stat-cell">
        <div class="stat-value">${players.length}</div>
        <div class="mono-label">${esc(t(lang, 'overview.statPlayers'))}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-value">${totalSrc}</div>
        <div class="mono-label">${esc(t(lang, 'overview.statSources'))}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-value" style="color:var(--accent-canary)">${uniqueAlerts.length}</div>
        <div class="mono-label">${esc(t(lang, 'overview.statAlerts'))}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-value" style="color:var(--accent-emerald)">${avgConfidence}</div>
        <div class="mono-label">${esc(t(lang, 'overview.statConfidence'))}</div>
      </div>
    </div>

    <div class="overview-grid">
      <div>
        <div class="section-header">
          <div>
            <h2 class="section-title">${esc(t(lang, 'overview.recentTitle'))}</h2>
            <p class="section-sub">${esc(t(lang, 'overview.recentSubtitle'))}</p>
          </div>
          ${
            players.length
              ? `<button class="btn btn-ghost" data-action="nav" data-view="directory">${esc(t(lang, 'overview.viewAll'))} →</button>`
              : ''
          }
        </div>
        ${
          loadingInitial
            ? `<div class="ps-skeleton-stack">
                <div class="ps-skeleton-card"></div>
                <div class="ps-skeleton-card"></div>
                <div class="ps-skeleton-card"></div>
              </div>`
            : players.length
              ? `<div class="player-grid" style="grid-template-columns:1fr;">${players.slice(0, 4).map((p) => renderPlayerCard(p, lang)).join('')}</div>`
              : `
            <div class="panel panel-pad" style="padding:32px 22px;text-align:center;">
              <div class="mono-label" style="color:var(--accent-emerald);margin-bottom:8px;">${lang === 'de' ? 'BEREIT · NOCH KEINE SPIELER ANALYSIERT' : 'READY · NO PLAYERS ANALYZED YET'}</div>
              <p style="font-size:13px;color:var(--text-secondary);max-width:440px;margin:0 auto 16px;">
                ${
                  lang === 'de'
                    ? 'Gib oben einen Spielernamen ein, um das erste Charakter-Dossier mit echten YouTube-Interviews und Presse-Belegen zu erstellen.'
                    : 'Enter a player name above to generate your first character dossier backed by real YouTube interviews and press sources.'
                }
              </p>
              <button class="btn btn-primary" data-action="quick-scan" data-name="Florian Wirtz">
                ${lang === 'de' ? 'Erste Analyse starten: Florian Wirtz ↗' : 'Start First Analysis: Florian Wirtz ↗'}
              </button>
            </div>
          `
        }
      </div>

      <div>
        <div class="section-header">
          <div>
            <h2 class="section-title">${esc(t(lang, 'overview.alertsTitle'))}</h2>
            <p class="section-sub">${esc(t(lang, 'overview.alertsSubtitle'))}</p>
          </div>
        </div>
        <div class="panel">
          ${
            uniqueAlerts.length
              ? `
            <div class="alert-list">
              ${uniqueAlerts
                .map(
                  (a) => `
                <div class="alert-item" data-action="open-player" data-id="${esc(a.playerId)}">
                  <div class="alert-head">
                    <div class="alert-player">
                      <span class="status-dot ${esc(a.severity)}"></span>
                      <span>${esc(a.playerName)}</span>
                    </div>
                    <span class="pill">${esc(a.source)} · ${esc(a.timeAgo[lang])}</span>
                  </div>
                  <p class="alert-text">${esc(a.text[lang])}</p>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : `
            <div class="panel-pad" style="padding:26px 18px;text-align:center;">
              <p style="font-size:12.5px;color:var(--text-muted);">
                ${
                  lang === 'de'
                    ? 'Noch keine Aktivitäten. Sobald du Spieler aktualisierst oder Risiko-Signale erkannt werden, erscheinen sie hier.'
                    : 'No activity yet. Once players are updated or risk signals are detected, they will appear here.'
                }
              </p>
            </div>
          `
          }
        </div>
      </div>
    </div>
  `;
}

export function renderDirectory(state) {
  const { lang, players, dirFilters } = state;
  const q = dirFilters.search.trim().toLowerCase();

  const filtered = players.filter((p) => {
    if (dirFilters.position !== 'all' && p.position !== dirFilters.position) return false;
    if (dirFilters.risk !== 'all' && p.riskLevel !== dirFilters.risk) return false;
    if (dirFilters.freshness !== 'all' && p.freshness !== dirFilters.freshness) return false;
    const arch = classifyPlayerArchetype(p).primary;
    if (dirFilters.archetype && dirFilters.archetype !== 'all' && arch.code !== dirFilters.archetype) return false;
    if (q) {
      const hay = `${p.name} ${p.club} ${arch.code} ${arch.name.en} ${arch.name.de} ${p.position}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const positions = ['all', ...new Set(players.map((p) => p.position))];

  return `
    <div class="section-header" style="margin-bottom:18px;">
      <div>
        <h1 class="section-title" style="font-size:22px;">${esc(t(lang, 'directory.title'))}</h1>
        <p class="section-sub">${esc(t(lang, 'directory.subtitle'))}</p>
      </div>
      <span class="mono-label">${esc(t(lang, 'directory.showing'))} ${filtered.length} / ${players.length} ${esc(t(lang, 'directory.playersCount'))}</span>
    </div>

    <div class="filter-panel">
      <div class="filter-search-bar">
        ${ICONS.search}
        <input
          type="text"
          id="dir-search-input"
          class="filter-search-input"
          value="${esc(dirFilters.search)}"
          placeholder="${esc(t(lang, 'directory.searchPlaceholder'))}"
        />
        <span class="kbd">/</span>
      </div>
      <div class="filter-columns">
        <div class="filter-col">
          <div class="mono-label">${esc(t(lang, 'directory.filterPosition'))}</div>
          <div class="filter-tags">
            ${positions
              .map(
                (pos) => `
              <button class="filter-tag ${dirFilters.position === pos ? 'active' : ''}" data-action="dir-filter" data-key="position" data-val="${esc(pos)}">
                ${pos === 'all' ? esc(t(lang, 'directory.all')) : esc(pos)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
        <div class="filter-col">
          <div class="mono-label">${esc(t(lang, 'directory.filterRisk'))}</div>
          <div class="filter-tags">
            ${['all', 'low', 'moderate', 'high']
              .map(
                (r) => `
              <button class="filter-tag ${dirFilters.risk === r ? 'active' : ''}" data-action="dir-filter" data-key="risk" data-val="${r}">
                ${esc(t(lang, `directory.${r}`))}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
        <div class="filter-col">
          <div class="mono-label">${esc(t(lang, 'directory.filterFreshness'))}</div>
          <div class="filter-tags">
            ${['all', 'fresh', 'stale']
              .map(
                (f) => `
              <button class="filter-tag ${dirFilters.freshness === f ? 'active' : ''}" data-action="dir-filter" data-key="freshness" data-val="${f}">
                ${esc(t(lang, `directory.${f}`))}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
      <div class="filter-archetype-row">
        <span class="mono-label">${lang === 'de' ? 'SPIELERTYP' : 'ARCHETYPE'}</span>
        <div class="filter-tags" style="margin-top:0;">
          <button class="filter-tag ${!dirFilters.archetype || dirFilters.archetype === 'all' ? 'active' : ''}" data-action="dir-filter" data-key="archetype" data-val="all">
            ${esc(t(lang, 'directory.all'))}
          </button>
          ${PLAYER_ARCHETYPE_LIST.map(
            (a) => `
            <button class="filter-tag ${dirFilters.archetype === a.code ? 'active' : ''}" data-action="dir-filter" data-key="archetype" data-val="${a.code}" title="${esc(a.desc[lang])}">
              ${a.code} · ${esc(a.name[lang])}
            </button>
          `
          ).join('')}
        </div>
      </div>
    </div>

    ${
      filtered.length
        ? `<div class="player-grid">${filtered.map((p) => renderPlayerCard(p, lang)).join('')}</div>`
        : `
      <div class="panel panel-pad" style="text-align:center;padding:38px 20px;">
        <p style="color:var(--text-secondary);margin-bottom:14px;">${esc(t(lang, 'directory.noResults'))}</p>
        ${
          dirFilters.search.trim()
            ? `<button class="btn btn-primary" data-action="quick-scan" data-name="${esc(dirFilters.search.trim())}">${esc(t(lang, 'directory.scanQuery'))} "${esc(dirFilters.search.trim())}" ↗</button>`
            : ''
        }
      </div>
    `
    }
  `;
}

export function renderDossier(state) {
  const { lang, players, selectedPlayerId, dossierUi } = state;
  const player = players.find((p) => p.id === selectedPlayerId) || players[0];
  if (!player) {
    return `
      <div class="panel panel-pad" style="text-align:center;padding:48px 24px;">
        <div class="mono-label" style="margin-bottom:8px;">${lang === 'de' ? 'KEIN DOSSIER AUSGEWÄHLT' : 'NO DOSSIER SELECTED'}</div>
        <p style="font-size:13.5px;color:var(--text-secondary);margin-bottom:18px;">
          ${lang === 'de' ? 'Analysiere zuerst einen Spieler über die Suche, um ein vollständiges Charakter-Dossier zu erstellen.' : 'Analyze a player via Search first to generate a full character dossier.'}
        </p>
        <button class="btn btn-primary" data-action="nav" data-view="overview">
          ${lang === 'de' ? 'Zur Spielersuche ↗' : 'Go to Player Discovery ↗'}
        </button>
      </div>
    `;
  }

  const srcTotal = totalSources(player);
  const recent12m = player.sourcesBreakdown?.recent12m ?? player.evidence.filter((e) => e.within12m).length;
  const registry = player.sourceRegistry || [];
  const lead = getLeadership(player);
  const leadCol = leadershipColor(lead.tier);
  const { primary: pArch, secondary: pSecArch } = classifyPlayerArchetype(player);
  const psych = analyzePsycholinguistics(player);
  const bigFive = computeBigFive(player, psych);
  const riskNuance = classifyRiskNuance(player);
  const filteredEvidence = player.evidence.filter((ev) => {
    if (dossierUi.timeframe === '12m' && !ev.within12m) return false;
    if (dossierUi.sourceFilter !== 'all' && ev.sourceType !== dossierUi.sourceFilter) return false;
    if (dossierUi.contextFilter !== 'all' && ev.context !== dossierUi.contextFilter) return false;
    if (dossierUi.traitFilter && !ev.traits.includes(dossierUi.traitFilter)) return false;
    return true;
  });
  const visibleEvidence = dossierUi.showAllQuotes
    ? filteredEvidence
    : filteredEvidence.slice(0, 6);

  return `
    ${
      player.simulated
        ? `<div class="simulated-banner">◆ ${esc(t(lang, 'dossier.simulatedBanner'))}</div>`
        : ''
    }

    <section class="dossier-header">
      <div class="dossier-header-top">
        <div class="dossier-identity">
          <div class="avatar-lg" style="border-color:${pArch.color}88">${esc(player.initials)}</div>
          <div>
            <div class="dossier-name-row">
              <h1 class="dossier-name">${esc(player.name)}</h1>
              <span class="type-code-pill" style="color:${pArch.color};border-color:${pArch.color}55;background:${pArch.color}16;font-size:10.5px;">
                <strong>${pArch.code}</strong> · ${esc(pArch.name[lang])}
              </span>
              <span class="pill" title="${lang === 'de' ? 'Sekundäre Tendenz' : 'Secondary Tendency'}">
                + ${pSecArch.code} · ${esc(pSecArch.name[lang])}
              </span>
              <span class="pill ${classifyRiskNuance(player).pillClass}">
                ${esc(classifyRiskNuance(player).label[lang])}
              </span>
            </div>
            <div class="player-meta" style="margin-top:4px;font-size:12px;">
              ${esc(player.position)} · ${esc(player.club)} · ${esc(player.league)} · ${lang === 'de' ? 'Alter' : 'Age'} ${player.age}
            </div>
          </div>
        </div>

        <div class="dossier-actions">
          <button class="btn" data-action="nav" data-view="directory">
            ← ${esc(t(lang, 'nav.directory'))}
          </button>
          <button class="btn ${dossierUi.syncing ? '' : 'btn-emerald'}" data-action="sync-player" data-id="${esc(player.id)}" ${dossierUi.syncing ? 'disabled' : ''}>
            <span class="${dossierUi.syncing ? 'spin-icon' : ''}" style="display:inline-flex;">${ICONS.refresh}</span>
            <span>${esc(dossierUi.syncing ? t(lang, 'dossier.syncing') : t(lang, 'dossier.syncBtn'))}</span>
          </button>
          <button class="btn" data-action="toggle-track" data-id="${esc(player.id)}">
            ${player.tracked ? ICONS.bookmarkFilled : ICONS.bookmark}
            <span>${player.tracked ? esc(t(lang, 'dossier.trackingBtn')) : esc(t(lang, 'dossier.trackBtn'))}</span>
          </button>
          <button class="btn" data-action="open-add-source">
            ${ICONS.plus}
            <span>${esc(t(lang, 'dossier.addSourceBtn'))}</span>
          </button>
          <button class="btn" data-action="compare-with" data-id="${esc(player.id)}">
            ${ICONS.swap}
            <span>${esc(t(lang, 'dossier.compareBtn'))}</span>
          </button>
          <button class="btn" data-action="open-chemistry-for" data-id="${esc(player.id)}">
            ${ICONS.chemistry}
            <span>${esc(t(lang, 'nav.chemistry'))}</span>
          </button>
          <button class="btn btn-ghost" style="color:var(--text-muted);padding:7px 9px;" data-action="delete-player" data-id="${esc(player.id)}" title="${lang === 'de' ? 'Profil löschen' : 'Delete profile'}">
            ${ICONS.trash}
          </button>
        </div>
      </div>

      <div class="dossier-meta-strip">
        <div class="meta-strip-left">
          <span class="pill pill-${esc(player.freshness)}">
            ${esc(t(lang, `freshness.${player.freshness}`))} · ${esc(player.lastSyncedLabel[lang])}
          </span>
          <span class="pill">
            ${srcTotal} ${esc(t(lang, 'directory.sources'))}: ${player.sourcesBreakdown.youtube} YouTube · ${player.sourcesBreakdown.press} Press · ${player.sourcesBreakdown.pk} PK${recent12m ? ` · ${recent12m} <12M` : ''}
          </span>
          <span class="pill pill-sky">
            ${esc(t(lang, 'dossier.confidenceLabel'))}: ${esc(t(lang, `confidenceLevels.${player.confidence}`))}
          </span>
        </div>

        <div class="timeframe-switch">
          <button class="timeframe-btn ${dossierUi.timeframe === 'all' ? 'active' : ''}" data-action="set-timeframe" data-val="all">
            ${esc(t(lang, 'dossier.timeframeAll'))}
          </button>
          <button class="timeframe-btn ${dossierUi.timeframe === '12m' ? 'active' : ''}" data-action="set-timeframe" data-val="12m">
            ${esc(t(lang, 'dossier.timeframe12m'))}
          </button>
        </div>
      </div>
    </section>

    ${
      dossierUi.syncing
        ? renderProgressTerminal({
            label: lang === 'de' ? 'PROFIL-UPDATE LÄUFT' : 'UPDATING PLAYER PROFILE',
            target: player.name,
            step: dossierUi.syncStep || 0,
            steps:
              lang === 'de'
                ? [
                    'Aktuellen Verein, Liga & Profil-Daten prüfen',
                    'Neue YouTube-Interviews & Pressekonferenzen suchen',
                    'Aussagen & Kommunikationsmuster neu bewerten',
                    'Report und Datenbank aktualisieren',
                  ]
                : [
                    'Verifying current club, league & profile data',
                    'Searching new YouTube interviews & press conferences',
                    'Re-evaluating quotes & behavioral signals',
                    'Updating report and database',
                  ],
          })
        : ''
    }

    <section class="verdict-grid">
      <div class="panel panel-pad">
        <div class="mono-label">${esc(t(lang, 'dossier.execSummary'))}</div>
        <p class="verdict-text">${esc(cleanProse(player.executiveSummary[lang]))}</p>

        <div class="leadership-panel">
          <div class="leadership-head">
            <div>
              <div class="mono-label">${lang === 'de' ? 'FÜHRUNGS-PROFIL' : 'LEADERSHIP PROFILE'}</div>
              <div class="leadership-score-row" style="gap:10px;margin-top:6px;">
                ${renderGradeBadge(leadershipToGrade(lead.score), 'lg')}
                <span class="pill" style="color:${leadCol};border-color:${leadCol};background:transparent;">${esc(lead.label[lang])}</span>
              </div>
              <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-subtle);">
                <div class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'DRUCKRESISTENZ' : 'PRESSURE RESILIENCE'}</div>
                <div style="display:flex;align-items:center;gap:8px;margin-top:5px;flex-wrap:wrap;">
                  ${renderGradeBadge(resilienceToGrade(lead.resilienceScore), 'md')}
                  <span class="pill" style="color:${resilienceColor(lead.resilienceTier)};border-color:${resilienceColor(lead.resilienceTier)};background:transparent;">
                    ${esc((lead.resilienceLabel || { en: 'STEADY', de: 'STABIL' })[lang])}
                  </span>
                </div>
              </div>
            </div>
            <div class="leadership-sub-grid">
              <div class="leadership-sub">
                <div class="leadership-sub-head">
                  <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'VERBALE PRÄSENZ' : 'VOCAL AUTHORITY'}</span>
                  <span class="mono-label" style="color:var(--text-primary)">${lead.vocalAuthority}</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${lead.vocalAuthority}%;background:var(--accent-amber)"></div></div>
              </div>
              <div class="leadership-sub">
                <div class="leadership-sub-head">
                  <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'KRISEN-STABILITÄT' : 'CRISIS STABILITY'}</span>
                  <span class="mono-label" style="color:var(--text-primary)">${lead.crisisStability}</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${lead.crisisStability}%;background:var(--accent-emerald)"></div></div>
              </div>
              <div class="leadership-sub">
                <div class="leadership-sub-head">
                  <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'TEAM-BINDUNG' : 'COLLECTIVE ALIGNMENT'}</span>
                  <span class="mono-label" style="color:var(--text-primary)">${lead.collectiveAlignment}</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${lead.collectiveAlignment}%;background:var(--accent-sky)"></div></div>
              </div>
            </div>
          </div>
        </div>

        <div class="type-compat-strip">
          <div class="type-compat-item">
            <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'PASST ZU TRAINER-TYP' : 'IDEAL COACH TYPES'}</span>
            <div class="type-compat-tags">
              ${pArch.idealCoaches
                .map((cCode) => {
                  const ca = COACH_ARCHETYPES[cCode];
                  return `<span class="type-mini" style="border-color:${ca.color}55;color:${ca.color};"><strong>${ca.code}</strong> ${esc(ca.name[lang])}</span>`;
                })
                .join('')}
            </div>
          </div>
          <div class="type-compat-item">
            <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'BESTE KABINEN-PARTNER' : 'BEST SQUAD PARTNERS'}</span>
            <div class="type-compat-tags">
              ${pArch.idealPartners
                .map((pCode) => {
                  const pa = PLAYER_ARCHETYPES[pCode];
                  return `<span class="type-mini" style="border-color:${pa.color}55;color:${pa.color};"><strong>${pa.code}</strong> ${esc(pa.name[lang])}</span>`;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="flags-stack">
        <div class="flag-card green">
          <div class="mono-label" style="color:var(--accent-emerald)">${esc(t(lang, 'dossier.greenFlags'))}</div>
          <ul class="flag-list">
            ${player.greenFlags[lang].map((f) => `<li>${esc(cleanProse(f))}</li>`).join('')}
          </ul>
        </div>
        <div class="flag-card red">
          <div class="mono-label" style="color:var(--accent-coral)">${esc(t(lang, 'dossier.redFlags'))}</div>
          <ul class="flag-list">
            ${player.redFlags[lang].map((f) => `<li>${esc(cleanProse(f))}</li>`).join('')}
          </ul>
        </div>
      </div>
    </section>

    <section class="analytics-grid">
      <div class="panel panel-pad">
        <div class="section-header" style="margin-bottom:4px;">
          <div>
            <h2 class="section-title">${esc(t(lang, 'dossier.traitsTitle'))}</h2>
            <p class="section-sub">${esc(t(lang, 'dossier.traitsHint'))}</p>
          </div>
          ${
            dossierUi.traitFilter
              ? `<button class="btn" style="padding:4px 8px;font-size:11px;" data-action="filter-trait" data-trait="">${esc(t(lang, 'dossier.clearTraitFilter'))}</button>`
              : ''
          }
        </div>
        <div class="trait-bar-list">
          ${TRAIT_META.map((tr) => {
            const val = player.traits[tr.key];
            const isSel = dossierUi.traitFilter === tr.key;
            return `
              <button class="trait-bar-item ${isSel ? 'selected' : ''}" data-action="filter-trait" data-trait="${tr.key}">
                <div class="trait-bar-head">
                  <span class="trait-bar-name">
                    <span class="trait-square" style="background:${tr.color}"></span>
                    <span>${esc(t(lang, `traits.${tr.key}`))}</span>
                  </span>
                  <span class="trait-bar-score" style="color:${tr.color}">${val}</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${val}%;background:${tr.color}"></div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="panel panel-pad">
        <div class="section-header" style="margin-bottom:8px;">
          <div>
            <h2 class="section-title">
              ${
                (dossierUi.profileTab || 'ocean') === 'ocean'
                  ? (lang === 'de' ? 'Big-Five Profil (OCEAN)' : 'Big-Five Profile (OCEAN)')
                  : esc(t(lang, 'dossier.radarTitle'))
              }
            </h2>
            <p class="section-sub">
              ${
                (dossierUi.profileTab || 'ocean') === 'ocean'
                  ? (lang === 'de' ? 'Wissenschaftliche Persönlichkeitsdimensionen (Basis für Liga- & Transfer-Synergie)' : 'Continuous personality traits driving Club & Transfer Synergy')
                  : (lang === 'de' ? 'Visuelle Übersicht aller 6 Charakter-Dimensionen' : 'Visual overview across all 6 behavioral dimensions')
              }
            </p>
          </div>
          <div class="syn-tab-switch">
            <button class="syn-tab-btn ${(dossierUi.profileTab || 'ocean') === 'ocean' ? 'active' : ''}" style="padding:4px 9px;font-size:11px;" data-action="dossier-profile-tab" data-tab="ocean">
              OCEAN
            </button>
            <button class="syn-tab-btn ${dossierUi.profileTab === 'radar' ? 'active' : ''}" style="padding:4px 9px;font-size:11px;" data-action="dossier-profile-tab" data-tab="radar">
              Radar
            </button>
          </div>
        </div>
        ${
          (dossierUi.profileTab || 'ocean') === 'ocean'
            ? `
          <div class="bigfive-compact-list">
            ${BIG_FIVE_META.map((dim) => {
              const val = bigFive[dim.key];
              return `
                <div class="bigfive-compact-row">
                  <div class="bigfive-compact-head">
                    <span class="bigfive-compact-left">
                      <span class="bigfive-code" style="color:${dim.color};border-color:${dim.color}44;">${dim.short}</span>
                      <span>${esc(dim.name[lang])}</span>
                    </span>
                    <span class="mono-label" style="color:${dim.color};font-size:12px;">${val}</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${val}%;background:${dim.color}"></div></div>
                  <div class="bigfive-desc">${esc(dim.desc[lang])}</div>
                </div>
              `;
            }).join('')}
          </div>
        `
            : `<div class="radar-wrap">${renderRadarSvg(player, lang)}</div>`
        }
      </div>
    </section>

    <section class="telemetry-grid">
      <div class="panel panel-pad">
        <h2 class="section-title">${esc(t(lang, 'dossier.lexiconTitle'))}</h2>
        <p class="section-sub">${esc(t(lang, 'dossier.lexiconSub'))}</p>

        <div style="margin-top:14px;">
          <div class="mono-label">${esc(t(lang, 'dossier.weVsI'))}</div>
          <div class="ratio-bar">
            <div class="ratio-we" style="width:${player.lexicon.weRatio}%"></div>
            <div class="ratio-i" style="width:${player.lexicon.iRatio}%"></div>
          </div>
          <div class="ratio-legend">
            <span style="color:var(--accent-sky)">${lang === 'de' ? 'WIR / TEAM' : 'WE / COLLECTIVE'}: ${player.lexicon.weRatio}%</span>
            <span style="color:var(--accent-amber)">${lang === 'de' ? 'ICH / EGO' : 'I / INDIVIDUAL'}: ${player.lexicon.iRatio}%</span>
          </div>
          ${
            psych.lossWeRatio !== null
              ? `<div style="margin-top:6px;font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted);">
                  ${
                    lang === 'de'
                      ? `NACH NIEDERLAGEN: WIR-ANTEIL ${psych.lossWeRatio}%${psych.lossWeShift !== null ? ` (${psych.lossWeShift >= 0 ? '+' : ''}${psych.lossWeShift}% ggü. Sieg)` : ''}`
                      : `AFTER DEFEATS: WE-SHARE ${psych.lossWeRatio}%${psych.lossWeShift !== null ? ` (${psych.lossWeShift >= 0 ? '+' : ''}${psych.lossWeShift}% vs. win)` : ''}`
                  }
                </div>`
              : ''
          }
        </div>

        <div class="metric-pair">
          <div class="metric-tile">
            <div class="mono-label">${esc(t(lang, 'dossier.directness'))}</div>
            <div class="metric-tile-val" style="color:var(--accent-canary)">${player.lexicon.directnessIndex}</div>
            <div class="metric-tile-desc">${esc(t(lang, 'dossier.directnessDesc'))}</div>
          </div>
          <div class="metric-tile">
            <div class="mono-label">${lang === 'de' ? 'SCRIPT-BREAK SIGNAL' : 'SCRIPT-BREAK SIGNAL'}</div>
            <div class="metric-tile-val" style="color:${psych.scriptBreakScore >= 76 ? 'var(--accent-emerald)' : psych.scriptBreakScore >= 56 ? 'var(--accent-sky)' : 'var(--accent-amber)'}">
              ${psych.scriptBreakScore}
            </div>
            <div class="metric-tile-desc">
              ${
                lang === 'de'
                  ? `Floskeln: ${psych.clicheRate}% · Niederlagen-Belege: ${psych.lossQuotes}`
                  : `Clichés: ${psych.clicheRate}% · Defeat quotes: ${psych.lossQuotes}`
              }
            </div>
          </div>
        </div>

        <div class="liwc-inline-bar">
          <span>LIWC · ${psych.negationRate}% NEG · ${psych.absoluteRate}% ABS</span>
          <span style="color:var(--text-muted);">${lang === 'de' ? `Stichprobe: ${psych.totalQuotes} Zitate (${psych.contextsCount} Kontexte)` : `Sample: ${psych.totalQuotes} quotes (${psych.contextsCount} contexts)`}</span>
        </div>

        <div style="margin-top:14px;">
          <div class="mono-label">${esc(t(lang, 'dossier.signaturePhrases'))}</div>
          <div class="marker-chips">
            ${player.lexicon.markers[lang].map((m) => `<span class="marker-chip">${esc(m)}</span>`).join('')}
          </div>
        </div>
      </div>

      <div class="panel panel-pad">
        <h2 class="section-title">${esc(t(lang, 'dossier.contextTitle'))}</h2>
        <p class="section-sub">${esc(t(lang, 'dossier.contextSub'))}</p>
        ${renderContextBars(player.contextEmotionality, lang)}
      </div>
    </section>

    <section class="panel panel-pad incident-section">
      <div class="section-header" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">${esc(t(lang, 'dossier.incidentTitle'))}</h2>
          <p class="section-sub">${esc(t(lang, 'dossier.incidentSub'))}</p>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="pill ${riskNuance.pillClass}">${esc(riskNuance.label[lang])}</span>
          <span class="pill" style="font-size:10px;">
            ${lang === 'de' ? 'KABINE' : 'LOCKER ROOM'}: ${esc(riskNuance.lockerRisk[lang])} · ${lang === 'de' ? 'FÜHRUNG/MEDIEN' : 'BOARD/MEDIA'}: ${esc(riskNuance.governanceFriction[lang])}
          </span>
        </div>
      </div>

      ${
        player.incidents.length
          ? `
        <div class="incident-list">
          ${player.incidents
            .map(
              (inc) => `
            <div class="incident-item">
              <div class="incident-date">${esc(inc.date)}</div>
              <div>
                <div class="incident-title">
                  <span>${esc(inc.title[lang])}</span>
                  <span class="pill pill-${esc(inc.severity)}">${esc(inc.severity.toUpperCase())}</span>
                </div>
                <p class="incident-desc">${esc(cleanProse(inc.summary[lang]))}</p>
              </div>
              <a class="btn" style="padding:5px 10px;font-size:11px;" href="${esc(inc.url)}" target="_blank" rel="noopener noreferrer">
                ${esc(inc.sourceLabel)} ↗
              </a>
            </div>
          `
            )
            .join('')}
        </div>
      `
          : `<p style="margin-top:12px;font-size:13px;color:var(--accent-emerald);">✓ ${esc(t(lang, 'dossier.noIncidents'))}</p>`
      }
    </section>

    <section class="panel panel-pad" id="evidence-locker">
      <div class="section-header" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">${esc(t(lang, 'dossier.evidenceTitle'))} (${filteredEvidence.length})</h2>
          <p class="section-sub">${esc(t(lang, 'dossier.evidenceSub'))}</p>
        </div>
        <button class="btn" data-action="open-add-source">+ ${esc(t(lang, 'dossier.addSourceBtn'))}</button>
      </div>

      <div class="evidence-toolbar">
        <div class="filter-tags" style="margin-top:0;">
          ${[
            ['all', t(lang, 'dossier.filterAllSources')],
            ['youtube', t(lang, 'dossier.filterYoutube')],
            ['press', t(lang, 'dossier.filterPress')],
            ['pk', t(lang, 'dossier.filterPk')],
          ]
            .map(
              ([val, lbl]) => `
            <button class="filter-tag ${dossierUi.sourceFilter === val ? 'active' : ''}" data-action="filter-source" data-val="${val}">
              ${esc(lbl)}
            </button>
          `
            )
            .join('')}
        </div>

        <div class="filter-tags" style="margin-top:0;">
          ${[
            ['all', lang === 'de' ? 'Alle Kontexte' : 'All Contexts'],
            ['win', lang === 'de' ? 'Sieg' : 'Win'],
            ['loss', lang === 'de' ? 'Niederlage' : 'Loss'],
            ['pressure', lang === 'de' ? 'Druck / Kritik' : 'Pressure'],
          ]
            .map(
              ([val, lbl]) => `
            <button class="filter-tag ${dossierUi.contextFilter === val ? 'active' : ''}" data-action="filter-context" data-val="${val}">
              ${esc(lbl)}
            </button>
          `
            )
            .join('')}
        </div>

        ${
          dossierUi.traitFilter
            ? `<span class="pill pill-canary">FILTER: ${esc(t(lang, `traits.${dossierUi.traitFilter}`))} <button style="margin-left:4px;color:inherit;" data-action="filter-trait" data-trait="">✕</button></span>`
            : ''
        }
      </div>

      <div class="evidence-list">
        ${
          visibleEvidence.length
            ? visibleEvidence
                .map((ev) => {
                  const ctxColor =
                    ev.context === 'win' ? 'low' : ev.context === 'loss' ? 'high' : 'moderate';
                  const ctxLabelMap = {
                    en: { win: 'WIN', loss: 'LOSS', pressure: 'PRESSURE' },
                    de: { win: 'SIEG', loss: 'NIEDERLAGE', pressure: 'DRUCK' },
                  };
                  const ctxLabel = (ctxLabelMap[lang] || ctxLabelMap.en)[ev.context] || ev.context.toUpperCase();
                  const tsLabel = lang === 'de' && ev.timestamp === 'ARTICLE' ? 'ARTIKEL' : ev.timestamp;
                  const mainQuote =
                    lang === 'de'
                      ? ev.quoteTranslatedDe || ev.quoteOriginal
                      : ev.quoteTranslated || ev.quoteOriginal;
                  const altQuote =
                    mainQuote && ev.quoteOriginal && mainQuote.trim() !== ev.quoteOriginal.trim()
                      ? ev.quoteOriginal
                      : null;
                  return `
                <article class="evidence-card">
                  <div class="evidence-head">
                    <div class="evidence-source-meta">
                      <span class="pill ${ev.sourceType === 'youtube' ? 'pill-high' : ev.sourceType === 'pk' ? 'pill-sky' : ''}">
                        ${esc(ev.sourceType.toUpperCase())} · ${esc(tsLabel)}
                      </span>
                      <strong style="font-size:13px;">${esc(ev.outlet)}</strong>
                      <span style="font-size:12px;color:var(--text-muted)">${esc(ev.title)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="pill pill-${ctxColor}">${esc(ctxLabel)}</span>
                      <span class="mono-label">${esc(ev.date || '—')}</span>
                    </div>
                  </div>

                  <blockquote class="evidence-quote">${esc(mainQuote)}</blockquote>
                  ${altQuote ? `<div class="evidence-quote-alt">${esc(t(lang, 'dossier.showOriginal'))}: ${esc(altQuote)}</div>` : ''}

                  <div class="evidence-footer">
                    <div style="display:flex;flex-direction:column;gap:6px;">
                      <div class="evidence-signal">↳ ${esc(cleanProse(ev.signalNote[lang]))}</div>
                      <div style="display:flex;flex-wrap:wrap;gap:5px;">
                        ${ev.traits
                          .map((tk) => {
                            const meta = TRAIT_META.find((m) => m.key === tk);
                            return `<span class="trait-micro"><span class="trait-square" style="background:${meta?.color || '#fff'}"></span><span>${esc(t(lang, `traits.${tk}`))}</span></span>`;
                          })
                          .join('')}
                      </div>
                    </div>
                    <a class="btn" style="padding:5px 10px;font-size:11.5px;" href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer">
                      ${esc(t(lang, 'dossier.openSource'))} ↗
                    </a>
                  </div>
                </article>
              `;
                })
                .join('')
            : `<p style="color:var(--text-muted);font-size:13px;padding:12px 0;">${lang === 'de' ? 'Keine Belege für diesen Filter.' : 'No evidence entries match the active filters.'}</p>`
        }
      </div>

      ${
        filteredEvidence.length > 6
          ? `
        <div style="margin-top:14px;text-align:center;">
          <button class="btn" data-action="toggle-all-quotes">
            ${
              dossierUi.showAllQuotes
                ? (lang === 'de' ? 'Weniger Zitate anzeigen ↑' : 'Show fewer quotes ↑')
                : (lang === 'de' ? `Alle ${filteredEvidence.length} Schlüsselzitate anzeigen ↓` : `Show all ${filteredEvidence.length} key quotes ↓`)
            }
          </button>
        </div>
      `
          : ''
      }
    </section>

    ${
      registry.length
        ? `
      <section class="panel" style="margin-top:16px;overflow:hidden;">
        <button class="registry-toggle" data-action="toggle-registry">
          <span style="display:flex;align-items:center;gap:10px;">
            <span class="mono-label" style="color:var(--accent-emerald)">${dossierUi.showRegistry ? '▾' : '▸'}</span>
            <span class="mono-label" style="color:var(--text-primary)">
              ${lang === 'de' ? 'ALLE GEPRÜFTEN QUELLEN' : 'ALL VERIFIED SOURCES'} (${registry.length}${recent12m ? ` · ${recent12m} <12M` : ''})
            </span>
          </span>
          <span class="mono-label">${dossierUi.showRegistry ? (lang === 'de' ? 'EINKLAPPEN' : 'COLLAPSE') : (lang === 'de' ? 'ALLE PRÜFEN' : 'INSPECT ALL')}</span>
        </button>
        ${
          dossierUi.showRegistry
            ? `
          <div class="registry-list">
            ${registry
              .map(
                (r) => `
              <div class="registry-row">
                <span class="mono-label" style="min-width:78px;">${esc(r.date || '—')}</span>
                <span class="pill ${r.sourceType === 'youtube' ? 'pill-high' : r.sourceType === 'pk' ? 'pill-sky' : ''}" style="min-width:68px;justify-content:center;">${esc((r.sourceType || 'press').toUpperCase())}</span>
                <span class="pill ${r.tier === 'primary' ? 'pill-fresh' : ''}" style="min-width:68px;justify-content:center;">${esc((r.tier || 'standard').toUpperCase())}</span>
                <span class="registry-outlet">${esc(r.outlet || 'Media')}</span>
                <span class="registry-title">${esc(r.title || r.url)}</span>
                <a class="btn btn-ghost" style="padding:3px 8px;font-size:11px;" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">↗</a>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
      </section>
    `
        : ''
    }
  `;
}

export function renderCompare(state) {
  const { lang, players, compareIds } = state;
  if (players.length < 2) {
    return `
      <div class="panel panel-pad" style="text-align:center;padding:48px 24px;">
        <div class="mono-label" style="margin-bottom:8px;">${lang === 'de' ? 'MINDESTENS 2 SPIELER ERFORDERLICH' : 'AT LEAST 2 PROFILED PLAYERS REQUIRED'}</div>
        <p style="font-size:13.5px;color:var(--text-secondary);margin-bottom:18px;">
          ${lang === 'de' ? 'Analysiere mindestens zwei Spieler, um ihre Charakterprofile direkt gegenüberzustellen.' : 'Analyze at least two players to compare their character profiles side by side.'}
        </p>
        <button class="btn btn-primary" data-action="nav" data-view="overview">
          ${lang === 'de' ? 'Spieler analysieren ↗' : 'Analyze Players ↗'}
        </button>
      </div>
    `;
  }
  const playerA = players.find((p) => p.id === compareIds[0]) || players[0];
  const playerB = players.find((p) => p.id === compareIds[1]) || players[1] || players[0];
  const activeTab = state.compareTab === 'traits' ? 'traits' : 'ocean';

  const psychA = analyzePsycholinguistics(playerA);
  const psychB = analyzePsycholinguistics(playerB);
  const b5A = computeBigFive(playerA, psychA);
  const b5B = computeBigFive(playerB, psychB);
  const leadA = getLeadership(playerA);
  const leadB = getLeadership(playerB);
  const archA = classifyPlayerArchetype(playerA).primary;
  const archB = classifyPlayerArchetype(playerB).primary;
  const riskA = classifyRiskNuance(playerA);
  const riskB = classifyRiskNuance(playerB);
  const pairSyn = playerA.id !== playerB.id ? computePairSynergy(playerA, playerB, lang) : null;
  const srcA = totalSources(playerA);
  const srcB = totalSources(playerB);

  // Honest threshold-aware Sporting Director comparison verdict (never fabricates fake gaps on ties!)
  const fitParts = [];
  const stabDiff = b5A.emotionalStability - b5B.emotionalStability;
  const extraDiff = b5A.extraversion - b5B.extraversion;
  const conscDiff = b5A.conscientiousness - b5B.conscientiousness;
  const maxExtra = Math.max(b5A.extraversion, b5B.extraversion);

  if (lang === 'de') {
    if (Math.abs(stabDiff) >= 6) {
      const winner = stabDiff > 0 ? playerA : playerB;
      fitParts.push(`${winner.name} bringt die spürbar höhere emotionale Stabilität unter Druck mit.`);
    } else {
      fitParts.push(`In der emotionalen Stabilität unter Druck liegen beide Spieler praktisch auf Augenhöhe.`);
    }

    if (Math.abs(extraDiff) >= 8 && maxExtra >= 70) {
      const louder = extraDiff > 0 ? playerA : playerB;
      fitParts.push(`${louder.name} übernimmt die deutlich lautere Wortführerschaft in der Kabine.`);
    } else if (maxExtra < 66) {
      fitParts.push(`Beide Profile agieren eher ruhig und sachlich statt als laute Wortführer.`);
    } else if (Math.abs(extraDiff) >= 6) {
      const louder = extraDiff > 0 ? playerA : playerB;
      fitParts.push(`${louder.name} tritt kommunikativ etwas offensiver auf.`);
    } else {
      fitParts.push(`Auch in der verbalen Präsenz bewegen sich beide auf einem ähnlichen Niveau.`);
    }

    if (Math.abs(conscDiff) >= 6) {
      const moreC = conscDiff > 0 ? playerA : playerB;
      fitParts.push(`Im täglichen Leistungsanspruch und in der Konstanz liegt ${moreC.name} klar vorn.`);
    } else {
      fitParts.push(`Bei Leistungsanspruch und Gewissenhaftigkeit zeigen beide ein vergleichbares Fundament.`);
    }

    const thin = srcA < 4 ? playerA : srcB < 4 ? playerB : null;
    if (thin) {
      fitParts.push(`Hinweis zur Datenbasis: Für ${thin.name} liegen erst wenige geprüfte Quellen vor, daher ist die Vergleichbarkeit noch eingeschränkt.`);
    }
  } else {
    if (Math.abs(stabDiff) >= 6) {
      const winner = stabDiff > 0 ? playerA : playerB;
      fitParts.push(`${winner.name} brings noticeably higher emotional stability under pressure.`);
    } else {
      fitParts.push(`Both players sit virtually level on emotional stability under pressure.`);
    }

    if (Math.abs(extraDiff) >= 8 && maxExtra >= 70) {
      const louder = extraDiff > 0 ? playerA : playerB;
      fitParts.push(`${louder.name} carries the much louder vocal presence in the dressing room.`);
    } else if (maxExtra < 66) {
      fitParts.push(`Both profiles operate calmly and quietly rather than as loud vocal drivers.`);
    } else if (Math.abs(extraDiff) >= 6) {
      const louder = extraDiff > 0 ? playerA : playerB;
      fitParts.push(`${louder.name} is slightly more assertive vocally.`);
    } else {
      fitParts.push(`Vocal presence is closely matched across both profiles.`);
    }

    if (Math.abs(conscDiff) >= 6) {
      const moreC = conscDiff > 0 ? playerA : playerB;
      fitParts.push(`On daily standards and conscientiousness, ${moreC.name} holds a clear edge.`);
    } else {
      fitParts.push(`Both show a closely matched floor in daily standards and conscientiousness.`);
    }

    const thin = srcA < 4 ? playerA : srcB < 4 ? playerB : null;
    if (thin) {
      fitParts.push(`Data note: ${thin.name} currently has a limited verified source sample, so treat fine margins cautiously.`);
    }
  }
  const fitText = fitParts.join(' ');

  return `
    <div class="section-header" style="margin-bottom:18px;">
      <div>
        <h1 class="section-title" style="font-size:22px;">${esc(t(lang, 'compare.title'))}</h1>
        <p class="section-sub">${esc(t(lang, 'compare.subtitle'))}</p>
      </div>
    </div>

    <div class="compare-selectors">
      <div class="select-box" style="border-top:2px solid var(--accent-emerald)">
        <div class="mono-label" style="color:var(--accent-emerald);margin-bottom:8px;">${esc(t(lang, 'compare.playerA'))}</div>
        ${renderSearchPicker({
          pickerId: 'compare-a',
          items: players.map((p) => ({
            id: p.id,
            title: p.name,
            subtitle: `${p.club} · ${p.age}`,
            badge: p.position,
            initials: p.initials,
            dotClass: p.riskLevel,
            searchText: `${p.name} ${p.club} ${p.position} ${p.archetype?.en || ''} ${p.archetype?.de || ''}`,
          })),
          selectedId: playerA.id,
          placeholder: lang === 'de' ? 'Spieler A wählen...' : 'Select Player A...',
          searchPlaceholder: lang === 'de' ? 'Nach Name, Verein oder Position suchen...' : 'Search by name, club, or position...',
          emptyLabel: lang === 'de' ? 'Kein Spieler gefunden' : 'No matching player',
          pickerState: state.picker,
          accentColor: 'var(--accent-emerald)',
        })}
        <div style="margin-top:10px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="type-code-pill" style="color:${archA.color};border-color:${archA.color}55;background:${archA.color}14;">
            <strong>${archA.code}</strong> · ${esc(archA.name[lang])}
          </span>
          <span class="pill ${riskA.pillClass}" style="font-size:9.5px;">${esc(riskA.label[lang])}</span>
        </div>
      </div>
      <div class="compare-vs">VS</div>
      <div class="select-box" style="border-top:2px solid var(--accent-canary)">
        <div class="mono-label" style="color:var(--accent-canary);margin-bottom:8px;">${esc(t(lang, 'compare.playerB'))}</div>
        ${renderSearchPicker({
          pickerId: 'compare-b',
          items: players.map((p) => ({
            id: p.id,
            title: p.name,
            subtitle: `${p.club} · ${p.age}`,
            badge: p.position,
            initials: p.initials,
            dotClass: p.riskLevel,
            searchText: `${p.name} ${p.club} ${p.position} ${p.archetype?.en || ''} ${p.archetype?.de || ''}`,
          })),
          selectedId: playerB.id,
          placeholder: lang === 'de' ? 'Spieler B wählen...' : 'Select Player B...',
          searchPlaceholder: lang === 'de' ? 'Nach Name, Verein oder Position suchen...' : 'Search by name, club, or position...',
          emptyLabel: lang === 'de' ? 'Kein Spieler gefunden' : 'No matching player',
          pickerState: state.picker,
          accentColor: 'var(--accent-canary)',
        })}
        <div style="margin-top:10px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="type-code-pill" style="color:${archB.color};border-color:${archB.color}55;background:${archB.color}14;">
            <strong>${archB.code}</strong> · ${esc(archB.name[lang])}
          </span>
          <span class="pill ${riskB.pillClass}" style="font-size:9.5px;">${esc(riskB.label[lang])}</span>
        </div>
      </div>
    </div>

    ${
      pairSyn
        ? `
      <div class="type-pairing-banner panel" style="margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="mono-label" style="color:var(--text-muted);">${lang === 'de' ? 'GEMEINSAME KABINEN-SYNERGIE' : 'DRESSING-ROOM SYNERGY TOGETHER'}</span>
          ${renderGradeBadge(pairSyn.grade, 'sm')}
          <span style="font-size:12.5px;color:var(--text-secondary);">${esc(pairSyn.reason)}</span>
        </div>
      </div>
    `
        : ''
    }

    <div class="compare-grid">
      <div class="panel panel-pad">
        <div class="mono-label">${esc(t(lang, 'compare.overlayTitle'))}</div>
        <div class="radar-wrap">
          ${renderRadarSvg(playerA, lang, playerB)}
          <div class="legend-row">
            <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-emerald)"></span>${esc(playerA.name)}</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-canary)"></span>${esc(playerB.name)}</span>
          </div>
        </div>
      </div>

      <div class="panel panel-pad">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;flex-wrap:wrap;">
          <div class="mono-label">${esc(t(lang, 'compare.matrixTitle'))}</div>
          <div class="syn-tab-switch">
            <button class="syn-tab-btn ${activeTab === 'ocean' ? 'active' : ''}" style="padding:3px 9px;font-size:11px;" data-action="compare-tab" data-tab="ocean">
              OCEAN (5)
            </button>
            <button class="syn-tab-btn ${activeTab === 'traits' ? 'active' : ''}" style="padding:3px 9px;font-size:11px;" data-action="compare-tab" data-tab="traits">
              ${lang === 'de' ? 'Dimensionen (6)' : 'Traits (6)'}
            </button>
          </div>
        </div>
        <table class="compare-table">
          <thead>
            <tr>
              <th>${esc(t(lang, 'compare.metric'))}</th>
              <th style="text-align:right;color:var(--accent-emerald)">${esc(playerA.name)}</th>
              <th style="text-align:right;color:var(--accent-canary)">${esc(playerB.name)}</th>
              <th style="text-align:right">${esc(t(lang, 'compare.delta'))}</th>
            </tr>
          </thead>
          <tbody>
            <tr style="background:var(--bg-inset);">
              <td>
                <span style="display:inline-flex;align-items:center;gap:7px;font-weight:600;">
                  <span class="trait-square" style="background:var(--accent-emerald)"></span>
                  <span>${lang === 'de' ? 'Führungs-Profil' : 'Leadership'}</span>
                </span>
              </td>
              <td class="num">${renderGradeBadge(leadershipToGrade(leadA.score), 'xs')}</td>
              <td class="num">${renderGradeBadge(leadershipToGrade(leadB.score), 'xs')}</td>
              <td class="num" style="color:var(--text-muted)">${leadA.score === leadB.score ? '—' : leadA.score > leadB.score ? `+${leadA.score - leadB.score}` : `${leadA.score - leadB.score}`}</td>
            </tr>
            <tr style="background:var(--bg-inset);">
              <td>
                <span style="display:inline-flex;align-items:center;gap:7px;font-weight:600;">
                  <span class="trait-square" style="background:var(--accent-sky)"></span>
                  <span>${lang === 'de' ? 'Druckresistenz' : 'Pressure Resilience'}</span>
                </span>
              </td>
              <td class="num">${renderGradeBadge(resilienceToGrade(leadA.resilienceScore), 'xs')}</td>
              <td class="num">${renderGradeBadge(resilienceToGrade(leadB.resilienceScore), 'xs')}</td>
              <td class="num" style="color:var(--text-muted)">${leadA.resilienceScore === leadB.resilienceScore ? '—' : leadA.resilienceScore > leadB.resilienceScore ? `+${leadA.resilienceScore - leadB.resilienceScore}` : `${leadA.resilienceScore - leadB.resilienceScore}`}</td>
            </tr>
            ${
              activeTab === 'ocean'
                ? BIG_FIVE_META.map((dim) => {
                    const a = b5A[dim.key];
                    const b = b5B[dim.key];
                    const diff = a - b;
                    const diffStr = diff === 0 ? '—' : diff > 0 ? `+${diff}` : `${diff}`;
                    return `
                  <tr>
                    <td>
                      <span style="display:inline-flex;align-items:center;gap:7px;">
                        <span class="bigfive-code" style="width:18px;height:18px;font-size:10px;color:${dim.color};border-color:${dim.color}44;">${dim.short}</span>
                        <span>${esc(dim.name[lang])}</span>
                      </span>
                    </td>
                    <td class="num">${a}</td>
                    <td class="num">${b}</td>
                    <td class="num" style="color:${diff === 0 ? 'var(--text-muted)' : diff > 0 ? 'var(--accent-emerald)' : 'var(--accent-canary)'}">${diffStr}</td>
                  </tr>
                `;
                  }).join('')
                : TRAIT_META.map((tr) => {
                    const a = playerA.traits[tr.key];
                    const b = playerB.traits[tr.key];
                    const diff = a - b;
                    const diffStr = diff === 0 ? '—' : diff > 0 ? `+${diff}` : `${diff}`;
                    return `
                  <tr>
                    <td>
                      <span style="display:inline-flex;align-items:center;gap:7px;">
                        <span class="trait-square" style="background:${tr.color}"></span>
                        <span>${esc(t(lang, `traits.${tr.key}`))}</span>
                      </span>
                    </td>
                    <td class="num">${a}</td>
                    <td class="num">${b}</td>
                    <td class="num" style="color:${diff === 0 ? 'var(--text-muted)' : diff > 0 ? 'var(--accent-emerald)' : 'var(--accent-canary)'}">${diffStr}</td>
                  </tr>
                `;
                  }).join('')
            }
          </tbody>
        </table>
      </div>
    </div>

    <div class="telemetry-grid">
      <div class="panel panel-pad">
        <div class="mono-label">${esc(t(lang, 'compare.fitTitle'))}</div>
        <p class="verdict-text">${esc(fitText)}</p>
      </div>
      <div class="panel panel-pad">
        <div class="mono-label">${esc(t(lang, 'compare.lexiconCompare'))}</div>
        <table class="compare-table">
          <tbody>
            <tr>
              <td>${esc(t(lang, 'compare.weRatio'))}</td>
              <td class="num" style="color:var(--accent-emerald)">${playerA.lexicon.weRatio}%</td>
              <td class="num" style="color:var(--accent-canary)">${playerB.lexicon.weRatio}%</td>
            </tr>
            <tr>
              <td>${lang === 'de' ? 'Script-Break Signal' : 'Script-Break Signal'}</td>
              <td class="num">${psychA.scriptBreakScore}</td>
              <td class="num">${psychB.scriptBreakScore}</td>
            </tr>
            <tr>
              <td>${esc(t(lang, 'compare.lossVolatility'))}</td>
              <td class="num">${playerA.contextEmotionality.loss.intensity}</td>
              <td class="num">${playerB.contextEmotionality.loss.intensity}</td>
            </tr>
            <tr>
              <td>${esc(t(lang, 'compare.mediaRisk'))}</td>
              <td class="num">${esc(riskA.label[lang])}</td>
              <td class="num">${esc(riskB.label[lang])}</td>
            </tr>
            <tr>
              <td>${esc(t(lang, 'compare.sampleSize'))}</td>
              <td class="num" style="${srcA < 4 ? 'color:var(--accent-amber)' : ''}">${srcA}</td>
              <td class="num" style="${srcB < 4 ? 'color:var(--accent-amber)' : ''}">${srcB}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderModals(state) {
  const { lang, modal, players, cmdQuery } = state;
  if (!modal) return '';

  if (modal === 'add-source') {
    const newTarget = state.customSourceTargetName || '';
    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <h3 class="section-title">${newTarget ? `${esc(t(lang, 'modal.addSourceTitle'))} · ${esc(newTarget)}` : esc(t(lang, 'modal.addSourceTitle'))}</h3>
            <p class="section-sub">
              ${
                newTarget
                  ? (lang === 'de'
                      ? `PitchSignal liest deinen YouTube- oder Artikel-Link aus und erstellt daraus ein belegbasiertes Start-Profil für ${esc(newTarget)}.`
                      : `PitchSignal extracts your YouTube or article link and creates an evidence-backed starter profile for ${esc(newTarget)}.`)
                  : esc(t(lang, 'modal.addSourceSub'))
              }
            </p>
          </div>
          <form id="add-source-form">
            <div class="modal-body">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div class="form-field">
                  <label class="mono-label">${esc(t(lang, 'modal.sourceType'))}</label>
                  <select class="form-select" name="sourceType">
                    <option value="youtube">YouTube Interview</option>
                    <option value="press">Press / Article</option>
                    <option value="pk">Press Conference</option>
                  </select>
                </div>
                <div class="form-field">
                  <label class="mono-label">${esc(t(lang, 'modal.matchContext'))}</label>
                  <select class="form-select" name="context">
                    <option value="loss">${esc(t(lang, 'dossier.ctxLoss'))}</option>
                    <option value="win">${esc(t(lang, 'dossier.ctxWin'))}</option>
                    <option value="pressure">${esc(t(lang, 'dossier.ctxPressure'))}</option>
                  </select>
                </div>
              </div>
              <div class="form-field">
                <label class="mono-label">${esc(t(lang, 'modal.sourceTitle'))}</label>
                <input class="form-input" name="title" required placeholder="${esc(t(lang, 'modal.sourceTitlePlaceholder'))}" />
              </div>
              <div class="form-field">
                <label class="mono-label">${esc(t(lang, 'modal.sourceUrl'))}</label>
                <input class="form-input" name="url" type="url" required placeholder="${esc(t(lang, 'modal.sourceUrlPlaceholder'))}" />
              </div>
              <div class="form-field">
                <label class="mono-label">${esc(t(lang, 'modal.quoteLabel'))}</label>
                <textarea class="form-textarea" name="quote" rows="3" placeholder="${esc(t(lang, 'modal.quotePlaceholder'))}"></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-ghost" data-action="close-modal">${esc(t(lang, 'modal.cancel'))}</button>
              <button type="submit" class="btn btn-primary">${esc(t(lang, 'modal.submit'))}</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  if (modal === 'cmd') {
    const q = cmdQuery.trim().toLowerCase();
    const matched = players.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.club.toLowerCase().includes(q)
    );

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="modal-card">
          <div class="cmd-input-wrap">
            ${ICONS.search}
            <input
              type="text"
              id="cmd-input"
              class="cmd-input"
              value="${esc(cmdQuery)}"
              placeholder="${esc(t(lang, 'modal.cmdPlaceholder'))}"
              autocomplete="off"
            />
            <span class="kbd">ESC</span>
          </div>
          <div class="cmd-results">
            ${
              cmdQuery.trim()
                ? `
              <button class="cmd-item" style="color:var(--accent-canary);" data-action="quick-scan" data-name="${esc(cmdQuery.trim())}">
                <span>→ ${esc(t(lang, 'modal.cmdScanNew'))} "<strong>${esc(cmdQuery.trim())}</strong>"</span>
                <span class="kbd">ENTER</span>
              </button>
            `
                : ''
            }
            <div class="cmd-group-label">${esc(t(lang, 'modal.cmdPlayers'))}</div>
            ${matched
              .map(
                (p) => `
              <button class="cmd-item" data-action="open-player" data-id="${esc(p.id)}">
                <span style="display:flex;align-items:center;gap:8px;">
                  <span class="status-dot ${esc(p.riskLevel)}"></span>
                  <span>${esc(p.name)}</span>
                  <span style="font-size:11px;color:var(--text-muted)">${esc(p.club)}</span>
                </span>
                <span class="mono-label">${esc(p.position)}</span>
              </button>
            `
              )
              .join('')}
            ${
              (state.coaches || []).length
                ? `
              <div class="cmd-group-label">${lang === 'de' ? 'TRAINER' : 'COACHES'}</div>
              ${(state.coaches || [])
                .filter((c) => !q || c.name.toLowerCase().includes(q) || c.club.toLowerCase().includes(q))
                .map(
                  (c) => `
                <button class="cmd-item" data-action="open-coach" data-id="${esc(c.id)}">
                  <span style="display:flex;align-items:center;gap:8px;">
                    <span class="status-dot ${esc(c.riskLevel)}"></span>
                    <span>${esc(c.name)}</span>
                    <span style="font-size:11px;color:var(--text-muted)">${esc(c.club)}</span>
                  </span>
                  <span class="mono-label">COACH</span>
                </button>
              `
                )
                .join('')}
            `
                : ''
            }
          </div>
          <div class="modal-footer" style="justify-content:space-between;padding:8px 14px;">
            <span class="mono-label">${esc(t(lang, 'modal.cmdHint'))}</span>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}

function renderCoachCard(coach, lang) {
  const dims = coach.dimensions || {};
  const topDims = [...COACH_DIM_META]
    .sort((a, b) => (dims[b.key] || 0) - (dims[a.key] || 0))
    .slice(0, 3);
  const sb = coach.sourcesBreakdown || { youtube: 0, press: 0, pk: 0 };
  const srcCount = (sb.youtube || 0) + (sb.press || 0) + (sb.pk || 0);
  const { primary: cArch, secondary: cSecArch } = classifyCoachArchetype(coach);
  const cg = computeCoachGrades(coach);

  return `
    <article class="player-card">
      <div class="player-card-top" data-action="open-coach" data-id="${esc(coach.id)}">
        <div class="player-card-head">
          <div class="player-id-wrap">
            <div class="avatar-box" style="border-color:${cArch.color}66">${esc(coach.initials)}</div>
            <div>
              <div class="player-name">${esc(coach.name)}</div>
              <div class="player-meta">${esc(coach.club)} · ${esc(coach.league)} · ${coach.age}</div>
            </div>
          </div>
          <span class="pill pill-${esc(coach.riskLevel)}">${esc(t(lang, `riskLevels.${coach.riskLevel}`))}</span>
        </div>

        <div style="margin-top:8px;display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
          <span class="type-code-pill" style="color:${cArch.color};border-color:${cArch.color}55;background:${cArch.color}14;">
            <strong>${cArch.code}</strong> · ${esc(cArch.name[lang])}
          </span>
          <span class="mono-label" style="font-size:9.5px;color:var(--text-muted);">+ ${cSecArch.code}</span>
        </div>

        <div class="trait-chip-row">
          ${topDims
            .map(
              (d) => `
            <span class="trait-micro">
              <span class="trait-square" style="background:${d.color}"></span>
              <span>${esc(t(lang, `coachDims.${d.key}`).split(' ')[0])}</span>
              <strong>${dims[d.key] ?? 0}</strong>
            </span>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="kv-rows">
        <div class="kv-row">
          <span class="kv-key">${lang === 'de' ? 'KABINEN-STABILITÄT' : 'ROOM STABILITY'}</span>
          <span class="kv-val" style="display:flex;align-items:center;gap:8px;">
            ${renderGradeBadge(scoreToGrade(cg.stabilityScore), 'xs')}
            <span style="color:var(--text-muted);font-size:10px;">${esc(cg.stabilityLabel[lang])}</span>
          </span>
        </div>
        <div class="kv-row">
          <span class="kv-key">${lang === 'de' ? 'FÜHRUNGS-KLARHEIT' : 'LEADERSHIP CLARITY'}</span>
          <span class="kv-val" style="display:flex;align-items:center;gap:8px;">
            ${renderGradeBadge(scoreToGrade(cg.clarityScore), 'xs')}
            <span style="color:var(--text-muted);font-size:10px;">${esc(cg.clarityLabel[lang])}</span>
          </span>
        </div>
        <div class="kv-row">
          <span class="kv-key">${lang === 'de' ? 'QUELLENBASIS' : 'SOURCES'}</span>
          <span class="kv-val">${srcCount} ${esc(t(lang, 'directory.sources'))} (${sb.pk || 0} PK · ${sb.youtube || 0} YT · ${sb.press || 0} Press)</span>
        </div>
      </div>

      <div class="player-card-actions">
        <span class="pill pill-${esc(coach.freshness)}" style="font-size:9.5px;padding:2px 6px;">
          ${esc(t(lang, `freshness.${coach.freshness}`))} · ${esc(coach.lastSyncedLabel[lang])}
        </span>
        <button class="btn btn-emerald" style="padding:5px 10px;font-size:11.5px;" data-action="open-coach" data-id="${esc(coach.id)}">
          ${esc(t(lang, 'overview.openDossier'))} ↗
        </button>
      </div>
    </article>
  `;
}

export function renderCoaches(state) {
  const { lang, coaches, coachDiscovery, coachTableReady } = state;
  const scanSteps = t(lang, 'overview.scanSteps');

  return `
    ${
      coachTableReady === false
        ? `<div class="simulated-banner" style="margin-bottom:16px;">${esc(t(lang, 'coaches.schemaWarn'))}</div>`
        : ''
    }

    <section class="discovery-hero">
      <div class="hero-eyebrow">
        <span>◆</span>
        <span>${esc(t(lang, 'coaches.eyebrow'))}</span>
      </div>
      <h1 class="hero-title">${esc(t(lang, 'coaches.heroTitle'))}</h1>
      <p class="hero-subtitle">${esc(t(lang, 'coaches.heroSubtitle'))}</p>

      <form class="discovery-form" id="coach-discovery-form">
        <div class="discovery-input-wrap" data-suggest-root="coach">
          <span class="discovery-input-icon">${ICONS.search}</span>
          <input
            type="text"
            class="discovery-input"
            id="coach-discovery-input"
            value="${esc(coachDiscovery.query)}"
            placeholder="${esc(t(lang, 'coaches.inputPlaceholder'))}"
            autocomplete="off"
          />
          <div class="discovery-suggest-box" id="coach-discovery-suggest-box">
            ${renderDiscoverySuggestions('coach', state)}
          </div>
        </div>
        <button type="submit" class="btn btn-primary" ${coachDiscovery.scanning ? 'disabled' : ''}>
          ${esc(t(lang, 'coaches.scanCta'))} ↗
        </button>
      </form>

      <div class="quick-chips">
        <span class="mono-label">${esc(t(lang, 'overview.tryQuick'))}</span>
        <button type="button" class="quick-chip" data-action="quick-coach-scan" data-name="Arne Slot">Arne Slot</button>
        <button type="button" class="quick-chip" data-action="quick-coach-scan" data-name="Sebastian Hoeneß">Sebastian Hoeneß</button>
        <button type="button" class="quick-chip" data-action="quick-coach-scan" data-name="Vincent Kompany">Vincent Kompany</button>
        <button type="button" class="quick-chip" data-action="quick-coach-scan" data-name="Julian Nagelsmann">Julian Nagelsmann</button>
        <button type="button" class="quick-chip" data-action="quick-coach-scan" data-name="Xabi Alonso">Xabi Alonso</button>
      </div>

      ${
        coachDiscovery.scanning
          ? renderProgressTerminal({
              label: t(lang, 'overview.scanningLabel'),
              target: coachDiscovery.targetName,
              step: coachDiscovery.step,
              steps: scanSteps,
            })
          : ''
      }
    </section>

    <div class="section-header" style="margin-bottom:14px;">
      <div>
        <h2 class="section-title">${esc(t(lang, 'coaches.savedTitle'))} (${coaches.length})</h2>
        <p class="section-sub">${esc(t(lang, 'coaches.savedSub'))}</p>
      </div>
    </div>

    ${
      coaches.length
        ? `<div class="player-grid">${coaches.map((c) => renderCoachCard(c, lang)).join('')}</div>`
        : `
      <div class="panel panel-pad" style="padding:36px 22px;text-align:center;">
        <div class="mono-label" style="color:var(--accent-sky);margin-bottom:8px;">${esc(t(lang, 'coaches.emptyTitle'))}</div>
        <p style="font-size:13px;color:var(--text-secondary);max-width:460px;margin:0 auto 16px;">
          ${esc(t(lang, 'coaches.emptyDesc'))}
        </p>
        <button class="btn btn-primary" data-action="quick-coach-scan" data-name="Arne Slot">
          ${lang === 'de' ? 'Ersten Trainer analysieren: Arne Slot ↗' : 'Analyze First Coach: Arne Slot ↗'}
        </button>
      </div>
    `
    }
  `;
}

export function renderCoachDossier(state) {
  const { lang, coaches, selectedCoachId, coachUi } = state;
  const coach = coaches.find((c) => c.id === selectedCoachId) || coaches[0];
  if (!coach) return renderCoaches(state);

  const sb = coach.sourcesBreakdown || { youtube: 0, press: 0, pk: 0 };
  const srcTotal = (sb.youtube || 0) + (sb.press || 0) + (sb.pk || 0);
  const recent12m = sb.recent12m ?? (coach.evidence || []).filter((e) => e.within12m).length;
  const registry = coach.sourceRegistry || [];
  const dims = coach.dimensions || {};
  const { primary: cArch, secondary: cSecArch } = classifyCoachArchetype(coach);
  const coachPsych = analyzePsycholinguistics(coach);
  const coachB5 = computeCoachBigFive(coach, coachPsych);
  const coachGrades = computeCoachGrades(coach);

  // Deduplicate overlapping clips from the same YouTube video/article (max 2 cleanest quotes per base URL)
  const rawFiltered = (coach.evidence || []).filter((ev) => {
    if (coachUi.timeframe === '12m' && !ev.within12m) return false;
    if (coachUi.sourceFilter !== 'all' && ev.sourceType !== coachUi.sourceFilter) return false;
    if (coachUi.contextFilter !== 'all' && ev.context !== coachUi.contextFilter) return false;
    if (coachUi.dimFilter && !(ev.dimensions || []).includes(coachUi.dimFilter)) return false;
    return true;
  });
  // Prefer quotes with translation in active language & complete sentences when deduplicating per source
  const perBaseCount = new Map();
  const dedupRanked = [...rawFiltered].sort((a, b) => {
    const aHasTr = lang === 'de' ? (a.quoteTranslatedDe ? 1 : 0) : a.quoteTranslated ? 1 : 0;
    const bHasTr = lang === 'de' ? (b.quoteTranslatedDe ? 1 : 0) : b.quoteTranslated ? 1 : 0;
    return bHasTr - aHasTr || String(b.date || '').localeCompare(String(a.date || ''));
  });
  const filteredEvidence = dedupRanked.filter((ev) => {
    const base = String(ev.url || '').replace(/[?&]t=\d+s?/gi, '').trim() || ev.title || ev.id;
    const cnt = perBaseCount.get(base) || 0;
    if (cnt >= 2) return false;
    perBaseCount.set(base, cnt + 1);
    return true;
  });
  const visibleEvidence = coachUi.showAllQuotes ? filteredEvidence : filteredEvidence.slice(0, 6);

  return `
    <section class="dossier-header">
      <div class="dossier-header-top">
        <div class="dossier-identity">
          <div class="avatar-lg" style="border-color:${cArch.color}88">${esc(coach.initials)}</div>
          <div>
            <div class="dossier-name-row">
              <h1 class="dossier-name">${esc(coach.name)}</h1>
              <span class="type-code-pill" style="color:${cArch.color};border-color:${cArch.color}55;background:${cArch.color}16;font-size:10.5px;">
                <strong>${cArch.code}</strong> · ${esc(cArch.name[lang])}
              </span>
              <span class="pill">+ ${cSecArch.code} · ${esc(cSecArch.name[lang])}</span>
              <span class="pill pill-${esc(coach.riskLevel)}">
                ${esc(t(lang, `riskLevels.${coach.riskLevel}`))}
              </span>
            </div>
            <div class="player-meta" style="margin-top:4px;font-size:12px;">
              ${lang === 'de' ? 'Cheftrainer' : 'Head Coach'} · ${esc(coach.club)} · ${esc(coach.league)} · ${lang === 'de' ? 'Alter' : 'Age'} ${coach.age}
            </div>
          </div>
        </div>

        <div class="dossier-actions">
          <button class="btn" data-action="nav" data-view="coaches">
            ← ${esc(t(lang, 'nav.coaches'))}
          </button>
          <button class="btn ${coachUi.syncing ? '' : 'btn-emerald'}" data-action="sync-coach" data-name="${esc(coach.name)}" ${coachUi.syncing ? 'disabled' : ''}>
            <span class="${coachUi.syncing ? 'spin-icon' : ''}" style="display:inline-flex;">${ICONS.refresh}</span>
            <span>${esc(coachUi.syncing ? t(lang, 'dossier.syncing') : t(lang, 'dossier.syncBtn'))}</span>
          </button>
          <button class="btn btn-ghost" style="color:var(--text-muted);padding:7px 9px;" data-action="delete-coach" data-id="${esc(coach.id)}" title="${lang === 'de' ? 'Trainer löschen' : 'Delete coach'}">
            ${ICONS.trash}
          </button>
        </div>
      </div>

      <div class="dossier-meta-strip">
        <div class="meta-strip-left">
          <span class="pill pill-${esc(coach.freshness)}">
            ${esc(t(lang, `freshness.${coach.freshness}`))} · ${esc(coach.lastSyncedLabel[lang])}
          </span>
          <span class="pill">
            ${srcTotal} ${esc(t(lang, 'directory.sources'))}: ${sb.pk || 0} PK · ${sb.youtube || 0} YouTube · ${sb.press || 0} Press${recent12m ? ` · ${recent12m} <12M` : ''}
          </span>
          <span class="pill pill-sky">
            ${esc(t(lang, 'dossier.confidenceLabel'))}: ${esc(t(lang, `confidenceLevels.${coach.confidence}`))}
          </span>
        </div>

        <div class="timeframe-switch">
          <button class="timeframe-btn ${coachUi.timeframe === 'all' ? 'active' : ''}" data-action="coach-timeframe" data-val="all">
            ${esc(t(lang, 'dossier.timeframeAll'))}
          </button>
          <button class="timeframe-btn ${coachUi.timeframe === '12m' ? 'active' : ''}" data-action="coach-timeframe" data-val="12m">
            ${esc(t(lang, 'dossier.timeframe12m'))}
          </button>
        </div>
      </div>
    </section>

    ${
      coachUi.syncing
        ? renderProgressTerminal({
            label: lang === 'de' ? 'TRAINER-UPDATE LÄUFT' : 'UPDATING COACH PROFILE',
            target: coach.name,
            step: coachUi.syncStep || 0,
            steps:
              lang === 'de'
                ? [
                    'Vollständigen Namen, Verein & aktuelle Liga verifizieren',
                    'Neue Pressekonferenzen & Trainer-Interviews suchen',
                    'Führungsstil, Spielerschutz & Krisenverhalten bewerten',
                    'Trainer-Dossier und Datenbank aktualisieren',
                  ]
                : [
                    'Verifying official name, current club & season league',
                    'Searching latest press conferences & interviews',
                    'Evaluating leadership style, protection & crisis behavior',
                    'Updating coach dossier and database',
                  ],
          })
        : ''
    }

    <section class="verdict-grid">
      <div class="panel panel-pad">
        <div class="mono-label">${esc(t(lang, 'dossier.execSummary'))}</div>
        <p class="verdict-text">${esc(cleanProse(coach.executiveSummary[lang]))}</p>

        <div class="leadership-panel" style="margin-top:16px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div>
              <div class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'KABINEN-STABILITÄT' : 'ROOM STABILITY'}</div>
              <div style="display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap;">
                ${renderGradeBadge(scoreToGrade(coachGrades.stabilityScore), 'lg')}
                <span class="pill" style="color:${gradeColor(scoreToGrade(coachGrades.stabilityScore))};border-color:${gradeColor(scoreToGrade(coachGrades.stabilityScore))};background:transparent;">
                  ${esc(coachGrades.stabilityLabel[lang])}
                </span>
              </div>
            </div>
            <div>
              <div class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'FÜHRUNGS-KLARHEIT' : 'LEADERSHIP CLARITY'}</div>
              <div style="display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap;">
                ${renderGradeBadge(scoreToGrade(coachGrades.clarityScore), 'lg')}
                <span class="pill" style="color:${gradeColor(scoreToGrade(coachGrades.clarityScore))};border-color:${gradeColor(scoreToGrade(coachGrades.clarityScore))};background:transparent;">
                  ${esc(coachGrades.clarityLabel[lang])}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-subtle);">
          <div class="mono-label">${esc(t(lang, 'coaches.markersTitle'))}</div>
          <div class="marker-chips" style="margin-top:8px;">
            ${(coach.communicationMarkers?.[lang] || []).map((m) => `<span class="marker-chip">${esc(m)}</span>`).join('')}
          </div>
        </div>

        <div class="type-compat-strip">
          <div class="type-compat-item">
            <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'IDEALE SPIELERTYPEN' : 'IDEAL PLAYER TYPES'}</span>
            <div class="type-compat-tags">
              ${cArch.idealPlayers
                .map((pCode) => {
                  const pa = PLAYER_ARCHETYPES[pCode];
                  return `<span class="type-mini" style="border-color:${pa.color}55;color:${pa.color};"><strong>${pa.code}</strong> ${esc(pa.name[lang])}</span>`;
                })
                .join('')}
            </div>
          </div>
          ${
            cArch.frictionPlayers.length
              ? `
            <div class="type-compat-item">
              <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'MÖGLICHE REIBUNG' : 'FRICTION TYPES'}</span>
              <div class="type-compat-tags">
                ${cArch.frictionPlayers
                  .map((pCode) => {
                    const pa = PLAYER_ARCHETYPES[pCode];
                    return `<span class="type-mini" style="border-color:var(--accent-coral-border);color:var(--accent-coral);"><strong>${pa.code}</strong> ${esc(pa.name[lang])}</span>`;
                  })
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
        </div>
      </div>

      <div class="flags-stack">
        <div class="flag-card green">
          <div class="mono-label" style="color:var(--accent-emerald)">${esc(t(lang, 'coaches.idealFitTitle'))}</div>
          <ul class="flag-list">
            ${(coach.idealPlayerProfile?.[lang] || []).map((f) => `<li>${esc(cleanProse(f))}</li>`).join('')}
          </ul>
        </div>
        <div class="flag-card red">
          <div class="mono-label" style="color:var(--accent-coral)">${esc(t(lang, 'coaches.frictionTitle'))}</div>
          <ul class="flag-list">
            ${(coach.frictionTriggers?.[lang] || []).map((f) => `<li>${esc(cleanProse(f))}</li>`).join('')}
          </ul>
        </div>
      </div>
    </section>

    <section class="analytics-grid">
      <div class="panel panel-pad">
        <div class="section-header" style="margin-bottom:4px;">
          <div>
            <h2 class="section-title">${esc(t(lang, 'coaches.dimsTitle'))}</h2>
            <p class="section-sub">${esc(t(lang, 'coaches.dimsHint'))}</p>
          </div>
          ${
            coachUi.dimFilter
              ? `<button class="btn" style="padding:4px 8px;font-size:11px;" data-action="coach-filter-dim" data-dim="">${esc(t(lang, 'dossier.clearTraitFilter'))}</button>`
              : ''
          }
        </div>
        <div class="trait-bar-list">
          ${COACH_DIM_META.map((d) => {
            const val = dims[d.key] ?? 0;
            const isSel = coachUi.dimFilter === d.key;
            return `
              <button class="trait-bar-item ${isSel ? 'selected' : ''}" data-action="coach-filter-dim" data-dim="${d.key}">
                <div class="trait-bar-head">
                  <span class="trait-bar-name">
                    <span class="trait-square" style="background:${d.color}"></span>
                    <span>${esc(t(lang, `coachDims.${d.key}`))}</span>
                  </span>
                  <span class="trait-bar-score" style="color:${d.color}">${val}</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${val}%;background:${d.color}"></div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="panel panel-pad">
        <div class="section-header" style="margin-bottom:8px;">
          <div>
            <h2 class="section-title">
              ${
                (coachUi.profileTab || 'ocean') === 'ocean'
                  ? (lang === 'de' ? 'Big-Five Führungsprofil (OCEAN)' : 'Big-Five Leadership Profile (OCEAN)')
                  : esc(t(lang, 'coaches.radarTitle'))
              }
            </h2>
            <p class="section-sub">
              ${
                (coachUi.profileTab || 'ocean') === 'ocean'
                  ? (lang === 'de' ? 'Kontinuierliche Führungsdimensionen für Kader- & Transfer-Chemie' : 'Continuous leadership traits driving Club & Transfer Chemistry')
                  : (lang === 'de' ? 'Visuelle Übersicht aller 6 Coaching-Dimensionen' : 'Visual overview across all 6 coaching dimensions')
              }
            </p>
          </div>
          <div class="syn-tab-switch">
            <button class="syn-tab-btn ${(coachUi.profileTab || 'ocean') === 'ocean' ? 'active' : ''}" style="padding:4px 9px;font-size:11px;" data-action="coach-profile-tab" data-tab="ocean">
              OCEAN
            </button>
            <button class="syn-tab-btn ${coachUi.profileTab === 'radar' ? 'active' : ''}" style="padding:4px 9px;font-size:11px;" data-action="coach-profile-tab" data-tab="radar">
              Radar
            </button>
          </div>
        </div>
        ${
          (coachUi.profileTab || 'ocean') === 'ocean'
            ? `
          <div class="bigfive-compact-list">
            ${BIG_FIVE_META.map((dim) => {
              const val = coachB5[dim.key];
              return `
                <div class="bigfive-compact-row">
                  <div class="bigfive-compact-head">
                    <span class="bigfive-compact-left">
                      <span class="bigfive-code" style="color:${dim.color};border-color:${dim.color}44;">${dim.short}</span>
                      <span>${esc(dim.name[lang])}</span>
                    </span>
                    <span class="mono-label" style="color:${dim.color};font-size:12px;">${val}</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width:${val}%;background:${dim.color}"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        `
            : `<div class="radar-wrap">${renderCoachRadarSvg(coach, lang)}</div>`
        }
      </div>
    </section>

    <section class="panel panel-pad" style="margin-bottom:18px;">
      <h2 class="section-title">${esc(t(lang, 'coaches.contextTitle'))}</h2>
      <p class="section-sub">${esc(t(lang, 'coaches.contextSub'))}</p>
      ${renderContextBars(coach.contextBehavior || { win: { composure: 80, intensity: 50 }, loss: { composure: 65, intensity: 65 }, pressure: { composure: 70, intensity: 60 } }, lang)}
      <div class="liwc-inline-bar">
        <span>SCRIPT-BREAK: ${coachPsych.scriptBreakScore} · LIWC: ${coachPsych.negationRate}% NEG · ${coachPsych.absoluteRate}% ABS</span>
        <span style="color:var(--text-muted);">${lang === 'de' ? `Floskeln: ${coachPsych.clicheRate}% · Niederlagen-Belege: ${coachPsych.lossQuotes}` : `Clichés: ${coachPsych.clicheRate}% · Defeat quotes: ${coachPsych.lossQuotes}`}</span>
      </div>
    </section>

    <section class="panel panel-pad incident-section">
      <div class="section-header" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">${esc(t(lang, 'dossier.incidentTitle'))}</h2>
          <p class="section-sub">${esc(t(lang, 'dossier.incidentSub'))}</p>
        </div>
        <span class="pill pill-${esc(coach.riskLevel)}">${esc(t(lang, 'dossier.riskLabel'))}: ${esc(t(lang, `riskLevels.${coach.riskLevel}`))}</span>
      </div>
      ${
        (coach.incidents || []).length
          ? `
        <div class="incident-list">
          ${coach.incidents
            .map(
              (inc) => `
            <div class="incident-item">
              <div class="incident-date">${esc(inc.date || '—')}</div>
              <div>
                <div class="incident-title">
                  <span>${esc(inc.title[lang])}</span>
                  <span class="pill pill-${esc(inc.severity)}">${esc(inc.severity.toUpperCase())}</span>
                </div>
                <p class="incident-desc">${esc(cleanProse(inc.summary[lang]))}</p>
              </div>
              <a class="btn" style="padding:5px 10px;font-size:11px;" href="${esc(inc.url)}" target="_blank" rel="noopener noreferrer">
                ${esc(inc.sourceLabel)} ↗
              </a>
            </div>
          `
            )
            .join('')}
        </div>
      `
          : `<p style="margin-top:12px;font-size:13px;color:var(--accent-emerald);">✓ ${esc(t(lang, 'dossier.noIncidents'))}</p>`
      }
    </section>

    <section class="panel panel-pad" id="coach-evidence-locker">
      <div class="section-header" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">${esc(t(lang, 'dossier.evidenceTitle'))} (${filteredEvidence.length})</h2>
          <p class="section-sub">${esc(t(lang, 'dossier.evidenceSub'))}</p>
        </div>
      </div>

      <div class="evidence-toolbar">
        <div class="filter-tags" style="margin-top:0;">
          ${[
            ['all', t(lang, 'dossier.filterAllSources')],
            ['pk', t(lang, 'dossier.filterPk')],
            ['youtube', t(lang, 'dossier.filterYoutube')],
            ['press', t(lang, 'dossier.filterPress')],
          ]
            .map(
              ([val, lbl]) => `
            <button class="filter-tag ${coachUi.sourceFilter === val ? 'active' : ''}" data-action="coach-filter-source" data-val="${val}">
              ${esc(lbl)}
            </button>
          `
            )
            .join('')}
        </div>

        <div class="filter-tags" style="margin-top:0;">
          ${[
            ['all', lang === 'de' ? 'Alle Kontexte' : 'All Contexts'],
            ['win', lang === 'de' ? 'Sieg' : 'Win'],
            ['loss', lang === 'de' ? 'Niederlage' : 'Loss'],
            ['pressure', lang === 'de' ? 'Druck / Kritik' : 'Pressure'],
          ]
            .map(
              ([val, lbl]) => `
            <button class="filter-tag ${coachUi.contextFilter === val ? 'active' : ''}" data-action="coach-filter-context" data-val="${val}">
              ${esc(lbl)}
            </button>
          `
            )
            .join('')}
        </div>

        ${
          coachUi.dimFilter
            ? `<span class="pill pill-canary">FILTER: ${esc(t(lang, `coachDims.${coachUi.dimFilter}`))} <button style="margin-left:4px;color:inherit;" data-action="coach-filter-dim" data-dim="">✕</button></span>`
            : ''
        }
      </div>

      <div class="evidence-list">
        ${
          visibleEvidence.length
            ? visibleEvidence
                .map((ev) => {
                  const ctxColor = ev.context === 'win' ? 'low' : ev.context === 'loss' ? 'high' : 'moderate';
                  const ctxLabelMap = {
                    en: { win: 'WIN', loss: 'LOSS', pressure: 'PRESSURE' },
                    de: { win: 'SIEG', loss: 'NIEDERLAGE', pressure: 'DRUCK' },
                  };
                  const ctxLabel = (ctxLabelMap[lang] || ctxLabelMap.en)[ev.context] || ev.context.toUpperCase();
                  const tsLabel = lang === 'de' && ev.timestamp === 'ARTICLE' ? 'ARTIKEL' : ev.timestamp;
                  const mainQuote =
                    lang === 'de'
                      ? ev.quoteTranslatedDe || ev.quoteOriginal
                      : ev.quoteTranslated || ev.quoteOriginal;
                  const altQuote =
                    mainQuote && ev.quoteOriginal && mainQuote.trim() !== ev.quoteOriginal.trim()
                      ? ev.quoteOriginal
                      : null;
                  return `
                <article class="evidence-card">
                  <div class="evidence-head">
                    <div class="evidence-source-meta">
                      <span class="pill ${ev.sourceType === 'youtube' ? 'pill-high' : ev.sourceType === 'pk' ? 'pill-sky' : ''}">
                        ${esc(ev.sourceType.toUpperCase())} · ${esc(tsLabel)}
                      </span>
                      <strong style="font-size:13px;">${esc(ev.outlet)}</strong>
                      <span style="font-size:12px;color:var(--text-muted)">${esc(ev.title)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="pill pill-${ctxColor}">${esc(ctxLabel)}</span>
                      <span class="mono-label">${esc(ev.date || '—')}</span>
                    </div>
                  </div>
                  <blockquote class="evidence-quote">${esc(mainQuote)}</blockquote>
                  ${altQuote ? `<div class="evidence-quote-alt">${esc(t(lang, 'dossier.showOriginal'))}: ${esc(altQuote)}</div>` : ''}
                  <div class="evidence-footer">
                    <div style="display:flex;flex-direction:column;gap:6px;">
                      <div class="evidence-signal">↳ ${esc(cleanProse(ev.signalNote[lang]))}</div>
                      <div style="display:flex;flex-wrap:wrap;gap:5px;">
                        ${(ev.dimensions || [])
                          .map((dk) => {
                            const meta = COACH_DIM_META.find((m) => m.key === dk);
                            return `<span class="trait-micro"><span class="trait-square" style="background:${meta?.color || '#fff'}"></span><span>${esc(t(lang, `coachDims.${dk}`))}</span></span>`;
                          })
                          .join('')}
                      </div>
                    </div>
                    <a class="btn" style="padding:5px 10px;font-size:11.5px;" href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer">
                      ${esc(t(lang, 'dossier.openSource'))} ↗
                    </a>
                  </div>
                </article>
              `;
                })
                .join('')
            : `<p style="color:var(--text-muted);font-size:13px;padding:12px 0;">${lang === 'de' ? 'Keine Belege für diesen Filter.' : 'No evidence entries match the active filters.'}</p>`
        }
      </div>

      ${
        filteredEvidence.length > 6
          ? `
        <div style="margin-top:14px;text-align:center;">
          <button class="btn" data-action="coach-toggle-quotes">
            ${
              coachUi.showAllQuotes
                ? (lang === 'de' ? 'Weniger Zitate anzeigen ↑' : 'Show fewer quotes ↑')
                : (lang === 'de' ? `Alle ${filteredEvidence.length} Schlüsselzitate anzeigen ↓` : `Show all ${filteredEvidence.length} key quotes ↓`)
            }
          </button>
        </div>
      `
          : ''
      }
    </section>

    ${
      registry.length
        ? `
      <section class="panel" style="margin-top:16px;overflow:hidden;">
        <button class="registry-toggle" data-action="coach-toggle-registry">
          <span style="display:flex;align-items:center;gap:10px;">
            <span class="mono-label" style="color:var(--accent-emerald)">${coachUi.showRegistry ? '▾' : '▸'}</span>
            <span class="mono-label" style="color:var(--text-primary)">
              ${lang === 'de' ? 'ALLE GEPRÜFTEN QUELLEN' : 'ALL VERIFIED SOURCES'} (${registry.length}${recent12m ? ` · ${recent12m} <12M` : ''})
            </span>
          </span>
          <span class="mono-label">${coachUi.showRegistry ? (lang === 'de' ? 'EINKLAPPEN' : 'COLLAPSE') : (lang === 'de' ? 'ALLE PRÜFEN' : 'INSPECT ALL')}</span>
        </button>
        ${
          coachUi.showRegistry
            ? `
          <div class="registry-list">
            ${registry
              .map(
                (r) => `
              <div class="registry-row">
                <span class="mono-label" style="min-width:78px;">${esc(r.date || '—')}</span>
                <span class="pill ${r.sourceType === 'youtube' ? 'pill-high' : r.sourceType === 'pk' ? 'pill-sky' : ''}" style="min-width:68px;justify-content:center;">${esc((r.sourceType || 'press').toUpperCase())}</span>
                <span class="pill ${r.tier === 'primary' ? 'pill-fresh' : ''}" style="min-width:68px;justify-content:center;">${esc((r.tier || 'standard').toUpperCase())}</span>
                <span class="registry-outlet">${esc(r.outlet || 'Media')}</span>
                <span class="registry-title">${esc(r.title || r.url)}</span>
                <a class="btn btn-ghost" style="padding:3px 8px;font-size:11px;" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">↗</a>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
      </section>
    `
        : ''
    }
  `;
}

function chemTierColor(tier) {
  if (tier === 'strong') return 'var(--accent-emerald)';
  if (tier === 'viable') return 'var(--accent-sky)';
  if (tier === 'conditional') return 'var(--accent-amber)';
  return 'var(--accent-coral)';
}

function pairStatusColor(status) {
  if (status === 'harmony') return 'var(--accent-emerald)';
  if (status === 'complementary') return 'var(--accent-sky)';
  if (status === 'tension') return 'var(--accent-amber)';
  return 'var(--accent-coral)';
}

function stressRatingClass(rating) {
  if (rating === 'stable') return 'pill-low';
  if (rating === 'critical') return 'pill-high';
  return 'pill-moderate';
}

function renderGradeBadge(grade, size = 'md') {
  const col = gradeColor(grade);
  return `<span class="syn-grade syn-grade-${size}" style="color:${col};border-color:${col}55;background:${col}14;">${esc(grade)}</span>`;
}

export function renderClubs(state) {
  const { lang, players, coaches, chemistryUi, picker } = state;
  const leagues = extractLeaguesFromData(players, coaches);
  const allRankings = computeLeagueSynergyRankings(players, coaches, lang, 'all');
  const rawFilter = chemistryUi.leagueFilter || (leagues[0]?.id || 'all');
  const leagueFilter =
    rawFilter === 'all' || leagues.some((l) => l.id === rawFilter)
      ? rawFilter
      : leagues[0]?.id || 'all';
  const rankings =
    leagueFilter === 'all'
      ? allRankings
      : computeLeagueSynergyRankings(players, coaches, lang, leagueFilter);

  if (!allRankings.length) {
    return `
      <div class="section-header" style="margin-bottom:18px;">
        <div>
          <h1 class="section-title" style="font-size:22px;">${esc(t(lang, 'nav.clubs'))}</h1>
          <p class="section-sub">${lang === 'de' ? 'Kabinen-Synergie und Trainer-Passung im Liga-Vergleich' : 'Locker-room synergy and coach alignment ranked across the league'}</p>
        </div>
      </div>
      <div class="panel panel-pad" style="text-align:center;padding:48px 24px;">
        <div class="mono-label" style="margin-bottom:8px;">${lang === 'de' ? 'NOCH KEINE KLUBS VERFÜGBAR' : 'NO CLUBS AVAILABLE YET'}</div>
        <p style="font-size:13px;color:var(--text-secondary);max-width:460px;margin:0 auto;">
          ${
            lang === 'de'
              ? 'Sobald mindestens 3 Spieler eines Vereins gespeichert sind, erscheint der Klub automatisch im Liga-Ranking.'
              : 'Once at least 3 players of a club are stored, the club appears automatically in the League Ranking.'
          }
        </p>
      </div>
    `;
  }

  const selected =
    rankings.find((r) => r.clubId === chemistryUi.inspectClubId) ||
    rankings.find((r) => r.clubId === chemistryUi.clubId) ||
    rankings[0];

  const clusterMeta = {
    core: { dot: 'var(--accent-emerald)', label: lang === 'de' ? 'Kern' : 'Core' },
    bridge: { dot: 'var(--accent-sky)', label: lang === 'de' ? 'Balance' : 'Bridge' },
    wildcard: { dot: 'var(--accent-coral)', label: 'Wildcard' },
  };

  const leaguePickerItems = [
    ...leagues.map((lg) => ({
      id: lg.id,
      title: lg.name,
      subtitle: `${lg.clubCount} ${lang === 'de' ? 'Klubs' : 'clubs'} · ${lg.playerCount} ${lang === 'de' ? 'Spieler' : 'players'}`,
      badge: `${lg.clubCount}`,
      initials: lg.name.slice(0, 2).toUpperCase(),
      searchText: `${lg.name} ${lg.id}`,
    })),
    {
      id: 'all',
      title: lang === 'de' ? 'Alle Ligen kombiniert' : 'All Leagues Combined',
      subtitle: `${allRankings.length} ${lang === 'de' ? 'Klubs insgesamt' : 'clubs total'}`,
      badge: `${allRankings.length}`,
      initials: 'AL',
      searchText: 'alle all ligen leagues',
    },
  ];

  const clubJumpItems = rankings.map((r) => ({
    id: r.clubId,
    title: r.clubName,
    subtitle: `${r.coach ? r.coach.name : '—'} · ${lang === 'de' ? `Platz ${r.rank}` : `Rank #${r.rank}`}`,
    badge: r.overallGrade,
    initials: r.clubName.slice(0, 2).toUpperCase(),
    searchText: `${r.clubName} ${r.league} ${r.coach?.name || ''}`,
  }));

  return `
    <div class="section-header" style="margin-bottom:14px;">
      <div>
        <h1 class="section-title" style="font-size:22px;">${esc(t(lang, 'nav.clubs'))}</h1>
        <p class="section-sub">
          ${
            lang === 'de'
              ? 'Kabinen-Synergie, Trainer-Passung und Big-Five-Stabilität im direkten Liga-Vergleich'
              : 'Locker-room synergy, coach alignment, and Big-Five stability ranked across the league'
          }
        </p>
      </div>
    </div>

    <section class="clubs-toolbar panel">
      <div class="clubs-toolbar-col">
        <div class="mono-label" style="color:var(--text-muted);margin-bottom:6px;">${lang === 'de' ? 'LIGA WÄHLEN' : 'SELECT LEAGUE'}</div>
        ${renderSearchPicker({
          pickerId: 'clubs-league',
          items: leaguePickerItems,
          selectedId: leagueFilter,
          placeholder: lang === 'de' ? 'Liga suchen...' : 'Search league...',
          searchPlaceholder: lang === 'de' ? 'Liga filtern (z. B. Bundesliga, Premier League)...' : 'Filter league (e.g. Bundesliga, Premier League)...',
          emptyLabel: lang === 'de' ? 'Keine Liga gefunden' : 'No matching league',
          pickerState: picker,
          accentColor: 'var(--accent-sky)',
        })}
      </div>
      <div class="clubs-toolbar-col">
        <div class="mono-label" style="color:var(--text-muted);margin-bottom:6px;">${lang === 'de' ? 'KLUB DIREKT ÖFFNEN' : 'JUMP TO CLUB'}</div>
        ${renderSearchPicker({
          pickerId: 'clubs-jump',
          items: clubJumpItems,
          selectedId: selected.clubId,
          placeholder: lang === 'de' ? 'Verein suchen...' : 'Search club...',
          searchPlaceholder: lang === 'de' ? 'Verein oder Trainer suchen...' : 'Search club or coach...',
          emptyLabel: lang === 'de' ? 'Kein Verein gefunden' : 'No matching club',
          pickerState: picker,
          accentColor: 'var(--accent-emerald)',
        })}
      </div>
    </section>

    <section class="room-card panel" id="club-room-card" style="margin-top:16px;">
      <div class="room-card-head">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="mono-label" style="color:var(--text-muted);">${esc(selected.league.toUpperCase() || 'CLUB')}</span>
            <span class="pill" style="font-size:10px;">
              ${lang === 'de' ? `PLATZ ${selected.rank} VON ${selected.totalRanked}` : `RANK ${selected.rank} OF ${selected.totalRanked}`}
            </span>
          </div>
          <h2 class="room-card-title">${esc(selected.clubName)}</h2>
        </div>
        <div class="room-card-verdict-wrap">
          <div class="room-card-headline">${esc(selected.headline)}</div>
          ${renderGradeBadge(selected.overallGrade, 'lg')}
        </div>
      </div>

      <div class="room-card-body">
        <div class="room-roster-col">
          <div class="room-col-head">
            <span class="mono-label">${lang === 'de' ? 'KABINEN-KERN' : 'WHO IS IN THE ROOM'} (${selected.playerCount})</span>
            <div class="room-legend">
              <span><i class="cluster-dot" style="background:var(--accent-emerald)"></i>${lang === 'de' ? 'Kern' : 'Core'} (${selected.counts.core})</span>
              <span><i class="cluster-dot" style="background:var(--accent-sky)"></i>${lang === 'de' ? 'Balance' : 'Bridge'} (${selected.counts.bridge})</span>
              <span><i class="cluster-dot" style="background:var(--accent-coral)"></i>Wildcard (${selected.counts.wildcard})</span>
            </div>
          </div>

          ${
            selected.coach
              ? `
            <div class="room-coach-row" data-action="open-coach" data-id="${esc(selected.coach.id)}">
              <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                <span class="room-pos-tag" style="color:var(--accent-sky);border-color:var(--accent-sky-border);">HC</span>
                <strong style="font-size:13px;">${esc(selected.coach.name)}</strong>
                ${
                  selected.coachArchetype
                    ? `<span class="mono-label" style="font-size:10px;color:${selected.coachArchetype.color};">${selected.coachArchetype.code}</span>`
                    : ''
                }
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <span class="mono-label" style="font-size:10px;color:var(--text-muted);">${lang === 'de' ? 'TRAINER' : 'COACH'}</span>
                ${renderGradeBadge(selected.coachGrade, 'sm')}
              </div>
            </div>
          `
              : ''
          }

          <div class="room-player-list">
            ${selected.players
              .map((node) => {
                const cm = clusterMeta[node.cluster];
                return `
                <button class="room-player-row" data-action="open-player" data-id="${esc(node.id)}">
                  <div class="room-player-left">
                    <span class="cluster-dot" style="background:${cm.dot}" title="${cm.label}"></span>
                    <span class="room-pos-tag">${esc(node.position)}</span>
                    <span class="room-player-name">${esc(node.name)}</span>
                    <span class="mono-label" style="font-size:10px;color:${node.archetype.color};">${node.archetype.code}</span>
                  </div>
                  <div class="room-player-right">
                    <span class="mono-label" style="font-size:10px;color:var(--text-muted);">${lang === 'de' ? 'Trainer' : 'Coach'} ${esc(node.coachGrade)}</span>
                    ${renderGradeBadge(node.roomGrade, 'sm')}
                  </div>
                </button>
              `;
              })
              .join('')}
          </div>
        </div>

        <div class="room-metrics-col">
          <div class="room-grade-grid">
            <div class="room-grade-row">
              <span class="mono-label">${lang === 'de' ? 'GESAMT-SYNERGIE' : 'OVERALL SYNERGY'}</span>
              <div class="room-grade-val">
                ${renderGradeBadge(selected.overallGrade, 'md')}
                <span class="mono-label" style="color:var(--text-secondary);">${lang === 'de' ? `${selected.rank}. von ${selected.totalRanked}` : `#${selected.rank} of ${selected.totalRanked}`}</span>
              </div>
            </div>
            <div class="room-grade-row">
              <span class="mono-label">${lang === 'de' ? 'STAMM-ACHSE' : 'CORE UNIT'}</span>
              <div class="room-grade-val">${renderGradeBadge(selected.coreGrade, 'sm')}</div>
            </div>
            <div class="room-grade-row">
              <span class="mono-label">${lang === 'de' ? 'TRAINER-PASSUNG' : 'COACH ALIGNMENT'}</span>
              <div class="room-grade-val">${renderGradeBadge(selected.coachGrade, 'sm')}</div>
            </div>
            <div class="room-grade-row">
              <span class="mono-label">${lang === 'de' ? 'KRISEN-STABILITÄT' : 'CRISIS FLOOR'}</span>
              <div class="room-grade-val">${renderGradeBadge(selected.stabilityGrade, 'sm')}</div>
            </div>
          </div>

          <div class="room-diagnosis">
            <div class="mono-label" style="margin-bottom:4px;color:var(--text-muted);">${lang === 'de' ? 'KABINEN-DIAGNOSE' : 'ROOM DIAGNOSIS'}</div>
            <p>${esc(selected.gapDiagnosis)}</p>
          </div>

          <button class="btn btn-primary" style="width:100%;height:38px;" data-action="chem-simulate-club" data-club="${esc(selected.clubId)}">
            ${lang === 'de' ? `Transfer für ${esc(selected.clubName)} testen →` : `Test Transfer for ${esc(selected.clubName)} →`}
          </button>
        </div>
      </div>
    </section>

    <section class="panel" style="margin-top:16px;overflow:hidden;">
      <div class="syn-table-wrap">
        <table class="syn-table">
          <thead>
            <tr>
              <th style="width:44px;">#</th>
              <th>${lang === 'de' ? 'VEREIN & TRAINER' : 'CLUB & COACH'}</th>
              <th>OVERALL</th>
              <th>${lang === 'de' ? 'ACHSE' : 'CORE'}</th>
              <th>${lang === 'de' ? 'TRAINER' : 'COACH'}</th>
              <th>${lang === 'de' ? 'KRISEN-BODEN' : 'FLOOR'}</th>
              <th>${lang === 'de' ? 'RAUM-MIX' : 'ROOM MIX'}</th>
              <th style="text-align:right;"></th>
            </tr>
          </thead>
          <tbody>
            ${rankings
              .map((r) => {
                const isSel = r.clubId === selected.clubId;
                return `
                <tr class="syn-row ${isSel ? 'selected' : ''}" data-action="chem-inspect-club" data-club="${esc(r.clubId)}">
                  <td class="mono-label" style="color:${r.rank <= 4 ? 'var(--accent-emerald)' : r.rank >= rankings.length - 2 ? 'var(--accent-coral)' : 'var(--text-muted)'};">${r.rank}</td>
                  <td>
                    <div style="font-weight:600;color:var(--text-primary);font-size:13px;">${esc(r.clubName)}</div>
                    <div style="font-size:11px;color:var(--text-muted);">${r.coach ? esc(r.coach.name) : '—'} · ${r.playerCount} ${lang === 'de' ? 'Spieler' : 'players'}</div>
                  </td>
                  <td>${renderGradeBadge(r.overallGrade, 'sm')}</td>
                  <td>${renderGradeBadge(r.coreGrade, 'sm')}</td>
                  <td>${renderGradeBadge(r.coachGrade, 'sm')}</td>
                  <td>${renderGradeBadge(r.stabilityGrade, 'sm')}</td>
                  <td>
                    <div class="room-legend" style="gap:10px;">
                      <span><i class="cluster-dot" style="background:var(--accent-emerald)"></i>${r.counts.core}</span>
                      <span><i class="cluster-dot" style="background:var(--accent-sky)"></i>${r.counts.bridge}</span>
                      <span><i class="cluster-dot" style="background:var(--accent-coral)"></i>${r.counts.wildcard}</span>
                    </div>
                  </td>
                  <td style="text-align:right;">
                    <button class="btn" style="padding:4px 9px;font-size:11px;" data-action="chem-simulate-club" data-club="${esc(r.clubId)}">
                      ${lang === 'de' ? 'Transfer testen' : 'Test transfer'}
                    </button>
                  </td>
                </tr>
              `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

export function renderChemistry(state) {
  const { lang, players, coaches, chemistryUi, picker } = state;

  if (!players.length) {
    return `
      <div class="panel panel-pad" style="text-align:center;padding:48px 24px;">
        <div class="mono-label" style="color:var(--accent-emerald);margin-bottom:8px;">${esc(t(lang, 'chemistry.emptyPlayersTitle'))}</div>
        <p style="font-size:13.5px;color:var(--text-secondary);max-width:460px;margin:0 auto 18px;">
          ${esc(t(lang, 'chemistry.emptyPlayersDesc'))}
        </p>
        <button class="btn btn-primary" data-action="nav" data-view="overview">
          ${lang === 'de' ? 'Zur Spielersuche ↗' : 'Go to Player Search ↗'}
        </button>
      </div>
    `;
  }

  const candidate = players.find((p) => p.id === chemistryUi.candidateId) || players[0];
  const coach = (coaches || []).find((c) => c.id === chemistryUi.coachId) || null;
  const {
    clubs,
    activeClub,
    clubRoster,
    activeSquad: selectedSquad,
    isClubMode,
  } = resolveChemistryClubAndSquad(players, coaches, chemistryUi, candidate);
  const excludedSet = new Set(chemistryUi.excludedSquadIds || []);
  const availableTeammates = players.filter((p) => p.id !== candidate.id);
  const unselectedTeammates = availableTeammates.filter((p) => !chemistryUi.squadIds.includes(p.id));

  // Match the club's own league table dynamically (Bundesliga, 2. Bundesliga, Premier League, etc.)
  const clubLeagueFilter = activeClub?.league ? normalizeLeagueKey(activeClub.league) : 'all';
  const leagueRankings = computeLeagueSynergyRankings(
    players,
    coaches,
    lang,
    clubLeagueFilter
  );

  // ONE single unified Big-Five synergy calculation for the entire page (100% consistent grades A+..D)
  const impact = simulateTransferImpact(
    isClubMode ? activeClub : null,
    leagueRankings,
    candidate,
    chemistryUi.excludedSquadIds,
    coach,
    lang,
    chemistryUi.mediaPressure,
    selectedSquad
  );

  const candArch = classifyPlayerArchetype(candidate);
  const candRisk = classifyRiskNuance(candidate);
  const brief =
    chemistryUi.brief &&
    chemistryUi.brief.candidateId === candidate.id &&
    (chemistryUi.brief.coachId || '') === (coach?.id || '') &&
    chemistryUi.brief.mediaPressure === chemistryUi.mediaPressure &&
    chemistryUi.brief.targetRole === chemistryUi.targetRole
      ? chemistryUi.brief
      : null;

  const clubItems = [
    ...clubs.map((cl) => ({
      id: cl.id,
      title: cl.name,
      subtitle: `${cl.coach ? cl.coach.name : (lang === 'de' ? 'Kein Trainer in DB' : 'No coach in DB')} · ${cl.players.length} ${lang === 'de' ? 'Spieler' : 'players'}`,
      badge: cl.league ? cl.league.slice(0, 14).toUpperCase() : 'CLUB',
      initials: cl.name.slice(0, 2).toUpperCase(),
      searchText: `${cl.name} ${cl.league} ${cl.coach?.name || ''}`,
    })),
    {
      id: '',
      title: t(lang, 'chemistry.customClub'),
      subtitle: lang === 'de' ? 'Trainer & Spieler frei kombinieren' : 'Freely combine coach & players',
      badge: 'CUSTOM',
      searchText: 'custom frei simulation',
    },
  ];

  const candidateItems = players.map((p) => {
    const pa = classifyPlayerArchetype(p).primary;
    return {
      id: p.id,
      title: p.name,
      subtitle: `${p.club} · ${pa.name[lang]}`,
      badge: `${pa.code} · ${p.position}`,
      initials: p.initials,
      dotClass: p.riskLevel,
      searchText: `${p.name} ${p.club} ${p.position} ${pa.code} ${pa.name.en} ${pa.name.de}`,
    };
  });

  const coachItems = [
    {
      id: '',
      title: t(lang, 'chemistry.noCoach'),
      subtitle: lang === 'de' ? 'Ohne spezifisches Trainer-Profil' : 'Evaluate without a specific coach',
      searchText: 'none kein trainer',
    },
    ...(coaches || []).map((c) => {
      const ca = classifyCoachArchetype(c).primary;
      return {
        id: c.id,
        title: c.name,
        subtitle: `${c.club} · ${ca.name[lang]}`,
        badge: ca.code,
        initials: c.initials,
        dotClass: c.riskLevel,
        searchText: `${c.name} ${c.club} ${c.league} ${ca.code} ${ca.name.en} ${ca.name.de}`,
      };
    }),
  ];

  const squadAddItems = unselectedTeammates.map((p) => {
    const pa = classifyPlayerArchetype(p).primary;
    return {
      id: p.id,
      title: p.name,
      subtitle: `${p.club} · ${pa.name[lang]}`,
      badge: `${pa.code} · ${p.position}`,
      initials: p.initials,
      dotClass: p.riskLevel,
      searchText: `${p.name} ${p.club} ${p.position} ${pa.code} ${pa.name.en} ${pa.name.de}`,
    };
  });

  return `
    <div class="section-header" style="margin-bottom:16px;">
      <div>
        <h1 class="section-title" style="font-size:22px;">${esc(t(lang, 'nav.chemistry'))}</h1>
        <p class="section-sub">
          ${
            lang === 'de'
              ? 'Prüfe, wie ein Neuzugang Kabine, Trainer-Passung und Liga-Synergie verändert'
              : 'Simulate how a signing shifts locker-room chemistry, coach alignment, and league rank'
          }
        </p>
      </div>
      <button class="btn" data-action="nav" data-view="clubs">
        ${ICONS.clubs}
        <span>${lang === 'de' ? 'Liga-Ranking ansehen' : 'View League Ranking'}</span>
      </button>
    </div>

    <section class="chem-config-panel panel">
      <div class="chem-config-grid">
        <div class="chem-config-col">
          <div class="mono-label" style="color:var(--text-muted);margin-bottom:8px;">${esc(t(lang, 'chemistry.candidateLabel'))}</div>
          ${renderSearchPicker({
            pickerId: 'chem-candidate',
            items: candidateItems,
            selectedId: candidate.id,
            placeholder: lang === 'de' ? 'Kandidat suchen...' : 'Search candidate...',
            searchPlaceholder: lang === 'de' ? 'Spieler, Verein oder Position...' : 'Player, club, or position...',
            emptyLabel: lang === 'de' ? 'Kein Spieler gefunden' : 'No matching player',
            pickerState: picker,
            accentColor: 'var(--accent-canary)',
          })}
          <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;">
            <span class="type-code-pill" style="color:${candArch.primary.color};border-color:${candArch.primary.color}55;background:${candArch.primary.color}14;">
              <strong>${candArch.primary.code}</strong> · ${esc(candArch.primary.name[lang])}
            </span>
            <span class="pill ${candRisk.pillClass}">${esc(candRisk.label[lang])}</span>
          </div>
        </div>

        <div class="chem-config-col">
          <div class="mono-label" style="color:var(--text-muted);margin-bottom:8px;">${esc(t(lang, 'chemistry.clubLabel'))}</div>
          ${renderSearchPicker({
            pickerId: 'chem-club',
            items: clubItems,
            selectedId: chemistryUi.clubId || '',
            placeholder: t(lang, 'chemistry.customClub'),
            searchPlaceholder: lang === 'de' ? 'Verein oder Liga suchen...' : 'Search club or league...',
            emptyLabel: lang === 'de' ? 'Kein Verein gefunden' : 'No matching club',
            pickerState: picker,
            accentColor: 'var(--accent-sky)',
          })}

          <div style="margin-top:10px;">
            ${renderSearchPicker({
              pickerId: 'chem-coach',
              items: coachItems,
              selectedId: coach?.id || '',
              placeholder: t(lang, 'chemistry.noCoach'),
              searchPlaceholder: lang === 'de' ? 'Trainer suchen...' : 'Search coach...',
              emptyLabel: lang === 'de' ? 'Kein Trainer gefunden' : 'No matching coach',
              pickerState: picker,
              accentColor: 'var(--accent-sky)',
            })}
          </div>

          <div class="filter-tags" style="margin-top:10px;">
            ${[
              ['calm', lang === 'de' ? 'Umfeld: Ruhig' : 'Media: Calm'],
              ['moderate', lang === 'de' ? 'Mittel' : 'Moderate'],
              ['extreme', lang === 'de' ? 'Extrem' : 'Extreme'],
            ]
              .map(
                ([val, lbl]) =>
                  `<button class="filter-tag ${chemistryUi.mediaPressure === val ? 'active' : ''}" data-action="chem-media" data-val="${val}">${esc(lbl)}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="chem-config-col">
          ${
            isClubMode && activeClub
              ? `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
              <div class="mono-label" style="color:var(--text-muted);">
                ${lang === 'de' ? 'KADER · ABGÄNGE SIMULIEREN' : 'SQUAD · SIMULATE DEPARTURES'}
              </div>
              <span class="mono-label" style="font-size:10px;color:var(--text-secondary);">
                ${selectedSquad.length}/${clubRoster.length}
              </span>
            </div>
            ${
              clubRoster.length
                ? `
              <div class="squad-chip-grid">
                ${clubRoster
                  .map((tm) => {
                    const isExcluded = excludedSet.has(tm.id);
                    const tmArch = classifyPlayerArchetype(tm).primary;
                    return `
                  <button
                    class="squad-chip ${isExcluded ? 'excluded' : 'active'}"
                    data-action="chem-toggle-exclude"
                    data-id="${esc(tm.id)}"
                    title="${isExcluded ? (lang === 'de' ? 'Wieder aufnehmen' : 'Restore') : (lang === 'de' ? 'Abgang simulieren' : 'Simulate departure')}"
                  >
                    <span class="mono-label" style="font-size:9.5px;color:${isExcluded ? 'var(--text-faint)' : tmArch.color};">${tmArch.code}</span>
                    <span>${esc(tm.name)}</span>
                  </button>
                `;
                  })
                  .join('')}
              </div>
              ${
                excludedSet.size > 0
                  ? `<div style="margin-top:8px;"><button class="roster-link-btn" data-action="chem-reset-excluded">${lang === 'de' ? 'Abgänge zurücksetzen' : 'Restore all'}</button></div>`
                  : ''
              }
            `
                : `<p style="font-size:12px;color:var(--text-muted);line-height:1.45;">${lang === 'de' ? `Noch keine Kader-Spieler von ${esc(activeClub.name)} gespeichert.` : `No players from ${esc(activeClub.name)} stored yet.`}</p>`
            }
          `
              : `
            <div class="mono-label" style="color:var(--text-muted);margin-bottom:8px;">
              ${lang === 'de' ? 'FREIE KADER-AUSWAHL' : 'CUSTOM SQUAD'} (${selectedSquad.length})
            </div>
            ${
              selectedSquad.length < 12 && squadAddItems.length > 0
                ? renderSearchPicker({
                    pickerId: 'chem-squad-add',
                    items: squadAddItems,
                    selectedId: null,
                    placeholder: t(lang, 'chemistry.squadAddPlaceholder'),
                    searchPlaceholder: lang === 'de' ? 'Spieler hinzufügen...' : 'Add teammate...',
                    emptyLabel: lang === 'de' ? 'Kein Spieler verfügbar' : 'No players available',
                    pickerState: picker,
                    accentColor: 'var(--accent-emerald)',
                  })
                : ''
            }
            ${
              selectedSquad.length
                ? `
              <div class="squad-chip-grid" style="margin-top:8px;">
                ${selectedSquad
                  .map((tm) => {
                    const tmArch = classifyPlayerArchetype(tm).primary;
                    return `
                  <button class="squad-chip active" data-action="chem-toggle-squad" data-id="${esc(tm.id)}">
                    <span class="mono-label" style="font-size:9.5px;color:${tmArch.color};">${tmArch.code}</span>
                    <span>${esc(tm.name)}</span>
                    <span style="opacity:0.5;margin-left:2px;">✕</span>
                  </button>
                `;
                  })
                  .join('')}
              </div>
            `
                : `<p style="font-size:12px;color:var(--text-muted);margin-top:8px;">${esc(t(lang, 'chemistry.squadEmpty'))}</p>`
            }
          `
          }
        </div>
      </div>
    </section>

    <section class="transfer-unified-card panel" style="margin-top:16px;">
      <div class="transfer-unified-top">
        <div class="transfer-shift-block">
          ${
            impact.before && impact.after
              ? `
            <div class="mono-label" style="color:var(--text-muted);margin-bottom:6px;">
              ${esc(activeClub.name.toUpperCase())} · ${lang === 'de' ? 'KABINE VORHER → NACHHER' : 'ROOM BEFORE → AFTER'}
            </div>
            <div class="transfer-shift-row" style="margin-top:0;">
              <div class="transfer-state-box">
                <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'VORHER' : 'BEFORE'}</span>
                <div style="display:flex;align-items:center;gap:8px;">
                  ${renderGradeBadge(impact.before.overallGrade, 'md')}
                  ${impact.beforeRank ? `<span class="mono-label" style="font-size:10.5px;color:var(--text-muted);">${impact.beforeRank}./${impact.totalClubs}</span>` : ''}
                </div>
              </div>
              <span class="transfer-arrow">→</span>
              <div class="transfer-state-box">
                <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'NACHHER' : 'AFTER'}</span>
                <div style="display:flex;align-items:center;gap:8px;">
                  ${renderGradeBadge(impact.after.overallGrade, 'md')}
                  ${
                    impact.afterRank
                      ? `<span class="mono-label" style="font-size:10.5px;color:${impact.rankDelta > 0 ? 'var(--accent-emerald)' : impact.rankDelta < 0 ? 'var(--accent-coral)' : 'var(--text-muted)'};">${impact.afterRank}./${impact.totalClubs}${impact.rankDelta !== 0 ? ` (${impact.rankDelta > 0 ? `+${impact.rankDelta}` : impact.rankDelta})` : ''}</span>`
                      : ''
                  }
                </div>
              </div>
              <span class="pill" style="color:${impact.impactTone};border-color:${impact.impactTone};background:transparent;">
                ${esc(impact.impactLabel)}
              </span>
            </div>
          `
              : `
            <div class="mono-label" style="color:var(--text-muted);margin-bottom:6px;">
              ${lang === 'de' ? 'TRANSFER-SIMULATION' : 'TRANSFER SIMULATION'}
            </div>
            <div style="font-size:15px;font-weight:600;color:var(--text-primary);">
              ${esc(candidate.name)} → ${activeClub ? esc(activeClub.name) : coach ? esc(coach.name) : (lang === 'de' ? 'Freie Simulation' : 'Custom Simulation')}
            </div>
          `
          }
        </div>

        <div class="transfer-grade-strip">
          <div class="transfer-grade-tile">
            <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'GESAMT-FIT' : 'OVERALL'}</span>
            ${renderGradeBadge(impact.overallMatch.grade, 'lg')}
          </div>
          <div class="transfer-grade-tile">
            <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'TRAINER' : 'COACH'}</span>
            ${renderGradeBadge(impact.coachMatch.grade, 'md')}
          </div>
          <div class="transfer-grade-tile">
            <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'KADER' : 'SQUAD'}</span>
            ${impact.squadMatch ? renderGradeBadge(impact.squadMatch.grade, 'md') : `<span class="mono-label" style="color:var(--text-faint);">—</span>`}
          </div>
          <div class="transfer-grade-tile">
            <span class="mono-label" style="font-size:9.5px;">${lang === 'de' ? 'UMFELD' : 'MEDIA'}</span>
            ${renderGradeBadge(impact.envMatch.grade, 'md')}
          </div>
        </div>
      </div>

      ${impact.verdictLine ? `<p class="transfer-impact-verdict">${esc(impact.verdictLine)}</p>` : ''}

      <div class="connection-map-grid">
        <div class="connection-col">
          <div class="mono-label" style="color:var(--accent-emerald);margin-bottom:8px;">
            ${lang === 'de' ? 'HARMONIERT STARK' : 'STRONG CONNECTIONS'}
          </div>
          <div class="connection-chips">
            ${
              coach && impact.coachMatch.score >= 76
                ? `<button class="conn-chip" data-action="open-coach" data-id="${esc(coach.id)}">
                    <span class="mono-label" style="font-size:9.5px;color:var(--accent-sky);">HC</span>
                    <span>${esc(coach.name)}</span>
                    ${renderGradeBadge(impact.coachMatch.grade, 'xs')}
                  </button>`
                : ''
            }
            ${
              impact.strongLinks.length
                ? impact.strongLinks
                    .map(
                      (p) => `
                  <button class="conn-chip" data-action="open-player" data-id="${esc(p.teammateId)}">
                    <span>${esc(p.teammateName)}</span>
                    ${renderGradeBadge(p.grade, 'xs')}
                  </button>
                `
                    )
                    .join('')
                : !coach || impact.coachMatch.score < 76
                  ? `<span style="font-size:11.5px;color:var(--text-faint);">—</span>`
                  : ''
            }
          </div>
        </div>

        <div class="connection-col">
          <div class="mono-label" style="color:var(--accent-sky);margin-bottom:8px;">
            ${lang === 'de' ? 'SOLIDE BASIS' : 'SOLID ALIGNMENT'}
          </div>
          <div class="connection-chips">
            ${
              coach && impact.coachMatch.score >= 66 && impact.coachMatch.score < 76
                ? `<button class="conn-chip" data-action="open-coach" data-id="${esc(coach.id)}">
                    <span class="mono-label" style="font-size:9.5px;color:var(--accent-sky);">HC</span>
                    <span>${esc(coach.name)}</span>
                    ${renderGradeBadge(impact.coachMatch.grade, 'xs')}
                  </button>`
                : ''
            }
            ${
              impact.solidLinks.length
                ? impact.solidLinks
                    .map(
                      (p) => `
                  <button class="conn-chip" data-action="open-player" data-id="${esc(p.teammateId)}">
                    <span>${esc(p.teammateName)}</span>
                    ${renderGradeBadge(p.grade, 'xs')}
                  </button>
                `
                    )
                    .join('')
                : !coach || impact.coachMatch.score < 66 || impact.coachMatch.score >= 76
                  ? `<span style="font-size:11.5px;color:var(--text-faint);">—</span>`
                  : ''
            }
          </div>
        </div>

        <div class="connection-col">
          <div class="mono-label" style="color:var(--accent-coral);margin-bottom:8px;">
            ${lang === 'de' ? 'WILDCARD / REIBUNG' : 'WILDCARDS / FRICTION'}
          </div>
          <div class="connection-chips">
            ${
              coach && impact.coachMatch.score < 66
                ? `<button class="conn-chip conn-chip-warn" data-action="open-coach" data-id="${esc(coach.id)}">
                    <span class="mono-label" style="font-size:9.5px;color:var(--accent-coral);">HC</span>
                    <span>${esc(coach.name)}</span>
                    ${renderGradeBadge(impact.coachMatch.grade, 'xs')}
                  </button>`
                : ''
            }
            ${
              impact.frictionLinks.length
                ? impact.frictionLinks
                    .map(
                      (p) => `
                  <button class="conn-chip conn-chip-warn" data-action="open-player" data-id="${esc(p.teammateId)}">
                    <span>${esc(p.teammateName)}</span>
                    ${renderGradeBadge(p.grade, 'xs')}
                  </button>
                `
                    )
                    .join('')
                : !coach || impact.coachMatch.score >= 66
                  ? `<span style="font-size:11.5px;color:var(--accent-emerald);">✓ ${lang === 'de' ? 'Kein Reibungs-Pol' : 'No friction pole'}</span>`
                  : ''
            }
          </div>
        </div>
      </div>

      ${
        impact.pairs.length
          ? `
        <div class="pair-details-wrap">
          <button class="pair-details-toggle" data-action="chem-toggle-pair-details">
            <span>
              ${
                chemistryUi.showPairDetails
                  ? (lang === 'de' ? 'Begründungen pro Spieler ausblenden ▴' : 'Hide player-by-player reasons ▴')
                  : (lang === 'de' ? `Begründungen pro Spieler anzeigen (${impact.pairs.length}) ▾` : `Show player-by-player reasons (${impact.pairs.length}) ▾`)
              }
            </span>
          </button>
          ${
            chemistryUi.showPairDetails
              ? `
            <div class="pair-compact-list">
              ${
                coach
                  ? `
                <div class="pair-compact-row">
                  <div class="pair-compact-left">
                    <span class="room-pos-tag" style="color:var(--accent-sky);border-color:var(--accent-sky-border);">HC</span>
                    <strong>${esc(coach.name)}</strong>
                    ${renderGradeBadge(impact.coachMatch.grade, 'xs')}
                  </div>
                  <p class="pair-compact-reason">${esc(impact.coachMatch.reason)}</p>
                </div>
              `
                  : ''
              }
              ${impact.pairs
                .map(
                  (pw) => `
                <div class="pair-compact-row">
                  <div class="pair-compact-left">
                    <span class="room-pos-tag">${esc(pw.teammatePosition)}</span>
                    <strong>${esc(pw.teammateName)}</strong>
                    ${renderGradeBadge(pw.grade, 'xs')}
                  </div>
                  <p class="pair-compact-reason">${esc(pw.reason)}</p>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }

      <div class="transfer-cta-bar">
        <span style="font-size:12px;color:var(--text-muted);">
          ${
            lang === 'de'
              ? 'Vertiefendes Sportdirektor-Gutachten inklusive 3 Saison-Stresstests (Bank, Krise, Hierarchie)'
              : 'Deep sporting-director report including 3 season stress tests (bench, slump, hierarchy)'
          }
        </span>
        <button class="btn btn-primary" style="height:38px;flex-shrink:0;" data-action="run-chemistry-brief" ${chemistryUi.loading ? 'disabled' : ''}>
          ${chemistryUi.loading ? renderSignalPulse(true) : ''}
          <span>${esc(chemistryUi.loading ? (lang === 'de' ? 'Gutachten wird erstellt...' : 'Generating report...') : t(lang, 'chemistry.generateCta'))}${chemistryUi.loading ? '' : ' ↗'}</span>
        </button>
      </div>
    </section>

    ${
      chemistryUi.loading
        ? `<div style="margin-top:16px;">${renderProgressTerminal({
            id: 'chemistry-loading-terminal',
            label: lang === 'de' ? 'TIEFENGUTACHTEN LÄUFT' : 'GENERATING DEEP REPORT',
            target: `${candidate.name}${activeClub ? ` → ${activeClub.name}` : coach ? ` × ${coach.name}` : ''}`,
            step: chemistryUi.loadingStep || 0,
            steps:
              lang === 'de'
                ? [
                    'Big-Five-Profile und Trainer-Passung abgleichen',
                    'Kabinen-Statik und Reibungspole auswerten',
                    '3 Saison-Stresstests (Bank, Krise, Hierarchie) simulieren',
                    'Sportdirektor-Urteil formulieren',
                  ]
                : [
                    'Aligning Big-Five profiles and coach compatibility',
                    'Evaluating dressing-room structure and friction poles',
                    'Simulating 3 season stress tests (bench, slump, hierarchy)',
                    'Drafting final sporting-director verdict',
                  ],
          })}</div>`
        : ''
    }

    ${
      brief
        ? `
      <section class="panel panel-pad" id="chemistry-brief-section" style="margin-top:16px;margin-bottom:16px;border-left:3px solid ${impact.overallMatch.color};">
        <div class="section-header" style="margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="mono-label" style="color:${impact.overallMatch.color}">${esc(t(lang, 'chemistry.verdictTitle'))}</span>
            ${renderGradeBadge(impact.overallMatch.grade, 'sm')}
          </div>
          <button class="btn" data-action="print-brief">${ICONS.print}<span>${esc(t(lang, 'nav.printBrief'))}</span></button>
        </div>
        <p class="verdict-text" style="margin-top:4px;">${esc(cleanProse(brief.verdict[lang]))}</p>
      </section>

      <section class="telemetry-grid">
        <div class="panel panel-pad">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
            <span class="mono-label" style="color:var(--accent-sky)">${esc(t(lang, 'chemistry.coachDeepTitle'))}</span>
            ${renderGradeBadge(impact.coachMatch.grade, 'sm')}
          </div>
          <p class="verdict-text" style="font-size:13.5px;margin-top:4px;">${esc(cleanProse(brief.coachAnalysis?.[lang] || ''))}</p>
        </div>

        <div class="panel panel-pad">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
            <span class="mono-label" style="color:var(--accent-emerald)">${esc(t(lang, 'chemistry.squadDeepTitle'))}</span>
            ${impact.squadMatch ? renderGradeBadge(impact.squadMatch.grade, 'sm') : ''}
          </div>
          <p class="verdict-text" style="font-size:13.5px;margin-top:4px;">${esc(cleanProse(brief.squadAnalysis?.[lang] || ''))}</p>
        </div>
      </section>

      <section class="telemetry-grid">
        <div class="flag-card green">
          <div class="mono-label" style="color:var(--accent-emerald)">${esc(t(lang, 'chemistry.synergiesTitle'))}</div>
          <ul class="flag-list">
            ${(brief.synergies?.[lang] || []).map((s) => `<li>${esc(cleanProse(s))}</li>`).join('')}
          </ul>
        </div>
        <div class="flag-card red">
          <div class="mono-label" style="color:var(--accent-coral)">${esc(t(lang, 'chemistry.frictionTitle'))}</div>
          <ul class="flag-list">
            ${(brief.frictionRisks?.[lang] || []).map((s) => `<li>${esc(cleanProse(s))}</li>`).join('')}
          </ul>
        </div>
      </section>

      <section class="panel panel-pad">
        <div class="section-header" style="margin-bottom:14px;">
          <div>
            <h2 class="section-title">${esc(t(lang, 'chemistry.stressTitle'))}</h2>
            <p class="section-sub">${esc(t(lang, 'chemistry.stressSub'))}</p>
          </div>
        </div>
        <div class="stress-grid">
          ${(brief.stressTests || [])
            .map(
              (st, idx) => `
            <article class="stress-card">
              <div class="stress-head">
                <span class="mono-label" style="color:var(--text-muted)">0${idx + 1}</span>
                <span class="pill ${stressRatingClass(st.rating)}">${esc(t(lang, `chemistry.stressRatings.${st.rating}`))}</span>
              </div>
              <h3 class="stress-title">${esc(st.title[lang])}</h3>
              <p class="stress-text">${esc(cleanProse(st.analysis[lang]))}</p>
            </article>
          `
            )
            .join('')}
        </div>
      </section>
    `
        : ''
    }
  `;
}
