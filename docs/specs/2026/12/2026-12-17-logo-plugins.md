# Logo Mirage dans les paquets

Le README affiche le logo fourni. Les paquets ne le déclarent pas et le validateur interdit le champ logo. Chaque hôte doit trouver le même dessin sans accès réseau ni accès au dépôt parent.

Le SVG docs/mirage.svg reste la référence. Un export PNG carré de 128 px conserve le symbole blanc, la tuile noire et les coins transparents. Cursor le distribue depuis mirage/assets/logo.png. Le générateur existant copie cet export dans assets/logo.png de chaque autre paquet. Aucun nouveau moteur de rendu requis à l’installation.

Les manifestes natifs portent les champs visuels. Le manifeste portable reste inchangé. Le validateur compare les métadonnées communes de Claude Code sans imposer son champ icon au format portable. Les catalogues, commandes, compétences, permissions et versions restent inchangés. Pas de publication en annuaire, de modification des installations locales ni de changement du modèle de PR existant, identique au modèle Mirage.

## Définition de fini

- AC-01. Vérifier dans le paquet [Codex](https://developers.openai.com/codex/plugins/build) que le manifeste .codex-plugin/plugin.json référence ./assets/logo.png dans interface.logo et interface.composerIcon.
- AC-02. Vérifier le champ logo du [manifeste Cursor](https://github.com/cursor/plugins/blob/main/schemas/plugin.schema.json) et celui du [paquet Antigravity](https://antigravity.google/docs/build-plugins/). Les chemins relatifs résolvent le fichier dans chaque paquet. Vérifier les schémas.
- AC-03. Vérifier que seul .claude-plugin/plugin.json du paquet [Claude Code](https://code.claude.com/docs/en/plugins-reference#directory-listing-fields) ajoute icon au contenu partagé, sans recopier le schéma portable strict s’il exclut ce champ. Comparer les autres champs et vérifier le catalogue. Le champ concerne l’annuaire Anthropic, pas l’affichage du client local.
- AC-04. Comparer visuellement le PNG au SVG sur fond clair et sombre, contrôler dimensions et transparence. Vérifier les copies et les chemins dans les paquets isolés. Le contrôle doit refuser un fichier absent, différent ou hors paquet et un champ manquant. Vérifier la génération reproductible et les contrôles du dépôt. Distinguer les validations locales du rendu réellement observé dans chaque hôte.

## État de la revue

Revue indépendante non requise. Métadonnées visuelles facultatives et réversibles dans les paquets existants. Aucun transfert de responsabilité, changement du contrat portable ou changement d’exécution. Le rendu dans les clients et annuaires reste à distinguer de la validité des paquets.

Manifeste SHA-256, saut de ligne final inclus.

~~~text
docs/specs/2026/12/2026-12-17-logo-plugins.md c9462182630b173e0e7cd956ce4fced2b1f3c62e5a2a036a7b6909f061b45733
docs/mirage.svg 565fe2bf78b7ff719f3d83878a7e4b10243df992 6df39cde254579fcf50d6cbc39ff1a4cb19851ff8d08321801db49db53aac08b
mirage/plugin.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 e841f54ab5a899e2fe561dab4e8f005216eaf175c8bdc9d2e989ed3ff0208601
mirage/.cursor-plugin/plugin.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 13239512609a3b0a9ec766bea22abfe04b3ad8b861e8da33091364f704084dcc
schemas/plugin.schema.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 31db124b1c7e43c22abb13ebf7e7c74556482e480fd492b80638d815c85b96b1
schemas/marketplace.schema.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 50c85058bf329588401fd2fc93180a574fa64abbb6c2606400febfb6f4d094e8
scripts/generate-mirage-harness-trees.mjs 565fe2bf78b7ff719f3d83878a7e4b10243df992 a9896ddb05cc9eea31a33467e512ebd1e1873139c7559001794c813cb5fb5b21
scripts/validate-plugins.mjs 565fe2bf78b7ff719f3d83878a7e4b10243df992 1f25ea07211d9f2c07a2daa8232c7f58db23ed168195aff7861ca15b000f9ccf
.agents/plugins/marketplace.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 0ebcf9c93b58ee12bc9977369adc887d66c5458cc59b2f673cb18ebb4c683a69
.claude-plugin/marketplace.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 647afbd8ed0b59e2815937635dddcc063d926d16759a679f37235b1b0492d69d
.cursor-plugin/marketplace.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 65c3ceb09c83663a13ca825e49fcd14c0f65678a37623a85f24131bacee8fc70
harness/mirage/claude-code/plugin.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 e841f54ab5a899e2fe561dab4e8f005216eaf175c8bdc9d2e989ed3ff0208601
harness/mirage/claude-code/.claude-plugin/plugin.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 e841f54ab5a899e2fe561dab4e8f005216eaf175c8bdc9d2e989ed3ff0208601
harness/mirage/codex/.codex-plugin/plugin.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 6fd47e1e1280f6d9a5d4186e0d29e28f92e95b78e01f463f5eedabcbd5778e8d
harness/mirage/antigravity/plugin.json 565fe2bf78b7ff719f3d83878a7e4b10243df992 7032b899afc42b954c5a917097314c6d437c8976d56b945b36d04331e1aa40eb
.github/pull_request_template.md 565fe2bf78b7ff719f3d83878a7e4b10243df992 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
mirage/assets/logo.png absent
harness/mirage/claude-code/assets/logo.png absent
harness/mirage/codex/assets/logo.png absent
harness/mirage/antigravity/assets/logo.png absent
~~~
