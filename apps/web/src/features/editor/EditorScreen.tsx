import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CARRY_STYLE_LABELS,
  compileScenario,
  insertStep,
  type CarryStyle,
} from '@hockey-strat/engine';
import { Board, type BoardHandle } from '../board/Board';
import { FrameLayer, Puck } from '../board/FrameLayer';
import { PEN_COLORS } from '../board/colors';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { toast } from '../../shared/ui/Toast';
import { PlaybackBar } from '../playback/PlaybackBar';
import { usePlayback } from '../playback/usePlayback';
import { GoalBurst } from '../playback/GoalBurst';
import { ActionBar } from './ActionBar';
import { editFrame } from './interactions';
import { buildMenu } from './menus';
import { DrawingLayer, MarkersLayer } from './overlays/DrawingLayer';
import { PathOverlay } from './overlays/PathOverlay';
import { RadialMenu, type RadialItem } from './RadialMenu';
import { DecisionSheet, SaveSheet, SettingsSheet, StepSheet } from './sheets';
import { useEditor } from './store';
import { useEditorGestures, type LongPressInfo } from './useEditorGestures';
import { ViewSwitch, useViewMode } from '../play3d/viewMode';

// Vue 3D de la lecture, chargée à la demande (three.js n'alourdit pas l'éditeur).
const View3D = lazy(() => import('../play3d/View3D'));

type SheetKind = 'step' | 'decision' | 'settings' | 'save' | null;

const STYLE_ICONS: Record<CarryStyle, IconName> = {
  small: 'wave-small',
  wide: 'wave-wide',
  carry: 'carry',
  protect: 'shield',
};
const STYLE_ORDER: CarryStyle[] = ['small', 'wide', 'carry', 'protect'];

