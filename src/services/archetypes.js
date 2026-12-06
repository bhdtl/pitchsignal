export const PLAYER_ARCHETYPES = {
  CMD: {
    code: 'CMD',
    color: '#3ecf8e',
    name: { en: 'THE COMMANDER', de: 'DER KOMMANDANT' },
    desc: {
      en: 'Vocal dressing-room leader with high courage, direct standards, and public accountability.',
      de: 'Lautstarker Führungsspieler mit hohem Mut, klarem Anspruch und offener Eigenverantwortung.',
    },
    idealCoaches: ['SYS', 'TAC', 'DEV'],
    idealPartners: ['ARC', 'ANC', 'PRO'],
    frictionTypes: ['VLT', 'MAV'],
  },
  ARC: {
    code: 'ARC',
    color: '#38bdf8',
    name: { en: 'THE ARCHITECT', de: 'DER STRATEGE' },
    desc: {
      en: 'Calm, analytically articulate playmaker who stays composed after defeats and leads through clarity.',
      de: 'Ruhiger, analytisch starker Taktgeber, der nach Niederlagen sachlich bleibt und über Klarheit führt.',
    },
    idealCoaches: ['SYS', 'DEV', 'TAC'],
    idealPartners: ['ANC', 'CMD', 'PRO'],
    frictionTypes: ['VLT'],
  },
  ANC: {
    code: 'ANC',
    color: '#60a5fa',
    name: { en: 'THE ANCHOR', de: 'DER ANKER' },
    desc: {
      en: 'Stoic, team-first stabilizer with minimal volatility and zero media distraction.',
      de: 'Stoischer, mannschaftsdienlicher Stabilisator mit minimaler Unruhe und hoher Medien-Disziplin.',
    },
    idealCoaches: ['SYS', 'DEV', 'GEN', 'TAC'],
    idealPartners: ['ARC', 'CMD', 'SPK', 'MAV'],
    frictionTypes: [],
  },
  SPK: {
    code: 'SPK',
    color: '#f59e0b',
    name: { en: 'THE CATALYST', de: 'DER ANTREIBER' },
    desc: {
      en: 'High-courage emotional spark who lifts intensity on the pitch and demands urgency.',
      de: 'Mutiger, emotionaler Antreiber, der Intensität einfordert und die Mannschaft mitreißt.',
    },
    idealCoaches: ['MOT', 'DEV', 'PRG'],
    idealPartners: ['ANC', 'ARC', 'PRO'],
    frictionTypes: ['VLT', 'GRD'],
  },
  MAV: {
    code: 'MAV',
    color: '#a78bfa',
    name: { en: 'THE MAVERICK', de: 'DER UNTERSCHIEDSSPIELER' },
    desc: {
      en: 'Expressive, confidence-driven individualist who thrives under trust and freedom.',
      de: 'Ausdrucksstarker, selbstbewusster Individualist, der unter Trainervertrauen und Freiheit aufblüht.',
    },
    idealCoaches: ['DEV', 'PRG', 'MOT'],
    idealPartners: ['ANC', 'ARC', 'PRO'],
    frictionTypes: ['GEN', 'VLT'],
  },
  GRD: {
    code: 'GRD',
    color: '#fb923c',
    name: { en: 'THE GRINDER', de: 'DER ARBEITER' },
    desc: {
      en: 'Direct, unfiltered competitor with blue-collar honesty and elevated emotional edge.',
      de: 'Direkter, ungefilterter Kämpfer mit ehrlicher Arbeitersprache und spürbarer Reibungsfläche.',
    },
    idealCoaches: ['MOT', 'PRG'],
    idealPartners: ['ANC', 'CMD'],
    frictionTypes: ['GEN', 'VLT'],
  },
  PRO: {
    code: 'PRO',
    color: '#d4d4d8',
    name: { en: 'THE QUIET PRO', de: 'DER STILLE PROFI' },
    desc: {
      en: 'Disciplined, low-ego team contributor with clean media habits and steady reliability.',
      de: 'Disziplinierter, ruhiger Teamplayer ohne Ego-Allüren und mit sehr sauberem Medienauftritt.',
    },
    idealCoaches: ['SYS', 'DEV', 'TAC', 'PRG'],
    idealPartners: ['CMD', 'SPK', 'ARC'],
    frictionTypes: [],
  },
  VLT: {
    code: 'VLT',
    color: '#f43f5e',
    name: { en: 'THE WILDCARD', de: 'DER REIZPUNKT' },
    desc: {
      en: 'High-volatility competitor with low media filtering and sharp emotional swings under pressure.',
      de: 'Hochimpulsiver Spielertyp mit geringer Medien-Disziplin und starken Ausschlägen unter Druck.',
    },
    idealCoaches: ['PRG', 'DEV'],
    idealPartners: ['ANC', 'CMD'],
    frictionTypes: ['GEN', 'VLT', 'GRD'],
  },
};

