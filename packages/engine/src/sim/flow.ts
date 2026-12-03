import type { ChoiceGrade } from '../model/playTree';
import type { Rng } from './rng';

/**
 * Mode Simulation : un match est une suite de situations.
 * À chaque tour : l'enfant choisit, l'IA adverse réagit (tirage pondéré selon son niveau),
 * une table « choix × réaction » donne l'issue (tirage pondéré), et l'issue désigne
 * la situation suivante. Tout est en tables : pas d'IA libre, donc un jeu réglable et testable.
 */

/** Niveau de l'IA adverse : 1 = elle se trompe souvent, 3 = elle lit bien le jeu. */
export type FlowLevel = 1 | 2 | 3;

export interface FlowReaction {
  readonly id: string;
  /** Ce que fait l'adversaire, en une phrase (« Le 4 vient sur toi »). */
  readonly label: string;
  /** Poids du tirage pour les niveaux 1, 2 et 3. */
  readonly weights: readonly [number, number, number];
}

/** Une issue possible d'un choix face à une réaction. */
export interface FlowResult {
  /** Clé de l'issue (sert à l'animation et aux textes). */
  readonly outcome: string;
  readonly weight: number;
  /** Situation suivante ; 'faceoff' = engagement (tirage dans rules.faceoff). */
  readonly next: string;
  /** But marqué (us) ou encaissé (them). */
  readonly score?: 'us' | 'them';
}

export interface FlowChoice {
  readonly id: string;
  readonly grade: ChoiceGrade;
  /** Compétence travaillée (pour le récap). */
  readonly skill: string;
  /** Issues selon la réaction de l'IA (clé = id de réaction). */
  readonly results: Readonly<Record<string, readonly FlowResult[]>>;
}

export interface FlowSituation {
  readonly id: string;
  readonly reactions: readonly FlowReaction[];
  readonly choices: readonly FlowChoice[];
}

export interface FlowRules {
  readonly situations: Readonly<Record<string, FlowSituation>>;
  /** Tirage de la situation après un engagement. */
  readonly faceoff: readonly { readonly next: string; readonly weight: number }[];
  /** Nombre de décisions d'un match. */
  readonly turns: number;
}

export interface FlowTurn {
  readonly situation: string;
  readonly choice: string;
  readonly grade: ChoiceGrade;
  readonly skill: string;
  readonly reaction: string;
  readonly outcome: string;
  /** Situation jouée ensuite (après tirage de l'engagement le cas échéant). */
  readonly next: string;
  readonly score?: 'us' | 'them';
  /** Il y a eu engagement entre ce tour et le suivant. */
  readonly faceoff: boolean;
}

export interface FlowState {
  readonly situation: string;
  readonly us: number;
  readonly them: number;
  readonly history: readonly FlowTurn[];
  readonly over: boolean;
}

export function pickWeighted<T>(items: readonly T[], weight: (t: T) => number, rng: Rng): T {
  const total = items.reduce((s, it) => s + Math.max(0, weight(it)), 0);
  let r = rng() * total;
  for (const it of items) {
    r -= Math.max(0, weight(it));
    if (r < 0) return it;
  }
  return items[items.length - 1]!;
}

export function startFlow(rules: FlowRules, rng: Rng, start?: string): FlowState {
  const situation = start ?? pickWeighted(rules.faceoff, (f) => f.weight, rng).next;
  return { situation, us: 0, them: 0, history: [], over: false };
}

/** Joue un tour : réaction de l'IA, issue, situation suivante. */
export function playTurn(
  rules: FlowRules,
  state: FlowState,
  choiceId: string,
  level: FlowLevel,
  rng: Rng,
): { state: FlowState; turn: FlowTurn } {
  const sit = rules.situations[state.situation];
  if (!sit) throw new Error(`Situation inconnue : ${state.situation}`);
  const choice = sit.choices.find((c) => c.id === choiceId);
  if (!choice) throw new Error(`Choix inconnu : ${state.situation}/${choiceId}`);
  const reaction = pickWeighted(sit.reactions, (r) => r.weights[level - 1] ?? 0, rng);
  const results = choice.results[reaction.id];
  if (!results?.length)
    throw new Error(`Pas d'issue pour ${sit.id}/${choice.id} face à ${reaction.id}`);
  const result = pickWeighted(results, (r) => r.weight, rng);
  const faceoff = result.next === 'faceoff';
  const next = faceoff ? pickWeighted(rules.faceoff, (f) => f.weight, rng).next : result.next;
  const turn: FlowTurn = {
    situation: sit.id,
    choice: choice.id,
    grade: choice.grade,
    skill: choice.skill,
    reaction: reaction.id,
    outcome: result.outcome,
    next,
    score: result.score,
    faceoff,
  };
  const history = [...state.history, turn];
  return {
    turn,
    state: {
      situation: next,
      us: state.us + (result.score === 'us' ? 1 : 0),
      them: state.them + (result.score === 'them' ? 1 : 0),
      history,
      over: history.length >= rules.turns,
    },
  };
}

/** Erreurs de structure : situation suivante inconnue, réaction sans issue, poids nuls… */
export function validateFlow(rules: FlowRules): string[] {
  const errors: string[] = [];
  const known = (id: string) => id === 'faceoff' || !!rules.situations[id];
  for (const f of rules.faceoff)
    if (!rules.situations[f.next]) errors.push(`Engagement → ${f.next} : inconnue`);
  for (const [id, s] of Object.entries(rules.situations)) {
    if (s.id !== id) errors.push(`Situation ${id} : id incohérent`);
    for (const c of s.choices)
      for (const r of s.reactions) {
        const res = c.results[r.id];
        if (!res?.length) errors.push(`${id}/${c.id} : pas d'issue face à ${r.id}`);
        else if (res.reduce((a, x) => a + x.weight, 0) <= 0)
          errors.push(`${id}/${c.id}/${r.id} : poids nuls`);
        for (const x of res ?? [])
          if (!known(x.next)) errors.push(`${id}/${c.id}/${r.id} → ${x.next} : inconnue`);
      }
  }
  return errors;
}
