<!-- Titre de la PR : type(scope): résumé   ex. feat(copilote): add scripted fallbacks -->

Closes #<!-- n° de l'issue — obligatoire (CI pr-policy) -->

## Quoi / pourquoi
<!-- 1 à 3 phrases. Le "pourquoi" compte plus que le "quoi". -->

## Comment tester
<!-- Étapes concrètes pour le relecteur (route, écran, commande). -->

## Checklist (Jidoka — on s'arrête si une case est fausse)
- [ ] La PR fait **une seule chose** et reste petite (< 400 lignes si possible)
- [ ] Tests ajoutés/mis à jour, `npm test -- --coverage` vert en local
- [ ] Les erreurs passent par le logger (`component`, `level`, `msg`, `context`)
- [ ] Accessibilité vérifiée si UI touchée (clavier, `aria-*`, `prefers-reduced-motion`)
- [ ] Mode dégradé (IA coupée) toujours fonctionnel si le copilote est touché
- [ ] Aucun secret, aucune clé API côté navigateur
- [ ] Doc / contrat (`docs/devops.md` §5) mis à jour si besoin
