/**
 * Repères pédagogiques pour les 8-10 ans (U9 / U11), synthétisés à partir des
 * programmes de développement de Hockey Canada (U9), USA Hockey (ADM 8U/10U)
 * et de la FFHG (« Philosophie d'action »).
 */
import type { IconName } from '../shared/ui/Icon';

export interface Tip {
  icon: IconName;
  title: string;
  kid: string;
  coach: string[];
  scenarioId?: string;
}

export const TIPS: Tip[] = [
  {
    icon: 'puck',
    title: 'Notre ami le palet (FFHG)',
    kid: 'J’ai le palet : je le garde, je le partage ou je le protège. Je ne l’ai pas : je le récupère.',
    coach: [
      'Les 4 verbes des jeux d’opposition de la FFHG (Philosophie d’Actions, p. 12).',
      'U11 : travailler les palets libres et le 1 contre 1, en attaque comme en défense (p. 14).',
    ],
  },
  {
    icon: 'ally',
    title: 'Tous les postes (FFHG)',
    kid: 'Tout le monde attaque, tout le monde défend. Et chacun peut essayer d’être gardien.',
    coach: [
      'U9 : pas de poste d’attaquant ni de défenseur ; le gardien n’est pas fixe (p. 10).',
      'U11 : toujours pas de poste fixe, les enfants tiennent tous les postes (p. 10).',
    ],
  },
  {
    icon: 'star',
    title: 'Ce que la FFHG veut développer',
    kid: 'Je respecte tout le monde, je fais attention, j’ose essayer et je joue pour l’équipe.',
    coach: [
      'Fair-play, attention, confiance, initiative dans le jeu, accepter la critique, esprit d’équipe (p. 5).',
      'U9 « s’entraîner pour apprendre » : 50 % gestes techniques, 40 % comportements de jeu (p. 13).',
      'Le match est un entraînement de plus : 1 à 3 thèmes par match, même temps de jeu pour tous (p. 11).',
      'Parents : patience, accepter l’erreur, encourager la confiance et l’initiative (p. 8).',
    ],
  },
  {
    icon: 'eye',
    title: 'Tête haute',
    kid: 'Je regarde devant moi, pas mon palet.',
    coach: [
      'Premier point clé répété dans les plans U9 : tête levée pendant la conduite et la feinte.',
      'Jeu : le coach lève des doigts, l’enfant annonce le nombre en dribblant.',
    ],
    scenarioId: 'ex-dribble-demo',
  },
  {
    icon: 'stick',
    title: 'La portée de crosse',
    kid: 'Le cercle rouge, c’est là où sa crosse peut toucher mon palet. Je feinte AVANT d’y entrer.',
    coach: [
      'Visualise la zone : environ la longueur de la crosse + le bras (≈ 1,7 m chez un enfant).',
      'Le cercle pointillé orange = moment où la feinte doit commencer.',
      'Points clés Hockey Canada pour la feinte : tête haute, transfert du poids, pieds rapides, accélérer après la feinte.',
    ],
    scenarioId: 'ex-one-on-one',
  },
  {
    icon: 'wave-small',
    title: 'Petits et grands dribbles',
    kid: 'Petits dribbles pour garder le palet près de moi, grand dribble pour l’emmener loin de l’adversaire.',
    coach: [
      'Varier la conduite : largeur, vitesse, côté coup droit / revers.',
      'Le grand dribble sert à déplacer le palet hors de la portée adverse, puis on réaccélère.',
    ],
    scenarioId: 'ex-dribble-demo',
  },
  {
    icon: 'shield',
    title: 'Protéger le palet',
    kid: 'Mon corps est entre l’adversaire et le palet.',
    coach: [
      'La protection du palet commence dès 8 ans (USA Hockey ADM).',
      'Sous pression le long de la bande : demi-tour (« escape ») plutôt que foncer dans le coin.',
    ],
    scenarioId: 'ex-escape-turn',
  },
  {
    icon: 'free-space',
    title: 'Va dans l’espace libre',
    kid: 'Sans le palet, je vais là où il n’y a personne et je montre ma palette.',
    coach: [
      'Se rendre disponible : ni collé au porteur, ni caché derrière un adversaire.',
      'Passe et va : après la passe, on bouge !',
    ],
    scenarioId: 'ex-give-and-go',
  },
  {
    icon: 'pass',
    title: 'À deux contre un',
    kid: 'Je fonce vers le but. Si le défenseur vient sur moi, mon partenaire est seul : je passe.',
    coach: [
      'Lire le défenseur : s’il reste au milieu, le porteur peut tirer ; s’il attaque le porteur, on passe.',
    ],
    scenarioId: 'ex-two-on-one',
  },
  {
    icon: 'shot',
    title: 'Va au but',
    kid: 'Quand on tire, je vais devant la cage, crosse sur la glace : il y a souvent un rebond.',
    coach: [
      'Les buts chez les jeunes viennent beaucoup des rebonds et des palets libres devant la cage.',
    ],
    scenarioId: 'ex-rebound',
  },
  {
    icon: 'net',
    title: 'En défense',
    kid: 'Je reste entre l’attaquant et ma cage. Crosse sur la glace, je ne plonge pas.',
    coach: [
      'Patinage arrière, distance d’environ une crosse, pousser l’attaquant vers l’extérieur.',
      'On attaque le palet avec la crosse, pas le joueur.',
    ],
    scenarioId: 'ex-defense-between',
  },
  {
    icon: 'puck',
    title: 'Jouer pour apprendre',
    kid: 'On s’amuse et on touche le palet le plus souvent possible !',
    coach: [
      'Chez les 8-10 ans, la priorité reste la technique individuelle (USA Hockey : ≈ 75-85 % du temps d’entraînement).',
      'Les petits jeux sur surface réduite (demi-glace, 1/3 de glace) multiplient les touches de palet et les décisions.',
      'Peu de tactique « collective » : des principes simples (espace libre, entre lui et la cage, va au but).',
    ],
  },
];

