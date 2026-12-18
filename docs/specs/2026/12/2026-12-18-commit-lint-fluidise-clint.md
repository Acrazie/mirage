# Validation des messages de commit avec fluidise-clint

## Problème et résultat attendu

Le dépôt `Acrazie/mirage` génère son changelog en Conventional Commits avec `git-cliff` (`cliff.toml`), mais aucun contrôle ne valide le format des messages de commit avant leur création. Les hooks Git optionnels dans `.githooks/` ne couvrent actuellement que `pre-push`.

Résultat attendu : le dépôt ajoute une configuration `fluidise.toml` à la racine compatible avec `fluidise-clint` `0.1.0`, un hook exécutable `.githooks/commit-msg` activé par `bun run hooks:install`, son enregistrement dans `SHELL_SCRIPTS` de `.dagger/src/index.ts`, des tests unitaires isolés dans `scripts/dx-checks.test.mjs`, et la documentation associée en anglais dans `docs/05-contributing.md`.

## Décisions et exclusions

- **Configuration `fluidise.toml`** : création de `fluidise.toml` à la racine avec la section `[commit]` :
  - `version = 1`
  - `allowed-types = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert", "security"]` (types Conventional Commits standards alignés sur `cliff.toml`, incluant `security`)
  - `max-title-length = 72`
  - `ignore-merges = true`
  - `ignore-reverts = true`
  - Scopes libres (pas de `allowed-scopes`), aucune contrainte supplémentaire de casse ou de point final.
  - La clé `strip-comments` n'est pas incluse dans `fluidise.toml` car `fluidise-clint` `0.1.0` la rejette avec `config.key.unknown` (code `2`).
