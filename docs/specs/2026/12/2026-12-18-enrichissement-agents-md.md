# Enrichissement de AGENTS.md et pointeur CLAUDE.md

## Problème et résultat attendu

`AGENTS.md` à la racine (introduit dans le Lot A, 31 lignes) couvre uniquement la liste des cinq dossiers sources, l'interdiction d'éditer `harness/mirage/`, le chemin des specs et les trois commandes principales. Plusieurs contrats et pièges propres au dépôt ne sont pas signalés aux agents dès l'ouverture d'une session, notamment la répartition entre sources partagées, surcharges par hôte, manifests racine et schémas, la parité SemVer 2.0.0 avec `mirage/.cursor-plugin/plugin.json`, les contraintes Dagger (`SHELL_SCRIPTS`, portabilité `mawk`, absence de `git` dans `repoChecks`, double `bun.lock`), les règles de liens vérifiées par `scripts/check-mirage-docs.mjs`, et la limite entre contrôles statiques et vérification client en direct. Par ailleurs, Claude Code ne charge pas `AGENTS.md` nativement sans fichier `CLAUDE.md`.

Résultat attendu : `AGENTS.md` devient un guide racine compact en anglais (60 à 90 lignes) qui recense ces contrats non évidents sans dupliquer `docs/05-contributing.md`, et un fichier régulier `CLAUDE.md` à la racine contient uniquement `@AGENTS.md` pour assurer le chargement natif dans Claude Code sans duplication.

## Décisions et exclusions

- **Format et langue de `AGENTS.md`** : un seul fichier `AGENTS.md` à la racine, en anglais, style concis et factuel, entre 60 et 90 lignes. Il renvoie vers `docs/05-contributing.md`, `harness/mirage-design-testing.md` et `.github/pull_request_template.md` au lieu de recopier leurs procédures détaillées. Aucun `AGENTS.md` local dans les sous-dossiers.
- **Contenu technique intégré dans `AGENTS.md`** :
  1. **Topologie source, surcharges et manifests** : distinguer `mirage/` (plugin Cursor et sources partagées), `harness/mirage-{claude-code,codex,antigravity}/` (surcharges hôtes), `harness/mirage-shared/`, les manifests racine (`.claude-plugin/`, `.cursor-plugin/`, `.agents/plugins/`), `schemas/`, l'interdiction d'éditer `harness/mirage/` directement, et la parité SemVer 2.0.0 avec `mirage/.cursor-plugin/plugin.json`.
  2. **Contraintes CI et Dagger non évidentes** : ajouter tout nouveau script shell dans `SHELL_SCRIPTS` de `.dagger/src/index.ts`, respecter la portabilité POSIX `mawk` (`[ \t]*`) dans les scripts shell, garder `scripts/*.test.mjs` indépendants de `git` (`.git` est exclu dans `repoChecks`), et maintenir synchronisés les deux fichiers `bun.lock` (racine et `mirage/skills/mirage-mode/scripts/`).
  3. **Règles documentaires et liens** : rappeler les invariants vérifiés par `scripts/check-mirage-docs.mjs` (pas de liens GitHub vers `mirage/` ou `harness/mirage/` depuis un paquet, ancres vérifiées, couverture des fichiers racine par `bun run check:docs`) ainsi que le format des specs (`docs/specs/YYYY/MM/YYYY-MM-DD-slug.md`).
  4. **Tests statiques contre tests clients en direct** : préciser que `dagger check` ne prouve pas le chargement ni l'exécution dans les clients réels, et renvoyer vers `harness/mirage-design-testing.md` lors de tout changement de workflow ou d'adaptateur hôte.
  5. **Conventions PR et Git (court)** : une mention brève renvoyant vers `.github/pull_request_template.md` (preuve par critère, lien de spec et SHA-256) et rappelant de ne pas pousser directement sur `main`.
