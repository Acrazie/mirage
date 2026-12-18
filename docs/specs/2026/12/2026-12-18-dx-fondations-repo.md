# Fondations DX du dépôt Mirage (Lot A, base `72d4622`)

## Problème et résultat attendu

Suite à la fusion de la PR #7 (`72d4622`), le dépôt dispose déjà d'un `package.json` et d'un `bun.lock` racine, d'une CI Dagger (`.github/workflows/ci.yml` et `.dagger/`), et de `scripts/check.sh` orchestrant `check:repo`, `test:statechart`, `test:watch-pr` et `test:python`. Plusieurs manques DX subsistent :

- La racine ne contient ni `.node-version`, ni `.editorconfig`, ni `AGENTS.md`, ni hook Git optionnel (`pre-push`).
- `mirage/skills/mirage-mode/scripts/package.json` utilise encore `"latest"` pour `bun-types` et `typescript`, et `bun run test` sur `watch-pr` n'a pas de garde contre une exécution à 0 test.
- `scripts/generate-mirage-harness-trees.mjs` exécute ses effets de bord au chargement du module sans garde CLI ni export testable de `walk(dir)`.
- Aucun script ne valide les fichiers YAML sous `.github/` (Issue Forms `.github/ISSUE_TEMPLATE/*` et invariants du workflow `.github/workflows/ci.yml`).
- `scripts/check-mirage-docs.mjs` ne couvre ni les fichiers racine (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/*.md`), ni les schémas URI non relatifs (`mailto:`), ni les ancres GitHub racine : trois liens cassés `https://github.com/Acrazie/mirage#existing-installations` subsistent dans `mirage/README.md`, `mirage/docs/harness/claude-code.md` et `harness/mirage-codex.md`.
- `scripts/validate-plugins.mjs` compare encore chaque manifest à la constante `"1.0.0"` au lieu de valider SemVer 2.0.0 et la parité avec `mirage/plugin.json`.

Résultat attendu : le dépôt complète le socle Bun/Dagger de `72d4622` avec `.node-version`, `.editorconfig`, `AGENTS.md`, un hook `pre-push` optionnel, le figeage et le garde 0-test de `watch-pr`, la validation YAML `.github/`, la couverture documentaire complète avec les 3 liens corrigés, et la validation SemVer 2.0.0 dynamique, tous intégrés à `scripts/check.sh` et au module `.dagger/src/index.ts`.

## Décisions et exclusions

- **Socle éditeur, runtime et `package.json` racine** :
  - Ajout de `.node-version` (`26`) et `.editorconfig` (UTF-8, LF, saut de ligne final, suppression des espaces finaux sauf `*.md`, indentation 2 espaces par défaut et 4 espaces pour `*.py`).
  - Mise à jour de `package.json` racine (et `bun.lock` racine) : ajout de `"engines": { "node": ">=26.0.0" }`, ajout de `yaml` dans `devDependencies`, ajout des scripts `validate:plugins`, `check:docs`, `check:yaml`, `hooks:install` (`git config core.hooksPath .githooks`), `test` (`bash scripts/check.sh`), et intégration de `node scripts/check-github-yaml.mjs` dans `check:repo`.
- **Bun figé et garde 0-test pour `watch-pr`** :
  - `mirage/skills/mirage-mode/scripts/package.json` fige `bun-types` à `1.3.14` et `typescript` à `7.0.2` (en cohérence avec son `bun.lock`).
  - Ajout de `scripts/check-bun-tests.sh` (exécutable, compatible `shellcheck` et `mawk`/`awk` avec `[ \t]*`, capturant `2>&1`, retirant les codes ANSI et échouant avec un diagnostic dédié si le code retour est non nul, `failed > 0` ou `passed <= 0`). Contrat CLI : le script transmet tous ses arguments `"$@"` à `bun test "$@"`.
  - Dans `package.json`, `test:watch-pr` devient `bash scripts/check-bun-tests.sh mirage/skills/mirage-mode/scripts/watch-pr && bun run --cwd mirage/skills/mirage-mode/scripts typecheck`. Dans `.dagger/src/index.ts`, `watchPr()` (dont le `workdir` est `/src/mirage/skills/mirage-mode/scripts`) exécute `["bash", "/src/scripts/check-bun-tests.sh", "watch-pr"]` suivi de `["bun", "run", "typecheck"]`, et `scripts/check-bun-tests.sh` est ajouté à `SHELL_SCRIPTS`.
  - `scripts/generate-mirage-harness-trees.mjs` place tous ses effets de bord top-level derrière un garde CLI et exporte `walk(dir)` pour verrouiller par test l'exclusion de `node_modules/`.
- **Validation YAML `.github/`** : ajout de `scripts/check-github-yaml.mjs` (exportant `checkGithubYaml(rootDir)` avec garde CLI) appelé par `check:repo`. Il parse chaque `.yml` et `.yaml` sous `.github/` et vérifie :
  - `.github/ISSUE_TEMPLATE/config.{yml,yaml}` : `blank_issues_enabled` booléen ;
  - chaque autre `.github/ISSUE_TEMPLATE/*.{yml,yaml}` : `name`, `description`, `labels` non vides, `body` non vide, clés autorisées (`type`, `id`, `attributes`, `validations`), `type` dans `markdown|textarea|input|dropdown|checkboxes`, `attributes.label` requis hors `markdown`, `attributes.options` non vide pour `dropdown` et `checkboxes`, `attributes.value` requis pour `markdown` ;
  - `.github/workflows/ci.yml` : présence obligatoire du fichier, `permissions` vide (`{}`), `on.pull_request === null`, `on.push.branches` égal à `["main"]`, `concurrency.group` non vide, `concurrency["cancel-in-progress"] === "${{ github.event_name == 'pull_request' }}"`, et job `validate` ayant `permissions.contents === "read"` et une étape `uses` commençant par `dagger/dagger-for-github@`.
- **Hook Git optionnel** : création de `.githooks/pre-push` (exécutable, résolvant la racine depuis `$0`, appelant `exec bash scripts/check.sh`), ajouté à `SHELL_SCRIPTS` dans `.dagger/src/index.ts`. Activation volontaire uniquement via `bun run hooks:install`.
- **Socle initial `AGENTS.md` et mise à jour `docs/05-contributing.md`** :
  - `AGENTS.md` (en anglais) liste les dossiers sources (`mirage/`, `harness/`, `scripts/`, `docs/`, `.dagger/`), interdit l'édition directe de `harness/mirage/`, donne `bun run generate`, `bun run check` et `dagger check`, renvoie vers `docs/05-contributing.md` et précise `docs/specs/YYYY/MM/`.
  - `docs/05-contributing.md` ajoute la référence `.node-version`, la commande optionnelle `bun run hooks:install`, et mentionne la validation YAML `.github/` et les liens des docs racine.
- **Couverture documentaire et correction des liens** :
  - `scripts/check-mirage-docs.mjs` (exportant `checkMirageDocs(rootDir)` avec garde CLI) vérifie `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md` et `docs/*.md` depuis la racine, tolère les schémas URI non relatifs (`mailto:`, etc.), vérifie les ancres racine `https://github.com/Acrazie/mirage/?#<anchor>` contre `README.md`, refuse dans les paquets les liens `https://github.com/Acrazie/mirage/(blob|tree)/<ref>/<path>` quand `<path>` correspond à `^(mirage|harness/mirage)(/|$)`, et vérifie localement les chemins/ancres hors paquet (comme `docs/01-install.md#existing-installations`).
  - Correction des 3 liens cassés `https://github.com/Acrazie/mirage#existing-installations` vers `https://github.com/Acrazie/mirage/blob/main/docs/01-install.md#existing-installations` dans `mirage/README.md`, `mirage/docs/harness/claude-code.md` et `harness/mirage-codex.md`, passage des titres de `mirage/README.md` en casse de phrase sans ancre cassée, et régénération de `harness/mirage/`.
- **Validation de version dynamique** : `scripts/validate-plugins.mjs` (exportant `validatePlugins(rootDir)` avec garde CLI) valide `source.version` selon SemVer 2.0.0 strict et compare `data.version === source.version` sur `mirage/.cursor-plugin/plugin.json` et tous les manifests générés sous `harness/mirage/`, sans constante `"1.0.0"`.
- **Modèle de PR** : `.github/pull_request_template.md` reste inchangé.
- **Exclusions explicites** :
  - Lot B (spec et PR séparées) : suppression de `mirage/automations/benny/` et `mirage/skills/make-bot-ui/`, section mise à jour/dépannage et retrait de `mirage-local` dans `docs/01-install.md`.
  - `CHANGELOG.md` et `git-cliff` (session dédiée).
  - Dependabot : aucun `.github/dependabot.yml`.
  - Pas de `package-lock.json` ni `npm ci` (le dépôt utilise `bun.lock` depuis `72d4622`).

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie` (`* @Acrazie`).
- **Contrat Dagger / CI** : `.github/workflows/ci.yml` n'est pas modifié ; ses invariants sont vérifiés par `scripts/check-github-yaml.mjs`. `.dagger/src/index.ts` ajoute `.githooks/pre-push` et `scripts/check-bun-tests.sh` à `SHELL_SCRIPTS` et exécute `["bash", "/src/scripts/check-bun-tests.sh", "watch-pr"]` puis `["bun", "run", "typecheck"]` dans `watchPr()` (conteneur `oven/bun:1.4.4-slim`, `awk` POSIX sans extension GNU requise). De plus, `scripts/dx-checks.test.mjs` s'exécute dans `repoChecks()` (`node:26-slim` + `bun`, sans binaire `git` et avec `.git` exclu) et ne doit jamais dépendre de `git`.
- **Contrat de génération** : toute édition sous `mirage/` ou `harness/` (`mirage/README.md`, `mirage/docs/harness/claude-code.md`, `harness/mirage-codex.md`, `mirage/skills/mirage-mode/scripts/{package.json,bun.lock}`) impose la régénération via `bun run generate` et le commit de `harness/mirage/`.
- **Cas d'échec matériels** :
  - Si `bun.lock` racine ou `mirage/skills/mirage-mode/scripts/bun.lock` n'est pas synchronisé avec son `package.json`, `bun install --frozen-lockfile` échoue dans Dagger (`repoChecks()` ou `watchPr()`).
  - Si `scripts/check-bun-tests.sh` utilise une classe regex non supportée par `mawk` dans `oven/bun:1.4.4-slim` (comme `[[:space:]]`), le conteneur `watchPr()` échoue : utiliser `[ \t]*`.
  - Si un nouveau script shell (`.githooks/pre-push` ou `scripts/check-bun-tests.sh`) échoue à ShellCheck, le check `lintShell` de Dagger échoue.

## Définition de fini

- **AC-01 (Socle éditeur, runtime et `package.json` racine)**. `.node-version` contient `26`, `.editorconfig` existe, `package.json` racine déclare `engines.node >= 26.0.0`, `yaml` dans `devDependencies`, les scripts `validate:plugins`, `check:docs`, `check:yaml`, `hooks:install`, `test` et intègre `node scripts/check-github-yaml.mjs` dans `check:repo`, avec `bun.lock` racine synchronisé. Vérification : `bun install --frozen-lockfile`, `bun run check` et `bun run test` retournent `0`. Cas négatif : `.github/dependabot.yml` et `package-lock.json` restent absents.
- **AC-02 (`watch-pr` figé, garde 0-test Bun, Dagger et exclusion `node_modules/`)**. `mirage/skills/mirage-mode/scripts/package.json` fige `bun-types@1.3.14` et `typescript@7.0.2` (aucun `"latest"`) en cohérence avec son `bun.lock`. `scripts/check-bun-tests.sh` transmet `"$@"` à `bun test "$@"`, capture `2>&1`, utilise une syntaxe `awk` portable (`[ \t]*`), est listé dans `SHELL_SCRIPTS` de `.dagger/src/index.ts` et est utilisé par `test:watch-pr` (avec `typecheck`) et `watchPr()` (`["bash", "/src/scripts/check-bun-tests.sh", "watch-pr"]` suivi de `typecheck`). `scripts/generate-mirage-harness-trees.mjs` protège son point d'entrée CLI et exporte `walk(dir)`. Vérification : `bun install --frozen-lockfile --cwd mirage/skills/mirage-mode/scripts` retourne `0`, deux exécutions consécutives de `bash scripts/check.sh` retournent `0`, `scripts/dx-checks.test.mjs` (sans dépendance à `git`) prouve les rejets de `check-bun-tests.sh` (test vide/skippé, test en échec) et l'exclusion de `node_modules/` par `walk(dir)`, et `dagger check` valide `lintShell`, `lintWorkflows`, `repoChecks`, `statechartTests`, `watchPr` et `pythonTests` (si Docker/Dagger est indisponible en local, exécuter `shellcheck` en local si présent et consigner la limite de preuve jusqu'à l'exécution CI sur la PR).
- **AC-03 (Validation YAML `.github/`)**. `scripts/check-github-yaml.mjs` valide tous les `.yml`/`.yaml` sous `.github/`, traite `config.{yml,yaml}` séparément des Issue Forms `*.{yml,yaml}` (`dropdown` et `checkboxes` exigeant `attributes.options`), exige `.github/workflows/ci.yml` et vérifie ses invariants. Vérification : `bun run check:yaml` retourne `0`, et `scripts/dx-checks.test.mjs` prouve chaque cas négatif (YAML invalide, Issue Form `.yml`/`.yaml` mal formé, absence de `ci.yml`, violation d'invariant de `ci.yml`) avec le message de diagnostic attendu.
- **AC-04 (Hook Git optionnel)**. `.githooks/pre-push` est exécutable, résout la racine depuis `$0`, appelle `exec bash scripts/check.sh` et figure dans `SHELL_SCRIPTS` de `.dagger/src/index.ts`. `bun install --frozen-lockfile` ne modifie pas `core.hooksPath` ; `bun run hooks:install` le règle à `.githooks`. Vérification : exécution de `.githooks/pre-push` depuis `/tmp` (code `0`), `core.hooksPath` inchangé dans le worktree, et test de `bun run hooks:install` dans un dépôt Git temporaire jetable.
- **AC-05 (`AGENTS.md` et `docs/05-contributing.md`)**. `AGENTS.md` existe à la racine en anglais avec les dossiers sources (`mirage/`, `harness/`, `scripts/`, `docs/`, `.dagger/`), l'interdiction d'éditer `harness/mirage/`, `bun run generate`, `bun run check`, `dagger check`, le lien vers `docs/05-contributing.md` et `docs/specs/YYYY/MM/`. `docs/05-contributing.md` documente `.node-version`, `bun run hooks:install` et la validation YAML `.github/` + docs racine. Vérification : lecture des deux fichiers et `bun run check:docs` retourne `0`.
- **AC-06 (Couverture documentaire étendue et liens `#existing-installations`)**. `scripts/check-mirage-docs.mjs` couvre `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md` et `docs/*.md`, tolère `mailto:`, vérifie `https://github.com/Acrazie/mirage/?#<anchor>` contre `README.md`, refuse les liens GitHub vers `^(mirage|harness/mirage)(/|$)` depuis un paquet et vérifie localement les liens GitHub hors paquet. Les 3 liens cassés dans `mirage/README.md`, `mirage/docs/harness/claude-code.md` et `harness/mirage-codex.md` pointent vers `https://github.com/Acrazie/mirage/blob/main/docs/01-install.md#existing-installations` et les titres de `mirage/README.md` sont en casse de phrase. Vérification : `bun run check:docs` retourne `0`, `scripts/dx-checks.test.mjs` vérifie les cas négatifs avec diagnostics attendus, et `git diff HEAD -- .github/pull_request_template.md` reste vide.
- **AC-07 (Validation SemVer 2.0.0 dynamique et régénération)**. `scripts/validate-plugins.mjs` valide `source.version` selon SemVer 2.0.0 strict et vérifie `data.version === source.version` sur `mirage/.cursor-plugin/plugin.json` et tous les manifests générés sous `harness/mirage/` sans `"1.0.0"`. `harness/mirage/` est régénéré et synchronisé. Vérification : `bun run validate:plugins`, `node scripts/generate-mirage-harness-trees.mjs --check`, `bash scripts/check.sh` retournent `0`, et `scripts/dx-checks.test.mjs` prouve les rejets SemVer invalides et écarts de version avec les diagnostics attendus.

## État de la revue

Revue indépendante requise et complète sur le lot `lot-dx-fondations-06` (14/14 entrées lues : corps de spec et 13 sources de contrat épinglées à `72d4622e5a0cca782a7e817045b132a76145209c`). Verdict : prêt pour approbation (0 observation critique, 0 élevée, 0 moyenne, 2 faibles non bloquantes).

Observations faibles non bloquantes à respecter lors de l'implémentation : (1) `scripts/check-bun-tests.sh` doit préserver le répertoire courant (`cwd`) de l'appelant (ne pas faire `cd` vers la racine) afin que `watchPr()` dans Dagger et les fixtures relatives de `dx-checks.test.mjs` résolvent leurs chemins ; (2) conserver `"test": "bun test watch-pr"` inchangé dans `mirage/skills/mirage-mode/scripts/package.json` afin de ne pas casser les paquets générés sous `harness/mirage/` où `scripts/` n'existe pas.

Manifeste SHA-256 (`448f300bece1c532945bad32c619631bfe4bb6d495c44780ce3f17f6c46570c1`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-18-dx-fondations-repo.md 36095d73aa35d4f2137ed85e12cdfdcddd4713684d4b0559aa1a3ffefeb2dc36
.github/workflows/ci.yml 72d4622e5a0cca782a7e817045b132a76145209c f61d494ae5ee921010880426dc0ab8555dc306c0556a6b2a5a30a77206c73dab
.dagger/src/index.ts 72d4622e5a0cca782a7e817045b132a76145209c 50242669d83fe61e1923194b4915a5c39634b13e6fb7ab157657874e71b114eb
package.json 72d4622e5a0cca782a7e817045b132a76145209c 6424a8eae22b922a2fae469848e4be3ca5e339471b20d298c139c3505619e1c5
scripts/check.sh 72d4622e5a0cca782a7e817045b132a76145209c 52ef82be2b71fe3af43a158d2d5beb06e60d9d45a661e5ebb6477c82c3e0e8dd
scripts/validate-plugins.mjs 72d4622e5a0cca782a7e817045b132a76145209c 2a81215c8f083667c42aaae2f5032185a3334d4a57ca05268d9aaedf5817752d
scripts/check-mirage-docs.mjs 72d4622e5a0cca782a7e817045b132a76145209c 4155fa454569506c5e30c5b13eadfd8b5838db3cecc66c1d7baf7186505f2f2b
scripts/generate-mirage-harness-trees.mjs 72d4622e5a0cca782a7e817045b132a76145209c 797454dcddae159e4b19ede962316978c4fce1ca7c7abfcdd70905bf5fe9f5b2
docs/05-contributing.md 72d4622e5a0cca782a7e817045b132a76145209c c474b403632601f396188595f5351cd15a95812558e52c0e941c873293fca62f
mirage/skills/mirage-mode/scripts/package.json 72d4622e5a0cca782a7e817045b132a76145209c 6c30950a28acdbd07db03ae9821c391aa8d93036d165b658f95650b740d4b105
mirage/README.md 72d4622e5a0cca782a7e817045b132a76145209c c16741812039db7b349874b08075fcdb6ca3b7b796ab59859b54b8d499f907dc
mirage/docs/harness/claude-code.md 72d4622e5a0cca782a7e817045b132a76145209c e1599c6c2bcea85b4326677e4661b8b1063b1618bc2dc0d2030832088eb9502c
harness/mirage-codex.md 72d4622e5a0cca782a7e817045b132a76145209c 3d310f49184e9561cb3ba5a3ea81728a0dddbf97ba943e76028f574830768d80
.github/pull_request_template.md 72d4622e5a0cca782a7e817045b132a76145209c 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
.node-version absent
.editorconfig absent
AGENTS.md absent
.githooks/pre-push absent
scripts/check-bun-tests.sh absent
scripts/check-github-yaml.mjs absent
scripts/dx-checks.test.mjs absent
.github/dependabot.yml absent
package-lock.json absent
~~~
