/**
 * PitchSignal Big-Five Club & Transfer Synergy Engine
 * Replaces astrology/guesswork with empirically grounded team-composition science:
 * - Mean Conscientiousness & Standard Alignment (Bell 2007 meta-analysis)
 * - Minimum Agreeableness & Emotional Stability Floor (locker-room trust & crisis absorption)
 * - Complementary Leadership Extraversion (vocal commanders paired with calm stabilizers)
 * - Coach–Player Behavioral Alignment (8x6 PitchSignal Archetype + Big-Five matrix)
 */

import { classifyCoachArchetype, classifyPlayerArchetype, getTypePairBonus } from './archetypes.js';
import { extractClubsFromData } from './chemistry.js';
import { computeBigFive } from './psychometrics.js';

function clamp(v, min = 0, max = 100) {
  const n = Number(v);
  if (Number.isNaN(n)) return Math.round((min + max) / 2);
  return Math.max(min, Math.min(max, Math.round(n)));
}

/**
 * Calibrated Letter Grade Scale (A+ through D) for Club & Transfer Synergy (empirical mean ~78).
 */
export function scoreToGrade(score) {
  const s = Number(score);
  if (Number.isNaN(s)) return '—';
  if (s >= 89) return 'A+';
  if (s >= 85) return 'A';
  if (s >= 81) return 'A-';
  if (s >= 76) return 'B+';
  if (s >= 71) return 'B';
  if (s >= 66) return 'B-';
  if (s >= 60) return 'C+';
  if (s >= 52) return 'C';
  if (s >= 44) return 'C-';
  return 'D';
}

/**
 * Aligned Letter Grade Scale for the strictly calibrated Leadership Index
 * (maps 1:1 with Captain >=82 [A+/A], Core >=67 [A-/B+], Emerging >=51 [B/B-], Individual <51 [C+..D]).
 */
export function leadershipToGrade(score) {
  const s = Number(score);
  if (Number.isNaN(s)) return '—';
  if (s >= 88) return 'A+';
  if (s >= 82) return 'A';
  if (s >= 75) return 'A-';
  if (s >= 67) return 'B+';
  if (s >= 59) return 'B';
  if (s >= 51) return 'B-';
  if (s >= 44) return 'C+';
  if (s >= 36) return 'C';
  if (s >= 28) return 'C-';
  return 'D';
}

/**
 * Aligned Letter Grade Scale for Pressure Resilience
 * (maps 1:1 with Proven >=80 [A+/A], Steady >=64 [A-/B+], Variable >=50 [B-/C+], Volatile <50 [C..D]).
 */
export function resilienceToGrade(score) {
  const s = Number(score);
  if (Number.isNaN(s)) return '—';
  if (s >= 88) return 'A+';
  if (s >= 80) return 'A';
  if (s >= 72) return 'A-';
  if (s >= 64) return 'B+';
  if (s >= 57) return 'B-';
  if (s >= 50) return 'C+';
  if (s >= 42) return 'C';
  if (s >= 34) return 'C-';
  return 'D';
}

export function gradeColor(grade) {
  if (!grade || grade === '—') return 'var(--text-muted)';
  if (grade === 'A+' || grade === 'A' || grade === 'A-') return 'var(--accent-emerald)';
  if (grade === 'B+' || grade === 'B') return 'var(--accent-sky)';
  if (grade === 'B-' || grade === 'C+') return 'var(--accent-amber)';
  return 'var(--accent-coral)';
}

export function gradeTone(grade) {
  if (!grade || grade === '—') return 'neutral';
  if (grade.startsWith('A')) return 'elite';
  if (grade === 'B+' || grade === 'B') return 'solid';
  if (grade === 'B-' || grade === 'C+') return 'watch';
  return 'friction';
}

/**
 * Big-Five Pairwise Psychological Synergy between two players.
 */
