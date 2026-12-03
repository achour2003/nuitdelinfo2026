import type { Era } from "../../../shared/ai";

/**
 * Seed dataset of real innovations per era. Grounds both the scripted fallbacks
 * and the live-model system prompt so the companion stays factual.
 *
 * Coordinate with Abdelhamid (défi D seeds the canonical `Innovation` store);
 * this is the AI-side copy kept deliberately small + cheap to send as context.
 * Future eras (2026/2036) are grounded in real trends, flagged as projections.
 */
export interface Innovation {
  field: string;
  title: string;
  year: number;
  /** One sentence a 12-year-old understands. */
  impact: string;
  /** True for 2026/2036 — the companion must flag these as not-yet-certain. */
  projected?: boolean;
}

export const INNOVATIONS: Record<Era, Innovation[]> = {
  "2006": [
    { field: "communication", title: "First Twitter message", year: 2006, impact: "Short public messages let news travel the world in seconds." },
    { field: "AI", title: "Deep learning revival", year: 2006, impact: "Researchers found a way to train much deeper neural networks." },
    { field: "energy", title: "Mass-market hybrid cars", year: 2006, impact: "Cars that mix petrol and electric cut fuel use on every trip." },
    { field: "medicine", title: "First HPV vaccine", year: 2006, impact: "A vaccine began preventing a cancer before it could start." },
  ],
  "2016": [
    { field: "AI", title: "AlphaGo beats a Go champion", year: 2016, impact: "An AI mastered a game long thought to need human intuition." },
    { field: "medicine", title: "CRISPR gene editing in trials", year: 2016, impact: "Scientists learned to edit DNA like text to fight disease." },
    { field: "transport", title: "Reusable rockets land upright", year: 2016, impact: "Rockets that fly back and land made space travel far cheaper." },
    { field: "energy", title: "Solar power hits grid parity", year: 2016, impact: "Sunlight became as cheap as fossil fuels in many places." },
  ],
  "2026": [
    { field: "AI", title: "Everyday AI copilots", year: 2026, impact: "Helpful AI assistants work beside people in most apps.", projected: true },
    { field: "medicine", title: "mRNA vaccines beyond COVID", year: 2026, impact: "The vaccine recipe is being aimed at flu and some cancers.", projected: true },
    { field: "energy", title: "Grid-scale batteries", year: 2026, impact: "Giant batteries store solar and wind power for the night.", projected: true },
    { field: "transport", title: "Driver-assist everywhere", year: 2026, impact: "Cars increasingly steer, brake, and park to help drivers.", projected: true },
  ],
  "2036": [
    { field: "energy", title: "First fusion pilot plants", year: 2036, impact: "Experimental plants aim to make clean power like the Sun.", projected: true },
    { field: "medicine", title: "Personalised medicine", year: 2036, impact: "Treatments may be tailored to each person's own biology.", projected: true },
    { field: "AI", title: "AI research partners", year: 2036, impact: "AI could help discover new materials and medicines faster.", projected: true },
    { field: "transport", title: "Clean regional air travel", year: 2036, impact: "Electric and hydrogen aircraft could fly short routes cleanly.", projected: true },
  ],
};

/** Compact, prompt-friendly summary of an era's innovations. */
export function innovationsSummary(era: Era): string {
  return INNOVATIONS[era]
    .map((i) => `- ${i.title} (${i.year}, ${i.field})${i.projected ? " [projected]" : ""}: ${i.impact}`)
    .join("\n");
}
