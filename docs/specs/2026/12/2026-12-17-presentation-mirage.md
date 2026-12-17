# Présenter Mirage aux nouveaux utilisateurs

Le README racine mélange prise en main, migration et développement. Le guide existant utilise des exemples Cursor. Un lecteur doit pouvoir reconnaître Mirage, choisir son environnement et essayer une première demande sans modifier son projet.

## Choix

Le logo du README représente un avion Mirage en mouvement. Une aile delta vue du dessus, une trajectoire oblique et une découpe blanche dans la silhouette suggèrent la vitesse. Noir profond sur blanc, sans lettres ni dégradé. Le dessin reste abstrait, sans insigne ni détail militaire. La bannière attendra.

Le README racine et les guides publics restent en anglais comme les pages actuelles. Le README donne un exemple et oriente vers chaque installation. Les pages Human Docs réécrivent les explications par tâche, au lieu de recopier le guide Cursor ou de proposer uniquement des liens. Les guides spécialisés restent la référence pour les particularités de chaque environnement.

Le dépôt porte les visuels et les nouvelles pages sous docs/. Aucun changement des commandes, des réglages, des paquets, du guide Cursor embarqué ou du générateur. Le modèle de PR existant correspond au modèle Mirage et ne change pas.

## Définition de fini

- AC-01. Examiner le logo seul et dans le README, à petite taille et sur fond de page clair et sombre. La silhouette delta reste distincte sur son fond blanc. Vérifier le texte alternatif et l’absence de bannière.
- AC-02. Lire le README sans ouvrir les guides. En 40 lignes maximum, identifier le rôle de Mirage, un exemple en lecture seule, les quatre environnements avec accès direct à leur installation, la migration, les crédits de Pstack avec révision source et la licence MIT.
- AC-03. Depuis l’index, suivre les pages sur l’installation, la première tâche, les workflows, la migration et la contribution. Chaque page répond à une question concrète avec une procédure ou un exemple et une navigation relative. Comparer les commandes aux guides locaux. Ne pas attribuer à Cursor le contrôle de conception des autres clients, ni promettre d’alias ou de reprise des réglages Pstack.
- AC-04. Exécuter check_docs.py sur la racine et docs. Vérifier les liens, les ancres d’installation et les tailles des pages modifiées. Distinguer les alertes préexistantes des nouvelles. Vérifier par le diff que les paquets et leur comportement restent inchangés.

## État de la revue

Revue indépendante non requise. Changement éditorial et graphique réversible, sans modification de contrat public ni de comportement. Périmètre vérifié sur les sources locales. Le rendu et les liens restent à tester après réalisation.

Manifeste SHA-256 : fd65921d16380c649739e2988f6f6bd2f88edd63629449679f56691f62f6f3e3

```text
docs/specs/2026/12/2026-12-17-presentation-mirage.md b3c6096972a55f3e0230884642e5cfe345ab1e59a386cb9b08354ecbe2327122
README.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 189989fabb93d99953f75c24e81155d0b49a152749b6ba8035bc1b3dd730b47b
LICENSE 7a55d80df100d2fc5abcd3a82bf8b990644019c2 bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e
.github/pull_request_template.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 252cd7e614bfd0187886e58c5b9356e112177f64cdec62f7aa2e16bb48e2aa8f
docs/specs/2026/12/2026-12-17-mirage.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 4a8f0a2c4218b496706b65c6f6d758fa38533b8a4eba86006946b0afbda5b666
mirage/README.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 c16741812039db7b349874b08075fcdb6ca3b7b796ab59859b54b8d499f907dc
harness/mirage-design-testing.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 8c15558a390447a52a6579170bb8cac88694b3edd86174cc43f025aa260404f2
mirage/docs/guide/01-setup.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 1185c34144439af02870f37f6ece0d79b3939c86381d876332531cb93589db30
mirage/docs/guide/02-mirage-mode.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 48cbd0c9a416a786966089c8f9a44d82b67da94d844ccc0f2e4ee6557e5bcb5f
mirage/docs/guide/03-understand.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 278a2ab1783ccf3bf72909c9879d5bea835bc7cf882f9cb471ebd82ebd8ad085
mirage/docs/guide/04-design.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 0db3faefcb81b1871c91241fdcafe7d47867ad6445118487966e56bc581e0c14
mirage/docs/guide/05-build-and-clean.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 17daa18a1d298d6fc5a172b94ef90f9b0f6b37545356d255bb9c09f5559d2a1f
mirage/docs/guide/06-verify-and-ship.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 a62522fd50f64d6bfd444077e78dc09166cde2a6777db43a4fd4efd88ae841f8
mirage/docs/guide/07-overnight.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 89e61386c5cdbf746e335cc6c58e7b4534721a2c8bdf15d3153151b6613d37d4
mirage/docs/guide/08-principles.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 52eefb58cfccf9a91e3e58dbac9c379c73e5798d9ea2c35f6cadf41225148d24
mirage/docs/guide/09-make-it-yours.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 db02c5e9137feccccb9d09bb5072a2e976f9e7e228fcfb51060b4107f713a075
mirage/docs/guide/10-recipes-and-pitfalls.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 241eb629410368f912be5e6ad4962d3f1e6995bc669d98d330b2bc90324a5cdd
mirage/docs/guide/README.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 b20344a02dbc490bd72a8248ab50a426c10d7acaa642f042a031e74c0e5010dc
harness/mirage/antigravity/docs/harness/antigravity.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 bcf35aa6b3ee0f6bc5686a0751d68e5e893a470a005cc27222f54749b3e99fa7
harness/mirage/claude-code/docs/harness/claude-code.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 00a2d4a739a2557a1b82e394be69b78e65f8f8b94eb541a1b5a9b8f3db8bad49
harness/mirage/codex/docs/harness/codex.md 7a55d80df100d2fc5abcd3a82bf8b990644019c2 9cff73c0a2c148d17234e3fc139b8926dd0effb0c3d44006c82affd1e8f1e363
docs/mirage.svg absent
docs/README.md absent
docs/01-install.md absent
docs/02-first-task.md absent
docs/03-workflows.md absent
docs/04-migration.md absent
docs/05-contributing.md absent
```