export function computePairSynergy(p1, p2, lang = 'de') {
  const b1 = computeBigFive(p1);
  const b2 = computeBigFive(p2);
  const t1 = p1?.traits || {};
  const t2 = p2?.traits || {};
  const v1 = clamp(t1.volatility, 0, 100);
  const v2 = clamp(t2.volatility, 0, 100);
  const acc1 = clamp(t1.accountability, 0, 100);
  const acc2 = clamp(t2.accountability, 0, 100);
  const team1 = clamp(t1.teamOrientation, 0, 100);
  const team2 = clamp(t2.teamOrientation, 0, 100);
  const comp1 = clamp(t1.composure, 0, 100);
  const comp2 = clamp(t2.composure, 0, 100);

  const meanC = (b1.conscientiousness + b2.conscientiousness) / 2;
  const gapC = Math.abs(b1.conscientiousness - b2.conscientiousness);
  const minA = Math.min(b1.agreeableness, b2.agreeableness);
  const minS = Math.min(b1.emotionalStability, b2.emotionalStability);
  const maxS = Math.max(b1.emotionalStability, b2.emotionalStability);
  const eDiff = Math.abs(b1.extraversion - b2.extraversion);
  const meanE = (b1.extraversion + b2.extraversion) / 2;

  const isFieryCommander1 = acc1 >= 86 && team1 >= 80 && v1 >= 55;
  const isFieryCommander2 = acc2 >= 86 && team2 >= 80 && v2 >= 55;
  const isCalmStabilizer1 = comp1 >= 76 && v1 <= 38 && team1 >= 76;
  const isCalmStabilizer2 = comp2 >= 76 && v2 <= 38 && team2 >= 76;

  // Centered around pro-football empirical baseline (C~78, A~74, S~67)
  let s = 68;
  s += (meanC - 78) * 0.72;
  s += (minA - 74) * 0.62;
  // Don't double-penalize a fiery commander paired with a calm stabilizer
  const effMinS =
    (isFieryCommander1 && isCalmStabilizer2) || (isFieryCommander2 && isCalmStabilizer1)
      ? Math.max(minS, 74)
      : minS;
  s += (effMinS - 67) * 0.42;

  if (gapC >= 14) {
    s -= (gapC - 12) * 0.55;
  }

  let relation = 'compatible';
  let reason;

  if (v1 >= 55 && v2 >= 55) {
    s -= Math.min(acc1, acc2) < 82 ? 18 : 9;
    relation = Math.min(acc1, acc2) < 82 ? 'friction' : 'wildcard';
    reason =
      lang === 'de'
        ? 'Beide laufen emotional heiß. In Rückständen oder Stressphasen droht gegenseitiges Hochschaukeln.'
        : 'Both run emotionally hot. Elevated risk of mutual escalation when trailing or under fire.';
  } else if (
    (isFieryCommander1 && isCalmStabilizer2) ||
    (isFieryCommander2 && isCalmStabilizer1)
  ) {
    s += 7;
    relation = 'anchor';
    reason =
      lang === 'de'
        ? 'Klassische Komplementär-Achse. Ein fordernder Antreiber trifft auf einen ruhigen Stabilisator.'
        : 'Classic complementary axis. A demanding vocal driver pairs with a calm room stabilizer.';
  } else if (b1.extraversion >= 82 && b2.extraversion >= 82 && minA < 76) {
    s -= 12;
    relation = 'friction';
    reason =
      lang === 'de'
        ? 'Zwei dominante Wortführer bei enger Team-Verträglichkeit. Klare Hierarchie-Absprache nötig.'
        : 'Two dominant voices with tighter agreeableness. Requires explicit leadership boundaries.';
  } else if (gapC >= 18) {
    relation = 'wildcard';
    reason =
      lang === 'de'
        ? 'Deutliche Lücke im Leistungsanspruch (Gewissenhaftigkeit). Kann im Trainingsalltag Reibung erzeugen.'
        : 'Noticeable gap in daily accountability standards (Conscientiousness). Can breed quiet resentment.';
  } else if (eDiff >= 10 && eDiff <= 26 && minA >= 74 && meanC >= 78) {
    s += 7;
    relation = 'anchor';
    reason =
      lang === 'de'
        ? 'Starke Rollen-Ergänzung. Hoher gemeinsamer Standard bei natürlicher Führungsverteilung.'
        : 'High-trust complementary roles. Shared daily standards with natural leadership split.';
  } else if (meanC >= 82 && minA >= 76 && minS >= 74) {
    s += 5;
    relation = 'anchor';
    reason =
      lang === 'de'
        ? 'Hochstabile Vertrauens-Achse. Beide bleiben unter Druck sachlich und mannschaftsdienlich.'
        : 'High-stability trust axis. Both stay composed, accountable, and team-first under pressure.';
  } else if (meanE < 65) {
    s -= 6.5;
    relation = 'neutral';
    reason =
      lang === 'de'
        ? 'Reibungsarm, aber sehr ruhig. Im Rückstand fehlt dieser Paarung eine laute Zugkraft.'
        : 'Low-friction but quiet pairing. Needs an external vocal leader when games tighten.';
  } else if (Math.abs(v1 - v2) >= 25 && maxS >= 76 && Math.min(team1, team2) >= 75) {
    s += 5;
    relation = 'compatible';
    reason =
      lang === 'de'
        ? 'Guter Temperatur-Ausgleich. Emotionale Spitzen werden durch ruhige Präsenz aufgefangen.'
        : 'Healthy temperature balance. Emotional spikes are absorbed by steady composure.';
  } else {
    reason =
      lang === 'de'
        ? 'Solide psychologische Grundpassung in Anspruch und Team-Orientierung.'
        : 'Solid baseline alignment in daily standards and collective focus.';
  }

  const score = clamp(s, 22, 98);
  const grade = scoreToGrade(score);
  if (score >= 81) relation = 'anchor';
  else if (score >= 71) relation = 'compatible';
  else if (score >= 60) relation = 'neutral';
  else if (score >= 50) relation = 'wildcard';
  else relation = 'friction';

  return {
    teammateId: p2.id,
    teammateName: p2.name,
    teammateInitials: p2.initials,
    teammatePosition: p2.position,
    score,
    grade,
    color: gradeColor(grade),
    relation,
    reason,
  };
}

