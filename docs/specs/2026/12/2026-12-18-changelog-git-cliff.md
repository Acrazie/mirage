# Mise en place de CHANGELOG.md avec git-cliff

## Problème et résultat attendu

Le dépôt `Acrazie/mirage` ne dispose ni de configuration `git-cliff` ni de fichier `CHANGELOG.md` à la racine. L'historique compte 29 commits qui suivent majoritairement Conventional Commits (`feat`, `fix`, `docs`, `chore`, `ci`), sans tag Git existant alors que `mirage/.cursor-plugin/plugin.json` porte la version `1.0.0`.

Résultat attendu : le dépôt intègre `git-cliff` `2.14.2` en dépendance de développement npm verrouillée dans `bun.lock`, configure `cliff.toml` au format Keep a Changelog avec intégration GitHub (`github-keepachangelog` adapté aux Conventional Commits du dépôt), génère le fichier `CHANGELOG.md` initial via `bun run changelog`, et documente cette commande en anglais dans `docs/05-contributing.md`.

## Décisions et exclusions

- **Format et intégration GitHub (`cliff.toml`)** : création de `cliff.toml` à la racine basé sur `github-keepachangelog` (Keep a Changelog 1.0.0, SemVer 2.0.0) avec `[remote.github]` fixé à `owner = "Acrazie"` et `repo = "mirage"`, sans aucun token stocké dans le fichier (`git-cliff` lit `GITHUB_TOKEN` depuis l'environnement). Le corps affiche les sections Keep a Changelog (`Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`), limite chaque entrée à sa première ligne via `split(pat="\n") | first | trim | upper_first`, et n'affiche `@username` et les liens PR `[#N](...)` que de manière conditionnelle lorsque `commit.remote.username`, `commit.remote.pr_number` et `contributor.pr_number` sont présents. La section `New Contributors` n'apparaît que lorsqu'au moins un premier contributeur est présent. Le pied de page protège explicitement l'état sans tag Git : un lien de comparaison `[version]` ou `[unreleased]` n'est émis que lorsque `release.previous` et `release.previous.version` existent (aucun lien `compare/...` cassé tant qu'aucun tag n'est présent).
- **Règles et ordre de priorité Conventional Commits (`[git]`)** : `conventional_commits = true`, `filter_unconventional = false`, `commit_preprocessors` retirant les suffixes PR en fin de ligne même sur les commits multilignes via `(?m)[ \t]*\(#\d+\)$`. Les `commit_parsers` sont évalués dans cet ordre strict :
  1. Exclusions (`skip = true`) : `^Merge pull request`, `^Merge branch`, `^Initial commit` et `^chore\(release\)`.
  2. Règles transverses spécifiques : deux entrées distinctes pour `Security` (`message = "(?i)^security"` puis `body = "(?i).*security.*"`, car combiner `message` et `body` dans une même entrée agit comme un ET logique dans `git-cliff`), puis `(?i)^revert` et `(?i)^(feat|refactor|chore|build)(\([^)]+\))?!?: (remove|delete)\b` -> `Removed`, puis `(?i)^(feat|refactor|chore|build)(\([^)]+\))?!?: deprecate\b` -> `Deprecated` (afin de ne pas détourner `fix:` ni `docs:`/`test:`).
  3. Types principaux : `^feat` -> `Added`, `^fix` -> `Fixed`.
  4. Repli : `^refactor`, `^perf`, `^docs`, `^style`, `^test`, `^build`, `^ci`, `^chore` et `.*` -> `Changed`.
- **Installation et script npm (`package.json` et `bun.lock`)** : ajout de `"git-cliff": "2.14.2"` (version exacte, paquet npm officiel restauré dans la release 2.14.2) dans `devDependencies` de `package.json`, synchronisation de `bun.lock` à la racine, et ajout du script `"changelog": "git-cliff -o CHANGELOG.md"`.
- **Génération initiale (`CHANGELOG.md`)** : génération de `CHANGELOG.md` à la racine via `bun run changelog` (avec `GITHUB_TOKEN` fourni par l'environnement local ou `gh auth token` si disponible afin d'éviter la limite de 60 requêtes par heure de l'API GitHub, sans jamais enregistrer de secret dans le dépôt).
- **Documentation contributeur (`docs/05-contributing.md`)** : ajout d'une sous-section courte en anglais (cohérente avec le reste du fichier) documentant `bun run changelog` et la variable d'environnement optionnelle `GITHUB_TOKEN`.
- **Modèle de PR** : `.github/pull_request_template.md` est déjà conforme au modèle de preuve et reste inchangé.
- **Exclusions explicites** :
  - Aucun workflow GitHub Actions de génération ou de release automatique.
  - Aucun tag Git créé et aucune modification de version dans `mirage/.cursor-plugin/plugin.json`.
  - Aucune modification de `AGENTS.md`, `README.md`, `CONTRIBUTING.md`, `.dagger/`, `scripts/`, `mirage/`, `harness/` ou `mirage/skills/mirage-mode/scripts/bun.lock`.
  - Opérations Git distantes (push, PR, merge) soumises à autorisation distincte.

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie` (`* @Acrazie`).
- **Contrat `bun.lock` et CI Dagger** : `.dagger/src/index.ts` exécute `bun install --frozen-lockfile` dans `node:26-slim` (`repoChecks` et `statechartTests`). L'ajout de `git-cliff` `2.14.2` et de ses `optionalDependencies` multiplateformes dans `bun.lock` ne doit pas casser l'installation gelée sous Linux.
- **Contrat de confidentialité** : aucun `token` ni secret ne doit figurer dans `cliff.toml`, `package.json` ou `CHANGELOG.md`.
- **Contrat documentaire** : `scripts/check-mirage-docs.mjs` vérifie les liens et ancres de `docs/05-contributing.md`.
- **Cas d'échec matériels** :
  - Syntaxe TOML ou template Tera invalide dans `cliff.toml`, détectée lors de l'exécution de `bun run changelog`.
  - Ordre incorrect ou regex défectueuse dans `commit_parsers` ou `commit_preprocessors` (masquage de `Security`/`Removed`/`Deprecated`, détournement de `fix: delete ...`, `Revert` multiligne exposant son corps, ou suffixe `(#N)` conservé sur commit multiligne).
  - Rendu malformé en l'absence de métadonnées optionnelles (`by @` vide, `[#](.../pull/)`, section `New Contributors` vide ou lien `compare/..` sans tag Git) ou erreur Tera sur la branche avec tags (`compare/v1.0.0...v1.1.0`, `compare/v1.1.0...HEAD`).
  - Désynchronisation entre `package.json` et `bun.lock`, binaire local non résolu dans `node_modules/.bin/git-cliff`, ou échec de `bun install --frozen-lockfile` en conteneur Linux Dagger.
  - Échec ou résultat partiel de l'enrichissement GitHub en cas de dépassement de la limite API (60 req/h sans `GITHUB_TOKEN`) ou d'absence d'accès réseau.

## Définition de fini

- **AC-01 (`cliff.toml` conforme et règles vérifiées)**. `cliff.toml` existe à la racine, déclare `[remote.github]` avec `owner = "Acrazie"` et `repo = "mirage"` sans `token`, applique Keep a Changelog avec `split(pat="\n") | first | trim | upper_first`, gardes conditionnelles sur `commit.remote.username`, `commit.remote.pr_number`, `contributor.pr_number`, `New Contributors` et les liens de comparaison du pied de page, nettoie `(?m)[ \t]*\(#\d+\)$`, et respecte l'ordre strict des `commit_parsers` (dont deux entrées distinctes pour `Security`). Vérification : lecture complète de `cliff.toml` et exécution de `./node_modules/.bin/git-cliff --config cliff.toml --offline` sur un dépôt Git jetable en deux passes : (1) sans tag avec commits synthétiques couvrant tous les chemins (`security:` et `fix:` avec `security` dans le corps -> `Security`, `Revert "..."` multiligne sans fuite du corps et `feat: remove ...` -> `Removed`, `feat: deprecate ...` -> `Deprecated`, `feat:` avec `(#12)` simple et multiligne -> `Added` sans `(#12)`, `fix: delete button` -> `Fixed`, commit non conventionnel -> `Changed`, et `Merge pull request` / `Merge branch` / `Initial commit` / `chore(release): ...` ignorés) ; (2) avec deux tags (`v1.0.0`, `v1.1.0`) et un commit non tagué vérifiant l'émission exacte de `compare/v1.0.0...v1.1.0` et `compare/v1.1.0...HEAD` sans erreur Tera ni lien `compare/..` pour `v1.0.0`. Cas négatifs : la sortie `--offline` ne contient ni `by @`, ni `[#](`, ni `/pull/`, ni `compare/..`, ni section `New Contributors` ; aucune clé `token` ni secret dans `cliff.toml`, `package.json` ou `CHANGELOG.md`.
- **AC-02 (`git-cliff` 2.14.2 épinglé et exécutable localement)**. `package.json` contient `"git-cliff": "2.14.2"` dans `devDependencies` et `"changelog": "git-cliff -o CHANGELOG.md"` dans `scripts`, `bun.lock` est synchronisé et le binaire local `./node_modules/.bin/git-cliff --version` retourne `git-cliff 2.14.2`. Vérification : lecture de `package.json`, `./node_modules/.bin/git-cliff --version` et `bun install --frozen-lockfile` (code `0`). Cas négatif : `mirage/skills/mirage-mode/scripts/bun.lock` reste inchangé.
- **AC-03 (`CHANGELOG.md` initial généré)**. `CHANGELOG.md` existe à la racine, est généré par `bun run changelog`, suit Keep a Changelog (`# Changelog`, `## [Unreleased]`, sections `Added`/`Changed`/`Fixed` correspondantes) et inclut les auteurs `@username` et liens PR GitHub. Vérification : exécution de `bun run changelog` (code `0`) et inspection du fichier. Cas négatif : `CHANGELOG.md` ne contient ni `Merge pull request`, ni `Merge branch`, ni `Initial commit`, ni lien `compare/..`, ni lien PR vide (`/pull/)` ou `[#](`), ni mention `by @` vide, ni suffixe PR dupliqué (`(#N)` suivi de `[#N](...)`).
- **AC-04 (Documentation en anglais et vérifications du dépôt)**. `docs/05-contributing.md` documente en anglais `bun run changelog` et la variable optionnelle `GITHUB_TOKEN`. `bun run check:docs`, `bun run check` et `dagger check` retournent `0`. Si Docker ou Dagger est indisponible en local, `AC-04` est consigné comme `PARTIAL`/`PENDING` (jamais `PASS`) dans le tableau de preuve et signalé dans `Risks and limits` jusqu'à exécution en CI Linux.
- **AC-05 (Exclusions préservées)**. Aucun fichier hors la liste autorisée (`cliff.toml`, `CHANGELOG.md`, `package.json`, `bun.lock`, `docs/05-contributing.md` et `docs/specs/2026/12/2026-12-18-changelog-git-cliff.md`) n'est modifié ou créé, et aucun tag Git n'existe. Vérification : `git diff --name-only 5e6cae909c11281d9f0b13a6d143530d16b82b46` (sans filtre de chemin) ne contient que des chemins de cette liste de 6 fichiers, `git status --short` ne montre aucun fichier hors liste, et `git tag -l` est vide.

## État de la revue

Revue indépendante requise et complète sur le lot `lot-changelog-05` (7/7 entrées lues : liste d'entrées, corps de spec et 5 sources de contrat épinglées à `5e6cae909c11281d9f0b13a6d143530d16b82b46`). Verdict : prêt pour approbation (0 observation critique, 0 élevée, 0 moyenne, 2 faibles non bloquantes).

Observations faibles non bloquantes : (1) `body = "(?i).*security.*"` peut classer en `Security` un commit non sécuritaire mentionnant `SECURITY.md` dans son corps, compromis accepté pour privilégier le rappel sur les avis de sécurité ; (2) `(?m)[ \t]*\(#\d+\)$` suppose des fins de ligne LF (optionnellement `\r?$` si des commits CRLF apparaissent).

Manifeste SHA-256 (`2e1ef73c8a9a2c58d80d479c4694d17dde69166c8fa2daed434657266fe960fe`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-18-changelog-git-cliff.md 1e65ddb143d4af93aebd860333209719e99eaae0a53c209cba20ddef1591c3e0
package.json 5e6cae909c11281d9f0b13a6d143530d16b82b46 4bc5bf8e12ba877660261b03539a36b96e2e73e8aa416e22a34cbd2f16aa01ec
bun.lock 5e6cae909c11281d9f0b13a6d143530d16b82b46 d08c841619a33ae288db26bd9640fba0cac05c4e3651b2663273149414db0ca0
docs/05-contributing.md 5e6cae909c11281d9f0b13a6d143530d16b82b46 09b7e48f5ad4a2a8b215fc054f6275d51dcc1f10c0233f27349d7001e2d2e168
.dagger/src/index.ts 5e6cae909c11281d9f0b13a6d143530d16b82b46 226534c1c13e70ec6f040662a02e67d7a6947b0704e49ad5b9de12b399cf0b00
.github/pull_request_template.md 5e6cae909c11281d9f0b13a6d143530d16b82b46 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
scripts/check-mirage-docs.mjs 5e6cae909c11281d9f0b13a6d143530d16b82b46 8df2dbd75ff629a8e5c9b2043f59dfeedc031090dac61f9b095f9eb92f8e478f
cliff.toml absent
CHANGELOG.md absent
~~~
