/** Capture du pointeur sans planter si le navigateur refuse (pointeur déjà relâché, événement simulé…). */
export function capturePointer(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    /* ignoré */
  }
}
