# Automatisation et DX GitHub sur Acrazie/mirage

## Problème et résultat attendu

Le dépôt `Acrazie/mirage` dispose déjà d'une protection de `main` par ruleset (`Protect main` exigeant le check `validate`), de `delete_branch_on_merge: true`, de `allow_auto_merge: true` et de `CODEOWNERS` (`* @Acrazie`). En revanche, quatre automatisations manquent encore : les PRs et issues ne sont pas assignées automatiquement, les PRs ne reçoivent pas de labels selon les zones modifiées, aucun workflow ne déclenche ni n'annule l'auto-merge sur label explicite, aucune configuration Renovate ne suit les dépendances ni les actions GitHub pinnées par SHA, et quatre anciennes branches déjà fusionnées avant la PR #5 restent présentes sur `origin`.

Le résultat attendu comporte deux volets soumis à approbation explicite avant exécution :

1. Appliquer un lot borné d'actions distantes sur `github.com` pour `Acrazie/mirage` : créer les labels manquants utilisés par les workflows et Renovate (`automerge`, `mirage`, `harness`, `ci`, `dependencies`), puis supprimer les quatre anciennes branches distantes déjà fusionnées (`codex/mirage`, `codex/mirage-mach-logo`, `codex/native-plugin-install`, `docs/presentation-mirage`).
2. Ajouter les fichiers de configuration et workflows dans `.github/` :
   - `.github/labeler.yml` pour classer les PRs par zone du dépôt.
   - `.github/workflows/triage.yml` pour labelliser les PRs via `actions/labeler` et auto-assigner `Acrazie` sur ses propres PRs et sur les nouvelles issues.
   - `.github/workflows/automerge.yml` pour activer l'auto-merge (ou fusionner en `MERGE` si la PR est déjà en état `CLEAN`) sur les PRs non-draft d'`Acrazie` portant le label `automerge`, et désactiver l'auto-merge natif lorsque le label `automerge` est retiré.
   - `.github/renovate.json` pour suivre les GitHub Actions pinnées par SHA, les manifests Bun/npm (`package.json`, `mirage/skills/mirage-mode/scripts/package.json`, `.dagger/package.json`) et la version Dagger synchronisée entre `dagger.json` et `.github/workflows/ci.yml`, avec auto-merge en `merge-commit` sur les mises à jour sûres une fois `validate` vert.

## Décisions et exclusions

- **Stratégie de merge conservée** : `allow_merge_commit: true`, `allow_squash_merge: false`, `allow_rebase_merge: false`. `automerge.yml` utilise `mergeMethod: MERGE` et `.github/renovate.json` fixe `automergeStrategy: "merge-commit"`.
- **Réglage `allow_auto_merge` déjà actif** : vérifié à `true` via `gh api repos/Acrazie/mirage`. Aucune écriture distante sur les réglages généraux du dépôt n'est nécessaire.
- **Modèle de PR inchangé** : conformément à la décision vérifiable dans `docs/specs/2026/12/2026-12-18-setup-github-repo.md`, `.github/pull_request_template.md` reste intact.
- **Langue des fichiers publics du dépôt** : tous les nouveaux fichiers sous `.github/` (workflows, commentaires minimaux d'identification de version sur les SHA d'actions, descriptions de labels) sont en anglais, comme `.github/workflows/ci.yml` et `.github/ISSUE_TEMPLATE/*.yml`.
- **Pas de `.github/release.yml`** : `cliff.toml` et `CHANGELOG.md` (`git-cliff`) restent la source unique pour les notes de release.
- **Pas de Dependabot** : décision antérieure maintenue. Renovate remplace Dependabot.
- **Mode d'exécution de Renovate** : `.github/renovate.json` est conçu pour la GitHub App Mend Renovate (`https://github.com/apps/renovate`), sans workflow self-hosted. L'installation de la GitHub App sur `Acrazie/mirage` reste une action manuelle du mainteneur dans le navigateur après fusion.
- **Choix des actions pinnées par SHA** :
  - `actions/labeler@bf12e9b00b37c5c0ca2b87b79b2daf7891dbda13 # v7.0.0`
  - `actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3 # v9.0.0`