/**
 * Behavioral Coach–Player Synergy (Big-Five + 8x6 PitchSignal Archetype matrix).
 */
export function computeCoachPlayerSynergy(player, coach, lang = 'de') {
  const b = computeBigFive(player);
  if (!coach || !coach.dimensions) {
    const fallback = clamp(
      68 + (b.conscientiousness - 78) * 0.6 + (b.agreeableness - 74) * 0.5 + (b.emotionalStability - 68) * 0.4,
      25,
      96
    );
    const grade = scoreToGrade(fallback);
    return {
      score: fallback,
      grade,
      color: gradeColor(grade),
      reason:
        lang === 'de'
          ? 'Bewertet ohne spezifisches Trainer-Profil (Baseline aus Gewissenhaftigkeit und Stabilität).'
          : 'Scored without a specific head coach profile (baseline from conscientiousness and stability).',
    };
  }

  const d = coach.dimensions;
  const tr = player?.traits || {};
  const vol = clamp(tr.volatility, 0, 100);
  const team = clamp(tr.teamOrientation, 0, 100);
  const acc = clamp(tr.accountability, 0, 100);
  const comp = clamp(tr.composure, 0, 100);

  const cProt = clamp(d.playerProtection, 0, 100);
  const cDir = clamp(d.directness, 0, 100);
  const cStr = clamp(d.tacticalStructure, 0, 100);
  const cInt = clamp(d.emotionalIntensity, 0, 100);
  const cComp = clamp(d.crisisComposure, 0, 100);

  let s = 70;
  s += (acc - 78) * 0.5 + (team - 78) * 0.46 + (comp - 74) * 0.3;

  let reason =
    lang === 'de'
      ? `Stimmige Arbeitsachse mit ${coach.name} in Anspruch und Kommunikation.`
      : `Clean working alignment with ${coach.name} on standards and communication.`;

  if (vol >= 56 && cInt >= 70) {
    s -= acc < 84 ? 15 : 6;
    reason =
      lang === 'de'
        ? `Hohe Reibungsenergie mit ${coach.name}. Beide Seiten agieren in Stressphasen emotional.`
        : `High emotional friction with ${coach.name}. Both sides run hot in pressure spells.`;
  } else if (vol >= 56 && cProt < 66) {
    s -= (vol - 50) * 0.55;
    reason =
      lang === 'de'
        ? `${coach.name} schützt öffentlich weniger stark (${cProt}), was bei impulsiven Phasen riskant ist.`
        : `${coach.name} offers lower public shielding (${cProt}), raising friction risk during spikes.`;
  } else if (vol >= 52 && cProt >= 76 && cComp >= 74) {
    s += 5.5;
    reason =
      lang === 'de'
        ? `${coach.name} fängt emotionale Spitzen ruhig auf und schützt den Spieler öffentlich.`
        : `${coach.name} absorbs emotional spikes calmly and shields the player in public.`;
  }

  if (cStr >= 78) {
    if (team >= 80) s += 4.5;
    else if (team < 72) {
      s -= 8;
      reason =
        lang === 'de'
          ? `${coach.name} verlangt strikte kollektive Disziplin, wo der Spieler individuellere Züge zeigt.`
          : `${coach.name} demands strict collective structure where the player leans more individual.`;
    }
  }
  if (cDir >= 74 && acc < 72) {
    s -= 10;
    reason =
      lang === 'de'
        ? `Direkte Fehlerkultur bei ${coach.name} trifft auf ausbaufähige Selbstkritik beim Spieler.`
        : `Direct accountability culture under ${coach.name} meets lower self-critique from the player.`;
  }
  if (comp >= 78 && cComp >= 76) {
    s += 4.5;
    if (acc >= 82 && team >= 80) {
      reason =
        lang === 'de'
          ? `Elite-Vertrauensachse mit ${coach.name}. Beide bleiben auch nach Niederlagen sachlich und klar.`
          : `Elite trust alignment with ${coach.name}. Both stay calm and clear after setbacks.`;
    }
  }

  // Sync with 8x6 PitchSignal Archetype compatibility matrix
  const pCode = classifyPlayerArchetype(player).primary.code;
  const cCode = classifyCoachArchetype(coach).primary.code;
  s += getTypePairBonus(pCode, cCode) * 0.65;

  const score = clamp(s, 25, 98);
  const grade = scoreToGrade(score);
  return { score, grade, color: gradeColor(grade), reason };
}

