/**
 * PitchSignal Scientific Psychometrics Engine
 * Grounded in:
 * - LIWC Psycholinguistics (Pennebaker et al.; Farrell, Laity, Laughlin, Oliver & Pennebaker, MIT Sloan 2025)
 * - Formulaic Language & Script-Break Analysis in Football PMIs (Antje Wilton 2019/2021; Kieran File 2012/2018)
 * - Continuous Big-Five Personality Dimensions from Language (Yarkoni 2010; Dai et al. 2022)
 */

const FORMULAIC_CLICHES = [
  /von spiel zu spiel/i,
  /schritt für schritt/i,
  /weiter hart arbeiten/i,
  /mund abwischen/i,
  /wichtige drei punkte/i,
  /am ende des tages/i,
  /alles reingeworfen/i,
  /alles gegeben/i,
  /nach vorne schauen/i,
  /kopf hoch/i,
  /auf uns selbst schauen/i,
  /jeder für jeden/i,
  /step by step/i,
  /game by game/i,
  /one game at a time/i,
  /keep working hard/i,
  /give 100/i,
  /at the end of the day/i,
  /three important points/i,
  /focus on the next/i,
  /credit to the opponent/i,
  /we have to keep going/i,
  /take the positives/i,
  /look forward to the next/i,
];

const NEGATION_RE =
  /\b(nicht|kein|keine|keinen|keinem|keiner|nie|niemals|nichts|not|never|no|nothing|don't|can't|won't|didn't|couldn't|shouldn't|isn't|aren't|haven't|hasn't)\b/gi;

const ABSOLUTE_RE =
  /\b(immer|nie|niemals|alles|völlig|komplett|absolut|gar nicht|jedes mal|überhaupt nicht|always|never|everything|completely|totally|absolutely|every single|entirely|nothing at all)\b/gi;

const WE_RE = /\b(wir|uns|unser|unsere|unserem|unseren|unserer|we|us|our|ourselves)\b/gi;
const I_RE = /\b(ich|mir|mich|mein|meine|meinem|meinen|meiner|i|me|my|myself)\b/gi;

function clamp(v, min = 0, max = 100) {
  const n = Number(v);
  if (Number.isNaN(n)) return Math.round((min + max) / 2);
  return Math.max(min, Math.min(max, Math.round(n)));
}

function norm(v, floor, ceil) {
  const n = Number(v);
  if (Number.isNaN(n)) return 50;
  return Math.max(0, Math.min(100, ((n - floor) / (ceil - floor)) * 100));
}

function countMatches(text, regex) {
  if (!text) return 0;
  const m = text.match(regex);
  return m ? m.length : 0;
}

/**
 * Deterministic LIWC-style psycholinguistic & Wilton Script-Break analysis directly from verified quotes.
 */
