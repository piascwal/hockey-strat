import { createContext, useContext } from 'react';

export interface BoardContextValue {
  /** Terrain pivoté (mode portrait) : les textes doivent être contre-pivotés. */
  portrait: boolean;
  /** Agrandissement des pions quand le terrain est petit à l'écran (lisibilité au doigt). */
  tokenScale: number;
  /** Pixels écran par mètre (pour dessiner des éléments de taille fixe à l'écran). */
  pxPerMeter: number;
  /** Zone visible, en coordonnées de vue (écran, après rotation éventuelle). */
  visible: { x: number; y: number; w: number; h: number };
  /** Longueur du terrain (pour passer des coordonnées de vue aux coordonnées monde en portrait). */
  surfaceLength: number;
}

export const BoardContext = createContext<BoardContextValue>({
  portrait: false,
  tokenScale: 1,
  pxPerMeter: 10,
  visible: { x: 0, y: 0, w: 60, h: 30 },
  surfaceLength: 60,
});
export const useBoard = () => useContext(BoardContext);
