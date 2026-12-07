import {
  classifyCoachArchetype,
  classifyPlayerArchetype,
  getTypePairBonus,
} from './archetypes.js';

function clamp(val, def = 65) {
  const n = Number(val);
  if (Number.isNaN(n)) return def;
  return Math.max(0, Math.min(100, Math.round(n)));
}

const EXTREME_MEDIA_CLUBS = [
  'bayern', 'liverpool', 'real madrid', 'barcelona', 'manchester united', 'man utd',
  'borussia dortmund', 'bvb', 'schalke', 'hsv', 'hamburger sv', 'psg', 'paris',
  'arsenal', 'chelsea', 'manchester city', 'juventus', 'inter', 'ac milan', 'eintracht',
];

const CALM_MEDIA_CLUBS = [
  'freiburg', 'heidenheim', 'mainz', 'augsburg', 'hoffenheim', 'st. pauli', 'kiel', 'bochum',
];

export function inferClubMediaPressure(clubName) {
  const low = (clubName || '').toLowerCase();
  if (EXTREME_MEDIA_CLUBS.some((k) => low.includes(k))) return 'extreme';
  if (CALM_MEDIA_CLUBS.some((k) => low.includes(k))) return 'calm';
  return 'moderate';
}

const CLUB_ALIASES = {
  'bayern munich': 'bayern munich',
  'bayern munchen': 'bayern munich',
  'fc bayern munich': 'bayern munich',
  'fc bayern munchen': 'bayern munich',
  'fc bayern': 'bayern munich',
  'bvb': 'borussia dortmund',
  'borussia dortmund': 'borussia dortmund',
  'bvb 09': 'borussia dortmund',
  'eintracht frankfurt': 'eintracht frankfurt',
  'sg eintracht frankfurt': 'eintracht frankfurt',
  'frankfurt': 'eintracht frankfurt',
  'bayer leverkusen': 'bayer leverkusen',
  'bayer 04 leverkusen': 'bayer leverkusen',
  'rb leipzig': 'rb leipzig',
  'rasenballsport leipzig': 'rb leipzig',
  'liverpool': 'liverpool',
  'liverpool fc': 'liverpool',
  'fc liverpool': 'liverpool',
  'manchester city': 'manchester city',
  'man city': 'manchester city',
  'manchester united': 'manchester united',
  'man utd': 'manchester united',
  'man united': 'manchester united',
  'coventry': 'coventry city',
  'coventry city': 'coventry city',
  'coventry city fc': 'coventry city',
  'real madrid': 'real madrid',
  'real madrid cf': 'real madrid',
  'barcelona': 'barcelona',
  'fc barcelona': 'barcelona',
  'paris saint germain': 'paris saint germain',
  'psg': 'paris saint germain',
  'inter milan': 'inter milan',
  'inter': 'inter milan',
  'internazionale': 'inter milan',
  'ac milan': 'ac milan',
  'milan': 'ac milan',
  'tottenham': 'tottenham hotspur',
  'tottenham hotspur': 'tottenham hotspur',
  'spurs': 'tottenham hotspur',
  'newcastle': 'newcastle united',
  'newcastle united': 'newcastle united',
  'stuttgart': 'vfb stuttgart',
  'vfb stuttgart': 'vfb stuttgart',
  'freiburg': 'sc freiburg',
  'sc freiburg': 'sc freiburg',
  'hoffenheim': 'tsg hoffenheim',
  'tsg hoffenheim': 'tsg hoffenheim',
  'tsg 1899 hoffenheim': 'tsg hoffenheim',
  'werder bremen': 'werder bremen',
  'sv werder bremen': 'werder bremen',
  'wolfsburg': 'vfl wolfsburg',
  'vfl wolfsburg': 'vfl wolfsburg',
  'gladbach': 'borussia monchengladbach',
  'borussia monchengladbach': 'borussia monchengladbach',
  'union berlin': 'union berlin',
  'fc union berlin': 'union berlin',
  '1 fc union berlin': 'union berlin',
  'mainz': 'mainz 05',
  'mainz 05': 'mainz 05',
  'fsv mainz 05': 'mainz 05',
  '1 fsv mainz 05': 'mainz 05',
  'koln': 'fc koln',
  'fc koln': 'fc koln',
  '1 fc koln': 'fc koln',
  'cologne': 'fc koln',
  'fc cologne': 'fc koln',
  'hamburger sv': 'hamburger sv',
  'hsv': 'hamburger sv',
  'schalke': 'schalke 04',
  'schalke 04': 'schalke 04',
  'fc schalke 04': 'schalke 04',
  'hertha': 'hertha bsc',
  'hertha bsc': 'hertha bsc',
  'hertha berlin': 'hertha bsc',
  'hertha bsc berlin': 'hertha bsc',
  'nurnberg': 'fc nurnberg',
  'fc nurnberg': 'fc nurnberg',
  '1 fc nurnberg': 'fc nurnberg',
  'nuremberg': 'fc nurnberg',
  '1 fc nuremberg': 'fc nurnberg',
  'kaiserslautern': 'fc kaiserslautern',
  'fc kaiserslautern': 'fc kaiserslautern',
  '1 fc kaiserslautern': 'fc kaiserslautern',
  'magdeburg': 'fc magdeburg',
  'fc magdeburg': 'fc magdeburg',
  '1 fc magdeburg': 'fc magdeburg',
  'heidenheim': 'fc heidenheim',
  'fc heidenheim': 'fc heidenheim',
  '1 fc heidenheim': 'fc heidenheim',
  '1 fc heidenheim 1846': 'fc heidenheim',
  'fc heidenheim 1846': 'fc heidenheim',
  'arminia bielefeld': 'arminia bielefeld',
  'dsc arminia bielefeld': 'arminia bielefeld',
  'bielefeld': 'arminia bielefeld',
  'bochum': 'vfl bochum',
  'vfl bochum': 'vfl bochum',
  'vfl bochum 1848': 'vfl bochum',
  'st pauli': 'fc st pauli',
  'fc st pauli': 'fc st pauli',
  'greuther furth': 'greuther furth',
  'spvgg greuther furth': 'greuther furth',
  'furth': 'greuther furth',
  'hannover': 'hannover 96',
  'hannover 96': 'hannover 96',
  'energie cottbus': 'energie cottbus',
  'fc energie cottbus': 'energie cottbus',
  'cottbus': 'energie cottbus',
  'eintracht braunschweig': 'eintracht braunschweig',
  'braunschweig': 'eintracht braunschweig',
  'osnabruck': 'vfl osnabruck',
  'vfl osnabruck': 'vfl osnabruck',
  'dynamo dresden': 'dynamo dresden',
  'sg dynamo dresden': 'dynamo dresden',
  'dresden': 'dynamo dresden',
  'karlsruher sc': 'karlsruher sc',
  'karlsruhe': 'karlsruher sc',
  'ksc': 'karlsruher sc',
  'darmstadt': 'sv darmstadt 98',
  'darmstadt 98': 'sv darmstadt 98',
  'sv darmstadt 98': 'sv darmstadt 98',
  'holstein kiel': 'holstein kiel',
  'kiel': 'holstein kiel',
  'fortuna dusseldorf': 'fortuna dusseldorf',
  'dusseldorf': 'fortuna dusseldorf',
  'preussen munster': 'preussen munster',
  'sc preussen munster': 'preussen munster',
  'munster': 'preussen munster',
  'msv duisburg': 'msv duisburg',
  'duisburg': 'msv duisburg',
  'rot weiss essen': 'rot weiss essen',
  'rw essen': 'rot weiss essen',
  'rwe': 'rot weiss essen',
  'hansa rostock': 'hansa rostock',
  'fc hansa rostock': 'hansa rostock',
  'f c hansa rostock': 'hansa rostock',
  'alemannia aachen': 'alemannia aachen',
  'tsv alemannia aachen': 'alemannia aachen',
  'aachen': 'alemannia aachen',
  'wehen wiesbaden': 'wehen wiesbaden',
  'sv wehen wiesbaden': 'wehen wiesbaden',
  'viktoria koln': 'viktoria koln',
  'fc viktoria koln': 'viktoria koln',
  'saarbrucken': 'fc saarbrucken',
  'fc saarbrucken': 'fc saarbrucken',
  '1 fc saarbrucken': 'fc saarbrucken',
  'waldhof mannheim': 'waldhof mannheim',
  'sv waldhof mannheim': 'waldhof mannheim',
  'sc verl': 'sc verl',
  'verl': 'sc verl',
  'fc ingolstadt': 'fc ingolstadt',
  'fc ingolstadt 04': 'fc ingolstadt',
  'ingolstadt': 'fc ingolstadt',
  'jahn regensburg': 'jahn regensburg',
  'ssv jahn regensburg': 'jahn regensburg',
  'regensburg': 'jahn regensburg',
  'wurzburger kickers': 'wurzburger kickers',
  'fc wurzburger kickers': 'wurzburger kickers',
  'sv meppen': 'sv meppen',
  'meppen': 'sv meppen',
  'fortuna koln': 'fortuna koln',
  'sc fortuna koln': 'fortuna koln',
  'sonnenhof grossaspach': 'sonnenhof grossaspach',
  'sg sonnenhof grossaspach': 'sonnenhof grossaspach',
  'grossaspach': 'sonnenhof grossaspach',
  'tsv havelse': 'tsv havelse',
  'havelse': 'tsv havelse',
};