- **Labels gérés** : `documentation` existe déjà sur le dépôt et est réutilisé dans `.github/labeler.yml`. Cinq nouveaux labels sont créés par R1 : `automerge`, `mirage`, `harness`, `ci` et `dependencies`.
- **Mapping `.github/labeler.yml` (format `actions/labeler` v5+ / v7)** :
  - `mirage` : `mirage/**`
  - `harness` : `harness/**`, `.claude-plugin/**`, `.cursor-plugin/**`, `.agents/**`, `schemas/**`
  - `ci` : `.github/**`, `.dagger/**`, `.githooks/**`, `dagger.json`, `scripts/**`
  - `documentation` : `docs/**`, `*.md`
- **Périmètre de `triage.yml`** :
  - Déclencheurs : `pull_request_target` (`types: [opened, synchronize, reopened]`) et `issues` (`types: [opened]`).
  - Permissions globales : `permissions: {}`.
  - Timeout : `timeout-minutes: 5` sur chaque job.
  - Job `label` : conditionné par `if: github.event_name == 'pull_request_target'`, `permissions: { contents: read, pull-requests: write }`, appelle `actions/labeler` avec `sync-labels: false` et `dot: true` (couvre les sous-dossiers cachés comme `mirage/.cursor-plugin/plugin.json` et ne retire jamais un label posé manuellement comme `automerge` ou `bug`).
  - Job `assign-pr` : exécuté uniquement si `github.event_name == 'pull_request_target' && github.event.action == 'opened' && github.event.pull_request.user.login == 'Acrazie' && github.event.pull_request.author_association == 'OWNER'`, `permissions: { pull-requests: write }`, ajoute `Acrazie` via `github.rest.issues.addAssignees` si la PR n'a aucun assignee.
  - Job `assign-issue` : exécuté uniquement si `github.event_name == 'issues'`, `permissions: { issues: write }`, ajoute `Acrazie` via `github.rest.issues.addAssignees` si l'issue n'a aucun assignee.
