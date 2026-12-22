import { useState } from 'react';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { ProfileSheet } from '../me/ProfileSheet';
import { useProfile } from '../me/profile';

export interface HomeActions {
  play(): void;
  prematch(): void;
  board(): void;
  match(): void;
  library(): void;
  more(): void;
}

/** L'accueil est le dos du maillot : le nom sur les épaules, le grand numéro, le palet « Jouer ». */
export function HomeScreen({ go }: { go: HomeActions }) {
  const { name, number } = useProfile();
  const [editing, setEditing] = useState(false);
  const strip = (icon: IconName, label: string, action: () => void) => (
    <button className="tape strip" onClick={action}>
      <Icon name={icon} size={28} strokeWidth={2.6} />
      <span>{label}</span>
    </button>
  );
  return (
    <div className="screen home">
      <div className="home-hero">
        <button className="home-me" onClick={() => setEditing(true)} aria-label="Mon ruban">
          <span className="yoke">
            <span className="tape me-name">
              {name || 'Ton nom ?'}
              <Icon name="pen" size={20} strokeWidth={2.8} />
            </span>
          </span>
          <span className={`jersey-number ${number.length > 1 ? 'two' : ''}`}>{number}</span>
        </button>
        <button className="puck home-play" onClick={go.play}>
          <Icon name="play" size={52} />
          <span>Jouer</span>
        </button>
      </div>
      <div className="hem" aria-hidden />
      <nav className="home-strips">
        {strip('bell', 'Avant le match', go.prematch)}
        {strip('pen', 'Mon ardoise', go.board)}
        {strip('net', 'Match', go.match)}
      </nav>
      <div className="home-foot">
        <button onClick={go.library}>
          <Icon name="library" size={20} /> Mes stratégies
        </button>
        <button onClick={go.more}>
          <Icon name="plus" size={20} /> Plus
        </button>
      </div>
      {editing && <ProfileSheet onClose={() => setEditing(false)} />}
    </div>
  );
}