- **Compatibilité Claude Code (`CLAUDE.md`)** : création d'un fichier régulier `CLAUDE.md` à la racine (pas de lien symbolique) contenant exactement une ligne `@AGENTS.md` suivie d'un saut de ligne final.
- **Modèle de PR** : `.github/pull_request_template.md` reste inchangé.
- **Exclusions explicites** :
  - Aucune modification de `CONTRIBUTING.md`, `docs/05-contributing.md`, `scripts/`, `.dagger/`, `mirage/` ou `harness/`.
  - Aucun nouveau script de lint ou test spécifique à la structure de `AGENTS.md`.
  - Opérations Git distantes (push, PR, merge) soumises à autorisation distincte.

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie` (`* @Acrazie`).
- **Contrat de liens documentaires** : `scripts/check-mirage-docs.mjs` valide tous les liens Markdown dans `AGENTS.md` (inclus dans `ROOT_DOCS`). Chaque lien relatif écrit dans `AGENTS.md` doit pointer vers un chemin et une ancre existants.
- **Contrat de source unique** : `CLAUDE.md` ne doit jamais contenir de règles propres afin d'éviter toute divergence avec `AGENTS.md`.
- **Cas d'échec matériels** :
  - Lien relatif ou ancre invalide dans `AGENTS.md`, détecté par `bun run check:docs`.
  - Chemin, commande ou invariant cité dans `AGENTS.md` en contradiction avec `package.json`, `.dagger/src/index.ts` ou `scripts/check-mirage-docs.mjs`.
  - `CLAUDE.md` créé comme lien symbolique au lieu d'un fichier régulier, ou contenant du texte supplémentaire.

## Définition de fini

- **AC-01 (`AGENTS.md` enrichi et compact)**. `AGENTS.md` est en anglais, compte entre 60 et 90 lignes, couvre les 5 blocs décidés (topologie et parité SemVer 2.0.0, contraintes CI/Dagger, règles documentaires et specs, limite statique contre tests clients en direct, mention courte PR/Git) et renvoie vers `docs/05-contributing.md`, `harness/mirage-design-testing.md` et `.github/pull_request_template.md`. Vérification : lecture complète du fichier et `wc -l AGENTS.md`. Cas négatif : aucune commande ni aucun chemin absent du dépôt, et aucune recopie des listes de prérequis de `docs/05-contributing.md`.
- **AC-02 (`CLAUDE.md` régulier à ligne unique)**. `CLAUDE.md` existe à la racine, est un fichier régulier (non lien symbolique) et contient exactement `@AGENTS.md` suivi d'un saut de ligne final (`11` octets). Vérification : `test -f CLAUDE.md && test ! -L CLAUDE.md` et comparaison exacte du contenu (`printf '@AGENTS.md\n'`).
- **AC-03 (Vérifications du dépôt)**. `bun run check:docs`, `bun run check` et `dagger check` retournent `0` (si Docker ou Dagger est indisponible en local, consigner explicitement cette limite).
- **AC-04 (Exclusions préservées)**. Aucun fichier hors `AGENTS.md`, `CLAUDE.md` et cette spec n'est modifié ou créé. Vérification : `git status --short` et `git diff --name-only 18d65da04e67f7e54e5d47d9b249a126052a1a9a -- CONTRIBUTING.md .github/pull_request_template.md docs/05-contributing.md scripts/ .dagger/ mirage/ harness/` vide.

## État de la revue

Revue indépendante non requise : changement documentaire à faible risque (`AGENTS.md` et pointeur `CLAUDE.md` d'une ligne), sans modification de scripts, de CI, de paquets générés ni de contrats publics, et réversible sans impact.

Manifeste SHA-256 (`55b755863ff5481d542d2b5cde4db3398d75bd03749ba0bcc37143836b36ed42`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-18-enrichissement-agents-md.md 98fd4abc779994291a5e70706bab2d3a0444b9a2f4c4931c56d8f16a5537a673
AGENTS.md 18d65da04e67f7e54e5d47d9b249a126052a1a9a 3c9c4b14eebf60886ff20281ef9ce18005d3a0a498e599c230613b8d1486acd8
CONTRIBUTING.md 18d65da04e67f7e54e5d47d9b249a126052a1a9a f89d72937fc5dc6cbfd589ffd695d90d68abf379e90576b7a43907c66db60c22
.github/pull_request_template.md 18d65da04e67f7e54e5d47d9b249a126052a1a9a 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
package.json 18d65da04e67f7e54e5d47d9b249a126052a1a9a 4bc5bf8e12ba877660261b03539a36b96e2e73e8aa416e22a34cbd2f16aa01ec
.dagger/src/index.ts 18d65da04e67f7e54e5d47d9b249a126052a1a9a 226534c1c13e70ec6f040662a02e67d7a6947b0704e49ad5b9de12b399cf0b00
scripts/check-mirage-docs.mjs 18d65da04e67f7e54e5d47d9b249a126052a1a9a 8df2dbd75ff629a8e5c9b2043f59dfeedc031090dac61f9b095f9eb92f8e478f
docs/05-contributing.md 18d65da04e67f7e54e5d47d9b249a126052a1a9a 09b7e48f5ad4a2a8b215fc054f6275d51dcc1f10c0233f27349d7001e2d2e168
harness/mirage-design-testing.md 18d65da04e67f7e54e5d47d9b249a126052a1a9a f7e6b5c78d90bd80c15b523df12c3cfb84d8264e6df93a4dc568c2f1499d281e
CLAUDE.md absent
~~~
