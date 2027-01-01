# Game Library — Journal de développement

Ce document retrace l'intégralité de la construction du projet : la chronologie, les
décisions et leurs raisons, les bugs rencontrés et leurs causes réelles, ainsi que les
approches essayées puis abandonnées.

Il complète les deux autres documents :

| Document | Rôle |
|---|---|
| [`README.md`](README.md) | Comment utiliser et configurer l'application |
| [`RESTE-A-FAIRE.md`](RESTE-A-FAIRE.md) | Ce qui reste à faire |
| **`JOURNAL.md`** | **Comment on en est arrivé là, et pourquoi** |

---

## 1. Ce qu'est le projet

Une bibliothèque de jeux vidéo personnelle (Xbox / Switch) : catalogue, prêts,
statistiques, et enrichissement automatique des fiches depuis plusieurs bases
publiques.

> Le projet a longtemps suivi la **progression** et le **temps de jeu**, chronomètre
> de session compris. Les deux ont été retirés — voir la phase 9. Ce document garde la
> trace de cette période, puisque c'est son rôle.

**Contraintes fixées dès le départ, jamais remises en cause :**

- **Aucun backend applicatif.** L'application est entièrement statique et les données
  vivent dans le `localStorage` du navigateur. Le Worker Cloudflare ajouté plus tard
  ne fait que relayer et stocker : il ne connaît rien du domaine.
- **Français partout** : interface, descriptions, titres de jeux.

> La contrainte « un seul fichier » a tenu jusqu'à la phase 9, où `App.jsx` avait
> atteint 1 560 lignes et 136 Ko. Elle a été abandonnée, pas oubliée.

**Résultat** : https://antoniman31.github.io/game-library/ — PWA installable, déployée
automatiquement à chaque push.

---

## 2. Chronologie

### Phase 1 — De l'artefact au projet Vite

Le projet démarre comme un composant React autonome (un artefact Claude), sans
infrastructure. Première étape : créer un vrai projet autour.

- `npm create vite` (template React), fichier renommé en `src/App.jsx`.
- Le composant n'importait que `react` et exportait déjà `export default function App()` :
  aucune adaptation d'import n'a été nécessaire.
- **Premier ajustement non trivial** : le `index.css` par défaut de Vite centre le contenu
  et plafonne `#root` à 1280 px, ce qui cassait la mise en page pleine largeur. Remplacé
  par un reset minimal.
- Le fichier a ensuite été remplacé par une v2 plus complète (72 Ko), toujours sans
  dépendance externe.

### Phase 2 — Refonte de la fiche de jeu

La fiche dépliée était devenue trop longue. Réorganisation en deux temps :

1. **Accordéons repliés par défaut** : « 📤 Prêt », « 🔗 Liens & contenu », « 📝 Notes ».
   Restent visibles hors accordéon : genres, statut, bloc « Temps de jeu ».
   Un seul accordéon ouvert à la fois.
2. **Suppression de fonctionnalités** jugées inutiles : la note /10 (et le tri associé,
   et la section « Mes top jeux » des stats) ainsi que les champs tag et progression.
   Les champs correspondants ont été **conservés dans le modèle de données** pour ne pas
   casser les sauvegardes existantes — ils sont simplement absents de l'interface.

Autres ajouts de cette phase : bouton « Supprimer », description repliée à deux lignes
avec un « Lire la suite », boutons **+** et **−** pour la saisie manuelle du temps de jeu.

> **Un cas instructif** : le bouton « + » du temps manuel avait été signalé comme
> non fonctionnel. Après reproduction dans le navigateur, la chaîne d'état marchait
> parfaitement (2 h 30 → +1 h 15 → 3 h 45). Le vrai défaut était ailleurs : les champs
> étaient contrôlés avec une valeur `0`, si bien qu'en tapant « 2 » on obtenait « 02 » ou
> « 20 », et un champ vidé pouvait produire `NaN` et empoisonner le total silencieusement.
> Correctif : champs vides par défaut (`value={manH || ""}`), parsing borné et sûr,
> et bouton neutre si la saisie est nulle.

### Phase 3 — Les descriptions françaises : trois tentatives

C'est le fil rouge le plus long du projet, et celui qui a le plus changé d'approche.

**Tentative 1 — API Anthropic.** Traduire les descriptions RAWG (anglais) via un appel
direct à `api.anthropic.com`. Testé en conditions réelles : **401 `x-api-key header is
required`**. Sans clé — et une clé côté navigateur serait publique — l'appel échoue
toujours et retombe sur l'anglais. Abandonné.

**Tentative 2 — MyMemory.** API de traduction gratuite et sans clé, qui fonctionne
réellement depuis le navigateur. Deux contraintes traitées :
- limite de **500 caractères par requête** → découpage en segments coupés sur les fins de
  phrase, traduits séquentiellement (150 ms entre appels) puis recollés ;
- quota d'environ 5 000 mots/jour par IP → repli sur l'anglais brut en cas d'échec.

Résultat correct (une description de 1 146 caractères ressortait en 1 335 caractères de
français cohérent), mais qualité de traduction automatique et quota fragile.

**Tentative 3 — Wikipédia FR (retenue).** Plutôt que de traduire l'anglais, aller
chercher un texte **déjà rédigé en français**. MyMemory a été **entièrement supprimé**
(trois fonctions et leurs trois appels), et Wikipédia est devenu la source unique des
descriptions.

### Phase 4 — Enrichissement multi-sources

Trois sources se sont ajoutées, chacune avec son propre écueil.

**RAWG** (jaquettes, Metacritic, genres, dates) : autocomplete à l'ajout, récupération
automatique au démarrage, et bouton de correction par jeu pour les mauvaises associations.

**Wikipédia FR** (titre officiel français) : le premier essai utilisait `opensearch`,
qui matche **par préfixe**. Or « LEGO Star Wars: The Force Awakens » ne préfixe pas
« Lego Star Wars : Le Réveil de la Force » — l'endpoint ne renvoyait rien. Bascule sur la
recherche plein-texte `list=search`, qui remonte le bon titre français **en première
position** pour les deux cas de test. S'y sont greffés le résumé d'article, l'image
d'infobox, puis les données structurées Wikidata.

**SteamGridDB** (jaquettes verticales format boîte) : première API à ne pas autoriser les
appels navigateur — voir la section CORS plus bas.

Le format des jaquettes a été refondu à cette occasion : de carré à **rectangle vertical
2:3**, façon boîte de jeu, partout (ligne compacte, vue grille, onglet Prêts, vignettes).

---

### Phase 5 — Les six blocs

Un lot structurant, traité bloc par bloc, chacun buildé et vérifié dans le navigateur
avant de passer au suivant.

| Bloc | Contenu |
|---|---|
| **1** | Bouton « Actualiser descriptions » basculé sur Wikipédia ; MyMemory supprimé ; annulation en cours de route ; bilan des jeux sans page trouvée |
| **2** | AddModal : trois sources (RAWG, Wikipédia, SteamGridDB) disponibles **avant** validation |
| **3** | Format physique / démat éditable directement dans la fiche |
| **4** | Parité fiche ↔ ajout : le jeu créé s'ouvre automatiquement en fiche complète |
| **5** | Infobox Wikidata : développeur, éditeur, dates par plateforme, mode de jeu, série |
| **6** | Séparation Xbox → Xbox One / Xbox Series X, champ `backCompat`, badge |

**Deux arbitrages ont été soumis avant codage**, plutôt que tranchés en silence :

- *Bloc 4 (parité totale)* : répliquer chrono, prêts, liens et notes dans l'écran d'ajout
  aurait demandé un refactor lourd, pour des données qui n'ont de sens qu'**après**
  création (on n'a pas encore joué à un jeu qu'on ajoute). Option retenue : l'ajout couvre
  les sources et les métadonnées, puis **le jeu créé s'ouvre directement en fiche**, où
  tout est déjà disponible.
- *Bloc 5 (infobox)* : Wikidata plutôt que le parsing HTML de l'infobox Wikipédia —
  structuré, stable, sans scraping fragile.

**Un conflit est apparu en cours de route et a été signalé** : l'actualisation globale
prenait le **premier** résultat Wikipédia, qui pour un jeu de série renvoie la page de la
*série*. « Assassin's Creed Unity » héritait ainsi de la description générique
d'« Assassin's Creed ». Correctif : sélection du **meilleur titre** (exact → préfixe →
premier), vérifiée sur les deux cas.

### Phase 6 — Import de la bibliothèque Xbox Live

Intégration de `xbl.io`, précédée d'une exploration en lecture seule pour établir les
faits avant de proposer un plan :

- clé valide (`200` côté serveur), compte identifié ;
- **CORS bloqué** en navigateur → relais nécessaire ;
- bon endpoint : `player/titleHistory` → **164 titres**, avec `name`, `devices`,
  `displayImage`, `lastTimePlayed` ;
- **aucun temps de jeu** exposé par cet endpoint.

Six points ont été soumis à validation avant codage, dont trois limites structurelles :
l'API expose **l'historique joué et non les achats** ; il n'y a **pas de date d'achat**
(la date de sortie est donc récupérée en croisant RAWG) ; et les noms diffèrent entre
français et anglais, d'où un **écran de prévisualisation obligatoire** avec décochage
manuel.

Sur 164 titres, le filtrage (appareils console + liste noire d'applications) en retient
~150 : sont écartés les entrées PC-only/Win32 et les applications comme « Xbox App on
PC », « Minecraft Launcher » ou « Microsoft Solitaire Collection ».

### Phase 7 — Filtres, recherche, rétrocompatibilité

- **Filtre Format** (Tous / Physique / Démat), combinable avec plateforme, statut et
  recherche.
- **Un tri « Format » a été ajouté puis retiré** : il avait été demandé, puis jugé non
  souhaité. Il n'en reste aucune trace.
- **Recherche restreinte** au titre, au genre et au tag. La description était incluse et
  polluait les résultats (un mot du résumé faisait remonter des jeux sans rapport).
  Ajout au passage de l'insensibilité aux accents : « creatif » trouve le genre
  « Créatif ».
- **Rétrocompatibilité généralisée** : le filtre d'une plateforme récente affiche ses jeux
  natifs **plus** ceux de la génération précédente marqués `backCompat` — d'abord pour
  Xbox Series X, puis pour Switch 2, via une table déclarative `BACK_COMPAT`.
- **Badge et exception par jeu** : badge « 🔄 Compatible Series X » / « 🔄 Compatible
  Switch 2 », et un toggle pour marquer les rares titres incompatibles.

> **Un piège évité de justesse** : le rattrapage qui passait les jeux Switch 1 à
> `backCompat = true` s'exécutait **à chaque chargement**. Il aurait donc écrasé
> systématiquement le choix manuel du nouveau toggle. Remplacé par une **migration
> versionnée par jeu** (`bcV`) : le rattrapage ne joue qu'une fois. Vérifié en
> rechargeant la page après avoir décoché un jeu.

### Phase 8 — Mise en ligne

Le passage en ligne a d'abord été discuté, pas codé. Deux blocages sérieux ont été
identifiés avant toute action :

1. **Trois clés API étaient committées** dans l'historique git.
2. **GitHub Pages est purement statique** : SteamGridDB et xbl.io, qui exigent un relais,
   ne pouvaient pas fonctionner.

L'orientation initiale (Vercel/Netlify pour leurs fonctions serverless) a été **révisée
deux fois grâce aux apports de l'utilisateur** :

- l'idée des **GitHub Actions** : elles règlent le secret des clés utilisées au build,
  mais **pas le CORS à l'exécution** — une Action ne tourne pas pendant que l'utilisateur
  navigue ;
- l'idée de **saisir les clés à la main dans l'application** : c'est elle qui a débloqué
  toute l'architecture. Le dépôt n'a plus aucun secret, et surtout **le relais CORS n'a
  plus rien à protéger** — il devient un simple transmetteur, ce qui annulait l'objection
  faite plus tôt contre les proxys CORS génériques.

Architecture finale retenue, entièrement gratuite :

```
Navigateur (clés dans localStorage)
   ├──► RAWG · Wikipédia · Wikidata          (appels directs, CORS ouvert)
   └──► Cloudflare Worker (aucun secret)  ──► SteamGridDB · xbl.io
```

Sept phases d'exécution ont suivi : réglages, Worker, branchement, PWA, purge de
l'historique, déploiement, vérifications.

### Phase 9 — Ce que la console sait déjà

L'application suivait la progression (non commencé, en cours, terminé, platine,
abandonné) et le temps de jeu, avec chronomètre de session et historique. Les deux
ont été **retirés**, pas masqués : la console tient déjà ces données, mieux et sans
saisie manuelle, et les redoubler ici demandait du travail pour une information qu'on
possède ailleurs. Sept champs ont quitté le modèle (`status`, `playedMinutes`,
`manualMinutes`, `sessions`, `hltb`, `note`, `progression`), supprimés par la
migration : les garder ferait croire à des fonctions inexistantes, et ils voyageaient
à chaque écriture et à chaque synchronisation.

Reste ce que la console ne sait pas faire : voir toute la bibliothèque d'un coup, et
savoir chez qui sont les jeux.

Dans le même mouvement, `App.jsx` — 1 560 lignes, 136 Ko, styles inline compris — a
été découpé en `src/lib/` et `src/components/`. La contrainte du fichier unique avait
tenu longtemps ; elle rendait désormais chaque ajout plus coûteux que le précédent, et
une erreur ne se cherchait plus qu'à l'aveugle. Les couleurs sont sorties du
JavaScript vers des jetons CSS : tant que rien ne passait par une feuille de style,
aucune media query n'était possible — donc aucun thème qui suive le téléphone.

### Phase 10 — Le prêt comme sujet à part entière

« Rendu » remettait `lentA` et `lentDate` à `null` : le prêt disparaissait sans laisser
de trace. On ne savait plus à qui on avait déjà confié un jeu, ni que la même personne
met trois mois à chaque fois — alors que c'est précisément ce que cette application est
censée savoir. Un **historique borné à 20 entrées par jeu** est apparu, porté par le
jeu lui-même, donc voyageant dans l'export et la synchronisation.

Le seuil d'alerte unique de 30 jours traitait de la même façon le jeu passé à un frère
pour le week-end et celui confié à un collègue pour l'été : une **date de retour
convenue**, facultative, fait désormais foi quand elle existe.

Trois défauts trouvés en chemin, tous silencieux :

- `rendreJeu` **jetait la date convenue** en archivant. La fonctionnalité ne laissait
  donc aucune trace une fois le jeu rendu, et la seule question qui compte — a-t-il
  rendu quand il l'avait dit ? — devenait impossible à poser.
- Un prêt **encore dehors** comptait comme « rendu en retard » : son `au` vaut
  aujourd'hui. Repéré sur une capture d'écran de vérification, pas par un test.
- `Math.round` arrondit −0,5 vers le haut quand il arrondit +0,5 vers le bas : sur un
  écart de retard, le biais jouait systématiquement contre l'emprunteur. Un test l'a
  attrapé.

### Phase 11 — Le noir profond, et un bouton de moins

Le thème ne connaissait que deux états et ignorait le réglage du téléphone : un
appareil qui bascule en sombre le soir laissait une application restée en clair. Trois
modes sont apparus, dont un **automatique** qui suit le système en cours de route.

Le noir profond a d'abord été ajouté comme **préférence applicable par-dessus** le
sombre — un raisonnement défendable : l'OLED est une variante du sombre, pas un pair
de « clair » et « automatique ». Une capture d'écran a tranché autrement : quatre
commandes dans un panneau qui en comptait déjà trois pour la même question, et pour un
choix qui n'en est pas un. Entre un bleu nuit et un vrai noir, on tranche une fois. Le
sombre **est** devenu le noir profond, la valeur stockée restant `"dark"` pour n'avoir
rien à migrer.

### Phase 12 — Ce qui casse en silence

Une série de défauts qui avaient en commun de ne jamais se voir :

- **Le Worker** produisait `updatedAt` avec `toISOString()`, précis à la milliseconde.
  Deux envois dans la même milliseconde portaient le même horodatage — or c'est lui qui
  identifie la version. Un appareil resté en arrière présentait alors une base par
  accident identique à la version courante : le conflit passait inaperçu et son envoi
  **écrasait l'autre**. Trouvé par l'intégration continue, dont le runner est plus
  rapide que la machine de développement ; le test fige désormais l'horloge.
- **L'import ne validait que les types.** « pas une date » est une chaîne, donc ça
  passait, et le `NaN` qui en sortait remontait jusque dans les moyennes de l'onglet
  Stats, affiché comme une statistique. Une plateforme inconnue entrait sans apparaître
  dans aucun filtre ; un format inventé n'était compté ni en physique ni en démat, si
  bien que les trois tuiles de Collection cessaient de s'additionner.
- **Le thème clair** affichait son accent à 2,58:1 là où WCAG AA demande 4,5. Le jeton
  `--accent` existait mais ne servait à rien : le bleu était écrit en dur une
  cinquantaine de fois, donc le thème clair ne pouvait pas le corriger.
- **Échap ne fermait aucun panneau**, et la page défilait derrière eux. Le verrou de
  défilement posé sur `<body>` ne bloquait rien : c'est `<html>` qui défile ici.
- **Le manifeste PWA** habillait encore l'écran de démarrage en bleu nuit et la barre
  système en bleu, autour d'une application devenue noire.

### Phase 13 — L'application mesurée contre les règles

Jusqu'ici l'ergonomie se décidait à l'œil. Confrontée à Material Design 3, aux lois
de l'UX et à un cahier des charges d'accessibilité, elle a rendu une liste de défauts
qui avaient tous en commun d'être vérifiables — donc indiscutables.

- **Quatre contrastes sous la barre**, dont trois par oubli : le bouton « Voir N jeux »
  posait du blanc sur `--accent` (3,00:1) alors que `--accent-fond` existe exactement
  pour ça, et deux « Annuler » gardaient un gris écrit en dur, à 2,32:1 sur le thème
  clair. Le passage aux jetons avait été fait ; il n'avait pas été fini.
- **Le focus clavier était invisible.** Douze champs posaient `outline: none` en style
  inline sans rien mettre à la place. Retirer l'anneau du navigateur est un choix
  esthétique légitime ; ne pas le redessiner ne l'est pas.
- **Les croix de fermeture mesuraient une dizaine de pixels.** Sans cadre, sans
  remplissage, la cible valait la taille du glyphe. Material demande 48 dp, Apple 44 pt,
  WCAG 2.5.5 44 px : le plancher retenu est 44, le plus bas des trois, et il est
  désormais tenu par une variable plutôt que par la vigilance.
- **Les panneaux n'étaient pas des dialogues.** Ni `role`, ni `aria-modal`, ni piège de
  focus : Tab continuait de parcourir la page cachée derrière, et refermer renvoyait le
  focus au début du document.
- **`Annuler` déclenchait une fusion.** L'import demandait « OK = REMPLACER, Annuler =
  FUSIONNER » dans un `confirm()`. Deux actions distinctes ne tiennent pas dans un bouton
  binaire : Échap, qui ferme sur Annuler, importait le fichier. Trois boutons nommés
  remplacent la devinette, et annuler n'importe plus rien.
- **Les champs de saisie sous 16 px** font zoomer Safari iOS à la prise de focus. C'est
  un comportement du navigateur, pas un réglage : un plancher CSS le neutralise.
- **Trois grammaires de bouton principal** cohabitaient — aplat bleu, contour teinté,
  aplat plat. L'effet von Restorff ne fonctionne que si la forme remarquable est la même
  partout : l'aplat est l'action principale, le contour teinté dit désormais « c'est ce
  qui est choisi ». Au passage, neuf rayons de bordure sont devenus quatre jetons et neuf
  tailles de police cinq.

Le tout est vérifié dans le navigateur plutôt qu'à la lecture : un script mesure chaque
élément interactif de chaque écran, à 360 et 412 px, dans les deux thèmes, et échoue s'il
trouve une cible sous le plancher, un texte sous 11 px ou un débordement horizontal.

### Phase 14 — Seize pixels

Le corps de texte tournait entre 11 et 13 px. C'est lisible sur la capture
d'écran d'un développeur assis devant son écran, moins dans un canapé à bout de
bras — et les référentiels mobiles donnent 16 px pour le texte courant.

Le passage n'est pas un remplacement de nombres : cinq rôles remplacent neuf
tailles choisies au coup par coup. Ce que l'écran dit (16), ce qu'il précise
(14), ce qu'il étiquette (12), ce qu'il titre (20), et le chiffre qu'on vient
lire dans une tuile (24). Rien ne descend sous 12 px.

Le coût est réel et assumé : la liste montre cinq jeux par écran au lieu de
huit. En échange, la longueur de ligne d'une description passe d'environ 55
caractères à 40 — dans la fourchette conseillée sur mobile, alors qu'elle en
sortait.

