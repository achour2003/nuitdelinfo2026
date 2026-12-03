import type { Era, EraId, Innovation } from './types';

/**
 * Museum content. 2006–2026 = real innovations (dates checked).
 * 2026–2046 = imagined futures grounded in real trends, flagged `speculative`.
 * Content owners: Amine (structure) + Oussama/Abdelhamid (copy & backend seed).
 */
export const ERAS: Era[] = [
  {
    id: 'e2006',
    label: 'Salle 1',
    years: '2006 – 2016',
    startYear: 2006,
    endYear: 2016,
    tagline: 'Le monde se met dans la poche.',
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
        summary:
          "En 2007, l'iPhone popularise l'écran tactile multipoint et l'internet mobile. Android suit en 2008.",
        impact: "Internet passe du bureau à la poche : réseaux sociaux, GPS, paiement, photo… tout converge vers un seul appareil.",
        speculative: false,
        model: 'phone',
        keywords: ['smartphone', 'iphone', 'android', 'téléphone', 'telephone', 'mobile', 'tactile'],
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
      },
      {
        id: 'deep-learning',
        era: 'e2006',
        field: 'IA',
        title: "L'apprentissage profond",
        year: '2012',
        summary:
          "Le réseau de neurones AlexNet écrase la compétition de reconnaissance d'images ImageNet grâce aux cartes graphiques (GPU).",
        impact: "Point de départ de la vague d'IA moderne : vision, traduction, voix, puis IA générative.",
        speculative: false,
        model: 'brain',
        keywords: ['deep learning', 'apprentissage profond', 'alexnet', 'imagenet', 'neurone', 'gpu', 'ia', 'intelligence'],
      },
      {
        id: 'ev',
        era: 'e2006',
        field: 'Transport',
        title: 'La voiture électrique moderne',
        year: '2008 – 2012',
        summary:
          'Tesla Roadster (2008), Nissan Leaf (2010), Renault Zoe (2012) : les batteries lithium-ion rendent la voiture électrique crédible.',
        impact: "Le transport commence sa sortie du pétrole, et la demande en batteries fait chuter leur prix.",
        speculative: false,
        model: 'car',
        keywords: ['voiture', 'électrique', 'electrique', 'tesla', 'leaf', 'zoe', 'batterie', 'lithium'],
      },
      {
        id: 'paris-agreement',
        era: 'e2006',
        field: 'Environnement',
        title: 'Accord de Paris (COP21)',
        year: '2015',
        summary:
          'Presque tous les pays du monde s\'engagent à limiter le réchauffement « nettement en dessous de 2 °C », en visant 1,5 °C.',
        impact: "Premier cadre climatique universel : il oriente les politiques énergétiques des décennies suivantes.",
        speculative: false,
        model: 'globe',
        keywords: ['paris', 'cop21', 'climat', 'accord', 'réchauffement', 'rechauffement', 'co2'],
      },
    ],
    quiz: [
      {
        id: 'q1-crispr',
        prompt: 'À quoi sert CRISPR-Cas9 ?',
        choices: ['Recharger des batteries', "Couper l'ADN à un endroit précis", 'Compresser des vidéos', 'Prévoir la météo'],
        answer: 1,
        explanation: 'CRISPR-Cas9 agit comme des ciseaux moléculaires programmables.',
      },
      {
        id: 'q1-paris',
        prompt: "Quel objectif fixe l'Accord de Paris (2015) ?",
        choices: [
          'Interdire les voitures',
          'Limiter le réchauffement nettement sous 2 °C',
          'Planter un milliard d\'arbres',
          'Supprimer internet la nuit',
        ],
        answer: 1,
        explanation: 'Nettement en dessous de 2 °C, en poursuivant les efforts pour 1,5 °C.',
      },
      {
        id: 'q1-alexnet',
        prompt: "Qu'est-ce qui a rendu l'apprentissage profond possible en 2012 ?",
        choices: ['Les disquettes', 'Les cartes graphiques (GPU) et beaucoup de données', 'Le fax', 'La 2G'],
        answer: 1,
        explanation: 'AlexNet a été entraîné sur GPU avec les millions d\'images d\'ImageNet.',
      },
    ],
  },
  {
    id: 'e2016',
    label: 'Salle 2',
    years: '2016 – 2026',
    startYear: 2016,
    endYear: 2026,
    tagline: 'Les machines apprennent, les fusées reviennent.',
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
        summary:
          "Après un premier atterrissage en 2015, un premier étage de Falcon 9 déjà utilisé revole en orbite en 2017.",
        impact: "Le coût d'accès à l'espace s'effondre : constellations de satellites, internet par satellite…",
        speculative: false,
        model: 'rocket',
        keywords: ['fusée', 'fusee', 'rocket', 'falcon', 'spacex', 'espace', 'réutilisable'],
      },
      {
        id: 'mrna',
        era: 'e2016',
        field: 'Médecine',
        title: 'Les vaccins à ARN messager',
        year: '2020',
        summary:
          "Fin 2020, les premiers vaccins à ARNm contre la COVID-19 sont autorisés, moins d'un an après l'identification du virus.",
        impact: "Une plateforme rapide à adapter. Katalin Karikó et Drew Weissman reçoivent le Nobel de médecine 2023.",
        speculative: false,
        model: 'vaccine',
        keywords: ['arn', 'arnm', 'mrna', 'vaccin', 'covid', 'karikó', 'kariko'],
      },
      {
        id: 'alphafold',
        era: 'e2016',
        field: 'Science',
        title: 'AlphaFold',
        year: '2020',
        summary:
          "L'IA AlphaFold 2 prédit la forme 3D des protéines avec une précision proche de l'expérience.",
        impact: 'Des structures pour des centaines de millions de protéines, en libre accès. Nobel de chimie 2024.',
        speculative: false,
        model: 'molecule',
        keywords: ['alphafold', 'protéine', 'proteine', 'deepmind', 'structure'],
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
      },
      {
        id: 'solar',
        era: 'e2016',
        field: 'Énergie',
        title: "Le solaire, électricité la moins chère",
        year: '2020',
        summary:
          "L'Agence internationale de l'énergie estime que, dans les meilleurs sites, le solaire offre « l'électricité la moins chère de l'histoire ».",
        impact: 'Le prix des panneaux a chuté d\'environ 90 % en dix ans : le solaire devient la première source de nouvelles capacités.',
        speculative: false,
        model: 'solar',
        keywords: ['solaire', 'solar', 'panneau', 'photovoltaïque', 'photovoltaique', 'énergie', 'aie'],
      },
    ],
    quiz: [
      {
        id: 'q2-mrna',
        prompt: 'Quel type de vaccin a été autorisé fin 2020 contre la COVID-19 ?',
        choices: ['Vaccin à ARN messager', 'Vaccin par disquette', 'Vaccin solaire', 'Aucun'],
        answer: 0,
        explanation: "Les vaccins à ARNm ont été développés en moins d'un an.",
      },
      {
        id: 'q2-rocket',
        prompt: "Pourquoi la fusée réutilisable change-t-elle l'accès à l'espace ?",
        choices: ['Elle est plus jolie', "Elle fait baisser fortement le coût d'un lancement", 'Elle va plus vite que la lumière', 'Elle fonctionne au charbon'],
        answer: 1,
        explanation: "Réutiliser le premier étage évite de jeter la partie la plus chère.",
      },
      {
        id: 'q2-alphafold',
        prompt: "Que prédit AlphaFold ?",
        choices: ['La météo', 'Les résultats du loto', 'La forme 3D des protéines', 'Le cours de la bourse'],
        answer: 2,
        explanation: 'AlphaFold prédit la structure des protéines à partir de leur séquence.',
      },
    ],
  },
  {
    id: 'e2026',
    label: 'Salle 3',
    years: '2026 – 2036',
    startYear: 2026,
    endYear: 2036,
    tagline: "Futur imaginé : l'IA devient discrète, l'énergie se stocke.",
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
          "Imaginé : des IA relisent imageries et dossiers pour signaler les cas urgents, sous le contrôle des médecins.",
        impact: 'Tendance réelle : de nombreux dispositifs médicaux à base d\'IA sont déjà autorisés. Le médecin reste décisionnaire.',
        speculative: true,
        model: 'scanner',
        keywords: ['copilote', 'hôpital', 'hopital', 'médecin', 'medecin', 'imagerie', 'radiologie', 'diagnostic'],
      },
      {
        id: 'robotaxi',
        era: 'e2026',
        field: 'Transport',
        title: 'Les robotaxis',
        year: '≈ 2030',
        summary:
          "Imaginé : des taxis sans conducteur circulent dans de nombreuses grandes villes.",
        impact: 'Tendance réelle : des services de robotaxis fonctionnent déjà dans quelques villes depuis la fin des années 2010.',
        speculative: true,
        model: 'car',
        keywords: ['robotaxi', 'autonome', 'sans conducteur', 'taxi', 'voiture autonome'],
      },
      {
        id: 'dac',
        era: 'e2026',
        field: 'Environnement',
        title: 'Capture directe du CO₂',
        year: '≈ 2032',
        summary:
          "Imaginé : de grandes usines aspirent le CO₂ de l'air pour le stocker sous terre.",
        impact: "Tendance réelle : les premières usines existent depuis 2021, mais restent petites. Réduire les émissions reste prioritaire.",
        speculative: true,
        model: 'capture',
        keywords: ['capture', 'co2', 'carbone', 'air', 'dac'],
      },
      {
        id: 'bci',
        era: 'e2026',
        field: 'Médecine',
        title: 'Les interfaces cerveau-machine',
        year: '≈ 2030',
        summary:
          'Imaginé : des implants permettent à des personnes paralysées de parler ou d\'écrire par la pensée.',
        impact: 'Tendance réelle : des essais cliniques ont déjà restauré une forme de parole chez des patients (2023).',
        speculative: true,
        model: 'brain',
        keywords: ['interface', 'cerveau', 'implant', 'bci', 'neuralink', 'paralysie'],
      },
      {
        id: 'solid-state',
        era: 'e2026',
        field: 'Énergie',
        title: 'Les batteries solides',
        year: '≈ 2030',
        summary:
          'Imaginé : des batteries à électrolyte solide, plus denses et moins inflammables, équipent les véhicules.',
        impact: 'Tendance réelle : plusieurs constructeurs les testent ; la production de masse reste le défi.',
        speculative: true,
        model: 'battery',
        keywords: ['batterie', 'solide', 'stockage', 'électrolyte', 'electrolyte'],
      },
    ],
    quiz: [
      {
        id: 'q3-copilot',
        prompt: "Dans notre futur imaginé, qui prend la décision médicale finale ?",
        choices: ["L'IA seule", 'Le médecin', 'Le patient tiré au sort', 'Personne'],
        answer: 1,
        explanation: "Un copilote responsable assiste ; l'humain décide.",
      },
      {
        id: 'q3-dac',
        prompt: 'La capture directe du CO₂ remplace-t-elle la réduction des émissions ?',
        choices: ['Oui, totalement', 'Non, elle reste un complément', 'Elle augmente le CO₂', 'Elle produit du pétrole'],
        answer: 1,
        explanation: 'Elle reste petite et coûteuse : réduire les émissions reste prioritaire.',
      },
      {
        id: 'q3-battery',
        prompt: 'Quel avantage attend-on des batteries solides ?',
        choices: ['Elles sont en bois', 'Plus de densité et moins de risque d\'incendie', 'Elles ne stockent rien', 'Elles fonctionnent sans électrons'],
        answer: 1,
        explanation: "L'électrolyte solide est moins inflammable et permet plus d'énergie par kilo.",
      },
    ],
  },
  {
    id: 'e2036',
    label: 'Salle 4',
    years: '2036 – 2046',
    startYear: 2036,
    endYear: 2046,
    tagline: 'Futur imaginé : la maison qui pense, le soleil en bouteille.',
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
          "Imaginé : les premières centrales à fusion envoient de l'électricité sur le réseau.",
        impact: "Tendance réelle : le projet ITER et des start-ups visent la fusion, mais aucune centrale commerciale n'existe encore.",
        speculative: true,
        model: 'torus',
        keywords: ['fusion', 'iter', 'tokamak', 'plasma', 'nucléaire', 'nucleaire'],
      },
      {
        id: 'companion-robot',
        era: 'e2036',
        field: 'IA',
        title: 'Les robots compagnons',
        year: '≈ 2040',
        summary:
          'Imaginé : de petits robots aident à la maison, rappellent les médicaments et discutent… comme Tiko !',
        impact: 'Enjeux : vie privée, dépendance, et garder l\'humain aux commandes (bouton « muet » obligatoire).',
        speculative: true,
        model: 'robot',
        keywords: ['robot', 'compagnon', 'tiko', 'domestique', 'assistant'],
      },
      {
        id: 'gene-therapy',
        era: 'e2036',
        field: 'Médecine',
        title: 'Les thérapies géniques personnalisées',
        year: '≈ 2038',
        summary:
          'Imaginé : des traitements sur mesure corrigent des maladies génétiques rares, patient par patient.',
        impact: 'Tendance réelle : une première thérapie basée sur CRISPR a été autorisée en 2023 contre la drépanocytose.',
        speculative: true,
        model: 'dna',
        keywords: ['thérapie', 'therapie', 'génique', 'genique', 'gène', 'personnalisé', 'drépanocytose'],
      },
      {
        id: 'smart-city',
        era: 'e2036',
        field: 'Communication',
        title: 'La ville connectée',
        year: '≈ 2042',
        summary:
          "Imaginé : capteurs et objets connectés (IoT) régulent trafic, éclairage et énergie en temps réel.",
        impact: "Efficace… si les données sont protégées et l'énergie des serveurs maîtrisée.",
        speculative: true,
        model: 'city',
        keywords: ['ville', 'iot', 'capteur', 'connecté', 'connecte', 'smart city', 'objets connectés'],
      },
      {
        id: 'time-prototype',
        era: 'e2036',
        field: 'Science',
        title: 'Le prototype temporel',
        year: '2046',
        summary:
          'Fiction ! Le prototype portable de manipulation du temps… celui-là même qui nous a envoyés en 2006.',
        impact: "Seule pièce 100 % inventée du musée. Tiko insiste : « Ne réessayez pas ça chez vous. »",
        speculative: true,
        model: 'crystal',
        keywords: ['prototype', 'temps', 'machine', 'voyage', 'temporel'],
      },
    ],
    quiz: [
      {
        id: 'q4-fusion',
        prompt: "En 2026, existe-t-il des centrales à fusion commerciales ?",
        choices: ['Oui, partout', 'Non, la fusion est encore expérimentale', 'Oui, dans chaque maison', 'La fusion est interdite'],
        answer: 1,
        explanation: "ITER et d'autres projets sont expérimentaux : la fusion commerciale reste un pari.",
      },
      {
        id: 'q4-robot',
        prompt: 'Quel contrôle un robot compagnon responsable doit-il offrir ?',
        choices: ['Aucun', 'Pouvoir le rendre muet et régler sa fréquence', "L'empêcher de s'éteindre", 'Lire tous vos messages'],
        answer: 1,
        explanation: "L'utilisateur garde la main : couper, réduire, régler.",
      },
      {
        id: 'q4-prototype',
        prompt: 'Quelle pièce du musée est 100 % fictive ?',
        choices: ['CRISPR-Cas9', 'Le smartphone', 'Le prototype temporel', "L'Accord de Paris"],
        answer: 2,
        explanation: "Le prototype temporel est l'élément de fiction de notre histoire.",
      },
    ],
  },
];

export const ERA_COUNT = ERAS.length;

/** Exhibits the player must inspect before the time machine accepts a puzzle attempt. */
export const REQUIRED_DISCOVERIES = 3;

export function getEra(index: number): Era {
  const era = ERAS[Math.max(0, Math.min(ERAS.length - 1, index))];
  return era;
}

export function getEraById(id: EraId): Era | undefined {
  return ERAS.find((e) => e.id === id);
}

export const ALL_EXHIBITS: Innovation[] = ERAS.flatMap((e) => e.exhibits);

export function findExhibit(id: string): Innovation | undefined {
  return ALL_EXHIBITS.find((x) => x.id === id);
}
