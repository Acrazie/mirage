# Configuration du dépôt GitHub Acrazie/mirage

## Problème et résultat attendu

Le dépôt public `Acrazie/mirage` sur `github.com` n'a aucune protection sur `main`, laisse Wiki et Projects ouverts sans contenu, autorise trois méthodes de merge sans suppression automatique des branches, n'a aucun topic, n'active pas le signalement privé de vulnérabilités et ne déclenche la CI `validate` que sur `pull_request`. Côté fichiers, `.github/` ne contient que `pull_request_template.md` et `workflows/validate-plugins.yml`.

Le résultat attendu comprend deux volets distincts, tous deux soumis à approbation explicite avant exécution :

1. Appliquer un lot borné de réglages sur `github.com` pour `Acrazie/mirage` (protection de `main` par ruleset, stratégie de merge, fonctionnalités, topics et signalement privé de vulnérabilités), puis relire chaque réglage effectif via l'API GitHub.
2. Ajouter les fichiers GitHub manquants dans le dépôt (`SECURITY.md`, `CONTRIBUTING.md`, `.github/CODEOWNERS`, `.github/ISSUE_TEMPLATE/bug_report.yml`, `.github/ISSUE_TEMPLATE/feature_request.yml`, `.github/ISSUE_TEMPLATE/config.yml`) et étendre `.github/workflows/validate-plugins.yml` au déclencheur `push` sur `main`.

## Décisions et exclusions

