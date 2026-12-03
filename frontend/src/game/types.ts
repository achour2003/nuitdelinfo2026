/**
 * Frontend game types. Mirrors the contract planned for `/shared`
 * (Innovation, Progress). When `/shared` lands, re-export from there.
 */
export type EraId = 'e2006' | 'e2016' | 'e2026' | 'e2036';
export type SceneId = EraId | 'home2046';

export type Field = 'Communication' | 'Médecine' | 'IA' | 'Transport' | 'Environnement' | 'Énergie' | 'Science';

export type ModelKind =
  | 'phone'
  | 'dna'
  | 'brain'
  | 'car'
  | 'globe'
  | 'rocket'
  | 'vaccine'
  | 'molecule'
  | 'chat'
  | 'solar'
  | 'scanner'
  | 'capture'
  | 'battery'
  | 'torus'
  | 'robot'
  | 'city'
  | 'crystal';

export interface Innovation {
  id: string;
  era: EraId;
  field: Field;
  title: string;
  year: string;
  summary: string;
  impact: string;
  /** true for imagined futures (2026+): shown with a "speculative" badge. */
  speculative: boolean;
  model: ModelKind;
  keywords: string[];
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  choices: string[];
  answer: number;
  explanation: string;
}

export interface RepairComponent {
  id: string;
  name: string;
  description: string;
}

export interface Era {
  id: EraId;
  label: string;
  years: string;
  startYear: number;
  endYear: number;
  tagline: string;
  puzzle: 'quiz' | 'breakout';
  component: RepairComponent;
  exhibits: Innovation[];
  quiz: QuizQuestion[];
}

export type Phase = 'intro' | 'explore' | 'puzzle' | 'jumping' | 'ending' | 'finished';

export interface Progress {
  eraIndex: number;
  discovered: string[];
  componentsEarned: string[];
  aiEnabled: boolean;
  phase: Phase;
  liteMode: boolean;
}
