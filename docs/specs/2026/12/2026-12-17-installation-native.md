# Installer Mirage sans cloner le dépôt

Le README et les guides imposent un répertoire de développement. Chaque utilisateur doit pouvoir installer Mirage depuis GitHub avec son client, puis lancer sa première tâche sans configurer les rôles.

## Parcours retenus

Le README en anglais donne un bloc par client. Les guides réservent les chemins locaux aux contributeurs. Le client gère le téléchargement et les confirmations.

- Codex et Claude Code ajoutent le catalogue GitHub `Acrazie/mirage` puis installent `mirage@mirage`. Le catalogue prend le nom `mirage` dans les manifestes Codex, Claude Code et Cursor. Le plugin conserve le nom `mirage`. Si le nom est déjà pris, vérifier la source avant toute action. Ne pas remplacer un catalogue.
- Antigravity utilise `agy plugin install` avec l’URL GitHub du sous-dossier `harness/mirage/antigravity` sur `main`, pas la racine du dépôt.
- Cursor utilise la recherche par URL Git du client compatible et le catalogue Cursor. Distinguer les versions et interfaces prises en charge. Ne pas prétendre que Mirage figure dans un catalogue officiel.

Aucun nouvel installateur, migration automatique de réglages ou publication de paquet. Le modèle de PR existant reste inchangé. Si un client ne charge pas le bon paquet, suspendre ce parcours avant de proposer un changement de distribution.

## Compatibilité

Supprimer les mentions de distribution locale dans les libellés des catalogues. Aligner la validation, les aides, le contrôle d’installation Codex et les scénarios. Ne pas réécrire les spécifications historiques. Antigravity ne dépend pas du nom de catalogue.

Séparer la migration du premier démarrage. Expliquer que `mirage-local` ne devient pas automatiquement `mirage`. Identifier la source, la portée et les réglages existants avant de changer de catalogue. Ne jamais activer deux copies, écraser un conflit ou supposer le transfert des autorisations. Documenter le retour à l’ancienne source conservée. Si une étape sûre manque, s’arrêter. Les nouvelles commandes publiques dépendent de la présence des nouveaux catalogues sur la branche par défaut.

