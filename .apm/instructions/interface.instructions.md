---
description: Conventions de l'interface Angular.
applyTo: 'src/**/*.{ts,html,scss}'
---

# Interface Angular

- Composants autonomes, `signal` / `computed` / `input()` / `output()`, `inject()`. Pas de `NgModule` ni de décorateurs `@Input` / `@Output`.
- L'application tourne sans Zone.js : un état modifié après un `await` doit être un signal, sinon l'écran ne bouge pas.
- Toute action passe par `Session.executer`, qui gère l'attente et les erreurs.
- Les calculs (montants, périodes) vivent dans `shared/`, jamais dans un composant.
- Textes en français, tutoiement. Phrase coupée par un `@if` : la construire dans un `computed`, sinon Prettier ajoute un espace avant la virgule.
- Pas de `as unknown as`, pas de `!` : une garde de type, ou `exiger()` de `shared/exiger.ts`.