export const COACH_ARCHETYPES = {
  SYS: {
    code: 'SYS',
    color: '#38bdf8',
    name: { en: 'SYSTEM ARCHITECT', de: 'SYSTEM-ARCHITEKT' },
    desc: {
      en: 'Calm, structured principle-driven manager who relies on clarity, spacing, and collective discipline.',
      de: 'Ruhiger, prinzipientreuer Trainer mit klarer Struktur, Sachlichkeit und hoher taktischer Kontrolle.',
    },
    idealPlayers: ['ARC', 'ANC', 'PRO', 'CMD'],
    frictionPlayers: ['VLT', 'GRD'],
  },
  DEV: {
    code: 'DEV',
    color: '#3ecf8e',
    name: { en: 'CULTURE DEVELOPER', de: 'KULTUR-ENTWICKLER' },
    desc: {
      en: 'High public player protection paired with strong long-term trust and talent development.',
      de: 'Hoher öffentlicher Spielerschutz verbunden mit starkem Vertrauen und nachhaltiger Entwicklung.',
    },
    idealPlayers: ['ARC', 'MAV', 'PRO', 'ANC', 'SPK'],
    frictionPlayers: [],
  },
  TAC: {
    code: 'TAC',
    color: '#a78bfa',
    name: { en: 'TACTICAL PERFECTIONIST', de: 'TAKTIK-PERFEKTIONIST' },
    desc: {
      en: 'Detail-obsessed, direct, and highly structured. Expects full tactical buy-in and accountability.',
      de: 'Detailversessen, direkt und hochstrukturiert. Erwartet volle taktische Disziplin und Selbstkritik.',
    },
    idealPlayers: ['CMD', 'ARC', 'ANC', 'PRO'],
    frictionPlayers: ['VLT', 'MAV'],
  },
  GEN: {
    code: 'GEN',
    color: '#f43f5e',
    name: { en: 'DEMANDING GENERAL', de: 'FORDERNDER GENERAL' },
    desc: {
      en: 'Blunt, high-pressure leader who calls out mistakes publicly and demands mental toughness.',
      de: 'Sehr direkter, fordernder Führungsstil mit hoher Leistungsstrenge und offener Fehleransprache.',
    },
    idealPlayers: ['CMD', 'ANC'],
    frictionPlayers: ['VLT', 'MAV', 'GRD'],
  },
  MOT: {
    code: 'MOT',
    color: '#f59e0b',
    name: { en: 'EMOTIONAL MOTIVATOR', de: 'EMOTIONALER ANTREIBER' },
    desc: {
      en: 'Passionate, high-intensity manager who energizes squad and crowd through emotional leadership.',
      de: 'Leidenschaftlicher, intensiver Coach, der Mannschaft und Umfeld emotional mitreißt.',
    },
    idealPlayers: ['SPK', 'CMD', 'GRD', 'MAV'],
    frictionPlayers: ['VLT'],
  },
  PRG: {
    code: 'PRG',
    color: '#d4d4d8',
    name: { en: 'PRAGMATIC MODERATOR', de: 'PRAGMATISCHER MODERATOR' },
    desc: {
      en: 'Ultra-composed veteran manager who grants creative freedom and balances big dressing-room egos.',
      de: 'Extrem gelassener Menschenfänger, der Stars Freiheit gibt und große Kabinen ruhig moderiert.',
    },
    idealPlayers: ['MAV', 'ARC', 'SPK', 'PRO', 'CMD'],
    frictionPlayers: [],
  },
};

