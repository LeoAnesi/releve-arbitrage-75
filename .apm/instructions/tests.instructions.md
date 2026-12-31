---
description: Ce qu'un test doit prouver dans ce projet.
applyTo: 'tests/**'
---

# Tests

- Couverture de 100 % des lignes et des branches (`npm run test:coverage`). Jamais de commentaire d'exclusion : écrire le test, ou supprimer la branche inutile.
- Un test vérifie ce que voit l'arbitre (rôle, texte, montant, contenu du document), pas une classe CSS ni un champ privé.
- Après un changement des règles ou des documents : `npm run test:mutation -- --mutate shared/montants.ts`. Un mutant survivant dans un montant, une date ou un nom est un test manquant.
- Personnes, clubs et matchs fictifs uniquement.
- `tests/*.test.ts` tourne sous Node, `tests/interface/` sous jsdom avec `apiFactice` à la place d'Electron, `tests/e2e.mjs` dans la vraie application sur la réplique d'IHand.