/**
 * Computes full Club Room Synergy Profile (inspired by Zodiac GM clarity, powered by Big-Five + LIWC).
 */
export function computeClubSynergy(club, lang = 'de') {
  const roster = Array.isArray(club?.players) ? club.players : [];
  const coach = club?.coach || null;
  if (!roster.length) {
    return null;
  }

  // Pairwise synergy matrix for every player in the club
  const playerNodes = roster.map((p) => {
    const others = roster.filter((o) => o.id !== p.id);
    const pairs = others.map((o) => computePairSynergy(p, o, lang));
    const avgTeammate = pairs.length
      ? pairs.reduce((sum, x) => sum + x.score, 0) / pairs.length
      : 72;
    const coachFit = computeCoachPlayerSynergy(p, coach, lang);
    const roomScore = Math.round(avgTeammate * 0.68 + coachFit.score * 0.32);
    const b5 = computeBigFive(p);
    const arch = classifyPlayerArchetype(p);
    const tr = p.traits || {};
    const isVolatileEgo = clamp(tr.volatility, 0, 100) >= 58 && clamp(tr.accountability, 0, 100) < 82;

    // Group into clear Zodiac-GM-style visual clusters: CORE | BRIDGE | WILDCARD
    let cluster = 'bridge';
    if (isVolatileEgo || roomScore < 66 || coachFit.score < 64) {
      cluster = 'wildcard';
    } else if (roomScore >= 78 && coachFit.score >= 76) {
      cluster = 'core';
    }

    return {
      player: p,
      id: p.id,
      name: p.name,
      initials: p.initials,
      position: p.position,
      archetype: arch.primary,
      secondaryArchetype: arch.secondary,
      bigFive: b5,
      avgTeammate: Math.round(avgTeammate),
      coachScore: coachFit.score,
      coachGrade: coachFit.grade,
      roomScore,
      roomGrade: scoreToGrade(roomScore),
      cluster,
      pairs,
    };
  });

  // Sort players inside the room: CORE first, then BRIDGE, then WILDCARD (by roomScore desc)
  const clusterOrder = { core: 0, bridge: 1, wildcard: 2 };
  playerNodes.sort(
    (a, b) => clusterOrder[a.cluster] - clusterOrder[b.cluster] || b.roomScore - a.roomScore
  );

  // Aggregate unique pairs
  const allPairScores = [];
  for (let i = 0; i < roster.length; i += 1) {
    for (let j = i + 1; j < roster.length; j += 1) {
      allPairScores.push(computePairSynergy(roster[i], roster[j], lang).score);
    }
  }

  const coreScore = allPairScores.length
    ? Math.round(allPairScores.reduce((a, b) => a + b, 0) / allPairScores.length)
    : 70;
  const coachScore = Math.round(
    playerNodes.reduce((a, n) => a + n.coachScore, 0) / playerNodes.length
  );

  // Big-Five Room Floor (Bell 2007: mean C + bottom-2 emotional stability floor + leadership voice presence)
  const meanC =
    playerNodes.reduce((a, n) => a + n.bigFive.conscientiousness, 0) / playerNodes.length;
  const meanA = playerNodes.reduce((a, n) => a + n.bigFive.agreeableness, 0) / playerNodes.length;
  const sortedS = [...playerNodes.map((n) => n.bigFive.emotionalStability)].sort((a, b) => a - b);
  const floorCount = Math.min(2, sortedS.length);
  const emoFloor = sortedS.slice(0, floorCount).reduce((a, b) => a + b, 0) / floorCount;
  const maxE = Math.max(...playerNodes.map((n) => n.bigFive.extraversion));

  const voiceAdj = maxE >= 82 ? 4 : maxE < 75 ? -7 : 0;
  const hotEgos = playerNodes.filter(
    (n) =>
      clamp(n.player?.traits?.volatility, 0, 100) >= 58 &&
      clamp(n.player?.traits?.accountability, 0, 100) < 82
  ).length;

  const stabilityScore = clamp(
    66 + (meanC - 77) * 0.85 + (emoFloor - 66) * 0.75 + voiceAdj - hotEgos * 8.5,
    22,
    98
  );

  const overallScore = clamp(
    coreScore * 0.44 + coachScore * 0.3 + stabilityScore * 0.26,
    24,
    98
  );

  // Composition counts (clear room architecture line like "2 Leader · 3 Stabilisatoren · 1 Wildcard")
  const leaderCount = playerNodes.filter((n) => ['CMD', 'SPK'].includes(n.archetype.code)).length;
  const stabilizerCount = playerNodes.filter((n) =>
    ['ANC', 'ARC', 'PRO', 'GRD'].includes(n.archetype.code)
  ).length;
  const wildcardCount = playerNodes.filter((n) => n.cluster === 'wildcard').length;
  const coreClusterCount = playerNodes.filter((n) => n.cluster === 'core').length;

  // Crisp 1-line Room Verdict (Zodiac-GM sharpness, zero fluff)
  let headline;
  let gapDiagnosis;
  if (overallScore >= 85 && wildcardCount === 0) {
    headline =
      lang === 'de'
        ? 'Diese Achse spricht eine Sprache.'
        : 'This core already speaks the same language.';
    gapDiagnosis =
      lang === 'de'
        ? 'Hoher gemeinsamer Leistungsanspruch ohne erkennbaren Reibungs-Pol im Kern.'
        : 'High shared daily standards with zero structural friction in the core.';
  } else if (wildcardCount >= 2 || overallScore < 64) {
    const wcNames = playerNodes
      .filter((n) => n.cluster === 'wildcard')
      .slice(0, 2)
      .map((n) => n.name)
      .join(' & ');
    headline =
      lang === 'de'
        ? 'Ungelöste Reibung bremst die Kabine.'
        : 'Unresolved friction drags the room down.';
    gapDiagnosis =
      lang === 'de'
        ? `Reibungs-Pole um ${wcNames} senken den Krisen-Boden. Ein ruhiger Kommandant oder Anker würde sofort stabilisieren.`
        : `Friction around ${wcNames} lowers the crisis floor. Adding a composed commander or anchor would stabilize immediately.`;
  } else if (leaderCount === 0 || maxE < 76) {
    headline =
      lang === 'de'
        ? 'Ruhige Basis – es fehlt ein klarer Wortführer.'
        : 'Steady room – missing a vocal alpha voice.';
    gapDiagnosis =
      lang === 'de'
        ? 'Gute Team-Verträglichkeit, aber bei Rückständen fehlt ein lauter Kommandant (CMD) als Zugpferd.'
        : 'Healthy agreeableness, but lacks a loud Commander (CMD) to pull the room through adversity.';
  } else if (wildcardCount === 1) {
    const wcName = playerNodes.find((n) => n.cluster === 'wildcard')?.name || '';
    headline =
      lang === 'de'
        ? 'Starker Kern mit einer klaren Wildcard.'
        : 'Strong core carrying one clear wildcard.';
    gapDiagnosis =
      lang === 'de'
        ? `Der Kern harmoniert sauber mit ${coach ? coach.name : 'dem Trainer'}, aber ${wcName} verlangt klare Führung in Druckphasen.`
        : `The core aligns cleanly with ${coach ? coach.name : 'the coach'}, while ${wcName} demands active management under pressure.`;
  } else {
    headline =
      lang === 'de'
        ? 'Solide Struktur mit Ausbaupotenzial an der Spitze.'
        : 'Solid room structure with upside at the top.';
    gapDiagnosis =
      lang === 'de'
        ? 'Solide mannschaftliche Basis. Ein gezielter A-Level-Führungsspieler hebt die Kabine spürbar.'
        : 'Solid collective floor. One targeted A-grade leadership signing lifts the whole unit.';
  }

  const overallGrade = scoreToGrade(overallScore);
  const coreGrade = scoreToGrade(coreScore);
  const coachGrade = scoreToGrade(coachScore);
  const stabilityGrade = scoreToGrade(stabilityScore);

  return {
    clubId: club.id,
    clubName: club.name,
    league: club.league || '',
    coach,
    coachArchetype: coach ? classifyCoachArchetype(coach).primary : null,
    playerCount: roster.length,
    overallScore,
    overallGrade,
    overallColor: gradeColor(overallGrade),
    coreScore,
    coreGrade,
    coreColor: gradeColor(coreGrade),
    coachScore,
    coachGrade,
    coachColor: gradeColor(coachGrade),
    stabilityScore,
    stabilityGrade,
    stabilityColor: gradeColor(stabilityGrade),
    meanConscientiousness: Math.round(meanC),
    meanAgreeableness: Math.round(meanA),
    emotionalFloor: Math.round(emoFloor),
    counts: {
      core: coreClusterCount,
      bridge: playerNodes.filter((n) => n.cluster === 'bridge').length,
      wildcard: wildcardCount,
      leaders: leaderCount,
      stabilizers: stabilizerCount,
    },
    headline,
    gapDiagnosis,
    players: playerNodes,
  };
}