export const PLAYER_ARCHETYPE_LIST = Object.values(PLAYER_ARCHETYPES);
export const COACH_ARCHETYPE_LIST = Object.values(COACH_ARCHETYPES);

function num(v, d = 65) {
  const n = Number(v);
  return Number.isNaN(n) ? d : n;
}

export function classifyPlayerArchetype(player) {
  const tr = player?.traits || {};
  const lex = player?.lexicon || {};
  const cou = num(tr.courage, 65);
  const vol = num(tr.volatility, 40);
  const comp = num(tr.composure, 70);
  const team = num(tr.teamOrientation, 70);
  const acc = num(tr.accountability, 70);
  const med = num(tr.mediaDiscipline, 70);
  const dir = num(lex.directnessIndex, 68);
  const we = num(lex.weRatio, team);

  const scores = {
    CMD: cou * 0.3 + acc * 0.28 + team * 0.2 + comp * 0.14 + dir * 0.08 - Math.max(0, vol - 62) * 0.4,
    ARC: comp * 0.34 + med * 0.24 + acc * 0.22 + (100 - vol) * 0.2 + (cou >= 72 ? 4 : 0),
    ANC: team * 0.32 + comp * 0.26 + med * 0.22 + (100 - vol) * 0.2 + (we >= 68 ? 5 : 0),
    SPK: cou * 0.34 + vol * 0.26 + dir * 0.2 + acc * 0.12 + team * 0.08 - (vol > 76 ? 12 : 0),
    MAV: cou * 0.32 + (100 - we) * 0.28 + dir * 0.18 + (vol >= 40 && vol <= 72 ? 12 : 0) + (100 - team) * 0.12,
    GRD: dir * 0.32 + cou * 0.26 + vol * 0.22 + (100 - med) * 0.2,
    PRO: med * 0.34 + (100 - vol) * 0.28 + team * 0.22 + comp * 0.16 - (cou > 84 ? 10 : 0),
    VLT: vol * 0.45 + (100 - med) * 0.32 + (100 - comp) * 0.23 + (vol >= 68 ? 10 : -15),
  };

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const primary = PLAYER_ARCHETYPES[ranked[0][0]];
  const secondary = PLAYER_ARCHETYPES[ranked[1][0]];

  return { primary, secondary };
}

export function classifyCoachArchetype(coach) {
  const d = coach?.dimensions || {};
  const prot = num(d.playerProtection, 70);
  const dir = num(d.directness, 70);
  const str = num(d.tacticalStructure, 75);
  const inten = num(d.emotionalIntensity, 55);
  const comp = num(d.crisisComposure, 72);
  const dev = num(d.developmentFocus, 72);

  const scores = {
    SYS: str * 0.36 + comp * 0.3 + (100 - inten) * 0.2 + prot * 0.14,
    DEV: dev * 0.38 + prot * 0.34 + comp * 0.18 + (100 - inten) * 0.1,
    TAC: str * 0.38 + dir * 0.32 + dev * 0.15 + inten * 0.15,
    GEN: dir * 0.38 + (100 - prot) * 0.32 + inten * 0.2 + str * 0.1,
    MOT: inten * 0.44 + prot * 0.22 + dir * 0.2 + dev * 0.14,
    PRG: comp * 0.38 + prot * 0.26 + (100 - str) * 0.2 + (100 - inten) * 0.16,
  };

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const primary = COACH_ARCHETYPES[ranked[0][0]];
  const secondary = COACH_ARCHETYPES[ranked[1][0]];

  return { primary, secondary };
}

