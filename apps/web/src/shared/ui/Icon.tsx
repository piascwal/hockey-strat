import type { ComponentType, ReactNode, SVGProps } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Ban,
  Bell,
  BookOpen,
  Check,
  ChevronsLeft,
  CircleCheck,
  CircleQuestionMark,
  CircleX,
  Copy,
  CornerUpRight,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus,
  Gamepad2,
  Hand,
  HandGrab,
  Hourglass,
  Lightbulb,
  ListOrdered,
  Magnet,
  Maximize,
  Menu,
  Minimize2,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Settings,
  Share2,
  Shield,
  SkipBack,
  Sparkles,
  StickyNote,
  Timer,
  Trash2,
  Trophy,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
  type LucideProps,
} from 'lucide-react';

/**
 * Jeu d'icônes unique de l'application.
 * - Icônes génériques : Lucide (licence ISC, libre), trait 2 px, coins arrondis.
 * - Icônes hockey (palet, crosse, gardien, plot, dribbles, passe, tir…) : dessinées ici
 *   dans exactement le même style (grille 24 × 24, trait 2 px, extrémités arrondies).
 */

type IconComponent = ComponentType<LucideProps>;

function hockeyIcon(
  children: (p: SVGProps<SVGSVGElement>) => ReactNode,
  displayName: string,
): IconComponent {
  const C = ({ size = 24, color = 'currentColor', strokeWidth = 2, ...rest }: LucideProps) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(rest as SVGProps<SVGSVGElement>)}
    >
      {children(rest as SVGProps<SVGSVGElement>)}
    </svg>
  );
  C.displayName = displayName;
  return C;
}

const Puck = hockeyIcon(
  () => (
    <>
      <ellipse cx="12" cy="10" rx="8" ry="3.5" />
      <path d="M4 10v4c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5v-4" />
    </>
  ),
  'Puck',
);

const Stick = hockeyIcon(() => <path d="M6 3l7.6 14.2c.5.9 1.4 1.3 2.4 1.3H21" />, 'Stick');

const GoalieMask = hockeyIcon(
  () => (
    <>
      <path d="M6 9a6 6 0 0 1 12 0v5c0 3.2-2.7 6-6 7-3.3-1-6-3.8-6-7z" />
      <path d="M9 12.5h6M9.5 16h5M12 11v8" />
    </>
  ),
  'GoalieMask',
);

const Cone = hockeyIcon(
  () => (
    <>
      <path d="M10 4h4l4.5 15h-13z" />
      <path d="M3 20h18M8 13h8" />
    </>
  ),
  'Cone',
);

const Net = hockeyIcon(
  () => (
    <>
      <path d="M4 19V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v11" />
      <path d="M8 5v14M12 5v14M16 5v14M4 10h16M4 15h16" strokeWidth={1.2} />
      <path d="M2 19h20" />
    </>
  ),
  'Net',
);

const WaveSmall = hockeyIcon(
  () => (
    <path d="M3 12c1.1-2.4 2.4-2.4 3.5 0s2.4 2.4 3.5 0 2.4-2.4 3.5 0 2.4 2.4 3.5 0 2.4-2.4 3.5 0" />
  ),
  'WaveSmall',
);

const WaveWide = hockeyIcon(() => <path d="M2 12c2.5-7 7.5-7 10 0s7.5 7 10 0" />, 'WaveWide');

const CarryStraight = hockeyIcon(
  () => (
    <>
      <path d="M3 12h15" />
      <path d="M14 8l4 4-4 4" />
      <circle cx="20.5" cy="12" r="1" fill="currentColor" />
    </>
  ),
  'CarryStraight',
);

const PassArrow = hockeyIcon(
  () => (
    <>
      <path d="M4 20l2.5-2.5M9 15l2.5-2.5M14 10l2.5-2.5" />
      <path d="M13 5h6v6" />
    </>
  ),
  'PassArrow',
);

const ShotArrow = hockeyIcon(
  () => (
    <>
      <path d="M3 17.5L14 6.5M6.5 21L17.5 10" />
      <path d="M12 3h9v9" />
    </>
  ),
  'ShotArrow',
);

/** Pleins et un peu de travers, comme découpés dans du ruban. */
const Play = hockeyIcon(
  () => <path d="M6.5 3.6l14 8-13 8.9z" fill="currentColor" strokeWidth={1.6} />,
  'Play',
);

const Pause = hockeyIcon(
  () => (
    <path d="M6 4.4l4-.4v16l-4.2-.3zM14 4l4 .3-.2 15.7H14z" fill="currentColor" strokeWidth={1} />
  ),
  'Pause',
);

const Back = hockeyIcon(
  () => (
    <path
      d="M12.8 3.6L4.4 12l8.6 8.4M5 12h15.6"
      strokeWidth={3.4}
      strokeLinecap="butt"
      strokeLinejoin="miter"
    />
  ),
  'Back',
);

const Home = hockeyIcon(
  () => (
    <path
      d="M3 11.6L12 3.8l9 7.8M5.6 9.6v10.2h12.8V9.6M12 20v-5.4"
      strokeWidth={2.8}
      strokeLinecap="butt"
      strokeLinejoin="miter"
    />
  ),
  'Home',
);

