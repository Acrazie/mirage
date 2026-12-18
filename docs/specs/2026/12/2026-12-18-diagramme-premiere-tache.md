# Comprendre le fonctionnement de Mirage

Le premier schéma montre le moment de l’accord humain. Les lecteurs doivent aussi pouvoir suivre les décisions de l’agent, retrouver chaque compétence et comprendre les limites de leur client.

## Parcours de lecture

La documentation reste en anglais, en Markdown avec des SVG autonomes en noir et blanc. Le README présente la vue générale. L’index relie le guide de première tâche, les workflows, une explication du fonctionnement interne et une référence visuelle exhaustive. Chaque famille peut occuper plusieurs figures pour préserver la lisibilité. Le texte explique les choix et renvoie aux sources.

1. Vue générale. Suivre une demande, les décisions humaines, l’exécution et les preuves du résultat.
2. Routage. Distinguer aide, commande explicite, investigation, plan seul, spécification seule et modification. Montrer le choix du playbook et le cas sans correspondance.
3. Conception. Montrer les questions ouvertes, le risque, la revue indépendante quand elle est requise, la validité des accords, les changements de périmètre et les arrêts.
4. Agents. Distinguer les responsabilités de l’agent principal, des exécutants et des vérificateurs. Expliquer le choix des modèles selon le client, le contexte transmis, l’isolation, le parallélisme et la consolidation des résultats.
5. Skills et principes. Regrouper les commandes par usage et relier chaque principe à une décision concrète. Distinguer les déclenchements explicites et les recommandations.
6. Développement. Suivre notamment le défaut du parseur CSV, sa reproduction, la recherche de cause, le test si pertinent, la correction et la vérification initiale répétée. Comparer avec fonctionnalité, refactorisation, prototype et optimisation.
7. Vérification et livraison. Expliquer preuves, échecs, corrections, revue, ouverture et suivi de PR, CI et conditions de fusion.
8. Autonomie. Montrer les prérequis, les limites d’autorisation, la suspension, la reprise, la vérification du contexte et le nettoyage.
9. Clients. Relier les sources partagées aux adaptations et aux paquets générés. Expliquer les alias, les capacités facultatives ou absentes et leurs conséquences.

Les contrats existants font foi. Le périmètre exclut le HTML, les changements du plugin et les modifications de ses paquets. Le modèle de PR existant suffit.

## Critères de réussite

- AC-01. Suivre les deux exemples du guide. La lecture seule se termine sans écriture. Pour une modification dans Codex, Claude Code et Antigravity, distinguer la spécification, son approbation et l’autorisation d’implémenter. Vérifier le parcours distinct de Cursor.
- AC-02. Inspecter chaque SVG rendu à largeur de lecture. Vérifier contraste sur fonds clair et sombre, textes, connecteurs, alternatives textuelles, liens et ancres.
- AC-03. Comparer les noms visibles dans les SVG intégrés aux inventaires des quatre clients. Couvrir les 35 commandes, les 24 principes et les 22 playbooks communs, plus design-phase hors Cursor. Rendre visibles les variantes de mode, help et setup. Un nom présent uniquement en métadonnées ou dans un tableau ne compte pas. Consigner les écarts et la méthode reproductible dans la PR.
- AC-04. Pour chaque entrée, retrouver son rôle et son contexte d’utilisation. Comparer les neuf thèmes aux instructions sources. Suivre aussi une revue indisponible, une autorisation périmée, une vérification non concluante et une capacité absente. Aucun de ces cas ne doit apparaître comme un succès automatique.
- AC-05. Depuis le README, accéder à la vue générale et aux détails. Vérifier les liens du dépôt et contrôler que le diff se limite à la documentation.

## État de la revue

Revue indépendante non requise. Cette extension documentaire réversible décrit les règles existantes sans modifier les contrats, les permissions ou les rôles. La vérification portera sur les sources et les rendus. Elle ne prouvera pas le comportement en session réelle. L’utilisateur a approuvé cette révision et autorisé sa mise en œuvre dans la PR nº 14.

SHA-256 du manifeste entre les délimiteurs, saut de ligne final inclus, fdb348f40eaa7567b5db9f2bb2a7256aa3730ed06204e74a9fa585781836fbdd