export function getPlayerCoachTypeMatch(playerCode, coachCode, lang) {
  const p = PLAYER_ARCHETYPES[playerCode];
  const c = COACH_ARCHETYPES[coachCode];
  if (!p || !c) return null;

  if (p.idealCoaches.includes(coachCode) && c.idealPlayers.includes(playerCode)) {
    return {
      level: 'ideal',
      color: 'var(--accent-emerald)',
      label: lang === 'de' ? 'IDEALE TYPEN-PAARUNG' : 'IDEAL TYPE PAIRING',
    };
  }
  if (p.frictionTypes.includes(coachCode) || c.frictionPlayers.includes(playerCode)) {
    return {
      level: 'friction',
      color: 'var(--accent-coral)',
      label: lang === 'de' ? 'REIBUNGSRISIKO' : 'FRICTION RISK',
    };
  }
  if (p.idealCoaches.includes(coachCode) || c.idealPlayers.includes(playerCode)) {
    return {
      level: 'good',
      color: 'var(--accent-sky)',
      label: lang === 'de' ? 'STARKE PASSUNG' : 'STRONG ALIGNMENT',
    };
  }
  return {
    level: 'neutral',
    color: 'var(--accent-amber)',
    label: lang === 'de' ? 'BEDINGTE PASSUNG' : 'CONDITIONAL MATCH',
  };
}

export function analyzeSquadArchetypeMix(squad, candidate, lang) {
  const counts = {};
  for (const p of squad || []) {
    const code = classifyPlayerArchetype(p).primary.code;
    counts[code] = (counts[code] || 0) + 1;
  }

  const candArch = candidate ? classifyPlayerArchetype(candidate).primary : null;
  const hasVocal = (counts.CMD || 0) + (counts.SPK || 0) > 0;
  const hasCalm = (counts.ARC || 0) + (counts.ANC || 0) + (counts.PRO || 0) > 0;
  const hasVolatile = (counts.VLT || 0) + (counts.GRD || 0) > 0;

  let gapNote = null;
  if (squad.length > 0 && candArch) {
    const alreadyPresent = (counts[candArch.code] || 0) > 0;
    if (!hasVocal && (candArch.code === 'CMD' || candArch.code === 'SPK')) {
      gapNote = {
        type: 'fills-gap',
        text:
          lang === 'de'
            ? `Schließt eine klare Typen-Lücke. Der gewählten Kabinen-Achse fehlte bisher ein ${candArch.name.de} (${candArch.code}).`
            : `Closes a clear type gap. The selected dressing-room core lacked a ${candArch.name.en} (${candArch.code}).`,
      };
    } else if (!hasCalm && (candArch.code === 'ARC' || candArch.code === 'ANC' || candArch.code === 'PRO')) {
      gapNote = {
        type: 'fills-gap',
        text:
          lang === 'de'
            ? `Bringt fehlende Ruhe in die Achse. Ergänzt das Team als ${candArch.name.de} (${candArch.code}).`
            : `Brings needed calm to the core. Balances the dressing room as ${candArch.name.en} (${candArch.code}).`,
      };
    } else if (hasVolatile && (candArch.code === 'VLT' || candArch.code === 'GRD')) {
      gapNote = {
        type: 'overload',
        text:
          lang === 'de'
            ? `Typen-Häufung bei emotionalen Profilen. Ein weiterer ${candArch.name.de} (${candArch.code}) erhöht das Konfliktpotenzial.`
            : `Overload of high-edge types. Adding another ${candArch.name.en} (${candArch.code}) increases friction risk.`,
      };
    } else if (alreadyPresent) {
      gapNote = {
        type: 'duplicate',
        text:
          lang === 'de'
            ? `Verstärkt das bestehende Profil. Typ ${candArch.code} (${candArch.name.de}) ist bereits ${counts[candArch.code]}× in der Kabinen-Achse vertreten.`
            : `Reinforces existing profile. Type ${candArch.code} (${candArch.name.en}) is already represented ${counts[candArch.code]}× in the core.`,
      };
    } else {
      gapNote = {
        type: 'fills-gap',
        text:
          lang === 'de'
            ? `Erweitert den Typen-Mix. Bringt das neue Profil ${candArch.code} (${candArch.name.de}) in die bestehende Achse.`
            : `Expands the archetype mix. Introduces a new ${candArch.code} (${candArch.name.en}) profile to the core.`,
      };
    }
  }

  return {
    counts,
    entries: Object.entries(counts)
      .map(([code, count]) => ({ arch: PLAYER_ARCHETYPES[code], count }))
      .sort((a, b) => b.count - a.count),
    gapNote,
  };
}
