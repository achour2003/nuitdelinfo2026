import type { Era, EraId, Innovation, QuizQuestion } from './types';

/**
 * Museum content. 2006–2026 = real innovations (dates checked).
 * 2026–2046 = told from 2046: how each invention was built, starting from a real research milestone (`speculative`).
 * Every invention gives a repair clue for the prototype and one exit-exam question.
 */
export const ERAS: Era[] = [
  {
    id: 'e2006',
    name: 'Le Monde dans la Poche',
    label: 'Salle 1',
    years: '2006 – 2016',
    startYear: 2006,
    endYear: 2016,
    tagline: 'Internet quitte le bureau et tient dans une main.',
    puzzle: 'breakout',
    component: {
      id: 'chrono-coil',
      name: 'Bobine chronale',
      description:
        "Elle stocke l'énergie du saut. Ses fragments sont coincés dans la borne d'arcade, derrière un mur de technologies obsolètes…",
    },
    exhibits: [
      {
        id: 'smartphone',
        era: 'e2006',
        field: 'Communication',
        title: 'Le smartphone tactile',
        year: '2007',
        summary: "En 2007, l'iPhone popularise l'écran tactile multipoint et l'internet mobile. Android suit en 2008.",
        impact: 'Internet passe du bureau à la poche : réseaux sociaux, GPS, paiement, photo… tout converge vers un seul appareil.',
        speculative: false,
        model: 'phone',
        keywords: ['smartphone', 'iphone', 'android', 'téléphone', 'telephone', 'mobile', 'tactile'],
        clue: "L'écran de ton prototype ne réagit plus au doigt. Il faut le recalibrer comme les premiers écrans multipoints, ceux de 2007.",
        suggestions: ["Pourquoi l'écran tactile a tout changé ?", 'Quel téléphone avait-on avant le smartphone ?'],
        question: {
          id: 'q-smartphone',
          prompt: "En quelle année l'iPhone popularise-t-il l'écran tactile multipoint ?",
          choices: ['1999', '2007', '2015', '2022'],
          answer: 1,
          explanation: "L'iPhone est présenté en janvier 2007 ; Android suit en 2008.",
        },
      },
      {
        id: 'crispr',
        era: 'e2006',
        field: 'Médecine',
        title: 'CRISPR-Cas9',
        year: '2012',
        summary:
          "Emmanuelle Charpentier et Jennifer Doudna montrent qu'on peut utiliser CRISPR-Cas9 comme des « ciseaux » pour couper l'ADN à un endroit précis.",
        impact: "L'édition du génome devient rapide et bon marché. Prix Nobel de chimie 2020.",
        speculative: false,
        model: 'dna',
        keywords: ['crispr', 'adn', 'dna', 'génome', 'genome', 'charpentier', 'doudna', 'gène', 'gene'],
        clue: 'Un câble du prototype est sectionné. Il faut le couper net puis le ressouder au bon endroit… comme des ciseaux moléculaires.',
        suggestions: ['Comment marchent les ciseaux CRISPR ?', 'Qui a inventé CRISPR-Cas9 ?'],
        question: {
          id: 'q-crispr',
          prompt: 'À quoi sert CRISPR-Cas9 ?',
          choices: ['Recharger des batteries', "Couper l'ADN à un endroit précis", 'Compresser des vidéos', 'Prévoir la météo'],
          answer: 1,
          explanation: 'CRISPR-Cas9 agit comme des ciseaux moléculaires programmables.',
        },
      },
      {
        id: 'deep-learning',
        era: 'e2006',
        field: 'IA',
        title: "L'apprentissage profond",
        year: '2012',
        summary: "Le réseau de neurones AlexNet écrase la compétition de reconnaissance d'images ImageNet grâce aux cartes graphiques (GPU).",
        impact: "Point de départ de la vague d'IA moderne : vision, traduction, voix, puis IA générative.",
        speculative: false,
        model: 'brain',
        keywords: ['deep learning', 'apprentissage profond', 'alexnet', 'imagenet', 'neurone', 'gpu', 'ia', 'intelligence'],
        clue: "Le processeur du prototype a oublié ce qu'il a appris. Il faut le réentraîner avec beaucoup d'exemples et une puce graphique.",
        suggestions: ["C'est quoi un réseau de neurones ?", 'Pourquoi les GPU ont aidé l’IA ?'],
        question: {
          id: 'q-alexnet',
          prompt: "Qu'est-ce qui a rendu l'apprentissage profond possible en 2012 ?",
          choices: ['Les disquettes', 'Les cartes graphiques (GPU) et beaucoup de données', 'Le fax', 'La 2G'],
          answer: 1,
          explanation: "AlexNet a été entraîné sur GPU avec les millions d'images d'ImageNet.",
        },
      },
      {
        id: 'ev',
        era: 'e2006',
        field: 'Transport',
        title: 'La voiture électrique moderne',
        year: '2008 – 2012',
        summary: 'Tesla Roadster (2008), Nissan Leaf (2010), Renault Zoe (2012) : les batteries lithium-ion rendent la voiture électrique crédible.',
        impact: 'Le transport commence sa sortie du pétrole, et la demande en batteries fait chuter leur prix.',
        speculative: false,
        model: 'car',
        keywords: ['voiture', 'électrique', 'electrique', 'tesla', 'leaf', 'zoe', 'batterie', 'lithium'],
        clue: 'La cellule du prototype est à plat. Elle utilise la même chimie que les voitures électriques : le lithium-ion.',
        suggestions: ['Pourquoi les batteries lithium-ion ?', 'La voiture électrique pollue-t-elle ?'],
        question: {
          id: 'q-ev',
          prompt: 'Quelle technologie a rendu la voiture électrique moderne crédible ?',
          choices: ['La batterie lithium-ion', 'Le moteur à vapeur', 'Le charbon', 'Les panneaux en bois'],
          answer: 0,
          explanation: 'Les batteries lithium-ion offrent assez d’autonomie pour un usage quotidien.',
        },
      },
      {
        id: 'paris-agreement',
        era: 'e2006',
        field: 'Environnement',
        title: 'Accord de Paris (COP21)',
        year: '2015',
        summary: "Presque tous les pays du monde s'engagent à limiter le réchauffement « nettement en dessous de 2 °C », en visant 1,5 °C.",
        impact: 'Premier cadre climatique universel : il oriente les politiques énergétiques des décennies suivantes.',
        speculative: false,
        model: 'globe',
        keywords: ['paris', 'cop21', 'climat', 'accord', 'réchauffement', 'rechauffement', 'co2'],
        clue: 'Le prototype surchauffe ! Garde sa température sous le seuil critique, comme le monde s’est fixé une limite en 2015.',
        suggestions: ["Que dit l'Accord de Paris ?", 'Pourquoi 1,5 °C et pas plus ?'],
        question: {
          id: 'q-paris',
          prompt: "Quel objectif fixe l'Accord de Paris (2015) ?",
          choices: ['Interdire les voitures', 'Limiter le réchauffement nettement sous 2 °C', "Planter un milliard d'arbres", 'Supprimer internet la nuit'],
          answer: 1,
          explanation: 'Nettement en dessous de 2 °C, en poursuivant les efforts pour 1,5 °C.',
        },
      },
    ],
  },
  {
    id: 'e2016',
    name: "L'Éveil des Machines",
    label: 'Salle 2',
    years: '2016 – 2026',
    startYear: 2016,
    endYear: 2026,
    tagline: 'Les machines apprennent, les fusées reviennent se poser.',
    puzzle: 'quiz',
    component: {
      id: 'sync-crystal',
      name: 'Cristal de synchronisation',
      description: 'Il aligne le prototype sur la bonne année. Sans lui, on vise au hasard.',
    },
    exhibits: [
      {
        id: 'reusable-rocket',
        era: 'e2016',
        field: 'Transport',
        title: 'La fusée réutilisable',
        year: '2017',
        summary: 'Après un premier atterrissage en 2015, un premier étage de Falcon 9 déjà utilisé revole en orbite en 2017.',
        impact: "Le coût d'accès à l'espace s'effondre : constellations de satellites, internet par satellite…",
        speculative: false,
        model: 'rocket',
        keywords: ['fusée', 'fusee', 'rocket', 'falcon', 'spacex', 'espace', 'réutilisable'],
        clue: 'Ne jette aucune pièce du prototype : comme un premier étage de fusée, tout peut resservir après un atterrissage.',
        suggestions: ['Comment une fusée peut-elle atterrir ?', 'Pourquoi réutiliser coûte moins cher ?'],
        question: {
          id: 'q-rocket',
          prompt: "Pourquoi la fusée réutilisable change-t-elle l'accès à l'espace ?",
          choices: ['Elle est plus jolie', "Elle fait baisser fortement le coût d'un lancement", 'Elle va plus vite que la lumière', 'Elle fonctionne au charbon'],
          answer: 1,
          explanation: 'Réutiliser le premier étage évite de jeter la partie la plus chère.',
        },
      },
      {
        id: 'mrna',
        era: 'e2016',
        field: 'Médecine',
        title: 'Les vaccins à ARN messager',
        year: '2020',
        summary: "Fin 2020, les premiers vaccins à ARNm contre la COVID-19 sont autorisés, moins d'un an après l'identification du virus.",
        impact: 'Une plateforme rapide à adapter. Katalin Karikó et Drew Weissman reçoivent le Nobel de médecine 2023.',
        speculative: false,
        model: 'vaccine',
        keywords: ['arn', 'arnm', 'mrna', 'vaccin', 'covid', 'karikó', 'kariko'],
        clue: "Envoie au prototype un simple message d'instructions : il fabriquera lui-même la pièce manquante, comme une cellule avec l'ARNm.",
        suggestions: ["Comment marche un vaccin à ARN messager ?", 'Pourquoi a-t-il été si rapide à créer ?'],
        question: {
          id: 'q-mrna',
          prompt: 'Quel type de vaccin a été autorisé fin 2020 contre la COVID-19 ?',
          choices: ['Vaccin à ARN messager', 'Vaccin par disquette', 'Vaccin solaire', 'Aucun'],
          answer: 0,
          explanation: "Les vaccins à ARNm ont été développés en moins d'un an.",
        },
      },
      {
        id: 'alphafold',
        era: 'e2016',
        field: 'Science',
        title: 'AlphaFold',
        year: '2020',
        summary: "L'IA AlphaFold 2 prédit la forme 3D des protéines avec une précision proche de l'expérience.",
        impact: 'Des structures pour des centaines de millions de protéines, en libre accès. Nobel de chimie 2024.',
        speculative: false,
        model: 'molecule',
        keywords: ['alphafold', 'protéine', 'proteine', 'deepmind', 'structure'],
        clue: "Le cristal du prototype doit être replié dans la bonne forme 3D. Une IA sait prédire ce genre de pliage.",
        suggestions: ['Pourquoi la forme d’une protéine compte ?', "Qu'a changé AlphaFold pour les chercheurs ?"],
        question: {
          id: 'q-alphafold',
          prompt: 'Que prédit AlphaFold ?',
          choices: ['La météo', 'Les résultats du loto', 'La forme 3D des protéines', 'Le cours de la bourse'],
          answer: 2,
          explanation: 'AlphaFold prédit la structure des protéines à partir de leur séquence.',
        },
      },
      {
        id: 'llm',
        era: 'e2016',
        field: 'IA',
        title: 'Les grands modèles de langage',
        year: '2017 – 2022',
        summary:
          "L'architecture Transformer (2017) mène aux grands modèles de langage ; fin 2022, les assistants conversationnels arrivent dans le grand public.",
        impact: "L'IA devient un outil du quotidien… et pose des questions de fiabilité, d'énergie et de vie privée.",
        speculative: false,
        model: 'chat',
        keywords: ['llm', 'chatgpt', 'claude', 'transformer', 'langage', 'assistant', 'chatbot', 'ia générative'],
        clue: "Le module de dialogue du prototype radote. Vérifie toujours ce qu'il dit : un modèle de langage peut se tromper.",
        suggestions: ["C'est quoi un Transformer ?", 'Pourquoi une IA peut-elle inventer des choses ?'],
        question: {
          id: 'q-llm',
          prompt: 'Quelle architecture, publiée en 2017, a mené aux grands modèles de langage ?',
          choices: ['Le Transformer', 'Le Minitel', 'Le tableur', 'Le GPS'],
          answer: 0,
          explanation: "L'article « Attention Is All You Need » (2017) introduit le Transformer.",
        },
      },
      {
        id: 'solar',
        era: 'e2016',
        field: 'Énergie',
        title: "Le solaire, électricité la moins chère",
        year: '2020',
        summary: "L'Agence internationale de l'énergie estime que, dans les meilleurs sites, le solaire offre « l'électricité la moins chère de l'histoire ».",
        impact: "Le prix des panneaux a chuté d'environ 90 % en dix ans : le solaire devient la première source de nouvelles capacités.",
        speculative: false,
        model: 'solar',
        keywords: ['solaire', 'solar', 'panneau', 'photovoltaïque', 'photovoltaique', 'énergie', 'aie'],
        clue: 'Oriente les cellules du prototype vers la lumière : le soleil est devenu la source d’électricité la moins chère.',
        suggestions: ['Pourquoi le solaire est-il devenu si bon marché ?', 'Et la nuit, comment on fait ?'],
        question: {
          id: 'q-solar',
          prompt: "Selon l'AIE (2020), que devient le solaire dans les meilleurs sites ?",
          choices: ["L'électricité la moins chère de l'histoire", 'Une énergie interdite', 'La plus polluante', 'Une source qui ne marche que la nuit'],
          answer: 0,
          explanation: 'Le prix des panneaux a chuté d’environ 90 % en dix ans.',
        },
      },
    ],
  },
  {
    id: 'e2026',
    name: 'Les Machines Discrètes',
    label: 'Salle 3',
    years: '2026 – 2036',
    startYear: 2026,
    endYear: 2036,
    tagline: "L'IA se fait discrète, l'énergie se stocke.",
    puzzle: 'quiz',
    component: {
      id: 'neural-core',
      name: 'Noyau neuronal',
      description: 'Le cerveau du prototype. Il calcule la trajectoire du retour.',
    },
    exhibits: [
      {
        id: 'medical-copilot',
        era: 'e2026',
        field: 'Médecine',
        title: "Les copilotes IA à l'hôpital",
        year: '≈ 2028',
        summary:
          "Les copilotes ont appris sur des millions de radios et de scanners annotés par des médecins. Ils trient les examens, signalent les cas urgents en tête de file et résument le dossier du patient. Chaque décision reste validée par un médecin.",
        impact:
          "Point de départ réel : en 2024, l'agence américaine du médicament (FDA) avait déjà autorisé des centaines de dispositifs médicaux à base d'IA, surtout en radiologie.",
        speculative: true,
        model: 'scanner',
        keywords: ['copilote', 'hôpital', 'hopital', 'médecin', 'medecin', 'imagerie', 'radiologie', 'diagnostic', 'radio', 'scanner'],
        clue: "Le noyau propose un diagnostic du prototype… mais c'est toi qui décides. Un copilote conseille, l'humain tranche.",
        suggestions: ['Comment une IA apprend-elle à lire une radio ?', 'Qui valide le diagnostic ?'],
        question: {
          id: 'q-copilot',
          prompt: 'Sur quoi les copilotes médicaux ont-ils appris à repérer une urgence ?',
          choices: ['Sur des séries télé médicales', 'Sur des millions d’images annotées par des médecins', 'Sur des horoscopes', 'Ils devinent au hasard'],
          answer: 1,
          explanation: "Ils apprennent sur des images déjà annotées par des médecins, et le médecin valide toujours la décision.",
        },
      },
      {
        id: 'robotaxi',
        era: 'e2026',
        field: 'Transport',
        title: 'Les robotaxis',
        year: '≈ 2030',
        summary:
          "Un robotaxi voit la rue avec trois sens : des caméras, des radars et un lidar, un laser qui mesure les distances. Une IA fusionne ces données en une carte 3D, prévoit les gestes des piétons et choisit la trajectoire. Après des millions de kilomètres de tests, les flottes s'étendent ville par ville.",
        impact:
          'Point de départ réel : depuis 2020, Waymo transporte des passagers sans conducteur à Phoenix, puis à San Francisco et Los Angeles.',
        speculative: true,
        model: 'car',
        keywords: ['robotaxi', 'autonome', 'sans conducteur', 'taxi', 'voiture autonome', 'lidar', 'waymo'],
        clue: 'Le pilote automatique du prototype a besoin de capteurs propres pour « voir » sa route dans le temps.',
        suggestions: ['Comment une voiture autonome voit-elle la route ?', "C'est quoi un lidar ?"],
        question: {
          id: 'q-robotaxi',
          prompt: 'Quel capteur du robotaxi mesure les distances avec un laser ?',
          choices: ['Le lidar', 'Le thermomètre', 'Le micro', 'Le compteur de vitesse'],
          answer: 0,
          explanation: 'Le lidar envoie des impulsions laser et mesure le temps de retour pour connaître les distances.',
        },
      },
      {
        id: 'dac',
        era: 'e2026',
        field: 'Environnement',
        title: 'Capture directe du CO₂',
        year: '≈ 2032',
        summary:
          "De grands ventilateurs font passer l'air dans un filtre qui retient le CO₂. Chauffé vers 100 °C, le filtre relâche le gaz, qu'on dissout dans l'eau et qu'on injecte dans le basalte. En deux ans, il s'y transforme en roche.",
        impact:
          "Point de départ réel : en 2021, l'usine Orca de Climeworks, en Islande, captait environ 4 000 tonnes de CO₂ par an. C'est minuscule face à nos émissions : les réduire reste la priorité.",
        speculative: true,
        model: 'capture',
        keywords: ['capture', 'co2', 'carbone', 'air', 'dac', 'climeworks', 'basalte', 'orca', 'islande', 'carbfix', 'ventilateur'],
        clue: 'Le filtre du prototype est encrassé. Mieux vaut éviter de le salir que de le nettoyer après coup.',
        suggestions: ['Comment aspire-t-on le CO₂ de l’air ?', 'Que devient le CO₂ capturé ?'],
        question: {
          id: 'q-dac',
          prompt: 'Que devient le CO₂ injecté dans le basalte, en Islande ?',
          choices: ['Il redevient du pétrole', "Il s'échappe dans l'air", 'Il se transforme en roche', 'Il devient de l’eau potable'],
          answer: 2,
          explanation: 'Au contact du basalte, le CO₂ dissous se minéralise : il devient de la roche, pour très longtemps.',
        },
      },
      {
        id: 'bci',
        era: 'e2026',
        field: 'Médecine',
        title: 'Les interfaces cerveau-machine',
        year: '≈ 2030',
        summary:
          "Des chirurgiens posent une fine grille d'électrodes sur la zone du cerveau qui commande la parole. Quand le patient essaie de parler, une IA reconnaît les signaux de chaque son et les transforme en texte, puis en voix de synthèse.",
        impact:
          'Point de départ réel : en 2023, des équipes de Stanford et de l’université de Californie à San Francisco ont permis à des patientes paralysées de communiquer à plus de 60 mots par minute.',
        speculative: true,
        model: 'brain',
        keywords: ['interface', 'cerveau', 'implant', 'bci', 'neuralink', 'paralysie', 'électrode', 'electrode'],
        clue: "Le noyau neuronal se connecte à des signaux très faibles : il faut les amplifier et les décoder, comme un implant cérébral.",
        suggestions: ['Comment un implant lit-il le cerveau ?', 'Quels risques pour la vie privée ?'],
        question: {
          id: 'q-bci',
          prompt: "Que décode l'IA d'un implant de parole ?",
          choices: ['Les rêves du patient', 'Ses pensées secrètes', 'Les signaux de la zone du cerveau qui commande la parole', 'Son rythme cardiaque'],
          answer: 2,
          explanation: "L'implant lit l'activité de la zone de la parole quand le patient essaie de parler ; l'IA la traduit en mots.",
        },
      },
      {
        id: 'solid-state',
        era: 'e2026',
        field: 'Énergie',
        title: 'Les batteries solides',
        year: '≈ 2030',
        summary:
          "Les chimistes ont remplacé le liquide inflammable de la batterie par une fine couche de céramique. On peut alors utiliser du lithium pur, bien plus dense. Le plus dur a été d'empêcher les dendrites, de minuscules aiguilles de lithium qui percent la cellule, puis de produire ces couches en masse.",
        impact:
          'Point de départ réel : au milieu des années 2020, Toyota, Samsung SDI et QuantumScape testaient des cellules solides et visaient une production vers 2027-2028.',
        speculative: true,
        model: 'battery',
        keywords: ['batterie', 'solide', 'stockage', 'électrolyte', 'electrolyte', 'lithium', 'dendrite', 'céramique', 'ceramique', 'toyota', 'quantumscape', 'samsung', 'anode'],
        clue: "Remplace le liquide de la cellule par un électrolyte solide : plus d'énergie, moins de risque d'incendie.",
        suggestions: ["Qu'est-ce qui change avec une batterie solide ?", "C'est quoi une dendrite ?"],
        question: {
          id: 'q-battery',
          prompt: 'Quel problème a-t-il fallu régler pour fabriquer des batteries solides ?',
          choices: ['Elles étaient trop légères', 'Les dendrites, des aiguilles de lithium qui percent la cellule', 'Elles ne marchaient que la nuit', 'Elles attiraient les aimants'],
          answer: 1,
          explanation: "Les dendrites provoquent des courts-circuits : il a fallu des couches solides assez résistantes pour les bloquer.",
        },
      },
    ],
  },
  {
    id: 'e2036',
    name: 'La Maison qui Pense',
    label: 'Salle 4',
    years: '2036 – 2046',
    startYear: 2036,
    endYear: 2046,
    tagline: 'Le soleil en bouteille et des robots à la maison.',
    puzzle: 'quiz',
    component: {
      id: 'fusion-cell',
      name: 'Cellule de fusion',
      description: "La source d'énergie du saut final vers 2046.",
    },
    exhibits: [
      {
        id: 'fusion',
        era: 'e2036',
        field: 'Énergie',
        title: "L'électricité de fusion",
        year: '≈ 2040',
        summary:
          "Dans un tokamak, un anneau d'aimants géants enferme un gaz d'hydrogène chauffé à plus de 100 millions de degrés. Les noyaux fusionnent et libèrent de la chaleur, qui fait tourner une turbine. Des aimants supraconducteurs plus puissants ont permis de construire des machines plus petites.",
        impact:
          "Point de départ réel : en 2022, le laboratoire américain NIF a obtenu pour la première fois plus d'énergie de fusion que l'énergie apportée par ses lasers. Le réacteur ITER est en construction en France, à Cadarache.",
        speculative: true,
        model: 'torus',
        keywords: ['fusion', 'iter', 'tokamak', 'plasma', 'nucléaire', 'nucleaire', 'hydrogène', 'hydrogene', 'nif', 'cadarache', 'deutérium', 'deuterium', 'tritium', 'supraconducteur'],
        clue: 'La cellule finale confine un plasma dans un anneau magnétique. Garde l’anneau bien centré, sinon tout s’éteint.',
        suggestions: ['Quelle différence entre fusion et fission ?', "Qu'est-ce qu'ITER ?"],
        question: {
          id: 'q-fusion',
          prompt: 'Que fait-on fusionner dans une centrale à fusion ?',
          choices: ["Des noyaux d'uranium", 'Des noyaux légers d’hydrogène', 'Du charbon', 'Des aimants'],
          answer: 1,
          explanation: "On fusionne des noyaux d'hydrogène (deutérium et tritium). L'uranium, on le casse : c'est la fission.",
        },
      },
      {
        id: 'companion-robot',
        era: 'e2036',
        field: 'IA',
        title: 'Les robots compagnons',
        year: '≈ 2040',
        summary:
          "Ils sont nés de deux progrès : des IA capables de tenir une conversation et des robots domestiques plus sûrs et moins chers. Testés d'abord chez des personnes âgées, ils rappellent les médicaments, préviennent en cas de chute et discutent… comme Tiko.",
        impact:
          "Point de départ réel : dès 2022, l'État de New York a fourni le robot ElliQ à des centaines de personnes âgées isolées. Enjeux : vie privée et garder l'humain aux commandes.",
        speculative: true,
        model: 'robot',
        keywords: ['robot', 'compagnon', 'tiko', 'domestique', 'assistant', 'elliq'],
        clue: 'Le prototype doit toujours avoir un bouton « muet » et rester sous ton contrôle — Tiko est d’accord.',
        suggestions: ['À quoi sert un robot compagnon ?', 'Comment protéger sa vie privée avec un robot ?'],
        question: {
          id: 'q-robot',
          prompt: 'Quel contrôle un robot compagnon responsable doit-il offrir ?',
          choices: ['Aucun', "L'empêcher de s'éteindre", 'Lire tous vos messages', 'Pouvoir le rendre muet et régler sa fréquence'],
          answer: 3,
          explanation: "L'utilisateur garde la main : couper, réduire, régler.",
        },
      },
      {
        id: 'gene-therapy',
        era: 'e2036',
        field: 'Médecine',
        title: 'Les thérapies géniques personnalisées',
        year: '≈ 2038',
        summary:
          "On lit le génome du patient, on repère la lettre fautive de son ADN, puis on conçoit un éditeur de gènes qui la corrige. Le traitement voyage jusqu'au foie dans une bulle de graisse, comme les vaccins à ARN. Il ne sert qu'à une seule personne.",
        impact:
          "Point de départ réel : en 2023, Casgevy, une thérapie basée sur CRISPR, est autorisée contre la drépanocytose. En 2025, à Philadelphie, un bébé reçoit le premier éditeur de gènes conçu pour lui seul.",
        speculative: true,
        model: 'dna',
        keywords: ['thérapie', 'therapie', 'génique', 'genique', 'gène', 'personnalisé', 'drépanocytose', 'casgevy', 'éditeur de gènes', 'editeur de genes', 'mutation', 'foie', 'nanoparticule', 'philadelphie', 'sur mesure'],
        clue: "Chaque prototype est unique : la réparation finale doit être faite sur mesure, pas en série.",
        suggestions: ["Comment corrige-t-on une lettre de l'ADN ?", 'Pourquoi “personnalisée” ?'],
        question: {
          id: 'q-gene',
          prompt: 'Quelle maladie a été traitée par la première thérapie CRISPR autorisée (2023) ?',
          choices: ['La grippe', 'Le rhume', 'La myopie', 'La drépanocytose'],
          answer: 3,
          explanation: 'Casgevy, basée sur CRISPR, a été autorisée en 2023 contre la drépanocytose.',
        },
      },
      {
        id: 'smart-city',
        era: 'e2036',
        field: 'Communication',
        title: 'La ville et ses serveurs en orbite',
        year: '≈ 2042',
        summary:
          "Les capteurs de la ville envoient leurs relevés de température à des satellites équipés de processeurs. Alimentés par le soleil, ils calculent en orbite et renvoient une carte des îlots de chaleur. Le plus dur a été de refroidir les serveurs : dans le vide, il n'y a pas d'air pour emporter la chaleur.",
        impact:
          "Point de départ réel : en janvier 2026, SpaceX, l’entreprise d’Elon Musk, a déposé un projet de centres de données en orbite. Alimenter les serveurs et évacuer leur chaleur sont deux défis distincts.",
        speculative: true,
        model: 'city',
        keywords: ['satellite', 'spacex', 'musk', 'orbite', 'serveurs', 'ville', 'iot', 'capteur', 'connecté', 'connecte', 'smart city', 'objets connectés'],
        clue: 'Reconnecte le prototype au réseau de la maison de 2046 : ses capteurs te guideront jusqu’à la bonne pièce.',
        suggestions: ['Pourquoi mettre des serveurs en orbite ?', 'Quels risques pour nos données ?'],
        question: {
          id: 'q-city',
          prompt: 'Pourquoi refroidir des serveurs en orbite est-il difficile ?',
          choices: ['Il fait trop chaud dans l’espace', "Dans le vide, il n'y a pas d'air pour emporter la chaleur", 'Les satellites tournent trop vite', 'Le soleil les éteint'],
          answer: 1,
          explanation: 'Sans air, la chaleur ne peut partir que par rayonnement : il faut de grands radiateurs.',
        },
      },
      {
        id: 'time-prototype',
        era: 'e2036',
        field: 'Science',
        title: 'Le prototype temporel',
        year: '2046',
        summary:
          "Ses inventeurs sont partis d'un fait démontré par Einstein : le temps ne s'écoule pas au même rythme partout. Ils ont assemblé quatre pièces, la bobine chronale, le cristal de synchronisation, le noyau neuronal et la cellule de fusion, pour courber ce rythme… et le prototype nous a envoyés en 2006.",
        impact:
          "Point de départ réel : les horloges des satellites GPS avancent d'environ 38 microsecondes par jour par rapport au sol. Sans correction, le GPS se tromperait de plusieurs kilomètres chaque jour.",
        speculative: true,
        model: 'crystal',
        keywords: ['prototype', 'temps', 'machine', 'voyage', 'temporel', 'einstein', 'relativité', 'relativite', 'gps'],
        clue: 'Le schéma complet du prototype est ici : installe les 4 composants dans l’ordre des salles et vise 2046.',
        suggestions: ['Le temps passe-t-il pareil partout ?', 'Pourquoi corrige-t-on l’heure des satellites GPS ?'],
        question: {
          id: 'q-prototype',
          prompt: "Pourquoi corrige-t-on l'heure des satellites GPS ?",
          choices: ['Ils changent de fuseau horaire', 'Leurs piles s’usent', "Le temps ne s'écoule pas au même rythme en orbite et au sol", 'Pour fêter le Nouvel An'],
          answer: 2,
          explanation: "C'est la relativité d'Einstein : vitesse et gravité changent le rythme du temps. Sans correction, le GPS dériverait.",
        },
      },
    ],
  },
];

