import { Modal } from './Modal';

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Commandes" onClose={onClose}>
      <dl className="help-list">
        <dt>
          <kbd>Z</kbd>
          <kbd>Q</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> / <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> / <kbd>↑</kbd>
          <kbd>↓</kbd>
        </dt>
        <dd>Se déplacer (cliquer d'abord dans la salle)</dd>
        <dt>
          <kbd>←</kbd>
          <kbd>→</kbd> ou glisser la souris
        </dt>
        <dd>Tourner la tête (clic dans le vide : vue souris verrouillée, Échap pour sortir)</dd>
        <dt>
          <kbd>E</kbd> / <kbd>Entrée</kbd> / clic
        </dt>
        <dd>Examiner l'exposé visé, ou activer le prototype</dd>
        <dt>
          <kbd>L</kbd>
        </dt>
        <dd>Liste accessible des inventions (sans se déplacer)</dd>
        <dt>
          <kbd>C</kbd>
        </dt>
        <dd>Carnet de réparation : les indices récoltés</dd>
        <dt>
          <kbd>H</kbd>
        </dt>
        <dd>Indice de Tiko</dd>
        <dt>
          <kbd>T</kbd>
        </dt>
        <dd>Parler à Tiko</dd>
        <dt>
          <kbd>M</kbd>
        </dt>
        <dd>Rendre Tiko muet / le réactiver</dd>
        <dt>
          <kbd>Tab</kbd>
        </dt>
        <dd>Parcourir les boutons de l'interface</dd>
      </dl>
      <p>Tout est lisible sans le son. Les animations suivent le réglage « réduire les animations » de ton système.</p>
    </Modal>
  );
}
