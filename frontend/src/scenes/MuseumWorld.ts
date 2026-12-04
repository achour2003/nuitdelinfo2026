/**
 * The museum as React sees it. Cinematic shots and teleports are added in #57.
 */
import { Engine } from '@babylonjs/core';
import { WorldRooms } from './world/WorldRooms';

export { MACHINE_ID } from './eraConfig';
export { ARCADE_ID } from './world/decor';
export type { SceneSpec, WorldEvents } from './world/WorldCore';

export class MuseumWorld extends WorldRooms {}

export function webglAvailable(): boolean {
  try {
    return Engine.isSupported();
  } catch {
    return false;
  }
}