Deux conséquences ont dû être réglées : « 🌑 Noir profond » ne tenait plus dans
un tiers de 360 px et faisait déborder la page (le libellé passe sur deux lignes
plutôt que d'être raccourci, ce qui lui coûterait son sens), et un titre de jeu
sur deux se coupait dans la liste (« Animal Crossing New… » ne dit pas quel
épisode c'est : deux lignes au lieu d'une).

Deux règles du cahier des charges restaient par ailleurs non appliquées :

- **L'état pressé n'existait nulle part.** Un bouton doit cinq états ; quatre
  étaient là. Sur un écran tactile, le pressé est le seul retour immédiat qu'on
  ait, puisque le doigt cache le bouton.
- **Les erreurs de champ ne portaient que du rouge.** La couleur seule ne dit
  rien à qui ne la distingue pas ; un pictogramme la double désormais.

### Phase 15 — Ce qui a la bonne forme sans être une donnée

L'application se défendait bien contre ce qui ne ressemble à rien : un fichier
qui n'est pas du JSON, un titre absent, un tableau qui n'en est pas un. Elle ne
se défendait pas contre ce qui a la bonne forme et n'est pourtant pas une
donnée — et c'est là que se trouvaient les cinq défauts de cet audit.

- **« 0001-01-01 » est une date ISO valide.** Elle passait tous les contrôles,
  et l'histogramme des ajouts, qui comble toutes les années entre la plus
  ancienne et la plus récente, en tirait deux mille vingt-six colonnes larges
  de zéro pixel : huit mille éléments, quinze secondes de rendu. Une année mal
  tapée dans un champ date suffit, et le champ est là, dans « Modifier la
  fiche ». Trois défenses désormais : l'import ramène la date à aujourd'hui en
  l'annonçant, l'édition refuse en disant quelle année elle attend, et le calcul
  cesse de combler au-delà de quarante ans d'étendue — le graphique perd son
  échelle régulière, mais il s'affiche.
- **`joursDePret` produisait un NaN** sur une date illisible, que l'onglet
  Prêts affichait tel quel : « NaNj » présenté comme une durée. Un commentaire
  de l'application affirmait déjà que cette fonction s'en gardait ; il décrivait
  une intention, pas le code.
- **La migration ne garantissait pas `genre` ni `myLinks`**, alors que la liste
  les déréférence sans précaution à chaque rendu (`g.genre.some(...)`,
  `g.myLinks[i]`). Un enregistrement écrit par une version ancienne faisait
  donc tomber l'application entière sur son garde-fou d'erreurs. Cette fonction
  existe pour rendre sûr ce qui vient du stockage ; elle le faisait pour trois
  champs sur cinq.
- **Un lien de fiche finit dans un `href`, et `javascript:` en est un.** React
  ne filtre rien. Un fichier importé, ou une sauvegarde récupérée avec un code
  partagé un jour d'imprudence, suffisait à placer dans une fiche un lien qui
  s'exécute dans l'application — avec accès au stockage, donc aux clés et au
  code de synchronisation. Filtré à l'entrée et au rendu ; un lien refusé reste
  affiché en texte, pour qu'on comprenne pourquoi il ne s'ouvre plus.
- **Une réponse du Worker sortait sans en-têtes CORS.** Le navigateur refuse
  alors d'en lire le corps et signale une erreur d'origine à la place du vrai
  statut : on cherche un problème de configuration là où il n'y a qu'une méthode
  interdite.

Les cinq sont couverts par des tests qui échouent sur le code d'avant — c'est
la seule preuve qu'un test vaut quelque chose. L'audit des données a gagné deux
règles au passage : une année d'ajout invraisemblable et un lien non ouvrable
sont désormais signalés comme graves.

### Phase 16 — Deux langues pour la même chose

La question de départ était d'ajouter des filtres. En mesurant lesquels
vaudraient quelque chose sur une bibliothèque réelle de 154 jeux, le filtre
auquel on pense en premier s'est révélé inutilisable : les genres comptaient
33 valeurs dont la moitié étaient le même genre écrit deux fois.

    Adventure 21 · Aventure 20      Platformer 16 · Plateforme 17
    Racing 10 · Course 6            Sports 2 · Sport 4

La cause n'est pas une faute mais une rencontre : la bibliothèque de départ a
été écrite à la main en français, et RAWG répond en anglais. Chaque fiche tenait
ses genres d'une seule source — aucune ne portait les deux formes — si bien que
la collection s'était silencieusement séparée en deux moitiés selon qui avait
répondu le premier. Un filtre par genre aurait donné, pour « Aventure », la
moitié des jeux d'aventure.

Le français est la forme de référence parce que c'est celle du projet, pas parce
qu'elle serait plus juste. Une table de correspondance, lisible et corrigeable
d'un coup d'œil, s'applique aux trois portes d'entrée d'un genre : le stockage,
l'import, l'édition manuelle. Elle règle au passage la casse — « aventure » tapé
à la main comptait à part.

Deux choix méritent d'être dits parce qu'ils sont discutables. « Puzzle »
l'emporte sur « Réflexion », qui cohabitaient dans les seules données de départ,
parce que c'est la forme que RAWG renvoie et la seule des deux qu'on trouve dans
une bibliothèque réelle. Et « Shooter », « FPS » et « TPS » restent trois genres
distincts : ce ne sont pas des synonymes, la vue à la première ou à la troisième
personne est une information, pas une traduction.

Résultat mesuré : 33 valeurs deviennent 28, aucun jeu ne perd de genre, et les
comptes s'additionnent exactement — Aventure passe de 20 à 41, Plateforme de 17
à 33. La fonction est idempotente, donc la migration la rejoue à chaque
chargement sans numéro de version, contrairement à `bcV`.

### Phase 17 — Deux questions que la bibliothèque savait déjà

Deux filtres, choisis parmi neuf candidats en mesurant ce que chacun donnerait
sur une bibliothèque réelle plutôt qu'en imaginant.

**Le mode de jeu** répond à « on est deux ce soir, on lance quoi » — la question
que cent cinquante jeux rendent difficile. L'application avait la réponse depuis
le début sans savoir la donner : Wikidata renseigne le mode, il n'était affiché
que fiche par fiche. Sur la bibliothèque réelle : 121 jeux solo, 85 à plusieurs,
31 en coopératif.

Les étiquettes de Wikidata ne forment pas un vocabulaire — « solo », « Solo »,
« mode coopératif », « joueur contre joueur », « multijoueur en écran divisé /
partagé », « two-player video game ». Contrairement aux genres, elles ne sont
PAS réécrites dans les fiches : « écran divisé » n'est pas « en ligne », et
perdre cette nuance pour trois boutons serait un mauvais change. Le classement
se fait à la lecture. Le coopératif compte comme un multijoueur, jamais
l'inverse : qui demande « à plusieurs » veut aussi les jeux qu'on ne peut faire
qu'ensemble.

Trente-deux jeux n'ont pas de fiche Wikidata et ne sortent donc d'aucun de ces
choix. C'est écrit dans le panneau, avec le nombre : sans cette phrase, un
filtre « Solo » a l'air d'affirmer que les jeux absents ne sont pas solo, alors
qu'il dit seulement qu'on ne sait pas.

**Le genre** n'était possible que depuis la normalisation de la phase 16. Il
est dérivé de la bibliothèque et non d'une liste fermée, et classé par nombre de
jeux : « Action » à 83 et un genre porté par un seul titre n'ont pas à se
présenter comme deux choix équivalents. Vingt-huit genres, ce n'est plus un
choix mais un mur, alors huit sont affichés et le reste attend derrière un
bouton — sauf le genre sélectionné, qui reste visible même s'il vient de la
traîne, sans quoi le filtre actif disparaît de l'écran et on ne sait plus
comment l'enlever.

### Phase 18 — Un panneau qu'on n'ouvre plus en apnée

Le panneau des filtres montrait ses sept groupes dépliés : quarante boutons
d'un coup, cinquante quand la liste des genres s'ouvrait. La loi de Hick dit ce
qui se passe alors — on ne filtre plus, on renonce — et il fallait faire défiler
pour découvrir qu'un filtre par mode de jeu existait.

Chaque groupe tient désormais sur une ligne qui porte sa valeur courante et
s'ouvre au toucher, un seul à la fois. Cinq lignes au lieu de quarante boutons,
et surtout on voit d'un coup d'œil toutes les dimensions disponibles et
lesquelles sont déjà posées — ce que la version dépliée rendait impossible.
Les lignes sont séparées par un filet et non par du vide : elles forment une
liste, pas des blocs.

Le tri est sorti du panneau. Ce n'était pas un filtre — le badge ne le comptait
pas, et le panneau devait s'appeler « Filtres & affichage » pour l'accueillir.
Il vit au-dessus de la liste, visible sans rien ouvrir, sur une ligne qui dit
aussi combien de jeux l'écran montre quand ce nombre diffère du total.

**Et une chose qu'on ne cherchait pas.** En posant la case à cocher demandée
pour la rétrocompatibilité, les chiffres ont montré que le problème était plus
grave que le confort : « Xbox Series X » rendait 101 jeux dont 19 seulement sont
des jeux Series X, et « Switch 2 » 53 pour 6 natifs. Le mélange était imposé
depuis toujours, si bien que la question « qu'est-ce que j'ai vraiment sur cette
console » n'avait aucune réponse dans l'application. La case répond aux deux
questions au lieu d'une : cochée par défaut pour « quoi jouer ce soir »,
décochée pour l'inventaire. Elle ne s'affiche que pour une console qui en
accueille une autre, elle annonce combien de jeux elle ajoute, et la ligne
repliée dit « Xbox Series X seul » quand elle est décochée — un filtre plus
étroit que la normale doit se voir sans être ouvert.

Les statistiques disaient alors autre chose que les filtres. Le bloc « Par
plateforme » annonçait « 82 jeux jouables sur Xbox Series X » juste sous une
barre marquée 19 : deux chiffres justes que rien ne reliait, et c'est leur somme
— 101, exactement ce que montre le filtre — qui répond à la question posée à une
ludothèque. Chaque console qui en accueille une autre porte désormais la phrase
entière. Les barres continuent de compter chaque jeu une fois, sur la console
pour laquelle il a été acheté ; ces lignes disent l'autre vérité, celle du soir
où l'on choisit quoi jouer.

### Phase 19 — Ce qu'on demande à cent cinquante jeux

Le reste de la liste de filtres, d'un coup. Trois d'entre eux méritent d'être
racontés parce qu'ils ont demandé une décision, pas seulement du code.

**« À compléter » est le seul filtre qui fasse travailler.** L'onglet Stats
savait compter les manques depuis longtemps — « 21 jeux sans note » — mais on
ne pouvait pas y aller : un constat sans porte de sortie. Le filtre les sort, et
il n'annonce que ce qui manque réellement : une option disparaît dès que son
champ est rempli partout, le bloc entier disparaît quand la bibliothèque est
complète. Une case « Jaquette 0 » promettrait du travail qui n'existe pas. Les
prédicats sont partagés avec le bloc des Stats, si bien que le chiffre affiché
et la liste obtenue ne peuvent plus diverger.

Il a d'abord été rangé dans l'accordéon avec les autres, ce qui était une
erreur de rang : les autres filtres répondent à « montre-moi », celui-ci répond
à « qu'est-ce qu'il me reste à faire ». Il est remonté en tête du panneau, hors
de l'accordéon, en bloc plein cerné d'accent — le seul du panneau, et il n'y en
aura jamais deux, sans quoi l'effet von Restorff ne joue plus. Il porte le
nombre de fiches concernées, 42 sur une bibliothèque réelle : pas la somme des
colonnes, puisqu'un même jeu peut manquer de trois choses.

La question « il disparaît quand il n'y a plus rien à compléter ? » a trouvé le
défaut que la réponse « oui » cachait. Oui, sauf qu'il disparaissait AUSSI quand
le filtre était posé au moment où le dernier manque était comblé — et il
emportait alors le seul moyen de retirer un filtre qui venait de vider la liste :
zéro jeu à l'écran, un badge annonçant un filtre actif, et plus rien pour
l'enlever sauf « Réinitialiser », qui efface aussi tout le reste. Le bloc reste
donc affiché tant que le filtre est posé, et dit alors autre chose : « Plus rien
à compléter : toutes les fiches sont remplies. » C'est exactement le piège déjà
évité pour le genre, où la valeur choisie reste visible même quand elle sort de
la traîne — et il a fallu qu'on repose la question pour le voir ici.

**Le hasard devait tenir.** « Je joue à quoi ce soir » est la vraie question
d'une ludothèque de cette taille, et un tirage y répond mieux qu'un classement.
Mais `Math.random()` dans un comparateur rebat les cartes à chaque rendu : la
liste danserait sous le doigt à chaque frappe dans la recherche, et le
comparateur lui-même serait incohérent. D'où une empreinte calculée depuis
l'identifiant du jeu et une graine, changée seulement quand on redemande à
mélanger.

**Ce qui n'a pas de valeur va toujours à la fin.** Inverser le tri par note
aurait remonté en tête les vingt-et-un jeux sans note, c'est-à-dire exactement
ce qu'on ne cherche pas. La clé de tri vaut donc `null` quand elle est inconnue,
et ce cas est traité avant le sens : l'inversion ne porte que sur ce qui a une
valeur.

La série, elle, n'a pas de place dans le panneau — cinquante-huit valeurs ne
tiennent pas dans une grille de boutons. Elle se pose en touchant son nom sur
une fiche, et le groupe n'apparaît alors que pour montrer le filtre posé et
permettre de l'enlever : sans lui, on ne saurait plus comment revenir.

Deux défauts trouvés en vérifiant, tous deux invisibles à la lecture. Le bouton
« Réinitialiser » du panneau calculait le nombre de filtres actifs sans les
nouveaux, et restait donc grisé alors qu'il y avait bien quelque chose à
réinitialiser. Et le nombre d'une puce était collé à son libellé dans l'arbre
d'accessibilité — un lecteur d'écran annonçait « Note21 » — parce que l'espace
était dessinée par une marge au lieu d'être écrite.

### Phase 20 — Une ligne au lieu de deux

Le tri sorti du panneau avait pris une rangée à lui, sous la recherche, avec le
nombre de jeux affichés à sa gauche. Deux rangées de commandes empilées avant la
première jaquette : sur un écran de 780 px de haut, c'est un huitième de la
liste dépensé en boutons. Tout tient maintenant sur la ligne de recherche.

Quatre commandes sur 360 px ne rentrent qu'à deux conditions. Le champ abrège
son invite — « Rechercher… » au lieu d'énumérer titre, genre et tag, ce que la
recherche montre d'elle-même dès la première lettre — et passe de 20 à 16 px,
la plus petite taille qui n'appelle pas le zoom automatique d'iOS. Le bouton de
tri, lui, ne porte son libellé que lorsqu'il ne trie plus par défaut : afficher
« A → Z » quand rien n'a été choisi prend la place d'un autre bouton pour ne
rien apprendre. Le compteur de jeux filtrés remonte dans l'en-tête, à côté du
total, où il se lit « 154 jeux · 23 affichés ».

Mesuré à 360 px : quatre cibles de 48 px, la ligne finit à 346 px sur les 346
disponibles. Au pire cas — un tri choisi et un filtre posé — le champ tombe à
88 px, et ce qu'il affichait alors ne ressemblait à rien : « Reche ». L'invite
d'un champ ne s'abrège pas comme un texte, elle se coupe net. Elle se réduit
donc à une loupe dès que le bouton de tri porte son libellé — un signe entier
plutôt qu'un mot amputé. Le nom accessible du champ est écrit à part, sinon un
lecteur d'écran annoncerait l'émoji.

Relue contre les règles du document, la ligne avait un défaut qu'elle venait
d'introduire : un tri choisi et un filtre posé donnaient deux boutons au
traitement identique — contour accentué, texte accentué — côte à côte et sans
la même importance, ce que le document interdit et qui affaiblit l'effet von
Restorff. Le contour accentué est désormais réservé à « Filtres », seul bouton
qui porte un compteur et ouvre un panneau ; le tri se signale par la couleur de
son texte, le sens par un fond légèrement teinté.

### Phase 21 — Le chemin vers Wikidata

Vingt-cinq fiches sur cent cinquante-quatre n'ont pas d'infobox, et rien dans
l'application ne disait comment leur en donner une. Le chemin existait pourtant
depuis le début : « Modifier la fiche », puis « 🇫🇷 Titre français », dont la
recherche rapporte quatre choses — le titre français, le résumé, la jaquette et
les infos Wikidata. L'étiquette n'en annonçait qu'une sur quatre, et la seule
qui mène à Wikidata n'était nommée nulle part.

Le bouton s'appelle donc « 📚 Wikipédia », et la feuille « Compléter depuis
Wikipédia ». Surtout, le manque se dit maintenant là où il se voit : une fiche
sans infobox affichait un blanc à l'endroit de la section, ce qui la faisait
paraître complète. Elle affiche « Aucune fiche Wikidata » et un bouton qui ouvre
la recherche directement, sans repasser par « Modifier la fiche ».

Reste écartée pour l'instant l'action groupée qui remplirait les vingt-cinq d'un
coup. Leurs titres sont « Sleeping Dogs™ Definitive Edition », « GTA: Vice City
– The Definitive Edition », les Sonic d'une compilation : précisément ceux qu'une
correspondance exacte rate, parce que Wikipédia les range sous le nom du jeu
d'origine. Et le rapprochement approximatif, la règle des séries de l'audit a
montré ce qu'il vaut.

### Phase 22 — Deux sources qui ne se marchent plus dessus

Les vingt-cinq fiches sans infobox ont un point commun : ce sont des remasters
et des compilations. Wikipédia les range sous la page du jeu d'origine, si bien
que « Sonic The Hedgehog » y sort en 1991 quelle que soit la compilation qu'on
possède. RAWG, lui, a une entrée par édition, avec la date de celle qu'on a
achetée — mais ses éditeurs et développeurs viennent d'une base communautaire,
moins sûre sur les vieux titres.

Aucune des deux ne gagne partout, d'où le mélange. Et le détail RAWG que la
fiche demandait déjà pour la jaquette et la note contenait depuis toujours les
développeurs, les éditeurs, la date et les tags : on les jetait. Les lire ne
coûte pas un appel réseau de plus.

La règle qui rend le mélange sûr : une source ne remplit que les champs vides et
n'écrase jamais. Passer RAWG puis Wikipédia sur un remaster garde la date de la
version possédée et complète le reste. Une source qui n'a rien rempli ne signe
pas la provenance — dire « et RAWG » sur une fiche où RAWG n'a rien apporté
serait une fausse piste au moment de démêler une date. Car la fiche dit
maintenant d'où elle vient : « Source : RAWG et Wikidata ». Sans cette ligne,
dans six mois, une date ne dit plus si elle décrit le jeu de 1991 ou la
compilation de 2022.

Deux conséquences. Les infobox d'avant, qui ne portent aucune provenance, sont
réputées venir de Wikidata — c'était la seule source de l'époque, et les faire
ressortir sans origine serait mentir par omission. Et surtout, puisque plus rien
ne s'écrase, il fallait de quoi repartir propre : sans cela, une infobox fausse
le resterait, chaque nouvelle source la respectant poliment. D'où « 🧹 Vider »,
cinq cases plutôt qu'un bouton unique — « repartir propre » ne veut pas dire la
même chose selon qu'une infobox est fausse ou qu'une jaquette l'est, et tout
effacer d'un geste ferait perdre ce qui était bon. Ce qui est déjà vide reste
décoché et inerte : le proposer laisserait croire qu'il y a là quelque chose à
enlever.

Le manque, enfin, ne s'appelle plus « Fiche Wikidata » mais « Fiche détaillée » :
deux sources la remplissent désormais, et la nommer d'après une seule était
devenu faux.

Deux défauts trouvés en relisant ce travail contre les règles d'interface, l'un
et l'autre dans du code écrit une heure plus tôt. La ligne de provenance portait
une opacité de 0,8 pour rester discrète : à 12 px, sur le fond clair, cela la
faisait tomber à 3,34:1 contre les 4,5:1 exigés — la discrétion se paie en
taille et en couleur, jamais en transparence. Et dans la feuille de vidage, le
bouton « Vider » occupait deux tiers de la barre contre un tiers pour
« Annuler » : la place d'un bouton dit son importance, et inviter le pouce vers
l'action irréversible est un mauvais conseil. Il était de surcroît grisé et muet
tant qu'aucune case n'était cochée — exactement ce qu'on venait de reprocher
ailleurs. Il reste actif et dit ce qui manque.

### Phase 23 — Une liste qu'on peut envoyer

L'export JSON existait depuis le début, mais il sert à déménager une
bibliothèque, pas à la montrer : personne ne choisit un jeu dans un objet à
accolades. Le besoin était autre — envoyer à quelqu'un de quoi choisir ce qu'il
veut emprunter.

Du texte, donc, et pas un document : dans une conversation, un texte reste
cherchable et citable, on peut répondre « je prends celui-là » en collant la
ligne. Un PDF oblige à ouvrir un lecteur, ne se cite pas, et coûterait une
bibliothèque de deux cents kilo-octets dans le pré-cache d'une application qui
n'en a aucune.

Le partage n'a pas de sélecteur de plateforme, alors que c'est ainsi qu'il avait
été demandé. Il exporte la liste affichée, celle que les filtres ont déjà
composée : choisir Switch puis partager donne les jeux Switch, et la même
mécanique donne aussi les jeux notés plus de 80, ceux d'un genre ou d'une série.
Un second sélecteur aurait redit ce que le panneau des filtres dit mieux, et
deux endroits pour dire la même chose finissent toujours par se contredire.

La note Metacritic, elle, a été retirée après coup. Elle sert à trier sa propre
bibliothèque ; affichée dans une liste qu'on envoie, elle range les jeux qu'on
prête en bons et en mauvais avant même qu'on les ait proposés.

Chaque ligne porte le format, et pas pour faire joli : un jeu démat est attaché à
un compte, personne ne peut l'emprunter, et sans la mention la liste promet des
jeux qu'on ne peut pas prêter. Les jeux prêtés y restent avec la date de retour
convenue quand il y en a une — les cacher donnerait à croire qu'on ne les possède
pas, et dire « prêté » sans dire jusqu'à quand n'apprend pas si l'on peut espérer
son tour.

Un défaut trouvé en vérifiant, et vieux de plusieurs phases : les trois bandeaux
de bas d'écran sont posés à `left: 50%`, ce qui ne leur laisse pour largeur
disponible que la moitié droite de l'écran. « Liste copiée — colle-la où tu
veux » s'y repliait sur trois lignes dans une boîte de 175 px alors qu'il en
restait 347 de libres. Invisible tant que les textes étaient courts, mais
« 🗑 « Grand Theft Auto: San Andreas – The Definitive Edition » supprimé »
l'aurait montré depuis longtemps.

### Phase 24 — Un jeu ajouté qui avait l'air supprimé

Signalé ainsi : « j'ai plusieurs Zelda et quand je les ajoute il se supprime
tout seul, c'est pas ton truc de déduplication qui merde ». Ce n'était pas la
déduplication — il n'y en a aucune sur le chemin d'ajout, pas une ligne.

Le scénario se reproduit en trois gestes. On touche le nom d'une série sur une
fiche, ce qui pose le filtre « série » ; on ajoute un autre jeu de cette série ;
il n'apparaît pas. Il est pourtant bien là : l'en-tête dit « 4 jeux · 3
affichés » et le badge des filtres affiche 1. Mais le jeu neuf n'a pas encore de
fiche Wikidata, donc pas de série, donc il ne passe pas le filtre qui l'a amené
là. Ajouter ressemblait trait pour trait à supprimer.

La cause tient en une ligne d'histoire. `addGame` remettait à zéro la
plateforme, le filtre de prêt et la recherche — les trois filtres qui existaient
le jour où il a été écrit. Les six ajoutés depuis, dont la série, ne l'étaient
pas. L'import Xbox avait exactement le même trou, et le bouton
« Réinitialiser » du panneau, lui, énumérait bien les neuf. Trois copies d'une
même liste, dont deux avaient cessé de suivre.

D'où `FILTRES` dans le modèle, une seule liste, et `SETTEURS_FILTRE` dans
App.jsx, qui dit comment on éteint chacun. Rien dans le langage n'oblige les
deux à s'accorder : un test de cohérence lit la table dans le source et échoue
si un filtre n'a pas son effacement, ou si un effacement ne correspond à aucun
filtre connu. Vérifié en retirant un filtre à la main — la CI le nomme.

### Phase 25 — Le bouton qui cachait cent vingt-cinq jeux

« On pourrait pas enlever le truc chargé en bas et vraiment afficher tous les
jeux ? » La réponse spontanée fut non, chiffres à l'appui : monter trente fiches
coûte environ 170 ms ici et 800 sur un processeur quatre fois plus lent, donc
tout monter d'un coup approcherait les quatre secondes d'écran figé.

Cette estimation était fausse d'un facteur quatre, et elle l'était pour une
raison instructive : elle extrapolait le coût d'un clic sur « Charger 30 de
plus », qui remonte la liste déjà en place en même temps que les nouvelles
fiches. Monter les cent cinquante-cinq d'un seul tenant coûte bien moins que la
somme des paliers.

La vraie mesure, sur la bibliothèque réelle et la version construite, trois
essais par ligne, médiane retenue :

| Processeur | Avec le bouton | Tout affiché |
| --- | --- | --- |
| Machine de bureau | 330 ms | 522 ms |
| Ralenti ×4 | 1,0 s | 1,7 s |
| Ralenti ×6 | 1,4 s | 2,5 s |

Et une fois tout monté, filtrer prend vingt millisecondes ; le pire cas —
effacer la recherche pour faire revenir les cent cinquante-cinq — quatre cent
quatre-vingts sur le plus lent des trois, soit à peine au-dessus du seuil de
Doherty. Une seconde au démarrage contre un bouton en moins et la bibliothèque
entière visible : le change est bon, et les trente-cinq états par fiche qu'on
s'apprêtait à refondre peuvent attendre.

Deux leçons de mesure, notées pour la prochaine fois. Le serveur de
développement fausse tout : son optimiseur de dépendances ajoutait treize
secondes identiques à chaque essai, et il fallait mesurer sur `dist/`. Et
`page.goto` attend par défaut le chargement complet, donc les polices Google et
les jaquettes distantes que le proxy de cet environnement refuse — treize
secondes de plus, constantes, qui n'avaient rien à voir avec l'application.

### Phase 26 — Ce qu'on retrouve en rouvrant, et l'âge de la sauvegarde

Deux manques trouvés en répondant à une question — « la synchronisation envoie
vraiment le plus de choses possible ? ». Sur le fond, oui : la sauvegarde
emporte la totalité de chaque fiche, jusqu'à l'historique des prêts passés et la
provenance des infos, plus le mode d'apparence, plus les clés si la case est
cochée. Les seules exclusions sont voulues et se justifient l'une comme l'autre
— l'adresse du relais, qu'on ne peut pas restaurer depuis la sauvegarde qu'elle
sert à joindre, et le code, qui est ce qui la protège.

Mais deux choses manquaient autour.

La vue, le tri, son sens et le regroupement ne survivaient à aucun lancement :
on rouvrait en liste triée de A à Z ce qu'on avait quitté en grille par date de
sortie. Ce n'était pas un trou de la synchronisation, c'était une absence de
persistance — ces réglages n'étaient écrits nulle part, pas même en local. Ils
le sont maintenant, et relus comme tout ce qui vient du stockage : une valeur
inconnue retombe sur le défaut plutôt que d'entrer telle quelle.

Les filtres, eux, restent volontairement dehors. Un réglage d'affichage change
comment on regarde ; un filtre change ce qu'on voit. Un filtre qui survivrait au
redémarrage donnerait une bibliothèque amputée sans qu'on sache pourquoi —
exactement le défaut de la phase précédente, mais permanent.

L'autre manque était plus sérieux. La synchronisation est manuelle, et c'est
bien ainsi ; mais une sauvegarde qu'on oublie de faire n'existe pas, et son âge
ne se lisait que sous forme de date brute, dans un panneau qu'on n'ouvre jamais.
Passé sept jours — assez long pour qu'une semaine sans jouer ne réclame rien,
assez court pour ne jamais perdre plus d'une semaine d'ajouts — une pastille
apparaît sur l'onglet des réglages, et la ligne y dit « il y a 12 jours » suivie
de ce que ça coûte : ce qui a été ajouté depuis n'existe que sur cet appareil.
Pas de bannière, rien à écarter : le retard cesse simplement d'être invisible.

Deux cas limites traités par les tests plutôt que découverts en usage : une date
de sauvegarde illisible ne produit pas un âge de `NaN` jours, et une date dans le
futur — deux appareils dont les horloges divergent — ne donne pas un âge négatif.

### Phase 27 — Un audit, et le garde-fou qui l'avait manqué

Audit complet contre le document d'ergonomie, mesuré dans le navigateur sur
quatorze écrans et deux thèmes. Quatre défauts réels, et une cause commune plus
intéressante qu'eux trois.

Le contraste d'abord. Le jeton du texte secondaire donnait 4,91:1 sur les
cartes et 4,63:1 dans le corps, mais 4,31:1 sur le fond de l'en-tête, plus
sombre — or c'est là que vivent la ligne « 155 jeux » et les libellés des
onglets inactifs. Un jeton mesuré sur un seul de ses fonds n'est mesuré nulle
part : il passe à 4,92:1 partout.

Puis la fenêtre « Ajouter un jeu », seule pièce jamais reprise depuis l'audit
d'ergonomie : deux boutons de source à 26 px, « Annuler » et « Ajouter » à 40,
et aucun libellé visible — le titre n'avait que son invite, le menu déroulant de
plateforme, celui de format et le champ de date n'avaient rien du tout, pas même
un nom pour un lecteur d'écran. Et le bouton « Lire la suite » d'une fiche, à
20 px de haut, le seul de la carte à n'avoir jamais reçu de hauteur de cible.

**La cause commune, et le vrai sujet de cette phase :** `verif-ui` ne visitait
ni la fenêtre d'ajout, ni l'édition à la main, ni une fiche assez longue pour
afficher « Lire la suite ». Trois défauts ont vécu des mois derrière un garde-fou
qui affichait « Rien à signaler » — non pas parce qu'il n'y avait rien, mais
parce qu'il ne regardait pas là. La promenade couvre maintenant ces trois
écrans, et la description longue est écrite par l'édition plutôt qu'injectée
dans `localStorage` : au rechargement, la sauvegarde `pagehide` de
l'application aurait réécrit la clé avec ce qu'elle avait en mémoire.

Un second angle mort, découvert en corrigeant : le script mesurait un serveur
lancé à part, servant le dernier `dist/` construit. Oublier de reconstruire, et
il mesurait la version d'avant les corrections en répondant « Rien à signaler ».
`npm run verif:ui` construit désormais avant de mesurer, et le script sert
`dist/` lui-même — ce qui se lance à côté finit par ne plus être lancé.

Restent trois écarts assumés, inchangés : 44 px et non 48 sur les commandes
secondaires (conforme Apple et WCAG, pas au chiffre de Material), les listes
contiguës sans les 8 px de séparation (c'est le motif de liste standard, la
règle vise des boutons distincts), et tout en haut de l'écran.

### Phase 28 — Deux univers : console et PC

Une ludothèque de console et une bibliothèque PC ne se décrivent pas avec les
mêmes mots. Sur console, la plateforme dit sur quelle machine le jeu tourne et
le format dit s'il est sur une galette ou dans un compte. Sur PC, la machine est
toujours la même, et ce qui distingue un jeu d'un autre est la boutique où il
vit. D'où « PC » comme plateforme et `boutique` comme champ séparé, plutôt
qu'une liste « PC (Steam) », « PC (Epic) » qui aurait mélangé deux axes sans
rapport — et qu'on aurait payée à chaque filtre, chaque statistique, chaque tri.

**La boutique n'est pas une liste fermée**, contrairement aux plateformes. Elle
est dérivée de la bibliothèque, comme les genres. La décision vient d'une phrase :
« j'ai Steam, Epic, GOG, et d'autres je pense, faut que je check ». Une liste
écrite dans le code aurait demandé une modification à chaque découverte ; là,
taper le nom une fois suffit, et Ubisoft Connect ou itch.io entreront sans que
personne touche au code.

L'onglet « Jeux » se scinde en « Console » et « PC », ce qui en fait cinq avec
Prêts, Stats et l'engrenage. « Prêts » disparaît côté PC : un jeu Steam ne se
prête pas, et un onglet qui ne mène qu'à un écran vide est pire qu'un onglet
absent. Le prix est que la barre change sous le doigt en basculant d'univers —
c'est un choix, pris en connaissance de cause.

Deux défauts trouvés en vérifiant, et tous deux de la même famille que celui des
Zelda de la semaine dernière.

Le premier : l'univers se déduisait de l'onglet actif, or « Stats » et
« Réglages » n'en désignent aucun. Les statistiques annonçaient donc « ta
bibliothèque console — 155 jeux » alors qu'on venait de l'onglet PC. L'univers
se retient maintenant à part et ne change qu'en touchant « Console » ou « PC ».

Le second, plus grave : les filtres ne tombaient qu'en passant directement d'un
univers à l'autre. En passant par Stats, le filtre « boutique : Steam » repassait
intact côté console — cent cinquante-cinq jeux, zéro affiché, un badge annonçant
un filtre actif, et rien pour comprendre. Exactement le défaut du jeu ajouté sous
un filtre de série, transposé au changement d'onglet. La remise à zéro compare
désormais l'univers retenu, pas l'onglet courant.

Enfin, la barre d'onglets : « Console » demandait 71 px et n'en recevait que 63,
donc se tronquait. C'est `verif-ui` qui l'a dit, pas l'œil — et il l'a dit parce
qu'on venait d'étendre sa promenade. Rembourrage ramené de 8 à 4 px et écart de
8 à 6 : les cinq onglets tiennent à 360 comme à 412 px, sans troncature.

### Phase 29 — Le même jeu, ailleurs

« Faut aussi, sur n'importe quelle fiche console ou PC, préciser si j'ai le jeu
sur console et PC. » L'information existait déjà et personne ne la lisait : deux
fiches dont les titres sont identiques une fois normalisés, c'est le même jeu.

Rien n'est donc stocké, tout se déduit à la lecture, comme les modes. Un lien
enregistré entre deux fiches devrait être tenu à jour et finirait par mentir :
supprimer la version PC laisserait une console qui prétend l'avoir. Ici, la
mention disparaît d'elle-même. La correspondance est exacte, jamais
approximative : « GTA V » et « Grand Theft Auto V » ne se rejoindront pas —
un manque silencieux, assumé, contre des affirmations fausses sur ce qu'on
possède. La règle des séries de l'audit avait montré ce que vaut le
rapprochement à la louche.

Toucher la mention ouvre l'autre fiche : changement d'univers si besoin, filtres
levés — celui qui nous a amené là masquerait la fiche visée — et ouverture.

**Trois défauts trouvés en vérifiant, tous par la mesure et aucun à l'œil.**

Le lien faisait d'abord 14 px de haut, au fil du texte. Le document exempte de
la règle des 44 px ce qui est pris dans une phrase, mais il s'agit ici d'aller
ouvrir une autre fiche, pas de lire : c'est devenu une pastille de 44 px sous
l'identité. Et la fiche PC proposait « Prêter ce jeu » alors que l'onglet
« Prêts » avait déjà disparu de cet univers — un geste impossible offert par
une moitié de l'application qui ignorait ce que l'autre avait décidé.

Le troisième est le plus intéressant, et concerne le garde-fou lui-même. Deux
fois de suite, `verif-ui` a répondu « Rien à signaler » sur des défauts bien
réels. La première parce que sa promenade ne croisait aucun jeu possédé deux
fois — aucune bibliothèque de départ n'a de doublon — et qu'il fallait donc en
fabriquer un en renommant une fiche. La seconde parce que son contrôle de
troncature reposait sur `scrollWidth`, qui rend `clientWidth` sur un élément à
`text-overflow: ellipsis` : un onglet « Cons… » lui échappait alors qu'il
sautait aux yeux sur une capture. La largeur voulue se mesure désormais par un
Range sur le texte, et le contrôle a été vérifié en le faisant échouer exprès.

Un garde-fou qu'on n'a jamais vu échouer ne prouve rien. Les deux corrections
de cette phase ont été validées de la même façon : casser volontairement, voir
la CI le nommer, puis remettre.

### Phase 30 — Les jeux PC arrivent par Playnite

Le plan initial était une intégration Steam par l'API Web, puis Epic, GOG et
Amazon « selon ce que donnerait la première ». Le dépouillement des mails avait
déjà montré la difficulté : les titres ne figurent que dans le corps HTML des
confirmations, et il n'existe aucun mail Amazon Gaming. Steam demande une clé,
les trois autres n'ont pas d'API publique du tout.

Antoni a envoyé un lien vers **Playnite** — gestionnaire de ludothèque PC,
Windows, C#/WPF, licence MIT — en demandant si ça pouvait servir. Lecture du
dépôt plutôt que de la mémoire : ses importateurs intégrés couvrent Steam,
Epic, GOG, Amazon, EA, Battle.net, Ubisoft, itch.io, Humble, Xbox et PSN
(`BuiltInExtensions.cs`), et il embarque un exporteur PowerShell. Autrement dit,
le travail qu'on s'apprêtait à écrire quatre fois existe déjà, tourne sur le PC,
et rend un fichier.

D'où la décision : **ne rien intégrer, lire un export**. Un script PowerShell
d'une trentaine de lignes (documenté dans le README) sort un JSON portant le
titre, la boutique, l'identifiant boutique, la plateforme, la date, les genres,
les studios, la série, les modes et la description ; l'application le lit.

**Ce que Playnite a validé au passage.** Son modèle sépare `Platform` (la
machine) de `Source` (la boutique) : exactement le découpage adopté la veille.
Et sa fusion de métadonnées ne remplit que les champs vides
(`SkipExistingValues`), la règle de `fusionnerInfobox` — avec un raffinement
qu'on n'a pas repris, la priorité des sources réglable **par champ**. À deux
sources, ça ne vaut pas son coût ; à trois, ce sera la bonne forme. Ce qu'on n'a
pas copié non plus : son système de plugins. Trois types d'extensions, un
manifeste, un annuaire d'addons — tout cela n'a de sens qu'avec des auteurs
tiers, et ce projet a un utilisateur et un dépôt.

**La liste des écartés est la brique qui décide de tout.** Sans elle, l'import
est jetable : chaque passage ramène les jeux qu'on vient de supprimer, et on
cesse d'importer au deuxième essai. Playnite tient la même
(`ImportExclusionItem`, identifiant boutique + source). Ici, supprimer un jeu
venu d'un import retient sa référence ; annuler la suppression la retire. Elle
voyage avec la sauvegarde en ligne — ce ne sont pas des secrets, et une liste
restée sur le PC laisserait le téléphone tout réimporter.

D'où aussi le champ **`refBoutique`** : l'appid Steam plutôt que le titre. Un
titre se corrige à la main, et « Resident Evil 4 » désigne deux jeux différents
selon qu'il vient de Steam ou de GOG. Quand la référence manque — un jeu ajouté
à la main dans Playnite — on retombe sur le titre normalisé, en le disant.

**Un défaut trouvé en vérifiant**, encore par `verif-ui` : la raison d'une ligne
ignorée, « plateforme de console ou émulée · Nintendo Switch », demandait 275 px
pour 211 disponibles et se tronquait en « plateforme de console ou ému… ». Deux
corrections plutôt qu'une : la raison a été raccourcie en « console ou émulé »,
et cette seconde ligne a le droit de passer à la ligne — le titre, lui, reste
sur une seule. Un motif d'exclusion tronqué n'apprend rien à celui qui cherche
pourquoi son jeu n'est pas entré.

Le panneau, enfin, est un `Sheet` comme les autres et non une fenêtre écrite à
part comme l'import Xbox : Échap referme, le focus reste dedans, la liste ne
défile pas derrière. Trois comportements qu'une fenêtre maison perd sans que
personne ne s'en aperçoive avant longtemps.

### Phase 31 — Ce que la bibliothèque sait déjà

Le plan suivant était IGDB : une application Twitch, un jeton, deux cibles de
plus dans le relais, une demi-journée. Antoni l'a abandonné pour une remarque
plus juste : « s'il trouve qu'il y a déjà un jeu sur une autre plateforme, il
faudrait qu'il récupère déjà tout ce qu'il y a en description, les jaquettes,
et cetera sur l'autre plateforme. »

Il avait raison, et les chiffres le disaient avant qu'on écrive une ligne : sur
ses 180 jeux PC importés, 38 ont une jumelle console, et les 38 jumelles sont
complètes — jaquette, description, note, genres, infobox. Trente-huit fiches
remplies sans un seul appel réseau, contre une intégration entière pour aller
chercher dehors ce qui était à trois lignes de distance.

La règle de partage est celle qu'on tenait déjà ailleurs : ne se partage que ce
qui décrit LE JEU — jaquette, description, note, genres, infobox. Ce qui décrit
l'ÉDITION lui reste : la date d'ajout, la plateforme, la boutique, le format,
les prêts, les liens et les notes personnelles. Une fiche Steam ne prend pas la
date d'acquisition de sa jumelle Xbox.

La provenance a demandé une décision. Une donnée reprise vient bien de Wikidata
ou de RAWG, seulement par le chemin de la fiche voisine : elle garde donc sa
source d'origine, et `fusionnerInfobox` accepte maintenant une liste de sources
plutôt qu'une seule. Inventer une source « autre édition » aurait été plus
bavard et moins vrai.

**Le défaut de la phase, et comment il s'est montré.** L'action annonçait 82
fiches à compléter sur la bibliothèque réelle. Une fois complétées, elle en
annonçait 82. Puis 82. La détection de l'apport comparait les références de
l'infobox avant et après fusion — or `fusionnerInfobox` rend toujours un objet
neuf, même quand elle n'a rien rempli. Toutes les fiches ayant une jumelle avec
infobox se déclaraient donc complétées, indéfiniment.

Aucun test unitaire ne l'aurait attrapé : chacun vérifiait un passage, et un
passage donnait le bon résultat. C'est une boucle de quatre passages sur les
vraies données qui l'a nommé, en montrant un compteur qui ne descend jamais.
La comparaison porte désormais sur le contenu (`memeInfobox`), le compte réel
tombe à 6, puis à 0, et un test d'idempotence garde la porte.

Un compteur qui ne descend pas est pire qu'un compteur absent : il fait douter
de l'action au moment précis où elle vient de faire son travail.

### Phase 32 — Quatre décisions, dont une qui en cachait un défaut

Quatre questions posées d'un coup après l'import des cent quatre-vingts jeux PC,
quatre réponses, quatre changements. Trois sont des choix de goût ; la
quatrième a révélé un défaut vieux de deux phases.

**Les jaquettes** manquaient sur cent quarante-deux fiches. Le rattrapage
automatique en fait douze par ouverture — un rythme dimensionné pour une
bibliothèque qui grandit d'un jeu par semaine, pas pour un import. L'action de
masse reprend la mécanique de « Compléter les notes » : progression, arrêt,
bilan. Et SteamGridDB seul, contre RAWG : ses images sont des jaquettes
verticales 600×900, du même format que les fiches console. Une grille où un jeu
sur trois n'a pas la même forme se lit plus mal qu'une grille où il manque une
image. Le contrôle de rapprochement douteux s'applique : une jaquette fausse ne
se remarque pas dans trois cents fiches, alors qu'une case vide, si.

**Les genres.** L'export Playnite ramenait sept rubriques Steam qui n'en sont
pas — Utilitaires, Retouche photo, Production vidéo, Animation & Modélisation,
Conception & Illustration, Accès anticipé, Free-to-play. Elles décrivent un
logiciel, un modèle économique ou un stade de développement. Écartées dans
`normaliserGenres`, donc à la lecture : la migration la rejoue à chaque
chargement, et les fiches déjà importées se sont nettoyées seules, sans action
ni numéro de version.

**Le tri.** « The Legend of Zelda » se rangeait à T, et le PC a ajouté des
dizaines de titres en « The ». L'article initial est mis de côté au classement,
l'affichage ne bouge pas. Le piège était de retirer un préfixe plutôt qu'un
article : « Alone in the Dark » doit rester à A. D'où l'espace obligatoire après
le mot — et un cas à part pour « L'Ombre », dont l'article n'a pas d'espace, que
la première écriture listait sans jamais pouvoir le retirer.

**Le partage**, enfin, devait suivre l'onglet. Il le suivait déjà : la liste
partagée est la liste affichée, elle-même filtrée par univers. Mais ses libellés,
eux, comparaient encore à la bibliothèque entière. Depuis Console, cent
cinquante-cinq jeux sur trois cent trente-cinq passaient donc pour une
« sélection », le panneau annonçait « ceux que les filtres montrent » alors
qu'aucun filtre n'était posé, et le titre envoyé au copain annonçait « Ma
ludothèque » sans dire laquelle. Un défaut introduit par la séparation console /
PC, invisible tant qu'un seul univers existait, et qu'aucune question sur le
partage n'aurait fait apparaître : il a fallu demander « c'est ce que tu veux ? »
pour aller relire le code et voir que la réponse était déjà non.

### Phase 33 — Deux boutiques, un seul jeu

Neuf titres sur cent quatre-vingts occupaient deux cartes voisines côté PC :
Borderlands 2 sur Steam et Epic, Sims 4 sur Steam et EA app, Fortnite sur Epic
et Xbox. Identiques jusqu'à la jaquette, puisque la complétion de la phase
précédente les avait remplies l'une par l'autre.

Trois voies étaient possibles. Fusionner pour de bon — `boutique` devenant une
liste — est le plus juste dans le modèle, et le plus cher : filtres,
statistiques, import, exclusions, partage, et surtout la perte de l'identifiant
par boutique, qui est ce qui rend les réimports exacts. Supprimer à la main
coûte deux minutes et fait perdre l'information que Tomb Raider est aussi sur
GOG, donc sans DRM. Reste la troisième : masquer à l'affichage.

C'est une règle de rendu, pas une transformation de données. Rien n'est
supprimé, rien n'est migré, la fiche cachée garde sa référence de boutique, et
un interrupteur la fait revenir. Le genre de fonctionnalité qu'on peut retirer
sans rien réparer — ce qui est exactement ce qu'on veut d'un choix de confort.

Deux détails ont demandé une décision. La carte gardée est la plus complète, pas
la première : une bibliothèque où l'on masque la seule fiche à jaquette pour
garder une fiche nue serait pire que le doublon. Et la pastille « Aussi sur PC ·
Steam » désigne précisément une carte retirée de la liste : la toucher rend donc
les doublons visibles, sinon le geste ne fait rien du tout — un bouton qui ne
répond pas est un défaut, pas une protection.

Enfin l'en-tête a été raccourci en cours de route. « 180 jeux · 171 affichés ·
9 doublons masqués » disait trois fois la même soustraction ; « affichés » ne
parle plus que du filtrage, et la ligne tient en deux mentions.

### Phase 34 — Trois sources pour une note, et le droit de ne pas en avoir

« RAWG ça trouve pas les notes pour tous les jeux, il m'en manque 37. » La liste
des trente-six titres, croisée avec l'export Playnite, a dit trois choses que
l'intuition n'aurait pas données.

Dix-neuf sont sur Steam avec leur appid. Et parmi les échecs, plusieurs ne sont
pas des notes manquantes mais des titres manqués : « Hogwarts Legacy :
L'Héritage de Poudlard » a bien un Metascore, seulement RAWG cherche par titre et
celui-ci est en français. Même chose pour « Entropy : Zero 2 » et ses espaces
autour du deux-points. La recherche par identifiant règle ces cas d'un coup — le
magasin Steam rend `metacritic.score` sur un appid, sans clé, et l'import
Playnite a posé l'appid sur la fiche.

Deuxième constat : neuf viennent de GOG, et **sept sont antérieurs à
Metacritic**. Fallout est de 1997, Alone in the Dark 2 de 1993, Al-Qadim de
1994. Deux autres sont des remasters gratuits, un troisième un mod. Aucune
source n'inventera un chiffre que personne n'a calculé — et c'est là qu'était le
vrai défaut : l'application les reproposait indéfiniment dans « À compléter →
Note ». Une action qui ne se termine jamais parce qu'elle n'a pas d'objet. D'où
`noteAbsente`, posé quand les trois sources ont dit non, et la mention « Pas de
note connue » sur la fiche — une ligne absente se lit comme un oubli, une ligne
qui dit l'absence se lit comme une réponse.

Troisième : l'appid ne vit pas forcément sur la fiche qu'on interroge. « Age of
Mythology: Retold » est ici une fiche Xbox, sans numéro Steam — mais la même
bibliothèque en tient une seconde, achetée sur Steam. Le jeu est le même, son
numéro vaut pour les deux : `appidSteam` cherche donc sur la fiche puis sur ses
autres éditions, comme la complétion de la phase 32.

Wikidata ferme la marche, sans clé ni relais, par la propriété P444 qualifiée
par P447 = Metacritic. Sa valeur est un texte, et seule la forme sur cent est
acceptée : une note sur dix multipliée par dix serait une invention.

Le relais gagne une troisième cible. Il ne détient toujours aucun secret — Steam
n'en demande pas — et son test vérifie l'URL composée en interceptant le `fetch`
plutôt qu'en appelant le magasin : un test qui dépend du réseau ne dit rien de
ce qu'on a écrit.

---

### Phase 35 — Le second audit d'ergonomie, et pourquoi le premier n'avait pas suffi

L'application a été reconfrontée à son cahier des charges d'ergonomie, fichier
par fichier cette fois, et mesurée dans le navigateur plutôt que relue. Le
garde-fou `verif:ui` disait « Rien à signaler ». Il avait raison sur ce qu'il
regardait, et c'est exactement le problème : la promenade ne visitait ni les
accordéons d'une fiche — trois champs de liens et un mémo, à 27 px —, ni les
trois panneaux de source, dont le champ de recherche faisait 32 px, ni les
bandeaux flottants du bas, qui n'apparaissent qu'après une action et portaient
donc depuis toujours des boutons de 26 px pour « Recharger », « OK » et
« Annuler » — cette dernière étant la commande la plus pressée de
l'application, celle qui rattrape une suppression avant qu'elle ne devienne
vraie.

Ces mêmes bandeaux étaient posés à `bottom: 20`, sans la zone sûre. Or
`viewport-fit=cover` fait passer la page SOUS la barre de gestes du téléphone,
et vingt pixels n'en sortent pas : le bouton tombait dans la bande où le
balayage du système passe avant l'application. Tout le reste du projet respecte
`--safe-bottom` ; ces trois-là l'avaient manqué parce qu'ils étaient écrits
trois fois, chacun dans son coin.

La fenêtre d'import Xbox, elle, n'était jamais entrée dans la promenade du
tout : elle demande une clé xbl.io pour seulement s'ouvrir. C'était la seule à
réimplémenter le panneau glissant au lieu d'utiliser `Sheet` — même fond noir,
même repli par le bas, mais sans piège à focus, sans Échap, sans verrou de
défilement, sans `role="dialog"` et sans croix. Elle avait donc gardé tous les
défauts que les autres écrans avaient corrigés depuis : des boutons de 39 px —
la hauteur de leur texte, faute de plancher, exactement le bug dont le
commentaire d'`AddModal` raconte la correction —, un « Tout cocher » de 24, des
lignes sans hauteur minimale, un rayon écrit en dur et `85vh` là où `dvh` évite
de passer sous la barre d'adresse. Une fenêtre écrite à part ne reçoit aucune
des corrections faites ailleurs, et personne ne s'en aperçoit.

Le reste s'est trouvé en lisant, pas en mesurant :

Sept éléments cliquables n'étaient pas des boutons — suggestions RAWG et
Wikipédia, vignettes de jaquette, posées sur des `<div onClick>` et des `<img
onClick>`. Trois conséquences invisibles à l'œil : Entrée ne les activait pas,
le piège à focus du panneau ne les voyait pas — Tab sautait donc par-dessus la
liste entière —, et un lecteur d'écran les annonçait comme du texte.

`--bdr` donne 1,3:1 sur son fond. Pour un filet entre deux lignes, c'est sans
conséquence ; mais c'était aussi le contour des champs de saisie et des boutons
fantômes, c'est-à-dire la seule chose qui dise où le contrôle commence, et WCAG
1.4.11 chiffre ça à 3:1. D'où `--bdr-champ`, un second jeton plutôt qu'un
relèvement du premier : monter `--bdr` aurait quadrillé chaque carte de traits
durs pour un gain nul, une carte se distinguant déjà par son fond.

Le corps de l'application n'avait aucune largeur maximale. Les panneaux étaient
plafonnés à 500 px depuis toujours ; le corps, non. Sur un écran de 1440, chaque
onglet s'étirait à 350 px, « Supprimer » se retrouvait à treize cents pixels de
« Modifier la fiche », et une description aurait couru sur cent soixante
caractères par ligne — deux fois ce que l'œil suit. Le contenu s'arrête
désormais à 720 px, mais pas le fond des barres collantes : centrer la barre
elle-même aurait laissé voir la liste défiler dans les bandes nues de chaque
côté.

Deux jetons, `--platine` et `--slate`, étaient déclarés et utilisés nulle part.
`--slate` n'était même pas redéfini pour le thème clair. Les deux échouaient au
contraste s'ils avaient servi.

Une douzaine de `fontSize` étaient écrits sur des champs de saisie qu'une règle
`!important` d'`index.css` écrase à 16 px depuis la phase 13. Du code mort, et
trompeur : il laissait croire qu'un champ faisait 14 px.

Le code de synchronisation était en `type="password"`, et le seul bouton
« Afficher » vivait au bas de l'onglet Services — l'autre onglet. On ne pouvait
donc pas lire sur le téléphone le code qu'il faut retaper sur l'autre appareil.
Chaque valeur masquée porte maintenant son propre œil, ce qui règle du même coup
l'ergonomie des clés : relire la troisième n'oblige plus à défiler jusqu'en bas
en découvrant les deux autres au passage.

Enfin, deux ajustements de disposition. La fenêtre d'ajout mettait « Plateforme »
et « Format » sur deux colonnes, ce que le cahier des charges interdit sur
mobile — le regard descend la première sans voir la seconde. Et le panneau
Actions offrait six choix à plat : les nommer en trois groupes n'en retire
aucun, mais ramène le premier choix à trois.

Le garde-fou a gagné les écrans manquants et deux règles neuves : la séparation
de 8 px entre deux cibles voisines, et la zone sûre du bas. L'une et l'autre ont
trouvé quelque chose le jour même — six paires de boutons à 6 px, dont la barre
d'onglets entière. La seconde ne peut pas se mesurer en pixels ici : sans
encoche, `env(safe-area-inset-bottom)` vaut zéro, et un bandeau correct rend
exactement la même valeur qu'un bandeau fautif. C'est donc la déclaration qui se
lit, pas son résultat. Les deux règles ont été vérifiées en réintroduisant les
défauts qu'elles visent — un garde-fou qu'on n'a pas vu échouer ne prouve rien.

---

### Phase 36 — Les actions descendent dans les Réglages

Le panneau « ⋯ » de l'en-tête a déménagé dans ⚙️, sous un troisième sous-onglet
« Outils », à côté de Sauvegarde et Services.

Le déclencheur est une incohérence que l'audit de la phase 35 avait laissée
passer : « Importer ma bibliothèque Xbox » vivait dans le panneau ⋯ pendant que
« Importer un export Playnite » vivait dans les Réglages. Même geste, même
raison, deux écrans. Ils sont maintenant voisins dans le groupe « Faire entrer
des jeux ».

La vérification qui a décidé de la forme : ces actions travaillent sur `games`,
la bibliothèque entière. Ni l'univers courant, ni les filtres n'entrent dans
leur compte — `jaquettesManquantes` compte sur `games`, pas sur `jeuxUnivers`.
Un panneau qui s'ouvre par-dessus la liste laissait croire le contraire, et
rien ne les rattachait à l'écran d'où l'on venait.

Une seule fait exception, et elle est restée : « Partager la liste » envoie ce
que les filtres montrent, dans l'univers courant. Depuis les Réglages, on
partagerait une sélection qu'on ne voit pas et qu'on n'a pas posée, sous un
libellé qui dirait « ceux que les filtres montrent » sans qu'aucun filtre soit
à l'écran. Elle prend donc la place du « ⋯ » dans l'en-tête, sous la forme
« 📤 » — et une icône qui dit ce qu'elle fait vaut mieux qu'une ellipse qui dit
« il y a autre chose ici ». Elle disparaît sur Stats et Réglages, où il n'y a
pas de liste à partager.

Ce qu'on perd : le « ⋯ » virait au ⏳ accentué pendant une actualisation. Ce
signal doublait déjà les bandeaux de l'en-tête, qui annoncent la même
progression avec de quoi l'arrêter — et qui s'affichent sur tous les onglets,
Réglages compris. On peut donc lancer depuis ⚙️ et arrêter depuis n'importe où.

Deux choses mesurées plutôt que supposées : trois sous-onglets en `flex: 1`
tombent à 105 px sur 360, et « Sauvegarde » y tient sans se tronquer ; et le
nouvel onglet est entré dans la promenade de `verif:ui` en même temps que le
code, faute de quoi on recommençait l'histoire de la phase 35 — un garde-fou
qui ne regarde pas là où on vient d'écrire.

`ActionsSheet.jsx` devient `PanneauOutils.jsx` et perd son enveloppe `Sheet` :
il n'est plus une fenêtre, c'est le contenu d'un onglet. Les lignes n'ont pas
bougé d'un pixel.

---

### Phase 37 — Des statistiques qui savent dans quel univers elles sont

Antoni signale que l'onglet « Circulation » ne sert à rien quand on regarde les
statistiques des jeux PC. Il a raison, et pour une raison déjà écrite ailleurs
dans le projet : toutes les tuiles et tous les blocs de cet onglet comptent des
prêts, et un jeu Steam ne se prête pas. C'est exactement pourquoi l'onglet
« Prêts » de la barre principale disparaît déjà dans cet univers — « un onglet
qui ne mène qu'à un écran vide est pire qu'un onglet absent ». La règle
existait, elle n'avait simplement pas été appliquée un cran plus bas.

Le sélecteur part avec l'onglet : deux sous-onglets dont un seul existe, ce
n'est plus un choix, c'est un bouton qui ne fait rien. L'état `vue` n'est pas
remis à zéro pour autant — en revenant sur Console, on retrouve l'onglet qu'on
y regardait.

Mais l'onglet qui reste avait le même défaut, en moins voyant, et c'est ce que
la vérification a montré avant d'écrire une ligne. « Collection » est écrit pour
la console. Sur PC, « Par plateforme » n'affiche qu'une barre pleine à 100 %,
puisque la plateforme y est constante ; les tuiles « Physiques / Démat »
affichent 0 et le total, puisque `migrateGames` force `format = "démat"` pour
tout jeu PC ; et « Où tu choisis le mieux » n'aurait qu'une ligne, « PC », qui
redit la moyenne générale. Retirer Circulation sans toucher à ça aurait échangé
un onglet vide contre trois blocs vides de sens.

Ce qui varie dans une bibliothèque PC, c'est la boutique — et c'est déjà ce que
les filtres de cet univers utilisent. `statsCollection` gagne donc `parBoutique`
et `noteParBoutique`, et les trois blocs changent de sujet plutôt que de
disparaître. Les tuiles deviennent Total / Boutiques / Notés.

Une fiche PC sans boutique existe : un jeu ajouté à la main, un import dont la
source n'en donnait pas. Elle est comptée sous « Sans boutique » plutôt
qu'écartée, et un test vérifie que la somme des barres égale le total — sans
quoi l'écran afficherait 131 en tuile et 128 en barres, à trois lignes d'écart.

Le bloc « Physique et démat », lui, n'a rien demandé : son garde
`formatParPlateforme.length > 1` le masquait déjà côté PC, où il n'y a qu'une
plateforme. Vérifié plutôt que supposé, et donc pas touché.

Mesuré sur la vraie bibliothèque : 131 jeux PC, 9 boutiques — Steam 65, GOG 25,
Epic 24, puis Xbox, Amazon, EA app, Battle.net, P2P, Rockstar Games —, 103
notés. Et l'écran des statistiques PC est entré dans la promenade de
`verif:ui`, qui visitait l'univers PC et les statistiques console sans jamais
croiser les deux.

---

### Phase 38 — Deux fausses séries, et la réparation qui n'a demandé aucune retouche

Deux fiches portaient une série qui n'en était pas une : « Inc. » sur *Plague
Inc: Evolved* et « WB Games » sur *Hogwarts Legacy*. Antoni a demandé de les
corriger dans ses fiches.

Elles ne se corrigent pas dans ses fiches : sa bibliothèque vit sur son
téléphone, et rien d'ici ne l'atteint. Mais le nettoyage des séries vit dans
`migrateGames`, qui rejoue à chaque chargement sur ce qui sort du stockage —
c'est ce qui avait déjà fait disparaître « AmplitudeStudios » des fiches
importées avant la règle. Corriger la règle corrige donc les fiches, sans qu'on
y touche et sans réimport.

Restait à écrire la règle sans casser les vraies séries. Les deux cas ne se
ressemblent pas.

« Inc. » est une forme juridique seule. Playnite range *Plague Inc: Evolved*
sous deux séries, « Plague Inc. » et « Inc. », et la seconde est la fin d'un nom
d'entreprise dont le début s'est perdu. Aucune franchise ne s'appelle « Inc. » :
elle s'écarte sans avoir besoin d'un studio à qui se comparer. La liste s'arrête
aux formes juridiques — « Games », « Studios », « Entertainment » terminent des
noms de studio mais peuvent porter une vraie franchise, et les écarter seuls
coûterait plus qu'ils ne rapportent.

« WB Games » est le sigle de l'éditeur « Warner Bros. Games ». Les deux
désignent la même entreprise sans se ressembler assez pour être rapprochés
caractère à caractère — c'est pourquoi la règle existante les manquait, et
pourquoi j'avais d'abord annoncé le cas comme non corrigeable à bon compte. Il
l'est, à deux conditions tenues ensemble : le même dernier mot, qui doit être un
suffixe de studio, et des initiales qui correspondent — « WB » pour « Warner
Bros. ». La double condition est ce qui rend la règle sûre. Le suffixe seul
écarterait « Hunger Games » chez un éditeur nommé « X Games » ; les initiales
seules, n'importe quel sigle.

Vérifié sur la vraie bibliothèque, dans le navigateur, avec les 288 jeux : au
chargement, les deux fiches perdent leur fausse série, plus aucune ne porte
« Inc. », « Ltd » ou « WB Games », et les quatre autres séries que l'audit
signalait — « Wizarding World », « Harry Potter », « Dungeons & Dragons »,
« James Bond » — ne bougent pas. Elles sont légitimes ; Antoni n'a simplement
qu'un seul jeu de chacune.

Un détail qui n'était pas prévu et qui tombe bien : *Hogwarts Legacy* existe en
trois exemplaires — Epic, Steam et une fiche sans boutique —, et seule celle de
Steam portait « WB Games ». Vidée, elle retrouve « Wizarding World » par
⚙️ → Outils → « Remplir depuis les autres éditions », qui la reprend de sa
jumelle Epic. *Plague Inc: Evolved* n'a pas de jumelle : sa série reste vide, et
« Plague Inc. » demande une saisie à la main. Mieux vaut une série absente
qu'une série fausse.

---

### Phase 39 — La même application, dans un APK

Antoni veut son application sur son téléphone, avec les fichiers dedans. Deux
routes existaient. La TWA n'embarque rien : elle ouvre le site en plein écran,
garde l'origine et donc le relais intact, et se met à jour toute seule — c'est
ce que je recommandais. Il a tranché pour l'autre : une vraie application
autonome. Capacitor, donc, et ce chapitre dit ce que ce choix coûte, parce
qu'il coûte quelque chose.

La partie facile d'abord. Deux constructions au lieu d'une, et elles ne
diffèrent que par deux choses : la base des chemins, `./` au lieu de
`/game-library/`, et l'absence de service worker. Ce dernier n'a rien à mettre
en cache puisque tout est déjà dans l'APK, et la bannière « Nouvelle version »
qu'il déclenche n'aurait rien à annoncer — les mises à jour arrivent par un
nouvel APK. Tout le reste du code est commun, et c'est précisément ce qui
empêche le site et l'application de diverger.

La partie qui se paie, ce sont les endroits où une WebView n'est pas un
navigateur. Ils se sont trouvés en cherchant, pas en devinant : une recherche
des `<a download>`, des `target="_blank"` et des schémas non-web dans le code.

Le plus grave était l'export. Une WebView Android ignore purement et simplement
l'attribut `download` : le bouton « ⬆ Exporter » n'aurait rien fait, sans
message, et l'export de secours de l'écran d'erreur non plus. Or l'export est
la seule copie de la bibliothèque qui sorte de l'appareil, et dans une
application installée le stockage local est tout ce qu'il y a. Un défaut
silencieux sur la sauvegarde, découvert le jour où on en a besoin. Le fichier
est donc vraiment écrit, puis le panneau de partage du système s'ouvre pour que
l'utilisateur décide où il va.

Ensuite le bouton Retour, qui aurait quitté l'application alors qu'un panneau
est visiblement au premier plan. Échap joue ce rôle au clavier depuis la phase
des panneaux glissants ; c'est le même contrat, et il tenait en trois lignes
dans `Sheet.jsx`.

Puis les liens sortants — huit, vers YouTube, jeuxvideo.com, IGN, Wikipédia,
les liens personnels d'une fiche et le « obtenir ↗ » des Réglages. Dans une
WebView ils se chargent *dedans*, et l'application devient un navigateur sans
barre d'adresse dont on ne ressort pas. Les retoucher un par un aurait laissé
le neuvième se glisser hors de la règle : un seul écouteur en phase de capture,
posé avant le premier rendu, les couvre tous, y compris ceux qui n'existent pas
encore. Les schémas qui ne sont pas du web, comme le `sms:` de relance d'un
emprunteur, continuent d'aller au système, qui sait déjà quoi en faire.

Les quatre vivent dans `src/lib/natif.js`, nommés, plutôt qu'en `if` dispersés
dans les composants. Le jour où une cinquième différence apparaît, on sait où
elle va.

Le relais gagne une origine. Capacitor sert les fichiers depuis une origine
locale et non depuis le site : sans elle, l'application installée perdait d'un
coup les jaquettes SteamGridDB, l'import Xbox, les notes Steam et la
synchronisation. Quatre pannes sans rapport apparent pour une ligne manquante —
d'où un test qui vérifie cette origine précise, et un commentaire qui dit ce
que cette liste protège vraiment. Ce n'est pas une barrière de sécurité : un
appel hors navigateur l'ignore complètement. Elle empêche un site tiers
d'utiliser le relais depuis le navigateur d'un visiteur, et ce qui protège la
sauvegarde reste le code de synchronisation.

Les icônes ne sont pas dessinées mais dérivées. Android veut une icône
adaptative à deux couches, que le système recadre en rond ou en carré selon le
téléphone ; livrer une seule image carrée donne une icône rognée de travers sur
la moitié des lanceurs. L'avant-plan existait déjà — le `maskable` de la PWA est
exactement une image qui garde ses marges de sécurité — et le fond est le noir
de l'application. Un script les fabrique depuis `public/`.

Ni `android/` ni `assets/` n'entrent dans le dépôt. Le projet a pour règle
qu'aucun fichier engendré n'y entre, ce qui avait déjà fait écarter un dossier
`docs/` commité pour GitHub Pages ; cinquante fichiers de Gradle que personne
ne relit ne méritent pas d'exception. Ils sont engendrés à la construction, par
un workflow qui tourne à la demande plutôt qu'à chaque push — un APK que
personne ne télécharge coûte cinq minutes de machine pour rien.

Vérifié autrement que par la compilation : le paquet destiné à l'APK a été
servi à la racine comme la WebView le sert, et ouvert dans un navigateur — 94
jeux affichés, aucun 404, aucun service worker, aucune erreur. Et l'export du
site a été rejoué en cliquant vraiment sur le bouton, parce que je l'avais
réécrit pour les deux côtés : le fichier se télécharge toujours, avec ses 94
jeux.

Deux choses qu'il faut savoir et qui ne sont pas des défauts. L'application
démarre vide : son stockage n'est pas celui de la PWA installée dans Chrome, et
la bibliothèque se récupère par la synchronisation ou par un import. Et le site
et l'application deviennent deux bibliothèques distinctes, ce qui fait passer la
synchronisation d'optionnelle à nécessaire dès qu'on utilise les deux.

Au passage, `playwright` a été déclaré en dépendance de développement. Il ne
l'était pas, alors que `npm run verif:ui` en dépend : sur un clone neuf, la
commande documentée échouait.

---

### Phase 40 — Ce qui peut vivre sur le téléphone y vit

Antoni demande de regarder tout ce qui peut être gardé en local. La réponse
tient en deux trous, dont un que j'avais creusé la veille.

L'inventaire d'abord, parce qu'il est rassurant : la bibliothèque entière est
déjà sur l'appareil. Quatre cent vingt-quatre kilo-octets — titres, genres,
notes, descriptions, infobox, prêts et leur historique, tags, liens
personnels — plus les préférences, le thème, la liste des écartés, le code de
synchronisation et les clés. Tout ce que l'enrichissement a rapporté est
*stocké*, jamais redemandé. Une fois une fiche remplie, le réseau ne sert plus
qu'à deux choses.

La première est les jaquettes, et c'est le trou que j'avais fait. Une jaquette
est une URL ; sur le site, le service worker les garde soixante jours et on les
revoit hors ligne. En retirant ce service worker de la version Android — à
raison, il n'avait rien à mettre en cache puisque les fichiers sont dans
l'APK — j'ai emporté ce cache avec lui. L'application retéléchargeait donc les
deux cent quatre-vingt-huit images à chaque lancement et n'affichait que des
cadres vides sans réseau. Le site était devenu meilleur que l'application sur
le seul point où l'application devait gagner, et je l'avais annoncé comme sans
conséquence.

Le choix qui compte dans la correction n'est pas de descendre les images, c'est
de ne pas toucher au champ `cover`. L'URL reste la référence : c'est elle qui
part dans l'export et la synchronisation, elle que lit le site, elle qu'un
autre appareil saura redescendre. Écrire un chemin de fichier local à la place
aurait rendu l'export illisible partout ailleurs — un export qui ne s'importe
nulle part n'est pas une sauvegarde. L'index qui associe une URL à son fichier
vit donc à part, dans sa propre clé, exactement comme les clés d'API et le code
de synchronisation vivent hors de `gl_v2` et pour la même raison.

Deux détails qui font la différence à l'usage. L'opération écrit dans l'index à
chaque image plutôt qu'à la fin : interrompue à la centième, elle garde les
quatre-vingt-dix-neuf premières et reprend où elle s'est arrêtée. Et
l'affichage retombe sur l'URL si le fichier local a disparu — le système peut
nettoyer un stockage —, en réutilisant le `onError` qui existait déjà pour les
URL mortes.

Le second trou était les polices. Inter et Press Start 2P venaient de Google
Fonts et ne figuraient dans aucun build : hors ligne, le titre perdait sa police
pixel et tout le texte retombait sur celle du système. Celui-là valait pour le
site aussi, il s'y voyait seulement moins. Seul le sous-ensemble `latin` est
embarqué, et « vérifié plutôt que supposé » a eu un sens littéral ici : plutôt
que de parier sur ce que contient un sous-ensemble, j'ai ouvert les deux
fichiers et regardé la table de caractères — œ, Œ, les guillemets français, le
tiret cadratin et l'apostrophe typographique y sont tous. Les règles
`@font-face` sont écrites à la main plutôt qu'importées du paquet : les siennes
déclarent un repli `.woff` à côté du `.woff2`, que Vite embarquait et qu'aucun
navigateur ne demandera jamais — cent dix kilo-octets de poids mort. Le paquet
construit est passé de 684 à 580 kilo-octets avec les polices dedans.

Ce qui reste en ligne, et doit le rester : chercher une jaquette, compléter une
note, actualiser une description, importer Xbox, synchroniser. Ce sont des
interrogations, pas de l'affichage.

Le bouton n'apparaît que dans l'application. Sur le site, le service worker
fait déjà le travail, et proposer d'« enregistrer » y serait un bouton qui ne
répare rien — vérifié dans le navigateur, avec la vraie bibliothèque : les cent
cinquante-sept jaquettes de l'univers console s'affichent, les adresses
demandées sont les URL d'origine inchangées, et le groupe « Garder sur
l'appareil » n'existe pas.

---

### Phase 41 — La clé qui manquait, et l'APK qui refusait de se mettre à jour

Le second APK a refusé de s'installer par-dessus le premier. « Application non
installée », sans autre explication.

Rien à voir avec le téléphone ni avec la construction, qui était verte : Android
n'identifie pas une application par son nom mais par la clé qui l'a signée. Deux
APK signés par deux clés différentes sont deux applications étrangères l'une à
l'autre, et la seconde ne remplace pas la première. Or le workflow ne fixait
aucune clé — et Gradle, faute de clé de débogage, en fabrique une à la volée.
Sur une machine de CI neuve à chaque exécution, cela veut dire une clé neuve à
chaque APK. J'avais annoncé le contraire à l'installation : « même signature de
débogage, tes données restent ». C'était faux, et la seule issue a été de
désinstaller — donc d'effacer la bibliothèque locale, que seuls l'export et la
synchronisation ont sauvée.

La clé du premier APK était perdue avec la machine qui l'avait fabriquée :
aucune signature ne pouvait plus se faire passer pour une mise à jour de
celui-là. Une désinstallation était inévitable. Le travail consistait à ce
qu'elle soit la dernière.

**Première tentative : ne rien ajouter à la configuration Gradle.** Le projet
`android/` est engendré à chaque construction et n'entre pas dans le dépôt — y
écrire un bloc `signingConfigs` demande de retoucher après coup un fichier
produit par Capacitor. Or la configuration de débogage d'Android lit déjà un
chemin fixe, `~/.android/debug.keystore`, avec des mots de passe publics. Y
déposer la bonne clé avant d'appeler Gradle : zéro ligne de configuration.

**Elle n'a pas marché**, et c'est le garde-fou qui l'a dit. La construction a
réussi, l'étape qui dépose la clé n'a rien signalé, le secret était bien là — et
l'APK est ressorti signé par une troisième clé, ni celle du premier APK ni
celle qu'on venait de déposer. Cet emplacement « fixe » ne l'est pas : il se
résout à partir de variables d'environnement propres à la machine, et sur un
coureur GitHub il ne pointe pas là où le shell écrit avec `~`.

**Ce qui marche : écrire le chemin noir sur blanc.** Le magasin est déposé dans
le répertoire temporaire de l'exécution et un bloc `signingConfigs` est ajouté
au `build.gradle` engendré, avec son chemin absolu. C'est la retouche d'un
fichier produit qu'on voulait éviter — mais c'est une addition en fin de
fichier, pas une lecture de sa structure : sa forme peut changer sans que cela
casse. Le détour par l'implicite aura coûté une construction ; l'explicite ne
dépend de rien.

Le secret n'ajoute aucune confidentialité — les mots de passe de cette clé sont
documentés par Android. Il empêche seulement un inconnu de signer un APK au nom
de cette application.

**Trois vérifications, parce qu'aucune de ces pannes ne se verrait avant le
téléphone.** Si le secret manque, la construction s'arrête au lieu de retomber
sur une clé aléatoire. Le magasin est relu dès qu'il est écrit, ce qui
distingue un secret mal collé d'un problème de configuration — la première
version ne le faisait pas, et il a fallu lire les journaux pour savoir laquelle
des deux pannes on regardait. Enfin l'empreinte de l'APK produit est comparée à
celle attendue, inscrite en clair dans le workflow : une empreinte de
certificat est une identité publique, pas un secret. C'est elle qui a rattrapé
la première tentative.

---

### Phase 42 — Deux cent soixante-quatre échecs sur deux cent soixante-quatre

L'APK enfin installable, « Enregistrer les jaquettes sur l'appareil » a rendu
« 0 enregistrée sur 264 · 264 échecs ». Une panne totale et silencieuse.

L'explication la plus évidente — une autorisation de stockage qu'Android
n'aurait pas demandée — était fausse : les fichiers vont dans le dossier privé
de l'application, auquel elle accède sans rien demander à personne. Un échec
sur deux cent soixante-quatre aurait été un réseau capricieux ; deux cent
soixante-quatre sur deux cent soixante-quatre, c'est du déterminisme, donc du
code.

Il a fallu descendre dans le greffon lui-même. `Filesystem.downloadFile` accepte
une option `recursive` et la documentation la décrit ; son implémentation
Android — la voie héritée que le greffon garde par compatibilité — ne la lit
nulle part. Elle crée le dossier racine, puis ouvre en écriture un fichier situé
dans un sous-dossier qui n'existe pas. Chaque image, la même exception.

La correction tient en trois lignes : créer le dossier avant la boucle. Ce
qu'elle apprend vaut plus — **une option acceptée n'est pas une option
appliquée**, et rien dans la signature ne le disait.

Deux autres choses ont changé pendant l'enquête. Le premier motif d'échec est
désormais retenu et affiché : « 264 échecs » n'apprend rien à personne, alors
qu'« aucun fichier de ce type » aurait pointé le dossier manquant tout de suite.
Et le ménage supprimait un chemin absolu là où la suppression en attend un
relatif à un dossier nommé : la descente et le ménage passent maintenant par le
même calcul, avec un test qui le vérifie — deux constructions parallèles du même
chemin, c'est une divergence qui attend son heure.

---

### Phase 43 — Quatre chantiers menés sans rien demander

« Fais tout ce que tu peux faire sans moi. » Quatre des sept entrées de la liste
proposée ne demandaient personne. Les trois autres — vérifier le bouton Retour
et le partage sur un vrai téléphone, passer en build release, rendre sa série à
*Plague Inc.* — attendent, et c'est normal : elles demandent un appareil, un
essai, ou une décision.

**Le rendez-vous de la liste.** Le commentaire qui justifie la suppression de la
pagination se terminait par « pour le jour où la bibliothèque aura doublé ».
155 → 288 : le jour était venu, et le chiffre du README ne valait plus rien.
Mesuré d'abord — 2 471 ms pour monter la liste complète, processeur ralenti six
fois ; 880 ms pour le pire cas nommé par ce commentaire. Pas de bibliothèque de
virtualisation, qui aurait coûté les en-têtes collants et la recherche du
navigateur : `content-visibility: auto`, qui ne retire rien du document. Les
89 px de hauteur estimée sont une mesure, pas un chiffre rond. Après : 1 727 et
711 ms.

**Le numéro de version.** `versionCode 1` pour toutes les constructions, parce
que Capacitor l'engendre une fois et ne le touche plus. Pour Android comme pour
qui les regarde, deux APK différents étaient la même chose. Le numéro
d'exécution du workflow ne recule jamais et ne se répète pas ; le nom emporte en
plus le commit, et ⚙️ affiche le tout.

**Vingt-six écrans de démarrage pour un fond noir.** Les douze variantes sombres
étaient les doubles exacts de leurs jumelles de jour : 350 Ko. Le script qui les
retire compare chaque fichier avant de le supprimer — le jour où le sombre
différera du clair, il survivra. Et une supposition de l'ancien commentaire —
« sans splash sombre explicite, le système en invente un blanc » — a été
vérifiée en le retirant pour voir : l'outil engendre bien un écran à lui, gris.
Elle est devenue une mesure.

**Des icônes claires sur un en-tête clair.** L'application met à jour
`theme-color` depuis toujours, mais dans une WebView cette balise ne dit rien à
la barre d'état. Téléphone en sombre et application en clair — un cas que les
modes « Clair » et « Noir profond » rendent possible par construction —, le
système dessinait des icônes claires sur l'en-tête clair.

**Deux greffons proposés puis écartés**, et c'est le point qui compte. Le
clavier : aucun champ masqué observé, et le manifeste laisse déjà Android
redimensionner la WebView — ajouter un greffon pour un problème que personne n'a
vu, c'est suivre une liste. Le retour haptique : une vibration qu'on ne peut pas
désactiver se décide en la sentant, pas en lisant un diff.

---

### Phase 44 — Un bouton Retour qui ne faisait rien

Antoni a essayé les deux comportements que personne n'avait vus fonctionner.
L'export ouvre bien le panneau de partage. Le bouton Retour, lui, « ne fait
rien » — et c'était exact au pied de la lettre : ni refermer, ni quitter.

La raison est dans le code de Capacitor, pas dans le nôtre :

    if (!hasListeners("backButton")) {
        if (webView.canGoBack()) { webView.goBack(); }
    }

Sans écouteur enregistré, il remonte l'historique de la WebView ; s'il n'y en a
pas, il ne se passe rien et l'activité ne se termine pas. Or une application à
une seule page n'a pas d'historique, et notre écouteur n'était posé que pendant
qu'un panneau était ouvert — c'est-à-dire presque jamais. Le reste du temps, le
bouton était mort, et on ne pouvait plus sortir de l'application autrement que
par le geste d'accueil.

**Le défaut n'était pas dans la ligne écrite mais dans l'endroit où elle
vivait.** Le panneau posait son propre écouteur, ce qui réglait le cas du
panneau et laissait tout le reste sans réponse. Un seul écouteur, posé avant le
premier rendu comme celui des liens sortants, tranche : quelque chose au premier
plan, on le referme ; rien, on quitte.

Une pile plutôt qu'un drapeau : un panneau peut en ouvrir un autre, et Retour
doit alors les refermer un par un. Elle vit dans son propre module, qui ne
connaît ni Android ni Capacitor — la décision qui compte, « fermer ou quitter »,
se teste donc sans téléphone, et trois tests la couvrent.

L'installation se fait dans `main.jsx` et non dans un effet de React : StrictMode
monte les effets deux fois en développement, et deux écouteurs auraient quitté
l'application au premier appui.

---

### Phase 45 — Ce que la bibliothèque disait d'elle-même

Trois chantiers, une seule méthode : lire l'export réel au lieu d'imaginer ce
qui manque.

**Dix-neuf épisodes absents.** Chaque fiche stocke l'épisode qui la précède et
celui qui la suit ; personne ne rapprochait ces noms de ce qui est possédé. Le
rapprochement donne Halo 2, Gears of War 2, Red Dead Redemption, Max Payne 2 —
dix-neuf titres que les fiches nomment et que la bibliothèque n'a pas.
L'égalité est stricte : une comparaison par inclusion conclurait qu'on possède
*Red Dead Redemption* parce qu'on a *Red Dead Redemption 2*. Les épisodes
gagnent leur propre ligne, ce qui répare un silence au passage — une fiche sans
série nommée voyait sa parenthèse disparaître avec la ligne « Série », donnée
stockée et jamais affichée.

**Trois champs jamais remplis.** `myLinks` valait `["","",""]` sur les 288
fiches : 864 champs de lien, pas un seul rempli depuis la création du projet.
`tips`, 0 sur 288. `tag`, une seule valeur en circulation, `eshop-import`, posée
par un import qui n'existe plus. Ils partent par le mécanisme qui avait déjà
emporté le temps de jeu, donc les fiches se nettoient au chargement. Une garde
part avec eux : `estLienSur` et la règle d'audit « lien non ouvrable »
protégeaient le seul endroit où une chaîne saisie devenait un `href`.

**Un onglet sur quatre qui n'avait jamais servi.** Zéro prêt en cours, zéro dans
l'historique, sur 89 jeux physiques. L'onglet, son filtre et la vue
« Circulation » n'apparaissent plus qu'à partir du premier prêt — la règle qui
les faisait déjà disparaître côté PC, prolongée. Prêter reste sur la fiche.

**Deux défauts trouvés en chemin, et c'est ce qui rend l'exercice utile.** Le
premier : retirer les champs a fait remonter dans le cadre quatre pastilles de
liens hautes de 26 px contre un plancher de 44 — la vérification d'ergonomie ne
mesure que ce qui est à l'écran, et elles s'étaient toujours trouvées plus bas.
Elles étaient dans cet état depuis toujours. Le second : j'ai déclaré `aPrete`
cent lignes après son premier usage, et l'application entière est tombée sur son
garde-fou d'erreurs — exactement la zone morte temporelle déjà consignée dans
« Bugs notables ». Elle a été trouvée en ouvrant l'application, pas en relisant
le diff.

---

### Phase 46 — Le panneau enfermé dans sa fiche

« Pendant l'édition d'une fiche je peux plus scroller pour aller chercher le
champ que je vais modifier. »

`content-visibility: auto`, posé la veille sur les fiches pour ne pas dessiner
celles qui sont hors écran, implique `contain: paint`. Et un élément qui
confine sa peinture devient **bloc conteneur pour ses descendants
`position: fixed`**. Les cinq panneaux d'une fiche — corriger, RAWG, Wikipédia,
jaquette, vider — sont rendus à l'intérieur de cette fiche. Ils s'y sont donc
trouvés enfermés.

Mesuré plutôt que déduit : le voile du panneau, qui doit couvrir la fenêtre de
390×800, mesurait 360×904 positionné à −225 ; le contenu à faire défiler
comptait 1846 px pour une fenêtre de 153. C'est exactement le symptôme décrit.

**Le portail n'est pas le pansement du jour, c'est la bonne place.** Un dialogue
modal n'appartient pas au sous-arbre qui l'a ouvert ; rendu à la racine du
document, aucun ancêtre ne pourra plus jamais le confiner, quel que soit le
prochain `transform`, `filter` ou `contain` qu'on posera sur une fiche.

**Ce qui m'a le plus gêné est que rien ne l'a vu.** Ni les tests, ni
`verif:ui`, qui mesurait consciencieusement des tailles de cible dans un
panneau dont la géométrie était déjà fausse. Ce défaut n'a de symptôme qu'à
l'usage — on ne peut plus faire défiler —, et je ne m'en serais pas aperçu en
relisant le diff. D'où une règle qui nomme la cause au lieu d'attendre l'effet :
tout élément `position: fixed` dont un ancêtre crée un bloc conteneur est
signalé, avec le nom de l'ancêtre et la propriété fautive. Vérifiée dans les
deux sens — en retirant le portail, elle dit « DIV — enfermé par « gl-card »
(content-visibility: auto) » sur trois étapes de la promenade.

Et la promenade elle-même s'appuyait sans le savoir sur cette géométrie fausse :
un panneau resté ouvert ne couvrait pas la barre d'onglets, puisqu'il était
confiné. Corrigé, il la couvre — comme il l'a toujours fallu.

---

### Phase 47 — La fiche s'ouvre là où on est

« Quand je suis en vue grille et que je veux accéder au détail d'une fiche, ça
me repasse automatiquement en vue liste. »

Le diagnostic était juste, et la cause structurelle : le détail vivait *dans* le
composant de la ligne, replié en dessous. La grille et la vue compacte ne
savaient donc pas l'afficher — elles n'avaient d'autre moyen que de basculer la
liste entière pour aller le chercher, détruisant la vue choisie et sa position.

`GameCard` faisait 771 lignes et contenait deux choses distinctes : trente
lignes de ligne repliée, et quatre cent quatre-vingt-dix de détail. Séparées en
`LigneJeu` et `FicheDetail`, le détail devient un panneau que les trois vues
ouvrent de la même façon.

**Ce que j'avais annoncé et qui ne s'est pas produit.** J'attendais un gain au
démarrage : les 288 lignes montaient chacune vingt-huit `useState` et quatre
`useRef` — la machinerie des cinq panneaux d'édition — pour afficher une
jaquette et un titre. Mesuré avant et après sur la vraie bibliothèque,
processeur ralenti six fois : 1 727 ms contre 1 770. Rien, à la variance près.
Le coût du montage n'était pas là. En revanche le pire cas — effacer la
recherche pour faire revenir toute la liste — passe de 711 à 558 ms, un
cinquième de moins. J'avais dit que je mesurerais plutôt que d'annoncer ; la
mesure dit non sur le démarrage, et c'est ce qui est écrit.

**Une heure perdue sur un défaut qui n'existait pas.** Le défilement semblait
sauter de 2 000 à 1 184 px à l'ouverture d'une fiche. J'ai écarté
`content-visibility`, le verrou de défilement, la mise au point du panneau,
puis ajouté au panneau de quoi mémoriser et rendre la position — qui ne
marchait pas. La cause était mon banc d'essai : Playwright centre l'élément
visé avant de cliquer. En déclenchant le clic depuis la page, la position ne
bouge pas d'un pixel. La machinerie ajoutée a été retirée : on ne garde pas un
correctif pour un défaut qui n'existe pas.

**Un vrai défaut, celui-là, né de l'imbrication.** Le détail étant devenu un
panneau, ouvrir « RAWG » par-dessus en fait deux. Or chaque panneau posait son
propre écouteur d'Échap sur le document : une touche les fermait tous les deux.
Le bouton Retour, lui, n'avait pas ce défaut — il passe par la pile écrite
l'avant-veille. Échap y passe désormais aussi, avec la même règle : seul le
dessus répond. Un test le couvre.

---

### Phase 48 — La navigation descend, et un garde-fou gagne sa place

Refusée deux fois, acceptée à la troisième — après trois maquettes construites
et rendues avec la vraie bibliothèque plutôt que dessinées. Antoni a choisi la
troisième : les quatre onglets en bas, l'engrenage qui reste en haut avec sa
pastille, et « + Ajouter » en bouton rond flottant.

**L'engrenage ne descend pas, et c'est un choix.** En cinquième entrée d'une
barre à quatre, il aurait été plus étroit que les autres — donc moins important
en apparence, alors qu'il ne l'est pas. Il garde dans l'en-tête la taille des
autres commandes, et sa pastille de sauvegarde avec.

**Le bouton flottant a produit un vrai défaut, et la mesure l'a attrapé.** Posé
au-dessus de la barre, il tombait exactement sur le « Annuler » du bandeau de
suppression : le point central du bouton renvoyait « Annuler ». C'est le pire
endroit possible pour une collision, puisque l'une des deux commandes rattrape
la perte d'un jeu.

**Trois tentatives, et ce que chacune a appris.** Le monter de soixante-seize
pixels : suffisant pour un bandeau d'une ligne, pas pour deux — la vérification
d'ergonomie l'a dit à la seconde tentative. Mesurer la hauteur du bandeau à
l'exécution : correct, mais un bandeau vit au-dessus des panneaux modaux et le
bouton en dessous, les deux ne peuvent donc pas partager un conteneur, et l'un
devrait observer la taille de l'autre pour trois secondes d'affichage.
L'effacer : le bandeau est transitoire et réclame précisément l'attention que le
bouton détournerait. C'est celle-là.

**La règle qui l'a trouvé a dû être réécrite deux fois, et c'est l'histoire la
plus instructive de cette phase.** Première version : le point central d'une
commande flottante renvoie-t-il une AUTRE commande flottante ? Elle marchait sur
le cas réel, et restait muette dans la promenade. Deuxième cause : elle ne se
déclenchait qu'au recouvrement complet, alors qu'un chevauchement partiel est
déjà un défaut — comparer les rectangles, pas interroger un point. Troisième
cause, une fois la règle bonne : la promenade supprimait « Watch Dogs », dont le
bandeau est trop étroit pour atteindre le bouton. Elle supprime désormais le jeu
au titre le plus long de la bibliothèque de démarrage, et la règle crie aux
trois largeurs d'écran quand on réintroduit le défaut.

Une règle qu'on n'a pas vue échouer ne protège rien. Celle-ci a été vérifiée
dans les deux sens, sur le cas qui l'a fait écrire.

---

### Phase 49 — Cinq choses qu'une page web ne peut pas faire

Une liste numérotée, cinq « oui » et un « laisse tomber ». Le fil conducteur
n'est pas la nouveauté : c'est ce qu'une application installée peut faire et
qu'un onglet de navigateur ne peut pas, par construction.

**Recevoir un fichier.** Une page ne peut pas être une destination : importer
une sauvegarde passait forcément par un sélecteur de fichiers. Une application
se déclare capable d'ouvrir du JSON et apparaît dans le « Ouvrir avec » du
gestionnaire de fichiers, de Drive, d'une pièce jointe.

Deux filtres, pas un. Le premier croit le type annoncé. Le second existe parce
qu'une sauvegarde passée par Drive ou par un message ressort souvent en
`application/octet-stream` : on retombe alors sur l'extension. Le premier seul
n'aurait servi à rien dans le cas le plus fréquent.

C'est « Ouvrir avec » et non « Partager vers », et la lecture du code du greffon
l'a tranché avant qu'on l'écrive : `if (!Intent.ACTION_VIEW.equals(action) ||
url == null) return;`. Déclarer ACTION_SEND aurait fait apparaître
l'application dans le panneau de partage, où elle n'aurait rien reçu — pire que
de ne pas y être.

**Parler à quelqu'un qui n'est pas devant l'écran.** La pastille sur ⚙️ et la
ligne orange disent déjà qu'une sauvegarde vieillit, à condition qu'on ouvre
l'application. Or c'est quand on cesse de l'ouvrir qu'elle vieillit.

La règle qui compte n'est pas « sept jours », c'est celle qui décide de ne rien
faire : le rappel ne se replanifie que si la date de sauvegarde a bougé. Sans
elle, chaque ouverture aurait repoussé le rendez-vous au lendemain matin, et
celui qui ouvre tous les jours n'aurait jamais été prévenu — l'inverse exact du
but. Éteint par défaut, et la permission demandée seulement quand on l'allume :
sur Android, un refus est définitif.

**Se passer du relais.** Trois services ne renvoient pas d'en-tête CORS, et le
Worker du projet ne fait rien d'autre que redemander la même chose depuis un
endroit où la règle ne s'applique pas. Cette règle est une règle de navigateur :
l'application installée appelle la source directement.

J'y étais opposé, et j'avais tort sur la portée plutôt que sur le fond. Mon
objection tenait : `/sync` n'est pas un relais mais un espace de stockage, et
qui synchronise garde son Worker. Ce que j'avais sous-estimé, c'est le gain pour
qui ne synchronise pas — l'application lui devient utilisable sans aucun
serveur. La table des cibles existe désormais des deux côtés, et une
vérification de cohérence les compare : un service déplacé côté Worker
marcherait encore sur le site et casserait dans l'application seule.

**Lire un code-barres.** Une expérience, et écrite comme telle. Trois maillons —
la caméra lit un EAN, une base de produits rend un libellé, la recherche
existante cherche ce libellé — et c'est le deuxième qui décide de tout. Rien ne
garantit qu'une boîte européenne d'un jeu de 2019 figure dans une base dont la
raison d'être est le commerce en ligne.

D'où la forme : chaque maillon dit où il a cassé. « Code mal lu », « pas dans la
base », « quota atteint » n'appellent pas les mêmes suites. La clé de contrôle
de l'EAN est vérifiée avant tout appel — sans elle, un chiffre de travers
ressortirait comme un produit introuvable et on aurait cherché le défaut du
mauvais côté.

Le nettoyage du libellé reste timide et c'est délibéré : il enlève l'emballage,
jamais le jeu. « Remastered » et « Definitive Edition » sont des fiches
distinctes, pas des variantes de boîte.

**Ne plus être une construction de débogage.** L'APK était marqué `debuggable` :
n'importe quel appareil branché en USB pouvait lire les données. Sans le lecteur
de codes-barres, l'absence de réduction de code n'aurait pas pesé lourd ; avec
CameraX et ML Kit, la plus grande part de l'APK n'est jamais appelée.

Deux pièges, tous deux invisibles jusqu'au téléphone. `proguardFiles` complète
la liste au lieu de la remplacer, et le gabarit référence `proguard-android.txt`
qui contient `-dontoptimize` : ajouter la variante « optimize » à côté ne
l'aurait pas activée. Et R8 en mode complet supprime les annotations que plus
rien ne référence, puis en déduit que `getPluginAnnotation()` ne peut rendre que
null — l'application démarre, et chaque permission demandée lève une exception,
uniquement en publication.

Même clé de signature que les APK précédents : celui-ci doit se poser
par-dessus, ce qu'une autre clé rendrait impossible sans désinstaller, donc sans
effacer la bibliothèque.

---

### Phase 50 — Deux défauts, et vingt-cinq consoles de plus

**Le clavier se fermait à chaque lettre, et personne ne savait pourquoi.**
Antoni l'a signalé comme une gêne ; c'était pire. Mesuré : focus sur le champ,
une touche, focus sur BODY, valeur « z » au lieu de « ze ». On ne perdait pas
seulement le clavier, on perdait la frappe — ajouter un jeu à la main était
devenu impossible.

La cause tient en une ligne de React : `Ligne`, le petit libellé au-dessus de
chaque champ, était déclaré dans le corps d'AddModal. Recréé à chaque rendu,
donc un composant neuf pour React, donc le champ détruit et refabriqué à chaque
frappe. Un champ neuf n'a pas le focus. Le correctif est un déplacement de neuf
lignes.

Ce qui vaut d'être retenu n'est pas le correctif mais l'angle mort : ce défaut
a vécu dans une CI verte et sur des captures irréprochables. La promenade
mesurait des géométries, jamais un comportement. Elle tape maintenant deux
caractères et regarde si elle peut encore taper.

**La date de sortie s'installait dans la date d'ajout.** Choisir une suggestion
RAWG écrivait `released` dans `addedDate`. Ce n'était pas cosmétique :
`addedDate` trie « récemment ajoutés » et départage Xbox One de Series X.
Ajouter Halo 5 aujourd'hui l'enregistrait comme ajouté en 2015 — tout en bas de
la liste, et sur la mauvaise console. La date n'est pas jetée pour autant : elle
part dans l'infobox, où `dateDeSortie()` la cherchait déjà. Le champ existait ;
la valeur était rangée dans le mauvais.

**Vingt-neuf plateformes, et ce que ça casse.** Quatre consoles tenaient dans un
tableau de chaînes. Vingt-neuf demandent une table : famille, génération, nom
court, couleur.

Le piège le plus coûteux n'était pas dans la liste mais dans une ligne vieille
de plusieurs phases : `migrateGames` convertit encore l'ancien identifiant
« Xbox » en Xbox One ou Series X selon la date. Nommer « Xbox » la console de
2001 aurait fait basculer en silence chaque vraie Xbox vers une Xbox One. Elle
s'appelle « Xbox originale ». Le contournement coûte un mot ; le défaut aurait
coûté des fiches fausses, découvertes longtemps après.

Second piège, verbal celui-là : « rétro » désignait déjà la rétrocompatibilité —
les jeux d'une machine jouables sur la suivante. Avec les consoles rétro, le
même mot désignait deux choses dans le même panneau. Le premier porte désormais
son nom entier, `avecRetrocompatibles`.

**Et la question que vingt-neuf entrées posent vraiment.** Un filtre à vingt-neuf
lignes pour qui possède quatre consoles, c'est vingt-cinq lignes qui ne rendront
jamais un jeu. La réponse était déjà écrite dans le projet, pour les genres et
les boutiques : on propose ce qu'on possède. Les vingt-neuf ne servent qu'au
menu d'ajout, en sections. La rangée « Génération » n'apparaît que le jour où il
y a quelque chose à séparer.

**Un TDZ, encore.** `GROUPES` lisait `generationsPresentes` déclaré vingt lignes
plus bas : toute l'application sur son garde-fou d'erreur, avec un message
minifié — « Cannot access 'we' before initialization ». Exactement le défaut que
ce journal documente depuis la phase 43, refait par la même main. Il n'a pas été
trouvé en relisant le diff mais en ouvrant l'application ; c'est la troisième
fois que cette leçon-là se paie.

### Phase 51 — Le scan retiré, deux versions précédentes gardées (16/11/2026)

**Le scan de codes-barres est retiré.** L'expérience attendait l'essai sur trois
boîtes depuis la phase où elle est née, et l'essai n'est jamais venu : Antoni a
tranché « retirer ». Partent avec lui `@capacitor-mlkit/barcode-scanning`
(CameraX, ML Kit), l'appel d'essai à UPCitemdb, `codebarres.js` et son test. Les
deux optimisations d'APK qui l'attendaient (ML Kit « non empaqueté », filtre
d'ABI) n'ont plus d'objet : mesuré sur la construction n° 21, l'APK de
publication passe de 22,8 Mo à 1 333 Ko et ne contient plus aucune
bibliothèque native. Les 11,8 Mo de x86 venaient bien de ce module.

**Le relais garde les deux envois précédents.** La garde du 409 empêche un autre
appareil d'écraser le travail de celui-ci ; elle ne protège pas d'un envoi
assumé (« force ») d'une bibliothèque abîmée. Chaque envoi décale maintenant la
version courante vers deux copies précédentes, sous des clés qui sont elles
aussi des empreintes. ⚙️ → « Version précédente » propose la dernière, puis
celle d'avant ; reprise, elle se renvoie par-dessus la courante sans conflit
(le relais rend la base actuelle avec elle).

**`storage.js` et `sync.js` ont leurs tests**, le dernier constat ouvert de
l'audit du 8 octobre. **La construction Android garde son cache Gradle**
(dépendances et distribution, clé sur le lockfile npm).

---

## 3. Architecture finale

```
├── .github/workflows/deploy.yml   Build Vite + publication GitHub Pages (aucun secret)
├── .github/workflows/android.yml  APK Capacitor, signé par une clé en secret
├── worker/                        Relais CORS + sauvegarde KV (aucun secret) + sa doc
├── scripts/audit.mjs              Audit des données d'un export (pas un test)
├── scripts/manifeste-android.mjs  Retouches au manifeste engendré (testées)
├── scripts/publication-android.mjs  Réglage R8 du projet engendré (testé)
├── public/                        Icônes PWA 192/512 (any + maskable), favicon
├── src/App.jsx                    Ossature : état global, en-tête, onglets
├── src/lib/                       Modules purs, testables sans navigateur
├── src/components/                Fiches, modales, panneaux glissants
├── vite.config.js                 base '/game-library/', PWA, proxys de dev
├── README.md · JOURNAL.md · RESTE-A-FAIRE.md
└── LICENSE                        MIT
```

**Stockage navigateur** — des entrées volontairement séparées :

| Clé | Contenu | Dans l'export JSON ? | Dans la sauvegarde en ligne ? |
|---|---|---|---|
| `gl_v2` | Les jeux | ✅ oui | ✅ oui |
| `gl_keys` | Les clés API + URL du relais | ❌ **jamais** | Sur demande explicite, sauf l'URL du relais |
| `gl_sync` | Le code de synchronisation | ❌ **jamais** | ❌ **jamais** — il est la clé de cette sauvegarde |
| `gl_theme` | Le mode d'apparence | ❌ non | ✅ oui |

Cette séparation est délibérée : un export doit pouvoir être partagé ou sauvegardé sans
fuiter de clé. La sauvegarde en ligne peut, elle, emporter les clés — mais seulement si
l'on coche une case décochée par défaut, parce que cocher change la nature du code de
synchronisation : il protège une liste de jeux, il protégerait des identifiants.
L'URL du relais ne voyage jamais : elle est nécessaire pour joindre la sauvegarde, donc
la restaurer depuis la sauvegarde serait circulaire.

**Sources et accès :**

| Source | Clé | CORS | Accès |
|---|---|---|---|
| RAWG | oui | ✅ | direct |
| Wikipédia FR | non | ✅ | direct |
| Wikidata | non | ✅ | direct |
| SteamGridDB | oui | ❌ | via le Worker |
| xbl.io | oui | ❌ | via le Worker |

En développement, le proxy du serveur Vite joue exactement le rôle du Worker — il relaie
sans détenir de clé. Il n'est donc pas nécessaire de déployer le Worker pour travailler
en local.

---

## 4. Décisions structurantes

| Décision | Pourquoi |
|---|---|
| **Clés saisies par l'utilisateur** | Une application statique n'a nulle part où cacher un secret : toute clé embarquée serait lisible dans le bundle *et* dans le dépôt public |
| **Relais CORS sans secret** | Puisque la clé vient du client, le relais n'a rien à protéger : rien à faire tourner, rien à renouveler, et le dépôt reste sain |
| **Double liste blanche dans le Worker** | Origines *et* cibles autorisées : ce n'est pas un proxy ouvert que n'importe qui pourrait détourner |
| **Descriptions Wikipédia seulement** | Un texte français déjà rédigé bat une traduction automatique soumise à quota |
| **Wikidata plutôt que scraping d'infobox** | Données structurées et stables, pas de parsing HTML fragile |
| **Déploiement par artefact** | Aucun fichier généré n'entre dans le dépôt (contrairement à un `docs/` commité) |
| **`npm install` et non `npm ci` en CI** | Le lockfile ne réconcilie pas les binaires natifs transitifs entre Windows et Linux |
| **Table `BACK_COMPAT` déclarative** | Une seule règle lisible couvre Xbox et Switch, et reste extensible |
| **Migration versionnée `bcV`** | Un rattrapage automatique ne doit jamais écraser un choix manuel |
| **`addedDate` comme date de sortie** | Faute de champ dédié ; approximatif pour quelques titres anciens, assumé pour rester simple |
| **Purge d'historique avant le premier push** | Les clés n'ayant jamais quitté la machine, il devenait inutile de les régénérer |

---

## 5. Bugs notables et leurs causes

Cette section est probablement la plus utile à relire.

### Écran blanc après un ajout de code (TDZ)

Le build passait, l'application ne s'affichait plus. Cause : une constante `emptyState`
placée **avant** les variables de couleur qu'elle utilise — une `const` n'est pas hoistée,
d'où `ReferenceError: Cannot access 'mut' before initialization`. Invisible au build
(erreur d'exécution), révélée uniquement par le navigateur. Correctif : déplacer la
déclaration après les couleurs.

**Leçon** : un build vert ne prouve rien sur le rendu.

### Jaquettes Xbox toutes cassées en ligne — deux bugs superposés

Le plus vicieux du projet, car **strictement invisible en développement** (la page locale
est servie en `http://localhost`, où la règle du contenu mixte ne s'applique pas).

