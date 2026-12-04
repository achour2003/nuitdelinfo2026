import type { Era } from '../../../shared/ai';
import { INNOVATIONS } from '../ai/innovations';
import type { RetrievedDoc } from '../engine/types';

/**
 * Local retriever over the knowledge base: TF-IDF cosine on a tiny corpus.
 * No cloud, no model download. It is the anti-hallucination backbone: the
 * model is grounded on what it returns, and an empty result means "no fact".
 */

interface Indexed extends Omit<RetrievedDoc, 'score'> {
  tokens: string[];
}

const STOP = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'and', 'or', 'is', 'was', 'were',
  'for', 'with', 'that', 'this', 'it', 'as', 'at', 'by', 'be', 'what', 'how',
  'me', 'i', 'you', 'about', 'tell', 'do', 'did', 'can', 'my',
  // Generic filler: a query made only of these is a non-specific "what's here?".
  'big', 'happen', 'happened', 'cool', 'important', 'great', 'famous', 'best',
  'thing', 'things', 'stuff', 'any', 'there', 'here', 'new', 'give',
  // Words about the domain itself, not concrete topics to match on.
  'innovation', 'innovations', 'invention', 'inventions', 'technology', 'tech',
  'breakthrough', 'discovery', 'advance', 'advancement', 'development', 'progress',
  'invent', 'invented', 'created', 'made', 'built', 'discovered',
  // Conversational glue ("hey, what's going on in 2016?").
  'hey', 'hi', 'hello', 'yo', 'please', 'so', 'ok', 'whats', 'going', 'now', 'then',
  'know', 'like', 'really', 'some', 'anything', 'something', 'are', 'will',
]);

const isYear = (t: string) => /^\d{4}$/.test(t);

export function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

const CORPUS: Indexed[] = Object.entries(INNOVATIONS).flatMap(([era, list]) =>
  list.map((i) => {
    const text = `${i.title} (${i.year}, ${i.field}): ${i.impact}`;
    return { era: era as Era, field: i.field, title: i.title, text, projected: i.projected ?? false, tokens: tokenize(text) };
  }),
);

const DF = new Map<string, number>();
for (const doc of CORPUS) {
  for (const t of new Set(doc.tokens)) DF.set(t, (DF.get(t) ?? 0) + 1);
}
const idf = (t: string) => Math.log((CORPUS.length + 1) / ((DF.get(t) ?? 0) + 1)) + 1;

/** Per-era vocabulary, to tell "no fact for this topic" from "generic question". */
const ERA_VOCAB = new Map<Era, Set<string>>();
for (const doc of CORPUS) {
  const vocab = ERA_VOCAB.get(doc.era) ?? new Set<string>();
  for (const t of doc.tokens) vocab.add(t);
  ERA_VOCAB.set(doc.era, vocab);
}

function vector(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  const v = new Map<string, number>();
  for (const [t, f] of tf) v.set(t, (f / tokens.length) * idf(t));
  return v;
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  for (const [t, w] of a) dot += w * (b.get(t) ?? 0);
  const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((s, w) => s + w * w, 0));
  const d = norm(a) * norm(b);
  return d === 0 ? 0 : dot / d;
}

const toDoc = ({ tokens: _tokens, ...doc }: Indexed, score: number): RetrievedDoc => ({ ...doc, score });

/**
 * Top-k facts of an era for a query. Returns [] when the query names a topic the
 * era doesn't know: the signal to decline rather than guess.
 */
export function retrieve(query: string, era: Era, opts: { k?: number; minScore?: number } = {}): RetrievedDoc[] {
  const { k = 3, minScore = 0.08 } = opts;
  const qTokens = tokenize(query);
  const content = qTokens.filter((t) => !isYear(t));
  const vocab = ERA_VOCAB.get(era) ?? new Set<string>();
  const eraDocs = CORPUS.filter((d) => d.era === era);

  if (content.length > 0 && !content.some((t) => vocab.has(t))) return [];
  // A generic question (only a year or filler) gets the era's headline fact.
  if (content.length === 0) return eraDocs.slice(0, 1).map((d) => toDoc(d, 1));

  const qv = vector(qTokens);
  return eraDocs
    .map((d) => toDoc(d, cosine(qv, vector(d.tokens))))
    .filter((d) => d.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
