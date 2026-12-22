import { useState } from 'react';
import type { Scenario } from '@hockey-strat/engine';
import { EditorScreen } from '../features/editor/EditorScreen';
import { useEditor } from '../features/editor/store';
import { createStarterScenario } from '../features/editor/starter';
import { exportScenario, importScenarioFile } from '../features/library/io';
import { LibraryScreen } from '../features/library/LibraryScreen';
import { repository } from '../features/library/storage';
import { HomeScreen } from '../features/home/HomeScreen';
import { LearnScreen } from '../features/learn/LearnScreen';
import { QuizScreen } from '../features/quiz/QuizScreen';
import { PlayScreen } from '../features/play/PlayScreen';
import { PrematchScreen } from '../features/prematch/PrematchScreen';
import { SimMatchScreen } from '../features/simmatch/SimMatchScreen';
import { SimScreen } from '../features/sim/SimScreen';
import { Sheet } from '../shared/ui/Sheet';
import { Icon, type IconName } from '../shared/ui/Icon';
import { ToastHost, toast } from '../shared/ui/Toast';
import { DiscardGuardHost, confirmDiscard } from '../features/editor/guard';
import { saveViewMode } from '../features/play3d/viewMode';

type Route =
  | { name: 'home' }
  | { name: 'board' }
  | { name: 'library' }
  | { name: 'quiz'; scenario?: Scenario }
  | { name: 'learn' }
  | { name: 'sim' }
  | { name: 'simmatch' }
  | { name: 'play' }
  | { name: 'prematch' };

/** Navigation volontairement simple (pas de routeur) : l'accueil, puis des écrans plein écran. */
export function App() {
  const [route, setRoute] = useState<Route>(() => {
    // Ancien lien de l'essai 3D : on ouvre « Jouer l'action » en vue 3D.
    if (location.hash !== '#vue-3d') return { name: 'home' };
    saveViewMode('behind');
    return { name: 'play' };
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const toHome = () => setRoute({ name: 'home' });
  const toBoard = () => setRoute({ name: 'board' });

  return (
    <>
      {route.name === 'board' && <EditorScreen onOpenMenu={toHome} />}
      {route.name === 'home' && (
        <HomeScreen
          go={{
            play: () => setRoute({ name: 'play' }),
            prematch: () => setRoute({ name: 'prematch' }),
            board: toBoard,
            match: () => setRoute({ name: 'simmatch' }),
            library: () => setRoute({ name: 'library' }),
            more: () => setMenuOpen(true),
          }}
        />
      )}
      {route.name === 'library' && (
        <LibraryScreen
          onBack={toHome}
          onOpen={toBoard}
          onQuiz={(scenario) => setRoute({ name: 'quiz', scenario })}
        />
      )}
      {route.name === 'quiz' && (
        <QuizScreen
          initial={route.scenario}
          onBack={() => setRoute(route.scenario ? { name: 'library' } : { name: 'home' })}
        />
      )}
      {route.name === 'learn' && <LearnScreen onBack={toHome} onOpen={toBoard} />}
      {route.name === 'sim' && <SimScreen onBack={toHome} />}
      {route.name === 'simmatch' && <SimMatchScreen onBack={toHome} />}
      {route.name === 'play' && <PlayScreen onBack={toHome} />}
      {route.name === 'prematch' && <PrematchScreen onBack={toHome} />}
      {menuOpen && <MoreSheet onClose={() => setMenuOpen(false)} go={(r) => setRoute(r)} />}
      <DiscardGuardHost />
      <ToastHost />
    </>
  );
}

/** Ce qui sert moins souvent, surtout au coach. */
function MoreSheet({ onClose, go }: { onClose(): void; go(r: Route): void }) {
  const { doc, load } = useEditor.getState();
  const entry = (icon: IconName, label: string, action: () => void) => (
    <button
      onClick={() => {
        onClose();
        action();
      }}
    >
      <Icon name={icon} size={24} />
      {label}
    </button>
  );
  return (
    <Sheet title="Plus" onClose={onClose}>
      <div className="menu-list">
        {entry('new', 'Nouvelle ardoise', () =>
          confirmDiscard(() => {
            load(createStarterScenario());
            go({ name: 'board' });
          }),
        )}
        {entry('tips', 'Conseils du coach', () => go({ name: 'learn' }))}
        {entry('share', 'Partager mon ardoise', () => exportScenario(doc))}
        {entry('import', 'Ouvrir un fichier reçu', async () => {
          const list = await importScenarioFile();
          list.forEach((s) => repository.save(s));
          const first = list[0];
          if (first)
            confirmDiscard(() => {
              load(first);
              go({ name: 'board' });
            });
          toast(list.length ? `${list.length} stratégie(s) importée(s)` : 'Aucun fichier valide');
        })}
        {entry('sim', 'Match automatique (démo)', () => go({ name: 'sim' }))}
      </div>
    </Sheet>
  );
}