1. **134 images en `http://`** → bloquées en contenu mixte sur un site HTTPS.
2. **26 images sur `images-eds.xboxlive.com`**, un hôte **qui ne répond pas en TLS** :
   les passer bêtement en `https` produisait `ERR_SSL_VERSION_OR_CIPHER_MISMATCH`.
   Microsoft publie une variante `images-eds-ssl.xboxlive.com` — vérifiée à 200 OK.

Le helper `httpsImage` bascule d'abord d'hôte, puis force le schéma. Résultat mesuré :
**26 images cassées → 1** sur 245. Sans ce correctif, **chaque jeu importé depuis Xbox
aurait gardé une jaquette cassée définitivement**.

### La recherche Wikipédia qui remontait la mauvaise page

`opensearch` matche par préfixe et ne trouvait pas les titres français ; puis, une fois
passé à la recherche plein-texte, le **premier** résultat d'un jeu de série est la page de
la *série*. Deux correctifs successifs : changement d'endpoint, puis sélection du meilleur
titre (exact → préfixe → premier).

### Éditeurs Wikidata absents

`Rockstar Games` ne remontait pas alors que l'entité existe. Cause : Wikidata range les
noms propres sous le code langue **`mul`** (multilingue), pas `fr` ni `en`. Correctif :
résolution `fr` → `en` → `mul`.

