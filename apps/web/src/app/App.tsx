import { Suspense, lazy, useState } from 'react';
import type { Scenario } from '@hockey-strat/engine';
import { EditorScreen } from '../features/editor/EditorScreen';
import { useEditor } from '../features/editor/store';
import { createStarterScenario } from '../features/editor/starter';
import { exportScenario, importScenarioFile } from '../features/library/io';
import { LibraryScreen } from '../features/library/LibraryScreen';
import { repository } from '../features/library/storage';
import { LearnScreen } from '../features/learn/LearnScreen';
import { QuizScreen } from '../features/quiz/QuizScreen';
import { PlayScreen } from '../features/play/PlayScreen';
import { PrematchScreen } from '../features/prematch/PrematchScreen';
import { SimScreen } from '../features/sim/SimScreen';
import { Sheet } from '../shared/ui/Sheet';
import { Icon, type IconName } from '../shared/ui/Icon';
import { ToastHost, toast } from '../shared/ui/Toast';
import { DiscardGuardHost, confirmDiscard } from '../features/editor/guard';

// Prototype « vue joueur » en 3D : chargé à la demande (three.js n'alourdit pas le reste de l'app).
const Play3DScreen = lazy(() => import('../features/play3d/Play3DScreen'));

type Route =
  | { name: 'board' }
  | { name: 'library' }
  | { name: 'quiz'; scenario?: Scenario }
  | { name: 'learn' }
  | { name: 'sim' }
  | { name: 'play' }
  | { name: 'prematch' }
  | { name: 'play3d' };

/** Navigation volontairement simple (pas de routeur) : quelques écrans plein écran. */
export function App() {
  const [route, setRoute] = useState<Route>(() =>
    location.hash === '#vue-3d' || import.meta.env.VITE_START_3D === '1'
      ? { name: 'play3d' }
      : { name: 'board' },
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const toBoard = () => setRoute({ name: 'board' });

  return (
    <>
      {route.name === 'board' && <EditorScreen onOpenMenu={() => setMenuOpen(true)} />}
      {route.name === 'library' && (
        <LibraryScreen
          onBack={toBoard}
          onOpen={toBoard}
          onQuiz={(scenario) => setRoute({ name: 'quiz', scenario })}
        />
      )}
      {route.name === 'quiz' && (
        <QuizScreen
          initial={route.scenario}
          onBack={() => setRoute(route.scenario ? { name: 'library' } : { name: 'board' })}
        />
      )}
      {route.name === 'learn' && <LearnScreen onBack={toBoard} onOpen={toBoard} />}
      {route.name === 'sim' && <SimScreen onBack={toBoard} />}
      {route.name === 'play' && <PlayScreen onBack={toBoard} />}
      {route.name === 'prematch' && <PrematchScreen onBack={toBoard} />}
      {route.name === 'play3d' && (
        <Suspense fallback={<div className="screen" />}>
          <Play3DScreen onBack={toBoard} />
        </Suspense>
      )}
      {menuOpen && <MainMenu onClose={() => setMenuOpen(false)} go={(r) => setRoute(r)} />}
      <DiscardGuardHost />
      <ToastHost />
    </>
  );
}

function MainMenu({ onClose, go }: { onClose(): void; go(r: Route): void }) {
  const { doc, load } = useEditor.getState();
  const [sharing, setSharing] = useState(false);
  const entry = (icon: IconName, label: string, hint: string, action: () => void, big = false) => (
    <button
      className={big ? 'main' : undefined}
      onClick={() => {
        onClose();
        action();
      }}
    >
      <span className="emo">
        <Icon name={icon} size={big ? 30 : 22} />
      </span>
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </button>
  );

  if (sharing) {
    return (
      <Sheet title="Partager ou importer" onClose={onClose}>
        <div className="menu-list">
          {entry('share', 'Partager cette stratégie', 'Fichier à envoyer à un autre appareil', () =>
            exportScenario(doc),
          )}
          {entry('import', 'Importer une stratégie', 'Ouvrir un fichier reçu', async () => {
            const list = await importScenarioFile();
            list.forEach((s) => repository.save(s));
            const first = list[0];
            if (first) confirmDiscard(() => load(first));
            toast(list.length ? `${list.length} stratégie(s) importée(s)` : 'Aucun fichier valide');
          })}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Ardoise Hockey" onClose={onClose}>
      <div className="menu-list">
        {entry(
          'new',
          'Nouvelle ardoise',
          'Joueurs en place, prêts à bouger',
          () => confirmDiscard(() => load(createStarterScenario())),
          true,
        )}
        {entry(
          'trophy',
          'Jouer l’action',
          'À toi de choisir, de bout en bout',
          () => go({ name: 'play' }),
          true,
        )}
        {entry(
          'star',
          'Avant le match',
          'Les consignes, niveaux 0, 1 et 2',
          () => go({ name: 'prematch' }),
          true,
        )}
        {entry('library', 'Mes stratégies', 'Enregistrées et exemples', () =>
          go({ name: 'library' }),
        )}
      </div>
      <div className="menu-more">
        <span className="menu-more-title">Plus</span>
        <button
          onClick={() => {
            onClose();
            go({ name: 'learn' });
          }}
        >
          <Icon name="tips" size={18} /> Conseils du coach
        </button>
        <button onClick={() => setSharing(true)}>
          <Icon name="share" size={18} /> Partager / importer
        </button>
        <button
          onClick={() => {
            onClose();
            go({ name: 'sim' });
          }}
        >
          <Icon name="sim" size={18} /> Simulation (démo)
        </button>
        <button
          onClick={() => {
            onClose();
            go({ name: 'play3d' });
          }}
        >
          <Icon name="eye" size={18} /> Vue joueur 3D (essai)
        </button>
      </div>
    </Sheet>
  );
}
