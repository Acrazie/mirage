# Mirage 2.0.0 — Spécification de réalisation Engineering (Lot 02 et interfaces Lot 09)

**Objectif.** Établir deux environnements Bun 1.5.0 reproductibles, isolés et vérifiables pour le dépôt `Acrazie/mirage`, à la racine et dans `.dagger/`, sans workspace, tout en maintenant les contrôles et consommateurs historiques utilisables jusqu'à leur remplacement prouvé. Ce document couvre en détail le **lot 02** (`AC-30`) et fixe les interfaces et responsabilités du **lot 09** (`AC-15`, `AC-31`, `AC-32`) dans le même domaine Engineering, sans engager la conception détaillée du lot 09.

**Référence contractuelle globale.** [Spécification globale Mirage 2.0.0](2026-12-23-mirage-2.md) intégrée dans `integration/mirage-2` au commit `f280467f8ea41e64acca3ef9c0abcf7ec1f7a038` (PR #23, approbation humaine enregistrée dans la PR ; SHA-256 du corps `f32b384db46553d7bc41d689e86a387d32ebb4596a4bcfc2294249583e862e41`, SHA-256 du manifeste `2b50ba6e3876d550c1d7e736eafe033fab18d2bc09fe82abe84a6947cb2159ee`). Ce document prolonge aussi l'historique [Alignement sur Bun 1.5.0](2026-12-19-bun-1-5.md).

**Portée du livrable.** La rédaction de cette spécification est l'unique livrable de la présente étape. Aucune implémentation produit, aucune modification des manifestes, verrous, scripts ou arbres générés sous `harness/mirage/` n'est réalisée avant revue indépendante, approbation humaine de la révision exacte et autorisation explicite d'implémenter.

## Problème, résultats observables et exclusions

### Problème constaté à la révision `f280467`

Le dépôt maintient actuellement quatre manifestes JavaScript et trois fichiers de verrouillage hétérogènes, alors que la cible Mirage 2.0.0 n'en retient que deux, tous deux sous Bun 1.5.0 :

1. **Racine.** [package.json](../../../../package.json) déclare `engines.node >=26.0.0` (aligné sur [.node-version](../../../../.node-version) = `26`), utilise des fourchettes `^` sur `ajv`, `ajv-formats` et `yaml`, et embarque `fast-check@4.5.3` ainsi que `git-cliff@2.14.2` (30 paquets au total dans [bun.lock](../../../../bun.lock) : 1 direct, 6 binaires optionnels et 23 transitifs). Il n'existe ni `bunfig.toml` ni `tsconfig.json` à la racine.
2. **Dagger.** [dagger.json](../../../../dagger.json) cible le moteur `v0.21.11` et le SDK `typescript`. [.dagger/package.json](../../../../.dagger/package.json) ne déclare que `type: "module"` et `dependencies.typescript: "5.9.3"` (sans champ `dagger` ni saut de ligne final), accompagné de [.dagger/yarn.lock](../../../../.dagger/yarn.lock). `.dagger/bun.lock` et `.dagger/bunfig.toml` sont absents.
3. **Plugin distribué.** [mirage/skills/mirage-mode/scripts/package.json](../../../../mirage/skills/mirage-mode/scripts/package.json) et son [`bun.lock`](../../../../mirage/skills/mirage-mode/scripts/bun.lock) (`lockfileVersion: 1`) embarquent `commander@14.0.0`, `bun-types@1.5.0` et `typescript@7.0.2`, copiés dans les trois arbres générés sous `harness/mirage/`. [mirage/skills/statechart/scripts/package.json](../../../../mirage/skills/statechart/scripts/package.json) déclare `fast-check@4.5.3` sans verrou propre et dépend du `node_modules/` racine.
4. **Comportements spécifiques de Dagger `v0.21.11` relevés dans les sources amont externes.** Dans les sources amont de `dagger/dagger@v0.21.11` (`sdk/typescript/runtime/tsdistconsts/consts.go`, `config.go`, `runtime_bun.go`, `tsutils/package_json_updator.go` — sources externes hors manifeste du dépôt, dont les effets pratiques seront confirmés empiriquement via `H2`, `H3`, `H4` et `H6`) :
   - La version par défaut du runtime Bun est `1.3.0` (`oven/bun:1.3.0-alpine`). La présence de `.dagger/bun.lock` seule bascule bien Dagger sur Bun, mais en `1.3.0` et non en `1.5.0`.
   - Le champ `packageManager` n'accepte pas `bun` si le runtime n'est pas déjà détecté comme Bun (`detected unknown package manager: bun`). Le runtime Bun `1.5.0` doit être déclaré par `"dagger": { "runtime": "bun@1.5.0" }` dans `.dagger/package.json`.
   - Lors de l'exécution (`withInstalledDependencies()`), si `dependencies` ne contient que `typescript: "5.9.3"`, Dagger monte son `typescript-library` interne et saute `bun install`. Sinon il exécute `bun install --no-verify --omit=dev --omit=peer --omit=optional`, sans `--frozen-lockfile`.
   - Lors de `dagger develop` (`GenerateDir()`), Dagger exécute `bun install --lockfile-only` et réécrit `.dagger/bun.lock`, `.dagger/package.json` et `.dagger/tsconfig.json`, en plus de `.dagger/sdk/`. Sans contrôle préalable, `dagger develop` recrée silencieusement un `.dagger/bun.lock` manquant.
   - `moduleConfigFiles` inclut explicitement `bunfig.toml` et `runtime_bun.go` le copie avant `bun install`.

### Résultats observables attendus

- **Lot 02 (présent périmètre détaillé, lié à `AC-30`).**
  - L'environnement racine fonctionne sous Bun `1.5.0` (`engines.bun: ">=1.5.0"`), avec `bunfig.toml` (`ignoreScripts = true`), un `tsconfig.json` minimal isolé couvrant une entrée TypeScript racine effective (`scripts/check-bun-envs.ts`, tout en excluant transitoirement [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts)) pour prouver `bun check --no-script` distinct de `bun run check`, et les six `devDependencies` cibles épinglées en versions exactes (`@types/bun@1.5.0`, `@types/node@26.6.12`, `ajv@8.20.0`, `ajv-formats@3.0.1`, `yaml@2.9.1`, `github-slugger@2.0.0`), plus `fast-check@4.5.3` conservé temporairement pendant la transition. `git-cliff` est retiré des `devDependencies` et devient externe (`2.14.2`).
  - L'environnement `.dagger/` fonctionne sous Bun `1.5.0` (`"dagger": { "runtime": "bun@1.5.0" }`), avec `.dagger/bunfig.toml` (`ignoreScripts = true`), `typescript@5.9.3` isolé, `.dagger/bun.lock` indépendant (sans workspace), suppression de `.dagger/yarn.lock`, `.dagger/sdk/` toujours hors Git, et les six contrôles Dagger v1 existants verts sans modification de [.dagger/src/index.ts](../../../../.dagger/src/index.ts).
  - Les deux environnements sont vérifiés séparément dans des copies jetables selon la matrice complète `AC-30.1` à `AC-30.7`, avec contrôle explicite de la présence des verrous et d'une garde pré-`dagger develop` avant toute génération susceptible de les recréer, et preuve de retour arrière complet pour chaque transition.
  - Les consommateurs historiques (`statechart`, `watch-pr`, générateur, `scripts/check.sh`, `dagger check`) restent exécutables pendant toute la coexistence transitoire jusqu'à leur retrait coordonné au lot 12 (`AC-30.8`).
- **Lot 09 (interfaces et responsabilités uniquement, conception détaillée ultérieure).** Validateurs du dépôt, compatibilité réelle Bun `1.5.0` et Node.js `24` / `26` (`AC-31`), inventaire explicite des suites obligatoires et détection des rapports JUnit trompeurs, vides, ignorés ou TODO (`AC-32`), visibilité des vérifications incomplètes (`AC-15`).

### Exclusions

- Aucune implémentation produit, aucun changement de dépendances ni aucune régénération de `harness/mirage/` dans la PR documentaire.
- Aucune remise en cause des décisions globales du lot 01 ni de la revue des 59 skills v1.
- Hors lot 02 : rédaction des nouveaux outils `mirage/scripts/spec-integrity.mjs` (lot 06) et `mirage/scripts/watch-pr.mjs` (lot 07), manifestes de distribution communs (lot 08), refonte des validateurs et tests multi-moteurs (lot 09), refonte de `.dagger/src/index.ts`, des conteneurs épinglés par digest, de `repoChecks()` avec typage, d'ARM64/AMD64, des workflows GitHub et de Renovate (lot 10), migration documentaire v2 (lot 11) et retrait final des reliquats v1 (lot 12).

### Décisions héritées et décisions structurantes validées

**Décisions héritées de la spécification globale.** Bun `1.5.0` principal et minimum déclaré ; six `devDependencies` racine cibles ; `git-cliff 2.14.2` externe ; `bun check --no-script` distinct de `bun run check` ; Dagger `0.21.11` avec SDK TypeScript hors Git, runtime Bun `1.5.0` et `typescript@5.9.3` isolé dans `.dagger/` ; deux manifestes et deux `bun.lock` indépendants sans workspace à terme ; conservation des dépendances et verrous historiques jusqu'au remplacement prouvé de leur dernier consommateur ; maintien de `main` utilisable en v1.

**Décisions structurantes Engineering arbitrées le 24 décembre 2026.**

| ID | Sujet | Décision retenue |
| --- | --- | --- |
| **ENG-D1** | Runtime Bun dans `.dagger/package.json` | Déclarer `"dagger": { "runtime": "bun@1.5.0" }` dès le lot 02 afin d'éviter le repli sur Bun `1.3.0`. Réserver l'épinglage de `dagger.baseImage` par digest multiplateforme au lot 10, après essai de compatibilité `oven/bun:1.5.0-slim` vs `oven/bun:1.5.0-alpine` sous Dagger `v0.21.11`. |
| **ENG-D2** | Désactivation des scripts d'installation | Créer deux fichiers indépendants `/bunfig.toml` et `/.dagger/bunfig.toml` contenant `[install]` puis `ignoreScripts = true`, sans aucune entrée `trustedDependencies`, après audit récursif effectif des scripts de cycle de vie des paquets résolus. |
| **ENG-D3** | Épinglage, `engines` et `git-cliff` | Épingler les six `devDependencies` cibles en versions exactes (sans `^` ni `~`) dès le lot 02, conserver `fast-check: "4.5.3"` à titre transitoire, retirer `git-cliff` des `devDependencies` dès le lot 02 (binaire externe `2.14.2` documenté dans [docs/05-contributing.md](../../../05-contributing.md)), et remplacer `engines` racine par `{ "bun": ">=1.5.0" }` tout en conservant `.node-version` et les contrôles Node existants de `check:repo` intacts jusqu'aux lots 09/10 (seul l'appel `bun scripts/check-bun-envs.ts --scope root` est ajouté à `check:repo` en PR 2A). |
| **ENG-D4** | `tsconfig.json` racine et isolation | Introduire dès le lot 02 un `tsconfig.json` racine strict (`noEmit: true`, `types: ["bun", "node"]`) incluant l'entrée TypeScript racine `scripts/check-bun-envs.ts` et excluant `.dagger/`, `harness/mirage/`, `node_modules/`, `mirage/skills/*/scripts/` et transitoirement [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts) (qui importe le watcher historique), afin de prouver un `bun check --no-script` non vacant et strictement isolé dès PR 2A. |
| **ENG-D5** | Découpage et clôture d'AC-30 | Découper le lot 02 en deux unités séquentielles recommandées (2A Racine, puis 2B Dagger) vers `integration/mirage-2`. Garder [.dagger/src/index.ts](../../../../.dagger/src/index.ts) inchangé en lot 02 (contrôle racine + `.dagger/` porté côté hôte et garde pré-`dagger develop`, contrôle racine dans `check:repo`). Prouver `AC-30.1` à `AC-30.7` dès le lot 02 en coexistence transitoire, puis re-confirmer `AC-30` sur l'état final sans reliquat au lot 12 (`AC-30.8`). |

