/** Dreht jemand ein Mausrad (dann zoomen), oder wischt jemand auf einem Trackpad (dann verschieben)?
 *  Bei vergrößerter Anzeige meldet Windows je Raste krumme Werte wie 66,67 statt 100. Auf wheelDelta (120 je Raste) ist dann trotzdem Verlass;
 *  beim Trackpad ist es genau das −3fache von deltaY. Faustregel nach dem Verhalten von Chrome, Edge und Safari, eine Norm dafür gibt es nicht. */
export function istMausrad(e: Pick<WheelEvent, 'deltaMode' | 'deltaX' | 'deltaY'> & { wheelDeltaY?: number }): boolean {
  if (e.deltaMode !== 0) return true;
  if (e.deltaX || !e.deltaY) return false;
  if (Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY)) return true;
  const w = e.wheelDeltaY ?? 0;
  return w !== 0 && w % 120 === 0 && Math.abs(w + 3 * e.deltaY) > 1;
}