- **Hook `.githooks/commit-msg`** : script Bash exécutable (`chmod +x`), ajouté à `SHELL_SCRIPTS` dans `.dagger/src/index.ts` pour la vérification ShellCheck. Les seuls binaires externes invoqués sont `git` et `fluidise-clint`.
  - Si aucun argument n'est fourni ou si `"$1"` n'est pas un fichier régulier lisible (`! -f "$1" || ! -r "$1"`), le script écrit une erreur sur `stderr` et quitte avec le code `2`.
  - Si `fluidise-clint` est absent du `PATH`, le script écrit un message d'erreur explicite sur `stderr` incluant les commandes d'installation (`brew install Fluidise/homebrew-tap/fluidise-clint` ou `cargo install fluidise-clint`) et quitte avec le code `1` (jamais de contournement silencieux).
  - Si `git` est absent du `PATH`, le script écrit une erreur sur `stderr` et quitte avec le code `2`.
  - Le script résout le répertoire du script par expansion de paramètres Bash pure sans appeler `dirname` (en gérant le cas sans `/` par repli sur `.`), puis `repo_root="$(cd "$script_dir/.." && pwd)"` sans modifier le répertoire courant du processus, afin que les chemins relatifs tels que `.git/COMMIT_EDITMSG` restent valides quel que soit le répertoire d'invocation ou le worktree.
  - Si `"$repo_root/fluidise.toml"` n'est pas un fichier régulier lisible (`! -f` ou `! -r`), le script écrit une erreur sur `stderr` et quitte avec le code `2`.
  - Le script nettoie les commentaires Git (`#` en début de ligne et lignes vides en tête) en flux via `git stripspace --strip-comments < "$1"`, sans jamais muter le fichier `$1`, et transmet le flux à `fluidise-clint --stdin --config "$repo_root/fluidise.toml"`.
  - Le script vérifie le statut de chaque membre du pipeline via `PIPESTATUS` : si `git stripspace` échoue (`PIPESTATUS[0] -ne 0`, hors fermeture anticipée `SIGPIPE` code `141` lorsque `PIPESTATUS[1] -ne 0`), il écrit une erreur sur `stderr` et quitte avec le code `2` (un échec opérationnel de `git` n'est jamais masqué en erreur de format `1`) ; sinon il propage le code de retour exact de `fluidise-clint` (`0` valide ou ignoré, `1` message invalide, `2` erreur opérationnelle ou de configuration).
- **Tests unitaires (`scripts/dx-checks.test.mjs`)** : ajout de tests vérifiant `.githooks/commit-msg` avec un `PATH` isolé contenant uniquement des stubs exécutables temporaires pour `git` et `fluidise-clint`, sans jamais dépendre d'une installation réelle de `git`, `dirname` ou `fluidise-clint` (conformément au conteneur `repoChecks` de `.dagger/src/index.ts`).
- **Documentation contributeur (`docs/05-contributing.md`)** : mise à jour en anglais de la section dédiée à `bun run hooks:install` pour couvrir `pre-push` et `commit-msg`, préciser le prérequis `fluidise-clint` (`brew` / `cargo`) et référencer `fluidise.toml`.
- **Modèle de PR** : `.github/pull_request_template.md` est déjà conforme au modèle de preuve et reste inchangé.
- **Exclusions explicites** :
  - Aucune intégration de `fluidise-relay`.
  - Aucun job ni étape de lint de commits dans `.github/workflows/ci.yml` ou dans `.dagger/src/index.ts` (seul l'ajout de `.githooks/commit-msg` à `SHELL_SCRIPTS` pour ShellCheck est autorisé).
  - Aucune modification de `package.json`, `bun.lock`, `cliff.toml`, `mirage/`, `harness/`, `AGENTS.md`, `README.md`, `CONTRIBUTING.md` ou `mirage/skills/mirage-mode/scripts/bun.lock`.
  - Opérations Git distantes (push, PR, merge) soumises à autorisation distincte.

## Contrats affectés, invariants et cas d'échec

- **Propriétaire** : `Acrazie`.
- **Contrat Dagger / ShellCheck (`.dagger/src/index.ts`)** : tout nouveau script shell du dépôt doit figurer dans `SHELL_SCRIPTS` et passer `shellcheck`.
- **Contrat `repoChecks` sans `git` (`scripts/dx-checks.test.mjs`)** : les tests dans `scripts/*.test.mjs` doivent réussir sans `.git` et sans binaire `git` ou `fluidise-clint` installé.
- **Invariant de non-mutation** : `.githooks/commit-msg` ne modifie jamais le fichier de message `$1` ni la configuration Git.
- **Contrat de compatibilité `fluidise-clint` `0.1.0`** : `fluidise.toml` n'utilise que des clés reconnues par `fluidise-clint` `0.1.0`.
- **Contrat documentaire (`docs/05-contributing.md`)** : `scripts/check-mirage-docs.mjs` vérifie la validité des liens et ancres.
- **Limite résiduelle connue** : `git stripspace --strip-comments` retire les lignes préfixées par `#` mais ne tronque pas le diff ajouté après la ligne ciseaux (`# ------------------------ >8 ------------------------`) lors de `git commit -v` ou `commit.verbose = true` ; ce cas reste hors périmètre tant que `fluidise-clint` ne propose pas `strip-comments = true` dans une version publiée.
- **Cas d'échec matériels** :
  - Clé non supportée dans `fluidise.toml` (comme `strip-comments` en `0.1.0`) provoquant un échec `config.key.unknown` (code `2`) sur chaque commit.
  - Absence de filtrage des commentaires `#` provoquant le rejet des commits interactifs contenant des commentaires Git en tête.
  - Échec de `git stripspace` masqué en code `1` par `pipefail` si `PIPESTATUS[0]` n'est pas contrôlé.
  - Passage d'un répertoire comme argument `$1` ou `fluidise.toml` absent non vérifiés par `-f` et `-r`.
  - Changement de répertoire courant avant lecture de `$1` cassant les chemins relatifs fournis par Git (`.git/COMMIT_EDITMSG`).
  - Appel à un utilitaire externe (`dirname`) cassant le `PATH` isolé des tests unitaires.
  - Oubli du bit exécutable (`chmod +x`) empêchant Git d'exécuter `.githooks/commit-msg`.
  - Oubli de l'entrée dans `SHELL_SCRIPTS` ou erreur ShellCheck faisant échouer `dagger check`.
  - Test unitaire invoquant le vrai `git` ou le vrai `fluidise-clint`, provoquant un échec dans le conteneur `repoChecks` de Dagger.

## Définition de fini

- **AC-01 (`fluidise.toml` valide et aligné sur `cliff.toml`)**. `fluidise.toml` existe à la racine, déclare `[commit]` avec `version = 1`, `allowed-types = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert", "security"]`, `max-title-length = 72`, `ignore-merges = true` et `ignore-reverts = true`, sans clé inconnue en `0.1.0`. Vérification : exécution de `fluidise-clint --stdin --config fluidise.toml` retournant `0` pour `feat(hooks): add commit lint`, `security(hooks): harden parser`, `Merge pull request #12 from Acrazie/setup_git_cliff_changelog`, `Revert "feat: demo"`, et retournant `1` pour `bad commit`, un titre de 73 caractères et un type non autorisé (`wip: test`).
- **AC-02 (Hook `.githooks/commit-msg` exécutable, sûr et vérifié de bout en bout)**. `.githooks/commit-msg` existe avec le bit exécutable, figure dans `SHELL_SCRIPTS` de `.dagger/src/index.ts`, et respecte le contrat défini ci-dessus. Vérification : exécution de bout en bout dans un dépôt Git jetable (et un worktree jetable) avec `core.hooksPath` pointant sur `.githooks` : (1) un commit interactif contenant un commentaire `#` en tête et un commentaire `#` en fin est accepté (code `0`) et le fichier source n'est pas muté ; (2) un commit non conventionnel est rejeté (code `1`) ; (3) un commit avec `fluidise-clint` absent du `PATH` est rejeté (code `1`) avec un message d'installation sur `stderr`.
- **AC-03 (Tests unitaires isolés dans `scripts/dx-checks.test.mjs`)**. Les tests dans `scripts/dx-checks.test.mjs` couvrent `.githooks/commit-msg` avec un `PATH` isolé contenant uniquement des stubs temporaires (sans invoquer le vrai `git`, `dirname` ni `fluidise-clint`) : argument manquant, fichier inexistant ou répertoire passé en `$1` (code `2`, fonctionnant aussi sous `root` UID 0 en conteneur Dagger ; un éventuel test `chmod 000` sur `! -r` est conditionné à `process.getuid?.() !== 0`), `fluidise-clint` absent (code `1` + message d'installation sur `stderr`), `git` absent ou `git stripspace` en échec (code `2` + diagnostic sur `stderr`), copie du hook dans un répertoire temporaire sans `fluidise.toml` (code `2` + erreur sur `stderr`), invocation depuis un sous-répertoire avec chemin relatif, passage par `git stripspace --strip-comments` vers `fluidise-clint --stdin --config .../fluidise.toml`, vérification que `$1` est inchangé octet pour octet après exécution, et propagation des codes `0`, `1` et `2`. Vérification : `bun run check:repo` retourne `0`.
- **AC-04 (Documentation et vérifications du dépôt)**. `docs/05-contributing.md` documente en anglais les hooks `pre-push` et `commit-msg`, l'installation de `fluidise-clint` et le fichier `fluidise.toml`. `bun run check:docs`, `bun run check` et `dagger check` retournent `0`. Si Docker ou Dagger est indisponible en local, `AC-04` est consigné comme `PARTIAL`/`PENDING` (jamais `PASS`) dans le tableau de preuve et signalé dans `Risks and limits` jusqu'à exécution en CI Linux.
- **AC-05 (Exclusions préservées)**. Seuls les 6 fichiers autorisés (`fluidise.toml`, `.githooks/commit-msg`, `.dagger/src/index.ts`, `scripts/dx-checks.test.mjs`, `docs/05-contributing.md` et `docs/specs/2026/12/2026-12-18-commit-lint-fluidise-clint.md`) sont créés ou modifiés par rapport à `59f54039a0cae5b95f3776f4ddd93378b1cdabe8`. Vérification : `git diff --name-only 59f54039a0cae5b95f3776f4ddd93378b1cdabe8` et `git status --short` ne listent aucun fichier hors périmètre.

## État de la revue

Revue indépendante requise et complète sur le lot `lot-clint-04` (9/9 entrées lues : liste d'entrées, corps de spec et 7 sources de contrat épinglées à `59f54039a0cae5b95f3776f4ddd93378b1cdabe8`, plus absence vérifiée de `fluidise.toml` et `.githooks/commit-msg`). Verdict : prêt pour approbation (0 observation critique, 0 élevée, 0 moyenne, 1 faible non bloquante).

Observation faible non bloquante : sur un message dépassant le tampon de pipe (~64 Kio), une sortie anticipée de `fluidise-clint` en code `0` (ex. `ignore-merges = true`) peut déclencher `SIGPIPE` (`141`) sur `git stripspace` ; en implémentation, ignorer `PIPESTATUS[0] == 141` sans condition sur `PIPESTATUS[1]` évite ce faux positif.

Manifeste SHA-256 (`6594436fcab27ffa84aa33bf9896113984440458fabbe3e3e8e743ea8f9abe29`, saut de ligne final inclus) :

~~~text
docs/specs/2026/12/2026-12-18-commit-lint-fluidise-clint.md 0cb7efadd3d333b53864e051c72e8539fcd7586a9e542c7693463a79cc989341
.githooks/pre-push 59f54039a0cae5b95f3776f4ddd93378b1cdabe8 e76ba25c524fdd2e81e501972b4188ef98ad1ffe8ba891d92825a2196bfad116
.dagger/src/index.ts 59f54039a0cae5b95f3776f4ddd93378b1cdabe8 226534c1c13e70ec6f040662a02e67d7a6947b0704e49ad5b9de12b399cf0b00
cliff.toml 59f54039a0cae5b95f3776f4ddd93378b1cdabe8 f133ffd14f066234c1f7a544081fa88e3d3f02e9a1b8e337e0170ba6dd59b26c
package.json 59f54039a0cae5b95f3776f4ddd93378b1cdabe8 e9eb1c222bfe79c5d6aa8925cd6646cc98ae3669984e29cc672bc310d643d057
docs/05-contributing.md 59f54039a0cae5b95f3776f4ddd93378b1cdabe8 6f70dbb1e57e1342a7c3889fc2d9995972890f919511f3727d351a66b3ddb3a3
scripts/dx-checks.test.mjs 59f54039a0cae5b95f3776f4ddd93378b1cdabe8 c805e1c0e7436342aa1ceb53bf8faa4f96d6ee85996e8acac29aa1895a498f31
.github/pull_request_template.md 59f54039a0cae5b95f3776f4ddd93378b1cdabe8 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
fluidise.toml absent
.githooks/commit-msg absent
~~~
