# Amélioration du workflow PR (GitHub et outillage local)

## Problème

Un audit en lecture seule du dépôt `Acrazie/mirage` (révision `35e20f42aae317f03c36277c9e70a49275a98227`) a mis en évidence plusieurs défauts dans le flux PR :

1. `.github/workflows/labels.yml` échoue systématiquement en `startup_failure` (runs `52162732894` sur PR #52 et `52167805647` sur PR #53) car GitHub restreint `pull_request_target` par défaut sur les dépôts publics. Résultat : aucun label automatique et aucune auto-assignation sur les PRs.
2. `.github/workflows/labels.yml` n’a pas de bloc `concurrency`, limite `assign-pr` au seul auteur `Acrazie`, et ne vérifie pas la conformité Conventional Commits des titres de PR (`fluidise.toml`), alors que `merge_commit_message` utilise `PR_TITLE` et que `cliff.toml` génère le changelog à partir des commits.
3. `.github/labeler.yml` ne couvre pas les fichiers de configuration racine (`package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.json`, `cliff.toml`, `fluidise.toml`, `.node-version`) ni `tests/**`.
4. Côté GitHub live : `allow_auto_merge` est à `true` et le label `automerge` existe toujours (en contradiction avec la politique zéro auto-merge de Mirage 2.0.0), le label `security` référencé par `.github/renovate.json` n’existe pas, les descriptions des labels `mirage` et `harness` datent de v1, et le ruleset `Protect main` (`id: 29859203`) a `strict_required_status_checks_policy: false`, `required_review_thread_resolution: false` et `allowed_merge_methods: ["merge", "squash", "rebase"]`.
5. Côté local et docs : `.github/pull_request_template.md` omet `Manifest SHA-256` (présent dans `mirage/references/pull-request-template.md`), `docs/08-contributing.md` documente un hook `pre-commit` inexistant au lieu de `pre-push` et omet `bun run hooks:install`, `CONTRIBUTING.md` omet les répertoires de manifests racines, `core.hooksPath` n’est pas configuré dans le worktree, et il n’existe pas de commande locale pré-PR vérifiant les sujets de commits contre `fluidise.toml`.

## Décision

### 1. Changements dans le dépôt (branche `feat/pr-workflow-improvements`)

- **`.github/workflows/labels.yml` :**
  - Migrer le déclencheur PR de `pull_request_target` vers `pull_request` avec `types: [opened, synchronize, reopened, edited]`.
  - Conserver `issues: types: [opened]`, `permissions: {}` au niveau workflow, `ubuntu-24.04`, `timeout-minutes: 5`, aucune étape `run:` ni `actions/checkout`, et les actions épinglées par SHA (`actions/labeler@bf12e9b00b37c5c0ca2b87b79b2daf7891dbda13`, `actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3`).
  - Ajouter un bloc `concurrency` (`cancel-in-progress: true`) scopé par événement et numéro de PR/issue.
  - Restreindre les jobs `label` et `assign-pr` aux PRs non-fork (`github.event.pull_request.head.repo.full_name == github.repository`) afin d’éviter des erreurs 403 sur les PRs de forks (où `GITHUB_TOKEN` est lecture seule).
  - Simplifier `assign-pr` pour assigner `Acrazie` à l’ouverture de toute PR interne sans assigné existant.
  - Ajouter le job `pr-title` (`if: github.event_name == 'pull_request'`, `permissions: {}`, `actions/github-script` épinglé) validant `context.payload.pull_request.title` contre les règles de `fluidise.toml` (`allowed-types`, `max-title-length: 72`, `ignore-merges: true`, `ignore-reverts: true`).
- **`.github/labeler.yml` :** ajouter `package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.json`, `cliff.toml`, `fluidise.toml`, `.node-version` et `tests/**` sous le label `ci`.
- **`scripts/check-github-yaml.mjs` et `scripts/dx-checks.test.mjs` :** mettre à jour la validation statique de `labels.yml` (interdire `pull_request_target`, exiger `pull_request` avec `edited`, `concurrency`, les 4 jobs `assign-issue,assign-pr,label,pr-title`, le garde-fou non-fork sur `label`/`assign-pr`, `permissions: {}` sur `pr-title`, et la parité exacte des types autorisés et longueur max avec `fluidise.toml`). Ajouter des tests unitaires pour le script `pr-title` et la validation de titres contre `fluidise.toml`.
- **`.github/pull_request_template.md` :** ajouter `· Manifest SHA-256:` sur la ligne `Spec:` pour l’aligner sur `mirage/references/pull-request-template.md`.
- **`scripts/check-pr-ready.mjs` + `package.json` (`check:pr`) :** ajouter un outil Node 26 ESM zéro-dépendance exportant les fonctions de parsing/validation `fluidise.toml` (testables sans `git` dans `scripts/dx-checks.test.mjs`) et fournissant en CLI une vérification pré-PR (validation des sujets de commits depuis `--base`, option `--spec <path>` affichant les hashes de spec via `mirage/scripts/spec-integrity.mjs`, et contrôle de parité des manifests via `scripts/validate-plugins.mjs`).
- **Documentation et hooks locaux :** corriger `docs/08-contributing.md` (`pre-push`, `bun run hooks:install`, `bun run check:pr`, suppression des mentions obsolètes de migration v2, mise à jour de la description de `labels.yml`) et `CONTRIBUTING.md` (ajout de `.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`, `schemas/`). Activer `bun run hooks:install` localement.

### 2. Mutations GitHub live sur `Acrazie/mirage`

Exécutées via `gh api` / `gh label` uniquement après approbation explicite et autorisation :

- Désactiver `allow_auto_merge` (`false`) dans les paramètres du dépôt.
- Supprimer le label `automerge`, créer le label `security` (`#b60205`, `"Security advisory or vulnerability fix"`), et mettre à jour les descriptions des labels `mirage` (`"Changes to Mirage plugin skills, procedures, references, or scripts"`) et `harness` (`"Changes to root marketplace manifests or schemas"`).
- Mettre à jour le ruleset `Protect main` (`id: 29859203`) : `strict_required_status_checks_policy: true`, `required_review_thread_resolution: true`, `allowed_merge_methods: ["merge"]` (en conservant `required_approving_review_count: 0`, `bypass_actors` Admin, et `validate` requis).

## Critères d’acceptation

- **AC-01.** `.github/workflows/labels.yml` utilise `on.pull_request` (`opened`, `synchronize`, `reopened`, `edited`), un bloc `concurrency`, les 4 jobs `label`, `assign-pr`, `assign-issue`, `pr-title` avec actions épinglées par SHA, `permissions: {}` au niveau workflow et sur `pr-title`, et le garde-fou non-fork sur `label` et `assign-pr`.
- **AC-02.** `.github/labeler.yml` couvre `package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.json`, `cliff.toml`, `fluidise.toml`, `.node-version` et `tests/**` sous `ci` sans réintroduire `mirage-v2/**`.
- **AC-03.** `scripts/check-github-yaml.mjs` échoue si `labels.yml` utilise `pull_request_target`, omet `concurrency` ou le garde-fou non-fork, ou si `pr-title` diverge de `fluidise.toml` (`allowed-types`, `max-title-length`). `scripts/dx-checks.test.mjs` couvre ces rejets et les cas valides/invalides de `pr-title` sans dépendre de `git`.
- **AC-04.** `.github/pull_request_template.md` inclut `Body SHA-256` et `Manifest SHA-256` sur la ligne `Spec:`.
- **AC-05.** `scripts/check-pr-ready.mjs` (`bun run check:pr`) valide les sujets de commits contre `fluidise.toml`, rejette un titre invalide ou dépassant 72 caractères avec code de sortie non nul, et passe sur la branche courante.
- **AC-06.** `docs/08-contributing.md` documente `commit-msg` et `pre-push`, `bun run hooks:install`, `bun run check:pr`, et la configuration `labels.yml` mise à jour ; `CONTRIBUTING.md` liste tous les dossiers source d’`AGENTS.md` ; `git config --get core.hooksPath` vaut `.githooks` dans le worktree local.
- **AC-07.** Sur GitHub (`Acrazie/mirage`), `allow_auto_merge` vaut `false`.
- **AC-08.** Sur GitHub (`Acrazie/mirage`), le label `automerge` est supprimé, `security` existe (`#b60205`), et `mirage` / `harness` ont les descriptions v2.
- **AC-09.** Sur GitHub (`Acrazie/mirage`), le ruleset `Protect main` (`29859203`) a `strict_required_status_checks_policy: true`, `required_review_thread_resolution: true` et `allowed_merge_methods: ["merge"]`.
- **AC-10.** `bun run check`, `bun check --no-script` et `dagger check` passent sans erreur sur la révision finale.

## Exclusions et rollback

- **Exclusions :** aucune modification du package `mirage/` ni de sa version (`2.1.0`), aucun 3e workflow GitHub, aucune politique d’autorisation `pull_request_target` sur GitHub, aucun changement de `ci.yml`.
- **Rollback :**
  - Dépôt : revert du commit de merge de la PR.
  - GitHub : réactiver `allow_auto_merge`, recréer le label `automerge` / supprimer `security`, et rétablir les 3 champs du ruleset `29859203` via `gh api`.
  - Local : `git config --unset core.hooksPath`.

## Risques

| Risque | Atténuation |
| --- | --- |
| Les PRs issues de forks ne sont pas auto-labellisées ni auto-assignées avec `pull_request` | Choix explicite de sécurité (évite `pull_request_target` sur dépôt public) ; le garde-fou non-fork empêche les échecs 403 tandis que `pr-title` continue de tourner sur tous les forks. |
| Désynchronisation entre `fluidise.toml` et la regex du job `pr-title` dans `labels.yml` | `scripts/check-github-yaml.mjs` et `scripts/dx-checks.test.mjs` vérifient la parité exacte des types autorisés et de `max-title-length`. |
| `strict_required_status_checks_policy: true` exige de mettre à jour une branche PR en retard sur `main` | `allow_update_branch: true` est déjà actif dans GitHub (bouton 1-clic) et garantit que `validate` teste bien le merge effectif. |
| `scripts/dx-checks.test.mjs` ne doit pas appeler `git` (contraint par Dagger `repoChecks`) | Les fonctions pures de `scripts/check-pr-ready.mjs` sont testées directement sans invoquer `git`. |

## État de la revue

**Ready for approval (0 blockers)** — revue indépendante `Reviewer` (`lot-pr-workflow-2026-12-27-01`, 11/11 entrées `READ_FULL`, 0 bloquant, 6 recommandations non bloquantes à appliquer lors de l’implémentation). L’approbation humaine et l’autorisation d’implémentation sont en attente.

Le corps comprend tous les octets précédant le titre `## État de la revue`. Le manifeste comprend les lignes UTF-8 ci-dessous, saut de ligne final inclus.

~~~text
docs/specs/2026/12/2026-12-27-pr-workflow-improvements.md body 9f6db7a82baf84dc43a2b39970ab878c6c84e179da8754be56ebdfefbcc4b8b3
.github/workflows/labels.yml 35e20f42aae317f03c36277c9e70a49275a98227 e67c0eeb80e635d9e0c6422a679be0aa5e0163c40f91e6083f5312f2768fabdb
.github/labeler.yml 35e20f42aae317f03c36277c9e70a49275a98227 1de2069e0569ea48916e4a76ce3e8998117c622571f9f2344317defce1db18cc
.github/pull_request_template.md 35e20f42aae317f03c36277c9e70a49275a98227 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
fluidise.toml 35e20f42aae317f03c36277c9e70a49275a98227 ffaf0ec8f219760ee2316f2cba6e26a0fda8dd8c5aff8f590c1205008590e810
package.json 35e20f42aae317f03c36277c9e70a49275a98227 511c5e1dda15028a88838ecfa968711e546c0a795cc57aff01cc6407a1a69284
scripts/check-github-yaml.mjs 35e20f42aae317f03c36277c9e70a49275a98227 a9476eb9bf0867d9ce288e9002f7d6e02f694528ee0223814a30395e66dbe4cf
scripts/dx-checks.test.mjs 35e20f42aae317f03c36277c9e70a49275a98227 5200ca729f37f8ba8bdf53faf3d940f42a1150edc0eef906c4b88d8328f4d7cb
docs/08-contributing.md 35e20f42aae317f03c36277c9e70a49275a98227 d48170a117ae49ea36425600cfa969c072647e107f6e83e5f9350a0adeee8050
CONTRIBUTING.md 35e20f42aae317f03c36277c9e70a49275a98227 be2feb0fac03c64561d47f0a56ee130428eae7090eec800b22f382073472ce2e
scripts/check-pr-ready.mjs 35e20f42aae317f03c36277c9e70a49275a98227 absent
~~~

- Body SHA-256: `9f6db7a82baf84dc43a2b39970ab878c6c84e179da8754be56ebdfefbcc4b8b3`
- Manifest SHA-256: `07b539512eb1f1ad71067773254e05355028a2a85186c17d6de17ae71d90230f`