export function normalizeLeagueKey(rawLeague) {
  const low = String(rawLeague || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!low) return 'other';
  if (low.includes('bundesliga') && low.includes('2')) return 'bundesliga2';
  if (low.includes('3.') && low.includes('liga')) return '3-liga';
  if (low === '3 liga' || low === '3-liga' || low === '3.liga') return '3-liga';
  if (low.includes('bundesliga') && low.includes('3')) return '3-liga';
  if (low.includes('bundesliga')) return 'bundesliga';
  return low.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other';
}

/**
 * Dynamically extracts all leagues present in the workspace (>= 1 club with >= 3 stored players).
 */
export function extractLeaguesFromData(players, coaches) {
  const clubs = extractClubsFromData(players, coaches).filter((c) => c.players.length >= 3);
  const map = new Map();
  for (const cl of clubs) {
    const key = normalizeLeagueKey(cl.league);
    const displayName =
      key === 'bundesliga'
        ? 'Bundesliga'
        : key === 'bundesliga2'
          ? '2. Bundesliga'
          : key === '3-liga'
            ? '3. Liga'
            : cl.league || 'Other';
    if (!map.has(key)) {
      map.set(key, { id: key, name: displayName, clubCount: 0, playerCount: 0 });
    }
    const entry = map.get(key);
    entry.clubCount += 1;
    entry.playerCount += cl.players.length;
  }
  const LEAGUE_PRIORITY = {
    bundesliga: 1,
    bundesliga2: 2,
    '3-liga': 3,
    'premier-league': 4,
    laliga: 5,
    'serie-a': 6,
    'ligue-1': 7,
  };
  return [...map.values()].sort(
    (a, b) =>
      b.clubCount - a.clubCount ||
      (LEAGUE_PRIORITY[a.id] || 99) - (LEAGUE_PRIORITY[b.id] || 99) ||
      b.playerCount - a.playerCount ||
      a.name.localeCompare(b.name)
  );
}

