import {
  addMarker,
  addPlayer,
  clearDrawings,
  insertStep,
  removeMarker,
  removePlayer,
  removeStepAction,
  type StepActionRef,
  setMove,
  setPuckAction,
  setStartPuck,
  updatePlayer,
  type CarryStyle,
  type Scenario,
  type ScenarioTimeline,
  type Vec2,
} from '@hockey-strat/engine';
import { toast } from '../../shared/ui/Toast';
import type { RadialItem } from './RadialMenu';
import type { IconName } from '../../shared/ui/Icon';
import type { HitTarget } from './interactions';
import { useEditor } from './store';
import { applyShot, toggleProtect } from './puckActions';

export interface MenuContext {
  target: HitTarget;
  world: Vec2;
  timeline: ScenarioTimeline;
  openStepSheet(): void;
  openDecision(): void;
}

const item = (
  id: string,
  icon: IconName,
  label: string,
  action: () => void,
  extra: Partial<RadialItem> = {},
): RadialItem => ({
  id,
  icon,
  label,
  action,
  ...extra,
});

/** Supprime une action d'étape et retire les actions suivantes devenues impossibles. */
export function deleteAction(stepId: string, action: StepActionRef): void {
  let removed = 0;
  useEditor.getState().apply((s) => {
    const r = removeStepAction(s, stepId, action);
    removed = r.removed;
    return r.scenario;
  });
  useEditor.getState().select(null);
  toast(
    (action.kind === 'move' ? 'Trajet supprimé' : 'Action du palet supprimée') +
      (removed
        ? ` · ${removed} action(s) suivante(s) retirée(s) car devenue(s) impossible(s)`
        : ''),
  );
}