### Faits constatés et hypothèses à démontrer

- **Constatés dans le dépôt (`f280467`) et l'outillage local.** Les quatre manifestes et trois verrous du dépôt ; l'absence de `.dagger/bun.lock`, `bunfig.toml`, `.dagger/bunfig.toml` et `tsconfig.json` ; l'import direct par [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts) des fichiers sous `mirage/skills/mirage-mode/scripts/watch-pr/` ; l'exclusion `ignore: ["**/node_modules", ".git", ".dagger"]` dans [.dagger/src/index.ts](../../../../.dagger/src/index.ts) ; le comportement de `bun check --help` sur Bun `1.5.0` (collision avec le script `"check"` nécessitant `--no-script`) ; la non-couverture de `docs/specs/**` par [scripts/check-mirage-docs.mjs](../../../../scripts/check-mirage-docs.mjs) ; la présence active de [.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) et `platformAutomerge: true` dans [.github/renovate.json](../../../../.github/renovate.json).
- **Hypothèses à démontrer lors de l'implémentation.**
  - **H1.** Aucune des six `devDependencies` racine cibles, de `fast-check@4.5.3`, de `typescript@5.9.3` ni de leurs dépendances transitives résolues n'a de script `preinstall`, `install`, `postinstall`, `preprepare`, `prepare` ou `postprepare` indispensable.
  - **H2.** `bun install --frozen-lockfile` sous Bun `1.5.0` échoue avec un code de sortie non nul et sans créer de fichier lorsque `bun.lock` est absent, y compris dans `.dagger/` où la seule dépendance est `typescript@5.9.3`.
  - **H3.** `dagger develop` avec `"dagger": { "runtime": "bun@1.5.0" }` et `.dagger/bun.lock` généré par Bun `1.5.0` (`lockfileVersion: 2`) ne réécrit ni `.dagger/package.json`, ni `.dagger/bun.lock`, ni `.dagger/tsconfig.json` une fois ces trois fichiers normalisés.
  - **H4.** Les six contrôles v1 de [.dagger/src/index.ts](../../../../.dagger/src/index.ts) (`lintShell`, `lintWorkflows`, `repoChecks`, `statechartTests`, `watchPr`, `pythonTests`) s'exécutent sans régression lorsque le module Dagger lui-même tourne sous Bun `1.5.0`.
  - **H5.** `bun check --no-script` avec le `tsconfig.json` racine type effectivement `scripts/check-bun-envs.ts` (échoue sur une erreur de type injectée) et passe avec un code de sortie nul sans charger `.dagger/`, `scripts/verify-queue-completion.ts` ni `mirage/skills/*/scripts/`.
  - **H6.** (Pour le lot 10) Le runtime Bun du SDK Dagger `v0.21.11` fonctionne avec `dagger.baseImage` pointant sur `oven/bun:1.5.0-slim@sha256:...` ; à défaut, repli sur `oven/bun:1.5.0-alpine@sha256:...`.

## Cartographie des consommateurs, dépendances et impacts

### Inventaire complet par dépendance et par verrou

| Élément | Environnement actuel | Consommateurs réels constatés | Remplacement cible | Dernier usage avant retrait | Preuve autorisant le retrait |
| --- | --- | --- | --- | --- | --- |
| `ajv` (`^8.17.1` → `8.20.0`) | Racine | [scripts/validate-plugins.mjs](../../../../scripts/validate-plugins.mjs), [scripts/dx-checks.test.mjs](../../../../scripts/dx-checks.test.mjs) | Conservé, épinglé `8.20.0` | Permanent | Non retiré |
| `ajv-formats` (`^3.0.1` → `3.0.1`) | Racine | [scripts/validate-plugins.mjs](../../../../scripts/validate-plugins.mjs) | Conservé, épinglé `3.0.1` | Permanent | Non retiré |
| `yaml` (`^2.7.1` → `2.9.1`) | Racine | [scripts/check-github-yaml.mjs](../../../../scripts/check-github-yaml.mjs), [scripts/dx-checks.test.mjs](../../../../scripts/dx-checks.test.mjs) | Conservé, épinglé `2.9.1` | Permanent | Non retiré |
| `@types/bun` (`1.5.0`) | Absent | Nouveau : `scripts/check-bun-envs.ts` et `bun check --no-script` racine (lot 02), validateurs et tests Bun (lots 09/10) | Ajouté en `devDependencies` exactes | Permanent | Non retiré |
| `@types/node` (`26.6.12`) | Absent | Nouveau : `scripts/check-bun-envs.ts` et `bun check --no-script` racine (lot 02), scripts ESM utilisant `node:*` (lots 09/10) | Ajouté en `devDependencies` exactes | Permanent | Non retiré |
| `github-slugger` (`2.0.0`) | Absent | Nouveau : remplacement de la regex d'ancres Markdown de `check-mirage-docs.mjs` (lot 09) | Ajouté en `devDependencies` exactes | Permanent | Non retiré |
| `git-cliff` (`2.14.2`) | Racine (`devDependencies`, 30 paquets au total dans `bun.lock`) | Uniquement le script `"changelog": "git-cliff -o CHANGELOG.md"` dans [package.json](../../../../package.json) et [docs/05-contributing.md](../../../05-contributing.md). Aucun consommateur dans `scripts/check.sh` ni `.dagger/src/index.ts`. | Binaire externe `git-cliff 2.14.2` sur le `PATH`, documenté dans `## Prerequisites` de [docs/05-contributing.md](../../../05-contributing.md) | Lot 02 (Unité 2A) | Vérification d'absence d'import JS/TS dans le dépôt + absence d'entrée `git-cliff` dans `bun.lock` + `bun run check` et `dagger check` verts. La génération de changelog reste vérifiée en externe et au lot 11 (`AC-39`). |
| `fast-check` (`4.5.3`) | Racine + [mirage/skills/statechart/scripts/package.json](../../../../mirage/skills/statechart/scripts/package.json) | `mirage/skills/statechart/scripts/test/{differential,lean-attribute,lean-render}.test.ts`, `bun run test:statechart`, [scripts/check.sh](../../../../scripts/check.sh), `statechartTests()` dans [.dagger/src/index.ts](../../../../.dagger/src/index.ts) | Aucun (Statechart exclu de v2) | Lot 12 (après retrait de `statechart` et `statechartTests()` au lot 10/12) | Absence de tout import `fast-check`, retrait de `test:statechart` et `statechartTests()`, CI verte sur la branche d'intégration. |
| `engines.node >=26.0.0` | Racine ([package.json](../../../../package.json)) | Métadonnée de manifeste uniquement ; [.node-version](../../../../.node-version) reste consulté par les outils locaux | `engines.bun: ">=1.5.0"` (lot 02). Compatibilité Node 24 et 26 testée explicitement au lot 09 (`AC-31`). | Lot 02 (Unité 2A) pour `package.json` ; lot 10/11 pour `.node-version` | `bun run check` et `dagger check` verts ; cohérence documentaire au lot 11. |
| `.dagger/yarn.lock` | `.dagger/` | Détection runtime Node/Yarn de Dagger `v0.21.11` | `.dagger/bun.lock` + `"dagger": { "runtime": "bun@1.5.0" }` | Lot 02 (Unité 2B) | `AC-30.1` à `AC-30.7` réussis sur `.dagger/` + `dagger check` vert sur les six checks v1 sous Bun `1.5.0`. |
| `typescript` (`5.9.3`) | `.dagger/` | Introspection et typage du module Dagger ([.dagger/src/index.ts](../../../../.dagger/src/index.ts), [.dagger/tsconfig.json](../../../../.dagger/tsconfig.json)) | Conservé, isolé dans `.dagger/package.json` et `.dagger/bun.lock` | Permanent | Non retiré |
| `mirage/skills/mirage-mode/scripts/{package.json,bun.lock}` (`commander@14.0.0`, `bun-types@1.5.0`, `typescript@7.0.2`) | Plugin source + 3 copies sous `harness/mirage/` | [watch-pr/cli.ts](../../../../mirage/skills/mirage-mode/scripts/watch-pr/cli.ts), [bootstrap.ts](../../../../mirage/skills/mirage-mode/scripts/bootstrap.ts), [watch-pr/watch-pr](../../../../mirage/skills/mirage-mode/scripts/watch-pr/watch-pr), [watch-pr/tsconfig.json](../../../../mirage/skills/mirage-mode/scripts/watch-pr/tsconfig.json), `test:watch-pr`, [scripts/check.sh](../../../../scripts/check.sh), `watchPr()` dans [.dagger/src/index.ts](../../../../.dagger/src/index.ts), [scripts/verify-queue-completion.ts](../../../../scripts/verify-queue-completion.ts), [.agents/skills/verify-mirage/SKILL.md](../../../../.agents/skills/verify-mirage/SKILL.md), [.agents/skills/verify-queue-completion/SKILL.md](../../../../.agents/skills/verify-queue-completion/SKILL.md), [docs/05-contributing.md](../../../05-contributing.md), [AGENTS.md](../../../../AGENTS.md) | `mirage/scripts/watch-pr.mjs` en ESM pur sans dépendances (lot 07), distribution unifiée (lot 08), retrait des copies générées et de l'ancien watcher (lot 12) | Lot 12 (après validation des lots 07, 08, 09, 10) | `AC-24`, `AC-26`, `AC-27`, `AC-31` vérifiés ; aucune référence restante à `mirage-mode/scripts` dans le code, les scripts, Dagger et la doc active ; `AC-30.8` vert. |
| `mirage/skills/statechart/scripts/{package.json,tsconfig.json}` | Plugin source + 3 copies sous `harness/mirage/` | `test:statechart`, `statechartTests()`, [scripts/generate-mirage-harness-trees.mjs](../../../../scripts/generate-mirage-harness-trees.mjs) | Aucun (exclu de v2) | Lot 12 | Même preuve que `fast-check` + retrait du générateur et de `harness/mirage/`. |