export function normalizeClubKey(rawClub) {
  const folded = String(rawClub || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!folded) return '';
  if (CLUB_ALIASES[folded]) return CLUB_ALIASES[folded];
  // Strip common club prefix/suffix abbreviations for consistent grouping
  const stripped = folded
    .replace(/^(1|fc|cf|sc|sv|sg|tsg|vfl|vfb|fsv|ac|as|ss|afc|cfc|fk|sk|rsc|rc|cd|ud|sd)\s+/g, '')
    .replace(/\s+(fc|cf|sc|afc|cfc|04|05|09|1899|1904)$/g, '')
    .trim();
  return CLUB_ALIASES[stripped] || stripped || folded;
}

export function extractClubsFromData(players, coaches) {
  const clubMap = new Map();

  function ensureClub(rawClub, league, fromCoach = false) {
    const clean = (rawClub || '').trim();
    const low = clean.toLowerCase();
    if (
      !clean ||
      low.includes('unknown') ||
      low.includes('verified via') ||
      low === 'free agent' ||
      low === 'vereinslos' ||
      low === 'unattached' ||
      low === 'without club' ||
      low === 'none'
    ) {
      return null;
    }
    const key = normalizeClubKey(clean);
    if (!key) return null;
    if (!clubMap.has(key)) {
      clubMap.set(key, {
        id: key,
        name: clean,
        league: league || '',
        coach: null,
        players: [],
        mediaPressure: inferClubMediaPressure(clean),
      });
    } else {
      const existing = clubMap.get(key);
      if (fromCoach && clean.length >= existing.name.length) {
        existing.name = clean;
      }
      if (!existing.league && league) {
        existing.league = league;
      }
    }
    return clubMap.get(key);
  }

  // Sort coaches newest-verified first so if an ex-coach was ever stale, the latest verified head coach wins
  const sortedCoaches = [...(coaches || [])].sort((a, b) =>
    String(b.lastCheckedAt || '').localeCompare(String(a.lastCheckedAt || ''))
  );
  for (const c of sortedCoaches) {
    const entry = ensureClub(c.club, c.league, true);
    if (entry && !entry.coach) entry.coach = c;
  }
  for (const p of players || []) {
    const entry = ensureClub(p.club, p.league, false);
    if (entry) entry.players.push(p);
  }

  return [...clubMap.values()].sort(
    (a, b) => (b.players.length + (b.coach ? 2 : 0)) - (a.players.length + (a.coach ? 2 : 0))
  );
}

