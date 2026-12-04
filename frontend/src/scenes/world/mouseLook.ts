/**
 * First-person mouse look without capturing the mouse: moving the cursor over the
 * canvas turns the head, and resting it near the left or right edge keeps turning.
 * The cursor stays free for the HUD (no pointer lock).
 */

/** Radians turned per pixel of mouse movement. */
export const LOOK_SPEED = 0.0032;
/** How far up or down the player can look (radians). */
export const PITCH_LIMIT = 1.2;
/** Outer share of the screen where a resting cursor keeps turning the view. */
export const EDGE = 0.06;
/** Turning speed at the very edge (radians per second). */
export const EDGE_TURN_SPEED = 1.6;

export interface Rotatable {
  rotation: { x: number; y: number };
}

/** -1..0 near the left edge, 0..1 near the right edge, 0 elsewhere. */
export function edgePush(cursorX: number): number {
  if (cursorX < EDGE) return cursorX / EDGE - 1;
  if (cursorX > 1 - EDGE) return (cursorX - 1 + EDGE) / EDGE;
  return 0;
}

export class MouseLook {
  /** Cursor x in the canvas (0..1) while the mouse is over it; null once it left. */
  private cursorX: number | null = null;

  constructor(
    private readonly canvas: HTMLElement,
    private readonly camera: Rotatable,
    /** False during cinematics, dialogs, or while the camera is aimed by the game. */
    private readonly active: () => boolean,
  ) {
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', this.onLeave);
  }

  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const rect = this.canvas.getBoundingClientRect();
    this.cursorX = rect.width ? (e.clientX - rect.left) / rect.width : null;
    if (!this.active()) return;
    const r = this.camera.rotation;
    r.y += e.movementX * LOOK_SPEED;
    r.x = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, r.x + e.movementY * LOOK_SPEED));
  };

  private readonly onLeave = () => {
    this.cursorX = null;
  };

  /** Called every frame: keep turning while the cursor rests at an edge. */
  update(dt: number): void {
    if (this.cursorX === null || !this.active()) return;
    this.camera.rotation.y += edgePush(this.cursorX) * EDGE_TURN_SPEED * dt;
  }

  dispose(): void {
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
  }
}
