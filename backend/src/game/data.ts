import type { Component, EraId, Innovation } from '../../../shared/types';

/**
 * Seed content. 2006 and 2016 are real history; 2026 and 2036 are imagined
 * (marked `speculative`) and grounded in current trends.
 * Draft: review wording with Oussama so the companion's fallbacks match.
 */
export const INNOVATIONS: readonly Innovation[] = [
  {
    id: 'smartphone',
    era: '2006',
    field: 'communication',
    title: 'The touchscreen smartphone',
    year: 2007,
    impact: 'Put the internet, maps and a camera in every pocket and created the app economy.',
    speculative: false,
    quiz: {
      question: 'What did multi-touch smartphones mostly replace?',
      choices: ['Physical keypads and styluses', 'Desktop computers entirely', 'Radio broadcasts'],
      answerIndex: 0,
    },
  },
  {
    id: 'crispr',
    era: '2006',
    field: 'medicine',
    title: 'CRISPR-Cas9 gene editing',
    year: 2012,
    impact: 'Made editing DNA precise and cheap, opening the way to treatments for genetic diseases.',
    speculative: false,
    quiz: {
      question: 'CRISPR-Cas9 is a tool to…',
      choices: ['Edit DNA', 'Store electricity', 'Compress video'],
      answerIndex: 0,
    },
  },
  {
    id: 'mass-ev',
    era: '2006',
    field: 'transport',
    title: 'The long-range electric car',
    year: 2012,
    impact: 'Showed electric cars could match petrol cars on range and speed, pushing the industry to switch.',
    speculative: false,
    quiz: {
      question: 'What mostly limited early electric cars?',
      choices: ['Battery range', 'Tyre size', 'Paint colour'],
      answerIndex: 0,
    },
  },
  {
    id: 'transformer',
    era: '2016',
    field: 'ai',
    title: 'The Transformer neural network',
    year: 2017,
    impact: 'The architecture behind today\'s large language models, including AI assistants.',
    speculative: false,
    quiz: {
      question: 'Which mechanism is at the heart of the Transformer?',
      choices: ['Attention', 'Vacuum tubes', 'Punch cards'],
      answerIndex: 0,
    },
  },
  {
    id: 'mrna-vaccine',
    era: '2016',
    field: 'medicine',
    title: 'mRNA vaccines',
    year: 2020,
    impact: 'Vaccines designed in days instead of years, first deployed at scale against COVID-19.',
    speculative: false,
    quiz: {
      question: 'An mRNA vaccine gives the body…',
      choices: ['Instructions to make a harmless protein', 'A weakened virus', 'Antibiotics'],
      answerIndex: 0,
    },
  },
  {
    id: 'protein-folding',
    era: '2016',
    field: 'ai',
    title: 'AI protein structure prediction',
    year: 2020,
    impact: 'Predicted the 3D shape of proteins in minutes, a 50-year-old biology problem.',
    speculative: false,
    quiz: {
      question: 'Why does a protein\'s shape matter?',
      choices: ['It decides what the protein does', 'It sets its colour', 'It has no effect'],
      answerIndex: 0,
    },
  },
  {
    id: 'solid-state-battery',
    era: '2026',
    field: 'energy',
    title: 'Solid-state batteries in everyday cars',
    year: 2030,
    impact: 'Imagined: safer batteries that charge in minutes, making electric transport the default.',
    speculative: true,
    quiz: {
      question: 'What replaces the liquid electrolyte in a solid-state battery?',
      choices: ['A solid material', 'Water', 'Petrol'],
      answerIndex: 0,
    },
  },
  {
    id: 'ai-drug-design',
    era: '2026',
    field: 'medicine',
    title: 'AI-designed medicines',
    year: 2032,
    impact: 'Imagined: drugs found by AI reach patients routinely, cutting development time.',
    speculative: true,
    quiz: {
      question: 'Which step can AI speed up most in drug discovery?',
      choices: ['Screening candidate molecules', 'Printing the box', 'Building the pharmacy'],
      answerIndex: 0,
    },
  },
  {
    id: 'fusion-grid',
    era: '2036',
    field: 'energy',
    title: 'Fusion power on the grid',
    year: 2040,
    impact: 'Imagined: the first fusion plants deliver steady low-carbon electricity.',
    speculative: true,
    quiz: {
      question: 'Fusion produces energy by…',
      choices: ['Joining light atoms', 'Burning coal', 'Splitting heavy atoms'],
      answerIndex: 0,
    },
  },
  {
    id: 'carbon-negative-city',
    era: '2036',
    field: 'environment',
    title: 'Carbon-negative cities',
    year: 2044,
    impact: 'Imagined: cities that capture more CO2 than they emit, through design and direct air capture.',
    speculative: true,
    quiz: {
      question: 'A carbon-negative city…',
      choices: ['Removes more CO2 than it emits', 'Bans all electricity', 'Has no buildings'],
      answerIndex: 0,
    },
  },
];

/** One repair part per era. Earning all four repairs the prototype: back to 2046. */
export const COMPONENTS: readonly Component[] = [
  { id: 'temporal-coil', era: '2006', name: 'Temporal coil' },
  { id: 'quantum-clock', era: '2016', name: 'Quantum clock' },
  { id: 'chrono-lens', era: '2026', name: 'Chrono lens' },
  { id: 'era-anchor', era: '2036', name: 'Era anchor' },
];

export function componentForEra(era: EraId): Component {
  const component = COMPONENTS.find((c) => c.era === era);
  if (!component) throw new Error(`No component defined for era ${era}`);
  return component;
}
