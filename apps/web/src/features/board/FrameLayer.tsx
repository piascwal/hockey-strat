import { memo } from 'react';
import {
  STICK,
  type Frame,
  type PlayerFrame,
  type RosterEntry,
  type Vec2,
} from '@hockey-strat/engine';
import { useBoard } from './BoardContext';
import { STICK_COLOR, TEAM_COLORS } from './colors';

export type ReachDisplay = 'opponents' | 'all' | 'none';

interface FrameLayerProps {
  roster: readonly RosterEntry[];
  frame: Frame;
  reach?: ReachDisplay;
  /** Équipe de référence pour « adversaires » (par défaut : home). */
  perspective?: 'home' | 'away';
  selectedId?: string | null;
  dimmedIds?: ReadonlySet<string>;
}

/** Affiche une image (Frame) : joueurs, crosses, portées de crosse et palet. */
export function FrameLayer({
  roster,
  frame,
  reach = 'opponents',
  perspective = 'home',
  selectedId,
  dimmedIds,
}: FrameLayerProps) {
  const threats = new Set(frame.threats);
  const warnings = new Set(frame.warnings);
  return (
    <g>
      <g pointerEvents="none">
        {reach !== 'none' &&
          roster.map((r) => {
            if (reach === 'opponents' && r.team === perspective) return null;
            const pf = frame.players[r.id];
            if (!pf) return null;
            return (
              <ReachZone
                key={r.id}
                entry={r}
                pos={pf.pos}
                threat={threats.has(r.id)}
                warning={warnings.has(r.id)}
              />
            );
          })}
      </g>
      {roster.map((r) => {
        const pf = frame.players[r.id];
        return pf ? (
          <PlayerToken
            key={r.id}
            entry={r}
            frame={pf}
            selected={selectedId === r.id}
            dimmed={dimmedIds?.has(r.id)}
          />
        ) : null;
      })}
      {frame.puck && <Puck pos={frame.puck.pos} />}
    </g>
  );
}

const ReachZone = memo(function ReachZone({
  entry,
  pos,
  threat,
  warning,
}: {
  entry: RosterEntry;
  pos: Vec2;
  threat: boolean;
  warning: boolean;
}) {
  const c = TEAM_COLORS[entry.team];
  return (
    <g transform={`translate(${pos.x} ${pos.y})`}>
      {/* Zone de feinte : il faut avoir commencé à esquiver avant ce cercle. */}
      <circle
        r={entry.reach + STICK.dekeMargin}
        fill="none"
        stroke={warning ? '#F07A13' : c.line}
        strokeOpacity={warning ? 0.95 : 0.4}
        strokeWidth={warning ? 0.14 : 0.07}
        strokeDasharray="0.35 0.35"
      />
      {/* Portée de crosse. */}
      <circle
        r={entry.reach}
        fill={threat ? 'rgba(200,16,46,0.42)' : c.light}
        stroke={threat ? '#C8102E' : c.line}
        strokeOpacity={threat ? 1 : 0.75}
        strokeWidth={threat ? 0.18 : 0.1}
      />
    </g>
  );
});

export const PlayerToken = memo(function PlayerToken({
  entry,
  frame,
  selected,
  dimmed,
  ghost,
}: {
  entry: Pick<RosterEntry, 'team' | 'role' | 'label' | 'focus'>;
  frame: Pick<PlayerFrame, 'pos' | 'facing' | 'stick'>;
  selected?: boolean;
  dimmed?: boolean;
  ghost?: boolean;
}) {
  const { portrait, tokenScale } = useBoard();
  const c = TEAM_COLORS[entry.team];
  const goalie = entry.role === 'goalie';
  const r = (goalie ? 0.8 : 0.68) * tokenScale;
  const deg = (frame.facing * 180) / Math.PI;
  const { hand, blade } = frame.stick;
  // Palette : petit segment au bout du manche.
  const sx = blade.x - hand.x;
  const sy = blade.y - hand.y;
  const sl = Math.hypot(sx, sy) || 1;
  const fx = Math.cos(frame.facing);
  const fy = Math.sin(frame.facing);
  const side = sx * -fy + sy * fx >= 0 ? 1 : -1;
  const bx = blade.x + (-fy * side * 0.38 + (sx / sl) * 0.05);
  const by = blade.y + (fx * side * 0.38 + (sy / sl) * 0.05);
  const label = entry.label.length > 3 ? entry.label.slice(0, 3) : entry.label;
  return (
    <g opacity={ghost ? 0.3 : dimmed ? 0.45 : 1} pointerEvents="none">
      {!ghost && (
        <g>
          <line
            x1={hand.x}
            y1={hand.y}
            x2={blade.x}
            y2={blade.y}
            stroke={STICK_COLOR}
            strokeWidth={goalie ? 0.18 : 0.13}
            strokeLinecap="round"
          />
          <line
            x1={blade.x}
            y1={blade.y}
            x2={bx}
            y2={by}
            stroke={STICK_COLOR}
            strokeWidth={goalie ? 0.26 : 0.2}
            strokeLinecap="round"
          />
        </g>
      )}
      <g transform={`translate(${frame.pos.x} ${frame.pos.y})`}>
        {selected && (
          <circle
            r={r + 0.55}
            fill="none"
            stroke="#F07A13"
            strokeWidth={0.18}
            strokeDasharray="0.4 0.25"
          />
        )}
        {entry.focus && (
          // « Moi » : un tour de ruban, à la couleur choisie par l'enfant.
          <>
            <circle r={r + 0.46} fill="#0B1027" />
            <circle r={r + 0.38} fill="var(--tape)" />
          </>
        )}
        <g transform={`rotate(${deg})`}>
          {/* « Nez » = orientation du joueur. */}
          <path
            d={`M${r + 0.42 * tokenScale} 0 L${r - 0.05} ${-0.34 * tokenScale} L${r - 0.05} ${0.34 * tokenScale} Z`}
            fill={c.dark}
          />
        </g>
        {goalie ? (
          <rect
            x={-r}
            y={-r}
            width={r * 2}
            height={r * 2}
            rx={0.35}
            fill={c.fill}
            stroke={c.dark}
            strokeWidth={0.16}
          />
        ) : (
          <circle
            r={r}
            fill={c.fill}
            stroke={c.edge}
            strokeWidth={entry.team === 'away' ? 0.2 : 0.12}
          />
        )}
        <text
          transform={portrait ? 'rotate(90)' : undefined}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={(label.length >= 3 ? 0.62 : 0.98) * tokenScale}
          fill={c.ink}
          style={{ fontFamily: 'var(--font-title)' }}
        >
          {label}
        </text>
      </g>
    </g>
  );
});

export function Puck({ pos, ghost }: { pos: Vec2; ghost?: boolean }) {
  const { tokenScale } = useBoard();
  return (
    <g pointerEvents="none" opacity={ghost ? 0.35 : 1}>
      <circle
        cx={pos.x}
        cy={pos.y}
        r={0.34 * Math.sqrt(tokenScale)}
        fill="#0B1027"
        stroke="#fff"
        strokeWidth={0.07}
      />
    </g>
  );
}
