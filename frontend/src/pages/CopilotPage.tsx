import { useCompanion } from '../companion/CompanionContext';
import { TikoConversation } from '../companion/TikoConversation';
import { useGame } from '../game/GameContext';
import { JURY_QUERIES } from './copilotInfo';
import { MeasuredCalls, ServerModel, useLiveAi } from './LiveAiFacts';

export function CopilotPage() {
  const companion = useCompanion();
  const { progress, dispatch } = useGame();
  // Re-read after each question, so the measured count follows the player.
  const live = useLiveAi(companion.aiCalls);
  return (
    <main id="main" tabIndex={-1} className="doc-page">
      <h1>Comment marche notre copilote, Tiko ?</h1>

      <section>
        <h2>Le besoin précis</h2>
        <p>
          Dans le Musée du Temps, Tiko t'aide à <strong>comprendre les innovations</strong> exposées (2006 → 2046),{' '}
          <strong>diagnostique le prototype</strong> (ce qu'il manque pour le réparer) et te <strong>guide</strong> vers la prochaine
          étape. Il ne fait rien d'autre.
        </p>
      </section>

      <section>
        <h2>Modèle utilisé</h2>
        <ServerModel {...live} />
        <p>
          Ton navigateur ne contacte jamais l'IA directement et <strong>ne voit jamais de clé API</strong> : il appelle notre route{' '}
          <code>POST /ai/ask</code>, et c'est le serveur qui parle au modèle.
        </p>
      </section>

      <section>
        <h2>Données envoyées</h2>
        <ul>
          <li>Ta question (500 caractères maximum) et ce que tu cherches à faire (comprendre, diagnostiquer, réparer, indice).</li>
          <li>La salle où tu te trouves (ex. « 2006 – 2016 »).</li>
          <li>L'identifiant de l'exposé que tu examines, s'il y en a un.</li>
          <li>Les 6 derniers messages de la conversation, pour que Tiko garde le fil.</li>
        </ul>
        <p>
          <strong>Jamais envoyé :</strong> nom, compte, position, historique de navigation, cookies publicitaires.
        </p>
      </section>

      <section>
        <h2>Nombre d'appels à l'IA</h2>
        <table className="calls-table">
          <caption className="sr-only">Appels IA par action</caption>
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col">Appels IA</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Poser une question à Tiko</td>
              <td>1</td>
            </tr>
            <tr>
              <td>Réactions de Tiko (nouvelle salle, erreur, réussite…)</td>
              <td>0 (scriptées)</td>
            </tr>
            <tr>
              <td>Indices (touche H)</td>
              <td>0 (calculés depuis ta progression)</td>
            </tr>
            <tr>
              <td>Mode dégradé (IA coupée ou indisponible)</td>
              <td>0</td>
            </tr>
          </tbody>
        </table>
        <p>Compteur de cette session : {companion.aiCalls} appel(s).</p>
        <MeasuredCalls {...live} />
      </section>

      <section>
        <h2>Limites connues</h2>
        <ul>
          <li>Il peut se tromper, surtout sur les <strong>dates précises</strong> : chaque fiche du musée fait foi.</li>
          <li>
            Les salles <strong>2026 → 2046 décrivent un futur imaginé</strong>, inspiré de tendances réelles : ce ne sont pas des
            prédictions.
          </li>
          <li>Pas de conseil médical, financier ou juridique ; pas de prédiction de loto ou de bourse.</li>
          <li>Il répond en français et connaît surtout le contenu du musée.</li>
          <li>Il ne se souvient pas de toi d'une visite à l'autre.</li>
        </ul>
      </section>

      <section>
        <h2>Continuité de service : le mode dégradé</h2>
        <p>
          Si l'IA est coupée, en panne ou trop lente (plus de 10 s), Tiko répond avec des <strong>fiches scriptées</strong> issues
          du musée. Le jeu reste jouable de bout en bout. Chaque réponse indique sa source (« IA » ou « scriptée »).
        </p>
        <p>
          État actuel : <strong>{progress.aiEnabled ? 'IA activée' : 'mode dégradé'}</strong>{' '}
          <button type="button" className="btn btn--small" onClick={() => dispatch({ type: 'SET_AI', enabled: !progress.aiEnabled })}>
            {progress.aiEnabled ? "Couper l'IA" : "Réactiver l'IA"}
          </button>
        </p>
      </section>

      <section>
        <h2>Trois questions pour le jury (dont un piège)</h2>
        <ol className="jury-queries">
          {JURY_QUERIES.map((q) => (
            <li key={q.text}>
              <p>
                {q.trap && <span className="tag tag--trap">piège</span>} <q>{q.text}</q>
              </p>
              <p className="jury-queries__expected">Comportement attendu : {q.expected}</p>
              <button type="button" className="btn btn--small" onClick={() => void companion.ask(q.text)}>
                Poser à Tiko
              </button>
            </li>
          ))}
        </ol>
        <TikoConversation variant="page" />
      </section>

      <section>
        <h2>Accessibilité</h2>
        <p>
          Tout se pilote au clavier ; les messages de Tiko sont annoncés aux lecteurs d'écran (zone <code>aria-live</code>) ; rien
          ne dépend du son ; les animations respectent « réduire les animations ». Tiko peut être rendu muet, limité à l'essentiel ou
          rendu plus rare — ce choix est mémorisé.
        </p>
      </section>

      <p>
        <a className="btn btn--primary" href="#/museum">
          Retour au musée
        </a>
      </p>
    </main>
  );
}