### Liste de suggestions coupée

Le panneau SteamGridDB était en `position: absolute` à l'intérieur d'une carte en
`overflow: hidden` : tout ce qui dépassait était rogné. Correctif : passage en flux normal
avec `max-height` et défilement propre.

### Trois blocages au moment de publier

| Symptôme | Cause réelle | Correctif |
|---|---|---|
| `npm ci` échoue en CI | Binaires natifs transitifs (`@emnapi`, via Rollup) non réconciliés entre lockfile Windows et runner Linux | `npm install` |
| `push declined due to email privacy restrictions` | Le compte GitHub bloque l'exposition de l'adresse e-mail | Réécriture des commits sur l'adresse `noreply` |
| `wrangler deploy` refuse de publier | Aucun sous-domaine `workers.dev` enregistré sur le compte | Enregistrement du sous-domaine |

---

## 6. Approches essayées puis abandonnées

Documenter les impasses évite de les refaire.

| Approche | Pourquoi abandonnée |
|---|---|
| **Traduction via l'API Anthropic** | `401 x-api-key header is required`. Sans clé l'appel échoue toujours ; avec une clé côté navigateur, elle serait publique |
| **Traduction via MyMemory** | Fonctionnait, mais qualité automatique, limite de 500 caractères par requête et quota journalier par IP. Remplacée par Wikipédia FR |
| **`opensearch` (Wikipédia)** | Matche par préfixe : ne retrouvait pas les titres français |
| **Proxy CORS générique** (type `cors-anywhere`) | Aurait obligé le navigateur à envoyer lui-même la clé, la rendant visible dans le bundle. Un Worker dédié coûte pareil — rien — sans ce défaut |
| **Proxys CORS publics hébergés** | Les clés transiteraient par un serveur tiers non contrôlé. Rédhibitoire pour xbl.io, qui donne accès au compte Xbox Live |
| **Vercel / Netlify** | Écartés après l'idée des GitHub Actions puis celle des clés saisies par l'utilisateur, qui rendaient GitHub Pages suffisant |
| **Dossier `docs/` commité** | Aurait fait entrer des artefacts de build dans le dépôt |
| **Tri « Format »** | Ajouté sur demande, puis retiré : seul le *filtre* était voulu |
| **Import Nintendo** | Voir ci-dessous |
| **Compléter la bibliothèque console à la main** | Cinq jeux — FIFA 16, 17, 18, Ultra Street Fighter II, Monopoly — qu'aucun import ne peut apporter. Laissés absents plutôt que gardés en tâche ouverte : les totaux comptent ce qui est enregistré, pas ce qui est possédé |

