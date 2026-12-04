import type { Era } from "../../../shared/ai";
import { INNOVATIONS } from "../ai/innovations";

/**
 * Local, zero-dependency retriever over the inventions knowledge DB.
 *
 * Fully sovereign (no cloud, no model download): TF-IDF-ish cosine over a tiny
 * corpus. This is the anti-hallucination backbone — generation is told to use
 * ONLY what this returns, and to refuse when nothing relevant is found.
 *
 * Swappable later for transformers.js embeddings behind the same interface.
 */

export interface RetrievedDoc {
  era: Era;
  field: string;
  title: string;
  text: string;
  projected: boolean;
  score: number;
}

interface Indexed {
  era: Era;
  field: string;
  title: string;
  text: string;
  projected: boolean;
  tokens: string[];
}

const STOP = new Set([
  "the", "a", "an", "of", "to", "in", "on", "and", "or", "is", "was", "were",
  "for", "with", "that", "this", "it", "as", "at", "by", "be", "what", "how",
  "me", "i", "you", "about", "tell", "do", "did", "can", "my",
  // generic filler — a query made only of these is a non-specific "what's here?"
  "big", "happen", "happened", "cool", "important", "great", "famous", "best",
  "thing", "things", "stuff", "any", "there", "here", "was", "new", "give",
  // meta words about the domain itself (not concrete topics to match on)
  "innovation", "innovations", "invention", "inventions", "technology", "tech",
  "breakthrough", "discovery", "advance", "advancement", "development", "progress",
  "invent", "invented", "created", "made", "built", "discovered",
  // conversational glue ("hey, what's going on in 2016?")
  "hey", "hi", "hello", "yo", "please", "so", "ok", "whats", "going", "now", "then",
  "know", "like", "really", "some", "anything", "something", "were", "are", "will", "be",
]);

const isYear = (t: string) => /^\d{4}$/.test(t);

export function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

// Build the corpus once from the inventions DB.
const CORPUS: Indexed[] = Object.entries(INNOVATIONS).flatMap(([era, list]) =>
  list.map((i) => {
    const text = `${i.title} (${i.year}, ${i.field}): ${i.impact}`;
    return { era: era as Era, field: i.field, title: i.title, text, projected: i.projected ?? false, tokens: tokenize(text) };
  }),
);

// IDF over the corpus (small, so recompute at load is fine).
const DF = new Map<string, number>();
for (const doc of CORPUS) {
  for (const t of new Set(doc.tokens)) DF.set(t, (DF.get(t) ?? 0) + 1);
}
const N = CORPUS.length;
const idf = (t: string) => Math.log((N + 1) / ((DF.get(t) ?? 0) + 1)) + 1;

// Per-era vocabulary, used to tell "no reliable fact" from "generic ask".
const ERA_VOCAB = new Map<Era, Set<string>>();
for (const d of CORPUS) {
  if (!ERA_VOCAB.has(d.era)) ERA_VOCAB.set(d.era, new Set());
  for (const t of d.tokens) ERA_VOCAB.get(d.era)!.add(t);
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
  const mag = (m: Map<string, number>) =>
    Math.sqrt([...m.values()].reduce((s, w) => s + w * w, 0));
  const d = mag(a) * mag(b);
  return d === 0 ? 0 : dot / d;
}

/**
 * Retrieve top-k docs for a query, scoped to an era.
 * Returns [] when nothing clears `minScore` — the signal to refuse.
 */
export function retrieve(
  query: string,
  era: Era,
  opts: { k?: number; minScore?: number } = {},
): RetrievedDoc[] {
  const { k = 3, minScore = 0.08 } = opts;
  const qTokens = tokenize(query);
  const vocab = ERA_VOCAB.get(era) ?? new Set<string>();
  const content = qTokens.filter((t) => !isYear(t));

  // Query names concrete topic(s), none known for this era -> refuse (no_context).
  if (content.length > 0 && !content.some((t) => vocab.has(t))) return [];

  // Generic ask (only year/filler) -> return the era's headline innovation.
  if (content.length === 0) {
    const first = CORPUS.find((d) => d.era === era);
    return first ? [{ era: first.era, field: first.field, title: first.title, text: first.text, projected: first.projected, score: 1 }] : [];
  }

  const qv = vector(qTokens);
  return CORPUS.filter((d) => d.era === era)
    .map((d) => ({ era: d.era, field: d.field, title: d.title, text: d.text, projected: d.projected, score: cosine(qv, vector(d.tokens)) }))
    .filter((d) => d.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