- **Périmètre de `automerge.yml`** :
  - Déclencheur : `pull_request_target` (`types: [opened, reopened, labeled, unlabeled, ready_for_review]`).
  - Permissions globales : `permissions: {}`.
  - Concurrence par PR : `concurrency: { group: "${{ github.workflow }}-${{ github.event.pull_request.number }}", cancel-in-progress: false }` pour sérialiser les événements simultanés (par exemple `opened` + `labeled` lors d'un `gh pr create --label automerge`, ou `labeled` suivi de `unlabeled`).
  - Timeout : `timeout-minutes: 5` sur chaque job.
  - Job `enable-automerge` : exécuté uniquement si `github.event.action != 'unlabeled' && github.event.pull_request.draft == false && (github.event.action != 'labeled' || github.event.label.name == 'automerge') && contains(github.event.pull_request.labels.*.name, 'automerge') && github.event.pull_request.user.login == 'Acrazie' && github.event.pull_request.author_association == 'OWNER'`. Permissions : `contents: write`, `pull-requests: write`. Comportement idempotent et protégé contre les courses TOCTOU : interroge l'état courant de la PR par GraphQL (`id`, `isDraft`, `labels(first: 100) { nodes { name } }`, `autoMergeRequest { enabledAt }`, `mergeStateStatus`, `headRefOid`, `merged`, `state`). Si `merged` est vrai, `state !== 'OPEN'`, `isDraft` est vrai, le label `automerge` n'est plus présent ou `autoMergeRequest` est déjà actif, termine sans erreur. Si `mergeStateStatus === 'CLEAN'`, appelle directement `mergePullRequest(input: { pullRequestId, mergeMethod: MERGE, expectedHeadOid })`. Sinon appelle `enablePullRequestAutoMerge(input: { pullRequestId, mergeMethod: MERGE })` ; en cas d'échec de cette mutation, réexécute la requête d'état complète : termine sans erreur si la PR est désormais mergée, fermée, draft, sans label `automerge` ou déjà en `autoMergeRequest`, appelle `mergePullRequest` (avec `expectedHeadOid`) uniquement si `mergeStateStatus === 'CLEAN'`, sinon propage l'erreur.
  - Job `disable-automerge` : exécuté uniquement si `github.event.action == 'unlabeled' && github.event.label.name == 'automerge' && github.event.pull_request.user.login == 'Acrazie' && github.event.pull_request.author_association == 'OWNER'`. Permissions : `contents: write`, `pull-requests: write`. Comportement idempotent : interroge la PR par GraphQL (`id`, `autoMergeRequest { enabledAt }`, `merged`, `state`). Si `merged` est vrai, `state !== 'OPEN'` ou `autoMergeRequest` est absent, termine sans erreur. Sinon appelle `disablePullRequestAutoMerge(input: { pullRequestId })`.
- **Périmètre de `.github/renovate.json`** :
  - `$schema`: `https://docs.renovatebot.com/renovate-schema.json`
  - `extends`: `["config:recommended", "helpers:pinGitHubActionDigests"]`
  - `dependencyDashboard: true`
  - `labels: ["dependencies"]`
  - `assignees: ["Acrazie"]`
  - `platformAutomerge: true`
  - `automergeStrategy: "merge-commit"`
  - `packageRules` :
    - `github-actions` (`matchManagers: ["github-actions"]`, `matchUpdateTypes: ["minor", "patch", "pin", "pinDigest", "digest"]`) : `groupName: "github-actions"`, `automerge: true`.
    - Dépendances npm/Bun (`matchManagers: ["npm"]`, `matchUpdateTypes: ["minor", "patch"]`) : `groupName: "npm-bun-dependencies"`, `automerge: true`. Les mises à jour majeures restent manuelles.
    - Dagger regroupement (`matchPackageNames: ["dagger/dagger"]`) : `groupName: "dagger"` pour tous les types de mise à jour afin que `dagger.json` et `.github/workflows/ci.yml` restent toujours groupés.
    - Dagger auto-merge (`matchPackageNames: ["dagger/dagger"]`, `matchUpdateTypes: ["patch"]`) : `automerge: true` uniquement sur `patch` (les versions `0.x` peuvent introduire des ruptures sur `minor`).
  - `customManagers` : deux entrées `customType: "regex"` utilisant `managerFilePatterns` (champ courant du schéma Renovate), `datasourceTemplate: "github-releases"`, `depNameTemplate: "dagger/dagger"`, `extractVersionTemplate: "^(?<version>v\\d+\\.\\d+\\.\\d+)$"` :
    - `managerFilePatterns: ["/^dagger\\.json$/"]`, `matchStrings: ["\"engineVersion\"\\s*:\\s*\"(?<currentValue>v\\d+\\.\\d+\\.\\d+)\""]`.
    - `managerFilePatterns: ["/^\\.github/workflows/ci\\.yml$/"]`, `matchStrings: ["uses:\\s*dagger/dagger-for-github@[0-9a-f]{40}[^\\n]*\\n\\s*with:\\s*\\n\\s*version:\\s*\"(?<currentValue>v\\d+\\.\\d+\\.\\d+)\""]` (ancré à `dagger/dagger-for-github@` pour ne jamais correspondre à une autre action ayant un paramètre `version:`).
- **Hors périmètre** : modification de `.github/workflows/ci.yml`, modification du ruleset `Protect main`, modification de `.github/CODEOWNERS`, installation manuelle de la GitHub App Mend Renovate, et opérations Git de push ou d'ouverture de PR (soumises à leur propre autorisation).

## Lot d'actions distantes sur github.com

Cible unique : dépôt `Acrazie/mirage` sur `github.com`, compte authentifié `Acrazie` (rôle `admin`), prérequis `gh` authentifié avec scope `repo`. Les actions R1 et R2 sont indépendantes. Avant chacune, relire ses préconditions sur `github.com` ; si une précondition a dérivé (par exemple un nouveau commit poussé sur une des quatre branches de R2), stopper uniquement l'entrée concernée et rapporter séparément les actions appliquées-vérifiées, échouées et non tentées.

| ID | Opération | État actuel observé (précondition) | État cible | Conséquences et réversibilité | Vérification |
| --- | --- | --- | --- | --- | --- |
| R1 | `gh label create` sur `Acrazie/mirage` pour 5 labels (`automerge`, `mirage`, `harness`, `ci`, `dependencies`) | Absents de `gh label list --limit 100` (seuls les 10 labels par défaut existent, dont `documentation`) | Les 5 labels existent avec nom, description en anglais et couleur explicite | Permet le classement par `labeler`, Renovate et le déclenchement de `automerge.yml`. Réversible via `gh label delete`. | `gh label list --limit 100 --json name` contient les 5 labels |
| R2 | Suppression de 4 refs distantes via `gh api --method DELETE repos/Acrazie/mirage/git/refs/heads/<branch>` | `codex/mirage` (`ef8215171ffb46bd78a79e232912bbc65591f1b7`, PR #1 MERGED), `codex/mirage-mach-logo` (`6ec93403a768078bd8dcedb61d5d2264ecc99403`, PR #4 MERGED), `codex/native-plugin-install` (`bf9de036dd4d97cafc9344cbd3c703ca5a98bea8`, PR #2 MERGED par squash), `docs/presentation-mirage` (`0aac81037b872371843370e25a9d0a0395694875`, PR #3 MERGED) | Les 4 branches distantes n'existent plus sur `origin` ; `main` reste intacte | Nettoie les branches mergées avant PR #5. Irréversible en un clic mais les commits restent accessibles dans les PRs #1 à #4. | `gh api --paginate repos/Acrazie/mirage/branches --jq '.[].name'` ne contient plus ces 4 noms |

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie` (`* @Acrazie` dans `.github/CODEOWNERS`).
- **Invariant de sécurité `pull_request_target`** : ni `.github/workflows/triage.yml` ni `.github/workflows/automerge.yml` n'exécute `actions/checkout` sur le commit head de la PR, ni n'évalue aucun fichier, titre, corps ou script provenant de la PR. Les deux workflows déclarent `permissions: {}` au niveau racine et accordent les permissions minimales par job.
- **Invariant d'autorisation `automerge.yml`** : `enable-automerge` ne peut se déclencher que lorsque `action != 'unlabeled'`, `draft == false`, `(action != 'labeled' || label.name == 'automerge')`, label `automerge` présent, `user.login == 'Acrazie'` et `author_association == 'OWNER'`. `disable-automerge` ne peut se déclencher que sur `action == 'unlabeled'`, `label.name == 'automerge'`, `user.login == 'Acrazie'` et `author_association == 'OWNER'`. Une PR ouverte par un contributeur externe ne peut jamais déclencher `automerge.yml`.
- **Invariant de contrat CI existant** : `.github/workflows/ci.yml` reste inchangé ; `scripts/check-github-yaml.mjs` continue de valider tous les YAML sous `.github/` ; `actionlint .github/workflows/*.yml` dans `dagger check` passe sans avertissement ni erreur.
- **Invariant de stratégie de merge** : `allow_merge_commit: true` uniquement sur le dépôt, `MERGE` dans `automerge.yml`, `"merge-commit"` dans `.github/renovate.json`.
- **Cas d'échec matériels et limites acceptées** :
  - **Suppression du run `ci.yml` sur `push` vers `main` lors d'un merge via `GITHUB_TOKEN`** : GitHub Actions ne déclenche pas de workflow aval sur les commits créés par `GITHUB_TOKEN`. Lorsque `automerge.yml` fusionne ou active l'auto-merge avec `GITHUB_TOKEN`, le merge commit sur `main` ne déclenche pas `ci.yml` (`on: push: branches: [main]`). Comme `Protect main` a `strict_required_status_checks_policy: false`, une branche en retard sur `main` peut fusionner sans run post-merge sur `main`. Compromis explicitement accepté pour éviter un PAT ou une GitHub App dédiée ; pour forcer une CI post-merge sur `main`, le mainteneur peut fusionner manuellement ou utiliser `workflow_dispatch`.
  - **PR déjà verte au moment de l'ajout du label `automerge`** : la branche directe `mergeStateStatus === 'CLEAN'` (et le fallback conditionné par une relecture `CLEAN`) avec `expectedHeadOid` évite l'échec GraphQL tout en empêchant de fusionner un autre commit poussé entre-temps.
  - **Concurrence ou push sur une branche de R2 avant suppression** : vérifier que le SHA exact de chaque branche de R2 correspond encore à la précondition du tableau avant `DELETE`. Si le SHA a changé, sauter cette branche.
  - **Workflows non exécutés sur la branche de PR avant fusion** : sur GitHub, les workflows déclenchés par `pull_request_target` et `.github/labeler.yml` s'exécutent depuis la branche par défaut (`main`). Leur exécution réelle sur GitHub ne sera observable qu'après fusion sur `main` (et après installation de la GitHub App Mend Renovate pour `.github/renovate.json`).
  - **Divergence de lockfiles avec Renovate** : `dagger check` exécute `bun install --frozen-lockfile` à la racine et dans `mirage/skills/mirage-mode/scripts/`. Si Renovate ne met pas à jour `bun.lock` correctement lors d'une future PR, le check obligatoire `validate` bloquera le merge automatiquement.

## Définition de fini

- **AC-01 (Configuration `.github/labeler.yml`)**. `.github/labeler.yml` existe, respecte la syntaxe `actions/labeler` v5+ (`changed-files` + `any-glob-to-any-file`) et mappe exactement les quatre labels `mirage`, `harness`, `ci` (incluant `.githooks/**`) et `documentation` aux zones du dépôt définies ci-dessus. Cas négatif : aucun label inexistant sur `Acrazie/mirage` n'est référencé après exécution de R1. Vérification : lecture du fichier, parsing YAML via `node scripts/check-github-yaml.mjs` et comparaison des clés avec `gh label list --limit 100 --json name`.
- **AC-02 (Workflow `.github/workflows/triage.yml`)**. Le workflow déclare `permissions: {}` au sommet, `timeout-minutes: 5` sur chaque job, n'effectue aucun `actions/checkout`, utilise les SHA pinnés exacts de `actions/labeler` (`bf12e9b00b37c5c0ca2b87b79b2daf7891dbda13`) et `actions/github-script` (`3a2844b7e9c422d3c10d287c895573f7108da1b3`), lance `label` (`if: github.event_name == 'pull_request_target'`, permissions exactes `contents: read` et `pull-requests: write`, `sync-labels: false`, `dot: true`), `assign-pr` (filtré sur `pull_request_target`, `opened`, `user.login == 'Acrazie'` et `author_association == 'OWNER'`, permissions exactes `pull-requests: write`) et `assign-issue` (filtré sur `issues`, permissions exactes `issues: write`). Cas négatifs : un événement `issues` ne déclenche pas `label` ; une PR d'un autre auteur ne satisfait pas `assign-pr` ; une PR ou issue déjà assignée n'appelle pas `addAssignees`. Vérification : inspection du YAML, `dagger check` (`lintWorkflows` via `actionlint`), et exécution en Node (`AsyncFunction`) des scripts `with.script` extraits de `triage.yml` face à un client `github` simulé couvrant les cas positifs et négatifs.
- **AC-03 (Workflow `.github/workflows/automerge.yml`)**. Le workflow déclare `permissions: {}` au sommet, un bloc `concurrency` par PR (`cancel-in-progress: false`), `timeout-minutes: 5` sur chaque job, n'effectue aucun `actions/checkout`, utilise le SHA pinné exact de `actions/github-script` (`3a2844b7e9c422d3c10d287c895573f7108da1b3`), accorde uniquement `contents: write` et `pull-requests: write` à chaque job, et définit :
  - `enable-automerge` (filtré sur `action != 'unlabeled'`, `draft == false`, `(action != 'labeled' || label.name == 'automerge')`, label `automerge`, `user.login == 'Acrazie'` et `author_association == 'OWNER'`), utilisant `MERGE`, vérifiant l'état courant (`isDraft`, `labels`, `merged`, `state`, `autoMergeRequest`) avant toute mutation, branchant directement sur `mergeStateStatus === 'CLEAN'` avec `expectedHeadOid`, et gérant en cas d'échec de `enablePullRequestAutoMerge` une réinterrogation complète (no-op idempotent si mergée/fermée/draft/sans label/`autoMergeRequest`, `mergePullRequest` avec `expectedHeadOid` uniquement si `CLEAN`, sinon propagation).
  - `disable-automerge` (filtré sur `action == 'unlabeled'`, `label.name == 'automerge'`, `user.login == 'Acrazie'` et `author_association == 'OWNER'`), appelant `disablePullRequestAutoMerge` uniquement si `autoMergeRequest` est actif sur une PR ouverte.
  Cas négatifs : une PR draft, l'ajout ou le retrait d'un autre label que `automerge`, ou une PR d'un contributeur externe ne satisfont pas les conditions des jobs. Vérification : inspection du YAML, `dagger check` (`lintWorkflows` via `actionlint`), et exécution en Node (`AsyncFunction`) des scripts `with.script` extraits de `automerge.yml` face à un client `github.graphql` simulé couvrant toutes les branches (`merged`/`state !== 'OPEN'`/`isDraft`/label `automerge` retiré/`autoMergeRequest`, `CLEAN` avec `expectedHeadOid`, `enablePullRequestAutoMerge` nominal, échec + relecture no-op idempotent, échec + relecture `CLEAN`, échec + relecture non-`CLEAN` qui propage l'erreur, `disablePullRequestAutoMerge` présent et absent).
- **AC-04 (Configuration `.github/renovate.json`)**. Le fichier est un JSON valide conforme au schéma officiel Renovate (`renovate-schema.json`), déclarant `$schema`, `extends` (`config:recommended` et `helpers:pinGitHubActionDigests`), `labels: ["dependencies"]`, `assignees: ["Acrazie"]`, `platformAutomerge: true`, `automergeStrategy: "merge-commit"`, les `packageRules` (`github-actions` avec `["minor", "patch", "pin", "pinDigest", "digest"]`, `npm`, `dagger/dagger` regroupé pour tous types et `automerge: true` uniquement sur `patch`) et les deux `customManagers` regex (`managerFilePatterns`) couvrant `dagger.json` et `.github/workflows/ci.yml` ancré à `dagger/dagger-for-github@`. Cas négatifs : `.github/dependabot.yml` et `.github/release.yml` restent absents ; la regex `ci.yml` ne correspond pas à une étape fictive utilisant une autre action avec `version: "v1.2.3"`. Vérification : validation contre `https://docs.renovatebot.com/renovate-schema.json` avec `ajv` (ou `renovate-config-validator`), test local des regex sur `dagger.json`, `.github/workflows/ci.yml` et le cas négatif, et vérification d'absence de `.github/dependabot.yml` et `.github/release.yml`.
- **AC-05 (Contrôles locaux et CI du dépôt)**. `.github/workflows/ci.yml` et `.github/pull_request_template.md` restent inchangés (`git diff HEAD -- .github/workflows/ci.yml .github/pull_request_template.md` vide), et `bun run check` ainsi que `dagger check` passent avec code retour `0`. Vérification : exécution directe de `bun run check` et `dagger check`.
- **AC-06 (Labels distants R1)**. Après exécution de R1, `gh label list --limit 100 --json name` sur `Acrazie/mirage` contient `automerge`, `mirage`, `harness`, `ci`, `dependencies` et `documentation`. Vérification : relecture via `gh label list --limit 100 --json name`.
- **AC-07 (Nettoyage des branches distantes R2)**. Après vérification des SHA de précondition et exécution de R2, `gh api --paginate repos/Acrazie/mirage/branches --jq '.[].name'` ne contient plus `codex/mirage`, `codex/mirage-mach-logo`, `codex/native-plugin-install` ni `docs/presentation-mirage`, et `main` reste présente. Vérification : relecture via `gh api --paginate`.

## État de la revue

Revue indépendante requise (workflows `pull_request_target` avec permissions d'écriture, auto-merge sur dépôt public, suppressions distantes R2) et complète sur le lot `lot-github-automation-dx-04` (7/7 entrées lues intégralement : corps de spec, `.github/workflows/ci.yml`, `scripts/check-github-yaml.mjs`, `.dagger/src/index.ts`, `dagger.json`, `.dagger/package.json`, `docs/specs/2026/12/2026-12-18-setup-github-repo.md`). Verdict : aucune observation critique, élevée ou moyenne.

Observations faibles non bloquantes à appliquer lors de l'implémentation et de la vérification : (1) ajouter `github.actor == 'Acrazie'` dans les conditions de `automerge.yml` en défense en profondeur si un collaborateur triage était ajouté plus tard ; (2) noter que l'état `UNSTABLE` (si un check non requis échoue alors que `validate` passe) provoque un échec explicite sans fusionner, ce qui est sûr ; (3) privilégier `renovate-config-validator` si disponible pour AC-04, sinon noter que `ajv` valide le schéma JSON seul ; (4) vérifier `--json name,description,color` lors de AC-06.

Limites de preuve : l'exécution réelle sur GitHub des workflows `pull_request_target`, de `.github/labeler.yml` et de la GitHub App Mend Renovate (installation manuelle requise après fusion) ne sera observable qu'après fusion sur `main`. La suppression du run `ci.yml` sur `push` vers `main` lors d'un merge déclenché par `GITHUB_TOKEN` est un compromis explicitement documenté.

Manifeste SHA-256 (`425c8b49616f64a154e414896b4df47ef7a4cdb53483f79ddb12569ee3c5b648`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-19-github-automation-dx.md 276246482a921a9a25ab9ef48e0e23e0035ad129030767f6c12b279562060fac
.github/workflows/ci.yml 30a2efedf95b6368b516f735d41ecdaffa01db34 f61d494ae5ee921010880426dc0ab8555dc306c0556a6b2a5a30a77206c73dab
scripts/check-github-yaml.mjs 30a2efedf95b6368b516f735d41ecdaffa01db34 9e23c5845c8a415e6a2637b06ccb209328af398bcde18ae36aced8c3347822cf
.dagger/src/index.ts 30a2efedf95b6368b516f735d41ecdaffa01db34 468b583ecbec7397017a8413597b7c019792407f3c929cb231c3df183f5ec375
dagger.json 30a2efedf95b6368b516f735d41ecdaffa01db34 56a2708346462785dce9b0c6bc6a3b1e7858d47009b50e60489673adc55cc9a6
.dagger/package.json 30a2efedf95b6368b516f735d41ecdaffa01db34 de00e712940f2ee41d74e65653e32101c78fbaaad263c4c2284f6e08e124dfb8
docs/specs/2026/12/2026-12-18-setup-github-repo.md 30a2efedf95b6368b516f735d41ecdaffa01db34 b3805e0b6c24bc95057d1b9d63edf9abf4201e51019c841450fb1d51c44a61b8
.github/pull_request_template.md 30a2efedf95b6368b516f735d41ecdaffa01db34 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
.github/CODEOWNERS 30a2efedf95b6368b516f735d41ecdaffa01db34 4189fa4110212a13965146196fa32151f2c2cfa016ea5c6e83225c258d640105
.github/labeler.yml absent
.github/workflows/triage.yml absent
.github/workflows/automerge.yml absent
.github/renovate.json absent
.github/dependabot.yml absent
.github/release.yml absent
~~~