### Le cas Nintendo

Recherche menée sur GitHub avant de conclure. **Nintendo n'expose aucune API de
bibliothèque ni d'achats.** Les projets « eShop API » trouvés (3★, 0★, abandonnés entre
2020 et 2022) concernent le **catalogue** — prix et métadonnées — pas le compte de
l'utilisateur.

Le seul projet sérieux est [`nxapi`](https://github.com/samuelthomas2774/nxapi)
(611★, maintenu), non officiel. Ce qu'il permet réellement :

- accès aux relevés du **contrôle parental** → jeux *joués* et temps de jeu ;
- mais : enregistrement d'une console requis, **login Nintendo interactif** (pas une clé
  d'API), API rétro-conçue que Nintendo peut casser à tout moment, et une section entière
  du README consacrée au **risque de bannissement de compte** ;
- à noter tout de même : la partie contrôle parental **n'exige pas** de service tiers
  d'authentification, contrairement à l'API NSO qui fait transiter le jeton de session par
  un serveur externe (imink/flapg) — ce qui aurait été rédhibitoire.

**Conclusion** : ce serait un projet à part entière au résultat fragile, sans commune
mesure avec le simple en-tête `X-Authorization` de xbl.io.

---

## 7. État final

| | |
|---|---|
| **En ligne** | https://antoniman31.github.io/game-library/ |
| **Dépôt** | https://github.com/antoniman31/game-library (public, MIT) |
| **Relais** | `https://game-library-proxy.antoniman31.workers.dev` |
| **Bibliothèque** | 94 jeux de départ · 4 plateformes · un seul état suivi : chez moi ou dehors |
| **Code** | ~5 900 lignes réparties entre `lib/` et `components/` · lint sans avertissement |
| **Tests** | 83 sur les modules purs + 29 vérifications du Worker, sans dépendance ni déploiement |
| **PWA** | Manifest, service worker Workbox, icônes 192/512 (any + maskable), bannière de mise à jour |
| **Secrets** | **Aucune clé dans les fichiers ni dans l'historique git** (revérifié sur les trois) |
| **Coût** | 0 € — GitHub Pages, Actions, Cloudflare Workers et toutes les API utilisées sont sur des offres gratuites |

**Sources intégrées** : RAWG, Wikipédia FR, Wikidata, SteamGridDB, xbl.io.

---

## 8. Ce qui reste

**À faire sur chaque appareil :**

1. Coller l'**URL du relais** dans ⚙️ → Services : elle ne voyage jamais, et sans elle
   la synchronisation ne peut pas être jointe.
2. Saisir le **code de synchronisation**, puis « ⬇ Récupérer ». Il ne figure ni dans
   l'export ni dans la sauvegarde qu'il protège. Les clés des services suivent, si la
   case a été cochée sur l'appareil d'origine ; sinon, les ressaisir.
3. Sans relais : **⚙️ → Sauvegarde → Exporter** depuis l'ancien appareil, **Importer**
   sur le nouveau.
4. Sur mobile : « Installer l'application » depuis le menu du navigateur.

**Pistes ouvertes, volontairement non traitées :**

- **Notifications push pour les prêts dépassés** — l'application calcule déjà l'alerte,
  et le pattern VAPID est éprouvé dans un autre projet de l'auteur. Écarté : cela
  suppose un backend qui pousse, donc envoyer la liste des prêts à un serveur pour un
  gain quasi nul.
- **Le scan de code-barres est retiré** (16/11/2026, phase 51) : l'essai sur trois boîtes n'est jamais venu.
- **Parcours SteamGridDB de bout en bout en ligne** — validé par le bouton « Tester »,
  mais le choix d'une jaquette depuis une fiche n'a pas été rejoué en production.
- **Import Nintendo** — voir section 6. La bibliothèque Switch a finalement été
  reconstituée à la main depuis les reçus d'achat reçus par mail : 22 jeux retrouvés,
  plus quatre déduits d'achats de DLC dont le reçu du jeu manquait.

**Points de vigilance :**

- **Le Worker se déploie par un workflow à part**, `worker.yml`, déclenché quand
  `worker/**` change sur `main`. GitHub Pages ne publie que `dist/` : le site et le
  relais ne partent donc pas ensemble, mais les deux partent tout seuls. Ce point de
  vigilance décrivait encore l'état d'avant — le déploiement à la main — alors que le
  secret `CLOUDFLARE_API_TOKEN` est en place et que le workflow a déployé cinq fois
  sans échec. Une note périmée sur un sujet pareil coûte plus qu'une note absente :
  elle fait croire à un travail restant qui n'existe pas.
- Après un déploiement, le service worker sert l'ancienne version : **la nouvelle
  s'applique au chargement suivant**. Une bannière « ✨ Nouvelle version » le signale
  désormais, déclenchée par `controllerchange` — auparavant il fallait fermer et
  rouvrir l'application sans jamais savoir s'il y avait quelque chose à voir.
- Le classement Xbox One / Series X repose sur `addedDate` : approximatif pour les titres
  antérieurs à la Xbox One (Halo 4, sorti en 2012 sur Xbox 360, est classé Xbox One).
- `localStorage` n'est pas un coffre-fort : les clés y sont lisibles par tout script
  s'exécutant sur la page. Acceptable pour une application personnelle sans contenu tiers.

---

## Ancien PROGRESS.md (état au 04/11/2026, retiré le 16/11/2026)

Règle commune des dépôts : trois fichiers de suivi, `README.md` (l'état, avec `docs/`), `JOURNAL.md` (l'histoire) et
`RESTE-A-FAIRE.md` (ce qui reste). `PROGRESS.md` doublait le README et `docs/` ; il est gardé ici en entier, tel qu'il était.
Ce qui y restait en attente est repris dans `RESTE-A-FAIRE.md`.

> Pour l'historique des décisions, les bugs rencontrés et les approches abandonnées,
> voir [`JOURNAL.md`](JOURNAL.md). Pour l'installation et la configuration,
> voir [`README.md`](README.md).

Application de gestion de bibliothèque de jeux vidéo (console et PC), usage perso.
Dernière mise à jour : 2026-11-04.

#### Stack & lancement

- **Vite + React** (React 19, Vite 8), projet **100 % local** (aucun backend applicatif).
- Interface découpée : `src/App.jsx` (ossature), `src/components/` (fiches, modales,
  panneaux glissants), `src/lib/` (réseau, domaine, statistiques, stockage,
  synchronisation). Les couleurs sont des jetons CSS dans `src/index.css`, basculés
  par `data-theme` sur `<html>`.
- Persistance : **localStorage** (clé `gl_v2`), plus une **sauvegarde sur le Worker**
  (⚙️ → Sauvegarde) pour partager la bibliothèque entre appareils.
- Démarrer le dev :
  ```bash
  npm install   # première fois
  npm run dev   # http://localhost:5173/game-library/
  ```
- Build de prod : `npm run build`. Vérifications : `npm run lint`, `npm test`
  (289 tests, Worker compris).
- **En ligne (PWA installable)** : https://antoniman31.github.io/game-library/
  — déploiement automatique par GitHub Actions à chaque push sur `main`.

#### Sources de données & clés

⚠️ **Aucune clé n'est présente dans le code ni dans le dépôt.** Chacun saisit les
siennes dans **⚙️ → Services** ; elles sont stockées sur l'appareil (`localStorage`
clé `gl_keys`, volontairement séparée de `gl_v2` pour ne jamais partir dans l'export
JSON). Un bouton « Tester » valide chaque clé. Une fois renseignée, chaque clé passe
en lecture seule, avec « Modifier » et « Supprimer » séparés et confirmés.

