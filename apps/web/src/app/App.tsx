import { useState } from 'react';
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

type Route =
  | { name: 'board' }
  | { name: 'library' }
  | { name: 'quiz'; scenario?: Scenario }
  | { name: 'learn' }
  | { name: 'sim' }
  | { name: 'play' }
  | { name: 'prematch' };

/** Navigation volontairement simple (pas de routeur) : quelques écrans plein écran. */
export function App() {
  const [route, setRoute] = useState<Route>({ name: 'board' });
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
      {menuOpen && <MainMenu onClose={() => setMenuOpen(false)} go={(r) => setRoute(r)} />}
      <DiscardGuardHost />
      <ToastHost />
    </>
  );
}

function MainMenu({ onClose, go }: { onClose(): void; go(r: Route): void }) {
  const { doc, load } = useEditor.getState();
  const entry = (icon: IconName, label: string, hint: string, action: () => void) => (
    <button
      onClick={() => {
        onClose();
        action();
      }}
    >
      <span className="emo">
        <Icon name={icon} />
      </span>
      <span>
        {label}
        <small>{hint}</small>
      </span>
    </button>
  );
  return (
    <Sheet title="Ardoise Hockey" onClose={onClose}>
      <div className="menu-list">
        {entry('new', 'Nouvelle ardoise', 'Joueurs déjà en place, prêts à bouger', () =>
          confirmDiscard(() => load(createStarterScenario())),
        )}
        {entry('trophy', 'Jouer l’action', 'Une action de bout en bout : à toi de choisir', () =>
          go({ name: 'play' }),
        )}
        {entry('star', 'Avant le match', 'Les consignes à se répéter, niveau 0, 1 et 2', () =>
          go({ name: 'prematch' }),
        )}
        {entry('library', 'Stratégies', 'Mes stratégies enregistrées et exemples', () =>
          go({ name: 'library' }),
        )}
        {entry('quiz', 'Quiz', 'Qu’est-ce que tu fais dans cette situation ?', () =>
          go({ name: 'quiz' }),
        )}
        {entry('tips', 'Conseils du coach', 'Les principes clés pour les 8-10 ans', () =>
          go({ name: 'learn' }),
        )}
        {entry('share', 'Partager cette stratégie', 'Fichier à envoyer à un autre appareil', () =>
          exportScenario(doc),
        )}
        {entry('import', 'Importer', 'Ouvrir un fichier de stratégie', async () => {
          const list = await importScenarioFile();
          list.forEach((s) => repository.save(s));
          const first = list[0];
          if (first) confirmDiscard(() => load(first));
          toast(list.length ? `${list.length} stratégie(s) importée(s)` : 'Aucun fichier valide');
        })}
        {entry('sim', 'Simulation de match', 'Démo du moteur : match simulé en accéléré', () =>
          go({ name: 'sim' }),
        )}
      </div>
    </Sheet>
  );
}
