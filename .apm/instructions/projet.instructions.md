---
description: Vérifications et commits.
applyTo: '**'
---

# Avant de rendre un travail

- `npm run lint`, `npm run types`, `npm run test:coverage`. Ajouter `npm run test:e2e` si `electron/`, `src/` ou la construction change.
- Commits : `type(portée): sujet`, 72 caractères au plus, types de Conventional Commits. Un commit, un sujet.
- Ne pas modifier `.claude/skills` ni `.claude/rules` : ils sont déployés par `apm install`. La source est `apm.yml` et `.apm/`.
- Une skill externe est épinglée à un commit dans `apm.yml`, et relue avant d'être mise à jour.
- Les conseils des skills Electron qui supposent un autre outillage (Forge, electron-trpc, electron-store) ne justifient pas une nouvelle dépendance.