- **RAWG** (jaquettes, Metacritic, genres, dates de sortie) — appels directs, CORS ouvert.
- **Wikipédia FR** (titre officiel + description) et **Wikidata** (infobox) — sans clé, CORS ouvert.
- **SteamGridDB** (jaquettes verticales) et **xbl.io** (bibliothèque Xbox) — ces deux API
  refusent les appels navigateur (pas de CORS). Elles passent par un **relais Cloudflare
  Worker** (`worker/`) qui **ne détient aucun secret** : il ne fait que transmettre la clé
  envoyée par le client, avec liste blanche d'origines *et* de cibles. Son URL se règle
  dans ⚙️ → Services. En développement, le proxy Vite joue le même rôle (sans clé lui non plus).

#### Fonctionnalités livrées

##### La fiche de jeu

- **Tout est modifiable.** « Modifier la fiche » ouvre un panneau qui laisse corriger
  ce que les sources automatiques ont écrit : titre, plateforme, format,
  rétrocompatibilité, genres, note, date d'ajout, description, jaquette, et jusqu'aux
  champs Wikidata. La saisie passe par un brouillon local — « Annuler » retrouve
  vraiment l'état d'avant — et refuse ce qui casserait le modèle (note hors bornes,
  date invalide, plateforme inconnue).
