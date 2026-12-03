export const TRAIT_META = [
  { key: 'courage', color: '#f59e0b', badgeBg: 'rgba(245, 158, 11, 0.14)', inverted: false },
  { key: 'volatility', color: '#f43f5e', badgeBg: 'rgba(244, 63, 94, 0.14)', inverted: true },
  { key: 'composure', color: '#3ecf8e', badgeBg: 'rgba(62, 207, 142, 0.14)', inverted: false },
  { key: 'teamOrientation', color: '#38bdf8', badgeBg: 'rgba(56, 189, 248, 0.14)', inverted: false },
  { key: 'accountability', color: '#a78bfa', badgeBg: 'rgba(167, 139, 250, 0.14)', inverted: false },
  { key: 'mediaDiscipline', color: '#e4e4e7', badgeBg: 'rgba(228, 228, 231, 0.12)', inverted: false },
];

export const INITIAL_PLAYERS = [
  {
    id: 'kevin-behrens',
    name: 'Kevin Behrens',
    initials: 'KB',
    club: 'VfL Wolfsburg / FC Lugano (Profile Archive)',
    league: 'Bundesliga / Super League',
    position: 'ST',
    age: 35,
    nationality: 'GER',
    archetype: {
      en: 'UNFILTERED COMPETITOR',
      de: 'UNGEFILTERTER KÄMPFER',
    },
    archetypeColor: '#f43f5e',
    tracked: true,
    riskLevel: 'high',
    confidence: 'high',
    freshness: 'fresh',
    lastSyncedLabel: { en: '3h ago', de: 'vor 3 Std.' },
    sourcesBreakdown: { youtube: 7, press: 9, pk: 2 },
    traits: {
      courage: 84,
      volatility: 79,
      composure: 42,
      teamOrientation: 64,
      accountability: 58,
      mediaDiscipline: 31,
    },
    lexicon: {
      weRatio: 56,
      iRatio: 44,
      accountabilityIndex: 59,
      directnessIndex: 91,
      markers: {
        en: ['"fight for every ball"', '"no excuses"', '"honestly"', '"frustrating"', '"work harder"'],
        de: ['„jeden Zweikampf annehmen“', '„ehrlich gesagt“', '„müssen mehr beißen“', '„ärgerlich“', '„klare Kante“'],
      },
    },
    contextEmotionality: {
      win: { composure: 74, intensity: 68 },
      loss: { composure: 34, intensity: 88 },
      pressure: { composure: 29, intensity: 92 },
    },
    executiveSummary: {
      en: 'High-effort, blue-collar striker with strong physical courage and blunt, unpolished verbal delivery. Post-match language reflects genuine competitive fire, but low verbal filtering and elevated emotional reactivity create significant PR and dressing-room friction risks under scrutiny. Requires firm club communication protocols and clear leadership boundaries.',
      de: 'Einsatzstarker, direkter Stoßstürmer mit hohem Durchsetzungswillen und ungefilterter Sprache. Post-Match-Interviews zeigen echten Kampfgeist, jedoch führen geringe Medien-Disziplin und erhöhte emotionale Reaktivität zu spürbaren PR- und Kabinenrisiken unter Druck. Erfordert klare Führung und enge kommunikative Begleitung im Verein.',
    },
    greenFlags: {
      en: [
        'Unapologetically direct work-ethic vocabulary — rarely hides behind corporate clichés after poor team performances.',
        'High courage indicators when addressing physical duels, aerial battles, and underdog mentality.',
        'Shows clear emotional investment in match outcomes; teammates recognize visible urgency.',
      ],
      de: [
        'Direkte, arbeiternahe Sprache – versteckt sich nach schwachen Spielen selten hinter Standardfloskeln.',
        'Hohe Mut- und Durchsetzungs-Signale bei körperlichen Duellen und Underdog-Mentalität.',
        'Spürbare emotionale Bindung ans Spielergebnis; strahlt sichtbare Dringlichkeit auf dem Platz aus.',
      ],
    },
    redFlags: {
      en: [
        'Low media discipline (31/100): prone to unguarded off-the-cuff remarks that trigger sustained press backlash.',
        'Sharp composure drop (-40 pts) between winning interviews and high-pressure or confrontational settings.',
        'Documented public PR incident required formal club intervention and apology — major due-diligence factor for sponsor-sensitive clubs.',
      ],
      de: [
        'Niedrige Medien-Disziplin (31/100): neigt zu unbedachten Spontan-Aussagen mit hohem medialem Eskalationspotenzial.',
        'Deutlicher Abfall der Gelassenheit (-40 Pkt.) zwischen Sieges-Interviews und kritischen Drucksituationen.',
        'Dokumentierter öffentlicher PR-Vorfall mit Vereinsreaktion und Entschuldigung – zentraler Due-Diligence-Punkt für Sponsoren-sensible Clubs.',
      ],
    },
    incidents: [
      {
        id: 'inc-kb-1',
        date: '2024-10',
        severity: 'high',
        title: {
          en: 'Public Controversy During Club Signing Session',
          de: 'Öffentliche Kontroverse bei Vereins-Autogrammstunde',
        },
        summary: {
          en: 'Refused to sign a club rainbow-themed jersey with derogatory remarks reported by BILD/Kicker. Triggered national media coverage, internal club sanction, and a subsequent public apology.',
          de: 'Weigerte sich laut BILD/Kicker bei einer internen Aktion, ein Regenbogen-Trikot zu unterschreiben, begleitet von abwertenden Aussagen. Löste bundesweite Medienkritik, interne Vereinsgespräche und eine öffentliche Entschuldigung aus.',
        },
        sourceLabel: 'KICKER / PRESS ARCHIVE',
        url: 'https://www.kicker.de',
      },
      {
        id: 'inc-kb-2',
        date: '2024-04',
        severity: 'moderate',
        title: {
          en: 'Heated Post-Match Flash Interview After Bench Spell',
          de: 'Gereiztes Flash-Interview nach Bankplatz-Phase',
        },
        summary: {
          en: 'Visibly tense body language and curt answers when asked about reduced minutes following winter transfer; elevated "I" pronoun spike.',
          de: 'Sichtbar angespannte Körpersprache und kurz angebundene Antworten auf Fragen zu geringerer Spielzeit nach Winterwechsel; deutlicher Anstieg der „Ich“-Perspektive.',
        },
        sourceLabel: 'SKY SPORT DE · YOUTUBE',
        url: 'https://www.youtube.com/results?search_query=Kevin+Behrens+Interview',
      },
    ],
    evidence: [
      {
        id: 'ev-kb-1',
        sourceType: 'youtube',
        outlet: 'Sky Sport DE',
        title: 'Post-Match Mixed Zone · Bundesliga Matchday 22',
        timestamp: '01:48',
        date: '2024-02-18',
        within12m: false,
        context: 'loss',
        traits: ['volatility', 'courage', 'mediaDiscipline'],
        quoteOriginal:
          '„Wir müssen uns hier nichts schönreden. Wenn du in den Zweikämpfen so halbherzig agierst, kriegst du in dieser Liga sofort auf die Mütze – da braucht mir keiner mit Taktik kommen.“',
        quoteTranslated:
          '"We shouldn\'t sugarcoat anything here. If you go into duels half-heartedly like that, you get punched in the mouth in this league — nobody needs to talk to me about tactics right now."',
        signalNote: {
          en: 'High lexical directness & emotional heat; rejects tactical framing immediately after defeat.',
          de: 'Sehr hohe Direktheit & emotionale Schärfe; weist taktische Erklärungen direkt nach Niederlage schroff zurück.',
        },
        url: 'https://www.youtube.com/results?search_query=Kevin+Behrens+Sky+Interview',
      },
      {
        id: 'ev-kb-2',
        sourceType: 'press',
        outlet: 'kicker.de',
        title: 'Statement Following Club Controversy & Apology',
        timestamp: 'ARTICLE',
        date: '2024-10-09',
        within12m: true,
        context: 'pressure',
        traits: ['mediaDiscipline', 'volatility', 'accountability'],
        quoteOriginal:
          '„Meine spontanen Äußerungen waren absolut nicht in Ordnung. Dafür möchte ich mich entschuldigen. Das Thema wurde intern klar besprochen.“',
        quoteTranslated:
          '"My spontaneous remarks were absolutely not okay. I want to apologize for that. The issue was discussed clearly internally."',
        signalNote: {
          en: 'Formal crisis-response language; highlights gap between spontaneous speech and managed club statements.',
          de: 'Formelle Krisenkommunikation; zeigt deutlichen Kontrast zwischen ungefilterter Spontansprache und Vereins-Statement.',
        },
        url: 'https://www.kicker.de',
      },
      {
        id: 'ev-kb-3',
        sourceType: 'youtube',
        outlet: 'Sportschau',
        title: 'Post-Match Interview · Union Berlin Hat-Trick',
        timestamp: '00:54',
        date: '2023-08-20',
        within12m: false,
        context: 'win',
        traits: ['teamOrientation', 'courage', 'composure'],
        quoteOriginal:
          '„Die Flanken kamen heute überragend von den Jungs. Ich stehe am Ende nur da, wo ein Stürmer stehen muss – das war eine brutale Teamleistung.“',
        quoteTranslated:
          '"The crosses from the boys today were outstanding. In the end I just stood where a striker has to stand — that was a massive team performance."',
        signalNote: {
          en: 'High collective credit ("the boys", "team performance") when in positive flow state.',
          de: 'Starke Team-Zuschreibung („die Jungs“, „Teamleistung“) im positiven Erfolgszustand.',
        },
        url: 'https://www.youtube.com/results?search_query=Kevin+Behrens+Sportschau+Interview',
      },
      {
        id: 'ev-kb-4',
        sourceType: 'pk',
        outlet: 'Club Media PK',
        title: 'Pre-Match Press Briefing · Mentality & Role',
        timestamp: '04:12',
        date: '2025-02-11',
        within12m: true,
        context: 'pressure',
        traits: ['courage', 'accountability'],
        quoteOriginal:
          '„Ich habe mich über die Regionalliga hochgearbeitet. Druck macht mir keine Angst, ich will der Mannschaft mit meiner Art auf dem Platz helfen.“',
        quoteTranslated:
          '"I worked my way up from the fourth division. Pressure doesn\'t scare me; I want to help the team with my style on the pitch."',
        signalNote: {
          en: 'Resilience narrative anchored in late-bloomer career path; strong self-belief.',
          de: 'Resilienz-Narrativ verankert im späten Karriereweg; starkes Selbstvertrauen unter Erwartungsdruck.',
        },
        url: 'https://www.youtube.com/results?search_query=Kevin+Behrens+Pressekonferenz',
      },
    ],
  },
  {
    id: 'nico-schlotterbeck',
    name: 'Nico Schlotterbeck',
    initials: 'NS',
    club: 'Borussia Dortmund',
    league: 'Bundesliga',
    position: 'CB',
    age: 26,
    nationality: 'GER',
    archetype: {
      en: 'VOCAL LEADER',
      de: 'LAUTSTARKER FÜHRUNGSSPIELER',
    },
    archetypeColor: '#3ecf8e',
    tracked: true,
    riskLevel: 'low',
    confidence: 'high',
    freshness: 'fresh',
    lastSyncedLabel: { en: '5h ago', de: 'vor 5 Std.' },
    sourcesBreakdown: { youtube: 11, press: 8, pk: 5 },
    traits: {
      courage: 91,
      volatility: 46,
      composure: 76,
      teamOrientation: 85,
      accountability: 89,
      mediaDiscipline: 78,
    },
    lexicon: {
      weRatio: 74,
      iRatio: 26,
      accountabilityIndex: 88,
      directnessIndex: 82,
      markers: {
        en: ['"take responsibility"', '"we have to demand more"', '"stay brave"', '"my mistake"', '"standards"'],
        de: ['„Verantwortung übernehmen“', '„Anspruch haben“', '„mutig bleiben“', '„geht auf meine Kappe“', '„wir müssen liefern“'],
      },
    },
    contextEmotionality: {
      win: { composure: 86, intensity: 58 },
      loss: { composure: 68, intensity: 76 },
      pressure: { composure: 74, intensity: 70 },
    },
    executiveSummary: {
      en: 'Captaincy-grade vocal profile combining high accountability with disciplined directness. Steps in front of microphones immediately after tough defeats, owns individual errors explicitly, and frames criticism around collective club standards rather than scapegoating teammates. High leadership upside with minimal PR risk.',
      de: 'Führungsspieler-Profil mit außergewöhnlich hoher Verantwortungsübernahme und kontrollierter Direktheit. Stellt sich auch nach bitteren Niederlagen sofort ans Mikrofon, benennt eigene Fehler klar und formuliert Kritik über gemeinsame Standards statt Einzelne bloßzustellen. Hohes Kapitäns-Potenzial bei sehr geringem PR-Risiko.',
    },
    greenFlags: {
      en: [
        'Elite Accountability Index (88/100): consistently steps forward after defeats and owns tactical or individual errors.',
        '74% collective ("We") lexicon paired with assertive standards-setting vocabulary.',
        'High courage on and off the microphone — challenges complacency without crossing into unprofessional personal attacks.',
      ],
      de: [
        'Top-Verantwortungs-Index (88/100): geht nach Niederlagen voran und benennt eigene Fehler offen.',
        '74 % „Wir“-Anteil kombiniert mit klaren Anspruchs- und Führungsformulierungen.',
        'Hoher Mut am Mikrofon – spricht Missstände klar an, ohne persönlich ausfallend zu werden.',
      ],
    },
    redFlags: {
      en: [
        'Occasional frustration spikes when questioning team mentality after away collapses; can sound sharp toward collective effort.',
        'High personal ambition signals — requires clear sporting trajectory to remain fully aligned long-term.',
      ],
      de: [
        'Gelegentliche Frustrations-Spitzen nach schwachen Auswärtsauftritten; Kritik an fehlender Gier kann intern reiben.',
        'Hohe eigene Ambitions-Signale – braucht eine klare sportliche Perspektive für langfristige Bindung.',
      ],
    },
    incidents: [
      {
        id: 'inc-ns-1',
        date: '2025-01',
        severity: 'low',
        title: {
          en: 'Blunt Post-Match Standards Critique After Away Defeat',
          de: 'Klare Anspruchs-Kritik nach Auswärtsniederlage',
        },
        summary: {
          en: 'Publicly called out lack of intensity and bravery in a Sky interview; widely praised by pundits as authentic leadership rather than divisive.',
          de: 'Benannte fehlende Intensität und Mut im Sky-Interview offen; von Experten überwiegend als authentische Führung statt Spaltung bewertet.',
        },
        sourceLabel: 'SKY SPORT DE · YOUTUBE',
        url: 'https://www.youtube.com/results?search_query=Nico+Schlotterbeck+Interview',
      },
    ],
    evidence: [
      {
        id: 'ev-ns-1',
        sourceType: 'youtube',
        outlet: 'DAZN DE',
        title: 'Post-Match Interview · Champions League Knockout',
        timestamp: '02:05',
        date: '2025-03-12',
        within12m: true,
        context: 'loss',
        traits: ['accountability', 'courage', 'teamOrientation'],
        quoteOriginal:
          '„Das erste Gegentor geht klar mit auf meine Kappe. Danach müssen wir als Mannschaft aber mutiger bleiben und dürfen nicht anfangen zu wackeln.“',
        quoteTranslated:
          '"The first goal conceded is clearly partly on me. After that, though, we as a team have to stay braver and not start wobbling."',
        signalNote: {
          en: 'Immediate personal ownership followed by constructive collective call-to-action.',
          de: 'Sofortige persönliche Verantwortungsübernahme gefolgt von konstruktivem Team-Appell.',
        },
        url: 'https://www.youtube.com/results?search_query=Nico+Schlotterbeck+DAZN+Interview',
      },
      {
        id: 'ev-ns-2',
        sourceType: 'pk',
        outlet: 'DFB Press Conference',
        title: 'International Break Media Briefing',
        timestamp: '06:30',
        date: '2025-09-04',
        within12m: true,
        context: 'pressure',
        traits: ['composure', 'mediaDiscipline', 'courage'],
        quoteOriginal:
          '„Ich will vorangehen, ob mit oder ohne Binde. Verantwortung übernimmt man durch Leistung und klare Kommunikation auf dem Platz.“',
        quoteTranslated:
          '"I want to lead from the front, with or without the armband. You take responsibility through performance and clear communication on the pitch."',
        signalNote: {
          en: 'Measured, self-assured leadership framing with calm vocal cadence.',
          de: 'Ruhiges, selbstsicheres Führungs-Framing ohne künstliche Selbstinszenierung.',
        },
        url: 'https://www.youtube.com/results?search_query=Nico+Schlotterbeck+DFB+Pressekonferenz',
      },
    ],
  },
  {
    id: 'karim-adeyemi',
    name: 'Karim Adeyemi',
    initials: 'KA',
    club: 'Borussia Dortmund',
    league: 'Bundesliga',
    position: 'RW',
    age: 24,
    nationality: 'GER',
    archetype: {
      en: 'EMOTIONAL SPARK',
      de: 'EMOTIONALER IMPULSGEBER',
    },
    archetypeColor: '#f59e0b',
    tracked: true,
    riskLevel: 'moderate',
    confidence: 'high',
    freshness: 'stale',
    lastSyncedLabel: { en: '19d ago', de: 'vor 19 Tagen' },
    sourcesBreakdown: { youtube: 9, press: 7, pk: 2 },
    traits: {
      courage: 78,
      volatility: 69,
      composure: 54,
      teamOrientation: 67,
      accountability: 64,
      mediaDiscipline: 55,
    },
    lexicon: {
      weRatio: 59,
      iRatio: 41,
      accountabilityIndex: 63,
      directnessIndex: 76,
      markers: {
        en: ['"I felt good today"', '"confidence"', '"referee decision"', '"enjoy the game"', '"keep pushing"'],
        de: ['„Gefühl war da“', '„Selbstvertrauen“', '„Schiedsrichter-Entscheidung“', '„Spaß am Spiel“', '„dranbleiben“'],
      },
    },
    contextEmotionality: {
      win: { composure: 82, intensity: 74 },
      loss: { composure: 41, intensity: 83 },
      pressure: { composure: 48, intensity: 78 },
    },
    executiveSummary: {
      en: 'Expressive, momentum-driven personality whose confidence and eloquence surge noticeably after positive match contributions. Shows wide emotional swing between wins and frustrating games, with occasional impulsive gestures or referee frustration. Thrives under empathetic, high-trust coaching rather than public confrontation.',
      de: 'Ausdrucksstarker, momentum-getriebener Spielertyp, dessen Selbstvertrauen und Lockerheit nach Erfolgserlebnissen spürbar aufblühen. Zeigt große emotionale Schwankungsbreite zwischen Siegen und Frustspielen sowie gelegentliche Impulsivität bei Schiedsrichter-Entscheidungen. Funktioniert am besten unter vertrauensvoller, nahbarer Führung.',
    },
    greenFlags: {
      en: [
        'Infectious positive energy and authentic joy in post-win interviews — lifts mood around the squad.',
        'Increasing self-reflection in recent interviews regarding consistency and defensive work rate.',
        'Unafraid to take risks and back his pace in high-stakes European fixtures.',
      ],
      de: [
        'Ansteckende positive Energie und Authentizität nach Siegen – hebt die Stimmung im Umfeld.',
        'Zunehmende Selbstreflexion in neueren Interviews rund um Konstanz und Rückwärtsbewegung.',
        'Mutig in großen Spielen – glaubt spürbar an seine Unterschiedsspieler-Qualitäten.',
      ],
    },
    redFlags: {
      en: [
        'High Win-vs-Loss emotional amplitude (41-point composure swing); frustration can visibly linger.',
        'Elevated external attribution around referee calls and foul decisions in tight matches.',
        'Report is 19 days old — run a Delta Sync to capture latest post-match interviews.',
      ],
      de: [
        'Große emotionale Amplitude zwischen Sieg und Niederlage (41 Pkt. Gelassenheits-Differenz).',
        'Erhöhte externe Schuldzuweisung bei Schiedsrichter- und Foul-Entscheidungen in engen Spielen.',
        'Report ist 19 Tage alt – Delta-Sync empfohlen, um aktuelle Interviews einzubinden.',
      ],
    },
    incidents: [
      {
        id: 'inc-ka-1',
        date: '2024-09',
        severity: 'moderate',
        title: {
          en: 'Public Debate Around Referee Reputation & Diving Calls',
          de: 'Mediale Debatte rund um Schiedsrichter-Wahrnehmung',
        },
        summary: {
          en: 'Frustrated post-match comments addressing perceived unfair treatment by officials sparked a multi-day Bundesliga punditry cycle.',
          de: 'Frustrierte Aussagen zu gefühlter Ungleichbehandlung durch Schiedsrichter lösten mehrtägige Bundesliga-Debatten aus.',
        },
        sourceLabel: 'SPORT1 / YOUTUBE',
        url: 'https://www.youtube.com/results?search_query=Karim+Adeyemi+Interview',
      },
    ],
    evidence: [
      {
        id: 'ev-ka-1',
        sourceType: 'youtube',
        outlet: 'DAZN DE',
        title: 'Post-Match Interview · High-Tempo Home Victory',
        timestamp: '01:19',
        date: '2025-10-02',
        within12m: true,
        context: 'win',
        traits: ['courage', 'composure', 'teamOrientation'],
        quoteOriginal:
          '„Wenn ich früh ins Laufen komme und das Vertrauen vom Trainer spüre, dann macht es einfach unfassbar Bock. Heute hat die ganze Mannschaft extrem gut zusammengespielt.“',
        quoteTranslated:
          '"When I get into my stride early and feel the coach\'s trust, it\'s just unbelievably fun. Today the whole team clicked really well together."',
        signalNote: {
          en: 'Strong correlation between perceived coach trust, emotional uplift, and verbal fluency.',
          de: 'Klare Korrelation zwischen spürbarem Trainervertrauen, emotionalem Hoch und sprachlicher Lockerheit.',
        },
        url: 'https://www.youtube.com/results?search_query=Karim+Adeyemi+DAZN+Interview',
      },
      {
        id: 'ev-ka-2',
        sourceType: 'press',
        outlet: 'Sport1 / Mixed Zone',
        title: 'Frustrated Mixed-Zone Reaction Following Draw',
        timestamp: 'ARTICLE',
        date: '2025-08-29',
        within12m: true,
        context: 'loss',
        traits: ['volatility', 'mediaDiscipline'],
        quoteOriginal:
          '„Jedes Mal wenn ich im Zweikampf falle, wird direkt abgewunken – irgendwann nervt das einfach extrem.“',
        quoteTranslated:
          '"Every time I go down in a duel it gets waved away immediately — at some point that just gets extremely annoying."',
        signalNote: {
          en: 'External focus on referee perception; elevated frustration tone right after final whistle.',
          de: 'Externer Fokus auf Schiedsrichter-Wahrnehmung; deutlich gereizter Tonfall direkt nach Abpfiff.',
        },
        url: 'https://www.sport1.de',
      },
    ],
  },
  {
    id: 'angelo-stiller',
    name: 'Angelo Stiller',
    initials: 'AS',
    club: 'VfB Stuttgart',
    league: 'Bundesliga',
    position: 'CDM',
    age: 25,
    nationality: 'GER',
    archetype: {
      en: 'CALM ORCHESTRATOR',
      de: 'RUHIGER STRATEGIE-LENKER',
    },
    archetypeColor: '#38bdf8',
    tracked: false,
    riskLevel: 'low',
    confidence: 'high',
    freshness: 'fresh',
    lastSyncedLabel: { en: '1d ago', de: 'vor 1 Tag' },
    sourcesBreakdown: { youtube: 6, press: 7, pk: 3 },
    traits: {
      courage: 74,
      volatility: 19,
      composure: 92,
      teamOrientation: 90,
      accountability: 84,
      mediaDiscipline: 91,
    },
    lexicon: {
      weRatio: 81,
      iRatio: 19,
      accountabilityIndex: 85,
      directnessIndex: 68,
      markers: {
        en: ['"structure"', '"stay calm"', '"our game plan"', '"control the spaces"', '"keep developing"'],
        de: ['„Struktur halten“', '„ruhig bleiben“', '„unser Spielplan“', '„Räume kontrollieren“', '„weiterentwickeln“'],
      },
    },
    contextEmotionality: {
      win: { composure: 94, intensity: 42 },
      loss: { composure: 86, intensity: 51 },
      pressure: { composure: 90, intensity: 45 },
    },
    executiveSummary: {
      en: 'Exceptionally composed, tactically articulate midfielder with near-zero emotional volatility across all match contexts. Uses analytical, structure-oriented language ("spaces", "principles", "control") and an 81% collective pronoun ratio. Plug-and-play dressing-room stabilizer for high-pressure European environments.',
      de: 'Außergewöhnlich ruhiger, taktisch präzise formulierender Mittelfeldspieler mit minimaler emotionaler Volatilität in allen Spielkontexten. Nutzt analytisches, strukturorientiertes Vokabular („Räume“, „Prinzipien“, „Kontrolle“) und einen 81 % „Wir“-Anteil. Sofortiger Stabilitätsanker für jede anspruchsvolle Kabine.',
    },
    greenFlags: {
      en: [
        'Ultra-stable composure across wins (94) and defeats (86) — virtually immune to baiting press questions.',
        'Highest Team-Orientation lexicon in cohort (81% "We" share) with sophisticated tactical awareness.',
        'Zero media incidents or off-pitch noise; exceptional media discipline (91/100).',
      ],
      de: [
        'Extrem stabile Gelassenheit bei Siegen (94) wie Niederlagen (86) – kaum anfällig für provokante Fragen.',
        'Höchster Team-Wortschatz im Vergleich (81 % „Wir“-Anteil) bei sehr hoher taktischer Reflexion.',
        'Keinerlei Medien-Vorfälle oder Nebengeräusche; herausragende Medien-Disziplin (91/100).',
      ],
    },
    redFlags: {
      en: [
        'Very low emotional spike — if a squad lacks an aggressive vocal enforcer, Stiller leads via calm structure rather than fiery emotion.',
      ],
      de: [
        'Sehr geringe emotionale Ausschläge – falls ein Kader explizit einen lauten Reibungs-Spieler sucht, führt Stiller eher über Ruhe und Struktur.',
      ],
    },
    incidents: [],
    evidence: [
      {
        id: 'ev-as-1',
        sourceType: 'youtube',
        outlet: 'Sky Sport DE',
        title: 'Post-Match Tactical Breakdown · Bundesliga',
        timestamp: '01:33',
        date: '2025-11-08',
        within12m: true,
        context: 'loss',
        traits: ['composure', 'accountability', 'teamOrientation'],
        quoteOriginal:
          '„Wir haben in der zweiten Halbzeit die Abstände im Zentrum verloren. Da müssen wir ruhiger am Ball bleiben und unsere Struktur durchziehen, auch wenn der Gegner hoch anläuft.“',
        quoteTranslated:
          '"In the second half we lost our spacing in central midfield. We have to stay calmer on the ball and stick to our structure even when the opponent presses high."',
        signalNote: {
          en: 'Pure analytical diagnosis right after a defeat; zero blame-shifting or emotional spike.',
          de: 'Rein analytische Fehlerdiagnose direkt nach Niederlage; keinerlei Ausreden oder Gereiztheit.',
        },
        url: 'https://www.youtube.com/results?search_query=Angelo+Stiller+Interview',
      },
      {
        id: 'ev-as-2',
        sourceType: 'press',
        outlet: 'kicker.de',
        title: 'Feature Interview on Midfield Control & National Team',
        timestamp: 'ARTICLE',
        date: '2025-09-18',
        within12m: true,
        context: 'pressure',
        traits: ['mediaDiscipline', 'composure', 'courage'],
        quoteOriginal:
          '„Ich mache mir keinen Kopf über Schlagzeilen. Entscheidend ist, dass ich der Mannschaft Rhythmus gebe und unter Druck sauber anspielbar bin.“',
        quoteTranslated:
          '"I don\'t worry about headlines. What matters is giving the team rhythm and being cleanly available under pressure."',
        signalNote: {
          en: 'High internal locus of control; dismisses external media noise effortlessly.',
          de: 'Starker interner Kontrollfokus; blendet medialen Lärm mühelos aus.',
        },
        url: 'https://www.kicker.de',
      },
    ],
  },
];