const Next = hockeyIcon(
  () => (
    <path
      d="M4 4.4l11 7.6-10.8 7.8zM17.4 4l3.4.3-.2 15.6-3.4.1z"
      fill="currentColor"
      strokeWidth={1.2}
    />
  ),
  'Next',
);

/** L'étoile, coupée aux ciseaux. */
const Star = hockeyIcon(
  () => (
    <path
      d="M12.3 1.8l2.7 7 7.4.2-5.8 4.7 2.3 7.4-6.6-4.3-6.2 4.5 2-7.5L2 9.6l7.4-.5z"
      strokeWidth={2}
      strokeLinejoin="miter"
    />
  ),
  'Star',
);

/** Pion de joueur (rond plein) : la couleur reprend celle de l'équipe sur la glace. */
function playerToken(fill: string, displayName: string, edge = '#fff'): IconComponent {
  return hockeyIcon(
    () => (
      <>
        <circle cx="12" cy="12" r="7.5" fill={fill} stroke={edge} strokeWidth={1.5} />
        <path
          d="M20 12l-2.2-2v4z"
          fill={edge === '#fff' ? fill : edge}
          stroke={edge === '#fff' ? fill : edge}
          strokeWidth={1}
        />
      </>
    ),
    displayName,
  );
}

const Me = hockeyIcon(
  () => (
    <>
      <circle cx="12" cy="12" r="9" stroke="var(--tape)" strokeWidth={2.4} />
      <circle cx="12" cy="12" r="6" fill="#101C47" stroke="none" />
    </>
  ),
  'Me',
);

const ICONS = {
  // Interface
  menu: Menu,
  undo: Undo2,
  redo: Redo2,
  pen: Pencil,
  eraser: Eraser,
  check: Check,
  close: X,
  home: Home,
  play: Play,
  pause: Pause,
  prev: SkipBack,
  next: Next,
  settings: Settings,
  steps: ListOrdered,
  back: Back,
  zoom: ZoomIn,
  save: Save,
  'zoom-out': ZoomOut,
  immersive: Maximize,
  'exit-immersive': Minimize2,
  plus: Plus,
  trash: Trash2,
  share: Share2,
  import: Download,
  export: Upload,
  copy: Copy,
  library: BookOpen,
  quiz: CircleQuestionMark,
  tips: Lightbulb,
  sim: Gamepad2,
  new: FilePlus,
  timer: Timer,
  note: StickyNote,
  star: Star,
  ok: CircleCheck,
  ko: CircleX,
  trophy: Trophy,
  // Actions de jeu
  'arrow-up': ArrowUp,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  deke: ArrowUpRight,
  around: CornerUpRight,
  turn: RotateCcw,
  backwards: ChevronsLeft,
  shield: Shield,
  stop: Hand,
  wait: Hourglass,
  steal: HandGrab,
  'free-space': Sparkles,
  magnet: Magnet,
  hide: EyeOff,
  eye: Eye,
  bell: Bell,
  forbidden: Ban,
  // Hockey (maison)
  puck: Puck,
  stick: Stick,
  goalie: GoalieMask,
  cone: Cone,
  net: Net,
  'wave-small': WaveSmall,
  'wave-wide': WaveWide,
  carry: CarryStraight,
  pass: PassArrow,
  shot: ShotArrow,
  ally: playerToken('#101C47', 'Ally'),
  opponent: playerToken('#FFFFFF', 'Opponent', '#1A1B20'),
  me: Me,
} satisfies Record<string, IconComponent>;

export type IconName = keyof typeof ICONS;

export const isIconName = (v: string | undefined): v is IconName => !!v && v in ICONS;

export function Icon({
  name,
  size = 24,
  title,
  strokeWidth,
  filled,
}: {
  name: IconName;
  size?: number;
  title?: string;
  strokeWidth?: number;
  /** Remplit la forme (ex. étoile de la bonne réponse). */
  filled?: boolean;
}) {
  const C = ICONS[name];
  return (
    <C
      size={size}
      strokeWidth={strokeWidth}
      fill={filled ? 'currentColor' : 'none'}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      role={title ? 'img' : undefined}
    />
  );
}

/**
 * Anciennes données (stratégies enregistrées avant le passage aux icônes) :
 * correspondance emoji → icône.
 */
const LEGACY: Record<string, IconName> = {
  '⬆️': 'arrow-up',
  '⬅️': 'arrow-left',
  '➡️': 'arrow-right',
  '↗️': 'deke',
  '↪️': 'around',
  '〰️': 'wave-small',
  '🔄': 'turn',
  '🏒': 'pass',
  '🎯': 'shot',
  '🛡️': 'shield',
  '⏸️': 'wait',
  '✋': 'stop',
  '🌟': 'free-space',
  '🧲': 'magnet',
  '🙈': 'hide',
  '💨': 'arrow-up',
};

export function resolveIcon(value: string | undefined): IconName | null {
  if (isIconName(value)) return value;
  return value ? (LEGACY[value] ?? null) : null;
}

/** Icône à l'intérieur d'un dessin SVG (coordonnées du dessin). */
export function IconSvg({
  name,
  x,
  y,
  size,
  color,
}: {
  name: IconName;
  x: number;
  y: number;
  size: number;
  color?: string;
}) {
  const C = ICONS[name];
  return <C x={x} y={y} size={size} color={color} aria-hidden />;
}