- **Langue des fichiers publics du dépôt** : tous les nouveaux fichiers publics (`SECURITY.md`, `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/*.yml`) sont rédigés en anglais, comme `README.md`, `docs/05-contributing.md`, `.github/pull_request_template.md` et `.github/workflows/validate-plugins.yml`.
- **Pas de Dependabot** : ni `vulnerability-alerts`, ni `dependabot_security_updates`, ni `.github/dependabot.yml`. Choix explicite du mainteneur.
- **Modèle de PR inchangé** : `.github/pull_request_template.md` correspond déjà au modèle Mirage et reste intact.
- **Contenu des nouveaux fichiers locaux** :
  - `SECURITY.md` : explique comment signaler une vulnérabilité en privé via GitHub Private Vulnerability Reporting sur `Acrazie/mirage` (activé par R2), demande de ne pas ouvrir d'issue publique pour les failles de sécurité et précise que seule la branche `main` est maintenue. Conditionné à la réussite vérifiée de R2.
  - `CONTRIBUTING.md` : point d'entrée court à la racine renvoyant vers `docs/05-contributing.md` (source de vérité unique), sans dupliquer les commandes détaillées.
  - `.github/CODEOWNERS` : attribue la propriété globale avec `* @Acrazie`.
  - `.github/ISSUE_TEMPLATE/bug_report.yml` : formulaire GitHub Issue Form (`name`, `description`, `labels: ["bug"]`, `body` composé d'éléments `dropdown` pour l'hôte concerné et `textarea` pour la description, la reproduction et le résultat attendu).
  - `.github/ISSUE_TEMPLATE/feature_request.yml` : formulaire GitHub Issue Form (`name`, `description`, `labels: ["enhancement"]`, `body` composé d'éléments `textarea` pour le problème, la proposition et les alternatives).
  - `.github/ISSUE_TEMPLATE/config.yml` : définit `blank_issues_enabled: true`.
- **Protection de `main` par ruleset avec bypass admin** : adapté à un dépôt maintenu par un seul administrateur (`Acrazie`). Le ruleset bloque la suppression et le force-push, exige une PR et le check GitHub Actions `validate` (`integration_id: 15368`, vérifié sur le commit `6ec9340` de la PR #4), sans exiger d'approbation tierce, d'approbation CODEOWNERS ni de résolution de threads, et autorise le rôle `RepositoryRole` admin (`actor_id: 5`) en `bypass_mode: always`.
- **Stratégie de merge** : `allow_merge_commit: true`, `allow_squash_merge: false`, `allow_rebase_merge: false`, `delete_branch_on_merge: true`, `allow_update_branch: true`. Cohérent avec les PR #3 et #4.
- **Fonctionnalités et topics** : `has_wiki: false`, `has_projects: false`, `has_issues: true` conservé, `has_discussions: false` conservé, topics définis à `ai-agents`, `codex`, `claude-code`, `cursor`, `antigravity`.
- **Sécurité et Actions conservés** : `secret_scanning` et `secret_scanning_push_protection` restent activés. `actions/permissions` (`allowed_actions: all`) et `actions/permissions/workflow` (`default_workflow_permissions: read`, `can_approve_pull_request_reviews: false`) restent inchangés. `private_vulnerability_reporting` est activé.
- **Hors périmètre** : visibilité du dépôt, collaborateurs, webhooks, environnements, Pages, `immutable_releases`, déploiement, et toute opération Git de push ou d'ouverture de PR (soumise à sa propre autorisation).

## Lot d'actions distantes sur github.com

Cible unique : dépôt `Acrazie/mirage` sur `github.com`, compte authentifié `Acrazie` (rôle `admin`), coût financier nul, prérequis `gh` authentifié avec scope `repo`. Les trois actions R1, R2 et R3 sont indépendantes entre elles côté GitHub. Avant chacune, relire ses préconditions sur `github.com` ; si l'état observé a dérivé, stopper uniquement l'action concernée. En cas d'échec d'une action distante, poursuivre uniquement les autres actions indépendantes dont les préconditions restent inchangées et rapporter séparément les états appliqués-vérifiés, échoués et non tentés. Côté local, `SECURITY.md` dépend de la réussite vérifiée de R2 : si R2 échoue ou est ignorée, ne pas écrire `SECURITY.md` (ne pas annoncer un canal privé inactif).

| ID | Opération | État actuel observé (précondition) | État cible | Conséquences et réversibilité | Vérification |
| --- | --- | --- | --- | --- | --- |
| R1 | `gh repo edit Acrazie/mirage` (merge, fonctionnalités, topics) | Merge commit + squash + rebase activés ; `delete_branch_on_merge: false` ; `allow_update_branch: false` ; `has_wiki: true` ; `has_projects: true` ; `topics: []` | `allow_merge_commit: true` ; `allow_squash_merge: false` ; `allow_rebase_merge: false` ; `delete_branch_on_merge: true` ; `allow_update_branch: true` ; `has_wiki: false` ; `has_projects: false` ; `topics: [ai-agents, codex, claude-code, cursor, antigravity]` | Seul le merge commit reste proposé sur les PR ; les branches mergées sont supprimées automatiquement ; les onglets Wiki et Projects disparaissent ; les topics sont publics. Réversible. | `gh api --method GET repos/Acrazie/mirage` |
| R2 | `gh api --method PUT repos/Acrazie/mirage/private-vulnerability-reporting` | `enabled: false` | `enabled: true` | Permet aux tiers d'ouvrir un avis privé dans l'onglet Security sans exposer la faille en issue publique. Réversible. | `gh api --method GET repos/Acrazie/mirage/private-vulnerability-reporting` |
| R3 | `gh api --method POST repos/Acrazie/mirage/rulesets` | `GET .../rulesets` renvoie `[]` et `GET .../branches/main/protection` renvoie 404 | Ruleset actif `Protect main` (`target: "branch"`, `enforcement: "active"`) sur `include: ["~DEFAULT_BRANCH"]`, `exclude: []`, bypass `RepositoryRole` `actor_id: 5` (`always`), règles `deletion`, `non_fast_forward`, `pull_request` (`required_approving_review_count: 0`, `dismiss_stale_reviews_on_push: false`, `require_code_owner_review: false`, `require_last_push_approval: false`, `required_review_thread_resolution: false`), `required_status_checks` (`strict_required_status_checks_policy: false`, check `validate` / `integration_id: 15368`) | Exige une PR et le check `validate` vert avant merge sur `main` ; bloque suppression et force-push ; l'admin peut contourner si besoin ; `require_code_owner_review: false` évite qu'un CODEOWNERS sur `* @Acrazie` ne bloque les PR du mainteneur unique. Réversible. | `gh api --method GET repos/Acrazie/mirage/rulesets` puis `GET repos/Acrazie/mirage/rulesets/{id}` |

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie` (`* @Acrazie` dans `.github/CODEOWNERS`).
- **Contrat CI** : `.github/workflows/validate-plugins.yml` conserve `permissions: contents: read`, le nom du job `validate` et la commande `bash scripts/check.sh`. Le déclencheur `pull_request:` reste non filtré (identique à l'existant) et `push:` est ajouté uniquement sur `branches: [main]`.
- **Invariant Dependabot** : aucun fichier `.github/dependabot.yml` n'est créé et aucun réglage Dependabot n'est activé sur `github.com`.
- **Couplage R2 / `SECURITY.md`** : exécuter et vérifier R2 avant d'écrire `SECURITY.md`. Si R2 échoue ou est sautée, `SECURITY.md` n'est pas créé afin de ne jamais publier d'instructions pointant vers un canal désactivé.
- **Cas d'échec matériels** :
  - Un YAML invalide ou un champ d'Issue Form GitHub non supporté dans `.github/ISSUE_TEMPLATE/*.yml` empêche l'affichage des formulaires sur GitHub ; les labels déclarés (`bug`, `enhancement`) ont été vérifiés présents sur `Acrazie/mirage`.
  - Un nom de check ou un `integration_id` erroné dans R3 bloquerait tout merge sans bypass ; la valeur `validate` et l'identifiant `15368` sont liés au job `validate` de `validate-plugins.yml` et vérifiés sur la PR #4.
  - Un `require_code_owner_review: true` combiné à `.github/CODEOWNERS` (`* @Acrazie`) bloquerait les PR ouvertes par `Acrazie` sans bypass (GitHub interdit l'auto-approbation).
  - Si `GET repos/Acrazie/mirage/rulesets` n'est plus vide ou si `GET repos/Acrazie/mirage/branches/main/protection` ne renvoie plus 404 avant R3, stopper R3 plutôt que d'empiler une protection concurrente.
  - La relecture des réglages via l'API prouve l'état configuré, pas l'exécution réelle d'un run CI sur `push` vers `main` (qui ne sera observée qu'après fusion sur `main`).

## Définition de fini

- **AC-01 (Fichiers de gouvernance locaux)**. Les 6 fichiers suivants existent en anglais (hors règle `CODEOWNERS`) sans modifier `.github/pull_request_template.md` ni `docs/05-contributing.md` : `SECURITY.md` (uniquement si R2 est vérifié actif ; mentionne le signalement privé sur `Acrazie/mirage` et interdit les issues publiques pour les failles), `CONTRIBUTING.md` (renvoie vers `docs/05-contributing.md`), `.github/CODEOWNERS` (contient `* @Acrazie`), `.github/ISSUE_TEMPLATE/bug_report.yml` (`labels: ["bug"]`), `.github/ISSUE_TEMPLATE/feature_request.yml` (`labels: ["enhancement"]`) et `.github/ISSUE_TEMPLATE/config.yml` (`blank_issues_enabled: true`). Cas négatif : `.github/dependabot.yml` reste absent. Vérification : lecture des fichiers, `git diff -- .github/pull_request_template.md docs/05-contributing.md` vide, contrôle d'absence de `.github/dependabot.yml`, et script `ruby -ryaml` qui valide le YAML de tous les `.yml` sous `.github/` et vérifie pour chaque Issue Form : `name`, `description`, `labels` non vides (correspondant aux labels `bug`/`enhancement` vérifiés sur le dépôt), `body` non vide, clés autorisées par élément (`type`, `id`, `attributes`, `validations`), `type` dans `markdown|textarea|input|dropdown|checkboxes`, `attributes.label` présent pour les champs de saisie/choix, `attributes.options` non vide pour `dropdown`, `attributes.value` présent pour `markdown`, ainsi que `blank_issues_enabled == true` dans `config.yml`.
- **AC-02 (Workflow CI)**. `.github/workflows/validate-plugins.yml` déclare `pull_request` sans filtre de branche et `push` limité uniquement à `branches: [main]`, conserve `permissions: contents: read` et le job nommé `validate`. Vérification : script `ruby -ryaml` tenant compte du parsing YAML 1.1 de Psych (`on_cfg = doc["on"] || doc[true]`) pour vérifier `on_cfg.key?("pull_request") && on_cfg["pull_request"].nil?`, `on_cfg["push"] == {"branches" => ["main"]}`, `doc["permissions"] == {"contents" => "read"}` et `doc.dig("jobs", "validate")` présent.
- **AC-03 (Contrôles du dépôt)**. `bash scripts/check.sh` passe sans erreur après les modifications locales (avec les prérequis de `docs/05-contributing.md` : Node.js >= 22.18, Python >= 3.11, et si `node_modules` manque dans le worktree, `npm install --no-save ajv@8 ajv-formats@3 fast-check@4.5.3` sans tracker `node_modules`). Vérification : exécution directe de `bash scripts/check.sh` et contrôle du code retour `0`.
- **AC-04 (Réglages généraux et topics sur github.com)**. Après exécution de R1, `gh api --method GET repos/Acrazie/mirage` renvoie `allow_merge_commit: true`, `allow_squash_merge: false`, `allow_rebase_merge: false`, `delete_branch_on_merge: true`, `allow_update_branch: true`, `has_wiki: false`, `has_projects: false`, `has_issues: true`, `topics` contenant exactement `ai-agents`, `codex`, `claude-code`, `cursor`, `antigravity`, et `security_and_analysis.dependabot_security_updates.status == "disabled"`. Cas négatif : `gh api -i --method GET repos/Acrazie/mirage/vulnerability-alerts` reste en 404 (Dependabot non activé).
- **AC-05 (Signalement privé de vulnérabilités)**. Après exécution de R2, `gh api --method GET repos/Acrazie/mirage/private-vulnerability-reporting` renvoie `{"enabled": true}`.
- **AC-06 (Ruleset de protection de `main`)**. Après exécution de R3 : (1) `gh api --method GET repos/Acrazie/mirage/rulesets --paginate` renvoie exactement 1 ruleset, actif et nommé `Protect main` ; (2) `gh api --method GET repos/Acrazie/mirage/rulesets/{id}` renvoie `target: "branch"`, `enforcement: "active"`, `conditions.ref_name.include: ["~DEFAULT_BRANCH"]`, `conditions.ref_name.exclude: []`, `bypass_actors` contenant `RepositoryRole` `actor_id: 5` (`bypass_mode: "always"`), et les règles `deletion`, `non_fast_forward`, `pull_request` (`required_approving_review_count: 0`, `dismiss_stale_reviews_on_push: false`, `require_code_owner_review: false`, `require_last_push_approval: false`, `required_review_thread_resolution: false`) et `required_status_checks` (`context: "validate"`, `integration_id: 15368`, `strict_required_status_checks_policy: false`).

## État de la revue

Revue indépendante requise et complète sur le lot `lot-setup-github-repo-03` (4/4 entrées lues : corps de spec, `.github/workflows/validate-plugins.yml`, `.github/pull_request_template.md`, `docs/05-contributing.md`). Verdict : aucune observation critique, élevée ou moyenne.

Observations faibles non bloquantes à intégrer lors de la vérification : (1) comparer `.github/pull_request_template.md` et `docs/05-contributing.md` avec `git diff HEAD -- ...` (et non `git diff` seul) ; (2) vérifier aussi `on_cfg.keys.sort == ["pull_request", "push"]` et la présence de `bash scripts/check.sh` dans `jobs.validate.steps`.

Limite de preuve : la relecture API confirme la configuration distante, pas l'exécution réelle du workflow sur `push` vers `main` (observable uniquement après fusion sur `main`).

Manifeste SHA-256 (`d9436b5891c25a202389644d1b0c1809f581d685775d62e23e30e4759b9aefce`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-18-setup-github-repo.md 37d55da21f1c714a01b7f267d3969cde2854f62852479a49ac8e739bb675a859
.github/workflows/validate-plugins.yml f97b62c60e46c20cf3d6de5e74915ab6a0e31bbd 5e3134b617089af2129b43489752d3537cf0f6ecd5ac2d5ff31d711cc1a061fd
.github/pull_request_template.md f97b62c60e46c20cf3d6de5e74915ab6a0e31bbd 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
docs/05-contributing.md f97b62c60e46c20cf3d6de5e74915ab6a0e31bbd d9669d8886ae69ec663c719b9fc1be27aefcf931503651344c116364f6b6793c
SECURITY.md absent
CONTRIBUTING.md absent
.github/CODEOWNERS absent
.github/ISSUE_TEMPLATE/bug_report.yml absent
.github/ISSUE_TEMPLATE/feature_request.yml absent
.github/ISSUE_TEMPLATE/config.yml absent
.github/dependabot.yml absent
~~~
