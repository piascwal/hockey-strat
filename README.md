# 🏒 Ardoise Hockey

Ardoise tactique **pédagogique** pour coacher un enfant de 8-10 ans (U9 / U11) au hockey :
on place les joueurs, on dessine leurs déplacements **étape par étape**, puis on regarde
toute la stratégie comme une petite vidéo (pause, pas à pas, vitesse).

Spécificités pour les enfants :

- **Portée de crosse visible** : cercle rouge autour de chaque adversaire (il devient plein quand
  sa crosse peut toucher le palet) et cercle pointillé orange = « c’est ici que ta feinte doit commencer ».
- **Crosses animées** : petits dribbles (rapides, serrés) et grands dribbles (amples) gauche/droite.
- **Consignes** par étape, affichées pendant la lecture (« Tête haute ! »).
- **Quiz visuels** : la scène se joue, s’arrête, l’enfant choisit (gauche, droite, dribbler,
  demi-tour, passer, tirer…). La bonne réponse joue la suite ; une mauvaise montre la conséquence.
- **Exemples** et **conseils** issus des programmes Hockey Canada (U9), USA Hockey (ADM) et FFHG.
- Le gardien se place **automatiquement** entre le palet et sa cage.

Quiz FFHG sur le format fédéral U9 / U11 (tiers de glace) : « Notre ami le palet » (garder, partager,
protéger, récupérer, palet libre, tout le monde défend) et règles (changement à la sonnerie, pas de charge,
pas de hors-jeu, respect du gardien).

Application **mobile d’abord** (portrait ou paysage : le terrain pivote), installable (PWA),
données enregistrées sur l’appareil, partage par fichier.

## Avant le match

Une fiche à lire très vite avant chaque match : un écran par niveau avec **juste les titres, en gros**.
Toucher une consigne montre son animation en boucle (tiers de glace) avec une phrase, et « Plus
d’explications » si besoin :

- **Niveau 0 · Les bases** : je joue jusqu’à la sonnerie (je ne regarde pas le temps), crosse sur la glace,
  l’envie de jouer et de gagner.
- **Niveau 1 · Je regarde** : le palet, les adversaires, mes coéquipiers ; je trouve les espaces libres ; je
  propose une solution ou je gêne l’adversaire.
- **Niveau 2 · J’ose** : tenter, tirer, varier, ajuster.

## Jouer l’action

Une action de jeu de bout en bout (ex. « Contre-attaque depuis le gardien ») : elle s’arrête aux moments clés,
l’enfant **touche son choix directement sur la glace** (passe, esquive, espace libre, tir…) et l’action continue
selon ce choix, avec les mêmes joueurs et les mêmes positions. Chaque choix est noté (bon / jouable mais risqué /
mauvais) et expliqué. Au moment du choix, la vue **zoome sur l’action** et les bulles se placent sans
rien recouvrir ; « Revoir » rejoue le moment qui mène au choix. À la fin : étoiles, récapitulatif, « Revoir
l’action », « Rejouer ce moment ». On peut **enchaîner** toutes les actions (ou une catégorie) à la suite.

En 3D, la caméra **prend de la hauteur** au moment du choix et cadre tout ce qui compte. Chaque choix est un
palet posé **là où il mène** : trait plein quand on patine, tirets quand le palet part. Un premier toucher montre
le choix (tracé et nom), un deuxième le joue. Pincer pour s’approcher ou monter au-dessus du jeu.

17 actions sont fournies, rangées par situation (sous pression, attaquer, défendre, format U9/U11 FFHG)
et par niveau (1 à 3) — elles reprennent aussi tout le contenu des anciens quiz : coincé dans ton coin (jamais de passe devant ta cage ni au gardien), sortie de zone,
engagement, échappée, contre-attaque, 2 contre 1, course au palet dans le coin, 3 contre 2, 1 contre 1 en
défense, devant ma cage, seul contre deux, récupérer tout de suite, repli défensif, coincé contre la bande,
les 4 verbes du palet (FFHG), les règles du tiers de glace (FFHG), 2 contre 2 sur tiers de glace.

L’accueil met en avant **Jouer**, **Avant le match**, **Mon ardoise** et **Match**
(le reste — conseils, partage/import, démo — est regroupé dans « Plus »).

Côté code, c’est un **arbre de jeu** (`packages/engine/src/model/playTree.ts`) : chaque nœud est une suite
d’étapes et ses choix mènent à d’autres nœuds ; un chemin redevient un scénario normal. Les tests vérifient
automatiquement **tous les chemins** (cohérence, but ou perte de palet annoncés réellement à l’écran, aucune
crosse adverse sur le palet — ni porté, ni pendant une passe ou un tir — quand on ne fait que de bons choix,
pas de joueurs qui se traversent, pas de but qui passe à travers le gardien). Pour ajouter une action : un fichier dans
`apps/web/src/content/play/` puis l’ajouter à `PLAY_TREES`.

