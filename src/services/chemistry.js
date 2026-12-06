function clamp(val, def = 65) {
  const n = Number(val);
  if (Number.isNaN(n)) return def;
  return Math.max(0, Math.min(100, Math.round(n)));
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

  const signals = { positive: [], watch: [] };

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
      signals.watch.push(
        lang === 'de'
          ? `Erhöhte Impulsivität (${vol}/100) trifft auf geringen öffentlichen Spielerschutz bei ${coach.name} (${cProt}/100).`
          : `Elevated impulsivity (${vol}/100) clashes with lower public player protection from ${coach.name} (${cProt}/100).`
      );
    }
    if (vol >= 62 && cInt >= 72) {
      cf -= 10;
      signals.watch.push(
        lang === 'de'
          ? `Beide Seiten zeigen hohe emotionale Intensität. In Druckphasen steigt das Konfliktpotenzial.`
          : `Both sides carry high emotional intensity. Risk of tension during difficult spells.`
      );
    }
    if (vol >= 60 && cProt >= 75 && cComp >= 72) {
      cf += 6;
      signals.positive.push(
        lang === 'de'
          ? `${coach.name} bietet hohen öffentlichen Schutz (${cProt}/100) und fängt emotionale Spitzen gut ab.`
          : `${coach.name} provides strong public protection (${cProt}/100) to balance emotional spikes.`
      );
    }
    if (cStr >= 75) {
      cf += (team - 68) * 0.25 + (acc - 68) * 0.2;
      if (team >= 75) {
        signals.positive.push(
          lang === 'de'
            ? `Hohe Team-Orientierung (${team}/100) passt sehr gut zur klaren Struktur von ${coach.name} (${cStr}/100).`
            : `Strong team orientation (${team}/100) aligns cleanly with ${coach.name}'s tactical structure (${cStr}/100).`
        );
      } else if (team < 62) {
        signals.watch.push(
          lang === 'de'
            ? `Strukturstarker Trainer (${cStr}/100) trifft auf eher ich-bezogenes Profil (${team}/100 Team-Orientierung).`
            : `Structure-heavy coach (${cStr}/100) paired with lower team orientation (${team}/100).`
        );
      }
    }
    if (cDir >= 72) {
      cf += (acc - 65) * 0.22 + (courage - 65) * 0.12;
      if (acc < 58) {
        cf -= 9;
        signals.watch.push(
          lang === 'de'
            ? `${coach.name} fordert direkte Verantwortung (${cDir}/100), der Kandidat zeigt hier noch Luft (${acc}/100).`
            : `${coach.name} demands direct accountability (${cDir}/100) where the candidate scores lower (${acc}/100).`
        );
      }
    }
    if (lossComp >= 70 && cComp >= 70) {
      cf += 5;
      signals.positive.push(
        lang === 'de'
          ? `Stabile Krisen-Achse: Spieler (${lossComp}) und Trainer (${cComp}) bleiben nach Niederlagen sachlich.`
          : `Stable crisis alignment: both player (${lossComp}) and coach (${cComp}) stay composed after defeats.`
      );
    } else if (lossComp < 48 && cComp < 58) {
      cf -= 11;
    }
    if (age <= 23 && cDev >= 75) {
      cf += 6;
      signals.positive.push(
        lang === 'de'
          ? `Junges Profil (${age}) profitiert stark vom hohen Entwicklungsfokus bei ${coach.name} (${cDev}/100).`
          : `Young profile (${age}) benefits strongly from ${coach.name}'s high development focus (${cDev}/100).`
      );
    }
    coachFit = clamp(cf, 72);
  } else {
    coachFit = clamp(Math.round(acc * 0.35 + team * 0.35 + comp * 0.3), 72);
  }

  // 2. Squad / Dressing-Room Balance
  let squadFit;
  let beforeLeadership = null;
  let beforeVolatility = null;
  let afterLeadership = leadScore;
  let afterVolatility = vol;

  if (squad && squad.length > 0) {
    const avgLead = squad.reduce((a, p) => a + getPlayerLeadershipScore(p), 0) / squad.length;
    const avgVol = squad.reduce((a, p) => a + clamp(p.traits?.volatility, 40), 0) / squad.length;
    const avgTeam = squad.reduce((a, p) => a + clamp(p.traits?.teamOrientation, 70), 0) / squad.length;

    beforeLeadership = Math.round(avgLead);
    beforeVolatility = Math.round(avgVol);
    afterLeadership = Math.round((avgLead * squad.length + leadScore) / (squad.length + 1));
    afterVolatility = Math.round((avgVol * squad.length + vol) / (squad.length + 1));

    let sf = 76;
    if (avgLead < 73 && leadScore >= 76) {
      sf += 10;
      signals.positive.push(
        lang === 'de'
          ? `Schließt eine klare Führungslücke in der gewählten Kabinen-Achse (Führungs-Schnitt steigt von ${beforeLeadership} auf ${afterLeadership}).`
          : `Closes a clear leadership gap in the selected squad core (avg leadership rises from ${beforeLeadership} to ${afterLeadership}).`
      );
    } else if (avgLead >= 82 && vol >= 68 && team < 65) {
      sf -= 10;
      signals.watch.push(
        lang === 'de'
          ? `Die Kabine hat bereits starke Alpha-Profile (${beforeLeadership}). Ein impulsiver Zugang erhöht Reibungsrisiken.`
          : `Squad core is already leadership-heavy (${beforeLeadership}). Adding an impulsive profile raises ego friction.`
      );
    }

    if (avgVol >= 54 && vol >= 60) {
      sf -= 14;
      signals.watch.push(
        lang === 'de'
          ? `Die gewählte Achse ist bereits emotional (${beforeVolatility}). Der Transfer erhöht die Unruhe in der Kabine weiter.`
          : `Selected core already runs hot (${beforeVolatility} avg volatility). This signing stacks further volatility.`
      );
    } else if (avgVol >= 54 && comp >= 78 && vol <= 32) {
      sf += 9;
      signals.positive.push(
        lang === 'de'
          ? `Starker Stabilisator: Senkt die durchschnittliche Impulsivität der Kabine von ${beforeVolatility} auf ${afterVolatility}.`
          : `High-value stabilizer: lowers squad core volatility from ${beforeVolatility} down to ${afterVolatility}.`
      );
    }

    sf += (team - 68) * 0.22;
    if (avgTeam >= 75 && team >= 75) sf += 4;
    squadFit = clamp(sf, 74);
  } else {
    squadFit = clamp(Math.round(team * 0.45 + acc * 0.3 + (100 - vol) * 0.25), 74);
  }

  // 3. Club Environment & Role Fit
  let envBase;
  if (mediaPressure === 'extreme') {
    envBase = media * 0.42 + lossComp * 0.3 + (100 - vol) * 0.28;
    if (media < 55 || vol >= 68) {
      signals.watch.push(
        lang === 'de'
          ? `Unter extremem Mediendruck ist die Medien-Disziplin (${media}/100) ein klares Risiko.`
          : `Under extreme media scrutiny, media discipline (${media}/100) represents a clear risk.`
      );
    } else if (media >= 80) {
      signals.positive.push(
        lang === 'de'
          ? `Sehr hohe Medien-Disziplin (${media}/100) macht den Spieler ideal für ein Umfeld mit extremem Druck.`
          : `High media discipline (${media}/100) makes this player well-suited for extreme media pressure.`
      );
    }
  } else if (mediaPressure === 'calm') {
    envBase = courage * 0.3 + team * 0.3 + comp * 0.25 + media * 0.15;
  } else {
    envBase = media * 0.3 + comp * 0.3 + team * 0.25 + (100 - vol) * 0.15;
  }

  let roleFit;
  if (targetRole === 'leader') {
    roleFit = leadScore * 0.65 + courage * 0.35;
  } else if (targetRole === 'stabilizer') {
    roleFit = comp * 0.45 + (100 - vol) * 0.3 + team * 0.25;
  } else {
    roleFit = courage * 0.5 + acc * 0.25 + clamp(100 - Math.abs(vol - 55), 65) * 0.25;
  }

  const environmentFit = clamp(Math.round(envBase * 0.62 + roleFit * 0.38), 72);
  const overallFit = clamp(Math.round(coachFit * 0.4 + squadFit * 0.32 + environmentFit * 0.28), 72);
  const tier = overallFit >= 82 ? 'strong' : overallFit >= 68 ? 'viable' : overallFit >= 52 ? 'conditional' : 'risk';

  if (signals.positive.length === 0) {
    signals.positive.push(
      lang === 'de'
        ? `Ausgewogenes Gesamtprofil mit solider Team-Orientierung (${team}/100) und Führungs-Rating (${leadScore}/100).`
        : `Balanced overall profile with solid team orientation (${team}/100) and leadership rating (${leadScore}/100).`
    );
  }

  return {
    overallFit,
    coachFit,
    squadFit,
    environmentFit,
    roleFit: clamp(roleFit, 72),
    tier,
    squadImpact: {
      beforeLeadership,
      afterLeadership,
      beforeVolatility,
      afterVolatility,
    },
    signals,
  };
}
