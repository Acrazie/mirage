# Configuration des tiers de modèles dans `/setup-mirage` pour Antigravity

## Problème et résultat attendu

Dans le paquet Antigravity (`harness/mirage/antigravity/`), `/setup-mirage` se limite actuellement à une vérification en lecture seule qui indique qu'aucune règle de modèles n'existe et que tous les rôles héritent du modèle de session. Pourtant, Antigravity expose nativement :

- des tiers de modèles sur `invoke_subagent` (`inherit`, `pro`, `flash`, `flash_lite`) et dans le frontmatter des sous-agents (`model: inherit | flash | pro`) ;
- des règles Markdown découvrables par projet sous `<project>/.agents/rules/*.md` (avec frontmatter YAML obligatoire `trigger: always_on`) et en global sous `~/.gemini/config/rules/*.md`.

Résultat attendu : `/setup-mirage` dans Antigravity conserve le mode vérification en lecture seule et permet désormais de configurer les tiers de modèles par rôle Mirage dans une règle projet `<project>/.agents/rules/mirage-models.md` (avec fallback en lecture seule sur `~/.gemini/config/rules/mirage-models.md`), via des profils de budget (`large`, `medium`, `small`, `inherit`) ou un réglage par rôle, avec aperçu exact et approbation explicite avant toute écriture.

## Décisions et exclusions

- **Emplacement et précédence des règles** :
  - Règle projet : `<project>/.agents/rules/mirage-models.md` avec frontmatter YAML obligatoire (`trigger: always_on` et `description:`), conformément à la documentation officielle Antigravity sur les règles.
  - Fallback en lecture seule : `~/.gemini/config/rules/mirage-models.md`. Un rôle absent de la règle projet retombe sur le fallback utilisateur, puis sur le défaut (`inherit`). Une entrée projet `inherit` prévaut sur une surcharge globale. `/setup-mirage` n'écrit jamais dans le fichier global ni dans `~/.cursor/rules/mirage-models.mdc` ou `.claude/rules/mirage-models.md`.