## Critères de réussite
- AC-01. Relire le README et les guides générés. Chaque parcours indique où installer et comment invoquer Mirage, sans clone manuel, copie de fichiers, compilation ou setup imposé. Vérifier la synchronisation avec le générateur du dépôt.
- AC-02. Comparer les instructions aux références officielles. Depuis un dossier vide avec des profils jetables, vérifier que les clients disponibles installent le paquet attendu et le reconnaissent. Distinguer validation, installation et invocation. Signaler toute interface non testée.
- AC-03. Vérifier dans le diff que le nom du plugin, les commandes d’invocation et les autorisations restent inchangés. Vérifier que les instructions ne demandent ni écrasement ni suppression en cas de conflit.
- AC-04. Vérifier les trois catalogues et leurs cibles par le validateur du dépôt. Le contrôle doit refuser un ancien nom dans un catalogue candidat. Vérifier que les aides et le diagnostic distinguent une ancienne installation du nouveau catalogue.
- AC-05. Dans des profils jetables, comparer installation neuve, ancien catalogue et homonyme étranger. Pour chaque migration prise en charge, partir d’une ancienne copie active et réussir la transition avec accord. Dans une nouvelle session, prouver par AC-14 et AC-18 que seule la nouvelle copie fournit le mode et l’aide. Vérifier les réglages préservés et la possibilité de restaurer la source précédente inactive. Un refus sûr ou un retour arrière ne valide pas ce cas positif. Avant fusion, distinguer la preuve sur candidat de la preuve distante après fusion.
- AC-06. Contrôler dans les aides, README et pages de démarrage issues du générateur que la première tâche précède les options. Sur chaque client, invoquer aussi l’aide native en premier dans un profil vierge sans réglage de rôles. Demander comment lancer une première tâche. Exiger une réponse directement utilisable avec la commande du client, sans question sur les modèles ou le budget, sans lancer setup ni écrire de configuration. Vérifier la trace de l’aide comme pour le mode en AC-14 et les événements de AC-18. La configuration reste accessible sur demande explicite. Antigravity hérite du modèle et son setup se limite à un diagnostic. Codex réserve les rôles au projet avec accord. Cursor et Claude Code ne doivent pas imposer de personnalisation.
- AC-07. Pour chaque catalogue, comparer la source et le chemin résolu au paquet du bon client. Refuser un paquet valide mais destiné à un autre client. Contrôler dans une session neuve que le mode et l’aide proviennent du bon paquet. Un ancien catalogue seul ne prouve pas une nouvelle installation. Si les deux existent, vérifier la copie active et signaler toute ambiguïté.
- AC-08. Comparer les sources, activations et paramètres avant et après conflit ou échec. Un homonyme étranger impose un arrêt sans modification. Ne désactiver une ancienne copie qu’avec accord et possibilité de restauration. En cas d’échec, désactiver la nouvelle copie avant de rétablir l’ancienne. Si la restauration n’est pas vérifiable avant migration, conserver l’installation initiale. En cours de récupération, appliquer AC-15. Vérifier une seconde installation sans doublon. Une interface indisponible ou une URL non testée reste explicitement non validée.
- AC-09. Comparer les SHA-256 du paquet attendu à la révision testée avec ceux des fichiers actifs, y compris le mode, l’aide, l’adaptateur applicable et chaque dépendance utilisée, même hors diff. Tester un cache valide puis deux caches de même version, l’un périmé, l’autre mêlant aide à jour et mode ou playbook obsolète. Refuser les deux derniers. Une provenance inaccessible reste non vérifiée. Conserver les chemins relatifs des trois catalogues et le type local de la source Codex. L’invariant AC-10 du scénario historique reste propre au changement d’origine. Pour ce sujet, seuls les textes d’installation, d’aide et de démarrage de Cursor ainsi que les instructions d’installation de mirage/docs/harness/claude-code.md peuvent changer dans mirage/.
- AC-10. Inclure les copies Cursor manuelles, le chargement temporaire Claude Code et les copies de projet Antigravity dans le contrôle des portées de AC-08. En cas de chevauchement, identifier le fournisseur effectif avant activation ou s’arrêter.
- AC-11. Les scénarios couvrent séparément Codex, Claude Code, Cursor et Antigravity. Pour chacun, consigner interface, version, URL, révision, racine attendue et observée, puis preuve d’invocation. Distinguer test du candidat et installation distante sur la branche par défaut. Un échec bloque le parcours. Une preuve absente interdit de déclarer ce parcours validé et l’objectif global terminé. Une PR peut documenter ce qui reste à vérifier après fusion. Ne pas fusionner pour obtenir cette preuve.
- AC-12. Avant de désactiver la copie initiale, vérifier que la source de secours expose encore l’ancien nom et le paquet attendu à la révision conservée. Tester un répertoire mis à jour sur place qui déclare désormais mirage. Dans ce cas, arrêter la migration sans écriture.
- AC-13. Séparer les scénarios d’installation des scénarios historiques de conception. Vérifier le marqueur Design checkpoint uniquement pour les paquets générés, jamais comme condition Cursor. Sur chaque client, sans setup, faire lire par le mode un fichier témoin contenant MIRAGE_OK et exiger cette valeur en réponse, sans modification du projet ni configuration de rôles.
- AC-14. Pour les quatre clients, réserver la preuve d’acquisition publique à la branche par défaut après fusion. Avant fusion, tester le candidat local isolé sans prétendre prouver le téléchargement. Exiger une trace native de l’invocation du mode liée au fichier actif et absente du contrôle sans Mirage. Ajouter une valeur aléatoire au témoin à restituer. Sans trace exploitable, classer l’invocation non vérifiée.
- AC-15. Simuler séparément l’échec après désactivation de l’ancienne copie et après activation de la nouvelle. Vérifier la restauration du fournisseur, des réglages et de l’activation puis réussir une invocation de l’ancienne copie dans une nouvelle session. Tester aussi un échec et une absence de confirmation de désactivation de la nouvelle copie. Ne jamais réactiver l’ancienne tant que l’inactivité de la nouvelle n’est pas confirmée. Si une étape de récupération échoue ou reste incertaine, arrêter les écritures, préserver les sources et signaler les états connus, inconnus et la restauration incomplète. Vérifier ces arrêts avec AC-18, y compris en cas d’échec de réactivation de l’ancienne copie.
- AC-16. Une demande de diagnostic seul dans Codex s’arrête au constat, sans outil de rôles ni question de configuration. Vérifier les cas nouvelle installation, ancienne seule, conflit et client indisponible.
- AC-17. Distinguer une session qui exécute l’ancien setup du test des instructions candidates sur des sorties de diagnostic contrôlées représentant l’ancien état. Identifier la source réellement exécutée. Ne jamais présenter la simulation comme une invocation native.
- AC-18. Observer la suite ordonnée des événements de fichiers, d’outils et d’activation pendant les essais, y compris les écritures annulées. Une double activation même temporaire ou une écriture interdite suivie d’une restauration invalide le test. Sans observations suffisantes, le résultat reste non vérifié.

## État de la revue

