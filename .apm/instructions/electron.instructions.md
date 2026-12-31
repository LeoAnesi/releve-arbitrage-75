---
description: Frontière entre l'interface et le processus principal d'Electron.
applyTo: 'electron/**/*.ts'
---

# Processus principal

- L'interface n'est pas digne de confiance : tout argument reçu est contrôlé dans `electron/demandes.ts` avant usage, avec un test par refus.
- Une nouvelle action s'ajoute à `Api` (`shared/types.ts`), puis dans `main.ts` et `preload.ts`. Jamais d'`ipcRenderer` exposé.
- `sandbox`, `contextIsolation` et les refus de navigation restent en place. Pas de dépendance pour les contourner.
- Les fuses (`electronFuses` dans `package.json`) restent verrouillées : pas d'exécution comme Node, code chargé seulement depuis l'archive vérifiée.
- Identifiants et signature passent par `safeStorage` (`stockage.ts`). Rien de personnel en clair sur le disque ni dans les journaux.
- L'application ne contacte qu'IHand, et n'ouvre jamais la calculette (`page=frais_new`).
- Si une page d'IHand ou le formulaire change, s'arrêter avec un message : un relevé incomplet est pire que pas de relevé.
- La logique sans Electron va dans un module à part, testé par Vitest. Ce qui pilote une fenêtre est couvert par `npm run test:e2e`.
