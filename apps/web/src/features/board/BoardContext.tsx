import { createContext, useContext } from 'react';

export interface BoardContextValue {
  /** Terrain pivoté (mode portrait) : les textes doivent être contre-pivotés. */
  portrait: boolean;
  /** Agrandissement des pions quand le terrain est petit à l'écran (lisibilité au doigt). */
  tokenScale: number;
  /** Pixels écran par mètre (pour dessiner des éléments de taille fixe à l'écran). */
  pxPerMeter: number;
}

export const BoardContext = createContext<BoardContextValue>({
  portrait: false,
  tokenScale: 1,
  pxPerMeter: 10,
});
export const useBoard = () => useContext(BoardContext);
