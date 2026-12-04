# Le Musée du Temps · The Museum of Time

**▶ Jouer maintenant : [museum.84-46-249-140.sslip.io](https://museum.84-46-249-140.sslip.io/)**

_Nuit de l'Info 2026. Un musée interactif et un escape game qui fait voyager de 2006 à 2046._
_An interactive museum and escape game, from 2006 to 2046. Built in one night._

---

## L'histoire

Nous sommes en **2046**. Vous testez pour la première fois un prototype qui manipule le temps.
Il tombe en panne et vous projette en **2006**, avec **Tiko**, votre petit robot compagnon.
Vous êtes au même endroit, mais le monde a complètement changé.

Pour rentrer chez vous, il faut réparer la machine. La pièce où vous vous trouvez devient un
musée des innovations qui ont marqué chaque époque : médecine, climat, intelligence
artificielle, énergie, transports… Vous les explorez et vous répondez aux énigmes. À chaque
époque réussie, vous gagnez une pièce du prototype et vous sautez dans la suivante.

> _« Pour revenir vers le futur, il faut d'abord comprendre comment on y est arrivé. »_

| Salle | Époque      | Nom                    | Pièce à récupérer          |
| ----- | ----------- | ---------------------- | -------------------------- |
| 1     | 2006 – 2016 | Le Monde dans la Poche | Bobine chronale            |
| 2     | 2016 – 2026 | L'Éveil des Machines   | Cristal de synchronisation |
| 3     | 2026 – 2036 | Les Machines Discrètes | Noyau neuronal             |
| 4     | 2036 – 2046 | La Maison qui Pense    | Cellule de fusion          |

Les deux premières salles racontent des faits réels : le smartphone, CRISPR, les vaccins à
ARN messager, AlphaFold… Les deux dernières imaginent un futur qui part des tendances
d'aujourd'hui, et le jeu indique toujours clairement ce qui relève de l'anticipation.

## Ce que nous avons construit

Nous avons relevé **cinq défis** pendant la nuit. Ils ne forment pas cinq projets séparés :
chacun est une partie d'un seul et même jeu.

### 🤖 Tiko, le robot compagnon _(défis « Copilote responsable » et « Mascotte d'antan »)_

Tiko vous accompagne dans tout le jeu. Il explique les innovations, donne des indices et
réagit à ce qui vous arrive, que ce soit une découverte, une erreur ou une réussite.

- **Il est honnête sur ses limites.** Une page explique comment il fonctionne, quelles
  informations il utilise et où il peut se tromper.
- **Il fonctionne même sans intelligence artificielle.** Si l'IA ne répond pas, Tiko passe
  sur des réponses préparées à l'avance et le jeu continue normalement.
- **C'est vous qui gardez la main.** Vous pouvez le rendre plus discret ou le couper, et il
  retient votre choix pour la prochaine visite.

### 🧱 Le casse-briques _(défi « Casse-site »)_

L'une des énigmes est un casse-briques revisité : vous cassez des briques de « technologie
dépassée » pour récupérer une pièce du prototype. Ce mini-jeu fait partie de l'histoire.

### ☕ Le Chronoscope, la console des erreurs _(défi « Un café, deux sucres »)_

Quand quelque chose plante, dans le navigateur d'un joueur, sur le serveur, dans la base de
données ou du côté de l'IA, l'erreur est enregistrée automatiquement. En quelques minutes,
un administrateur voit **ce qui s'est passé, quand, à quel endroit**, et dispose d'un
message clair pour corriger le problème. Il suit aussi les erreurs en direct.
Cette console est réservée aux administrateurs : [/admin/logs](https://museum.84-46-249-140.sslip.io/admin/logs)
(un code d'accès est demandé).

### 🏭 Une fabrication soignée, façon Toyota _(défi « Développez façon TPS »)_

Pendant toute la nuit, nous avons travaillé comme sur une chaîne de production de qualité.
Nous avons fait de nombreuses petites modifications, chacune relue par un coéquipier et
testée automatiquement avant d'entrer dans le projet. Si un contrôle qualité échoue, la
modification est bloquée : rien de cassé n'arrive dans le jeu en ligne.

### ♿ Pour tout le monde

Le jeu se joue entièrement **au clavier** et il est utilisable avec un **lecteur d'écran**.
Il se comprend **sans le son** et il réduit les animations pour les personnes qui le
demandent à leur appareil.

## L'équipe

|                | Rôle                                    |
| -------------- | --------------------------------------- |
| **Achour**     | Mise en ligne et chaîne de qualité      |
| **Amine**      | Interface et salle en 3D                |
| **Oussama**    | Intelligence artificielle de Tiko       |
| **Abdelhamid** | Serveur, données et console des erreurs |

<p align="center">
  <img src="docs/images/equipe.jpg" alt="Les quatre membres de l'équipe debout devant le tableau noir où ils ont dessiné le plan du projet pendant la nuit" width="58%">
  <img src="docs/images/photomaton.jpg" alt="Photo souvenir de l'équipe au photomaton de la Nuit de l'Informatique 2026, Université Côte d'Azur" width="32%">
</p>
<p align="center"><em>Devant le tableau où tout a commencé, et le souvenir du photomaton de la Nuit de l'Info 2026.</em></p>

---

_Les détails techniques sont dans le dossier [`docs/`](docs/) et dans [`CONTRIBUTING.md`](CONTRIBUTING.md)._