/** Plein écran du navigateur quand il est disponible (Android, ordinateur). */
function setFullscreen(on: boolean) {
  try {
    if (on && !document.fullscreenElement)
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    if (!on && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
  } catch {
    /* non supporté (iPhone) : le mode patinoire seule fonctionne quand même */
  }
}

export function EditorScreen({ onOpenMenu }: { onOpenMenu(): void }) {
  const { doc, stepIndex, mode, tool, prefs, selection, past, future, dirty, savedId } =
    useEditor();
  const { setStep, setMode, setTool, setPrefs, undo, redo, apply } = useEditor.getState();
  const board = useRef<BoardHandle>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: RadialItem[] } | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [immersive, setImmersive] = useState(false);
  // Lecture : vue de dessus, ou 3D derrière / dans les yeux du joueur (l'édition reste de dessus).
  const [viewMode, setViewMode] = useViewMode();

  const timeline = useMemo(() => compileScenario(doc), [doc]);
  const { state: pbState, playback } = usePlayback(timeline, {
    speed: prefs.speed,
    stepByStep: prefs.stepByStep,
  });
  const editTimeFrame = useMemo(() => editFrame(timeline, stepIndex), [timeline, stepIndex]);

  const onLongPress = useCallback(
    (info: LongPressInfo) => {
      const items = buildMenu({
        target: info.target,
        world: info.world,
        timeline,
        openStepSheet: () => setSheet('step'),
        openDecision: () => setSheet('decision'),
      });
      if (items.length) setMenu({ x: info.clientX, y: info.clientY, items });
    },
    [timeline],
  );

  const { live, handlers } = useEditorGestures({
    board,
    timeline,
    frame: editTimeFrame,
    onLongPress,
    onTapEmpty: () => undefined,
  });

  // Aperçu en direct pendant un glisser.
  const shownTimeline = useMemo(
    () => (live.preview ? compileScenario(live.preview) : timeline),
    [live.preview, timeline],
  );
  const playing = mode === 'play';
  const frame = playing
    ? timeline.frameAt(pbState.time)
    : live.preview
      ? editFrame(shownTimeline, stepIndex)
      : editTimeFrame;
  const shownStepIndex = playing ? frame.stepIndex : stepIndex;
  const shownStep = shownStepIndex >= 0 ? doc.steps[shownStepIndex] : undefined;

  useEffect(() => {
    if (mode !== 'play') playback.pause();
    // Ouverture directe en lecture (bibliothèque, conseils) : on lance la vidéo.
    else if (!playback.state.playing && playback.state.time === 0) playback.play();
  }, [mode, playback, doc.id]);

  useEffect(() => {
    const onFs = () => !document.fullscreenElement && setImmersive(false);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleImmersive = (on: boolean) => {
    setImmersive(on);
    setMenu(null);
    setFullscreen(on);
  };

  const startPlay = () => {
    if (doc.steps.length === 0) {
      toast('Ajoute une étape (bouton +) pour animer la stratégie');
      return;
    }
    setMode('play');
    playback.seek(stepIndex > 0 ? timeline.stepStartTime(stepIndex) : 0);
    playback.play();
  };

  const addStep = () => {
    let id = '';
    apply((s) => {
      const r = insertStep(s, stepIndex, { title: `Étape ${stepIndex + 2}` });
      id = r.id;
      return r.scenario;
    });
    if (id) setStep(stepIndex + 1);
  };

  const cycleStyle = () => {
    const next = STYLE_ORDER[(STYLE_ORDER.indexOf(prefs.carryStyle) + 1) % STYLE_ORDER.length]!;
    setPrefs({ carryStyle: next });
    toast(`Prochains trajets avec le palet : ${CARRY_STYLE_LABELS[next].toLowerCase()}`);
  };

  const helpVisible = !playing && !immersive && doc.steps.length === 0 && !prefs.seenHelp;
  const selectedPlayerId = selection?.kind === 'player' ? selection.id : null;

  return (
    <div className="screen">
      {!immersive && (
        <div className="topbar">
          <button className="icon-btn" onClick={onOpenMenu} aria-label="Menu">
            <Icon name="menu" />
          </button>
          <div style={{ flex: 1 }} />
          {!playing && (
            <>
              <button
                className={`icon-btn ${tool !== 'move' ? 'active' : ''}`}
                onClick={() => setTool(tool === 'move' ? 'pen' : 'move')}
                aria-label="Stylo"
              >
                <Icon name="pen" />
              </button>
              <button
                className="icon-btn"
                onClick={undo}
                disabled={!past.length}
                aria-label="Annuler"
              >
                <Icon name="undo" />
              </button>
              <button
                className="icon-btn"
                onClick={redo}
                disabled={!future.length}
                aria-label="Refaire"
              >
                <Icon name="redo" />
              </button>
            </>
          )}
          <button
            className="icon-btn save-btn"
            onClick={() => setSheet('save')}
            aria-label={dirty ? 'Enregistrer (modifications non enregistrées)' : 'Enregistrer'}
            title={savedId ? `Enregistrer « ${doc.title} »` : 'Enregistrer dans Mes stratégies'}
          >
            <Icon name="save" />
            {dirty && <span className="dirty-dot" />}
          </button>
          <button className="icon-btn" onClick={() => setSheet('settings')} aria-label="Affichage">
            <Icon name="settings" />
          </button>
          <button
            className="icon-btn"
            onClick={() => toggleImmersive(true)}
            aria-label="Patinoire seule"
          >
            <Icon name="immersive" />
          </button>
        </div>
      )}

      <div className="board-wrap">
        {!immersive && (
          <Caption
            playing={playing}
            stepIndex={shownStepIndex}
            title={shownStep?.title}
            note={shownStep?.note}
            hasDecision={!!shownStep?.decision}
            onEdit={() => !playing && stepIndex >= 0 && setSheet('step')}
          />
        )}
        {playing && viewMode !== 'top' ? (
          <div className="board-3d">
            <Suspense fallback={<div className="board-3d-loading">Chargement de la 3D…</div>}>
              <View3D
                timeline={timeline}
                frame={frame}
                mode={viewMode}
                reach={prefs.reach}
                markers={doc.markers}
                onTap={() => playback.toggle()}
                onOpenTop={() => setViewMode('top')}
              />
            </Suspense>
          </div>
        ) : (
          <Board
            ref={board}
            surface={timeline.surface}
            view={prefs.view}
            {...(playing ? { onTap: () => playback.toggle(), panWithOneFinger: true } : handlers)}
          >
            <MarkersLayer markers={(live.preview ?? doc).markers} />
            <DrawingLayer
              drawings={doc.drawings}
              stepId={shownStep?.id ?? null}
              live={
                live.stroke
                  ? { points: live.stroke, color: prefs.penColor, arrow: prefs.penArrow }
                  : null
              }
            />
            {!playing && prefs.notation && stepIndex >= 0 && (
              <PathOverlay
                timeline={shownTimeline}
                stepIndex={stepIndex}
                endFrame={frame}
                selection={selection}
              />
            )}
            <FrameLayer
              roster={shownTimeline.roster}
              frame={frame}
              reach={prefs.reach}
              selectedId={playing ? null : selectedPlayerId}
            />
            {live.puckAt && <Puck pos={live.puckAt} />}
          </Board>
        )}
        {playing && <ViewSwitch mode={viewMode} onChange={setViewMode} className="floating-view" />}

        {playing && <GoalBurst events={timeline.events} time={pbState.time} />}

        {!immersive && !playing && tool !== 'move' && (
          <div className="floating bottom-left">
            {PEN_COLORS.map((c) => (
              <button
                key={c}
                className={`swatch ${prefs.penColor === c && tool === 'pen' ? 'selected' : ''}`}
                style={{ background: c }}
                onClick={() => {
                  setPrefs({ penColor: c });
                  setTool('pen');
                }}
                aria-label={`Couleur ${c}`}
              />
            ))}
            <button
              className={`chip-btn ${prefs.penArrow ? 'active' : ''}`}
              onClick={() => setPrefs({ penArrow: !prefs.penArrow })}
              aria-label="Flèche au bout du trait"
            >
              <Icon name="arrow-right" size={22} />
            </button>
            <button
              className={`chip-btn ${tool === 'eraser' ? 'active' : ''}`}
              onClick={() => setTool(tool === 'eraser' ? 'pen' : 'eraser')}
              aria-label="Gomme"
            >
              <Icon name="eraser" size={22} />
            </button>
            <button
              className="chip-btn active"
              onClick={() => setTool('move')}
              aria-label="Terminer le dessin"
            >
              <Icon name="check" size={22} />
            </button>
          </div>
        )}

        {!immersive && !playing && tool === 'move' && stepIndex >= 0 && selection && (
          <ActionBar selection={selection} timeline={timeline} stepIndex={stepIndex} />
        )}

        {!immersive && !playing && tool === 'move' && stepIndex >= 0 && !selection && (
          <div className="floating bottom-left">
            <button
              className="chip-btn"
              onClick={cycleStyle}
              title="Conduite de palet des prochains trajets"
            >
              <Icon name={STYLE_ICONS[prefs.carryStyle]} size={22} />
              {CARRY_STYLE_LABELS[prefs.carryStyle]}
            </button>
          </div>
        )}

        {immersive && (
          <div className="floating bottom-right immersive-controls">
            {playing ? (
              <button
                className="chip-btn"
                onClick={() => playback.toggle()}
                aria-label={pbState.playing ? 'Pause' : 'Lecture'}
              >
                <Icon name={pbState.playing ? 'pause' : 'play'} size={22} />
              </button>
            ) : (
              doc.steps.length > 0 && (
                <button className="chip-btn" onClick={startPlay} aria-label="Lecture">
                  <Icon name="play" size={22} />
                </button>
              )
            )}
            <button
              className="chip-btn"
              onClick={() => toggleImmersive(false)}
              aria-label="Revenir au menu et à l’édition"
            >
              <Icon name="exit-immersive" size={22} />
            </button>
          </div>
        )}

        {helpVisible && (
          <div className="help-overlay">
            <div className="help-card" style={{ pointerEvents: 'auto' }}>
              <b>Comment ça marche ?</b>
              <ul className="help-list">
                <li>
                  <Icon name="ally" size={20} /> <b>Glisse</b> un joueur pour le placer
                </li>
                <li>
                  <Icon name="stop" size={20} /> <b>Appui long</b> : outils, joueurs, stylo…
                </li>
                <li>
                  <Icon name="plus" size={20} /> Ajoute une <b>étape</b>, puis glisse les joueurs
                </li>
                <li>
                  <Icon name="puck" size={20} /> Glisse le <b>palet</b> sur un joueur ou dans la
                  cage
                </li>
                <li>
                  <Icon name="zoom" size={20} /> <b>Deux doigts</b> pour zoomer
                </li>
              </ul>
              <div style={{ textAlign: 'right', marginTop: 8 }}>
                <button className="btn primary" onClick={() => setPrefs({ seenHelp: true })}>
                  Compris
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {!immersive &&
        (playing ? (
          <PlaybackBar
            state={pbState}
            playback={playback}
            stops={timeline.stops}
            speed={prefs.speed}
            onSpeed={(speed) => setPrefs({ speed })}
            stepByStep={prefs.stepByStep}
            onStepByStep={(stepByStep) => setPrefs({ stepByStep })}
            onClose={() => {
              setMode('edit');
              setStep(Math.max(-1, frame.stepIndex));
            }}
          />
        ) : (
          <div className="stepbar">
            <div className="steps-scroll">
              <button
                className={`step-chip ${stepIndex === -1 ? 'selected' : ''}`}
                onClick={() => setStep(-1)}
              >
                Départ
              </button>
              {doc.steps.map((s, i) => (
                <button
                  key={s.id}
                  className={`step-chip ${stepIndex === i ? 'selected' : ''}`}
                  onClick={() => (stepIndex === i ? setSheet('step') : setStep(i))}
                  title={s.title}
                >
                  {i + 1}
                  {s.decision && (
                    <span className="badge">
                      <Icon name="quiz" size={14} />
                    </span>
                  )}
                </button>
              ))}
              <button
                className="step-chip add"
                onClick={() => {
                  addStep();
                  if (!prefs.seenHelp) setPrefs({ seenHelp: true });
                }}
                aria-label="Ajouter une étape"
              >
                <Icon name="plus" size={22} />
              </button>
            </div>
            <button className="play-btn" onClick={startPlay} aria-label="Lecture">
              <Icon name="play" />
            </button>
          </div>
        ))}

      {menu && (
        <RadialMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />
      )}
      {sheet === 'step' && stepIndex >= 0 && (
        <StepSheet
          stepIndex={stepIndex}
          onClose={() => setSheet(null)}
          onEditDecision={() => setSheet('decision')}
        />
      )}
      {sheet === 'decision' && stepIndex >= 0 && (
        <DecisionSheet stepIndex={stepIndex} onClose={() => setSheet(null)} />
      )}
      {sheet === 'save' && <SaveSheet onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

function Caption({
  playing,
  stepIndex,
  title,
  note,
  hasDecision,
  onEdit,
}: {
  playing: boolean;
  stepIndex: number;
  title?: string;
  note?: string;
  hasDecision: boolean;
  onEdit(): void;
}) {
  if (stepIndex < 0) {
    if (playing) return null;
    return (
      <div className="caption" style={{ pointerEvents: 'none' }}>
        <div className="cap-title">Départ</div>
        <div className="cap-hint">Place les joueurs · appui long = outils</div>
      </div>
    );
  }
  if (playing && !title && !note) return null;
  return (
    <button
      className={`caption ${playing ? '' : 'editable'}`}
      onClick={onEdit}
      style={playing ? { pointerEvents: 'none' } : undefined}
    >
      <div className="cap-title">
        {stepIndex + 1}. {title || 'Étape sans titre'}{' '}
        {hasDecision && !playing && <Icon name="quiz" size={16} />}
      </div>
      {note ? (
        <div className="cap-note">{note}</div>
      ) : (
        !playing && <div className="cap-hint">Touche pour écrire la consigne</div>
      )}
    </button>
  );
}
