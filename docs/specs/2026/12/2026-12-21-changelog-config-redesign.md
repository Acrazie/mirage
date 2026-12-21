# Refonte de la configuration du changelog git-cliff

## Problème et résultat attendu

La configuration actuelle de `git-cliff` dans `cliff.toml` produit un `CHANGELOG.md` peu lisible pour `Acrazie/mirage`. Dans la version `1.0.0`, 24 des 30 entrées tombent dans la section `Changed`, incluant 6 commits internes `docs(spec)` ainsi que des commits `ci`, `test` et `chore`. Les scopes Conventional Commits (`antigravity`, `plugins`, `watch-pr`, `guide`) sont supprimés à l'affichage, les breaking changes ne sont pas signalés, `by @Acrazie` se répète sur chaque ligne, la plupart des entrées n'ont aucun lien vers GitHub, le titre `## [1.0.0]` manque de lien de référence en pied de page, et `New Contributors` utilise `*` au lieu de `-`.

Résultat attendu : `cliff.toml` adopte un format thématique style GitHub Releases avec emojis, scopes en gras, mise en avant des breaking changes, exclusion des commits `docs(spec)` et `chore(release)`, regroupement de la maintenance (`ci`, `test`, `build`, `chore`, `style`) en fin de version, lien PR `[#N]` ou hash court cliquable sans répétition de `@author` sur chaque ligne, et liens de pied de page valides pour la première release comme pour les suivantes. `CHANGELOG.md` est régénéré via `bun run changelog` et `docs/05-contributing.md` reste cohérent avec le comportement réel.

## Décisions et exclusions

- **En-tête et ordre d'affichage des sections (`cliff.toml`)** : en-tête sobre mentionnant Semantic Versioning 2.0.0 (sans revendiquer Keep a Changelog strict). Les sections s'affichent dans un ordre déterministe via des préfixes `<!-- N -->` retirés au rendu par `striptags | trim` :
  1. `<!-- 0 -->🚀 Features`
  2. `<!-- 1 -->🐛 Bug Fixes`
  3. `<!-- 2 -->🔒 Security`
  4. `<!-- 3 -->⚡ Performance`
  5. `<!-- 4 -->🚜 Refactor`
  6. `<!-- 5 -->📚 Documentation`
  7. `<!-- 6 -->🗑️ Removed`
  8. `<!-- 7 -->⚠️ Deprecated`
  9. `<!-- 8 -->🔧 Maintenance`
- **Ordre strict d'évaluation des `commit_parsers` (`[git]`)** : distinct de l'ordre d'affichage, `commit_parsers` est évalué séquentiellement dans cet ordre exact :
  1. Exclusions (`skip = true`) : `^Merge pull request`, `^Merge branch`, `^Initial commit`, `^chore\(release\)`, `^docs\(spec\)`.
  2. `<!-- 2 -->🔒 Security` : deux règles distinctes (`message = "(?i)^security"`, puis `body = "(?i).*security.*"`), car combiner `message` et `body` dans une même entrée agit comme un ET logique dans `git-cliff`.
  3. `<!-- 6 -->🗑️ Removed` : `message = "(?i)^revert"`, puis `message = "(?i)^(feat|refactor|chore|build)(\\([^)]+\\))?!?: (remove|delete)\\b"`.
  4. `<!-- 7 -->⚠️ Deprecated` : `message = "(?i)^(feat|refactor|chore|build)(\\([^)]+\\))?!?: deprecate\\b"`.
  5. Types principaux : `^feat` -> `<!-- 0 -->🚀 Features`, `^fix` -> `<!-- 1 -->🐛 Bug Fixes`, `^perf` -> `<!-- 3 -->⚡ Performance`, `^refactor` -> `<!-- 4 -->🚜 Refactor`, `^docs` -> `<!-- 5 -->📚 Documentation`.
  6. Maintenance et repli : `^(ci|test|build|chore|style)` -> `<!-- 8 -->🔧 Maintenance`, puis `.*` -> `<!-- 8 -->🔧 Maintenance`.
- **Format de chaque entrée (`body`)** :
  - Puce `- ` uniforme dans tout le document, y compris dans `### ❤️ New Contributors`.
  - Préfixe `[**breaking**] ` lorsque `commit.breaking` est vrai.
  - Scope en gras `**{{ commit.scope }}**: ` lorsque `commit.scope` est présent.
  - Première ligne nettoyée du message via `commit.message | split(pat="\n") | first | trim | upper_first`, après prétraitement `(?m)[ \t]*\(#\d+\)\r?$` pour éviter la duplication des numéros de PR.
  - Lien en fin de ligne : `([#N](https://github.com/Acrazie/mirage/pull/N))` lorsque `commit.remote.pr_number` est présent, sinon lien vers le commit `([`short_id`](https://github.com/Acrazie/mirage/commit/<id>))` construit avec `commit.id | truncate(length=7, end="")` (7 caractères hexadécimaux exacts, sans points de suspension).
  - Aucune mention `by @username` répétée sur les lignes de commit. La section `### ❤️ New Contributors` est conservée de manière conditionnelle lorsqu'au moins un premier contributeur existe, avec des puces `- ` et un lien PR conditionnel sur `contributor.pr_number`.