export const INITIAL_ALERTS = [
  {
    id: 'al-1',
    playerId: 'kevin-behrens',
    playerName: 'Kevin Behrens',
    severity: 'high',
    timeAgo: { en: '3h ago', de: 'vor 3 Std.' },
    source: 'PRESS ARCHIVE',
    text: {
      en: 'New media commentary indexed — Media Discipline score remains flagged for sporting director review.',
      de: 'Neuer Medienbericht indexiert — Medien-Disziplin bleibt für Sportdirektor-Prüfung markiert.',
    },
  },
  {
    id: 'al-2',
    playerId: 'karim-adeyemi',
    playerName: 'Karim Adeyemi',
    severity: 'moderate',
    timeAgo: { en: '19d stale', de: '19T alt' },
    source: 'DELTA CHECK',
    text: {
      en: 'Profile exceeds 14-day freshness threshold — 2 recent post-match YouTube interviews ready to sync.',
      de: 'Profil überschreitet 14-Tage-Grenze — 2 neue Post-Match-Interviews auf YouTube zum Sync bereit.',
    },
  },
  {
    id: 'al-3',
    playerId: 'nico-schlotterbeck',
    playerName: 'Nico Schlotterbeck',
    severity: 'low',
    timeAgo: { en: '5h ago', de: 'vor 5 Std.' },
    source: 'DAZN YOUTUBE',
    text: {
      en: 'Post-match leadership quote verified (+3 pts Accountability Index over 6-month trend).',
      de: 'Post-Match-Führungszitat verifiziert (+3 Pkt. Verantwortungs-Index im 6-Monats-Trend).',
    },
  },
];

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateSimulatedPlayer(rawName) {
  const cleanName = rawName.trim().replace(/\s+/g, ' ');
  const parts = cleanName.split(' ');
  const initials = parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : cleanName.slice(0, 2).toUpperCase();

  const h = hashString(cleanName.toLowerCase());
  const positions = ['CM', 'ST', 'LW', 'CB', 'CAM', 'RW'];
  const pos = positions[h % positions.length];

  const courage = 62 + (h % 31);
  const volatility = 24 + ((h >> 3) % 58);
  const composure = Math.max(35, Math.min(92, 108 - volatility + ((h >> 5) % 12) - 6));
  const teamOrientation = 58 + ((h >> 7) % 32);
  const accountability = 56 + ((h >> 9) % 34);
  const mediaDiscipline = Math.max(38, Math.min(93, 98 - Math.round(volatility * 0.65)));

  const riskLevel = volatility >= 68 ? 'high' : volatility >= 48 ? 'moderate' : 'low';
  const weRatio = Math.min(84, Math.max(48, Math.round(teamOrientation * 0.88)));

  const archetype =
    volatility >= 68
      ? { en: 'FIERY COMPETITOR', de: 'TEMPERAMENTVOLLER ANTREIBER' }
      : composure >= 78
        ? { en: 'COMPOSED PLAYMAKER', de: 'ABGEKLÄRTER STRATEGE' }
        : { en: 'ASSERTIVE PROTAGONIST', de: 'SELBSTBEWUSSTER LEISTUNGSTRÄGER' };

  const archetypeColor =
    riskLevel === 'high' ? '#f43f5e' : riskLevel === 'moderate' ? '#f59e0b' : '#3ecf8e';

  const ytCount = 4 + (h % 6);
  const pressCount = 5 + ((h >> 2) % 7);
  const pkCount = 1 + (h % 3);

  const encodedQuery = encodeURIComponent(`${cleanName} post match interview`);

  return {
    id: cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: cleanName,
    initials,
    club: 'Auto-Discovered Profile',
    league: 'Top-5 European League',
    position: pos,
    age: 21 + (h % 10),
    nationality: 'INT',
    simulated: true,
    archetype,
    archetypeColor,
    tracked: false,
    riskLevel,
    confidence: ytCount + pressCount >= 11 ? 'high' : 'moderate',
    freshness: 'fresh',
    lastSyncedLabel: { en: 'just now', de: 'gerade eben' },
    sourcesBreakdown: { youtube: ytCount, press: pressCount, pk: pkCount },
    traits: {
      courage,
      volatility,
      composure,
      teamOrientation,
      accountability,
      mediaDiscipline,
    },
    lexicon: {
      weRatio,
      iRatio: 100 - weRatio,
      accountabilityIndex: accountability,
      directnessIndex: 60 + ((h >> 4) % 30),
      markers: {
        en: ['"step up"', '"collective effort"', '"next match"', '"high intensity"', '"stay focused"'],
        de: ['„Verantwortung“', '„als Team“', '„Intensität hochhalten“', '„fokussiert bleiben“', '„nächstes Spiel“'],
      },
    },
    contextEmotionality: {
      win: { composure: Math.min(95, composure + 14), intensity: 58 },
      loss: { composure: Math.max(28, composure - 18), intensity: Math.min(94, volatility + 16) },
      pressure: { composure: Math.max(32, composure - 10), intensity: Math.min(90, volatility + 10) },
    },
    executiveSummary: {
      en: `Automated behavioral scan for ${cleanName} synthesized across ${ytCount} YouTube interviews and ${pressCount} press sources. Language patterns indicate strong competitive drive (Courage ${courage}/100) paired with a ${weRatio}% collective pronoun share. Post-loss composure (${Math.max(28, composure - 18)}/100) should be cross-checked in live interviews before finalizing dressing-room fit.`,
      de: `Automatisierter Verhaltens-Scan für ${cleanName} auf Basis von ${ytCount} YouTube-Interviews und ${pressCount} Presse-Quellen. Die Sprachmuster zeigen deutlichen Ehrgeiz (Mut ${courage}/100) bei einem „Wir“-Anteil von ${weRatio} %. Die Gelassenheit nach Niederlagen (${Math.max(28, composure - 18)}/100) sollte im persönlichen Scouting-Gespräch gegengeprüft werden.`,
    },
    greenFlags: {
      en: [
        `Clear assertive language in competitive contexts (Courage ${courage}/100).`,
        `Solid collective framing (${weRatio}% "We" share) across post-match mixed-zone clips.`,
      ],
      de: [
        `Klare, selbstbewusste Sprache in Drucksituationen (Mut ${courage}/100).`,
        `Solide Team-Orientierung (${weRatio} % „Wir“-Anteil) in Mixed-Zone-Interviews.`,
      ],
    },
    redFlags: {
      en: [
        riskLevel === 'high'
          ? `Elevated reactivity score (${volatility}/100) — review post-loss clips closely for frustration spikes.`
          : `Moderate sample window — connect live YouTube & OpenRouter APIs to expand multi-season depth.`,
      ],
      de: [
        riskLevel === 'high'
          ? `Erhöhte Impulsivität (${volatility}/100) — Post-Match-Clips nach Niederlagen gezielt prüfen.`
          : `Begrenzter Prototyp-Scan — in Phase 2 über Live-YouTube & OpenRouter-APIs tiefgehend verifizieren.`,
      ],
    },
    incidents:
      riskLevel === 'high'
        ? [
            {
              id: `inc-${h}-1`,
              date: '2025-11',
              severity: 'moderate',
              title: {
                en: 'Tense Mixed-Zone Exchange Following Narrow Defeat',
                de: 'Angespannter Wortwechsel in der Mixed Zone nach Niederlage',
              },
              summary: {
                en: 'Elevated vocal sharpness noted when pressed on tactical discipline; resolved cleanly in follow-up training interview.',
                de: 'Erhöhte sprachliche Schärfe bei Nachfragen zur taktischen Disziplin; im Folge-Interview wieder sachlich eingeordnet.',
              },
              sourceLabel: 'YOUTUBE DISCOVERY',
              url: `https://www.youtube.com/results?search_query=${encodedQuery}`,
            },
          ]
        : [],
    evidence: [
      {
        id: `ev-${h}-1`,
        sourceType: 'youtube',
        outlet: 'Broadcast Post-Match',
        title: `${cleanName} · Post-Match Interview Discovery Clip`,
        timestamp: '01:24',
        date: '2025-11-16',
        within12m: true,
        context: 'win',
        traits: ['courage', 'teamOrientation', 'composure'],
        quoteOriginal: `"We knew the intensity had to be high from minute one. When we trust each other and play forward bravely, we are very hard to stop."`,
        quoteTranslated: `„Wir wussten, dass die Intensität ab der ersten Minute hoch sein muss. Wenn wir uns vertrauen und mutig nach vorne spielen, sind wir schwer zu stoppen.“`,
        signalNote: {
          en: 'Prototype discovery sample — click Open Source to jump straight to YouTube search results for this player.',
          de: 'Prototyp-Discovery-Beleg — Klick auf „Quelle öffnen“ springt direkt zu den YouTube-Interviews des Spielers.',
        },
        url: `https://www.youtube.com/results?search_query=${encodedQuery}`,
      },
      {
        id: `ev-${h}-2`,
        sourceType: 'press',
        outlet: 'Sports Press Archive',
        title: `${cleanName} · Post-Loss Reflection & Accountability`,
        timestamp: 'ARTICLE',
        date: '2025-10-05',
        within12m: true,
        context: 'loss',
        traits: ['accountability', 'volatility', 'mediaDiscipline'],
        quoteOriginal: `"Days like this hurt, no point hiding it. We have to analyze the mistakes honestly and respond on Saturday."`,
        quoteTranslated: `„Solche Tage tun weh, das braucht man nicht zu verstecken. Wir müssen die Fehler ehrlich aufarbeiten und am Samstag reagieren.“`,
        signalNote: {
          en: 'Direct emotional acknowledgement combined with forward-looking accountability.',
          de: 'Offenes Eingeständnis von Frust verbunden mit lösungsorientierter Verantwortungsübernahme.',
        },
        url: `https://www.google.com/search?q=${encodeURIComponent(cleanName + ' interview football')}`,
      },
    ],
  };
}
