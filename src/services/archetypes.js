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
    idealPlayers: ['CMD', 'ANC', 'GRD'],
    frictionPlayers: ['VLT', 'MAV'],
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

function affinity(targets) {
  let dist = 0;
  let wsum = 0;
  for (const [val, ideal, w] of targets) {
    dist += Math.abs(val - ideal) * w;
    wsum += w;
  }
  return 100 - dist / wsum;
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

  const scores = {
    CMD:
      affinity([
        [cou, 93, 1.4],
        [acc, 92, 1.4],
        [team, 90, 1.1],
        [dir, 88, 1.2],
        [comp, 82, 0.5],
      ]) + (cou >= 90 && acc >= 88 && dir >= 86 && team >= 82 ? 3 : 0),
    ARC: affinity([
      [cou, 84, 1.0],
      [comp, 84, 1.2],
      [acc, 85, 1.0],
      [med, 86, 1.0],
      [dir, 80, 1.1],
      [vol, 24, 0.9],
      [team, 82, 0.8],
    ]),
    ANC: affinity([
      [team, 88, 1.3],
      [comp, 85, 1.3],
      [med, 88, 1.3],
      [vol, 20, 1.2],
      [cou, 76, 1.0],
      [dir, 70, 1.1],
    ]),
    PRO: affinity([
      [team, 82, 1.2],
      [acc, 80, 1.1],
      [med, 80, 1.1],
      [comp, 76, 1.1],
      [vol, 32, 1.0],
      [cou, 76, 1.1],
      [dir, 74, 0.8],
    ]),
    MAV: affinity([
      [cou, 88, 1.3],
      [dir, 84, 1.2],
      [team, 66, 1.5],
      [acc, 72, 0.9],
      [vol, 36, 0.8],
      [comp, 70, 0.7],
    ]),
    SPK: affinity([
      [cou, 88, 1.3],
      [vol, 68, 1.5],
      [dir, 84, 1.2],
      [comp, 56, 1.0],
      [team, 70, 0.8],
      [med, 60, 1.0],
    ]),
    GRD: affinity([
      [dir, 84, 1.3],
      [vol, 55, 1.2],
      [med, 62, 1.2],
      [cou, 82, 1.0],
      [team, 76, 1.0],
      [comp, 64, 0.9],
    ]),
    VLT: affinity([
      [vol, 88, 1.8],
      [med, 32, 1.5],
      [comp, 40, 1.3],
      [acc, 50, 1.0],
      [team, 55, 0.9],
    ]),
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
    SYS: affinity([
      [str, 90, 1.5],
      [comp, 80, 1.2],
      [inten, 50, 1.2],
      [dev, 80, 0.9],
      [dir, 76, 0.8],
    ]),
    DEV: affinity([
      [prot, 84, 1.5],
      [dev, 84, 1.5],
      [comp, 76, 1.0],
      [str, 74, 0.9],
      [inten, 68, 0.7],
    ]),
    TAC: affinity([
      [str, 90, 1.4],
      [dir, 86, 1.3],
      [inten, 70, 1.1],
      [prot, 64, 0.9],
      [comp, 70, 0.8],
    ]),
    GEN: affinity([
      [dir, 92, 1.5],
      [prot, 42, 1.6],
      [inten, 86, 1.3],
      [comp, 38, 1.3],
      [str, 82, 0.7],
    ]),
    MOT: affinity([
      [inten, 86, 1.6],
      [prot, 78, 1.0],
      [dir, 78, 0.9],
      [str, 66, 1.0],
      [comp, 64, 0.8],
    ]),
    PRG: affinity([
      [comp, 86, 1.5],
      [prot, 82, 1.2],
      [str, 68, 1.2],
      [inten, 48, 1.2],
      [dir, 66, 0.9],
    ]),
  };

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const primary = COACH_ARCHETYPES[ranked[0][0]];
  const secondary = COACH_ARCHETYPES[ranked[1][0]];

  return { primary, secondary };
}

// Complete 8x6 Player x Coach Compatibility Matrix
// Levels: 'ideal' | 'strong' | 'conditional' | 'friction'
const TYPE_PAIR_MATRIX = {
  CMD: { SYS: 'ideal', DEV: 'ideal', TAC: 'ideal', GEN: 'strong', MOT: 'ideal', PRG: 'strong' },
  ARC: { SYS: 'ideal', DEV: 'ideal', TAC: 'ideal', GEN: 'conditional', MOT: 'strong', PRG: 'ideal' },
  ANC: { SYS: 'ideal', DEV: 'ideal', TAC: 'ideal', GEN: 'strong', MOT: 'strong', PRG: 'ideal' },
  PRO: { SYS: 'ideal', DEV: 'ideal', TAC: 'ideal', GEN: 'strong', MOT: 'strong', PRG: 'ideal' },
  SPK: { SYS: 'conditional', DEV: 'strong', TAC: 'conditional', GEN: 'conditional', MOT: 'ideal', PRG: 'strong' },
  MAV: { SYS: 'conditional', DEV: 'ideal', TAC: 'friction', GEN: 'friction', MOT: 'strong', PRG: 'ideal' },
  GRD: { SYS: 'conditional', DEV: 'strong', TAC: 'conditional', GEN: 'strong', MOT: 'ideal', PRG: 'strong' },
  VLT: { SYS: 'friction', DEV: 'conditional', TAC: 'friction', GEN: 'friction', MOT: 'friction', PRG: 'conditional' },
};

export function getTypePairBonus(playerCode, coachCode) {
  const lvl = TYPE_PAIR_MATRIX[playerCode]?.[coachCode] || 'strong';
  if (lvl === 'ideal') return 3;
  if (lvl === 'friction') return -6;
  if (lvl === 'conditional') return -2;
  return 0;
}

export function getPlayerCoachTypeMatch(playerCode, coachCode, lang, coachFit = null) {
  const p = PLAYER_ARCHETYPES[playerCode];
  const c = COACH_ARCHETYPES[coachCode];
  if (!p || !c) return null;

  let level = TYPE_PAIR_MATRIX[playerCode]?.[coachCode] || 'strong';

  // Keep banner strictly aligned with the real calculated Coach Fit score so UI & report never contradict
  if (typeof coachFit === 'number') {
    if (coachFit < 56) {
      level = 'friction';
    } else if (coachFit < 68 && (level === 'ideal' || level === 'strong')) {
      level = 'conditional';
    } else if (coachFit >= 84 && level === 'conditional') {
      level = 'strong';
    }
  }

  if (level === 'ideal') {
    return {
      level: 'ideal',
      color: 'var(--accent-emerald)',
      label: lang === 'de' ? 'IDEALE TYPEN-PAARUNG' : 'IDEAL TYPE PAIRING',
    };
  }
  if (level === 'friction') {
    return {
      level: 'friction',
      color: 'var(--accent-coral)',
      label: lang === 'de' ? 'REIBUNGSRISIKO' : 'FRICTION RISK',
    };
  }
  if (level === 'strong') {
    return {
      level: 'strong',
      color: 'var(--accent-sky)',
      label: lang === 'de' ? 'STARKE PASSUNG' : 'STRONG ALIGNMENT',
    };
  }
  return {
    level: 'conditional',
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