/** Contenu du menu radial selon ce qui se trouve sous le doigt. */
export function buildMenu(ctx: MenuContext): RadialItem[] {
  const st = useEditor.getState();
  const { doc, stepIndex } = st;
  const step = stepIndex >= 0 ? doc.steps[stepIndex] : undefined;
  // Un trajet se comporte comme son joueur, une flèche de passe comme le palet.
  const raw = ctx.target;
  const t: HitTarget =
    raw.kind === 'path'
      ? { kind: 'player', id: raw.playerId }
      : raw.kind === 'puckAction'
        ? { kind: 'puck' }
        : raw;

  const addStep = () => {
    let id = '';
    st.apply((s) => {
      const r = insertStep(s, stepIndex, { title: `Étape ${stepIndex + 2}` });
      id = r.id;
      return r.scenario;
    });
    if (id) useEditor.getState().setStep(stepIndex + 1);
    toast(`Étape ${stepIndex + 2} : glisse les joueurs pour les faire bouger`);
  };

  if (t.kind === 'player') {
    const player = doc.players.find((p) => p.id === t.id);
    if (!player) return [];
    const items: RadialItem[] = [];
    if (step) {
      const move = step.moves[player.id];
      const carrier = ctx.timeline.stateBeforeStep(stepIndex).carrier === player.id;
      if (move && carrier) {
        const setStyle = (style: CarryStyle) => () => {
          st.apply((s) => setMove(s, step.id, player.id, { ...move, style }));
          st.setPrefs({ carryStyle: style });
        };
        items.push(
          item('small', 'wave-small', 'Petits dribbles', setStyle('small'), {
            on: (move.style ?? 'small') === 'small',
          }),
        );
        items.push(
          item('wide', 'wave-wide', 'Grands dribbles', setStyle('wide'), {
            on: move.style === 'wide',
          }),
        );
        items.push(
          item('carry', 'carry', 'Sans dribble', setStyle('carry'), { on: move.style === 'carry' }),
        );
      }
      if (carrier) {
        items.push(
          item(
            'protect',
            'shield',
            'Protéger le palet',
            () => st.apply((s) => toggleProtect(s, stepIndex, player.id, 'small')),
            { on: move?.style === 'protect' },
          ),
        );
        if (!step.puck) {
          items.push(
            item('shoot', 'shot', 'Tirer au but', () =>
              st.apply((s) => applyShot(s, ctx.timeline, stepIndex, player.id)),
            ),
          );
        }
      }
      if (move) {
        items.push(
          item('back', 'backwards', move.backwards ? 'Patin avant' : 'Patin arrière', () =>
            st.apply((s) =>
              setMove(s, step.id, player.id, { ...move, backwards: !move.backwards }),
            ),
          ),
        );
        items.push(
          item('later', 'timer', move.delay ? 'Partir tout de suite' : 'Partir plus tard', () =>
            st.apply((s) =>
              setMove(s, step.id, player.id, { ...move, delay: move.delay ? undefined : 1 }),
            ),
          ),
        );
        items.push(
          item(
            'clear',
            'eraser',
            'Effacer son trajet',
            () => deleteAction(step.id, { kind: 'move', playerId: player.id }),
            { danger: true },
          ),
        );
      }
      if (!carrier) {
        const startCarrier = ctx.timeline.stateBeforeStep(stepIndex).carrier;
        items.push(
          item('get', 'pass', startCarrier ? 'Lui passer' : 'Récupère le palet', () =>
            st.apply((s) =>
              setPuckAction(
                s,
                step.id,
                startCarrier ? { type: 'pass', to: player.id } : { type: 'take', by: player.id },
              ),
            ),
          ),
        );
        if (startCarrier && player.team !== doc.players.find((p) => p.id === startCarrier)?.team) {
          items.push(
            item('steal', 'steal', 'Vole le palet', () =>
              st.apply((s) => setPuckAction(s, step.id, { type: 'take', by: player.id })),
            ),
          );
        }
      }
    } else {
      items.push(
        item('puck', 'puck', 'Donner le palet', () =>
          st.apply((s) => setStartPuck(s, { carrier: player.id })),
        ),
      );
      if (player.role === 'skater') {
        items.push(
          item(
            'focus',
            'me',
            player.focus ? 'Ce n’est plus moi' : 'C’est moi !',
            () =>
              st.apply((s) =>
                updatePlayer(s, player.id, {
                  focus: !player.focus,
                  label: !player.focus ? 'Moi' : player.label === 'Moi' ? '?' : player.label,
                }),
              ),
            { on: player.focus },
          ),
        );
        items.push(
          item(
            'hand',
            'stick',
            player.hand === 'right' ? 'Crosse à droite' : 'Crosse à gauche',
            () =>
              st.apply((s) =>
                updatePlayer(s, player.id, { hand: player.hand === 'right' ? 'left' : 'right' }),
              ),
          ),
        );
      }
      if (player.role === 'goalie') {
        items.push(
          item(
            'auto',
            'goalie',
            player.autoGuard === false ? 'Gardien auto : non' : 'Gardien auto : oui',
            () =>
              st.apply((s) =>
                updatePlayer(s, player.id, { autoGuard: player.autoGuard === false }),
              ),
            { on: player.autoGuard !== false },
          ),
        );
      }
      items.push(
        item(
          'team',
          player.team === 'home' ? 'opponent' : 'ally',
          player.team === 'home' ? 'Passer adversaire' : 'Passer allié',
          () =>
            st.apply((s) =>
              updatePlayer(s, player.id, {
                team: player.team === 'home' ? 'away' : 'home',
                facing: player.team === 'home' ? Math.PI : 0,
              }),
            ),
        ),
      );
      items.push(
        item('del', 'trash', 'Retirer', () => st.apply((s) => removePlayer(s, player.id)), {
          danger: true,
        }),
      );
    }
    return items;
  }

  if (t.kind === 'marker') {
    return [
      item('del', 'trash', 'Retirer le plot', () => st.apply((s) => removeMarker(s, t.id)), {
        danger: true,
      }),
    ];
  }

  if (t.kind === 'puck' && step) {
    return [
      item('clear', 'eraser', 'Effacer l’action', () => deleteAction(step.id, { kind: 'puck' }), {
        danger: true,
      }),
    ];
  }

  // Zone vide : outils.
  const w = ctx.world;
  const L = ctx.timeline.surface.length;
  const add =
    (team: 'home' | 'away', role: 'skater' | 'goalie' = 'skater', focus = false) =>
    () =>
      st.apply((s) => addPlayer(s, { team, role, pos: w, focus }).scenario);
  const hasFocus = doc.players.some((p) => p.focus);
  const items: RadialItem[] = [
    item('ally', 'ally', 'Allié', add('home')),
    item('opp', 'opponent', 'Adversaire', add('away')),
    item('goalie', 'goalie', 'Gardien', add(w.x < L / 2 ? 'home' : 'away', 'goalie')),
  ];
  if (!hasFocus) items.push(item('me', 'me', 'Moi', add('home', 'skater', true)));
  items.push(
    item('puck', 'puck', 'Palet ici', () => {
      if (step) st.apply((s) => setPuckAction(s, step.id, { type: 'loose', path: [w] }));
      else st.apply((s) => setStartPuck(s, { pos: w }));
    }),
  );
  items.push(item('cone', 'cone', 'Plot', () => st.apply((s) => addMarker(s, w))));
  items.push(item('pen', 'pen', 'Stylo', () => st.setTool('pen')));
  items.push(item('step', 'plus', 'Nouvelle étape', addStep));
  if (step) items.push(item('note', 'note', 'Consigne', ctx.openStepSheet));
  if (step) items.push(item('quiz', 'quiz', 'Question quiz', ctx.openDecision));
  const stepId = step?.id ?? null;
  if (doc.drawings.some((d) => d.stepId === stepId)) {
    items.push(
      item(
        'clr',
        'eraser',
        'Effacer dessins',
        () => st.apply((s: Scenario) => clearDrawings(s, stepId)),
        { danger: true },
      ),
    );
  }
  return items;
}
