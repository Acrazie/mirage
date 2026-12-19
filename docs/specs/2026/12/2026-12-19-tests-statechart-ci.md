# Exécuter les tests TLC et Lean dans la CI

Le conteneur Dagger de Statechart lance les tests sans les outils qui activent les scénarios réels. Le lanceur accepte une suite partiellement ignorée. La CI peut donc réussir sans comparer les résultats de Mirage à ceux de TLC et de Lean.

Seul le contrôle Statechart de Dagger fournit un JDK capable de lancer ConfigOracle.java, le JAR TLC 1.7.4 via TLA2TOOLS et Lean 4.34.1 avec Lake via LEAN_SYSROOT. Les téléchargements TLC et Lean respectent les versions et empreintes SHA-256 du plugin pour Linux x86_64 et arm64. La préparation des outils reste indépendante des modifications du code pour bénéficier du cache.

Le contrôle exige un bilan sans test ignoré. Une dépendance indisponible, une empreinte incorrecte, un bilan absent ou un échec de test bloque la CI. Le nombre de tests peut évoluer. Les commandes Bun locales restent utilisables sans ces outils. Aucun changement de comportement du plugin, de version publiée, de permissions GitHub ou de modèle de PR.

## Critères de réussite

- AC-01. Dans les journaux de Dagger et de la CI GitHub, les tests TLC et Lean du corpus actuel s’exécutent, dont la comparaison des configurations Java et la vérification des preuves Lean. Le bilan Statechart affiche zéro échec et zéro test ignoré. Les autres contrôles passent.
- AC-02. Un test du lanceur avec un cas réussi et un cas ignoré échoue en mode strict et reste accepté en mode local. Vérifier aussi le refus d’un bilan absent et d’un test en échec, ainsi que le succès d’une suite complète.
- AC-03. Comparer les empreintes des outils avec celles du plugin et vérifier le rejet d’une empreinte invalide sur un essai isolé. Vérifier que les commandes locales sans outils et les paquets générés restent inchangés.

## État de la revue

Revue indépendante non requise. Le changement active des tests existants dans le conteneur dédié, sans modifier les contrats publics, les données ni les droits. Le téléchargement des outils peut allonger la première exécution. Le modèle de PR couvre les preuves prévues.

Manifeste SHA-256 `4dbfc206b28abe3924cc47ee4eee74aa6ea9fcfd480dd8aacaec5d8ace9a721e`

```text
docs/specs/2026/12/2026-12-19-tests-statechart-ci.md 0c77994f41e9b2f634cfd706e39c2160a8d0fa0b56369bf52dd3d4cede28a2f6
.dagger/src/index.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 468b583ecbec7397017a8413597b7c019792407f3c929cb231c3df183f5ec375
dagger.json f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 56a2708346462785dce9b0c6bc6a3b1e7858d47009b50e60489673adc55cc9a6
.github/workflows/ci.yml f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 f61d494ae5ee921010880426dc0ab8555dc306c0556a6b2a5a30a77206c73dab
package.json f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 e9eb1c222bfe79c5d6aa8925cd6646cc98ae3669984e29cc672bc310d643d057
scripts/check-node-tests.sh f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 93fca9acfac85f2d765c878fb6e09215da42eefc59dcb3365c87248c78fa4331
scripts/check-suites.test.mjs f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 4eae582bf9666f46e555a7281d2d721e99650ab604a9eb253ef364154ad07121
docs/05-contributing.md f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 5285756c2b7c6845bc0afcdcf32a91958a00a743873519764626817b25ff9f83
.github/pull_request_template.md f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
mirage/skills/statechart/scripts/run.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 fb6ec4a1835a15e6e72df28bb932b8df5a4c04c5de6f9c270fd63ff5cd148dc7
mirage/skills/statechart/scripts/lean/ir.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 98cd1b1ee803e6ff91610e630dd371330571664ae2053c64cf932b6dd84a0503
mirage/skills/statechart/scripts/lean/toolchain.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 765eb8738cd597b8b07618d121677e96729ccfdb7b9b8e182f0caacfc9add65d
mirage/skills/statechart/scripts/lean/run.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 ae42db5267daf109f64c73908bcec379908582862091a34273324303cf148257
mirage/skills/statechart/scripts/test/config-fuzz.test.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 a258744d47529418d32de0fd47aa2d013298581b73064f7ba4d628e4d5471321
mirage/skills/statechart/scripts/test/ConfigOracle.java f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 4f3367314f0fc34e39777d40dd31f96451985b77834fd0e925716aa3b169a021
mirage/skills/statechart/scripts/test/tlc.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 73f5cf9dca5ca55aa65d5b342405e31f6eff858ed2bc2124c3e3fbb328259cca
mirage/skills/statechart/scripts/test/corpus.test.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 b280d27ca7c33bb9a8df2fbbd6d59c5b8c41e3ceaad0c7c73fba4ce9af85824b
mirage/skills/statechart/scripts/test/differential.test.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 d4d64a7d17b4630616e797f1b184848c2a8b7712777d9982cafee81dc6046a9f
mirage/skills/statechart/scripts/test/tlc-out.test.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 8a87d6cf32e7225aa0c8031e61b8a2912d8fbb3847a7ec2cd76e26c14e931478
mirage/skills/statechart/scripts/test/lean-live.test.ts f91202058e6ad63eb3b3e46ed58683d5c5c4e5f1 22dbeea6bbfb9c1c14e077d6c41af0e978ac61526157725472fb037c304b0121
```
