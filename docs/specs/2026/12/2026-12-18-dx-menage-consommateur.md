# Ménage Cursor-only et DX consommateur Mirage (Lot B)

## Problème et résultat attendu

Le dépôt conserve deux composants exclusivement liés à Cursor Automations et Grok Bot (`mirage/automations/benny/` et `mirage/skills/make-bot-ui/`) qui ne fonctionnent sur aucun autre hôte et encombrent la documentation et les paquets générés. En parallèle, `docs/01-install.md` et deux fichiers `harness/` gardent des mentions historiques de migration depuis `mirage-local`, sans section dédiée à la mise à jour par hôte et au dépannage courant.

Résultat attendu : `mirage/automations/benny/` et `mirage/skills/make-bot-ui/` sont supprimés proprement de toutes les sources, des guides, du générateur et des paquets régénérés (`59` skills par hôte) ; `docs/01-install.md` remplace la section `Existing installations` / `mirage-local` par une section `Update and troubleshooting` claire par hôte qui préserve les invariants de récupération et de propriétaire tiers, et tous les liens pointant vers cette section sont mis à jour et vérifiés.

## Décisions et exclusions

- **Branche empilée sur Lot A** : ce lot s'appuie sur la révision `b811bc5c5859e8191a4cac928a6fee992cfebf34` (PR #8, Lot A) afin de bénéficier de la vérification des liens racine et GitHub hors paquet dans `scripts/check-mirage-docs.mjs`.
- **Suppression de `mirage/automations/benny/` et `mirage/skills/make-bot-ui/`** :
  - Suppression complète de `mirage/automations/benny/` (et du dossier parent vide `mirage/automations/`) ainsi que de `mirage/skills/make-bot-ui/`.
  - Nettoyage des mentions et liens dans :
    - `mirage/README.md` (ligne `/make-bot-ui` dans la table des skills et section `## Automations`) ;
    - `mirage/docs/guide/07-overnight.md` (paragraphe sur le pack `benny` en ligne 118, en conservant les règles générales sur les automatisations aux lignes 113-116 et le `**Pitfall:**` final) ;
    - `mirage/docs/guide/09-make-it-yours.md` (section `## Build a bot UI with /make-bot-ui` aux lignes 104-106, en conservant impérativement le `**Pitfall:**` de chapitre en ligne 108) ;
    - `mirage/skills/mirage-help/SKILL.md` (ligne `/make-bot-ui` pour Cursor ; les surcharges `harness/mirage-{claude-code,codex,antigravity}/mirage-help.md` ont été vérifiées exemptes de `make-bot-ui` et `benny`) ;
    - `harness/mirage-codex.md` (retrait de l'exemple `a Cursor routine in make-bot-ui` à la ligne 37, en conservant `autopilot-full` et les workflows forensiques) ;
    - `scripts/generate-mirage-harness-trees.mjs` (retrait des deux `.replace(...)` morts sur `automations/benny/` et de la mention `Cursor automations are not bundled with these packages.` dans le modèle `README`).
- **Mise à jour, dépannage et récupération dans `docs/01-install.md` et retrait de `mirage-local`** :
  - Réécriture de `docs/01-install.md` ligne 5 : `Keep any existing Pstack installation and settings separate. Before updating or resolving duplicate copies, check [Update and troubleshooting](#update-and-troubleshooting).`
  - Remplacement de `## Existing installations` par `## Update and troubleshooting` en utilisant uniquement des commandes documentées et vérifiées dans le dépôt (sans inventer de sous-commandes CLI non vérifiées) :
    - **Mise à jour par hôte** : Codex (rafraîchir ou réinstaller `mirage@mirage` depuis `Acrazie/mirage`, contrôler avec `codex plugin marketplace list` et `codex plugin list --marketplace mirage`), Claude Code (mettre à jour ou réinstaller `mirage@mirage` depuis `Acrazie/mirage` dans `/plugin`, fermer toute session `--plugin-dir`, contrôler avec `claude plugin list` et `/mirage:help`), Antigravity (réinstaller depuis `https://github.com/Acrazie/mirage/tree/main/harness/mirage/antigravity` via `agy plugin install`, contrôler avec `agy plugin list --json` et `/setup-mirage`), Cursor (rafraîchir ou réinstaller **mirage** depuis `https://github.com/Acrazie/mirage` dans la recherche de plugins, contrôler avec `/mirage-help`), puis toujours vérifier dans une nouvelle session.
    - **Dépannage et invariants de récupération (préservés)** : détecter les doubles installations (y compris imports locaux Cursor, sessions `--plugin-dir` Claude Code et copies workspace Antigravity) et conflits de noms de skills ; sauter l'installation si `Acrazie/mirage` est déjà actif et à jour ; s'arrêter sans écrire si un autre dépôt possède le nom `mirage` ; consigner les réglages courants et vérifier la possibilité de retour arrière avant tout changement ; désactiver l'ancienne ou la copie en double avant d'activer la cible ; en cas d'échec, désactiver la nouvelle copie avant de réactiver l'originale.
  - Mise à jour des 3 liens `#existing-installations` vers `#update-and-troubleshooting` dans `mirage/README.md`, `mirage/docs/harness/claude-code.md` et `harness/mirage-codex.md`.
  - Nettoyage complet des clauses liées au renommage `mirage-local` :
    - `harness/mirage-codex/setup-mirage.md` ligne 11 : retirer `and, if registered, codex plugin list --marketplace mirage-local` et `A legacy copy alone does not confirm the new installation.`, tout en conservant `codex plugin marketplace list`, `codex plugin list --marketplace mirage`, la distinction installed/enabled et le contrôle en lecture seule.
    - `harness/mirage-design-testing.md` lignes 18, 21 et 25 : remplacer `the old name` par `a wrong marketplace name`, remplacer `current, legacy-only, mixed, foreign and unavailable states` (et la phrase `controlled legacy output`) par des états actuels (`current, duplicate, foreign and unavailable states`), et reformuler la ligne 25 pour tester les sources, portées et collisions entre copies sans `mirage-local` ni `Antigravity has no catalog rename`.
- **Exclusions explicites** :
  - `CHANGELOG.md` et `git-cliff` (session dédiée).
  - `mirage/.gitignore` (conservé intact pour le paquet Cursor standalone).
  - `.github/pull_request_template.md` (inchangé).
  - `harness/mirage-claude-code/setup-mirage.md` (ses mentions `legacy user rule` concernent `~/.claude/rules/mirage-models.md`, pas `mirage-local`, et restent intactes).
  - Les specs historiques antérieures sous `docs/specs/` (conservées intactes).
  - Opérations Git distantes (push, PR, merge) soumises à autorisation distincte.

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie` (`* @Acrazie`).
- **Contrat de génération et surcharges hôtes** : retirer `mirage/skills/make-bot-ui/` fait passer le nombre de skills de `60` à `59` (`35` commandes, `24` principes) sur les quatre hôtes (`cursor`, `claude-code`, `codex`, `antigravity`). Conformément à `applyWorkflowOverrides` dans `scripts/generate-mirage-harness-trees.mjs`, `mirage/skills/mirage-help/SKILL.md` alimente Cursor tandis que `harness/mirage-{claude-code,codex,antigravity}/{mirage-help,setup-mirage}.md` alimentent les trois paquets générés. `bun run generate` supprime `skills/make-bot-ui/` dans les trois paquets générés et synchronise `harness/mirage/README.md`, les guides, les adaptateurs et `setup-mirage`/`setup` Codex.
- **Contrat de liens inter-documents** : `scripts/check-mirage-docs.mjs` vérifie localement les URL `https://github.com/Acrazie/mirage/blob/main/docs/01-install.md#<anchor>` ; renommer `## Existing installations` en `## Update and troubleshooting` impose de mettre à jour les 3 liens dans `mirage/README.md`, `mirage/docs/harness/claude-code.md` et `harness/mirage-codex.md` et de conserver les règles de récupération annoncées par ces liens.
- **Cas d'échec matériels** :
  - Supprimer par erreur le `**Pitfall:**` de fin de chapitre dans `mirage/docs/guide/09-make-it-yours.md` (ligne 108).
  - Inventer une commande CLI de mise à jour non documentée ou supprimer les invariants de propriétaire tiers et de rollback dans `docs/01-install.md`.
  - Laisser un fichier résiduel dans `harness/mirage/*/skills/make-bot-ui` ou une référence morte à `make-bot-ui`, `benny`, `mirage-local` ou `#existing-installations`.

## Définition de fini

- **AC-01 (Suppression complète de `benny` et `make-bot-ui`)**. Les répertoires `mirage/automations/`, `mirage/skills/make-bot-ui/` et `harness/mirage/*/skills/make-bot-ui/` n'existent plus. Le `**Pitfall:**` de `mirage/docs/guide/09-make-it-yours.md` et les règles générales de `mirage/docs/guide/07-overnight.md` sont préservés. Aucune occurrence insensible à la casse de `make-bot-ui` ou `benny` ne subsiste hors `docs/specs/`. Vérification : contrôle d'absence des répertoires, lecture des deux guides, et `git grep -niE "make-bot-ui|benny" -- . ':!docs/specs/'` vide.
- **AC-02 (Générateur nettoyé et paquets régénérés à 59 skills)**. `scripts/generate-mirage-harness-trees.mjs` ne contient plus les remplacements morts sur `automations/benny/` ni la mention `Cursor automations`. `bun run generate`, `node scripts/generate-mirage-harness-trees.mjs --check` et `bun run validate:plugins` retournent `0` en confirmant `59 skills` sur chacun des 4 hôtes (`cursor`, `claude-code`, `codex`, `antigravity`).
- **AC-03 (Section `Update and troubleshooting`, invariants de récupération et retrait de `mirage-local`)**. `docs/01-install.md` met à jour la ligne 5 et remplace `## Existing installations` par `## Update and troubleshooting` couvrant la mise à jour par hôte (uniquement via procédures/commandes documentées dans `harness/mirage-{codex,claude-code,antigravity}/setup-mirage.md` et `docs/01-install.md`), le dépannage des doubles copies et conflits de noms, et préservant les règles de propriétaire tiers et de rollback. Les 3 liens dans `mirage/README.md`, `mirage/docs/harness/claude-code.md` et `harness/mirage-codex.md` pointent vers `https://github.com/Acrazie/mirage/blob/main/docs/01-install.md#update-and-troubleshooting`. Les clauses liées au renommage `mirage-local` dans `harness/mirage-codex/setup-mirage.md` et `harness/mirage-design-testing.md` sont nettoyées. Vérification : `bun run check:docs` retourne `0` (`0 problems`), lecture directe de `docs/01-install.md` confirmant la présence des règles de propriétaire tiers et de rollback, `git grep -n "docs/01-install.md#update-and-troubleshooting" -- mirage/README.md mirage/docs/harness/claude-code.md harness/mirage-codex.md harness/mirage/claude-code/docs/harness/claude-code.md harness/mirage/codex/docs/harness/codex.md` retourne les 5 fichiers, `git grep -niE "mirage-local|#existing-installations|existing installations" -- . ':!docs/specs/'` est vide, et `git grep -niE "legacy copy|legacy-only|controlled legacy output|catalog rename|the old name" -- harness/mirage-codex/setup-mirage.md harness/mirage-design-testing.md` est vide.
- **AC-04 (Suite CI complète et exclusions préservées)**. `dagger check` retourne `0` sur les 6 checks conteneurisés (`lint-shell`, `lint-workflows`, `repo-checks`, `statechart-tests`, `watch-pr`, `python-tests`). Cas négatifs : `mirage/.gitignore`, `.github/pull_request_template.md` et `harness/mirage-claude-code/setup-mirage.md` restent inchangés (`git diff b811bc5 -- mirage/.gitignore .github/pull_request_template.md harness/mirage-claude-code/setup-mirage.md` vide), et `CHANGELOG.md` reste absent.

## État de la revue

Revue indépendante requise et complète sur le lot `lot-dx-menage-03` (13/13 entrées lues : corps de spec et 12 sources de contrat épinglées à `b811bc5c5859e8191a4cac928a6fee992cfebf34`). Verdict : aucune observation bloquante, majeure ou mineure.

Manifeste SHA-256 (`d322ea2afbd1b112dea3ffc58a9b5a1c515e511fa91f0d3feeded894f8270973`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-18-dx-menage-consommateur.md 4faa79034ede707da71a926974af5273bb9b258bac2eb99b378161508a63476b
docs/01-install.md b811bc5c5859e8191a4cac928a6fee992cfebf34 3006cfd7005c58ea43652e0e97e5a65d05bac823ac2cb2b1448f52f5054c6cf5
mirage/README.md b811bc5c5859e8191a4cac928a6fee992cfebf34 1929d992b2dc2ab1d814a19f9dd12459db4606d82941ba61e6e1c010892e58f6
mirage/docs/guide/07-overnight.md b811bc5c5859e8191a4cac928a6fee992cfebf34 89e61386c5cdbf746e335cc6c58e7b4534721a2c8bdf15d3153151b6613d37d4
mirage/docs/guide/09-make-it-yours.md b811bc5c5859e8191a4cac928a6fee992cfebf34 db02c5e9137feccccb9d09bb5072a2e976f9e7e228fcfb51060b4107f713a075
mirage/skills/mirage-help/SKILL.md b811bc5c5859e8191a4cac928a6fee992cfebf34 2b52bb29b9c023f6ff89f43405e11f842492ab8ebdfd55c517daea51683cdf03
mirage/docs/harness/claude-code.md b811bc5c5859e8191a4cac928a6fee992cfebf34 a5e4c58ffa4eb051e7e86a466b75d07d8505a26225c283e98b6e1067496cab08
harness/mirage-codex.md b811bc5c5859e8191a4cac928a6fee992cfebf34 50f188fd2473883d148b8bab9b2b5e2694aaba7614fb0f75d3773d923f03ecaa
harness/mirage-codex/setup-mirage.md b811bc5c5859e8191a4cac928a6fee992cfebf34 75e4aca951e9c30dd5554f5d17cc6b5bf927938b1e85f8ad4f3f33dc42c435f9
harness/mirage-design-testing.md b811bc5c5859e8191a4cac928a6fee992cfebf34 8c15558a390447a52a6579170bb8cac88694b3edd86174cc43f025aa260404f2
scripts/generate-mirage-harness-trees.mjs b811bc5c5859e8191a4cac928a6fee992cfebf34 3fb1deed573977cf8625ab30ef095b83777c99f4d4791e021f0b166414ee3e30
harness/mirage-claude-code/setup-mirage.md b811bc5c5859e8191a4cac928a6fee992cfebf34 2bb0f4a2cf4889af8505c5835d61689d4287d38a305114375320e9c75f078df3
harness/mirage-antigravity/setup-mirage.md b811bc5c5859e8191a4cac928a6fee992cfebf34 9544b52ddcb175cfb9dd0a812af22341759318831fa95f1299583125bb8009cf
CHANGELOG.md absent
~~~