export function resolveChemistryClubAndSquad(players, coaches, chemistryUi, candidate) {
  const clubs = extractClubsFromData(players, coaches);
  const activeClub = chemistryUi?.clubId
    ? clubs.find((c) => c.id === chemistryUi.clubId) || null
    : null;
  const candId = candidate?.id || null;
  const excluded = new Set(chemistryUi?.excludedSquadIds || []);

  if (activeClub) {
    const clubRoster = activeClub.players.filter((p) => p.id !== candId);
    const activeSquad = clubRoster.filter((p) => !excluded.has(p.id));
    return { clubs, activeClub, clubRoster, activeSquad, isClubMode: true };
  }

  const customSet = new Set(chemistryUi?.squadIds || []);
  const activeSquad = (players || []).filter((p) => p.id !== candId && customSet.has(p.id));
  return { clubs, activeClub: null, clubRoster: [], activeSquad, isClubMode: false };
}

export function getPlayerLeadershipScore(p) {
  if (p?.leadership && typeof p.leadership.score === 'number') return p.leadership.score;
  const tr = p?.traits || {};
  const acc = clamp(tr.accountability, 65);
  const cou = clamp(tr.courage, 65);
  const team = clamp(tr.teamOrientation, 65);
  const comp = clamp(tr.composure, 65);
  const med = clamp(tr.mediaDiscipline, 65);
  const vol = clamp(tr.volatility, 40);
  let raw = acc * 0.28 + cou * 0.24 + team * 0.22 + comp * 0.16 + med * 0.1;
  if (vol > 65) raw -= (vol - 65) * 0.35;
  return clamp(raw, 65);
}

