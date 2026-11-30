import { describe, expect, it } from 'vitest';
import { renameScenario } from '@hockey-strat/engine';
import { EXAMPLES } from '../../content';
import { repository } from '../library/storage';
import { createStarterScenario } from './starter';
import { useEditor } from './store';

describe('enregistrement explicite de l’ardoise', () => {
  it('rien n’est enregistré sans le demander, puis on écrase la même stratégie', () => {
    const st = useEditor.getState();
    st.load(createStarterScenario());
    const before = repository.list().length;
    useEditor.getState().apply((s) => renameScenario(s, 'Essai'));
    expect(useEditor.getState().dirty).toBe(true);
    expect(repository.list().length).toBe(before);

    const saved = useEditor.getState().save('Ma sortie de zone');
    expect(useEditor.getState().dirty).toBe(false);
    expect(useEditor.getState().savedId).toBe(saved.id);
    expect(repository.get(saved.id)?.title).toBe('Ma sortie de zone');

    useEditor.getState().apply((s) => renameScenario(s, 'Ma sortie de zone v2'));
    useEditor.getState().save();
    expect(repository.list().length).toBe(before + 1);
    expect(repository.get(saved.id)?.title).toBe('Ma sortie de zone v2');
  });

  it('un exemple intégré est enregistré comme une nouvelle stratégie', () => {
    const ex = EXAMPLES[0]!;
    useEditor.getState().load(ex);
    expect(useEditor.getState().savedId).toBeNull();
    const saved = useEditor.getState().save('Ma version');
    expect(saved.id).not.toBe(ex.id);
    expect(repository.get(ex.id)).toBeUndefined();
  });
});
