import { createContext, useContext } from 'react';

export interface BoardContextValue {
  /** Terrain pivoté (mode portrait) : les textes doivent être contre-pivotés. */
  portrait: boolean;
  /** Agrandissement des pions quand le terrain est petit à l'écran (lisibilité au doigt). */
  tokenScale: number;
}

export const BoardContext = createContext<BoardContextValue>({ portrait: false, tokenScale: 1 });
export const useBoard = () => useContext(BoardContext);