export function computePairwiseChemistry(candidate, teammate, lang) {
  const ct = candidate?.traits || {};
  const tt = teammate?.traits || {};

  const cVol = clamp(ct.volatility, 40);
  const tVol = clamp(tt.volatility, 40);
  const cTeam = clamp(ct.teamOrientation, 70);
  const tTeam = clamp(tt.teamOrientation, 70);
  const cComp = clamp(ct.composure, 70);
  const tComp = clamp(tt.composure, 70);
  const cAcc = clamp(ct.accountability, 70);
  const tAcc = clamp(tt.accountability, 70);
  const cLead = getPlayerLeadershipScore(candidate);
  const tLead = getPlayerLeadershipScore(teammate);

  let score = 78;
  score += ((cTeam + tTeam) / 2 - 68) * 0.28;

  let reason;
  if (cVol >= 60 && tVol >= 60) {
    score -= 18;
    reason =
      lang === 'de'
        ? 'Beide Spieler zeigen hohe Impulsivität. In Rückständen steigt das Risiko für gegenseitige Gereiztheit.'
        : 'Both players carry elevated impulsivity. Risk of mutual frustration when trailing.';
  } else if (cLead >= 80 && tLead >= 80 && Math.min(cTeam, tTeam) < 62) {
    score -= 10;
    reason =
      lang === 'de'
        ? 'Zwei starke Alpha-Profile mit unterschiedlicher Team-Orientierung. Klare Rollenverteilung nötig.'
        : 'Two dominant leadership profiles with uneven team orientation. Requires clear hierarchy.';
  } else if (cVol <= 35 && tVol <= 35 && cAcc >= 75 && tAcc >= 75) {
    score += 10;
    reason =
      lang === 'de'
        ? 'Sehr hohe Harmonie. Beide bleiben unter Druck ruhig und übernehmen offen Verantwortung.'
        : 'Very high harmony. Both stay composed under pressure and own mistakes openly.';
  } else if (Math.abs(cVol - tVol) >= 35 && Math.max(cComp, tComp) >= 75) {
    score += 4;
    reason =
      lang === 'de'
        ? 'Ausgleichende Paarung. Ein ruhiger Stabilisator fängt emotionale Spitzen des anderen gut ab.'
        : 'Balancing pairing. One calm stabilizer offsets the emotional edge of the other.';
  } else if (Math.abs(cLead - tLead) >= 15 && Math.min(cTeam, tTeam) >= 70) {
    score += 5;
    reason =
      lang === 'de'
        ? 'Ergänzende Führungsverteilung. Beide arbeiten mannschaftsdienlich ohne Hierarchie-Reibung.'
        : 'Complementary leadership split. Both operate team-first without hierarchy friction.';
  } else {
    reason =
      lang === 'de'
        ? 'Solide Grundpassung im Kommunikationsstil und mannschaftlichen Anspruch.'
        : 'Solid baseline alignment in communication style and collective standards.';
  }

  const finalScore = clamp(score, 74);
  const status =
    finalScore >= 82
      ? 'harmony'
      : finalScore >= 68
        ? 'complementary'
        : finalScore >= 54
          ? 'tension'
          : 'friction';

  return {
    teammateId: teammate.id,
    teammateName: teammate.name,
    teammateInitials: teammate.initials,
    teammatePosition: teammate.position,
    teammateArchetype: teammate.archetype?.[lang] || '',
    score: finalScore,
    status,
    reason,
  };
}

