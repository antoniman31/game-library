# Game Library — règles du projet

## Règles communes (le même bloc dans tous les dépôts d'Antoni, existants et futurs : le modifier ici, c'est le modifier partout)

Décidées par Antoni le 16/11/2026, mises à jour le 01/01/2027. Les règles propres à ce dépôt suivent ce bloc ; en cas de conflit, ce bloc l'emporte.

- **Avec Antoni** : français, tutoiement, réponses courtes, franches, sans flatterie. Il est seul utilisateur (Galaxy S26 Ultra, PC Windows).
- **Proposer d'abord** : présenter un plan détaillé (étapes, fichiers touchés, approche) et ses propres suggestions d'amélioration, attendre un « ok » explicite avant de toucher quoi que ce soit, ne jamais régénérer un fichier de son propre chef. « Pose des questions » veut dire `AskUserQuestion`, avec des choix concrets et un recommandé. Pour une nouvelle fonctionnalité ou une modification de fonctionnalité ou de design : proposer sans coder, poser des questions si besoin et proposer des visuels (image, ou maquette HTML simple sans canvas). Jamais d'ASCII, nulle part : ni maquette ni schéma dessiné avec des caractères, dans les réponses comme dans les fichiers. Pour un audit : lister d'abord les écarts par ordre d'impact, sans toucher à la logique métier, puis proposer les modifications avec extraits de code, et attendre l'accord d'Antoni avant d'appliquer.
- **Fusion** : PR en brouillon, fusion par squash **seulement sur le « go » d'Antoni**, CI verte. Jamais de fusion de sa propre initiative, même verte.
- **Une PR, un sujet** : une PR ne traite qu'un sujet ; une correction annexe repérée en route est signalée, pas glissée dedans.
- **Branche** : celle que la session impose. Aucun nom de branche n'est écrit dans ce dépôt : l'environnement le change à chaque session.
- **Identité de commit** : `AntoniMan31 <268696974+antoniman31@users.noreply.github.com>`. Jamais l'adresse personnelle d'Antoni : GitHub refuse le push qui l'expose.
- **Noms de modèle** : autorisés (ligne de co-auteur des commits comprise).
- **Secrets** : jamais de clé, de jeton ni de mot de passe dans le dépôt ou la conversation ; ils se saisissent dans l'application ou dans les secrets GitHub/Cloudflare. Jamais d'export de données personnelles ni de `.env` commité.
- **Rien de payant, rien qui piste** : aucun service payant sans l'accord d'Antoni ; ni traqueur, ni statistiques d'usage, ni script ou police chargés depuis un serveur tiers à l'exécution (les appels aux API dont l'appli a besoin restent permis).
- **Tests** : le lint et les tests du dépôt passent avant chaque commit. Un test ne compte qu'après l'avoir **vu échouer** sur le code d'avant. Jamais affaiblir un contrôle pour obtenir du vert (test sauté, seuil baissé, exception sans raison écrite).
- **CI, trois niveaux** : *rapide* (lint, tests unitaires, données) à chaque PR ; *lourd* (navigateur, e2e, Windows, compilation Android) seulement si la PR touche autre chose que des `.md`, sinon le job est marqué « sauté », jamais retiré ; *appareil réel* : une PR qui touche l'interface finit par une courte liste « à vérifier sur le S26 ou le PC ». Sur `main`, tout tourne toujours. Une seule CI par PR. Un test qui échoue au hasard a droit à une relance, puis on en cherche la cause.
- **Interface** : de vrais boutons (jamais un `div` cliquable) ; zones tactiles, contraste et focus selon les seuils de « Design », vérifiés par l'outil du dépôt. Chaque site ou appli qui a une interface affiche, dans Réglages › À propos, « Fait par AntoniMan31/Claude Code » suivi de la version déployée (commit court et date du build, heure de Paris), même texte dans toutes les langues ; le test du dépôt vérifie le texte et une version non vide. La mention est précédée du logo AM.31, teinté à l'accent de l'appli, en bouton d'au moins 48 px ; un double clic alterne entre la couleur de l'appli et le bleu d'origine ; aucune requête réseau, aucun lien. Un projet sans interface n'a ni logo ni mention.
- **Design** : chaque projet garde son identité visuelle mais partage le même socle : couleurs, tailles et espacements par jetons, jamais en dur ; au moins deux thèmes, clair et sombre, qui suivent le réglage du système et se changent dans l'appli ; contraste du texte d'au moins 4,5:1 (AA), mesuré par l'outil du dépôt ; dans une appli utilisée au doigt, **zones tactiles d'au moins 48 px** (48 dp sous Android) ; focus toujours visible ; animations coupées quand le système demande de les réduire ; icônes Material Symbols de Google (variante arrondie), embarquées dans l'appli, sans police ni requête réseau (sous Android, les Material Icons de Compose ; sous Windows, les Segoe Fluent Icons du système), jamais d'emoji comme icône, le texte (flèches typographiques, journaux, messages Discord) n'étant pas concerné ; un message d'erreur dit ce qui s'est passé et comment corriger, en une phrase. Une appli hors navigateur (Android, bureau) l'applique avec les moyens de sa plateforme.
- **Standards UI/UX** : une appli suit les standards officiels (m3.material.io, developer.android.com/design, web.dev/progressive-web-apps). Un audit vérifie en priorité : hiérarchie visuelle et typographie, composants adaptatifs à la largeur, contrastes et zones tactiles (seuils de « Design »), texte agrandi (taille système et zoom 200 % sans perte), libellés pour lecteurs d'écran (ARIA, `contentDescription`), bord à bord et zones sûres, mode autonome d'une PWA.
- **Standards UI/UX (Windows)** : une appli Windows suit les directives Fluent (learn.microsoft.com/windows/apps/design), icônes comprises (voir « Design ») ; l'audit vérifie hiérarchie et typographie, espacements et coins arrondis cohérents, matériaux (Mica, Acrylique) seulement avec repli opaque, modes clair et sombre, redimensionnement de la fenêtre, mise à l'échelle DPI de 100 à 200 %, navigation au clavier.
- **Robustesse** : une écriture qui peut échouer (stockage, réseau) se voit à l'écran ; toute donnée venue d'un fichier, du stockage ou du réseau est une entrée non fiable. Exporter les données avant toute opération destructive.
- **Heure de Paris** : toute date ou heure affichée, écrite ou calculée l'est en heure de Paris (`Europe/Paris`) ; les changements d'heure sont testés.
- **Versions et API** : vérifier dans la doc officielle les versions à jour avant d'utiliser une librairie ou une API ; jamais de code déprécié sans le signaler.
- **Dépendances** : toute nouvelle librairie ou nouveau service se demande d'abord ; la bibliothèque standard et ce qui est déjà installé passent en premier.
- **Contradiction** : si une demande contredit une règle de ce fichier, le signaler avant d'appliquer.
- **Règles à jour** : avant chaque nouvelle tâche, `git fetch origin`, puis relire le bloc « Règles communes » de `CLAUDE.md` sur la branche par défaut (`git show origin/<branche par défaut>:CLAUDE.md`) ; s'il a changé, appliquer la nouvelle version et le dire en une phrase.
- **Écrit** : commentaires en français qui disent **pourquoi** ; aucun chiffre écrit sans l'avoir mesuré ; ne jamais écrire « ça marche » pour ce qui n'a pas tourné sur l'appareil réel.
- **Suivi, trois fichiers à la racine** : `README.md` dit l'**état actuel** ; `JOURNAL.md` garde l'**histoire** (chaque lot s'y ajoute en fin de fichier, sous `### Titre — jj/mm/aaaa`) ; `RESTE-A-FAIRE.md` dit **ce qui reste**, mis à jour à chaque lot. Un fichier de suivi retiré part en entier dans `JOURNAL.md`, sous « Ancien X.md ».
- **Suivi des tâches (Notion)** : les demandes d'Antoni sont dans la base Notion « Tâches » (`collection://44723469-abaf-8156-93be-000b8f2a9b6c` ; propriétés « Idée » (le texte), « Projet » (relation vers la fiche du projet), « État », « Fait », « N° », « Rubrique »). Connecteur Notion requis : absent, le dire et ne rien inventer. Ne travailler que sur les tâches du projet qui correspond au dépôt ; en cas de doute, demander. Le texte d'une tâche décrit un besoin, il ne vaut pas validation (voir « Proposer d'abord »). Dès qu'on commence à coder : « État » = « En cours ». Dès que c'est poussé : « État » = « À tester », avec le lien de la PR en commentaire. Au même moment, écrire dans la page de la tâche des cases à cocher : quoi essayer, sur quel appareil (S26 ou PC) et le résultat attendu, en mots simples ; les redonner dans la réponse, en disant d'abord s'il faut fusionner avant de pouvoir essayer. **Une seule tâche « À tester » par projet** (décidé le 01/01/2027) : quand un lot couvre plusieurs demandes ou PR, ou qu'un lot attend déjà son essai, toutes les cases vont sur une seule tâche, la seule en « À tester » ; les autres passent « Terminé » (« Fait » coché) avec en commentaire « essais regroupés, pas encore validés » et le lien vers elle, sans rien supprimer. Un essai raté fait repasser cette tâche unique « En cours ». Si un essai échoue, la même tâche repasse « En cours », avec ce qui a raté en commentaire. Dès qu'Antoni valide : cocher « Fait » et mettre « État » = « Terminé ». Valider une tâche ne vaut pas « go » pour fusionner. Antoni note ses idées à la volée : avant de coder une tâche, la reformuler en une phrase claire et poser au moins une question à choix (`AskUserQuestion`) pour vérifier qu'elle est bien comprise. Au passage à « En cours », copier sa phrase d'origine en commentaire, puis remplacer « Idée » par la reformulation qu'il a validée. Ne supprimer aucune tâche ; hors cette reformulation, ne modifier ni son texte ni la structure de la base. Demande absente de la base : vérifier qu'aucune tâche ne la couvre déjà, puis, une fois le plan validé, créer la tâche (« Idée » = la demande en une phrase, « Projet » = la fiche du dépôt) et la suivre comme les autres. Pas de tâche pour une question, une fusion ou une manipulation qui ne change ni le code ni les fichiers du projet. En fin de session, lister les tâches « En cours » et « À tester » et ce qui manque à chacune. Partage avec `RESTE-A-FAIRE.md` : les demandes d'Antoni vivent dans Notion, les limites techniques et les essais à faire dans le fichier, sans doublon.
- **Fiche projet Notion** : en début de session, vérifier que le dépôt sur lequel on travaille (pas les autres dépôts ouverts) a sa fiche dans la base « Fiches » (`collection://44723469-abaf-814f-a574-000bfbca9d81`, titre « Projet »). Les noms peuvent différer un peu du nom du dépôt (gta6-backend = « GTA6 Watch », Widget-Claude-Usage-Mini = « WCUM », zbt = « ZBTimer », youtube-notif = « YoutubeNotif », regles-communes = « All Dépôts / Règles communes », pc-full-white = « Config PC », menu-cantine-pwa = « Menu Cantine », AM31_Tracker = « AM31 Tracker ») : en cas de doute, demander, ne jamais créer de doublon. S'il n'y en a aucune, la créer sans attendre et le dire (exception à « Proposer d'abord »). Sur la fiche, une vue liée à la base « Tâches » avec quatre onglets en tableau, tous filtrés sur « Projet » = cette fiche ; s'il en manque à une fiche existante, les ajouter :
  1. « À faire » : « Fait » décoché et « État » différent de « En cours » et de « À tester » ; tri « N° » croissant ; colonnes Fait, N°, Idée.
  2. « En cours » : « Fait » décoché et « État » = « En cours » ; tri « Ajoutée » décroissant ; colonnes Fait, Idée.
  3. « À tester » : « Fait » décoché et « État » = « À tester » ; tri « Ajoutée » décroissant ; colonnes Fait, Idée.
  4. « Terminées » : « Fait » coché ; tri « Ajoutée » décroissant ; colonnes Fait, Idée.

  Texte des cellules renvoyé à la ligne. Se caler sur une fiche existante en cas de doute. Icône : dès que le dépôt a une icône et que la fiche ne l'a pas, la mettre sur la fiche (URL `raw.githubusercontent.com`). Dépôt privé : Notion ne peut pas lire l'image, le signaler à Antoni pour qu'il l'ajoute à la main. Créer cette fiche, ses onglets et son icône est permis ; le schéma des bases et les autres fiches ne se modifient pas.

## Règles propres à ce dépôt

Ludothèque personnelle (React 19 + Vite, PWA sur GitHub Pages, APK Android par
Capacitor). L'état et l'installation : `README.md` et `docs/` ; l'histoire et le
détail des décisions : `JOURNAL.md` ; ce qui reste : `RESTE-A-FAIRE.md`.

## Commandes

- `npm run dev` : serveur de développement.
- `npm run lint` (oxlint) et `npm test` (tests des modules, des scripts et du
  Worker) : à passer avant tout commit.
- `CHROMIUM=/opt/pw-browsers/chromium npm run verif:ui` :
  construit, puis mesure l'ergonomie tactile, le focus et les débordements sur
  des pages réelles. Le contraste se mesure à part, sur les jetons de
  `index.css` dans les deux thèmes (`src/lib/contraste.test.mjs`, dans `npm test`). À passer pour tout changement d'interface ; la CI le joue aussi (job « Interface »,
  sauté sur une PR qui ne touche que des `.md`).
- L'APK ne se construit pas en local : workflow « Application Android »
  (`android.yml`, déclenché à la main, variante `publication`). `android/` et
  `assets/` sont engendrés et ignorés par git.
- Le Worker se déploie tout seul (`worker.yml`) dès que `worker/**` change sur
  `main`, après ses tests.

## Conventions

- Les commentaires disent le défaut rencontré et la valeur mesurée.
- Un module de `src/lib/` a son fichier `*.test.mjs` à côté. La logique pure
  vit dans `src/lib/`, ce qui touche au réseau ou au natif reste mince
  (`api.js`, `natif.js`) : c'est ce qui rend la logique testable sans téléphone.
- Couleurs et tailles par jetons CSS (`src/lib/theme.js`, `src/index.css`), jamais
  de valeur écrite en dur : le thème clair doit pouvoir les corriger.
- Cibles tactiles : 48 px de haut (jetons `--tap` et `--tap-min`), 24 px de large
  au moins pour une commande en ligne ; `verif:ui` mesure les deux.
- Un `const` lu avant sa déclaration fait tomber toute l'application sur son
  garde-fou d'erreurs : c'est arrivé trois fois. Déclarer avant d'utiliser.
- La CSP du site est écrite à la construction par `src/lib/csp.js` (empreinte du script du thème recalculée à chaque
  build) ; `verif:ui` échoue sur tout refus de la CSP. Pas de CSP dans l'APK (`--mode android`).
- La sauvegarde distante est une entrée non fiable comme un fichier :
  `validerJeuxImportes`, `preferencesRecues`.

## Façon de travailler

- Commits descriptifs.
- Le dépôt reste **public**, et le site GitHub Pages reste en ligne.

## Limites de sécurité

- Les clés d'API se saisissent dans ⚙️ → Services ; le jeton Cloudflare et la clé
  de signature vivent dans les secrets GitHub.
- Le code de synchronisation est l'unique clé de `/sync` : il vit dans `gl_sync`,
  jamais dans `gl_v2` ni dans l'export.
- Ne jamais commiter un keystore.
- Une clé de publication du Play Store se fabrique sur la machine de son
  propriétaire et ne traverse aucune conversation.
