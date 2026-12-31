# Relevé Arbitrage 75

Application Windows et Mac qui lit tes matchs arbitrés sur IHand et remplit le relevé de frais du Comité 75, en PDF (signé si tu veux) et en Excel. Application non officielle.

## Démarrer

```bash
npm install
npm start              # ouvre l'application (sous WSL, il faut WSLg)
npm run package:win    # crée release/ReleveArbitrage75-1.0.0.exe, sans installation
npm run package:mac    # sur un Mac seulement : crée release/ReleveArbitrage75-1.0.0.dmg
```

L'application n'est pas signée. Au premier lancement, Windows affiche « Windows a protégé votre ordinateur » : _Informations complémentaires_, puis _Exécuter quand même_. Sur Mac, l'ouvrir une fois, puis _Réglages Système > Confidentialité et sécurité > Ouvrir quand même_.

## Publier

GitHub Actions fabrique le `.exe` et le `.dmg` (`.github/workflows/release.yml`) :

- **Pour essayer** : onglet _Actions_ > _Fabriquer les applications_ > _Run workflow_. Les fichiers sont joints à l'exécution.
- **Pour publier** : pousser un tag identique à la version de `package.json` (`git tag v1.0.0 && git push origin v1.0.0`). Un brouillon de release est créé avec les liens de téléchargement ; il reste à le relire et à cliquer sur _Publish release_.

## Règles appliquées

- Matchs de la section « Désignations passées », fonction « Arbitre », dont le coup d'envoi a eu lieu. Ni OTM, ni désignations futures.
- Match joué : 40 € + 10 € de déplacement. Match non joué : 10 €. Les trois tarifs sont modifiables. Le déplacement n'est compté qu'une fois si les matchs ont lieu le même jour, dans le même gymnase, avec au plus 3 h entre deux coups d'envoi (`ECART_MAX_MINUTES` dans `shared/montants.ts`).
- Les 10 € d'un match non joué sont considérés comme le déplacement : enchaîné à un autre match, il suit la même règle (non joué puis joué : 10 + 40 ; joué puis non joué : 50 + 0). C'est une interprétation du formulaire, à confirmer auprès du Comité.
- Un match déjà mis dans un relevé passe sur « Ne pas déclarer ». Annuler ce relevé le rend à nouveau déclarable.
- Les matchs non joués ne sont pas signalés par IHand : c'est à l'arbitre de l'indiquer dans le récap.
- Le PDF et l'Excel ne montrent que les lignes et les sections utiles.
- Les suivis ne sont pas encore pris en charge. Leur section est retirée des documents.

## Données

Tout reste sur l'ordinateur, dans `%APPDATA%\Relevé Arbitrage 75\donnees.json` (Mac : `~/Library/Application Support/Relevé Arbitrage 75/donnees.json`), séparé par compte IHand. Mot de passe (si « Rester connecté ») et signature sont chiffrés par le système (DPAPI sous Windows, Trousseau sur Mac). L'application ne communique qu'avec IHand.

## Organisation

| Dossier     | Contenu                                                                                                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/`   | Montants, périodes et types, communs aux deux côtés                                                                                                                                 |
| `electron/` | `ihand-pages.ts` (lecture des pages), `ihand.ts` (navigation), `excel.ts`, `page-pdf.ts`, `stockage.ts`, `demandes.ts` (contrôle des demandes), `interface.ts` (fenêtre), `main.ts` |
| `src/`      | Interface Angular Material                                                                                                                                                          |
| `assets/`   | Formulaire vierge et logo du Comité 75                                                                                                                                              |
| `tests/`    | Tests, et réplique d'IHand avec des données fictives                                                                                                                                |

## Tester

```bash
npm test                 # règles, documents, stockage et écrans
npm run test:coverage    # la même chose, avec 100 % des lignes et des branches exigés
npm run test:mutation    # abîme le code pour vérifier que les tests le voient (rapport dans reports/mutation/)
npm run test:e2e         # parcours complet sur la réplique (sous Linux sans écran : xvfb-run -a npm run test:e2e)
npm run replique         # puis : IHAND_URL=http://127.0.0.1:4599 npm start (demo / demo)
```

## Qualité

```bash
npm run lint             # ESLint et Prettier ; lint:fix corrige ce qui peut l'être
npm run types            # TypeScript strict
npm run audit:deps       # failles connues ; exceptions datées dans audit-ci.jsonc
```

À chaque commit, Husky corrige les fichiers modifiés et vérifie le titre : `type(portée): sujet`, par exemple `feat(recap): filtrer par gymnase`. GitHub Actions relance toutes les vérifications, sauf les mutations.

### Agents de code

Les skills et les consignes sont gérées par [APM](https://microsoft.github.io/apm). `apm.yml` liste les skills externes, épinglées à un commit ; `.apm/instructions/` contient les consignes du projet. `apm install` les copie dans `.claude/`, qui n'est pas suivi par Git : à lancer après un clone, et après chaque modification.

## Si quelque chose change

- **IHand** : l'application s'arrête avec un message plutôt que de produire un relevé incomplet. Adapter `electron/ihand-pages.ts`.
- **Formulaire du Comité** : remplacer `assets/releve-vierge.xlsx`, puis revoir les adresses de cellules dans `electron/excel.ts` et la page de `electron/page-pdf.ts`.

## Licence

Code sous licence [MIT](LICENSE). Le logo et le formulaire du Comité 75 (`assets/logo.jpg`, `assets/releve-vierge.xlsx`) n'en font pas partie : ils restent la propriété du Comité.