- **Toujours visibles** : l'identité du jeu, l'infobox Wikidata, et le bloc **Prêt** —
  la seule action qu'on répète. Les liens personnels, les conseils et la note libre
  ont été retirés du modèle (864 champs de lien vides, zéro note).
- Description repliée avec « Lire la suite ».
- Les quatre sources (correction manuelle, RAWG, titre français, jaquette) s'ouvrent
  en **panneau au premier plan**, pas à l'intérieur de la fiche.

##### Sources d'enrichissement par jeu

- **🔄 RAWG** : ré-associe un jeu mal matché → remplace jaquette, Metacritic, genres, et
  complète l'infobox avec les développeurs, éditeurs, la date de l'édition possédée et les
  modes déduits des tags.
- **📚 Wikipédia** : recherche full-text FR → le **titre commercial** officiel, puis au
  choix le **résumé**, la **jaquette** d'infobox et les **infos Wikidata**, chacun
  applicable indépendamment. Une fiche sans infobox le dit à la place de celle-ci et
  ouvre cette recherche d'un bouton.
- **📦 Jaquette SteamGridDB** : vignettes verticales 600×900, 3 par ligne.
- **🧹 Vider** : cinq cases (infos, description, jaquette, note, genres) ; ce qui est déjà
  vide reste inerte, et l'effacement demande une confirmation nommant les champs.

Les deux sources d'infobox ne s'écrasent jamais : chacune ne remplit que les champs vides,
et la fiche affiche d'où viennent ses infos (« Source : RAWG et Wikidata »).

##### Deux univers : Console et PC

- **Onglets « Console » et « PC »** à la place de « Jeux ». « Prêts » disparaît côté PC :
  un jeu démat ne se prête pas.
- **`platform: "PC"` et un champ `boutique`** — Steam, Epic, GOG et le reste. Un jeu PC
  est toujours démat et jamais rétrocompatible, le modèle le force.
- **La boutique est dérivée de la bibliothèque**, pas d'une liste fermée : une nouvelle
  boutique se saisit une fois dans une fiche et apparaît dans les filtres.
- **Le panneau des filtres change avec l'univers** : Boutique remplace Plateforme,
  Prêt et Format disparaissent, le regroupement propose Boutique au lieu de Plateforme.
- **Les statistiques suivent l'univers** et le disent en titre.
- **« Aussi sur … »** : un jeu possédé des deux côtés le dit sur ses deux fiches, et la
  pastille ouvre l'autre. Déduit du titre normalisé, rien n'est stocké.
- **Changer d'univers remet les filtres à zéro** : « Xbox One » et « Steam » ne veulent
  rien dire l'un pour l'autre.
- **Import d'un export Playnite** (⚙️ → Sauvegarde) : Steam, Epic, GOG et Amazon en un
  fichier, avec les infos IGDB que Playnite a téléchargées. Écran de prévisualisation
  obligatoire, chaque ligne marquée Nouveau / Déjà présent / Écarté / Ignoré.
- **Liste des écartés** : un jeu importé puis supprimé ne revient pas au prochain
  import. Elle voyage avec la sauvegarde et se vide depuis les réglages.
- **Le même jeu chez deux boutiques** : une seule carte côté PC, la plus complète,
  avec « 9 doublons masqués » dans l'en-tête et un interrupteur dans les filtres.
  Rien n'est supprimé : la fiche cachée garde sa référence de boutique.
- **La série importée est choisie** : balisage wiki retiré, nom de studio écarté, et
  entre plusieurs candidates la plus longue que le titre contient.
- **Les genres parlent français**, d'où qu'ils viennent : « Card & Board Game » devient
  « Jeu de société », « Tactical » « Tactique ». « Indie » et « Open World » restent,
  ce sont les formes en usage. 31 genres sur 335 jeux.
- **Filtre « Sans note »** dans le groupe Note : montre les fiches sans note, y compris
  celles déclarées « pas de note connue » que « À compléter » ne compte plus.
- **Revérifier toutes les notes**, existantes comprises : rien n'est écrit, un écran
  liste « 95 → 82 » avec la source, écarts les plus grands en tête, et on choisit.
- **Un seul bouton pour les notes** : les fiches jamais cherchées d'abord, puis, quand
  il n'en reste plus, une proposition de revérifier celles déclarées sans note.
- **Les notes manquantes ont trois sources** : RAWG par titre, le magasin Steam par
  appid (exact, y compris via une autre édition du même jeu), puis Wikidata. Quand les
  trois disent non, la fiche porte « Pas de note connue » et sort de « À compléter ».
- **Rattraper les jaquettes manquantes** (⋯) : SteamGridDB pour toutes les fiches sans
  image, avec progression et arrêt. Un titre trop éloigné est laissé vide plutôt que
  d'écrire une jaquette fausse.
- **Le tri alphabétique saute l'article initial** : « The Sims 4 » se range à S.
- **Sept catégories Steam ne sont plus des genres** (Utilitaires, Free-to-play, Accès
  anticipé…) : écartées à la lecture, donc aussi des fiches déjà là.
