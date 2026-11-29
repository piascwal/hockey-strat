import { describe, expect, it } from 'vitest';
import { compileScenario } from '@hockey-strat/engine';
import { quizDefender } from '../../content/quizzes';
import { questionsOf, scenarioAfterChoice, starsFor } from './quizModel';

describe('quiz', () => {
  const [q] = questionsOf(quizDefender);

  it('trouve la question et sa position', () => {
    expect(q!.stepIndex).toBe(1);
  });

  it('une mauvaise réponse joue sa conséquence (palet perdu)', () => {
    const wrong = q!.decision.options.find((o) => !o.correct)!;
    const tl = compileScenario(scenarioAfterChoice(q!, wrong));
    expect(tl.frameAt(tl.duration).puck?.carrierId).toBe('d1');
  });

  it('la bonne réponse joue la suite normale (but)', () => {
    const right = q!.decision.options.find((o) => o.correct)!;
    const tl = compileScenario(scenarioAfterChoice(q!, right));
    expect(tl.events.some((e) => e.type === 'goal')).toBe(true);
  });

  it('étoiles', () => {
    expect(starsFor(6, 6)).toBe(3);
    expect(starsFor(4, 6)).toBe(2);
    expect(starsFor(1, 6)).toBe(1);
  });
});