/**
 * Ranks all clubs with >= 3 stored players for any league key (or 'all').
 */
export function computeLeagueSynergyRankings(players, coaches, lang = 'de', leagueFilter = 'bundesliga') {
  const clubs = extractClubsFromData(players, coaches).filter((c) => c.players.length >= 3);
  const filterKey = leagueFilter === 'all' ? 'all' : normalizeLeagueKey(leagueFilter);
  const filtered =
    filterKey === 'all'
      ? clubs
      : clubs.filter((c) => normalizeLeagueKey(c.league) === filterKey);

  const pool = filtered.length >= 1 ? filtered : filterKey === 'all' ? clubs : [];
  const evaluated = pool
    .map((cl) => computeClubSynergy(cl, lang))
    .filter(Boolean)
    .sort((a, b) => b.overallScore - a.overallScore || b.coreScore - a.coreScore);

  const total = evaluated.length;
  return evaluated.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
    totalRanked: total,
  }));
}

/**
 * Unified Club Media Environment Grade (Big-Five stability + media discipline).
 */
export function computeEnvironmentSynergy(player, mediaPressure = 'moderate') {
  const b = computeBigFive(player);
  const tr = player?.traits || {};
  const med = clamp(tr.mediaDiscipline, 0, 100);
  const vol = clamp(tr.volatility, 0, 100);
  const lossComp = clamp(player?.contextEmotionality?.loss?.composure ?? tr.composure, 0, 100);

  let s;
  if (mediaPressure === 'extreme') {
    s = med * 0.36 + b.emotionalStability * 0.34 + lossComp * 0.18 + (100 - vol) * 0.12;
  } else if (mediaPressure === 'calm') {
    s = b.conscientiousness * 0.36 + b.agreeableness * 0.34 + b.emotionalStability * 0.2 + med * 0.1;
  } else {
    s = med * 0.28 + b.emotionalStability * 0.32 + b.conscientiousness * 0.22 + b.agreeableness * 0.18;
  }
  const score = clamp(s, 28, 96);
  const grade = scoreToGrade(score);
  return { score, grade, color: gradeColor(grade) };
}