### Rythme des déplacements

Dans une étape, **tous les joueurs qui bougent arrivent en même temps** : un trajet court est parcouru plus
lentement (les gardiens et les déplacements à vitesse imposée gardent leur propre rythme). Un joueur qui
**continue de bouger à l’étape suivante** ne freine pas et ne s’arrête pas à la jonction ; son dribble et son
orientation restent continus. La petite pause de fin d’étape n’existe que si plus personne ne bouge ensuite.

## Utilisation (au doigt)

| Geste                       | Effet                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Glisser un joueur           | **Départ** : le placer · **Étape n** : dessiner son trajet (il suit le doigt)                                                  |
| Glisser le palet            | lâché sur un joueur = **passe**, dans/près d’une cage = **tir**, ailleurs = palet qui glisse                                   |
| **Appui long** sur la glace | menu radial : ajouter allié / adversaire / gardien / « Moi » / palet / plot, stylo, nouvelle étape, consigne, question de quiz |
| Appui long sur un joueur    | petits / grands dribbles / sans dribble, patin arrière, partir plus tard, lui passer, voler le palet, effacer son trajet…      |
| Bouton `〰️ Petits dribbles` | change le style de conduite (du joueur sélectionné, et par défaut)                                                             |
| ✏️                          | stylo (couleurs, flèche, gomme)                                                                                                |
| `＋` / `1 2 3…`             | ajouter / choisir une étape (toucher l’étape choisie = consigne, durée, dupliquer, supprimer, quiz)                            |
| ▶                           | lecture complète ; ⏮ ⏭ étape par étape ; ☰ = pause automatique à chaque étape                                                 |
| 🔍                          | zoom zone d’attaque / notre zone / toute la glace                                                                              |

L’ardoise en cours est conservée sur l’appareil (même après fermeture), mais **rien n’est ajouté à « Mes
stratégies » sans toucher le bouton Enregistrer** (un nom est demandé la première fois). Ouvrir une autre
stratégie ou une nouvelle ardoise avec des modifications non enregistrées affiche un avertissement.
Les exemples intégrés ne sont jamais modifiés : les enregistrer crée une copie.

## Identité visuelle

L'écran est un **maillot** : épaules orange à écailles en haut, corps bleu nuit dessous. Ce qui se lit est écrit sur
des bandes de **ruban de crosse**, ce qui se lance est un **palet**.

- Couleurs (`apps/web/src/styles/tokens.css`) : bleu nuit `#101C47`, orange `#FF4014`, blanc, argent `#B2B3B6`
  (celles des Vipers de Montpellier) ; adversaires en carmin `#C8102E`. Le logo du club n'est pas utilisé.
- « Mon ruban » (`features/me`) : prénom, numéro et couleur du ruban de l'enfant, gardés sur l'appareil. La couleur
  est la variable CSS `--tape`.
- Titres : police « Ruban », dessinée pour l'application (`tools/build-font.py`). Écailles : `tools/build-scales.py`.
  Textes : Lexend.
- On montre avant d'écrire : les listes affichent la position de départ (`Vignette`), une phrase au plus par écran,
  les explications s'ouvrent au toucher.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173/hockey-strat/
npm run check      # typecheck + lint + tests
npm run build      # apps/web/dist
```

## Déploiement GitHub Pages

Le workflow `.github/workflows/deploy.yml` construit et publie à chaque push sur `main`.
Une seule fois : **Settings → Pages → Source : GitHub Actions**.
Le site sera servi sur `https://<utilisateur>.github.io/hockey-strat/`.

## Architecture

Monorepo npm workspaces, TypeScript strict.

```
packages/engine/          @hockey-strat/engine — AUCUNE dépendance, ni DOM ni React
  src/math/               vecteurs, trajectoires lissées (Catmull-Rom, abscisse curviligne), simplification
  src/surface/            patinoires décrites comme données (glace 60×30, roller 40×20) + cages
  src/model/              Scenario (joueurs, étapes, déplacements, actions du palet, dessins, quiz)
                          + opérations d’édition immuables (edit.ts) + constantes « enfant » (defaults.ts)
  src/eval/               ScenarioTimeline : scénario → Frame à n’importe quel instant t
                          (crosses, dribbles, passes, tirs, gardien auto, portée de crosse, événements)
  src/playback/           horloge de lecture (play/pause/seek/vitesse/pas à pas), pilotée par tick()
  src/sim/                simulation de match par ticks → mêmes Frame (base d’un futur jeu de gestion)

apps/web/                 @hockey-strat/web — React 19 + Vite + Zustand
  src/features/board/     rendu SVG générique d’une Frame (terrain, joueurs, crosses, portées)
  src/features/editor/    ardoise : store (historique, auto-sauvegarde), gestes, menu radial, feuilles
  src/features/playback/  lien horloge ↔ requestAnimationFrame, barre de lecture
  src/features/quiz/      déroulé des questions (logique pure dans quizModel.ts)
  src/features/library/   stockage local (validé par zod), import/export de fichiers
  src/features/learn/     conseils du coach
  src/features/sim/       démo de la simulation en accéléré
  src/content/            exemples, quiz et conseils (données TypeScript, testées)
```

