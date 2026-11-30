import { useState } from 'react';
import {
  CARRY_STYLE_LABELS,
  duplicateStep,
  listSurfaces,
  removeStep,
  renameScenario,
  setDecision,
  setSurface,
  updateStep,
  createId,
  type Decision,
  type DecisionOption,
  type Scenario,
} from '@hockey-strat/engine';
import { Sheet } from '../../shared/ui/Sheet';
import { toast } from '../../shared/ui/Toast';
import { Icon, resolveIcon, type IconName } from '../../shared/ui/Icon';

function OptionIcon({ icon }: { icon?: string }) {
  const name = resolveIcon(icon);
  return name ? <Icon name={name} size={18} /> : null;
}
import { useEditor, type Prefs } from './store';

export const DECISION_PRESETS: { icon: IconName; label: string }[] = [
  { icon: 'arrow-up', label: 'Tout droit' },
  { icon: 'arrow-left', label: 'À gauche' },
  { icon: 'arrow-right', label: 'À droite' },
  { icon: 'wave-small', label: 'Dribbler' },
  { icon: 'deke', label: 'Esquiver' },
  { icon: 'turn', label: 'Demi-tour' },
  { icon: 'pass', label: 'Passer' },
  { icon: 'shot', label: 'Tirer' },
  { icon: 'shield', label: 'Protéger le palet' },
  { icon: 'wait', label: 'Attendre' },
];

/** Consigne, durée et question de quiz d'une étape. */
export function StepSheet({
  stepIndex,
  onClose,
  onEditDecision,
}: {
  stepIndex: number;
  onClose(): void;
  onEditDecision(): void;
}) {
  const { doc, apply, setStep } = useEditor();
  const step = doc.steps[stepIndex];
  const [title, setTitle] = useState(step?.title ?? '');
  const [note, setNote] = useState(step?.note ?? '');
  const [duration, setDuration] = useState<number | undefined>(step?.duration);
  if (!step) return null;
  const save = () => {
    apply((s) =>
      updateStep(s, step.id, {
        title: title.trim() || undefined,
        note: note.trim() || undefined,
        duration,
      }),
    );
    onClose();
  };
  return (
    <Sheet title={`Étape ${stepIndex + 1}`} onClose={save}>
      <label htmlFor="st-title">Titre</label>
      <input
        id="st-title"
        type="text"
        value={title}
        placeholder="Ex. : Dribble tout droit"
        onChange={(e) => setTitle(e.target.value)}
      />
      <label htmlFor="st-note">Consigne du coach (affichée pendant la lecture)</label>
      <textarea
        id="st-note"
        value={note}
        placeholder="Ex. : Tête haute, petits dribbles !"
        onChange={(e) => setNote(e.target.value)}
      />
      <label>Durée</label>
      <div className="seg">
        {[undefined, 1.5, 3, 5].map((d) => (
          <button
            key={String(d)}
            className={duration === d ? 'on' : ''}
            onClick={() => setDuration(d)}
          >
            {d === undefined ? 'Auto' : `${d} s`}
          </button>
        ))}
      </div>
      <div className="actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="row">
          <button
            className="btn danger"
            onClick={() => {
              apply((s) => removeStep(s, step.id));
              setStep(stepIndex - 1);
              onClose();
            }}
          >
            Supprimer
          </button>
          <button
            className="btn"
            onClick={() => {
              let id = '';
              apply((s) => {
                const r = duplicateStep(s, step.id);
                id = r.id;
                return r.scenario;
              });
              if (id) setStep(stepIndex + 1);
              onClose();
            }}
          >
            Dupliquer
          </button>
          <button className="btn" onClick={onEditDecision}>
            <Icon name="quiz" size={18} />
            {step.decision ? 'Modifier la question' : 'Question quiz'}
          </button>
        </div>
        <button className="btn primary" onClick={save}>
          OK
        </button>
      </div>
    </Sheet>
  );
}