```text
docs/specs/2026/12/2026-12-18-diagramme-premiere-tache.md 1cc716dc816bce3359fdda87889ac049c529c774aa95cc46f481398eea0f538a
Révision commune 5ae2868e58d187df5172b5f92d05a0a7142a31c0
README.md 91d1ed6c7bdb7208eb302e88792613aae8fbddb01d5830004155459a9bf02b89
docs/02-first-task.md 8c353b9ece4f6fcda3392b2042fbb83e1ae67a291a00f2e6a74ecf28fceda9ae
docs/03-workflows.md 28420fbf90e3703e3e1acb1cbe0b126a1313558f6c1dcfc8397fcef82151defe
docs/README.md eb744c9d4f18a5f95fd0a07b00aa9b489ee0f46dc9383059aad934b7cbb4eaa5
docs/first-task.svg 84da5d6a6ecb41bc50c1e0c65b0a5c3ca450d3122a4dde6981a9e2fb598079dc
docs/mirage.svg 6df39cde254579fcf50d6cbc39ff1a4cb19851ff8d08321801db49db53aac08b
harness/mirage-antigravity.md bcf35aa6b3ee0f6bc5686a0751d68e5e893a470a005cc27222f54749b3e99fa7
harness/mirage-codex.md 0c048f572d1621dc677650d7a1809e2f174704eadf4530a3b115cdeef4006770
harness/mirage-design-phase.md dc770fc61b1df68356b1474725f51158365b3306ff0b9ba4b535e345b475737f
harness/mirage-design-testing.md f7e6b5c78d90bd80c15b523df12c3cfb84d8264e6df93a4dc568c2f1499d281e
harness/mirage-shared/skills/mirage-mode/playbooks/autonomous-run.md ba7243602727a3194dae1e99917edf2f284dfdc66a32fd86c6fd28765d050639
harness/mirage-shared/skills/mirage-mode/playbooks/autopilot-full.md 377d6e8fa05ba21346693fc694d9fafcff3e792756c3b6efeef9b3ff2cf1e90d
harness/mirage-shared/skills/mirage-mode/playbooks/multi-phase-plan.md 8142780314d03143217689d6ca8070f3f5548cda88a63f6ad4296094504d596c
harness/mirage-shared/skills/mirage-mode/playbooks/opening-a-pr.md 10d71e5090859997bbeb7cc47cedf33b8bd374fa5b12c22b9a527a663c8af3be
harness/mirage-shared/skills/principle-never-block-on-the-human/SKILL.md 7b9298357ad6160dc85a51404b6ca33be57a90d143ba70c3cd9b896b0bbd6c0e
mirage/docs/harness/claude-code.md 985005ee2f51e1327f1115cebe091f4a457e7afd3b070330fa77a2128d902b23
mirage/skills/architect/SKILL.md aea83d7aa109eb73402182701b14c289844663ad9c8f959fedbef2df66787ce0
mirage/skills/arena/SKILL.md 160898303d589ca04ef88f1d49ec886f329c2b0d6aed6eb10191a18517afb7e4
mirage/skills/automate-me/SKILL.md 40e743d4f670670fc6dd45121014cbef59efe4d28dcf3425197aea3557c3f6e0
mirage/skills/benchmark-checklist/SKILL.md 5efd79495e3eebf3b53814861330fe812458212958f8f009492e866c329161f6
mirage/skills/blast-radius/SKILL.md 4248d03e22365207d2e5f90c9542720f80a88a6b42fd542ef88dde3cf9f9223f
mirage/skills/bro/SKILL.md aa329d0ceeeecb6822a7174ad76bb07a7826a3c52ceb6a588dec4138815084bb
mirage/skills/correct/SKILL.md e347045d00c967a0b831ef883cc6ac79d21329aa10b5968637df95de7febf0ba
mirage/skills/create-formal-verification-skill/SKILL.md 058ca77c4842d4a64d4d470030c90bf8dc92befdb818d35179f8a49e689305bc
mirage/skills/create-verification-skill/SKILL.md d353973547bf8ad8977eca645f4cd4feaed0d32f4b43d1448f906b0a76c4d694
mirage/skills/figure-it-out/SKILL.md d473888661795e1218304f61c3aeec913e05bb3c2c2959b068cc312d04dbf6ae
mirage/skills/how/SKILL.md 23d5cc79a449b9838242e7af5563aa8a4f0417bab136bbcc054b4bebc7284680
mirage/skills/in-your-own-words/SKILL.md fa8ba74e27d7be371dc270ec78bbf816411477d0dfab185356c861ac8dd413ad
mirage/skills/interrogate/SKILL.md 3f3c2e9b8cf6b180dba9f32a4aff85e5691b09805232468e37a0ba45437a9984
mirage/skills/ketchup/SKILL.md f2923ffd14f6fc778f75a47aaed1f317fb5fd00b5701ca769d6446c74106dead
mirage/skills/ketchup-video/SKILL.md 027aed9a01adf208aeac3a134f47d12f7c1e42d6fea03095aedc2bae58cdcfd1
mirage/skills/maintain-formal-verification-skill/SKILL.md 0c96f54293542d3818b68754562b338073958781a9684454611dca37592e2d2c
mirage/skills/maintain-verification-skill/SKILL.md 515c0eaa054b3f6be1b1fb06f2c2f173c80fddb58bbcac57576f89c479bc68e8
mirage/skills/mirage-help/SKILL.md 22c1bb6770606f866ffd619feee5e0027ba41550ba04139d26cfcac408d5e355
mirage/skills/mirage-mode/SKILL.md 3ea183475d9ee6ad4fdaaaad873a6b009eeb774c4bbcda1f0859d168c474b846
mirage/skills/mirage-mode/playbooks/authoring-a-skill.md f6a13a445c360b48d6cd72780ac01955f45b82826476efe0e67c7559329407aa
mirage/skills/mirage-mode/playbooks/autonomous-run.md affe9365e2a15259134ab347308ae87f038a29f0f0ed185fa1c9b0c04ff818d3
mirage/skills/mirage-mode/playbooks/autopilot-full.md 2a8856b7e11590f6faba87c11520e0a20f46c78dbfdaac5eceab48ea308bf787
mirage/skills/mirage-mode/playbooks/autopilot-stack.md 3dc6961df12a74a917571c21de482b42939b728cb4879d1852c51fd9fbabd152
mirage/skills/mirage-mode/playbooks/babysit.md 06fed1fa997c8899d7365fb0f21c0177084fcb8d0561841d2eca753660f63a85
mirage/skills/mirage-mode/playbooks/bug-fix.md eef68686ea0128d36979c39ce88f5cd5c248eb4e58f1ca3229692b9902961170
mirage/skills/mirage-mode/playbooks/eval.md 196940939bf05151705705e333ef73e12beabe8c362f4a4593aa69fe6705cb9f
mirage/skills/mirage-mode/playbooks/feature.md beb7b527049eab12052deac8a32e6ee7f6cf26e7ebffb3c3f5d6cead1ec7df7e
mirage/skills/mirage-mode/playbooks/hillclimb.md a1d71e026d648991646533539939641f33508d5a02340f5041482ddd58116216
mirage/skills/mirage-mode/playbooks/investigation.md 1009fdb6596a9c06cb93e224ec86bfb60226f2c603474c968a4f2c2983e96a69
mirage/skills/mirage-mode/playbooks/multi-phase-plan.md 98e0ed1acc5410fd23ed52cc399346c7c3f83f9f6f7068f8cc52d95ff84ab653
mirage/skills/mirage-mode/playbooks/opening-a-pr.md a14cf04833cd6a3eb899fb8814759c937294d0faa3da1ef09d568f45002026b4
mirage/skills/mirage-mode/playbooks/pause-safely.md 77968cfe5f4a71a8cd33e0ae8ffcdbd88dd693a212c240457773e6c40c96c21d
mirage/skills/mirage-mode/playbooks/perf-issue.md 0eb3130e34798cdc0971eb1b3582856cb81023ccab0abeb64301458660be15a1
mirage/skills/mirage-mode/playbooks/prototype.md 7aa1f52c691c3d46d5afc527b23f90977fce869ce33573c73c81a4c7f0cde962
mirage/skills/mirage-mode/playbooks/refactoring.md f11ff3c3ff0ea09d3ce2db0a3c11be3a3c11c279c04b83324723d0e0f984755b
mirage/skills/mirage-mode/playbooks/runtime-forensics.md 79634d9bbc1a6fef3fa5c852c1c723d525f7fab45568e9637121e4afc058405f
mirage/skills/mirage-mode/playbooks/session-pickup.md 15a6b61eeb89e2dd66ab8254f7c6807694a06eb103342983a7620f10c942ecf9
mirage/skills/mirage-mode/playbooks/shipping.md 486a6211859eeacfc9a85c7a9d2632b7dddecad189a6b2551212ef274ef1d85c
mirage/skills/mirage-mode/playbooks/trace-forensics.md a2d5e20b544835755407b9bdd945e2b595d2e5f826b44c438cbadf92e7efd797
mirage/skills/mirage-mode/playbooks/visual-parity.md 950ca51999a6454c98eee6bcbc3d1bbe501a4e3a5d5439b6f6ddc378991b256c
mirage/skills/mirage-mode/playbooks/worktree-cleanup.md 2d4d3dcc9e4ddff4770c5f2a254c7915e6bbed968861cfa0c3c45bd04f99b3a5
mirage/skills/mirage-mode/worker.md d051060527ab1649fb1e69d1e7d416950264f9955c3de3635c0d63569f1b90d8
mirage/skills/no-comments/SKILL.md 419f91adec3c6e761fe7d02dfb0204b1c13bfb42faca9a9f47798b027994f323
mirage/skills/no-prose/SKILL.md edda782f8f583271aa42cf1ff3a1f2467b757c95784caffc184aa71bbceda17c
mirage/skills/principle-attack-the-premise/SKILL.md 831e916c540f4b6b720b7472aeea6e6ef93996655e36cc2517221f6f2081b480
mirage/skills/principle-boundary-discipline/SKILL.md c02c26cca3906bfd57829535f8fa7ee9e00df037b4dbb24e5f85ec9e12710b48
mirage/skills/principle-build-the-lever/SKILL.md 753d81cf9ca2a4e9d1f057429f0c63c9c622e6022dd877ec97ec15f442076aac
mirage/skills/principle-encode-lessons-in-structure/SKILL.md 228963799189f481827d6f28065f278bc2008ffa37030b1234cbd5814d36b9e9
mirage/skills/principle-exhaust-the-design-space/SKILL.md 2de83d99f93f60ec6313455b0bc9aa9f0bfb93dd59f414f403691322db00d4db
mirage/skills/principle-experience-first/SKILL.md 58903529d733b1c1a7c9ccf127d45ef3c7d0d9f0b81164a4dc6b80efe6f2912b
mirage/skills/principle-explain-the-number/SKILL.md e6a3f00991f4949cf18a0b5c77dd3126ca4402b8553f88c9c7905e577512676e
mirage/skills/principle-fix-root-causes/SKILL.md 79afd7e67d8951203231f6f1ccfc7b4a1f30d8d6cdb68e92755c80012414dbeb
mirage/skills/principle-foundational-thinking/SKILL.md 5c63eecf4b83ea5a99eda7a95a96cac0929d2dce7393d7089c83917bc12cf820
mirage/skills/principle-guard-the-context-window/SKILL.md af0b9dd70b43628ce4a59a4d332e9d9ad055084e460f430e7a757495c627e81a
mirage/skills/principle-laziness-protocol/SKILL.md 1be6e7a435f26a75a76eb848b9c3d611b9977d0f5822361753244da25ca3ca45
mirage/skills/principle-make-operations-idempotent/SKILL.md 76ad0a99b6ff2a05a159accfeee48412d62f62774eb8d05bbff26a1f3aa3eab5
mirage/skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md 580ad9bb1a0994ecb924321ba49efc38a2f85c64e22c76fb133f57a78272a2e6
mirage/skills/principle-minimize-reader-load/SKILL.md 22d27deffb0a3726858d0d4b02d71acd4a3eb4d44e218bc89b66e49dc9823937
mirage/skills/principle-model-the-domain/SKILL.md 97c6214dc6a18b93177dda6429185a8640878b36ddee6ec9400c23a0eb9be2d8
mirage/skills/principle-never-block-on-the-human/SKILL.md 05030a7a083c337676f793881b4e93cd218e8f1dd676529f56e6ac1d3efb8d1f
mirage/skills/principle-outcome-oriented-execution/SKILL.md 10eb91633aa570355ba4bb37088fcade2b22e498df7a58edc749e65bc5a78e2d
mirage/skills/principle-prove-it-works/SKILL.md 3d6c482e341974cfcb8d19ebf66fb1d4274d8673af35e36d3c231a6aa9e03f25
mirage/skills/principle-redesign-from-first-principles/SKILL.md 170e0a658783e43fee8ec5a8c2422a4abb8f69cef621dd1819a95910b8207034
mirage/skills/principle-separate-before-serializing-shared-state/SKILL.md 2e5625d686b657e0b607c329fd8043bf50261b808239308fe4c6776e2817e95a
mirage/skills/principle-sequence-verifiable-units/SKILL.md ab0cc331cf317c07bb0ed6dd13ee9f618338b36e4e851521977bc5c4a8d429e1
mirage/skills/principle-subtract-before-you-add/SKILL.md 8c93bb9d1a7f38e2ef37655d93f0e790fa59903105af3d500cc8a663ebe45f3f
mirage/skills/principle-test-behavior-not-implementation/SKILL.md 42afc1a2c7176363b6410cfde06a9fd3e96f5022ba86bdb8de4838ad65c2442d
mirage/skills/principle-type-system-discipline/SKILL.md 9cd1ce345bc9d666c73c64c89c89164217b659aa4c4dde5600cbbe6f6e775461
mirage/skills/recall/SKILL.md 93786928a3f6c39da23b5fcfa992a4dcca284062e84969e6274359320e3ef499
mirage/skills/reflect/SKILL.md 6f6952f91514dc86257830da93a446c732a1af906f6acd5e5783dc587a29031e
mirage/skills/reframe/SKILL.md 1e2e8a11da838c9169dae6fb71257041cf4e91d58862d1629354648b9bd458f3
mirage/skills/setup-mirage/SKILL.md 6154674edc2acd9be70cf71a70e463c6e89a61854264e6f3ea317beb0a5d5085
mirage/skills/sharpen/SKILL.md aac4f8e6a1ffd70e3763314db37d3c2eb0cfea08bc63e98907aca6dae0343031
mirage/skills/show-me-your-work/SKILL.md 1b8bbfc9d2ee4448b746b1384f503ce01e27a8697e615d892672f22044b939ab
mirage/skills/statechart/SKILL.md 2797da48cd8378b4667fca315d535f21340872763934db950b120ebb578f9e47
mirage/skills/swarm/SKILL.md e8f618e8e9102de3317e6a2dbc6b8089af08221fa125978244e4e1ea636204c8
mirage/skills/tdd/SKILL.md eeb868e2dfebee528d730a67d7b17498fac4bb85dec2e38bc5c5176aca4d5d2f
mirage/skills/teach/SKILL.md 2c17f3c0a79536ca2fa3c20983def027ffd8abb4063d9bb3c97778b77557600d
mirage/skills/technical-writing/SKILL.md 0a620885599cdde5a0a31fa39878144c10f61c894b56bf4a9ff779496e718b14
mirage/skills/typescript-best-practices/SKILL.md ec1dac086d3708e5940d45d250c30a37dd953b4e3cb2ca0692f5851d7a039e27
mirage/skills/unslop/SKILL.md 2b823fd069e031c1420180be8e0d4f5e2fd25bf2c428049e5c835c59a489b5e0
mirage/skills/why/SKILL.md 6b65b3180f1f1bd3b696d7933daf900747410c82931d220a3f57a98addb1c0fd
scripts/generate-mirage-harness-trees.mjs 7c4ae5ac361d14150e607c4260abf95e452433b4da98faf44f40768aa6854be6
docs/06-how-mirage-works.md absent
docs/07-reference.md absent
docs/diagrams absent
```