Revue indépendante favorable du lot mirage-review-qj3v49ap en lecture seule. Le relecteur a lu le corps et toutes les sources du manifeste. Empreintes revérifiées. Aucun point bloquant sur la migration réussie, la restauration incomplète, le cache mixte et l’aide au premier usage.

Deux recommandations de vérification non bloquantes retenues pour les essais. Distinguer les migrations de catalogue Codex et Claude Code des conflits de copies manuelles. Pour chaque client, justifier les cas sans objet. Isoler les cas où seul le mode puis seul un playbook est périmé.

La revue porte sur la conception. Elle ne prouve ni installation native ni acquisition distante. Accord humain et autorisation d’implémentation en attente.

Manifeste SHA-256 : 826ebe5d1a439634cfa8e8ef2088c806bddae75195dce79ede3df53e137f7f27

```text
docs/specs/2026/12/2026-12-17-installation-native.md 134d3ec052eeeaa3f84e7b88130e9f32ac8ed42e8b0e75be2e6de11d3797450d
README.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e a8962d576501cf224a860202befe7c4843c859d7924623745a5ba302711b7681
mirage/docs/guide/01-setup.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 875925dbc75a7032e79c03e3db9e76bf88a6c37ec5f6aa67ceae46e1aed1f511
mirage/docs/harness/claude-code.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 7a6172b791d99fc12cc810c46165514a834c678b772f3e55f4c067ad4f19d37c
harness/mirage-codex.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e b84d364e5cbb4dc0f31b12eb4db1a704ec95e389688554b5c1608a52dcf98576
harness/mirage-antigravity.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e fd0d240912c934464ace909ba89e10a45a0964542870355c086b77d0dda2bcee
.agents/plugins/marketplace.json 9230e9dfaa224785899ebe2fad4b43c3d09d305e 012fc2c5e8815c0ca6980c1ce76f241ca42b8e6530b8d1e87856b056f23fd89f
.claude-plugin/marketplace.json 9230e9dfaa224785899ebe2fad4b43c3d09d305e 757a53109fe9e9fd92ea3378a1d7055777c97d91d2fb344625bda0c3f686c68b
.cursor-plugin/marketplace.json 9230e9dfaa224785899ebe2fad4b43c3d09d305e f6fa1877878ebd6168b47d8cfe96bfc28e7f92156cb30546b0885205fdcf9fb3
harness/mirage/antigravity/plugin.json 9230e9dfaa224785899ebe2fad4b43c3d09d305e 7032b899afc42b954c5a917097314c6d437c8976d56b945b36d04331e1aa40eb
scripts/generate-mirage-harness-trees.mjs 9230e9dfaa224785899ebe2fad4b43c3d09d305e d3be562f5ec4eb7dce21828ac09176989c3486d5aeed4b83400cdfc447a03c98
harness/mirage/antigravity/docs/guide/01-setup.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 783b39103ec36e2b4c94b5a4547aa8d0e45202b3ea8cb3a89c117016391d29c7
harness/mirage/claude-code/docs/guide/01-setup.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 87fb7021d8ec76580218d18b30328b1a49a5d67645a98c7ac7b3ff666ee7b42e
harness/mirage/codex/docs/guide/01-setup.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 0ff37d6e019b818daa33f85487390a6758afd627001cad7785a7eb7d0163b653
harness/mirage/antigravity/docs/harness/antigravity.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e fd0d240912c934464ace909ba89e10a45a0964542870355c086b77d0dda2bcee
harness/mirage/claude-code/docs/harness/claude-code.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e a4208736d9929dc6dee62694b2dadabb26443362fe1257e2324794b3a5e15c53
harness/mirage/codex/docs/harness/codex.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e e86b2aa43d7b1a4bdfece12e5fc9445aace627da25a8a9edb7cebd8fee8bfcb8
mirage/README.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 66f78998d88f42652f84c51741bd98053ffab26e5b74c19464d247b479574d21
mirage/skills/mirage-help/SKILL.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 38266857be0e47240288a8e45517549995566933784b7ee0143acfc17d4bb975
harness/mirage-codex/setup-mirage.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 9a309a987e9123a7b2393ca5446d807dd4d6be91a0e28aeeb80cb17bed4e774a
harness/mirage/codex/skills/setup/SKILL.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e 67038adb61386f010b829e327b28eeb7da08965b9349de9a772a3ecdf22f69c8
harness/mirage-design-testing.md 9230e9dfaa224785899ebe2fad4b43c3d09d305e f484c8b96db13ca81fa4fed242a3bd79ac1c26ca81eed6b63913c4dafa07bf3a
scripts/validate-plugins.mjs 9230e9dfaa224785899ebe2fad4b43c3d09d305e f0fce7d4f92109f2b5b1e828ad6335a9550b1059035a5ce77bf538d0012a71af
```