/** Création d'une question de quiz sur une étape : la lecture s'arrête ici et l'enfant choisit. */
export function DecisionSheet({ stepIndex, onClose }: { stepIndex: number; onClose(): void }) {
  const { doc, apply } = useEditor();
  const step = doc.steps[stepIndex];
  const existing = step?.decision;
  const [prompt, setPrompt] = useState(existing?.prompt ?? 'Qu’est-ce que tu fais ?');
  const [options, setOptions] = useState<DecisionOption[]>(
    existing?.options.map((o) => ({ ...o })) ?? [
      { id: createId('o'), icon: 'arrow-right', label: 'À droite', correct: false },
      { id: createId('o'), icon: 'arrow-left', label: 'À gauche', correct: false },
      { id: createId('o'), icon: 'arrow-up', label: 'Tout droit', correct: true },
    ],
  );
  const [feedback, setFeedback] = useState(
    existing?.options.find((o) => o.correct)?.feedback ?? '',
  );
  if (!step) return null;

  const toggle = (preset: { icon: IconName; label: string }) => {
    const found = options.find((o) => o.label === preset.label);
    if (found) setOptions(options.filter((o) => o !== found));
    else if (options.length < 4)
      setOptions([...options, { id: createId('o'), ...preset, correct: options.length === 0 }]);
  };
  const setCorrect = (id: string) =>
    setOptions(options.map((o) => ({ ...o, correct: o.id === id })));
  const valid = options.length >= 2 && options.some((o) => o.correct);

  const save = () => {
    const decision: Decision = {
      prompt: prompt.trim() || 'Qu’est-ce que tu fais ?',
      options: options.map((o) => ({
        ...o,
        feedback: o.correct ? feedback.trim() || undefined : o.feedback,
      })),
    };
    apply((s) => setDecision(s, step.id, decision));
    onClose();
  };

  return (
    <Sheet title="Question de quiz" onClose={onClose}>
      <p style={{ margin: '0 0 6px', fontSize: 14, color: '#6a7b93' }}>
        La lecture s’arrête au début de l’étape {stepIndex + 1} et pose la question. La bonne
        réponse joue la suite de la stratégie.
      </p>
      <label htmlFor="dq">Question</label>
      <input id="dq" type="text" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <label>Choix proposés (2 à 4) — touche l’étoile pour la bonne réponse</label>
      <div className="row">
        {DECISION_PRESETS.map((p) => {
          const sel = options.find((o) => o.label === p.label);
          return (
            <button key={p.label} className={`btn ${sel ? 'dark' : ''}`} onClick={() => toggle(p)}>
              <Icon name={p.icon} size={18} /> {p.label}
            </button>
          );
        })}
      </div>
      <h3>Bonne réponse</h3>
      <div className="row">
        {options.map((o) => (
          <button
            key={o.id}
            className={`btn ${o.correct ? 'primary' : ''}`}
            onClick={() => setCorrect(o.id)}
          >
            <Icon name="star" size={18} filled={o.correct} /> <OptionIcon icon={o.icon} /> {o.label}
          </button>
        ))}
      </div>
      <label htmlFor="dfb">Explication (après la bonne réponse)</label>
      <input
        id="dfb"
        type="text"
        value={feedback}
        placeholder="Ex. : Bravo, tu as esquivé avant sa crosse !"
        onChange={(e) => setFeedback(e.target.value)}
      />
      <div className="actions">
        {existing && (
          <button
            className="btn danger"
            onClick={() => {
              apply((s) => setDecision(s, step.id, null));
              onClose();
            }}
          >
            Retirer
          </button>
        )}
        <button className="btn" onClick={onClose}>
          Annuler
        </button>
        <button className="btn primary" disabled={!valid} onClick={save}>
          Enregistrer
        </button>
      </div>
    </Sheet>
  );
}

export function RenameSheet({ doc, onClose }: { doc: Scenario; onClose(): void }) {
  const apply = useEditor((s) => s.apply);
  const [title, setTitle] = useState(doc.title);
  const save = () => {
    if (title.trim() && title.trim() !== doc.title) apply((s) => renameScenario(s, title.trim()));
    onClose();
  };
  return (
    <Sheet title="Nom de la stratégie" onClose={save}>
      <input
        type="text"
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
      <div className="actions">
        <button className="btn primary" onClick={save}>
          OK
        </button>
      </div>
    </Sheet>
  );
}

/** Première sauvegarde : on donne un nom à la stratégie. */
export function SaveSheet({ onClose }: { onClose(): void }) {
  const { doc, save } = useEditor();
  const isDefault = doc.title === 'Mon ardoise' || doc.title === 'Nouvelle stratégie';
  const [title, setTitle] = useState(isDefault ? '' : doc.title);
  const submit = () => {
    if (!title.trim()) return;
    save(title);
    toast('Enregistré dans « Mes stratégies »');
    onClose();
  };
  return (
    <Sheet title="Enregistrer la stratégie" onClose={onClose}>
      <label htmlFor="save-title">Nom</label>
      <input
        id="save-title"
        type="text"
        autoFocus
        value={title}
        placeholder="Ex. : Sortie de zone par la bande"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
      />
      <div className="actions">
        <button className="btn" onClick={onClose}>
          Annuler
        </button>
        <button className="btn primary" disabled={!title.trim()} onClick={submit}>
          Enregistrer
        </button>
      </div>
    </Sheet>
  );
}

export function SettingsSheet({ onClose }: { onClose(): void }) {
  const { prefs, setPrefs, doc, apply } = useEditor();
  const seg = <K extends keyof Prefs>(key: K, values: [Prefs[K], string][]) => (
    <div className="seg">
      {values.map(([v, label]) => (
        <button
          key={String(v)}
          className={prefs[key] === v ? 'on' : ''}
          onClick={() => setPrefs({ [key]: v } as Partial<Prefs>)}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <Sheet title="Affichage" onClose={onClose}>
      <label>Portée de crosse</label>
      {seg('reach', [
        ['opponents', 'Adversaires'],
        ['all', 'Tous'],
        ['none', 'Cachée'],
      ])}
      <label>Zone affichée</label>
      {seg('view', [
        ['full', 'Toute la glace'],
        ['attack', 'Zone d’attaque'],
        ['defense', 'Notre zone'],
      ])}
      <label>Conduite de palet par défaut</label>
      {seg('carryStyle', [
        ['small', CARRY_STYLE_LABELS.small],
        ['wide', CARRY_STYLE_LABELS.wide],
        ['carry', CARRY_STYLE_LABELS.carry],
        ['protect', CARRY_STYLE_LABELS.protect],
      ])}
      <label>Flèches de trajectoire en édition</label>
      {seg('notation', [
        [true, 'Affichées'],
        [false, 'Masquées'],
      ])}
      <label>Terrain</label>
      <div className="seg">
        {listSurfaces().map((s) => (
          <button
            key={s.id}
            className={doc.surface === s.id ? 'on' : ''}
            onClick={() => apply((d) => setSurface(d, s.id))}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="btn primary" onClick={onClose}>
          OK
        </button>
      </div>
    </Sheet>
  );
}