### Le contrat central : `Frame` / `FrameSource`

```ts
interface FrameSource {
  surfaceId: string;
  roster: RosterEntry[]; // qui est sur la glace
  duration: number;
  stops: number[]; // fins d’étape
  events: TimelineEvent[]; // passe, tir, but, vol…
  frameAt(t: number): Frame; // positions, orientations, crosses, palet, menaces
}
```

Le rendu ne connaît que ce contrat. Deux sources existent :

- `ScenarioTimeline` (scénario par étapes, déterministe et sans état : on peut avancer, reculer, sauter) ;
- `RecordedFrameSource` produit par `recordMatch()` (simulation par ticks, rejouable et accélérable).

Pour un futur jeu « à la Football Manager », il suffit d’enrichir `src/sim` (qualités des joueurs,
tactiques, IA) : l’affichage, la lecture accélérée et la timeline fonctionnent déjà.

Une règle ESLint interdit au moteur d’importer React, l’app ou des API navigateur.

### Ajouter un scénario d’exemple

Créer `apps/web/src/content/scenarios/monScenario.ts` avec les helpers de `builders.ts`
(`me`, `ally`, `opp`, `goalie`, `steps`…), puis l’ajouter à `EXAMPLES` dans `content/index.ts`.
Les tests de `content.test.ts` vérifient automatiquement qu’il compile, qu’il respecte le schéma
et que, dans la « bonne » façon de faire, aucune crosse adverse ne touche le palet.

## Icônes

Icônes génériques : [Lucide](https://lucide.dev) (licence ISC, libre). Icônes de hockey (palet, crosse,
gardien, plot, cage, dribbles, passe, tir) dessinées dans `apps/web/src/shared/ui/Icon.tsx` dans le même style
(grille 24 px, trait 2 px, extrémités arrondies). Aucune emoji dans l’interface.

## Sources pédagogiques

- [FFHG — Philosophie d’Actions (MAJ 07/10/2024)](https://www.hockeyfrance.com/wp-content/uploads/2024/10/Philosophie_dAction_V2_grand_public-MAJ-07.10.2024.pdf) : « Notre ami le palet » (garder, partager, protéger, récupérer), pas de poste fixe en U9/U11, palets libres et 1c1 en U11

- [FFHG — cahier des charges des rencontres U9 / U11 / U13 (2025-26)](https://www.hockeyfrance.com/wp-content/uploads/2025/10/FFHG-2025.26_CAHIER-DES-CHARGES-U9_U11_U13-vFinale.pdf)
- [FFHG — cahier des charges U9 / U11 / U13, ligue Sud-Est (pas de hors-jeu ni de dégagement interdit)](https://sud-est.ffhg.org/wp-content/uploads/2025/09/CAHIER-DES-CHARGES-U9_U11_U13-25-26-ZSE.pdf)

- [Hockey Canada — M9 / U9 : compétences et points clés](https://www.hockeycanada.ca/en-ca/hockey-programs/coaching/under-9/coaches/skills)
- [Hockey Canada — plans de pratique U9 (phase 2)](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Coaching/u9-program/downloads/2022/u9-practice-plans-phase-2-f.pdf)
- [Hockey Canada — contrôle de rondelle](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Players/Downloads/2020/puck-control-overview-e.pdf)
- [USA Hockey ADM — 8U Fundamentals](https://portal.usahockey.com/cx/president/hockey-devlopment/8u_fundamentals_stage-adm.pdf)
- [USA Hockey ADM — 10U Learn to Train](https://portal.usahockey.com/cx/president/hockey-devlopment/10u_learn_to_train_stage-adm.pdf)
- [FFHG — Philosophie d’action](https://www.hockeyfrance.com/wp-content/uploads/2024/10/Philosophie_dAction_V2_grand_public-MAJ-07.10.2024.pdf)
- [IIHF — tactiques offensives individuelles](https://www.hockeyeasternontario.ca/media/n4pf15hp/iihf_coachdev_off_tactics.pdf)
