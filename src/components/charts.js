import { COACH_DIM_META, TRAIT_META } from '../data/players.js';
import { t } from '../i18n/translations.js';

function polarToCartesian(cx, cy, radius, angleRad) {
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  };
}

const RADAR_SHORT_LABELS = {
  en: {
    courage: 'COURAGE',
    volatility: 'IMPULSIVITY',
    composure: 'COMPOSURE',
    teamOrientation: 'TEAM FOCUS',
    accountability: 'ACCOUNTABILITY',
    mediaDiscipline: 'MEDIA FILTER',
  },
  de: {
    courage: 'MUT',
    volatility: 'IMPULSIVITÄT',
    composure: 'GELASSENHEIT',
    teamOrientation: 'TEAM-FOKUS',
    accountability: 'VERANTWORTUNG',
    mediaDiscipline: 'MEDIEN-DISZIPLIN',
  },
};

export function renderRadarSvg(playerA, lang, playerB = null) {
  const width = 440;
  const height = 276;
  const cx = width / 2;
  const cy = height / 2;
  const maxR = 84;
  const axes = TRAIT_META;
  const n = axes.length;
  const labels = RADAR_SHORT_LABELS[lang] || RADAR_SHORT_LABELS.en;

  const rings = [0.25, 0.5, 0.75, 1.0];
  const ringPolygons = rings
    .map((ratio) => {
      const pts = axes
        .map((_, idx) => {
          const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
          const p = polarToCartesian(cx, cy, maxR * ratio, angle);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#26262e" stroke-width="1" />`;
    })
    .join('');

  const axisLines = axes
    .map((axis, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      const outer = polarToCartesian(cx, cy, maxR, angle);
      const labelPos = polarToCartesian(cx, cy, maxR + 20, angle);
      const shortLabel = labels[axis.key] || t(lang, `traits.${axis.key}`);
      const isTopOrBottom = Math.abs(labelPos.x - cx) < 12;
      const anchor = isTopOrBottom ? 'middle' : labelPos.x > cx ? 'start' : 'end';
      const dy = isTopOrBottom ? (labelPos.y < cy ? -4 : 11) : 3;
      return `
        <line x1="${cx}" y1="${cy}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}" stroke="#26262e" stroke-width="1" />
        <text x="${labelPos.x.toFixed(1)}" y="${(labelPos.y + dy).toFixed(1)}" text-anchor="${anchor}" fill="#a1a1aa" font-family="var(--font-mono)" font-size="9.5" letter-spacing="0.04em">${shortLabel}</text>
      `;
    })
    .join('');

  function buildPolygon(player, strokeColor, fillColor) {
    const pts = axes.map((axis, idx) => {
      const val = (player.traits[axis.key] || 0) / 100;
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      return polarToCartesian(cx, cy, maxR * val, angle);
    });
    const pointsStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="${strokeColor}" stroke="#09090b" stroke-width="1.5" />`
      )
      .join('');
    return `
      <polygon points="${pointsStr}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.8" />
      ${dots}
    `;
  }

  const colorA = playerB ? '#3ecf8e' : playerA.archetypeColor || '#3ecf8e';
  const fillA = playerB ? 'rgba(62, 207, 142, 0.16)' : `${colorA}24`;

  const polyB = playerB
    ? buildPolygon(playerB, '#facc15', 'rgba(250, 204, 21, 0.14)')
    : '';

  return `
    <svg viewBox="0 0 ${width} ${height}" class="radar-svg" role="img" aria-label="Behavioral Radar Chart">
      ${ringPolygons}
      ${axisLines}
      ${polyB}
      ${buildPolygon(playerA, colorA, fillA)}
    </svg>
  `;
}

const COACH_RADAR_LABELS = {
  en: {
    playerProtection: 'PROTECTION',
    directness: 'DIRECTNESS',
    tacticalStructure: 'STRUCTURE',
    emotionalIntensity: 'INTENSITY',
    crisisComposure: 'COMPOSURE',
    developmentFocus: 'DEVELOPMENT',
  },
  de: {
    playerProtection: 'SPIELERSCHUTZ',
    directness: 'DIREKTHEIT',
    tacticalStructure: 'STRUKTUR',
    emotionalIntensity: 'INTENSITÄT',
    crisisComposure: 'KRISEN-RUHE',
    developmentFocus: 'ENTWICKLUNG',
  },
};

export function renderCoachRadarSvg(coach, lang) {
  const width = 440;
  const height = 276;
  const cx = width / 2;
  const cy = height / 2;
  const maxR = 84;
  const axes = COACH_DIM_META;
  const n = axes.length;
  const labels = COACH_RADAR_LABELS[lang] || COACH_RADAR_LABELS.en;

  const rings = [0.25, 0.5, 0.75, 1.0];
  const ringPolygons = rings
    .map((ratio) => {
      const pts = axes
        .map((_, idx) => {
          const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
          const p = polarToCartesian(cx, cy, maxR * ratio, angle);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#26262e" stroke-width="1" />`;
    })
    .join('');

  const axisLines = axes
    .map((axis, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      const outer = polarToCartesian(cx, cy, maxR, angle);
      const labelPos = polarToCartesian(cx, cy, maxR + 20, angle);
      const shortLabel = labels[axis.key] || axis.key.toUpperCase();
      const isTopOrBottom = Math.abs(labelPos.x - cx) < 12;
      const anchor = isTopOrBottom ? 'middle' : labelPos.x > cx ? 'start' : 'end';
      const dy = isTopOrBottom ? (labelPos.y < cy ? -4 : 11) : 3;
      return `
        <line x1="${cx}" y1="${cy}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}" stroke="#26262e" stroke-width="1" />
        <text x="${labelPos.x.toFixed(1)}" y="${(labelPos.y + dy).toFixed(1)}" text-anchor="${anchor}" fill="#a1a1aa" font-family="var(--font-mono)" font-size="9.5" letter-spacing="0.04em">${shortLabel}</text>
      `;
    })
    .join('');

  const dims = coach.dimensions || {};
  const pts = axes.map((axis, idx) => {
    const val = (dims[axis.key] || 0) / 100;
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    return polarToCartesian(cx, cy, maxR * val, angle);
  });
  const pointsStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const stroke = coach.archetypeColor || '#38bdf8';
  const fill = `${stroke}24`;
  const dots = pts
    .map(
      (p) =>
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="${stroke}" stroke="#09090b" stroke-width="1.5" />`
    )
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" class="radar-svg" role="img" aria-label="Coach Leadership Radar">
      ${ringPolygons}
      ${axisLines}
      <polygon points="${pointsStr}" fill="${fill}" stroke="${stroke}" stroke-width="1.8" />
      ${dots}
    </svg>
  `;
}

export function renderContextBars(contextData, lang) {
  const rows = [
    { key: 'win', label: t(lang, 'dossier.ctxWin'), data: contextData.win },
    { key: 'loss', label: t(lang, 'dossier.ctxLoss'), data: contextData.loss },
    { key: 'pressure', label: t(lang, 'dossier.ctxPressure'), data: contextData.pressure },
  ];

  const composureLabel = lang === 'de' ? 'Gelassenheit' : 'Composure';
  const intensityLabel = lang === 'de' ? 'Reaktivität' : 'Intensity';

  return `
    <div class="context-grid">
      ${rows
        .map(
          (r) => `
        <div class="context-row">
          <div class="context-row-head">
            <span class="mono-label">${r.label.toUpperCase()}</span>
            <span class="context-nums">
              <span style="color:var(--accent-emerald)">${composureLabel} ${r.data.composure}</span>
              <span class="sep">·</span>
              <span style="color:var(--accent-coral)">${intensityLabel} ${r.data.intensity}</span>
            </span>
          </div>
          <div class="dual-bar">
            <div class="dual-bar-track">
              <div class="dual-bar-fill emerald" style="width:${r.data.composure}%"></div>
            </div>
            <div class="dual-bar-track">
              <div class="dual-bar-fill coral" style="width:${r.data.intensity}%"></div>
            </div>
          </div>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}