- **Titres de version et liens de pied de page (`body` et `footer`)** :
  - Pour une release taguée, `## [X.Y.Z] - YYYY-MM-DD` pointe vers `compare/<prev>...<version>` lorsqu'une version précédente existe, ou vers `releases/tag/<version>` pour la première release sans prédécesseur.
  - Pour les commits non tagués, `## [Unreleased]` n'utilise les crochets de lien que lorsqu'une version précédente existe (avec `[unreleased]: .../compare/<prev>...HEAD` en pied de page), et `## Unreleased` sans crochets lorsqu'aucun tag n'existe encore.
- **Confidentialité et API GitHub** : `[remote.github]` conserve `owner = "Acrazie"` et `repo = "mirage"` sans aucun `token` dans `cliff.toml`.
- **Documentation contributeur (`docs/05-contributing.md`)** : mise à jour courte en anglais de la section `Changelog` pour refléter l'enrichissement GitHub (liens PR et `New Contributors`, avec repli sur les liens de commit).
- **Modèle de PR** : `.github/pull_request_template.md` contient déjà tous les champs requis et reste inchangé.
- **Exclusions explicites** :
  - Aucune modification de `fluidise.toml`, `package.json`, `bun.lock`, `mirage/`, `harness/`, `.github/`, `.dagger/`, `scripts/`, `AGENTS.md` ou `README.md`.
  - Aucun nouveau tag Git et aucune publication distante (push, PR, release) sans autorisation distincte.

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie`.
- **Alignement avec `fluidise.toml`** : tous les types autorisés dans `fluidise.toml` (`feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`, `security`) sont pris en charge explicitement dans `cliff.toml`.
- **Contrat de confidentialité** : aucun `token` ni secret ne figure dans `cliff.toml` ou `CHANGELOG.md`.
- **Contrat documentaire** : `scripts/check-mirage-docs.mjs` valide `docs/05-contributing.md` et la nouvelle spec.
- **Cas d'échec matériels** :
  - Erreur de syntaxe TOML ou Tera dans `cliff.toml` lors de l'exécution de `bun run changelog`.
  - Mauvais ordre des `commit_parsers` (`^docs` avant `^docs\(spec\)`, `^feat`/`^fix` avant `Security` par `body`, `^feat` avant `Removed`/`Deprecated`, ou fusion `message` + `body` sur une seule règle `Security`).
  - Préfixes `<!-- N -->` visibles dans `CHANGELOG.md` si `striptags | trim` est omis, ou points de suspension `…` sur les hash courts si `end=""` est omis dans `truncate(length=7, end="")`.
  - Liens cassés ou malformés en mode hors ligne (`--offline`) ou sur la première release (`compare/..`, `[#](`, `/pull/`, `[1.0.0]` sans définition en pied de page, ou `[Unreleased]` sans lien lorsqu'aucun tag n'existe).
  - Échec silencieux de l'enrichissement GitHub en ligne (limite API ou faute dans `commit.remote.pr_number` / `github.contributors`) masqué par le repli sur les liens de commit.
  - Répétition résiduelle de `by @` sur les lignes de commit ou présence de commits `docs(spec)` dans `CHANGELOG.md`.

## Définition de fini

- **AC-01 (`cliff.toml` conforme et cas limites vérifiés en dépôt jetable)**. `cliff.toml` déclare `[remote.github]` (`owner = "Acrazie"`, `repo = "mirage"`, sans `token`), applique l'ordre d'affichage des 9 sections thématiques à emojis avec `striptags | trim`, applique l'ordre strict d'évaluation des `commit_parsers`, affiche `[**breaking**]` sur les breaking changes, affiche `**scope**:` quand le scope est présent, émet des liens commit sur 7 caractères hexadécimaux exacts via `truncate(length=7, end="")` sans `…`, nettoie `(?m)[ \t]*\(#\d+\)\r?$`, n'émet aucun `by @` par ligne, et gère les liens de pied de page dans les trois états (0 tag, 1 tag, 2 tags + unreleased). Vérification : exécution de `./node_modules/.bin/git-cliff --config cliff.toml --offline` sur un dépôt Git jetable couvrant tous les types de `fluidise.toml`, dont : `feat(api)!: break contract` -> `🚀 Features` avec `[**breaking**] **api**:`, `feat(ui): add panel (#123)` et un commit multiligne avec `(#124)` -> `🚀 Features` sans `(#123)`/`(#124)`, `fix: delete stale lock` -> `🐛 Bug Fixes` (pas `Removed`), `security: tighten parser` et un `fix:` avec `security` dans le corps -> `🔒 Security`, `perf:` -> `⚡ Performance`, `refactor:` -> `🚜 Refactor`, `docs(guide): update` -> `📚 Documentation`, `Revert "..."` multiligne sans fuite du corps et `feat: remove legacy flag` -> `🗑️ Removed`, `feat: deprecate old flow` -> `⚠️ Deprecated`, `ci:`, `test:`, `build:`, `chore:`, `style:` et un commit non conventionnel (`update readme wording`) -> `🔧 Maintenance`, ainsi que `docs(spec):`, `chore(release):`, `Merge pull request`, `Merge branch` et `Initial commit` ignorés ; testé sur 0 tag (`## Unreleased` sans crochets ni lien), 1 tag `v1.0.0` (`[1.0.0]: .../releases/tag/v1.0.0`) et 2 tags `v1.0.0`, `v1.1.0` + commit non tagué (`[1.1.0]: .../compare/v1.0.0...v1.1.0` et `[unreleased]: .../compare/v1.1.0...HEAD`). Cas négatifs : aucun `<!-- ` visible, aucun `…` dans les liens de commit, aucun `docs(spec)` ou `chore(release)` rendu, aucun `by @`, aucun `[#](` ni `/pull/`, aucun `compare/..`, aucun `[Unreleased]` orphelin à 0 tag, et aucun `token` dans `cliff.toml`.
- **AC-02 (`CHANGELOG.md` régénéré sur l'historique réel avec enrichissement GitHub)**. Précondition vérifiée à `8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4` : deux commits non ignorés (`ci(statechart)` et `ci(github)`) existent après le tag `v1.0.0`. `CHANGELOG.md` est régénéré par `bun run changelog` avec enrichissement GitHub actif (`GITHUB_TOKEN` ou `gh auth token` si disponible). Vérification : le fichier contient les nouvelles sections thématiques dans l'ordre attendu, des scopes en gras, le lien PR en ligne `([#2](https://github.com/Acrazie/mirage/pull/2))` sans duplication `(#2)`, au moins un lien de repli commit sur 7 caractères hexadécimaux exacts (``([`[0-9a-f]{7}`](https://github.com/Acrazie/mirage/commit/...))``), la section `### ❤️ New Contributors` avec `- @Acrazie made their first contribution in [#1](https://github.com/Acrazie/mirage/pull/1)`, ainsi que `[1.0.0]: https://github.com/Acrazie/mirage/releases/tag/v1.0.0` et `[unreleased]: https://github.com/Acrazie/mirage/compare/v1.0.0...HEAD`. Si l'enrichissement GitHub échoue (absence de PR `#2` ou de `New Contributors`), `AC-02` échoue explicitement au lieu de passer via le repli. Cas négatifs : aucun commit `docs(spec)`, `chore(release)`, `Merge pull request`, `Merge branch` ou `Initial commit` n'apparaît ; aucune occurrence de `by @` sur les entrées de commit ; aucune puce `* ` ; aucun préfixe `<!-- ` visible.
- **AC-03 (Documentation et vérifications du dépôt)**. `docs/05-contributing.md` décrit exactement le comportement de `cliff.toml` en anglais (enrichissement GitHub pour les liens PR et `New Contributors`, repli sur les liens de commit). `bun run check:docs` et `bun run check` retournent `0`, ainsi que `dagger check` si Docker/Dagger est disponible (sinon marqué `PENDING` dans la PR).
- **AC-04 (Exclusions préservées)**. Seuls `cliff.toml`, `CHANGELOG.md`, `docs/05-contributing.md` et `docs/specs/2026/12/2026-12-21-changelog-config-redesign.md` sont modifiés ou ajoutés. Vérification : `git status --short` et `git diff --name-only 8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4` ne listent aucun autre fichier, et `git tag -l` reste inchangé (`v1.0.0` uniquement).

## État de la revue

Revue indépendante requise et complète sur le lot `lot-changelog-redesign-02` (8/8 entrées lues : liste d'entrées, corps de spec et 6 sources de contrat épinglées à `8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4`). Verdict : prêt pour approbation (0 observation critique, 0 élevée, 0 moyenne, 1 mineure non bloquante).

Observation mineure non bloquante : le commentaire de pied de page `<!-- generated by git-cliff -->` est conservé dans `footer` ; le contrôle négatif sur `<!-- ` dans `AC-01` et `AC-02` vise exclusivement les préfixes d'ordonnancement `<!-- [0-9]+ -->` dans les titres de section.

Manifeste SHA-256 (`a08f55c123f1c9ef8bf28d829dff4497e9711f006dd0f9e1400653144bdbe6a4`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-21-changelog-config-redesign.md ee9b47dfcd534d20547dab100e26250ac89527dcb67f8701a9134bf066a888cf
cliff.toml 8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4 f133ffd14f066234c1f7a544081fa88e3d3f02e9a1b8e337e0170ba6dd59b26c
CHANGELOG.md 8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4 c40c7ce52af74d284f45f18418b915db109df51234005948f18fd72740177cf4
docs/05-contributing.md 8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4 48bf4577ad8bf7ac429aafaf2449987e6a5a6b73d27f9f94462f3660c81733e0
fluidise.toml 8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4 ffaf0ec8f219760ee2316f2cba6e26a0fda8dd8c5aff8f590c1205008590e810
package.json 8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4 e9eb1c222bfe79c5d6aa8925cd6646cc98ae3669984e29cc672bc310d643d057
.github/pull_request_template.md 8d05d0d0e3160701ffd740f2cc45a6ec444cc9d4 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
~~~