- **Tiers natifs et profils de budget** :
  - Valeurs autorisées : `inherit`, `pro`, `flash`, `flash_lite` (uniquement les tiers exposés par le schéma actif de `invoke_subagent` ; si un tier n'est pas exposé, l'omettre et l'expliquer).
  - Rôles Mirage pris en charge : `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, `arena runners`, `arena cross-judge pool`, `swarm workers`, `interrogate reviewers`.
  - Profils de budget proposés (avec personnalisation par rôle ensuite et préservation des choix existants lors d'une réexécution) :
    - `large` : `pro` pour tous les rôles unitaires et `pro, pro` pour les panels (`arena runners`, `interrogate reviewers`), `pro` pour `arena cross-judge pool`.
    - `medium` : `pro` pour les rôles code/jugement (`feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`) et `arena cross-judge pool`, `flash` pour `swarm workers`, `pro, flash` pour `arena runners` et `interrogate reviewers`.
    - `small` : `flash` pour les rôles code/jugement et `arena cross-judge pool`, `flash_lite` pour `swarm workers`, `flash, flash_lite` pour `arena runners` et `interrogate reviewers`.
    - `inherit` : tous les rôles héritent du modèle de session (`inherit`).
  - Les tiers Antigravity ne prouvent pas une séparation multi-fournisseur : ne jamais revendiquer une vérification cross-vendor du seul fait que deux tiers différents ont tourné.
- **Sécurité et approbation avant écriture** :
  - Mode vérification en lecture seule préservé si l'utilisateur demande seulement un contrôle d'installation (`agy plugin list --json`).
  - Avant lecture ou écriture : vérifier la racine du projet, refuser tout lien symbolique sur le chemin de la règle, toute cible qui n'est pas un fichier régulier, et tout lien physique (`hard link`) avant écriture.
  - Ne lire que les valeurs de rôles attendues (jamais d'instructions arbitraires dans le fichier de règle).
  - Afficher le chemin absolu, la portée et le contenu/diff exact proposé, et exiger une approbation explicite avant d'écrire (invoquer `/setup-mirage` ou choisir un budget n'approuve pas l'écriture).
  - Après approbation, revérifier le chemin, les contraintes fichier et l'absence de modification concurrente ; relire le fichier écrit et rappeler d'ouvrir une nouvelle conversation pour prendre en compte les réglages.
- **Fichiers modifiés** :
  - `harness/mirage-antigravity/setup-mirage.md`
  - `harness/mirage-antigravity.md` (section `## Models` et mise à jour de la table et de l'intro)
  - `harness/mirage-antigravity/mirage-help.md`
  - `docs/01-install.md` et `docs/04-migration.md`
  - `scripts/mirage-workflow.test.mjs` (couverture statique du contrat Antigravity `setup-mirage` et `antigravity.md`)
  - Arborescence générée `harness/mirage/antigravity/` via `bun run generate`
- **Exclusions explicites** :
  - Aucune modification des harnesses Cursor, Claude Code ou Codex (`mirage/`, `harness/mirage-claude-code/`, `harness/mirage-codex/`).
  - Aucune modification du frontmatter `model: inherit` des agents packagés (`mirage-agent`, `mirage-comment-sicko`, `mirage-design-reviewer`), afin de garantir que le défaut sans règle reste `inherit`.
  - Aucun script d'installation binaire ou Python ajouté pour Antigravity.

## Contrats affectés, invariants et cas d'échec

- **Contrat de génération** : `harness/mirage/antigravity/` doit rester strictement synchronisé avec `harness/mirage-antigravity/` et `harness/mirage-antigravity.md` (`bun run generate` + `node scripts/generate-mirage-harness-trees.mjs --check`).
- **Contrat de liens et ancres** : `scripts/check-mirage-docs.mjs` valide tous les liens et ancres entre `setup-mirage/SKILL.md`, `mirage-help/SKILL.md`, `docs/harness/antigravity.md#models`, `docs/01-install.md` et `docs/04-migration.md`.
- **Contrat plugin Antigravity** : `agy plugin validate --strict "$PWD/harness/mirage/antigravity"` et `scripts/validate-plugins.mjs` doivent réussir sans erreur.
- **Cas d'échec matériels** :
  - Omission du frontmatter `trigger: always_on` dans le format de règle `.agents/rules/mirage-models.md` (Antigravity ignorerait silencieusement la règle).
  - Ancre `#models` cassée dans `setup-mirage.md` ou liens externes invalides détectés par `bun run check:docs`.
  - Dérive entre les sources `harness/mirage-antigravity*` et l'arbre généré `harness/mirage/antigravity/`.

## Définition de fini

- **AC-01 (Skill `/setup-mirage` Antigravity)**. `harness/mirage-antigravity/setup-mirage.md` couvre la vérification en lecture seule, la cible `<project>/.agents/rules/mirage-models.md` avec frontmatter `trigger: always_on`, le fallback lecture seule `~/.gemini/config/rules/mirage-models.md`, les tiers `inherit`/`pro`/`flash`/`flash_lite`, les profils `large`/`medium`/`small`/`inherit`, les 9 clés de rôles Mirage, les garde-fous symlink/fichier régulier/hard-link et l'approbation explicite après aperçu.
- **AC-02 (Adaptateur et aide Antigravity)**. `harness/mirage-antigravity.md` comporte une section `## Models` documentant la règle projet, la précédence avec le fallback global, le mappage des tiers/slugs Cursor et les limites cross-vendor ; `harness/mirage-antigravity/mirage-help.md`, `docs/01-install.md` et `docs/04-migration.md` reflètent ce comportement sans contradiction.
- **AC-03 (Tests automatisés)**. `scripts/mirage-workflow.test.mjs` vérifie les invariants du `setup-mirage` et de l'adaptateur Antigravity générés (`trigger: always_on`, `.agents/rules/mirage-models.md`, fallback `~/.gemini/config/rules/mirage-models.md`, tiers `inherit`/`pro`/`flash`/`flash_lite`, profils `large`/`medium`/`small`, approbation explicite, absence de règle Cursor).
- **AC-04 (Arbre généré et validations)**. `bun run generate`, `bun run check`, `agy plugin validate --strict "$PWD/harness/mirage/antigravity"` et `dagger check` retournent `0` (toute indisponibilité locale de Dagger/Docker étant consignée explicitement).
- **AC-05 (Exclusions préservées)**. Aucune modification dans `mirage/`, `harness/mirage-claude-code/`, `harness/mirage-codex/`, ni dans les agents packagés `harness/mirage-antigravity/agents/`.

## État de la revue

Décisions d'architecture (emplacement projet + fallback global lecture seule, tiers natifs + profils de budget) validées directement par l'utilisateur dans la session. Vérification en direct dans Antigravity à effectuer après réinstallation du plugin ou en workspace jetable (voir `harness/mirage-design-testing.md`).
