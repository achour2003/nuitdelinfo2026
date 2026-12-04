import { useEffect, useState } from 'react';
import { engineLabel, fetchAiStats, fetchCopiloteMeta, type AiStats, type CopiloteMeta } from '../lib/ai';

export interface LiveAi {
  meta?: CopiloteMeta;
  stats?: AiStats;
  /** The backend did not answer: Tiko runs on its scripted cards. */
  down: boolean;
}

/** What the server really runs and measures (défi A). Re-read whenever `refresh` changes. */
export function useLiveAi(refresh: unknown): LiveAi {
  const [live, setLive] = useState<LiveAi>({ down: false });
  useEffect(() => {
    let current = true;
    Promise.all([fetchCopiloteMeta(), fetchAiStats()])
      .then(([meta, stats]) => current && setLive({ meta, stats, down: false }))
      .catch(() => current && setLive((prev) => ({ ...prev, down: true })));
    return () => {
      current = false;
    };
  }, [refresh]);
  return live;
}

const DOWN = 'Serveur injoignable : Tiko répond avec ses fiches scriptées (mode dégradé).';

export function ServerModel({ meta, down }: LiveAi) {
  if (down) return <p>{DOWN}</p>;
  if (!meta) return <p>Lecture du modèle auprès du serveur…</p>;
  return (
    <p>
      Le serveur utilise en ce moment : <strong>{engineLabel(meta.engine)}</strong> (lu sur <code>GET /ai/meta</code>).
    </p>
  );
}

const perAction = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

export function MeasuredCalls({ stats, down }: LiveAi) {
  if (down || !stats) return null;
  return (
    <p aria-live="polite">
      Mesuré par le serveur depuis son démarrage : <strong>{stats.aiCalls}</strong> appel(s) IA pour{' '}
      <strong>{stats.actions}</strong> question(s), soit <strong>{perAction(stats.callsPerAction)}</strong> appel par action.
      Avis des joueurs : <span aria-label={`${stats.feedback.up} avis positifs`}>👍 {stats.feedback.up}</span> ·{' '}
      <span aria-label={`${stats.feedback.down} avis négatifs`}>👎 {stats.feedback.down}</span> (lu sur <code>GET /ai/stats</code>).
    </p>
  );
}