export const SOURCES: { label: string; url: string }[] = [
  {
    label:
      'FFHG — Philosophie d’Actions, feuille de route pour le développement des joueuses et des joueurs (MAJ 07/10/2024)',
    url: 'https://www.hockeyfrance.com/wp-content/uploads/2024/10/Philosophie_dAction_V2_grand_public-MAJ-07.10.2024.pdf',
  },
  {
    label:
      'FFHG — cahier des charges des rencontres U9 / U11 / U13 (format tiers de glace, changements, charges)',
    url: 'https://www.hockeyfrance.com/wp-content/uploads/2025/10/FFHG-2025.26_CAHIER-DES-CHARGES-U9_U11_U13-vFinale.pdf',
  },
  {
    label:
      'FFHG ligue Sud-Est — cahier des charges U9 / U11 / U13 (pas de hors-jeu ni de dégagement interdit)',
    url: 'https://sud-est.ffhg.org/wp-content/uploads/2025/09/CAHIER-DES-CHARGES-U9_U11_U13-25-26-ZSE.pdf',
  },
  {
    label: 'Hockey Canada — programme M9 / U9 (compétences et points clés)',
    url: 'https://www.hockeycanada.ca/en-ca/hockey-programs/coaching/under-9/coaches/skills',
  },
  {
    label: 'Hockey Canada — plans de pratique U9 (feinte : tête haute, accélérer après la feinte)',
    url: 'https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Coaching/u9-program/downloads/2022/u9-practice-plans-phase-2-f.pdf',
  },
  {
    label: 'Hockey Canada — contrôle de rondelle (protection coup droit / revers)',
    url: 'https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Players/Downloads/2020/puck-control-overview-e.pdf',
  },
  {
    label: 'USA Hockey ADM — 8U Fundamentals stage',
    url: 'https://portal.usahockey.com/cx/president/hockey-devlopment/8u_fundamentals_stage-adm.pdf',
  },
  {
    label: 'USA Hockey ADM — 10U Learn to Train',
    url: 'https://portal.usahockey.com/cx/president/hockey-devlopment/10u_learn_to_train_stage-adm.pdf',
  },
  {
    label: 'FFHG — Philosophie d’action (feuille de route par catégorie)',
    url: 'https://www.hockeyfrance.com/wp-content/uploads/2024/10/Philosophie_dAction_V2_grand_public-MAJ-07.10.2024.pdf',
  },
  {
    label: 'IIHF — tactiques offensives individuelles (1 contre 1, feintes)',
    url: 'https://www.hockeyeasternontario.ca/media/n4pf15hp/iihf_coachdev_off_tactics.pdf',
  },
];
