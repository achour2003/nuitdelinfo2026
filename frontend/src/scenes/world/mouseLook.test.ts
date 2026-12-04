import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EDGE_TURN_SPEED, LOOK_SPEED, MouseLook, PITCH_LIMIT, edgePush } from './mouseLook';

/** jsdom has no PointerEvent: build a mouse event carrying the fields MouseLook reads. */
function move(target: HTMLElement, clientX: number, movementX: number, movementY: number, pointerType = 'mouse') {
  const e = new MouseEvent('pointermove', { clientX, bubbles: true });
  Object.defineProperties(e, {
    movementX: { value: movementX },
    movementY: { value: movementY },
    pointerType: { value: pointerType },
  });
  target.dispatchEvent(e);
}

describe('mouse look', () => {
  let canvas: HTMLCanvasElement;
  let camera: { rotation: { x: number; y: number } };
  let active: boolean;
  let look: MouseLook;

  beforeEach(() => {
    canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
    camera = { rotation: { x: 0, y: 0 } };
    active = true;
    look = new MouseLook(canvas, camera, () => active);
  });
  afterEach(() => look.dispose());

  it('turns the head when the mouse moves, without any click', () => {
    move(canvas, 500, 100, -50);
    expect(camera.rotation.y).toBeCloseTo(100 * LOOK_SPEED);
    expect(camera.rotation.x).toBeCloseTo(-50 * LOOK_SPEED);
  });

  it('never looks further than straight up or down', () => {
    move(canvas, 500, 0, 100000);
    expect(camera.rotation.x).toBe(PITCH_LIMIT);
    move(canvas, 500, 0, -100000);
    expect(camera.rotation.x).toBe(-PITCH_LIMIT);
  });

  it('keeps turning while the cursor rests at an edge, and stops once it leaves', () => {
    move(canvas, 999, 0, 0);
    look.update(1);
    expect(camera.rotation.y).toBeGreaterThan(0.9 * EDGE_TURN_SPEED);
    canvas.dispatchEvent(new Event('pointerleave'));
    const before = camera.rotation.y;
    look.update(1);
    expect(camera.rotation.y).toBe(before);
  });

  it('stays still during cinematics and dialogs, and ignores touch', () => {
    active = false;
    move(canvas, 0, 200, 0);
    look.update(1);
    expect(camera.rotation.y).toBe(0);
    active = true;
    move(canvas, 500, 200, 0, 'touch');
    expect(camera.rotation.y).toBe(0);
  });

  it('stops listening once disposed', () => {
    look.dispose();
    move(canvas, 500, 100, 0);
    expect(camera.rotation.y).toBe(0);
  });

  it('pushes left, right or not at all depending on the cursor position', () => {
    expect(edgePush(0)).toBe(-1);
    expect(edgePush(0.5)).toBe(0);
    expect(edgePush(1)).toBeCloseTo(1);
  });
});