export function analyzePsycholinguistics(player) {
  const evidence = Array.isArray(player?.evidence) ? player.evidence : [];
  const totalQuotes = evidence.length;
  let totalWords = 0;
  let negCount = 0;
  let absCount = 0;
  let clicheQuotes = 0;
  let scriptBreakQuotes = 0;
  let highSignalQuotes = 0;
  let lossQuotes = 0;

  let weAll = 0;
  let iAll = 0;
  let weLoss = 0;
  let iLoss = 0;
  let weWin = 0;
  let iWin = 0;

  const contexts = new Set();
  const sourceTypes = new Set();

  for (const ev of evidence) {
    const q = String(
      ev?.quoteOriginal || ev?.quoteTranslatedDe || ev?.quoteTranslated || ev?.quote || ''
    ).trim();
    const words = q.match(/[A-Za-zÄÖÜäöüß']+/g) || [];
    totalWords += words.length;
    negCount += countMatches(q, NEGATION_RE);
    absCount += countMatches(q, ABSOLUTE_RE);

    const isCliche = FORMULAIC_CLICHES.some((re) => re.test(q));
    if (isCliche) clicheQuotes += 1;

    const ctx = ev?.context || 'pressure';
    contexts.add(ctx);
    if (ev?.sourceType) sourceTypes.add(ev.sourceType);
    if (ctx === 'loss') lossQuotes += 1;

    const isHighSignal = ctx === 'loss' || ctx === 'pressure';
    if (isHighSignal) highSignalQuotes += 1;
    if (!isCliche && (ctx === 'loss' || (ctx === 'pressure' && words.length >= 16))) {
      scriptBreakQuotes += 1;
    }

    const wC = countMatches(q, WE_RE);
    const iC = countMatches(q, I_RE);
    weAll += wC;
    iAll += iC;
    if (ctx === 'loss') {
      weLoss += wC;
      iLoss += iC;
    } else if (ctx === 'win') {
      weWin += wC;
      iWin += iC;
    }
  }

  const denomQuotes = Math.max(1, totalQuotes);
  const denomWords = Math.max(1, totalWords);

  const clicheRate = Math.round((clicheQuotes / denomQuotes) * 100);
  const highSignalShare = Math.round((highSignalQuotes / denomQuotes) * 100);
  const negationRate = Number(((negCount / denomWords) * 100).toFixed(1));
  const absoluteRate = Number(((absCount / denomWords) * 100).toFixed(1));

  const dirIdx = Number(player?.lexicon?.directnessIndex ?? 68);
  const acc = Number(player?.traits?.accountability ?? 68);

  // Script-Break Authenticity Index (Wilton 2019/2021): requires real defeat/pressure proof to score high
  const lossProofBonus = Math.min(20, lossQuotes * 7);
  let rawScriptBreak =
    (1 - clicheQuotes / denomQuotes) * 24 +
    (highSignalQuotes / denomQuotes) * 16 +
    norm(dirIdx, 54, 94) * 0.34 +
    norm(acc, 55, 95) * 0.12 +
    lossProofBonus;
  // Without any defeat quotes, cap Script-Break honestly (never claim 85+ script-break without crisis proof)
  if (lossQuotes === 0) rawScriptBreak = Math.min(rawScriptBreak, 68);
  const scriptBreakScore = clamp(rawScriptBreak, 18, 96);

  // Pronoun Shift after Defeats (Pennebaker / File): does "We" hold up after losses?
  const lossPronTotal = weLoss + iLoss;
  const winPronTotal = weWin + iWin;
  const lossWeRatio = lossPronTotal >= 2 ? Math.round((weLoss / lossPronTotal) * 100) : null;
  const winWeRatio = winPronTotal >= 2 ? Math.round((weWin / winPronTotal) * 100) : null;
  const lossWeShift = lossWeRatio !== null && winWeRatio !== null ? lossWeRatio - winWeRatio : null;

  // Longitudinal / Multi-Context Sample Reliability (respects Wilton's boundary against single-PMI overreach)
  const sampleBreadth = clamp(
    Math.min(40, totalQuotes * 4.5) +
      Math.min(30, contexts.size * 10) +
      Math.min(18, sourceTypes.size * 6) +
      Math.min(12, Math.round(totalWords / 35)),
    20,
    98
  );

  const scriptBreakTier =
    scriptBreakScore >= 76 ? 'high' : scriptBreakScore >= 56 ? 'moderate' : 'formulaic';

  return {
    totalQuotes,
    totalWords,
    lossQuotes,
    scriptBreakScore,
    scriptBreakTier,
    scriptBreakQuotes,
    clicheRate,
    highSignalShare,
    negationRate,
    absoluteRate,
    lossWeRatio,
    winWeRatio,
    lossWeShift,
    sampleBreadth,
    contextsCount: contexts.size,
  };
}

/**
 * Continuous Big-Five Personality Model (OCEAN) derived from behavioral traits + LIWC signals.
 * Calibrated honestly against pro-football baselines so quiet profiles do not get inflated Extraversion.
 */
export function computeBigFive(player, psychInput = null) {
  const psych = psychInput || analyzePsycholinguistics(player);
  const tr = player?.traits || {};
  const lx = player?.lexicon || {};
  const ce = player?.contextEmotionality || {};

  const acc = Number(tr.accountability ?? 68);
  const cou = Number(tr.courage ?? 68);
  const team = Number(tr.teamOrientation ?? 68);
  const comp = Number(tr.composure ?? 68);
  const med = Number(tr.mediaDiscipline ?? 68);
  const vol = Number(tr.volatility ?? 40);
  const dir = Number(lx.directnessIndex ?? 68);
  const weRatio = Number(lx.weRatio ?? 40);
  const lossComp = Number(ce?.loss?.composure ?? comp);
  const presComp = Number(ce?.pressure?.composure ?? comp);

  // Slight empirical penalty for excessive absolutist language under stress (Farrell et al. 2025)
  const absPenalty = psych.absoluteRate > 3.2 ? Math.min(5, (psych.absoluteRate - 3.2) * 1.4) : 0;

  // Conscientiousness (Gewissenhaftigkeit): standards, ownership, discipline
  const conscientiousness = clamp(
    acc * 0.46 + med * 0.24 + team * 0.16 + comp * 0.14 - absPenalty * 0.4,
    20,
    96
  );

  // Emotional Stability (inverse Neuroticism): passionate accountable captains are NOT fragile/neurotic
  const effVol = acc >= 84 && team >= 78 ? vol * 0.72 : vol;
  const emotionalStability = clamp(
    comp * 0.36 + (100 - effVol) * 0.3 + lossComp * 0.19 + presComp * 0.15 - absPenalty * 0.6,
    18,
    96
  );

  // Agreeableness (Team-Verträglichkeit): collective focus, protective loyalty, low ego friction
  const agreeableness = clamp(
    team * 0.54 + Math.min(100, weRatio * 1.5) * 0.18 + (100 - vol * 0.65) * 0.16 + med * 0.12,
    20,
    96
  );

  // Extraversion / Vocal Assertiveness (Führungs-Extraversion): strictly spread to match Vocal Presence!
  const extraversion = clamp(
    norm(cou, 58, 96) * 0.5 + norm(dir, 58, 92) * 0.38 + norm(acc, 56, 96) * 0.12,
    20,
    96
  );

  // Openness / Cognitive Adaptability (Reflektiertheit & Offenheit): unscripted reflection & learning mindset
  const openness = clamp(
    psych.scriptBreakScore * 0.42 + norm(acc, 52, 95) * 0.32 + norm(comp, 48, 94) * 0.26,
    22,
    96
  );

  return {
    conscientiousness,
    emotionalStability,
    agreeableness,
    extraversion,
    openness,
  };
}

/**
 * Global Risk-Nuance Classifier (fixes lumping principled vocal captains like Kimmich/Andrich
 * into the same generic "Moderate Risk" bucket as low-accountability ego/discipline risks).
 */
export function classifyRiskNuance(player) {
  const base = player?.riskLevel || 'low';
  const tr = player?.traits || {};
  const acc = Number(tr.accountability ?? 68);
  const team = Number(tr.teamOrientation ?? 68);

  if (base === 'high') {
    return {
      key: 'high',
      pillClass: 'pill-high',
      dotClass: 'high',
      lockerRisk: { en: 'Elevated', de: 'Erhöht' },
      governanceFriction: { en: 'High', de: 'Hoch' },
      label: { en: 'HIGH RISK', de: 'HOHES RISIKO' },
    };
  }
  if (base === 'moderate' && acc >= 84 && team >= 78) {
    return {
      key: 'friction',
      pillClass: 'pill-sky',
      dotClass: 'moderate',
      lockerRisk: { en: 'Low (High Loyalty)', de: 'Niedrig (Hohe Loyalität)' },
      governanceFriction: { en: 'Moderate (Vocal Standards)', de: 'Mittel (Klartext-Führung)' },
      label: { en: 'LEADERSHIP FRICTION', de: 'FÜHRUNGS-REIBUNG' },
    };
  }
  if (base === 'moderate') {
    return {
      key: 'moderate',
      pillClass: 'pill-moderate',
      dotClass: 'moderate',
      lockerRisk: { en: 'Moderate', de: 'Mittel' },
      governanceFriction: { en: 'Moderate', de: 'Mittel' },
      label: { en: 'MODERATE RISK', de: 'MITTLERES RISIKO' },
    };
  }
  return {
    key: 'low',
    pillClass: 'pill-low',
    dotClass: 'low',
    lockerRisk: { en: 'Low', de: 'Niedrig' },
    governanceFriction: { en: 'Low', de: 'Niedrig' },
    label: { en: 'LOW RISK', de: 'NIEDRIGES RISIKO' },
  };
}

export function computeCoachBigFive(coach, psychInput = null) {
  const psych = psychInput || analyzePsycholinguistics(coach);
  const d = coach?.dimensions || {};
  const prot = Number(d.playerProtection ?? 70);
  const dir = Number(d.directness ?? 70);
  const str = Number(d.tacticalStructure ?? 74);
  const inten = Number(d.emotionalIntensity ?? 58);
  const comp = Number(d.crisisComposure ?? 70);
  const dev = Number(d.developmentFocus ?? 72);

  return {
    conscientiousness: clamp(str * 0.5 + dir * 0.3 + comp * 0.2, 20, 96),
    emotionalStability: clamp(comp * 0.52 + (100 - inten) * 0.32 + prot * 0.16, 18, 96),
    agreeableness: clamp(prot * 0.56 + dev * 0.34 + (100 - inten * 0.45) * 0.1, 20, 96),
    extraversion: clamp(norm(dir, 54, 96) * 0.55 + norm(inten, 40, 95) * 0.45, 20, 96),
    openness: clamp(dev * 0.55 + psych.scriptBreakScore * 0.25 + comp * 0.2, 22, 96),
  };
}

export function computeCoachGrades(coach) {
  const d = coach?.dimensions || {};
  const prot = Number(d.playerProtection ?? 70);
  const dir = Number(d.directness ?? 70);
  const str = Number(d.tacticalStructure ?? 74);
  const inten = Number(d.emotionalIntensity ?? 58);
  const comp = Number(d.crisisComposure ?? 70);
  const dev = Number(d.developmentFocus ?? 72);

  let stab = prot * 0.36 + comp * 0.32 + dev * 0.2 + (100 - inten) * 0.12;
  if (inten >= 82 && prot < 60) stab -= 12;
  const stabilityScore = clamp(stab, 24, 96);
  const stabilityLabel =
    stabilityScore >= 81
      ? { en: 'ROOM STABILIZER', de: 'STABILISIEREND' }
      : stabilityScore >= 68
        ? { en: 'BALANCED', de: 'AUSGEWOGEN' }
        : stabilityScore >= 54
          ? { en: 'DEMANDING', de: 'FORDERND' }
          : { en: 'HIGH FRICTION', de: 'HOHE REIBUNG' };

  const clarityScore = clamp(dir * 0.44 + str * 0.38 + dev * 0.18, 28, 96);
  const clarityLabel =
    clarityScore >= 81
      ? { en: 'CLEAR STANDARDS', de: 'KLARE KANTE' }
      : clarityScore >= 68
        ? { en: 'STRUCTURED', de: 'STRUKTURIERT' }
        : { en: 'FLEXIBLE', de: 'FLEXIBEL' };

  return {
    stabilityScore,
    stabilityLabel,
    clarityScore,
    clarityLabel,
  };
}

export const BIG_FIVE_META = [
  {
    key: 'conscientiousness',
    short: 'C',
    color: 'var(--accent-emerald)',
    name: { en: 'Conscientiousness', de: 'Gewissenhaftigkeit' },
    desc: {
      en: 'Standards, accountability & self-discipline (top predictor of career longevity)',
      de: 'Anspruch, Verantwortung & Disziplin (stärkster Prädiktor für Konstanz)',
    },
  },
  {
    key: 'emotionalStability',
    short: 'S',
    color: 'var(--accent-sky)',
    name: { en: 'Emotional Stability', de: 'Emotionale Stabilität' },
    desc: {
      en: 'Composure & stress absorption under defeats and pressure (inv. Neuroticism)',
      de: 'Nervenstärke & Stressverarbeitung nach Niederlagen (inv. Neurotizismus)',
    },
  },
  {
    key: 'agreeableness',
    short: 'A',
    color: 'var(--accent-violet)',
    name: { en: 'Team Agreeableness', de: 'Team-Verträglichkeit' },
    desc: {
      en: 'Collective orientation, loyalty & locker-room glue vs. ego friction',
      de: 'Mannschaftsdienlichkeit, Loyalität & Kabinen-Zusammenhalt vs. Ego',
    },
  },
  {
    key: 'extraversion',
    short: 'E',
    color: 'var(--accent-canary)',
    name: { en: 'Leadership Extraversion', de: 'Führungs-Extraversion' },
    desc: {
      en: 'Vocal assertiveness, courage & willingness to take the mic under pressure',
      de: 'Verbale Präsenz, Durchsetzungsstärke & Wortführerschaft unter Druck',
    },
  },
  {
    key: 'openness',
    short: 'O',
    color: 'var(--accent-amber)',
    name: { en: 'Reflective Openness', de: 'Reflektiertheit & Offenheit' },
    desc: {
      en: 'Unscripted self-reflection & adaptability vs. rehearsed clichés',
      de: 'Ehrliche Selbstreflexion & Lernfähigkeit vs. trainierte Standardfloskeln',
    },
  },
];
