import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CARRY_STYLE_LABELS,
  compileScenario,
  insertStep,
  setMove,
  type CarryStyle,
} from '@hockey-strat/engine';
import { Board, type BoardHandle } from '../board/Board';
import { FrameLayer, Puck } from '../board/FrameLayer';
import { PEN_COLORS } from '../board/colors';
import { Icon } from '../../shared/ui/Icon';
import { toast } from '../../shared/ui/Toast';
import { PlaybackBar } from '../playback/PlaybackBar';
import { usePlayback } from '../playback/usePlayback';
import { GoalBurst } from '../playback/GoalBurst';
import { editFrame } from './interactions';
import { buildMenu } from './menus';
import { DrawingLayer, MarkersLayer } from './overlays/DrawingLayer';
import { PathOverlay } from './overlays/PathOverlay';
import { RadialMenu, type RadialItem } from './RadialMenu';
import { DecisionSheet, RenameSheet, SettingsSheet, StepSheet } from './sheets';
import { useEditor } from './store';
import { useEditorGestures, type LongPressInfo } from './useEditorGestures';

type SheetKind = 'step' | 'decision' | 'rename' | 'settings' | null;

const STYLE_ICONS: Record<CarryStyle, string> = { small: '〰️', wide: '🌊', carry: '➖' };
const STYLE_ORDER: CarryStyle[] = ['small', 'wide', 'carry'];

export function EditorScreen({ onOpenMenu }: { onOpenMenu(): void }) {
  const { doc, stepIndex, mode, tool, prefs, selectedId, past, future } = useEditor();
  const { setStep, setMode, setTool, setPrefs, undo, redo, apply } = useEditor.getState();
  const board = useRef<BoardHandle>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: RadialItem[] } | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);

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

  const selectedMove = shownStep && selectedId ? shownStep.moves[selectedId] : undefined;
  const selectedIsCarrier =
    selectedId != null &&
    stepIndex >= 0 &&
    timeline.stateBeforeStep(stepIndex).carrier === selectedId;
  const styleTarget =
    selectedMove && selectedIsCarrier ? (selectedMove.style ?? 'small') : prefs.carryStyle;
  const cycleStyle = () => {
    const next = STYLE_ORDER[(STYLE_ORDER.indexOf(styleTarget) + 1) % STYLE_ORDER.length]!;
    setPrefs({ carryStyle: next });
    if (selectedMove && selectedIsCarrier && shownStep && selectedId) {
      apply((s) => setMove(s, shownStep.id, selectedId, { ...selectedMove, style: next }));
    }
    toast(CARRY_STYLE_LABELS[next]);
  };

  const helpVisible = !playing && doc.steps.length === 0 && !prefs.seenHelp;

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onOpenMenu} aria-label="Menu">
          <Icon name="menu" />
        </button>
        <button className="title" onClick={() => setSheet('rename')}>
          {doc.title}
        </button>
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
          className={`icon-btn ${prefs.view !== 'full' ? 'active' : ''}`}
          onClick={() =>
            setPrefs({
              view: prefs.view === 'full' ? 'attack' : prefs.view === 'attack' ? 'defense' : 'full',
            })
          }
          aria-label="Zoom sur une zone"
          title={
            prefs.view === 'full'
              ? 'Zoom zone d’attaque'
              : prefs.view === 'attack'
                ? 'Zoom notre zone'
                : 'Toute la glace'
          }
        >
          <Icon name="zoom" />
        </button>
        <button className="icon-btn" onClick={() => setSheet('settings')} aria-label="Affichage">
          <Icon name="settings" />
        </button>
      </div>

      <div className="board-wrap">
        <Caption
          playing={playing}
          stepIndex={shownStepIndex}
          title={shownStep?.title}
          note={shownStep?.note}
          hasDecision={!!shownStep?.decision}
          onEdit={() => !playing && stepIndex >= 0 && setSheet('step')}
        />
        <Board
          ref={board}
          surface={timeline.surface}
          view={prefs.view}
          {...(playing ? { onPointerDown: () => playback.toggle() } : handlers)}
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
            <PathOverlay timeline={shownTimeline} stepIndex={stepIndex} endFrame={frame} />
          )}
          <FrameLayer
            roster={shownTimeline.roster}
            frame={frame}
            reach={prefs.reach}
            selectedId={playing ? null : selectedId}
          />
          {live.puckAt && <Puck pos={live.puckAt} />}
        </Board>

        {playing && <GoalBurst events={timeline.events} time={pbState.time} />}

        {!playing && tool !== 'move' && (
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
            >
              ➜
            </button>
            <button
              className={`chip-btn ${tool === 'eraser' ? 'active' : ''}`}
              onClick={() => setTool(tool === 'eraser' ? 'pen' : 'eraser')}
              aria-label="Gomme"
            >
              <Icon name="eraser" />
            </button>
            <button
              className="chip-btn active"
              onClick={() => setTool('move')}
              aria-label="Terminer le dessin"
            >
              <Icon name="check" />
            </button>
          </div>
        )}

        {!playing && tool === 'move' && stepIndex >= 0 && (
          <div className="floating bottom-left">
            <button className="chip-btn" onClick={cycleStyle} title="Conduite de palet">
              <span style={{ fontSize: 20 }}>{STYLE_ICONS[styleTarget]}</span>
              {CARRY_STYLE_LABELS[styleTarget]}
            </button>
          </div>
        )}

        {helpVisible && (
          <div className="help-overlay">
            <div className="help-card" style={{ pointerEvents: 'auto' }}>
              <b>Comment ça marche ?</b>
              <br />
              👆 <b>Glisse</b> un joueur pour le placer
              <br />✋ <b>Appui long</b> n’importe où : outils, ajouter des joueurs, stylo…
              <br />➕ Ajoute une <b>étape</b>, puis glisse les joueurs : leur trajet est dessiné
              <br />⚫ Glisse le <b>palet</b> sur un joueur = passe, dans la cage = tir
              <br />
              ▶️ <b>Lecture</b> pour voir toute la stratégie
              <div style={{ textAlign: 'right', marginTop: 8 }}>
                <button className="btn primary" onClick={() => setPrefs({ seenHelp: true })}>
                  Compris !
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {playing ? (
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
                {s.decision && <span className="badge">❓</span>}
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
              ＋
            </button>
          </div>
          <button className="play-btn" onClick={startPlay} aria-label="Lecture">
            <Icon name="play" />
          </button>
        </div>
      )}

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
      {sheet === 'rename' && <RenameSheet doc={doc} onClose={() => setSheet(null)} />}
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
        {stepIndex + 1}. {title || 'Étape sans titre'} {hasDecision && !playing ? '❓' : ''}
      </div>
      {note ? (
        <div className="cap-note">{note}</div>
      ) : (
        !playing && <div className="cap-hint">Touche pour écrire la consigne</div>
      )}
    </button>
  );
}
