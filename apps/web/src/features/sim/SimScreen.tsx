import { useMemo, useState } from 'react';
import { getSurface, recordMatch } from '@hockey-strat/engine';
import { Board } from '../board/Board';
import { FrameLayer } from '../board/FrameLayer';
import { GoalBurst } from '../playback/GoalBurst';
import { PlaybackBar } from '../playback/PlaybackBar';
import { usePlayback } from '../playback/usePlayback';
import { Icon } from '../../shared/ui/Icon';

/**
 * Démo du moteur de simulation (base d'un futur jeu de gestion) :
 * un match 3 contre 3 simulé, rejoué en accéléré avec le même rendu que l'ardoise.
 */
export function SimScreen({ onBack }: { onBack(): void }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 10_000));
  const [speed, setSpeed] = useState(2);
  const match = useMemo(() => recordMatch({ duration: 90, seed }), [seed]);
  const { state, playback } = usePlayback(match.source, { speed });
  const frame = match.source.frameAt(state.time);
  const surface = getSurface(match.source.surfaceId);
  const goals = match.source.events.filter((e) => e.type === 'goal' && e.t <= state.time);
  const home = goals.filter((g) => g.team === 'home').length;
  const away = goals.length - home;

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" />
        </button>
        <div className="title">
          Simulation · <span style={{ color: '#7fb2ff' }}>Bleus {home}</span> –{' '}
          <span style={{ color: '#ff8c8c' }}>{away} Rouges</span>
        </div>
        <button className="icon-btn" onClick={() => setSeed(Math.floor(Math.random() * 10_000))}>
          Nouveau match
        </button>
      </div>
      <div className="board-wrap">
        <Board surface={surface} panWithOneFinger>
          <FrameLayer roster={match.source.roster} frame={frame} reach="none" />
        </Board>
        <GoalBurst events={match.source.events} time={state.time} />
      </div>
      <PlaybackBar
        state={state}
        playback={playback}
        stops={[]}
        speed={speed}
        onSpeed={setSpeed}
        speeds={[1, 2, 4, 8]}
        stepByStep={false}
        onStepByStep={() => undefined}
      />
    </div>
  );
}