/**
 * Unified Before -> After Transfer & Swap Impact Simulator (ONE single mathematical truth).
 */
export function simulateTransferImpact(
  activeClub,
  leagueRankings,
  candidate,
  excludedIds = [],
  coachOverride = null,
  lang = 'de',
  mediaPressure = 'moderate',
  customSquad = null
) {
  if (!candidate) return null;

  const excluded = new Set(excludedIds || []);
  const coach = coachOverride || activeClub?.coach || null;

  const hasClub = Boolean(activeClub && activeClub.players?.length >= 2);
  const beforeSyn = hasClub ? computeClubSynergy({ ...activeClub, coach }, lang) : null;

  const afterRoster = hasClub
    ? activeClub.players.filter((p) => p.id !== candidate.id && !excluded.has(p.id))
    : (customSquad || []).filter((p) => p.id !== candidate.id);

  const afterSyn =
    hasClub && afterRoster.length > 0
      ? computeClubSynergy({ ...activeClub, coach, players: [...afterRoster, candidate] }, lang)
      : null;

  // League rank BEFORE vs AFTER (matched strictly to the club's own league table, e.g. 18 Bundesliga clubs)
  const leagueList = leagueRankings || [];
  const totalClubs = leagueList.length;
  const beforeIdx = activeClub ? leagueList.findIndex((r) => r.clubId === activeClub.id) : -1;
  const beforeRank = beforeIdx >= 0 ? beforeIdx + 1 : null;

  let afterRank = null;
  if (totalClubs > 0 && beforeRank !== null && afterSyn) {
    const others = leagueList.filter((r) => r.clubId !== activeClub.id);
    const higherCount = others.filter((r) => r.overallScore > afterSyn.overallScore).length;
    afterRank = higherCount + 1;
  }

  const scoreDelta = beforeSyn && afterSyn ? afterSyn.overallScore - beforeSyn.overallScore : 0;
  const rankDelta = beforeRank !== null && afterRank !== null ? beforeRank - afterRank : 0;

  // Concrete teammate connections grouped cleanly (A+/A/B+ vs B/B- vs C+/C/D)
  const pairs = afterRoster
    .map((tm) => computePairSynergy(candidate, tm, lang))
    .sort((a, b) => b.score - a.score);

  const strongLinks = pairs.filter((p) => p.score >= 76);
  const solidLinks = pairs.filter((p) => p.score >= 66 && p.score < 76);
  const frictionLinks = pairs.filter((p) => p.score < 66);

  const coachMatch = computeCoachPlayerSynergy(candidate, coach, lang);
  const envMatch = computeEnvironmentSynergy(candidate, mediaPressure);

  // Unified Squad Fit directly from the exact Big-Five pairwise grades shown to the user
  let squadMatch = null;
  if (pairs.length > 0) {
    const avgPair = pairs.reduce((sum, p) => sum + p.score, 0) / pairs.length;
    // Account for severe D-level wildcards cleanly
    const severeCount = pairs.filter((p) => p.score < 48).length;
    const squadScore = clamp(avgPair - severeCount * 2.5, 25, 98);
    const squadGrade = scoreToGrade(squadScore);
    squadMatch = { score: squadScore, grade: squadGrade, color: gradeColor(squadGrade) };
  }

  // Unified Overall Transfer Fit (100% consistent with Coach, Squad, and Environment grades)
  const overallScore = squadMatch
    ? clamp(coachMatch.score * 0.36 + squadMatch.score * 0.44 + envMatch.score * 0.2, 26, 98)
    : clamp(coachMatch.score * 0.62 + envMatch.score * 0.38, 26, 98);
  const overallGrade = scoreToGrade(overallScore);
  const overallMatch = { score: overallScore, grade: overallGrade, color: gradeColor(overallGrade) };

  // Sharp, human 2-sentence Transfer Callout (ZERO raw numeric ratings in prose!)
  const strongNames = strongLinks.slice(0, 4).map((p) => p.teammateName);
  const frictionNames = frictionLinks.slice(0, 2).map((p) => p.teammateName);

  let impactLabel;
  let impactTone;
  if (scoreDelta >= 4) {
    impactLabel = lang === 'de' ? 'KLARES UPGRADE' : 'CLEAR UPGRADE';
    impactTone = 'var(--accent-emerald)';
  } else if (scoreDelta >= 1) {
    impactLabel = lang === 'de' ? 'LEICHTES UPGRADE' : 'SLIGHT UPGRADE';
    impactTone = 'var(--accent-emerald)';
  } else if (scoreDelta >= -2) {
    impactLabel = lang === 'de' ? 'STABIL' : 'STEADY';
    impactTone = 'var(--accent-sky)';
  } else if (scoreDelta >= -6) {
    impactLabel = lang === 'de' ? 'LEICHTE REIBUNG' : 'MILD DIP';
    impactTone = 'var(--accent-amber)';
  } else {
    impactLabel = lang === 'de' ? 'SYNERGIE-WARNUNG' : 'SYNERGY WARNING';
    impactTone = 'var(--accent-coral)';
  }

  let verdictLine = '';
  if (lang === 'de') {
    const parts = [];
    if (strongNames.length) {
      parts.push(
        `${candidate.name} verbindet stark mit ${strongNames.join(', ')}${coach && coachMatch.score >= 76 ? ` und Trainer ${coach.name} (${coachMatch.grade})` : ''}.`
      );
    } else if (coach) {
      parts.push(`Trainer-Passung mit ${coach.name} liegt bei ${coachMatch.grade}.`);
    }
    if (frictionNames.length) {
      parts.push(
        `Wildcard und Spannungsfeld entstehen vor allem mit ${frictionNames.join(' und ')}${coach && coachMatch.score < 66 ? ` sowie mit Trainer ${coach.name} (${coachMatch.grade})` : ''}.`
      );
    } else if (coach && coachMatch.score < 66) {
      parts.push(`Einziger klarer Reibungspunkt ist die ${coachMatch.grade}-Passung mit Trainer ${coach.name}.`);
    } else if (activeClub) {
      parts.push(`Kein struktureller Reibungs-Pol im gespeicherten ${activeClub.name}-Kern.`);
    }
    verdictLine = parts.join(' ');
  } else {
    const parts = [];
    if (strongNames.length) {
      parts.push(
        `${candidate.name} connects strongly with ${strongNames.join(', ')}${coach && coachMatch.score >= 76 ? ` and Coach ${coach.name} (${coachMatch.grade})` : ''}.`
      );
    } else if (coach) {
      parts.push(`Coach alignment with ${coach.name} grades at ${coachMatch.grade}.`);
    }
    if (frictionNames.length) {
      parts.push(
        `Wildcard friction appears alongside ${frictionNames.join(' and ')}${coach && coachMatch.score < 66 ? ` plus Coach ${coach.name} (${coachMatch.grade})` : ''}.`
      );
    } else if (coach && coachMatch.score < 66) {
      parts.push(`Main watchpoint is the ${coachMatch.grade} alignment with Coach ${coach.name}.`);
    } else if (activeClub) {
      parts.push(`Zero structural friction poles inside the stored ${activeClub.name} core.`);
    }
    verdictLine = parts.join(' ');
  }

  return {
    before: beforeSyn,
    after: afterSyn,
    beforeRank,
    afterRank,
    totalClubs,
    scoreDelta,
    rankDelta,
    overallMatch,
    coachMatch,
    squadMatch,
    envMatch,
    pairs,
    strongLinks,
    solidLinks,
    frictionLinks,
    impactLabel,
    impactTone,
    verdictLine,
    departuresCount: excluded.size,
  };
}