- **Le partage suit l'univers** où l'on est, et le titre le dit.
- **Remplir depuis les autres éditions** (à l'import, et par ⋯) : une fiche nue
  reprend la jaquette, la description, la note, les genres et l'infobox de la
  fiche du même jeu sur une autre plateforme ou une autre boutique. Sans réseau,
  sans rien écraser, et la provenance reste celle de la source d'origine.

##### Actions de masse (⚙️ → Outils)

- **Partager la liste** : la liste affichée, en texte groupé par plateforme, envoyée au
  menu de partage du téléphone ou copiée dans le presse-papier. Chaque ligne porte le
  format — un démat ne s'emprunte pas — et les jeux prêtés y figurent avec la date de
  retour convenue : les cacher ferait croire qu'on ne les possède pas. Sans la note
  Metacritic, qui trie sa propre bibliothèque mais n'a rien à conseiller à personne.
- **Actualiser les descriptions** : régénère toutes les descriptions depuis
  Wikipédia FR. Annulable, délai anti-rate-limit (~150 ms), bilan de fin avec la
  liste des jeux sans page trouvée, meilleure correspondance de titre
  (exact → préfixe → premier résultat). Comme il **remplace** tout, y compris ce qui
  a été corrigé à la main, il demande confirmation en disant combien.
- **Compléter les notes** : cherche sur RAWG les Metacritic manquants, puis affiche
  un **rapport vérifiable** — pour chaque note, le titre RAWG qui a répondu. Un
  rapprochement douteux est marqué ⚠️ et se retire d'un bouton.
- **Importer Xbox** (voir plus bas).

##### Import de la bibliothèque Xbox Live (xbl.io)

- Récupère l'historique de jeux du compte lié à la clé (`player/titleHistory`).
- **Filtrage** : sur ~164 titres renvoyés, seuls les vrais jeux console sont gardés
  (~150) — entrées PC-only / Win32 et apps/launchers exclues.
- **Écran de prévisualisation** obligatoire : jaquette, plateformes, marquage
  « Nouveau » / « Déjà présent » (titre normalisé), compteurs, tout cocher/décocher,
  cases individuelles pour écarter les doublons FR/EN.
- **Création** : `format: "démat"`, jaquette xbl.io immédiate, **date d'ajout = date
  de sortie officielle croisée via RAWG** (repli : dernière session, puis date du
  jour), plateforme Xbox One / Series X déduite, `backCompat` cohérent, arrêt possible.
- **Enrichissement post-import** proposé en bannière, best-effort et annulable.
- ⚠️ L'API expose l'**historique joué**, pas les achats. Aucun temps de jeu.

##### Prêts

- Prêter un jeu : nom de l'emprunteur, et **date de retour facultative**.
- **Alerte** : la date convenue quand elle existe, sinon un seuil de 30 jours. Un
  seuil unique traitait de la même façon le jeu passé à un frère pour le week-end et
  celui confié à un collègue pour l'été.
- « ✓ Rendu » **archive** le prêt au lieu de l'effacer : la fiche rappelle à qui le
  jeu a déjà été confié et combien de temps, l'onglet Prêts liste les retours sous
  « Déjà rendus ». L'historique est borné à 20 entrées par jeu, garde la date de
  retour convenue, et voyage dans l'export.
- Un prêt **saisi par erreur** s'efface sans être archivé, et chaque ligne
  d'historique porte sa croix : sans ça, un essai fausse les moyennes pour toujours.
- Bouton **SMS** de relance (lien `sms:` pré-rempli).

##### Statistiques

Deux sous-onglets. Chaque bloc disparaît quand il n'a rien à dire.

- **Circulation** : nombre de prêts, durée moyenne, jamais prêtés, taux de rotation,
  personnes distinctes, qui emprunte le plus et qui garde le plus longtemps, rythme
  mensuel sur un an, ce qui est dehors trié par ancienneté, et la **ponctualité**
  (a-t-il rendu à la date dite — seuls les prêts rendus avec date convenue comptent).
- **Collection** : plateformes, formats, genres, note moyenne **et médiane**, moyenne
  par plateforme et par genre (3 jeux notés minimum), âge des jeux d'après leur date
  de sortie Wikidata, délai médian entre sortie et achat, rythme d'ajout, studios et
  séries, complétude — plus les **doublons possibles** et les **épisodes manquants**
  déduits des champs « précédent / suivant » de Wikidata.
- Un bouton **Recalculer** relit l'heure : les chiffres suivent la bibliothèque en
  direct, seuls les jours écoulés se figent quand l'app reste ouverte plusieurs jours.

##### Plateformes & rétrocompatibilité

- L'ancienne plateforme « Xbox » est **séparée automatiquement** en Xbox One /
  Xbox Series X selon `addedDate` (seuil 10/11/2020). Migration **idempotente**.
- **Règle déclarative** (`BACK_COMPAT` dans `src/lib/model.js`) : une plateforme
  récente affiche ses jeux natifs **+** ceux de la précédente marqués `backCompat`.
  Xbox Series X → + Xbox One ; Switch 2 → + Switch 1 ; les anciennes restent strictes.
- Badge « 🔄 Compatible Series X » / « Compatible Switch 2 ».
- **Choix manuel** dans le panneau d'édition pour les rares exceptions. Il disparaît,
  et la valeur avec lui, si l'on choisit une plateforme sans console parente.
- Protégé par une **migration versionnée par jeu** (`bcV`) : le rattrapage ne
  s'applique qu'une fois, un choix manuel n'est jamais réécrasé.

##### Sauvegarde

- **Synchronisation par code** (⚙️ → Sauvegarde) : dépose la bibliothèque sur le
  Worker et la reprend ailleurs, avec le même code de 26 caractères. Elle emporte
  aussi l'**apparence**, et les **clés des services** si l'on coche la case prévue,
  décochée par défaut. Le code reste sur l'appareil et ne part jamais dans l'export.
- **Copie hors ligne** : Export / Import JSON. À l'import, un panneau annonce ce que
  contient le fichier — jeux valides, entrées ignorées, valeurs corrigées — et propose
  **Fusionner**, **Remplacer** ou **Annuler**, chaque bouton disant sa conséquence.
- Un envoi qui écraserait le travail d'un autre appareil est **refusé** (409) : l'app
  pose le choix, chiffres en main.
- L'import ne fait pas confiance au fichier : date illisible, plateforme inconnue,
  format inventé ou note en toutes lettres sont ramenés à une valeur sûre, et le
  nombre d'entrées corrigées est annoncé.

##### Organisation & interface

- **Recherche** sur titre + genre, insensible à la casse et aux accents. La
  description est volontairement exclue (trop de faux positifs).
- **Genres normalisés** : RAWG répond en anglais, le projet parle français. Une table
  de correspondance ramène chaque genre à une forme unique — sur 154 jeux réels,
  33 valeurs deviennent 28 sans qu'aucun jeu perde de genre.
- **Filtres** combinables et repliés, un groupe ouvert à la fois, chaque ligne portant
  sa valeur : plateforme (avec une case pour inclure ou non les jeux rétrocompatibles),
  prêt, format, mode de jeu (solo / à plusieurs / coopératif, d'après Wikidata) et genre
  (dérivé de la bibliothèque, six visibles puis le reste sur demande).
- **Note** (seuil 90/80/70) et **à compléter** (les fiches auxquelles il manque quelque
  chose ; chaque option s'efface dès que son champ est rempli partout, le groupe entier
  quand il n'y a plus rien à faire). **Série** posée en touchant son nom sur une fiche.
- **Tri** au-dessus de la liste, plus dans le panneau : titre, ajout, sortie, note, au
  hasard, avec inverseur de sens. **Vues** : liste, compacte, grille, et regroupement
  facultatif par plateforme, série ou genre.
- **Réglages d'affichage persistants** : vue, tri, sens et regroupement sont retrouvés
  au lancement suivant. Les filtres, non — délibérément.
- **Âge de la sauvegarde** : pastille sur ⚙️ et ligne en orange passé sept jours sans
  envoi, la synchronisation restant manuelle.
- **Trois modes de thème** : automatique (suit le téléphone, y compris quand il
  bascule le soir), clair, noir profond. Bouton dans l'en-tête, choix dans ⚙️.
- **Panneaux glissants** pour les filtres, les actions et les sources : Échap ferme,
  et la page cesse de défiler derrière.
- **Suppression** : confirmation qui dit ce qui part avec le jeu, puis toast
  « Annuler » de 5 s.
- **Bannière de mise à jour** quand une nouvelle version a pris la main
  (`controllerchange`) : l'onglet ouvert exécute encore l'ancien code.

#### Limites connues

- **SteamGridDB et xbl.io nécessitent le relais** : sans Worker déployé (et son URL
  renseignée dans ⚙️), ces deux sources restent indisponibles en ligne.
- **Le Worker se déploie par un workflow séparé** (`worker.yml`), déclenché quand
  `worker/**` change sur `main` : GitHub Pages ne publie que `dist/`, donc le site et
  le relais ne partent pas ensemble — mais les deux partent tout seuls.
- **xbl.io** : historique joué ≠ bibliothèque achetée ; pas de temps de jeu exposé.
- **Jaquettes xbl.io réécrites en HTTPS** (`httpsImage`) : l'API les sert en `http://`
  et une partie via `images-eds.xboxlive.com`, hôte sans TLS. Invisible en dev.
- **Pas d'import Nintendo possible** : aucune API de bibliothèque ou d'achats. La
  bibliothèque Switch a été reconstituée à la main depuis les reçus d'achat par mail.
- **Wikidata** est parfois incomplet (jeux Nintendo ou très récents) : affichage
  best-effort, sans casser la fiche.
- **Le classement Xbox One / Series X repose sur `addedDate`**, faute de date de
  sortie stockée séparément.
- **La bibliothèque console n'est pas exhaustive, et c'est décidé.** Cinq jeux
  possédés n'y figurent pas — FIFA 16, 17 et 18, Ultra Street Fighter II, Monopoly.
  Aucun import ne peut les apporter (pas d'API Nintendo, et l'historique xbl.io ne
  couvre pas les achats anciens), et Antoni a choisi de ne pas les saisir plutôt que de
  garder une tâche ouverte indéfiniment. Les totaux affichés comptent donc ce qui est
  enregistré, pas ce qui est possédé.

#### Fait récemment

- **Tout ce qui peut être local l'est.** Les jaquettes se descendent sur l'appareil
  (⚙️ → Outils), sans toucher au champ `cover` : l'URL reste la référence pour l'export
  et la synchronisation, un index à part retient le fichier. Les polices sont embarquées
  dans le build au lieu de venir de Google Fonts — 88 Ko, sous-ensemble latin seul,
  vérifié comme couvrant œ et les guillemets français. Le reste était déjà local : la
  bibliothèque entière, ses infobox, ses prêts, ses préférences.

- **Application Android** : la même application empaquetée par Capacitor, fichiers
  embarqués, construite à la demande par `.github/workflows/android.yml` et déposée en
  artefact. Quatre comportements qu'une WebView ne partage pas avec un navigateur sont
  traités dans `src/lib/natif.js` — l'export, qui ne faisait rien et sans message ; le
  bouton Retour ; les liens sortants ; les icônes adaptatives. Le site ne bouge pas :
  `--mode android` ne change que la base des chemins et retire le service worker.

- **Deux fausses séries écartées à la lecture** : « Inc. », une forme juridique seule,
  et « WB Games », le sigle de l'éditeur « Warner Bros. Games ». La règle vivant dans
  `migrateGames`, les fiches déjà enregistrées se réparent au chargement suivant —
  rien à corriger à la main. La fiche Steam de *Hogwarts Legacy* retrouve même
  « Wizarding World » par ⚙️ → Outils → « Remplir depuis les autres éditions », qui la
  reprend de sa jumelle Epic.

- **Statistiques par univers** : côté PC, « Circulation » disparaît — un jeu Steam ne se
  prête pas — et avec elle le sélecteur de sous-onglets. Dans « Collection », la
  répartition par plateforme et le partage physique/démat, tous deux constants dans cet
  univers, cèdent la place à la **boutique** : Steam, Epic, GOG, Amazon.

- **Les actions déménagent dans les Réglages**, sous un troisième sous-onglet « Outils »
  aux côtés de Sauvegarde et Services : les deux imports — Xbox et Playnite — y sont
  enfin voisins au lieu de vivre dans deux écrans différents pour le même geste. Le
  bouton « ⋯ » de l'en-tête laisse la place à « 📤 Partager », la seule de ces actions
  qui dépende de ce que les filtres montrent.

- **Second audit d'ergonomie**, fichier par fichier et mesuré dans le navigateur : la
  fenêtre d'import Xbox repose enfin sur `Sheet` (elle n'avait ni piège à focus, ni
  Échap, ni boutons au plancher), les trois bandeaux flottants respectent la zone sûre
  du bas et portent des boutons de 44 px, sept éléments cliquables sont devenus des
  boutons, le contenu s'arrête à 720 px sur grand écran, un jeton `--bdr-champ` donne
  aux contours de contrôle les 3:1 de WCAG 1.4.11, et chaque valeur masquée porte son
  propre œil. `verif:ui` a gagné les écrans qui manquaient et deux règles — séparation
  de 8 px, zone sûre du bas — vérifiées en réintroduisant les défauts qu'elles visent.

- **Audit du code** : cinq défauts que le format laissait passer — une année d'ajout
  invraisemblable qui faisait tracer deux mille colonnes à l'histogramme, un « NaN j »
  affiché comme une durée, deux tableaux non garantis par la migration, un lien
  `javascript:` posé dans un `href`, une réponse du Worker illisible par le navigateur.
- **Ergonomie** : audit contre Material Design 3, les lois de l'UX et un cahier des
  charges d'accessibilité — contrastes, focus clavier, cibles tactiles, dialogues,
  échelle typographique à 16 px, et `npm run verif:ui` qui mesure les écrans rendus.

- **Audit complet** : validation des valeurs à l'import (une date illisible produisait
  des `NaN` jusque dans les moyennes de l'onglet Stats), fiche qui se rouvrait toute
  seule, Échap sans effet sur les panneaux, page qui défilait derrière eux, accent du
  thème clair sous la limite de lisibilité, manifeste PWA resté au thème précédent.
- **Statistiques** refaites : deux sous-onglets, ponctualité, rotation, âge de la
  collection, doublons et épisodes manquants.
- **Noir profond** en remplacement du sombre bleu nuit.
- **Préférences dans la sauvegarde en ligne** (apparence toujours, clés sur demande).
- **Worker** : horodatage strictement croissant — deux envois dans la même
  milliseconde portaient le même, et l'appareil resté en arrière écrasait l'autre en
  silence.
- **Confirmations** sur tous les gestes irréversibles, et champs sensibles
  verrouillés.
- **Panneau d'édition** : plus rien n'est en lecture seule dans une fiche.

#### Garde-fous contre la dérive silencieuse

Deux duplications existent, toutes deux délibérées, et `src/lib/coherence.test.mjs`
les surveille — l'idée vient du `check_sources_sync.py` de gta6-backend, où une
divergence entre deux copies d'une même liste était restée invisible des semaines.

- Le script anti-clignotement d'`index.html` réécrit `resoudreTheme()` et les
  couleurs de `COULEUR_BARRE` : il s'exécute avant que le bundle existe, donc il
  ne peut rien importer. Le test **exécute réellement** ce script inline dans un
  contexte minimal et compare son verdict à celui d'`apparence.js`, pour toutes
  les valeurs possibles de `gl_theme` croisées avec le réglage du système. Il
  compare des comportements, pas des chaînes : une réécriture qui change la forme
  sans changer le résultat ne fait pas échouer la CI.
- Chaque jeton nommé par `theme.js` doit être défini dans `index.css`, **et
  redéfini pour le thème clair**. Un jeton nommé mais jamais défini rend du vide :
  l'élément perd sa couleur et rien n'échoue.

#### Prochaines étapes

Trois entrées de cette liste décrivaient un état révolu et ont été retirées plutôt
que cochées : le déploiement du Worker à la main, alors que `worker.yml` s'en charge
depuis que `CLOUDFLARE_API_TOKEN` est en place — la ligne le disait pendant que
« Limites connues » disait l'inverse ; l'audit de données à passer sur la vraie
bibliothèque, fait depuis ; et le contraste du thème clair, réglé par l'audit
d'ergonomie, dont l'entrée renvoyait à une limite qui n'existe plus. Une liste de
choses à faire qui garde ce qui est fait finit par ne plus être lue.

**Ce qui dépend d'Antoni, pas du code :**

- **Rendre sa série à *Plague Inc: Evolved*** si elle manque : la fiche en portait une
  fausse — « Inc. » —, que la lecture écarte désormais, et elle n'a pas de jumelle d'où
  la reprendre. « Plague Inc. » se saisit à la main sur la fiche ; c'est le seul des
  deux cas qui ne se répare pas tout seul.

**Trois mesures faites sur la bibliothèque réelle et suivies d'effet.** Dix-neuf
titres cités par les fiches — épisode précédent ou suivant — étaient absents de la
bibliothèque sans que rien ne le dise : la fiche le mentionne désormais. Trois champs
n'avaient jamais été remplis une seule fois — 864 champs de lien vides, zéro note
perso, un seul tag posé par un import — et sont retirés. Et l'onglet « Prêts »
n'avait jamais servi : il n'apparaît plus qu'à partir du premier prêt.

**Aucun défaut de code connu à ce jour.** « WB Games » pris pour une série était le
dernier ; il est corrigé, et la règle est décrite dans « Fait récemment ».

**La PWA tourne bien sur téléphone avec 288 jeux** — testé par Antoni le 15/09/2026,
sans réserve. Le chiffre a depuis été remesuré (`docs/architecture.md`) sur les 288 jeux réels, ce
qu'il réclamait : la liste complète montait en 2 471 ms sur un processeur ralenti six
fois, et en 1 727 ms depuis que `content-visibility` et le chargement paresseux des
jaquettes sont posés. Le pire cas — effacer la recherche pour faire revenir toute la
liste — passe de 880 à 711 ms.

**Les deux comportements Android ont été essayés par Antoni le 16/09/2026.** ⚙️ →
Exporter ouvre bien le panneau de partage du système. Le bouton Retour, lui, ne faisait
rien du tout : l'écouteur n'existait que pendant qu'un panneau était ouvert, et sans
écouteur Capacitor remonte un historique de WebView qui, dans une application à une
seule page, n'existe pas. Corrigé — un seul écouteur, qui referme ce qui est au premier
plan ou quitte s'il n'y a rien. **Reste à essayer sur l'appareil**, comme le précédent :
ici, rien ne permet d'appuyer sur Retour.

**Relais déployé** : `https://game-library-proxy.antoniman31.workers.dev` — à coller
dans ⚙️ → Services sur chaque nouvel appareil, application Android comprise.

**L'application Android démarre vide.** Son stockage n'est pas celui de la PWA installée
dans Chrome : la bibliothèque ne s'y transporte pas toute seule. On la récupère par
⚙️ → Sauvegarde → Récupérer avec le code de synchronisation, ou en important un export.

**État des données au 15/09/2026**, mesuré sur le dernier export : 288 jeux, 157 console
et 131 PC, aucune fiche sans jaquette, aucune sans note — 103 notées, le reste marqué
« pas de note connue » —, aucune fiche PC sans boutique. `npm run audit` ne relève que
six séries portées par un seul jeu, ce qui n'est pas un défaut.

#### Structure

Voir [`docs/architecture.md`](docs/architecture.md) : arbre du dépôt à jour, décisions
techniques et performances mesurées. Le détail de chaque fonctionnalité est dans
[`docs/`](docs/), l'entrée est le [`README.md`](README.md).

---

## Lots

### Règles communes, suivi unifié, cibles de 48 px — 16/11/2026

- Bloc commun des 8 dépôts en tête de `CLAUDE.md` (décisions d'Antoni : fusion sur « go » seulement, noms de modèle
  autorisés, zones tactiles de 48 px). `TODO.md` devient `RESTE-A-FAIRE.md` ; `PROGRESS.md` entre ici en entier.
- **`verif-ui` ne mesurait pas ce qu'il annonçait.** La mesure s'exécute dans la page, où les constantes du script
  n'existent pas : elle avait ses propres seuils écrits en dur (43,5 et 23,5), et `PLANCHER_HAUTEUR` ne servait qu'au
  message. Prouvé en le montant à 60 : vert. Les seuils voyagent maintenant en argument ; à 60 il échoue (11 à 36 cibles
  par écran), à 48 avec l'ancien jeton `--tap-min: 44px` aussi (fiche, vidage, Prêts, Réglages, Services, Playnite…).
- **`--tap-min` passe de 44 à 48 px** (règle commune) : `verif:ui` « Rien à signaler » à 48 × 24.

### CI, trois niveaux ; le contrôle d'interface en CI — 16/11/2026

Bloc commun : règle « CI, trois niveaux » (rapide à chaque PR, lourd seulement si autre chose que des `.md` change, appareil réel). `npm run verif:ui` ne tournait qu'à la main : il devient le job « Interface » de la CI, qui bloque le déploiement
comme chez Bricks. Il dépend d'un job `changements` et se saute sur une PR qui ne touche que des `.md`. Mesuré en local
le 16/11 : 49 s, build compris, « Rien à signaler ».

### Actions figées, Dependabot, CSP du site — 16/11/2026

- Les 16 appels d'actions des trois workflows sont figés sur un commit précis, la version en commentaire : une étiquette
  comme `@v4` peut être déplacée par son auteur, ou par qui lui vole son compte, et ces workflows manipulent le jeton
  Cloudflare et la clé de signature de l'APK. `dependabot.yml` (mensuel, une PR par écosystème : actions et npm).
- CSP posée à la construction du site par `src/lib/csp.js` (plugin Vite, build seulement) : scripts limités aux fichiers
  du site et au script du thème, autorisé par son empreinte recalculée à chaque build. Images et appels réseau restent
  ouverts à toute adresse https (jaquettes de nombreux services, relais à l'adresse choisie). Pas dans l'APK.
- `verif:ui` échoue sur tout refus de la CSP. Vu échouer : sans l'empreinte, il signale le script du thème bloqué ;
  avec, « Rien à signaler ». 293 tests (dont 5 pour `csp.js`).

### Mises à jour Dependabot — 21/11/2026

- #89 : les 9 actions des workflows, dont cloudflare/wrangler-action 4 (le Worker s'est redéployé sans erreur).
- #90 : 18 dépendances npm, dont React 19.3.1, Capacitor 8.6, @capacitor/assets 4, Vite 8.3.8 et vite-plugin-pwa 2.0.
  Le site est vérifié ; l'APK n'est pas encore reconstruit, et le mode hors ligne est à revoir sur le S26
  (`RESTE-A-FAIRE.md`).
- Qualité : lint OK, 293 tests, `verif:ui` « Rien à signaler », rejoués en local après fusion.

### Règles communes : trois changements — 21/11/2026

Bloc commun de `CLAUDE.md` mis à jour (décision d'Antoni) : deux règles en plus et une règle précisée, « Versions et API » (vérifier les
versions dans la doc officielle, signaler tout code déprécié) et « Contradiction » (signaler une demande qui contredit une
règle avant de l'appliquer) ; « Proposer d'abord » demande désormais un plan détaillé et des suggestions avant tout code, et un visuel (maquette HTML ou schéma ASCII) pour une fonctionnalité ou un design ; « les 8 dépôts » devient « tous les dépôts d'Antoni, existants et futurs », avec l'arrivée de game_timer.

### Règles communes : « Proposer d'abord » reformulée — 21/11/2026

Formulation d'Antoni : un plan détaillé (étapes, fichiers touchés, approche) et des suggestions d'amélioration avant tout changement, puis l'« ok » ; pour une fonctionnalité ou un design, proposer sans coder, avec questions et visuel (maquette HTML sans canvas ou schéma ASCII). Le bloc est identique dans tous les dépôts et dans le skill `regles-communes-depots`.

### Règles communes mises à jour — 21/11/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 98885d3), par la propagation automatique.

### Règles communes mises à jour — 21/11/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 400626b), par la propagation automatique.

### Règles communes mises à jour — 21/11/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 2005adb), par la propagation automatique.

### Contraste mesuré par un test — 21/11/2026

Audit de la règle commune « Design » : `CLAUDE.md` disait que `verif:ui` mesurait le contraste, il ne le mesure pas (cibles
tactiles, focus, débordements seulement), et les ratios d'`index.css` n'étaient écrits qu'en commentaire. Nouveau
`src/lib/contraste.test.mjs`, sans dépendance : il lit les jetons des deux thèmes et calcule le ratio WCAG de chaque paire
que l'interface pose (texte sur fond plein, accent sur « démat », chaque couleur sur son « -doux » posé sur la carte, blanc
sur l'aplat d'accent et sur chaque console). Seuil 4,5:1. Toutes les paires actuelles passent ; vu en échec en remettant
l'ancien `--mut` clair (#8090b0 : 2,56 à 2,92:1) et une console éclaircie (3,06:1), valeurs restaurées avant le commit.
Les aplats des statistiques ne portent pas de texte et ne sont pas testés comme tels.

### Couleurs en jetons — 21/11/2026

Suite de l'audit « Design » : les 63 couleurs écrites en dur dans le JavaScript vivent désormais dans `index.css`
(`--sur-accent`, `--badge-sombre`, `--contour-sombre`, trois ombres, `--voile`, `--compat-fond`, `--pret-fond`,
`--couv-1` à `--couv-5`, et onze couleurs de console `--plat-*` que `model.js` nomme au lieu de les écrire). Valeurs
inchangées. Exceptions écrites : le bandeau d'erreur de `main.jsx` (il doit rester lisible si la feuille de style ne s'est
pas chargée) et la couleur de barre d'`apparence.js` (une balise `<meta>` ne lit pas de jeton).

Le test de contraste, étendu aux nouvelles paires, a trouvé un vrai défaut : le badge « prêté à » en thème clair ne
donnait que 4,04:1. Antoni a choisi la même teinte, moitié moins opaque (`--pret-fond: #7c320022` en clair) : 5,16:1 ;
le sombre ne change pas (8,10:1). Nouveau `src/lib/couleurs.test.mjs` : aucune couleur en dur hors exceptions (vu en échec
sur l'ancien code). Le contrôle des couleurs de console de `model.test.mjs` vérifie maintenant le jeton et sa valeur
hexadécimale dans `index.css` (vu en échec en retirant `--plat-pc`). Les nouveaux jetons sont écrits dans les deux thèmes,
comme `coherence.test.mjs` l'exige.

### Couleurs en jetons : vérifiées sur le S26 — 24/11/2026

Antoni a vérifié sur le S26, dans les deux thèmes : étiquettes de console, boutons, jaquettes par défaut et ombres
identiques à avant ; le badge « prêté à » un peu plus pâle en thème clair, lisible.

### Messages d'erreur : dire quoi faire — 24/11/2026

Revue de la règle commune « Design » (un message d'erreur dit ce qui s'est passé et comment corriger). Six messages
s'arrêtaient au constat : copie de la liste, écriture de la sauvegarde, lecture d'un fichier importé (deux cas), date
d'ajout et plateforme refusées dans la fiche. Ils prennent la forme « constat : action » (« Sauvegarde non écrite : libère
de la place sur l'appareil, puis réessaie. »). Test ajouté à `model.test.mjs` : chaque refus d'un champ dit ce qui est
attendu (vu échouer sur l'ancien code, « Plateforme inconnue »). Qualité : lint inchangé (7 avertissements d'avant), 300 tests.

### Règles communes mises à jour — 25/11/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 864f26d), par la propagation automatique.

### Icônes Material au lieu des emojis — 25/11/2026

Règle commune « Design » écrite le même jour (choix d'Antoni) : jamais d'emoji comme icône, des Material Symbols de Google en
variante arrondie, embarqués. L'appli en affichait une quarantaine de différents (📤 ⚠️ ✕ ⏳ 🎮 ⚙️ 🔒 👁 ☰ ⊞…), dont le dessin
dépendait de la police du téléphone. Ils deviennent des icônes du composant `Icone`, dont les tracés vivent dans
`src/lib/icones.js` (@material-symbols/svg-400 0.49.0, Apache-2.0, copiés : aucune dépendance ni requête), à la couleur et à la
taille du texte voisin. Correspondance validée par Antoni sur la maquette d'audit ; deux écarts plus justes : le 📤 « partager
la liste » de l'en-tête devient `share` (le 📤 « prêté » reste `outbox`), et le 📦 « Jaquette » devient `image`. ℹ️ et le ⚙️
d'une phrase d'aide, oubliés par l'audit, sont convertis aussi. Restent en texte : les flèches (→ ↑ ↓ ↗ ⇅ ↻ ▲ ▼ ▸ ▾), le 😊 du
SMS de rappel d'un prêt, et les ⚠️ des boîtes de dialogue natives (`confirm`), qui n'acceptent pas d'image : retirés. Le
placeholder « 🔍 » du champ de recherche, quand un tri est actif, devient « Chercher ». `src/lib/icones.test.mjs` refuse tout
pictogramme hors flèches, SMS et commentaires, et vérifie que chaque icône appelée existe (vu échouer : 2 tests sur 3).

### Mention « Fait par AntoniMan31/Claude Code » et version — 25/11/2026

Règle commune « Interface » écrite le même jour (choix d'Antoni). La ligne « Version … » du bas des Réglages devient un petit
bloc « À propos » : « Fait par AntoniMan31/Claude Code · version a1b2c3d du 25/11/2026 » (dans l'APK, le numéro de
construction d'Android à la place du commit, comme avant). La date est celle du build, en heure de Paris : `vite.config.js`
ajoute `__BUILD_DATE__`. Ligne écrite par `src/lib/mention.js`, testée par `mention.test.mjs` (texte exact, hiver, été, nuit du
changement d'heure, version absente) ; l'étape « Réglages » de `verif:ui` signale une mention absente ou une version vide (vue
échouer sur le code d'avant, dans les trois passages). Lint sans erreur (les 7 avertissements d'avant), 306 tests, `verif:ui` :
rien à signaler.

### Signature : logo AM.31 aux couleurs de l'appli — 25/11/2026

Suite de la mention du même jour (choix d'Antoni : variante C d'une maquette, texte centré). Le bloc « À propos » du bas des Réglages
porte maintenant le logo AM.31 (34 px de haut), « Fait par AntoniMan31/Claude Code » (le nom en accent) et « version a1b2c3d ·
jj/mm/aaaa » en petit (dans l'APK : le numéro de construction à la place du commit, comme avant). Le logo vient de trois calques PNG
(`public/logo/`, 16 Ko : contour, remplissage, reflets) que le CSS colore avec `--accent-fond` mêlé de noir ou de blanc : il suit le
thème. Un double appui (vrai bouton de 48 px, composant `Signature`) alterne cette couleur et le bleu d'origine (jetons `--logo-contour`
et `--logo-remplissage`) ; rien n'est mémorisé, pas de lien GitHub (choix d'Antoni). Le double appui se compte à la main (`estDoubleClic`,
350 ms) : `dblclick` n'existe pas au clavier. `ligneVersion` devient `versionTexte`. Contrôles vus échouer sur le code d'avant :
`mention.test.mjs` et l'étape « Réglages » de `verif:ui` (mention fausse et logo absent).
- Qualité : lint sans erreur (les 7 avertissements d'avant), 307 tests, `verif:ui` : rien à signaler.

### Règles communes mises à jour — 25/11/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 8e4cde6), par la propagation automatique.

### Règles communes mises à jour — 03/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 456a10f), par la propagation automatique.

### Règles communes mises à jour — 03/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 563dd74), par la propagation automatique.

### Règles communes mises à jour — 03/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 3b64bd5), par la propagation automatique.

### Règles communes mises à jour — 03/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 654227d), par la propagation automatique.

### Heure de Paris partout — 21/12/2026

Audit du 21/12/2026, point 1 : « aujourd'hui » était le jour UTC (la veille entre minuit et 1 h, 2 h l'été), les dates affichées et le rappel de 10 h suivaient le fuseau de l'appareil.
- `src/lib/paris.js` : `jourParis`, `decalerJour`, `instantParis` et les formats d'affichage ; tous les écrans, `model.js`, `partage.js` et `rappel.js` y passent. La durée d'un prêt compte des jours de calendrier.
- Tests aux changements d'heure du 28/03 et du 31/10/2027, plus une garde qui refuse une date formatée hors de `paris.js` ; vus échouer sur l'ancien code. 312 tests verts.

### Écarts d'interface de l'audit — 21/12/2026

- « Retirer » un score : 34 px, passe à 48 px, et dit de quel jeu il s'agit au lecteur d'écran.
- Bandeau d'erreur (`main.jsx`) : un `div` cliquable devient une alerte annoncée, masquée par un vrai bouton (70 px de haut mesurés à 360 px de large, Entrée le masque).
- Manifeste : l'orientation n'est plus verrouillée en portrait ; l'APK a sa propre orientation, inchangée.
- « Inclure les clés des services » : la zone du libellé fait 48 px au moins, comme ses deux voisines.
- `src/lib/interface.test.mjs` garde les trois premiers points, vus échouer sur l'ancien code. 315 tests, `verif:ui` sans écart.

### Liste « À faire par Antoni » — 21/12/2026

Demandée par Antoni : ses actions étaient éparpillées dans `RESTE-A-FAIRE.md`. Elles sont en tête du fichier, les plus utiles d'abord.

### Règles communes mises à jour — 27/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit ee8accc), par la propagation automatique.

### Plus de dessins en caractères dans les documents — 27/12/2026

Demande d'Antoni (règle commune : jamais d'ASCII). Les schémas sont en Mermaid, que GitHub affiche en image, les arborescences en listes. Les anciennes entrées de ce journal restent telles quelles.

### Règles communes mises à jour — 31/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 8e29dc6), par la propagation automatique.

### Règles communes mises à jour — 31/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 6b69281), par la propagation automatique.

### Règles communes mises à jour — 31/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit f2010d7), par la propagation automatique.

### Règles communes mises à jour — 31/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 38eb022), par la propagation automatique.

### Règles communes mises à jour — 31/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit a8da7ca), par la propagation automatique.

### Règles communes mises à jour — 31/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit aa58eae), par la propagation automatique.

### Règles communes mises à jour — 31/12/2026

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 53cb549), par la propagation automatique.

### Règles communes mises à jour — 01/01/2027

Bloc commun de `CLAUDE.md` aligné sur `regles-communes` (BLOC.md, commit 34a7f45), par la propagation automatique.