export function computeLiveChemistry(candidate, coach, squad, mediaPressure, targetRole, lang) {
  if (!candidate) return null;

  const tr = candidate.traits || {};
  const courage = clamp(tr.courage, 65);
  const vol = clamp(tr.volatility, 40);
  const comp = clamp(tr.composure, 70);
  const team = clamp(tr.teamOrientation, 70);
  const acc = clamp(tr.accountability, 70);
  const media = clamp(tr.mediaDiscipline, 70);
  const age = Number(candidate.age || 24);
  const lossComp = clamp(candidate.contextEmotionality?.loss?.composure, comp);
  const leadScore = getPlayerLeadershipScore(candidate);

  const coachSignals = [];

  // 1. Coach Compatibility
  let coachFit;
  if (coach && coach.dimensions) {
    const d = coach.dimensions;
    const cProt = clamp(d.playerProtection, 70);
    const cDir = clamp(d.directness, 70);
    const cStr = clamp(d.tacticalStructure, 75);
    const cInt = clamp(d.emotionalIntensity, 55);
    const cComp = clamp(d.crisisComposure, 72);
    const cDev = clamp(d.developmentFocus, 72);

    let cf = 78;
    if (vol >= 62 && cProt < 62) {
      cf -= (vol - 55) * 0.45;
      coachSignals.push({
        type: 'watch',
        text:
          lang === 'de'
            ? `Erhöhte Impulsivität (${vol}) trifft auf geringen öffentlichen Schutz bei ${coach.name} (${cProt}).`
            : `Elevated impulsivity (${vol}) meets lower public protection from ${coach.name} (${cProt}).`,
      });
    }
    if (vol >= 62 && cInt >= 72) {
      cf -= 10;
      coachSignals.push({
        type: 'watch',
        text:
          lang === 'de'
            ? `Beide Seiten agieren hochemotional. In Druckphasen drohen offene Spannungen.`
            : `Both sides run emotionally hot. Elevated friction risk during tough spells.`,
      });
    }
    if (vol >= 60 && cProt >= 75 && cComp >= 72) {
      cf += 6;
      coachSignals.push({
        type: 'good',
        text:
          lang === 'de'
            ? `${coach.name} schützt Spieler öffentlich stark (${cProt}) und stabilisiert emotionale Phasen.`
            : `${coach.name} strongly protects players publicly (${cProt}) and absorbs emotional spikes.`,
      });
    }
    if (cStr >= 75) {
      cf += (team - 68) * 0.25 + (acc - 68) * 0.2;
      if (team >= 75) {
        coachSignals.push({
          type: 'good',
          text:
            lang === 'de'
              ? `Hohe Team-Orientierung (${team}) passt sehr gut zur klaren Struktur von ${coach.name} (${cStr}).`
              : `Strong team orientation (${team}) aligns cleanly with ${coach.name}'s tactical structure (${cStr}).`,
        });
      }
    }
    if (cDir >= 72) {
      cf += (acc - 65) * 0.22 + (courage - 65) * 0.12;
      if (acc < 58) {
        cf -= 9;
        coachSignals.push({
          type: 'watch',
          text:
            lang === 'de'
              ? `${coach.name} fordert direkte Selbstkritik (${cDir}), der Kandidat zeigt hier noch Luft (${acc}).`
              : `${coach.name} demands direct accountability (${cDir}) where the candidate scores lower (${acc}).`,
        });
      }
    }
    if (lossComp >= 70 && cComp >= 70) {
      cf += 5;
      coachSignals.push({
        type: 'good',
        text:
          lang === 'de'
            ? `Ruhige Krisen-Achse. Spieler (${lossComp}) und Trainer (${cComp}) bleiben nach Niederlagen sachlich.`
            : `Composed crisis axis. Both player (${lossComp}) and coach (${cComp}) stay calm after defeats.`,
      });
    } else if (lossComp < 48 && cComp < 58) {
      cf -= 11;
    }
    if (age <= 23 && cDev >= 75) {
      cf += 6;
      coachSignals.push({
        type: 'good',
        text:
          lang === 'de'
            ? `Junges Profil (${age}) profitiert vom hohen Entwicklungsfokus bei ${coach.name} (${cDev}).`
            : `Young profile (${age}) benefits directly from ${coach.name}'s high development focus (${cDev}).`,
      });
    }
    const pCode = classifyPlayerArchetype(candidate).primary.code;
    const cCode = classifyCoachArchetype(coach).primary.code;
    cf += getTypePairBonus(pCode, cCode);
    coachFit = clamp(cf, 72);
  } else {
    coachFit = clamp(Math.round(acc * 0.35 + team * 0.35 + comp * 0.3), 72);
  }

  // 2. Squad Pairwise Matrix & Overall Balance (honest null when 0 club teammates are in DB)
  const pairwise = (squad || [])
    .map((tm) => computePairwiseChemistry(candidate, tm, lang))
    .sort((a, b) => b.score - a.score);
  let squadFit = null;
  let beforeLeadership = null;
  let beforeVolatility = null;
  let afterLeadership = leadScore;
  let afterVolatility = vol;

  if (squad && squad.length > 0) {
    const avgLead = squad.reduce((a, p) => a + getPlayerLeadershipScore(p), 0) / squad.length;
    const avgVol = squad.reduce((a, p) => a + clamp(p.traits?.volatility, 40), 0) / squad.length;
    const avgPair = pairwise.reduce((a, pw) => a + pw.score, 0) / pairwise.length;

    beforeLeadership = Math.round(avgLead);
    beforeVolatility = Math.round(avgVol);
    afterLeadership = Math.round((avgLead * squad.length + leadScore) / (squad.length + 1));
    afterVolatility = Math.round((avgVol * squad.length + vol) / (squad.length + 1));

    let sf = avgPair;
    if (avgLead < 73 && leadScore >= 76) sf += 6;
    if (avgVol >= 54 && vol >= 60) sf -= 8;
    else if (avgVol >= 54 && comp >= 78 && vol <= 32) sf += 6;
    squadFit = clamp(sf, 74);
  }

  // 3. Club Environment & Target Role Fit
  let envBase;
  if (mediaPressure === 'extreme') {
    envBase = media * 0.42 + lossComp * 0.3 + (100 - vol) * 0.28;
  } else if (mediaPressure === 'calm') {
    envBase = courage * 0.3 + team * 0.3 + comp * 0.25 + media * 0.15;
  } else {
    envBase = media * 0.3 + comp * 0.3 + team * 0.25 + (100 - vol) * 0.15;
  }

  let roleFit;
  if (targetRole === 'leader') roleFit = leadScore * 0.65 + courage * 0.35;
  else if (targetRole === 'stabilizer') roleFit = comp * 0.45 + (100 - vol) * 0.3 + team * 0.25;
  else roleFit = courage * 0.5 + acc * 0.25 + clamp(100 - Math.abs(vol - 55), 65) * 0.25;

  const environmentFit = clamp(Math.round(envBase * 0.62 + roleFit * 0.38), 72);
  let overallFit;
  if (squadFit !== null) {
    overallFit = clamp(Math.round(coachFit * 0.4 + squadFit * 0.32 + environmentFit * 0.28), 72);
  } else if (coach && coach.dimensions) {
    overallFit = clamp(Math.round(coachFit * 0.58 + environmentFit * 0.42), 72);
  } else {
    overallFit = environmentFit;
  }
  const tier = overallFit >= 82 ? 'strong' : overallFit >= 68 ? 'viable' : overallFit >= 52 ? 'conditional' : 'risk';

  return {
    overallFit,
    coachFit,
    squadFit,
    environmentFit,
    roleFit: clamp(roleFit, 72),
    tier,
    pairwise,
    coachSignals,
    squadImpact: {
      beforeLeadership,
      afterLeadership,
      beforeVolatility,
      afterVolatility,
    },
  };
}