### Impacts transverses identifiés

1. **CI et automatismes.**
   - [.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) exécute `dagger check` avec `dagger/dagger-for-github@v8.4.1` et `version: "v0.21.11"`. Dès l'unité 2B, la CI GitHub Actions exécute le module Dagger sous Bun `1.5.0` ; elle doit rester intégralement verte sur les six checks v1 existants.
   - [.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) et [.github/renovate.json](../../../../.github/renovate.json) sont encore en configuration v1 tant que le lot 10 n'est pas livré. Aucune PR du lot 02 ne doit recevoir le label `automerge` ; les vérifications d'automatismes exigées par le contrat global s'appliquent avant toute sortie de Draft ou fusion.
2. **SDK Dagger, exclusion de `.dagger/` dans `this.source` et dérive de fichiers suivis.**
   - `.dagger/sdk/` reste non suivi ([.dagger/.gitignore](../../../../.dagger/.gitignore)). Aucun contrôle ne doit supposer `.dagger/sdk/` présent après un `git clone` frais.
   - [.dagger/src/index.ts](../../../../.dagger/src/index.ts) exclut explicitement `.dagger` de `this.source` (`ignore: ["**/node_modules", ".git", ".dagger"]`). Le lot 02 conserve `.dagger/src/index.ts` intact (décision `ENG-D5`). Par conséquent :
     - le vérificateur dédié `scripts/check-bun-envs.ts` (TypeScript autonome sans aucune dépendance npm externe — uniquement API natives Bun et `node:*`, exécutable avant `bun install --frozen-lockfile` et sans `node_modules/` racine, aucun nouveau script shell à ajouter dans `SHELL_SCRIPTS`, aucune dépendance à `git`) supporte `--scope root` (branché dans `check:repo` dès PR 2A et exécuté par `repoChecks()` sous Dagger) et `--scope all` (racine + `.dagger/`, exécuté sur l'hôte via `scripts/check.sh` et via la garde pré-`dagger develop` en PR 2B) ;
     - l'intégration complète de la vérification de `.dagger/` dans les conteneurs CI est portée par le lot 10 (`AC-33`).
   - `dagger develop` réécrit `.dagger/package.json`, `.dagger/tsconfig.json` et `.dagger/bun.lock`. Il faut donc normaliser exactement la sérialisation de `.dagger/package.json` (LF final, format compatible avec `sjson`), exécuter la garde pré-`dagger develop` avant génération, puis comparer les empreintes SHA-256 des fichiers suivis avant et après génération.
3. **Tests et scripts du dépôt.**
   - [scripts/check.sh](../../../../scripts/check.sh), [scripts/check-node-tests.sh](../../../../scripts/check-node-tests.sh), [scripts/check-bun-tests.sh](../../../../scripts/check-bun-tests.sh), [scripts/dx-checks.test.mjs](../../../../scripts/dx-checks.test.mjs), [scripts/check-suites.test.mjs](../../../../scripts/check-suites.test.mjs) et [.githooks/pre-push](../../../../.githooks/pre-push) restent pleinement opérationnels en lot 02.
   - `scripts/check-bun-envs.ts` est accompagné de tests unitaires suivant le motif `scripts/*.test.mjs` exécuté par `check:repo`, indépendants de `git` (compatibles avec `repoChecks()`).
4. **Installation locale.**
   - Après 2A et 2B, un clone local propre installe les deux environnements indépendamment via `bun install --frozen-lockfile` (racine) et `bun install --frozen-lockfile --cwd .dagger`, plus temporairement `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts` jusqu'au retrait du watcher v1.
   - [docs/05-contributing.md](../../../05-contributing.md) (ajout du prérequis externe `git-cliff 2.14.2` en PR 2A, ajout de l'installation `.dagger/` en PR 2B) et [AGENTS.md](../../../../AGENTS.md) sont mis à jour de façon minimale et vérifiés par `bun run check:docs`.
5. **Distribution.**
   - Le lot 02 ne modifie rien dans `mirage/` ni dans `harness/mirage/`. Les trois arbres générés restent identiques (`generate-mirage-harness-trees.mjs --check` passe) et `main` reste intact en v1.

## Séquence des transitions, ordre des contrôles et retour arrière

### États autorisés et chemin de convergence

```mermaid
flowchart LR
  E0["E0 : Base v1 (f280467)\n2 bun.lock (racine + watch-pr)\n1 yarn.lock (.dagger/)"]
  E1["E1 : Unité 2A (Racine Bun 1.5.0)\n6 deps cibles + fast-check transitoire\ngit-cliff retiré, bunfig + tsconfig"]
  E2["E2 : Unité 2B (Dagger Bun 1.5.0)\n.dagger/bun.lock + bunfig\n.dagger/yarn.lock retiré\n3 bun.lock transitoires"]
  E3["E3 : Convergence lots 07 à 10\nwatch-pr.mjs ESM sans deps\nvalidateur + CI v2"]
  E4["E4 : Cible finale (Lot 12)\n2 package.json + 2 bun.lock\n6 deps racine, 1 dep .dagger/\n0 manifeste JS dans mirage/"]

  E0 -->|"PR 2A"| E1
  E1 -->|"PR 2B"| E2
  E2 -->|"Lots 07–10"| E3
  E3 -->|"Lot 12"| E4
  E1 -.->|"Rollback 2A"| E0
  E2 -.->|"Rollback 2B"| E1
  E4 -.->|"Rollback Lot 12"| E3
```

### Détail de chaque état et procédures de retour arrière

| État | Fichiers suivis créés, modifiés ou supprimés | Coexistence autorisée | Condition d'entrée | Procédure de retour arrière vérifiable |
| --- | --- | --- | --- | --- |
| **E0** | État initial `f280467` | 4 `package.json`, 2 `bun.lock` (racine + `watch-pr`), 1 `yarn.lock` (`.dagger/`) | Base vérifiée `integration/mirage-2` | Point d'origine |
| **E1 (Unité 2A)** | Modifiés : `package.json`, `bun.lock`, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`. Créés : `bunfig.toml`, `tsconfig.json`, `scripts/check-bun-envs.ts`, tests associés sous `scripts/`. | `.dagger/yarn.lock` et les manifestes historiques sous `mirage/` restent intacts. `check-bun-envs.ts` s'exécute en `--scope root`. | Audit récursif des lifecycle scripts (`H1`) réussi | Restaurer depuis E0 tous les fichiers modifiés (`package.json`, `bun.lock`, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`), supprimer tous les fichiers ajoutés (`bunfig.toml`, `tsconfig.json`, `scripts/check-bun-envs.ts`, tests associés) ainsi que `node_modules/`, vérifier l'égalité des empreintes suivies avec E0, puis exécuter `bun install --frozen-lockfile`, `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts`, `bash scripts/check.sh` et `dagger check`. |
| **E2 (Unité 2B)** | Modifiés : `.dagger/package.json`, `package.json` (script de garde pré-`dagger develop` si exposé), `scripts/check-bun-envs.ts` (activation `--scope all` + garde pré-génération), tests associés, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`. Créés : `.dagger/bunfig.toml`, `.dagger/bun.lock`. Supprimé : `.dagger/yarn.lock`. (`.dagger/src/index.ts` reste inchangé.) | 3 `bun.lock` coexistent temporairement : racine, `.dagger/` et `mirage/skills/mirage-mode/scripts/bun.lock`. Aucun workspace. | E1 vérifié et fusionné (ou base directe de la pile) | Restaurer depuis E1 tous les fichiers modifiés ou supprimés (`.dagger/package.json`, `.dagger/yarn.lock`, `package.json`, `scripts/check-bun-envs.ts`, tests associés, `scripts/check.sh`, `docs/05-contributing.md`, `AGENTS.md`), supprimer les fichiers ajoutés (`.dagger/bun.lock`, `.dagger/bunfig.toml`) ainsi que `.dagger/sdk/` et `.dagger/node_modules/`, vérifier l'égalité des empreintes suivies avec E1, puis exécuter `bash scripts/check.sh` et `dagger check` (doit repasser sur Node/Yarn avec les 6 checks verts). |
| **E3** | Livraison des lots 06 à 10 (`mirage/scripts/*.mjs` sans dépendances, validateurs lot 09, CI/Renovate lot 10) | Transition courte avant nettoyage final | Lots 06 à 10 validés | Repli par PR de domaine sur `integration/mirage-2` |
| **E4 (Lot 12)** | Retrait de `fast-check`, de `mirage/skills/mirage-mode/scripts/{package.json,bun.lock,bootstrap.ts}`, de `mirage/skills/statechart/scripts/{package.json,tsconfig.json}`, de `scripts/verify-queue-completion.ts`, du générateur et de `harness/mirage/` | Aucune : exactement 2 `package.json` et 2 `bun.lock` (racine et `.dagger/`), 6 `devDependencies` racine et 1 dépendance Dagger | Lots 08, 09, 10, 11 validés | Restauration du commit antérieur d'intégration sur `integration/mirage-2` avant toute fusion vers `main` ; `main` reste utilisable en v1 jusqu'à la bascule autorisée. |

### Ordre impératif des vérifications (verrous, résolution, installation figée, SDK, typage)

L'ordre ci-dessous est normatif pour toute exécution locale, CI ou preuve `AC-30`, car `dagger develop` recrée `.dagger/bun.lock` si celui-ci manque et `dagger check` saute `bun install` quand `typescript@5.9.3` est la seule dépendance :

1. **Contrôle préalable de présence et d'absence (avant toute commande Bun ou Dagger).**
   - Vérifier via `scripts/check-bun-envs.ts` la présence en **fichiers réguliers** (refus explicite de tout lien symbolique) de `package.json`, `bun.lock`, `bunfig.toml` à la racine, et de `.dagger/package.json`, `.dagger/bun.lock`, `.dagger/bunfig.toml` dans `.dagger/` (dès E2, `--scope all`), ainsi que la déclaration effective de `ignoreScripts = true` sous `[install]` dans chaque `bunfig.toml`.
   - Vérifier l'absence de `.dagger/yarn.lock` (dès E2), l'absence de champ `workspaces` et de `trustedDependencies` dans les deux `package.json`, l'absence de fourchettes `^` / `~` sur les dépendances directes, et l'absence de `bun.lockb`, `package-lock.json` ou `pnpm-lock.yaml` dans les deux environnements.
   - Si un verrou ou un fichier requis manque ou est un lien symbolique, échouer immédiatement avec un code de sortie non nul **avant** tout `bun install` ou `dagger develop`.
2. **Capture des empreintes SHA-256 initiales.**
   - Enregistrer les empreintes de tous les fichiers suivis des deux environnements (`package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.json`, `dagger.json`, `.dagger/package.json`, `.dagger/bun.lock`, `.dagger/bunfig.toml`, `.dagger/tsconfig.json`).
3. **Installation figée indépendante de chaque environnement.**
   - Racine : `bun install --frozen-lockfile` (dans le répertoire racine, avec cache dédié ou vierge selon le test).
   - Dagger : `bun install --frozen-lockfile --cwd .dagger` (avec cache séparé de la racine lors des tests d'isolation).
   - Comparer les empreintes des fichiers suivis : toute modification est un échec.
4. **Génération contrôlée du SDK Dagger (uniquement après les étapes 1 à 3, via la garde pré-`dagger develop`).**
   - Exécuter la garde pré-`dagger develop` (qui exécute l'étape 1 puis n'invoque `dagger develop` que si le contrôle préalable passe).
   - Distinguer `.dagger/node_modules/` (déjà installé à l'étape 3, ignoré par `.dagger/.gitignore`) et les sorties générées autorisées `.dagger/sdk/**` (créées/actualisées par `dagger develop`, également ignorées par `.dagger/.gitignore`) de tous les fichiers suivis (`dagger.json`, `.dagger/package.json`, `.dagger/bun.lock`, `.dagger/bunfig.toml`, `.dagger/tsconfig.json`), dont les empreintes SHA-256 enregistrées à l'étape 2 doivent rester strictement identiques.
5. **Typage et contrôles applicatifs (uniquement après installation figée et, pour `.dagger/`, après génération du SDK).**
   - Racine : `bun check --no-script` (doit typer `scripts/check-bun-envs.ts` via le `tsconfig.json` racine sans exécuter `scripts/check.sh`, sans lire `.dagger/`, `scripts/verify-queue-completion.ts` ni `mirage/skills/*/scripts/`).
   - Dagger : vérifier `./.dagger/node_modules/.bin/tsc --version` (`5.9.3`) puis `./.dagger/node_modules/.bin/tsc --project .dagger/tsconfig.json --noEmit` une fois `.dagger/sdk/` généré (le câblage définitif en CI appartient au lot 10).
   - Contrôles du dépôt : `bash scripts/check.sh` et `dagger check --progress plain`.

### Justification des scripts d'installation avant désactivation (`ignoreScripts = true`)

Avant d'activer `[install]\nignoreScripts = true` dans `/bunfig.toml` et `/.dagger/bunfig.toml` (décision `ENG-D2`), la PR 2A (pour la racine) et la PR 2B (pour `.dagger/`) doivent produire un relevé d'audit **récursif** de tous les `package.json` présents sous `node_modules/` et `.dagger/node_modules/` (y compris paquets scopés `@types/*` et dépendances imbriquées) sur les clés `preinstall`, `install`, `postinstall`, `preprepare`, `prepare` et `postprepare` :

- **Racine (E1) :** `@types/bun@1.5.0`, `@types/node@26.6.12`, `ajv@8.20.0`, `ajv-formats@3.0.1`, `yaml@2.9.1`, `github-slugger@2.0.0`, `fast-check@4.5.3` (transitoire) et l'intégralité de leur graphe transitif résolu (à titre indicatif : `undici-types`, `fast-deep-equal`, `fast-uri`, `json-schema-traverse`, `require-from-string`, `pure-rand` et éventuelles dépendances d'`@types/bun`, l'audit portant exhaustivement sur 100 % du graphe résolu). Aucun de ces paquets n'est censé nécessiter de compilation native ou de script de cycle de vie (hypothèse `H1` à confirmer lors de l'implémentation). `git-cliff@2.14.2` étant retiré en 2A, ses 30 paquets au total disparaissent de `bun.lock`.
- **Dagger (E2) :** `typescript@5.9.3` et tout éventuel paquet résolu sous `.dagger/node_modules/` (zéro dépendance transitive attendue, aucun script de cycle de vie attendu, hypothèse `H1` à confirmer).
- **Règle d'exception.** Si l'audit d'implémentation révèle un script indispensable sur un paquet retenu, suspendre l'activation globale de `ignoreScripts = true` sur cet environnement, documenter le paquet et son script, et réviser cette section avant poursuite. Aucune `trustedDependencies` ne peut être ajoutée silencieusement.

## Interfaces partagées et découpage en PR

### Lot 09 — Engineering (même domaine, conception détaillée ultérieure)

Le lot 09 partage le domaine Engineering avec le lot 02 et reste volontairement limité ici à ses interfaces et responsabilités :

- **Critères à sa charge :** `AC-15` (vérification incomplète visible), `AC-31` (outils `mirage/scripts/spec-integrity.mjs` et `mirage/scripts/watch-pr.mjs` exécutés sous Bun `1.5.0` et sous de véritables moteurs Node.js `24` et `26`, avec contrôle de l'identité du moteur et rejet d'un alias Node vers Bun), `AC-32` (inventaire explicite des suites obligatoires par environnement et architecture fixé dans le dépôt indépendamment de la découverte ; rejet des rapports JUnit absents, vides, invalides ou incohérents avec le code de sortie, des tests ignorés et des TODO ; une suite omise échoue même avec un code de sortie nul sur les deux architectures).
- **Interfaces consommées depuis le lot 02 :**
  - Les six `devDependencies` racine épinglées, notamment `github-slugger@2.0.0` (couplé à `Bun.markdown` pour la vérification de documentation), `ajv@8.20.0` / `ajv-formats@3.0.1`, `yaml@2.9.1`, `@types/bun@1.5.0` et `@types/node@26.6.12`.
  - L'API native `Bun.XML` disponible sous Bun `1.5.0` pour parser les rapports JUnit sans dépendance XML supplémentaire.
  - Le `tsconfig.json` racine isolé de `.dagger/` et la commande `bun check --no-script` distincte de `bun run check`.
  - Le vérificateur d'intégrité des verrous Bun (`scripts/check-bun-envs.ts`) établi par le lot 02.
- **Ce qui reste réservé à la future section Lot 09 :** conception des validateurs v2, structure de l'inventaire des suites obligatoires, protocole de détection d'alias Node/Bun, jeux d'essai `AC-15`, `AC-31`, `AC-32` et `tests/scenarios.md`.

### Interfaces avec les lots 08, 10 et 12 et réserves héritées

| Lot | Interface fournie par le lot 02 | Responsabilité conservée par l'autre lot |
| --- | --- | --- |
| **Lot 08 (Distribution)** | Garantit qu'aucune modification du lot 02 ne touche `mirage/` ni ne casse la distribution v1 pendant la construction de la source commune. | Livrer et valider `mirage/` sans aucun manifeste JS, lockfile ni `node_modules` (`AC-24` à `AC-26`, `AC-28`, `AC-29`), avant tout retrait des manifestes historiques. |
| **Lot 10 (Infrastructure)** | Livre `.dagger/package.json` (`dagger.runtime: "bun@1.5.0"`), `.dagger/bunfig.toml`, `.dagger/bun.lock`, l'isolation de `typescript@5.9.3`, `scripts/check-bun-envs.ts` et la garde pré/post-`dagger develop`, tout en conservant `.dagger/src/index.ts` intact en lot 02. | Épingler les images par digest multiplateforme (y compris `dagger.baseImage` après test `-slim` vs `-alpine`), intégrer `bun check --no-script` dans `repoChecks()` et la vérification `.dagger/` en conteneur CI, couvrir Linux ARM64 et AMD64, durcir les workflows GitHub (`ci.yml`, retrait d'`automerge.yml`) et configurer Renovate en 7 groupes sans auto-merge (`AC-33` à `AC-37`). |
| **Lot 12 (Intégration finale)** | Fournit la matrice `AC-30.1` à `AC-30.7` rejouable et le registre des reliquats transitoires (`fast-check`, `mirage/skills/*/scripts/`, `scripts/verify-queue-completion.ts`). | Retirer les reliquats v1 après validation des lots 08 à 11 (`AC-27`), exécuter `AC-30.8` sur l'arbre final à exactement deux `package.json` et deux `bun.lock`, et confirmer l'ensemble avant publication (`AC-45`). |

**Réserves non bloquantes héritées du lot 01 (hors périmètre lot 02, conservées pour traçabilité).**
- **Lot 06 (`AC-08`, `AC-11`) :** vérifier les parents et la destination avant le premier accès à une spécification ; tester le refus sans écriture face à un lien symbolique détournant la création hors périmètre.
- **Lot 11 (`AC-43`, `AC-44`) :** observer les opérations sur toute la période des refus de migration et de restauration afin de détecter toute mutation aussitôt annulée.

### Découpage minimal proposé en PR vérifiables

Le nombre de PR n'est pas figé contractuellement. Le découpage minimal recommandé sépare les risques racine et Dagger en **deux PR séquentielles en Draft** ciblant `integration/mirage-2` (décision `ENG-D5`), chacune étant seule responsable de ses preuves principales :

1. **PR 2A — Environnement Bun racine (base : `integration/mirage-2`).**
   - Porte : `package.json` racine (y compris l'ajout de `bun scripts/check-bun-envs.ts --scope root` dans `check:repo`), `bun.lock` racine, `bunfig.toml`, `tsconfig.json` minimal, `scripts/check-bun-envs.ts` (`--scope root`, sans dépendance npm externe) et ses tests `scripts/*.test.mjs`, branchement de `bun check --no-script` côté hôte dans `scripts/check.sh` (l'intégration dans `repoChecks()` Dagger restant au lot 10), mise à jour de [docs/05-contributing.md](../../../05-contributing.md) (`git-cliff 2.14.2` externe) et [AGENTS.md](../../../../AGENTS.md).
   - Preuves principales à sa charge : versant **racine** de `AC-30.1`, `AC-30.2`, `AC-30.3` (racine vs `mirage/skills/mirage-mode/scripts`), `AC-30.6`, isolation et anti-vacuité `bun check --no-script` (`AC-30.4` versant racine), transition et retour arrière E1 ↔ E0 (`AC-30.7` versant 2A).
2. **PR 2B — Environnement Bun Dagger et isolation croisée (base : PR 2A, puis `integration/mirage-2` après fusion de 2A).**
   - Porte : `.dagger/package.json`, `.dagger/bunfig.toml`, `.dagger/bun.lock`, suppression de `.dagger/yarn.lock`, activation `--scope all` et garde pré-`dagger develop` dans `scripts/check-bun-envs.ts`, tests associés, mise à jour de `scripts/check.sh`, [docs/05-contributing.md](../../../05-contributing.md) et [AGENTS.md](../../../../AGENTS.md).
   - Preuves principales à sa charge : versant **`.dagger/`** de `AC-30.1`, `AC-30.2` (y compris passage par la garde pré-`dagger develop`), `AC-30.3` (essai croisé complet racine ↔ `.dagger/`), `AC-30.6` (sans `/bunfig.toml` parent), isolation complète et ordre inversé (`AC-30.4`), génération SDK et `dagger check` sous Bun `1.5.0` (`AC-30.5`), transition et retour arrière E2 ↔ E1 (`AC-30.7` versant 2B).
3. **PR finale du lot 12 (dépend des lots 07 à 11).**
   - Preuve principale à sa charge : `AC-30.8` (retrait des derniers reliquats historiques et re-confirmation complète d'`AC-30` sur la révision intégrée).

Avant toute sortie de Draft de PR 2A ou PR 2B, appliquer le contrôle des automatismes du contrat global (vérifier l'absence de label `automerge`, de file ou d'auto-merge actif) et disposer d'une vérification indépendante (`Verifier`) sur les SHA distants de tête et de base relus.

## Critères détaillés de vérification (matrice AC-30)

Toutes les vérifications ci-dessous sont **non exécutées** à ce stade. Elles seront exécutées dans des copies jetables isolées (hors dépôt principal, `HOME` isolé sans `~/.bunfig.toml` ni plugin Mirage installé, caches Bun dédiés `BUN_INSTALL_CACHE_DIR` séparés par environnement, aucun `node_modules/` ni `.dagger/sdk/` préexistant) lors de la phase d'implémentation autorisée, puis confirmées par un `Verifier` indépendant. Chaque essai consigne la version exacte de Bun (`bun --version` = `1.5.0`) et de Dagger (`dagger version` = `v0.21.11`), le répertoire de travail, la commande exacte, le code de sortie, les sorties utiles et les empreintes SHA-256 avant/après des fichiers suivis.

### `AC-30.1` — Installation à froid puis à chaud (racine et `.dagger/` séparément)

- **Lien global et responsable principal :** `AC-30` · PR 2A (racine) et PR 2B (`.dagger/`).
- **Préconditions :** copie jetable propre de la révision candidate, `HOME` isolé (aucun `~/.bunfig.toml`), sans `node_modules/`, sans `.dagger/node_modules/`, sans `.dagger/sdk/`, avec un répertoire de cache Bun vide `CACHE_ROOT` pour la racine et un répertoire vide `CACHE_DAGGER` pour `.dagger/`. Empreintes SHA-256 initiales capturées sur les fichiers suivis.
- **Action :**
  - *Inspection des manifestes et verrous :* vérifier que `package.json` déclare `"engines": { "bun": ">=1.5.0" }` et des versions exactes (sans `^` ni `~`) pour les six `devDependencies` cibles (plus `fast-check: "4.5.3"` transitoire), que `bun.lock` ne contient aucune entrée `git-cliff`, et (en 2B) que `.dagger/package.json` déclare `"dagger": { "runtime": "bun@1.5.0" }` et `"typescript": "5.9.3"`.
  - *Racine (froid puis chaud hors ligne) :* exécuter `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_ROOT" bun install --frozen-lockfile` dans la copie, vérifier que `CACHE_ROOT` est non vide, supprimer `node_modules/`, puis relancer `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_ROOT" bun install --frozen-lockfile --offline`. Lire les versions installées dans `node_modules/<pkg>/package.json`.
  - *Dagger (froid puis chaud hors ligne) :* exécuter `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_DAGGER" bun install --frozen-lockfile --cwd .dagger`, vérifier que `CACHE_DAGGER` est non vide, supprimer `.dagger/node_modules/`, puis relancer `HOME="$TMP_HOME" BUN_INSTALL_CACHE_DIR="$CACHE_DAGGER" bun install --frozen-lockfile --offline --cwd .dagger`. Lire `.dagger/node_modules/typescript/package.json`.
- **Résultat attendu :** code de sortie `0` sur les quatre exécutions (y compris les deux passages à chaud `--offline` prouvant l'exploitation réelle du cache sans accès réseau) ; versions déclarées et résolues exactement égales aux versions épinglées (`@types/bun@1.5.0`, `@types/node@26.6.12`, `ajv@8.20.0`, `ajv-formats@3.0.1`, `yaml@2.9.1`, `github-slugger@2.0.0`, plus `fast-check@4.5.3` en phase transitoire ; `typescript@5.9.3` dans `.dagger/`) ; `git-cliff` absent de `package.json`, de `bun.lock` et de `node_modules/` ; empreintes SHA-256 des fichiers suivis rigoureusement identiques avant et après chaque passe.
- **Contre-exemple :** installation réussie qui modifie `bun.lock` ou `package.json`, laisse une fourchette `^` dans le manifeste ou une entrée `git-cliff` dans `bun.lock`, ou échoue lors du passage à chaud `--offline`.
- **Preuve attendue (statut : Non exécutée) :** journal des quatre commandes, inspection manifestes/verrous, contenu des versions lues, preuve de cache non vide, codes de sortie et tableau des empreintes SHA-256 avant/après.

### `AC-30.2` — Verrou ou prérequis manquant / invalide (refus avant recréation implicite)

- **Lien global et responsable principal :** `AC-30` · PR 2A (racine) et PR 2B (`.dagger/` et garde pré-`dagger develop`).
- **Préconditions :** copies jetables propres avec `HOME` isolé.
- **Action :**
  - *Copie 1 (verrou racine manquant) :* supprimer `bun.lock` ; exécuter `bun scripts/check-bun-envs.ts --scope root` puis `bun install --frozen-lockfile`.
  - *Copie 2 (verrou Dagger manquant — PR 2B) :* supprimer `.dagger/bun.lock` ; exécuter la garde pré-`dagger develop` (point d'entrée livré par PR 2B) puis, séparément, `bun install --frozen-lockfile --cwd .dagger` pour confirmer `H2`.
  - *Copies négatives d'intégrité (étape 1) :* remplacer `bun.lock` (puis `.dagger/bun.lock` en PR 2B) par un lien symbolique ; supprimer `bunfig.toml` (puis `.dagger/bunfig.toml`) ; injecter `.dagger/yarn.lock` ou `bun.lockb` ; injecter `"workspaces": [".dagger"]` dans `package.json` ; exécuter `bun scripts/check-bun-envs.ts`.
- **Résultat attendu :** code de sortie non nul sur chaque cas négatif ; message d'erreur explicite identifiant le chemin et la cause exacte ; aucun fichier `bun.lock` ni `.dagger/bun.lock` recréé (`test ! -e`) ; dans la copie 2, la garde échoue avant d'invoquer `dagger develop` (aucun `.dagger/sdk/` ni `.dagger/bun.lock` créé).
- **Contre-exemple :** `dagger develop` ou `bun install` recrée silencieusement le verrou manquant, `dagger check` passe sans `.dagger/bun.lock` via le court-circuit `typescript-library`, ou `check-bun-envs.ts` accepte un lien symbolique, un `bunfig.toml` manquant ou un verrou concurrent.
- **Preuve attendue (statut : Non exécutée) :** sorties d'erreur, codes de sortie non nuls, preuve `test ! -e bun.lock` / `test ! -e .dagger/bun.lock` / `test ! -e .dagger/sdk` après exécution.

### `AC-30.3` — Manifeste et verrou désynchronisés (refus ciblé sans réparation silencieuse)

- **Lien global et responsable principal :** `AC-30` · PR 2A (racine vs `mirage/skills/mirage-mode/scripts`) et PR 2B (essai croisé complet racine ↔ `.dagger/`).
- **Préconditions :** copies jetables propres avec `HOME` isolé et empreintes initiales relevées après mutation contrôlée.
- **Action :**
  - *Copie 1 (racine mutée) :* modifier une version dans `package.json` racine (ex. `yaml` de `2.9.1` à `2.9.0`) sans toucher `bun.lock`, relever les empreintes, puis exécuter `bun install --frozen-lockfile` (racine) et, en PR 2A, `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts`, ou en PR 2B, `bun install --frozen-lockfile --cwd .dagger`.
  - *Copie 2 (`.dagger/` muté — PR 2B) :* modifier `.dagger/package.json` (ex. changer `typescript` de `5.9.3` à `5.9.2` ou ajouter une dépendance) sans toucher `.dagger/bun.lock`, relever les empreintes, puis exécuter `bun install --frozen-lockfile --cwd .dagger` et `bun install --frozen-lockfile` (racine).
- **Résultat attendu :** échec explicite (code de sortie non nul) sur le seul environnement muté (erreur Bun de verrou figé en écart), succès (`0`) sur l'environnement non muté, empreintes SHA-256 des manifestes et verrous inchangées après l'échec (aucune réparation silencieuse).
- **Contre-exemple :** Bun met à jour `bun.lock` malgré `--frozen-lockfile`, renvoie `0`, ou fait échouer l'environnement non muté.
- **Preuve attendue (statut : Non exécutée) :** codes de sortie des deux environnements dans chaque copie, stderr Bun et comparaison d'empreintes avant/après.

### `AC-30.4` — Isolation stricte, anti-vacuité de `bun check --no-script` et ordre inversé

- **Lien global et responsable principal :** `AC-30` · PR 2A (isolation `tsconfig.json` et anti-vacuité `bun check --no-script`) et PR 2B (isolation complète racine ↔ `.dagger/` et ordre inversé).
- **Préconditions :** deux copies jetables propres `C_AB` et `C_BA`, sans `node_modules/`, sans `.dagger/node_modules/`, sans `.dagger/sdk/`, avec deux caches Bun distincts (`CACHE_1`, `CACHE_2`), `HOME` isolé sans plugin Mirage installé ni `~/.bunfig.toml`.
- **Action :**
  - Vérifier l'absence de champ `workspaces` dans `package.json` et `.dagger/package.json`.
  - *Dans `C_AB` (ordre racine puis `.dagger/`) :*
    1. Installer uniquement la racine (`bun install --frozen-lockfile`) ; vérifier que `.dagger/node_modules` n'existe pas et que `node_modules/typescript` n'existe pas à la racine.
    2. Exécuter `bun check --no-script` à la racine et vérifier qu'il ne lance pas `scripts/check.sh` (sortie et durée distinctes de `bun run check`, aucune exécution de `validate-plugins.mjs` ni des tests).
    3. *Preuve anti-vacuité (`H5`) :* dans une sous-copie jetable, injecter une erreur de type manifeste dans `scripts/check-bun-envs.ts`, exécuter `bun check --no-script` (doit échouer) ; restaurer, puis injecter une erreur de syntaxe/type dans `.dagger/src/index.ts`, dans `scripts/verify-queue-completion.ts` et dans `mirage/skills/mirage-mode/scripts/watch-pr/cli.ts` et vérifier que `bun check --no-script` racine continue de passer (`0`, prouvant qu'il n'inclut ni `.dagger/`, ni `scripts/verify-queue-completion.ts`, ni `mirage/skills/*/scripts/`).
    4. En PR 2B, installer ensuite `.dagger/` (`bun install --frozen-lockfile --cwd .dagger`).
  - *Dans `C_BA` (ordre inversé `.dagger/` puis racine — PR 2B) :*
    1. Installer uniquement `.dagger/` (`bun install --frozen-lockfile --cwd .dagger`) alors que `node_modules/` racine n'existe pas.
    2. Lister les entrées de premier niveau de `.dagger/node_modules/` et vérifier qu'elles se limitent exactement à `typescript` et `.bin` (aucun paquet racine, ni `fast-check`, ni `ajv-formats`, ni `ajv`, ni `yaml`, ni `github-slugger`, ni `@types/*`).
    3. Vérifier l'exécution isolée de `./.dagger/node_modules/.bin/tsc --version` (`5.9.3`) et, après génération du SDK dans cette copie sans `node_modules/` racine, exécuter `./.dagger/node_modules/.bin/tsc --project .dagger/tsconfig.json --noEmit` (prouvant que `.dagger/` n'emprunte rien à `../node_modules/`).
    4. Installer ensuite la racine (`bun install --frozen-lockfile`) et exécuter `bun check --no-script`.
- **Résultat attendu :** succès (`0`) dans les deux ordres ; stricte séparation des arbres `node_modules/` et `.dagger/node_modules/` ; preuve positive et négative d'anti-vacuité et d'isolation de `bun check --no-script` ; typage `.dagger/` vert avant toute installation de la racine.
- **Contre-exemple :** `bun check --no-script` exécute `scripts/check.sh`, passe sur une erreur de type injectée dans `scripts/check-bun-envs.ts`, charge transitivement `scripts/verify-queue-completion.ts` / `watch-pr/` ou `.dagger/` ; ou `.dagger/` emprunte une dépendance au `node_modules/` racine ou échoue en ordre inversé.
- **Preuve attendue (statut : Non exécutée) :** inventaires des répertoires `node_modules/` intermédiaires et finaux, sorties/codes de `bun check --no-script` (sain, erreur racine injectée, erreurs `.dagger/`, `scripts/verify-queue-completion.ts` et `watch-pr/` injectées) et du typage `.dagger/` avant installation racine.

### `AC-30.5` — Génération du SDK Dagger, preuve du runtime Bun `1.5.0` et absence de dérive

- **Lien global et responsable principal :** `AC-30` · PR 2B.
- **Préconditions :** copie jetable propre avec `.dagger/sdk/` absent, moteur Docker/Dagger `v0.21.11` disponible, contrôle préalable `scripts/check-bun-envs.ts --scope all` et `bun install --frozen-lockfile --cwd .dagger` déjà réussis (donc `.dagger/node_modules/` présent, ignoré par `.dagger/.gitignore`). Empreintes SHA-256 relevées sur `dagger.json`, `.dagger/package.json`, `.dagger/bun.lock`, `.dagger/bunfig.toml`, `.dagger/tsconfig.json`.
- **Action :**
  1. Exécuter la génération via la garde pré-`dagger develop` (qui lance `dagger develop` depuis la racine de la copie).
  2. Comparer l'arborescence avant/après `dagger develop` pour confirmer que seules les sorties sous `.dagger/sdk/**` (ignorées par `.dagger/.gitignore`) ont été créées ou modifiées, en distinguant explicitement `.dagger/node_modules/` préexistant de `.dagger/sdk/**`, et recalculer les empreintes SHA-256 de tous les fichiers suivis.
  3. Exécuter `./.dagger/node_modules/.bin/tsc --version` puis `./.dagger/node_modules/.bin/tsc --project .dagger/tsconfig.json --noEmit`.
  4. Exécuter `dagger check --progress plain` et relever dans la trace du conteneur SDK l'image/runtime effectivement résolu (`oven/bun:1.5.0-*`, et absence de `oven/bun:1.3.0-alpine` ou de runtime Node/Yarn).
- **Résultat attendu :** `dagger develop` quitte avec `0`, crée uniquement `.dagger/sdk/**`, et les empreintes SHA-256 des cinq fichiers suivis sont strictement identiques avant et après (`H3`) ; `tsc --version` affiche `5.9.3` et `--noEmit` quitte avec `0` ; `dagger check --progress plain` exécute les six checks v1 existants avec code `0` (`H4`) en démontrant l'utilisation effective de Bun `1.5.0` dans le conteneur SDK Dagger.
- **Contre-exemple :** `dagger develop` reformate ou modifie `.dagger/package.json`, `.dagger/bun.lock` ou `.dagger/tsconfig.json` ; la trace montre `oven/bun:1.3.0-alpine` ou Node/Yarn ; `tsc` provient d'un autre chemin que `.dagger/node_modules/.bin/tsc` ; ou un des six checks échoue.
- **Preuve attendue (statut : Non exécutée) :** trace de `dagger develop` et `dagger check --progress plain` (extrait démontrant le runtime Bun `1.5.0`), sortie de `./.dagger/node_modules/.bin/tsc --version` et `--noEmit`, liste des fichiers créés sous `.dagger/sdk/`, et tableau d'empreintes avant/après des fichiers suivis.

### `AC-30.6` — Audit récursif et désactivation effective des scripts d'installation

- **Lien global et responsable principal :** `AC-30` · PR 2A (racine) et PR 2B (`.dagger/`).
- **Préconditions :** copies jetables avec `HOME` isolé (aucun `~/.bunfig.toml`). Pour l'essai `.dagger/` en PR 2B, **supprimer `/bunfig.toml` racine** dans la copie de test afin de démontrer que `.dagger/bunfig.toml` agit seul sans héritage du répertoire parent.
- **Action :**
  - *Audit positif récursif (`H1`) :* parcourir récursivement 100 % des fichiers `package.json` sous `node_modules/` et `.dagger/node_modules/` (y compris paquets scopés `@types/*` et imbriqués) et relever toute clé `preinstall`, `install`, `postinstall`, `preprepare`, `prepare` ou `postprepare`. Vérifier l'absence de `trustedDependencies` dans les deux manifestes.
  - *Protocole sentinelle en deux temps (pour la racine puis séparément pour `.dagger/` sans `/bunfig.toml` parent) :*
    1. **Témoin positif :** dans une copie jetable dont le `bunfig.toml` de l'environnement testé est retiré (ou réglé à `ignoreScripts = false`), ajouter un script `"postinstall"` sentinelle créant le fichier `.script-ran` dans le manifeste de l'environnement testé, puis exécuter `bun install --frozen-lockfile` (ou `--cwd .dagger`). Vérifier que la commande quitte avec `0` **et** que `.script-ran` est créé.
    2. **Essai protégé :** supprimer `.script-ran` et `node_modules/` de l'environnement testé (soit `.dagger/.script-ran` et `.dagger/node_modules/` pour `.dagger/`), rétablir le `bunfig.toml` de l'environnement (`[install]\nignoreScripts = true`), puis exécuter exactement la même commande `bun install --frozen-lockfile` (ou `--cwd .dagger`). Vérifier que la commande quitte avec `0` **et** que `.script-ran` n'est **pas** créé.
- **Résultat attendu :** audit récursif = 0 script indispensable ; témoin positif = code `0` + `.script-ran` présent ; essai protégé = code `0` + `.script-ran` absent, pour la racine et pour `.dagger/` testé sans `/bunfig.toml` parent.
- **Contre-exemple :** témoin positif qui échoue ou ne crée pas `.script-ran` (essai non probant), essai protégé qui crée `.script-ran` ou quitte en erreur, `.dagger/` dépendant silencieusement du `/bunfig.toml` racine, ou paquet retenu cassé lorsque `ignoreScripts = true` est actif.
- **Preuve attendue (statut : Non exécutée) :** relevé complet de l'audit récursif, logs et codes de sortie du témoin positif et de l'essai protégé pour chaque environnement, avec preuve d'existence puis d'absence de `.script-ran`.

### `AC-30.7` — Coexistence transitoire et retour arrière vérifiable (E1 ↔ E0 et E2 ↔ E1)

- **Lien global et responsable principal :** `AC-30` · PR 2A (E1 ↔ E0) et PR 2B (E2 ↔ E1).
- **Préconditions :** copie jetable propre de la révision candidate pour PR 2A (état E1) puis PR 2B (état E2).
- **Action :**
  - *Coexistence :* exécuter `bun install --frozen-lockfile` (racine), `bun install --frozen-lockfile --cwd .dagger` (en E2), `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts`, puis `bash scripts/check.sh`, `bun scripts/verify-queue-completion.ts` et `dagger check`.
  - *Retour arrière :* appliquer exactement la procédure de retour arrière définie dans le tableau des états (E1 → E0 pour PR 2A ; E2 → E1 pour PR 2B) en restaurant/supprimant tous les fichiers suivis et répertoires non suivis listés, vérifier que l'ensemble des empreintes de l'arbre suivi concorde avec l'état antérieur, puis réinstaller et exécuter `bash scripts/check.sh` et `dagger check`.
- **Résultat attendu :** tous les contrôles historiques passent en coexistence (`0`), puis après retour arrière l'arbre suivi retrouve exactement les empreintes de l'état antérieur et `bash scripts/check.sh` ainsi que `dagger check` réussissent (`0`).
- **Contre-exemple :** un consommateur historique (`statechart`, `watch-pr`, `verify-queue-completion.ts`, `generate --check`) casse en E1 ou E2, ou le retour arrière omet un fichier suivi ajouté/modifié ou laisse un verrou résiduel (`.dagger/bun.lock` ou `.dagger/sdk/`) empêchant le retour à l'état antérieur.
- **Preuve attendue (statut : Non exécutée) :** logs de coexistence, diff/empreintes complets après rollback et logs des contrôles réexécutés.

### `AC-30.8` — Convergence finale sans reliquat historique

- **Lien global et responsable principal :** `AC-30` (et `AC-27`, `AC-45`) · **Lot 12** (intégration finale).
- **Préconditions :** révision intégrée de Mirage 2.0.0 après fusion des lots 07 à 11 et retrait des reliquats v1.
- **Action :** recenser tous les `package.json`, `bun.lock`, `bun.lockb`, `yarn.lock`, `package-lock.json`, `pnpm-lock.yaml`, `bunfig.toml` et `tsconfig.json` suivis dans le dépôt ; vérifier le contenu des deux manifestes ; rejouer `AC-30.1` à `AC-30.6` dans des copies jetables.
- **Résultat attendu :** exactement deux `package.json` (`package.json`, `.dagger/package.json`), deux `bun.lock` (`bun.lock`, `.dagger/bun.lock`), deux `bunfig.toml` (`bunfig.toml`, `.dagger/bunfig.toml`) dans tout le dépôt ; zéro `yarn.lock`, `bun.lockb`, `package-lock.json` ou `pnpm-lock.yaml` ; zéro manifeste, verrou JS ou ancien `tsconfig.json` sous `mirage/` ; exactement six `devDependencies` racine épinglées et une dépendance `typescript@5.9.3` dans `.dagger/` ; succès intégral de `AC-30.1` à `AC-30.6`.
- **Contre-exemple :** persistance de `fast-check`, d'un `package.json`, `bun.lock` ou `tsconfig.json` sous `mirage/`, d'un résidu `yarn.lock` / `harness/mirage/`, ou échec d'un cas de la matrice sur l'arbre final.
- **Preuve attendue (statut : Non exécutée) :** inventaire exhaustif des fichiers manifestes/verrous/tsconfig du dépôt et rapport `Verifier` complet sur la révision intégrée.

## Limites, risques résiduels et points ouverts

1. **Dérive possible de `dagger develop` sur `.dagger/bun.lock` (`H3`).** Si Dagger `v0.21.11` réécrit `.dagger/bun.lock` dans un format ou un ordre différent de `bun install --cwd .dagger` (par exemple via une version différente de `lockfileVersion` ou un formatage `sjson` de `.dagger/package.json`), la PR 2B devra normaliser les fichiers sur la sortie déterministe attendue et documenter la commande exacte de régénération avant de valider `AC-30.5`. Si une divergence insoluble apparaissait entre Bun `1.5.0` et `dagger develop`, suspendre la PR 2B et rouvrir la décision.
2. **Dépendance externe à `git-cliff 2.14.2`.** Retirer `git-cliff` des `devDependencies` dès PR 2A implique que le mainteneur dispose du binaire externe `git-cliff 2.14.2` sur son `PATH` pour exécuter `bun run changelog` (prérequis documenté dans [docs/05-contributing.md](../../../05-contributing.md)). Aucun contrôle CI ne dépend de `git-cliff`.
3. **Épinglage par digest de l'image SDK Dagger différé au lot 10 (`ENG-D1`).** En PR 2B, `"dagger": { "runtime": "bun@1.5.0" }` résout le tag `oven/bun:1.5.0-alpine` sans digest. Cette limite est temporaire et explicitement soldée au lot 10 (`AC-33`, `AC-34`, `AC-37`).
4. **Exclusion de `.dagger/` dans `this.source` jusqu'au lot 10 (`ENG-D5`).** En lot 02, `repoChecks()` sous Dagger ne contrôle que `--scope root`, tandis que le contrôle complet `--scope all` (racine + `.dagger/`) s'exécute côté hôte (`scripts/check.sh`, garde pré-`dagger develop`) et dans les essais `AC-30`. L'intégration conteneurisée complète de `.dagger/` relève du lot 10.
5. **Automatismes v1 actifs pendant la phase d'intégration.** Tant que le lot 10 n'a pas retiré [.github/workflows/automerge.yml](../../../../.github/workflows/automerge.yml) et `platformAutomerge` dans [.github/renovate.json](../../../../.github/renovate.json), chaque transition de PR (création, ajout de label, sortie de Draft) doit respecter la vérification préalable des automatismes du contrat global.
6. **Couverture limitée de `bun run check:docs`.** [scripts/check-mirage-docs.mjs](../../../../scripts/check-mirage-docs.mjs) ne contrôle pas les fichiers sous `docs/specs/**`. Les liens, ancres et empreintes de la présente spécification doivent être vérifiés par un contrôle dédié indépendant de `check:docs`.

## État de la revue

**Première revue indépendante (`MIRAGE-2-ENG-L02-R1`) — bloquants identifiés puis corrigés dans la présente révision.** Un `Reviewer` indépendant (`mirage-design-reviewer`, session neuve en lecture seule effective `read_file` seul, exécution de commandes désactivée) a examiné le brouillon initial (corps `96e8a866d89eaaa6b5bb73f9338cdc473dcaae7a0939e76985d8439cfda16c69`, manifeste `44955f3655c18897f735d393c0d989b6476ac591d3a97f9f1c35491fcc5b6361`). Il a attesté la lecture intégrale des 48 entrées `E00` à `E47` (41 fichiers présents, 7 absences), et le Main Agent a vérifié l'intégrité SHA-256 des copies, sources et absences avant et après revue (`48/48`, aucune dérive).

Six constats bloquants (`H01`, `H02`, `M01`, `M02`, `M03`, `M04`) et trois constats mineurs (`L01`, `L02`, `L03`) ont été relevés puis intégralement traités dans cette révision :

- **`H01` :** exclusion transitoire de `scripts/verify-queue-completion.ts` dans `tsconfig.json`, ciblage explicite de `scripts/check-bun-envs.ts`, et preuve anti-vacuité / distinction `bun check --no-script` vs `bun run check` dans `AC-30.4`.
- **`H02` :** audit récursif sur les six clés de cycle de vie, protocole en deux temps (témoin positif + essai protégé à code `0`) et test de `.dagger/bunfig.toml` sans `/bunfig.toml` parent dans `AC-30.6`.
- **`M01` :** clarification de l'exclusion `.dagger` dans `.dagger/src/index.ts` (`--scope root` dans `check:repo`/`repoChecks()`, `--scope all` sur hôte et garde pré-`dagger develop`, pas de nouveau script shell).
- **`M02` :** procédures de retour arrière `E1 → E0` et `E2 → E1` complétées sur tous les fichiers suivis ajoutés/modifiés, et `bun install --frozen-lockfile` racine ajouté au début de la séquence de coexistence d'`AC-30.7`.
- **`M03` :** isolation `HOME`, contrôle des versions exactes/absence `git-cliff` et passage chaud `--offline` dans `AC-30.1` ; cas négatifs complets d'étape 1 et passage par la garde pré-`dagger develop` dans `AC-30.2`.
- **`M04` :** inventaire strict `.dagger/node_modules/` et typage `.dagger/` avant installation racine dans `AC-30.4` (`C_BA`) ; observation concrète du runtime Bun `1.5.0`, commande explicite `./.dagger/node_modules/.bin/tsc` et distinction `.dagger/node_modules/` vs `.dagger/sdk/**` dans `AC-30.5`.
- **`L01` à `L03` :** portée transitoire PR 2A vs PR 2B dans `AC-30.3`, prérequis externe `git-cliff 2.14.2` dans `docs/05-contributing.md`, formulation durable des limites, précision des 30 paquets, liste complète d'absences `AC-30.8`, statut externe des sources Go Dagger et caractère indicatif de la liste des transitives.

**Seconde revue indépendante (`MIRAGE-2-ENG-L02-R2`) — deux bloquants moyens identifiés puis corrigés dans la présente révision.** Un second `Reviewer` indépendant (`mirage-design-reviewer`, session neuve en lecture seule effective `read_file` seul, exécution de commandes désactivée) a examiné la révision issue de R1 (corps `c0669396e4789760deb28d2766fe335bec576cbb40f51f88c13e3458ad600967`, manifeste `57dabd4df63492d06eb95be2dd417f131075af92b03a68fdf82778d0157114a9`). Il a attesté la lecture intégrale des 48 entrées `E00` à `E47` (41 fichiers présents, 7 absences), et le Main Agent a vérifié l'intégrité SHA-256 avant et après revue (`48/48`, aucune dérive).

`H02`, `M02`, `M03`, `M04` et `L01`..`L03` sont confirmés résolus ; aucun constat élevé n'a été relevé. Deux bloquants moyens résiduels (`R2-M1`, `R2-M2`) et trois points mineurs (`R2-L1`..`R2-L3`) ont été traités dans la présente révision :

- **`R2-M1` :** harmonisation de `ENG-D3` et de PR 2A avec `ENG-D5` (`bun scripts/check-bun-envs.ts --scope root` ajouté dans `check:repo`, contrôles Node existants préservés, `bun check --no-script` côté hôte dans `scripts/check.sh`, intégration dans `repoChecks()` Dagger différée au lot 10).
- **`R2-M2` :** ajout dans `AC-30.4` (`C_AB`, étape 3) de l'injection d'erreur dans `scripts/verify-queue-completion.ts` pour prouver son exclusion effective de `tsconfig.json`.
- **`R2-L1` à `R2-L3` :** précision de l'autonomie sans dépendance npm de `scripts/check-bun-envs.ts` et du motif `scripts/*.test.mjs`, précision des chemins de nettoyage `.dagger/.script-ran` et `.dagger/node_modules/` dans `AC-30.6`, et contrôle statique de `ignoreScripts = true` dans `[install]` à l'étape 1.

**Troisième revue indépendante (`MIRAGE-2-ENG-L02-R3`) — prêt pour approbation.** Un troisième `Reviewer` indépendant (`mirage-design-reviewer`, session neuve en lecture seule effective `read_file` seul, exécution de commandes désactivée) a examiné cette révision (corps `35d20879ced9231ce03ca4ae00d5e136c2dbe9dc9fd60299397ccf9e4dc4259d`, manifeste `00128a235bd4f90120b8b892bff0b7a024f2c3c11e3f6b3fd736e110dfbdeae5`). Il a attesté la lecture intégrale des 48 entrées `E00` à `E47` (41 fichiers présents, 7 absences), et le Main Agent a vérifié l'intégrité SHA-256 des copies, sources et absences avant et après revue (`48/48`, aucune dérive, aucune omission, aucune dérogation).

`R2-M1`, `R2-M2` et `R2-L1`..`R2-L3` sont confirmés intégralement résolus. **Aucun constat bloquant.** Une remarque mineure non bloquante d'implémentation (`R3-L1`) est consignée pour PR 2A / PR 2B : couvrir dans la suite unitaire `scripts/*.test.mjs` de `scripts/check-bun-envs.ts` chaque règle statique d'étape 1 (notamment un `bunfig.toml` sans `[install]` / `ignoreScripts = true`, la présence de `trustedDependencies` et une fourchette `^` ou `~`). L'ajout du présent verdict ne modifie ni le corps ni le manifeste.

L'approbation humaine de cette révision exacte et l'autorisation d'implémenter le lot 02 (PR 2A et PR 2B) restent à établir explicitement. Toutes les vérifications `AC-30.1` à `AC-30.8` restent **non exécutées**.

Le corps comprend tous les octets UTF-8 avant l'unique titre final d'état de revue, sauts de ligne inclus. Le manifeste comprend les lignes du bloc `text` ci-dessous en UTF-8, saut LF final inclus, sans les clôtures Markdown. Le manifeste ne contient pas sa propre empreinte.

- SHA-256 du corps `35d20879ced9231ce03ca4ae00d5e136c2dbe9dc9fd60299397ccf9e4dc4259d`
- SHA-256 du manifeste `00128a235bd4f90120b8b892bff0b7a024f2c3c11e3f6b3fd736e110dfbdeae5`

```text
docs/specs/2026/12/2026-12-24-mirage-2-engineering.md body 35d20879ced9231ce03ca4ae00d5e136c2dbe9dc9fd60299397ccf9e4dc4259d
docs/specs/2026/12/2026-12-23-mirage-2.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 e6ebf8d2f110cc8018d7d308230c2c3988040665eea4603834294a9ffa59c2ef
docs/specs/2026/12/2026-12-19-bun-1-5.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 8b1b0bcc2ae3e4f1d31ce3b49861a18b933cbb305bf3006f9d0496bbb1d705ab
AGENTS.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 ae472adfd3cb8b24ac37bf20da8034f98419a38c4329e8c0aea2dc4788c2d426
docs/05-contributing.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 3213731ef626d02ef5ba6ce021e874c47e72f72ba1b149649d6383e766f0ee97
.github/pull_request_template.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
package.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 e9eb1c222bfe79c5d6aa8925cd6646cc98ae3669984e29cc672bc310d643d057
bun.lock f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 b7f3b0d3b63d5eb020ef65d51f251e6a5ca0d701c26d071f39038e120c0a7109
.gitignore f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 02348f2482ae8fa0fa0b330c7e799b721f2f14b62729136292c10c64c4e66b57
.node-version f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 20d2add851bf39edcc6b5e830930f962db7e19dffa2cab8610eed551eda6c302
dagger.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 56a2708346462785dce9b0c6bc6a3b1e7858d47009b50e60489673adc55cc9a6
.dagger/package.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 de00e712940f2ee41d74e65653e32101c78fbaaad263c4c2284f6e08e124dfb8
.dagger/yarn.lock f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 baf388614b7c82bb9c2536762ea934f64dae93c6df427db509a9328c8c4c80ef
.dagger/tsconfig.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 9120719069b846895a0ed871dc459baa08ac84cd2f034b281eeff64eec16cfea
.dagger/.gitignore f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 0af0df5b06687bc8853f82e43a5205f00fa77fe643abbb9d6d077a8052915793
.dagger/src/index.ts f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 75e6c3090c7911588d163b8d39c5930ab264f24ec7e91b0b628d3fd61d78b7e7
mirage/skills/mirage-mode/scripts/package.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 fc525c8aec15ebd25540212d7d2e32bb69838a15c774c31e7caca96cca78a4b8
mirage/skills/mirage-mode/scripts/bun.lock f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 1981d78d402460a715314f0c4eeda42f16e7c512976e782cd0f36d2cad71937f
mirage/skills/mirage-mode/scripts/bootstrap.ts f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 fa6d400daf77afb109d365df2687f885af8dc81bc4c47f4793d9697c93c9e0c4
mirage/skills/mirage-mode/scripts/watch-pr/watch-pr f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 d955603be6cc0e8b8ffcec722f635192b2261410b1f2929abea94480e47eb5d4
mirage/skills/mirage-mode/scripts/watch-pr/cli.ts f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 89c08863089181a232be782c4b2ed90a1552f44aeecb0dcb7aac2c623620e680
mirage/skills/mirage-mode/scripts/watch-pr/tsconfig.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 1ecccc72320b086c63ce3f73c959896fd747363e63553b3b1136296ea4069e45
mirage/skills/statechart/scripts/package.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 2c36842f391275b0f343a38947560adee155fab4a744eacef1e595e9f07c4e3d
mirage/skills/statechart/scripts/tsconfig.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 6bb2af53f7b251328e6117cd4fb761468dc4d4b96085d31a19304ccb73c32cc1
scripts/check.sh f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 52ef82be2b71fe3af43a158d2d5beb06e60d9d45a661e5ebb6477c82c3e0e8dd
scripts/check-bun-tests.sh f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 8a534f2a7bcc9a0377cc98c3eca7372e033051438beafc97d590bda2bdc43e38
scripts/check-node-tests.sh f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 8ad69b1d0c13c1f02eada946e972daf622525a8ecdc4d802336df1fd4df5f2cf
scripts/check-python-tests.py f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 be0e7a1151564625e78dbd4813fb717f36b4c021173f9e195b6fb4f4beffe5e2
scripts/validate-plugins.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 8a79a10c7fc4fba0fc196f38b89946dd815bfe1535884ecdb4786dfd7f05eb59
scripts/check-mirage-docs.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 8df2dbd75ff629a8e5c9b2043f59dfeedc031090dac61f9b095f9eb92f8e478f
scripts/check-github-yaml.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 9e23c5845c8a415e6a2637b06ccb209328af398bcde18ae36aced8c3347822cf
scripts/generate-mirage-harness-trees.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 7c4ae5ac361d14150e607c4260abf95e452433b4da98faf44f40768aa6854be6
scripts/verify-queue-completion.ts f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 c0edcdcaf71864155a5e4ed8ac980a1785aae6fa6cf8fd3da7de34b1455fa783
scripts/dx-checks.test.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 842cc10bb44255087278603ae474fc4af0493fd5ed9c47c8a15ad351ef9740c5
scripts/check-suites.test.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 91527e6224cd3d6b4910d6f56cbf1e4d28d016f021ee41cacaa9415ce3b0c1d3
.githooks/pre-push f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 e76ba25c524fdd2e81e501972b4188ef98ad1ffe8ba891d92825a2196bfad116
.github/workflows/ci.yml f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 f61d494ae5ee921010880426dc0ab8555dc306c0556a6b2a5a30a77206c73dab
.github/workflows/automerge.yml f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 9f20ca9e9ce28f2474d1672ab76d896880ed2b621bd5382890775fa43ae15a77
.github/renovate.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 14661bccf9b90642cf875d46dcfe547fdce43c09fd6f5dee90e02339b13dca4a
.agents/skills/verify-mirage/SKILL.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 d1faa8b5b8d9f72d1aae81925c9af14322f1a1d9ad8e0287e01d31e672401332
.agents/skills/verify-queue-completion/SKILL.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 1ec32968043e9d8d402c62bdca1e4ae7bea2e7c5ebdcfcc98bb400e40620c4ea
.dagger/bun.lock f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 absent
bunfig.toml f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 absent
.dagger/bunfig.toml f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 absent
tsconfig.json f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 absent
mirage/scripts/spec-integrity.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 absent
mirage/scripts/watch-pr.mjs f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 absent
tests/scenarios.md f280467f8ea41e64acca3ef9c0abcf7ec1f7a038 absent
```