export const ERA_COUNT = ERAS.length;

/** Exhibits the player must examine before the exit exam (and the arcade) unlock. */
export const REQUIRED_DISCOVERIES = 3;
/** Number of questions in a room's exit exam. */
export const EXAM_SIZE = 3;

export function getEra(index: number): Era {
  return ERAS[Math.max(0, Math.min(ERAS.length - 1, index))];
}

export function getEraById(id: EraId): Era | undefined {
  return ERAS.find((e) => e.id === id);
}

export const ALL_EXHIBITS: Innovation[] = ERAS.flatMap((e) => e.exhibits);

export function findExhibit(id: string): Innovation | undefined {
  return ALL_EXHIBITS.find((x) => x.id === id);
}

/** Exit exam: questions about the inventions the player actually examined (padded with the rest). */
export function examFor(era: Era, discovered: string[]): QuizQuestion[] {
  const seen = era.exhibits.filter((x) => discovered.includes(x.id));
  const rest = era.exhibits.filter((x) => !discovered.includes(x.id));
  return [...seen, ...rest].slice(0, EXAM_SIZE).map((x) => x.question);
}

/** Repair clues collected so far (the « Carnet de réparation »). */
export function cluesFor(discovered: string[]): { exhibit: Innovation; era: Era }[] {
  return ERAS.flatMap((era) => era.exhibits.filter((x) => discovered.includes(x.id)).map((exhibit) => ({ exhibit, era })));
}
