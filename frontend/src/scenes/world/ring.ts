import { MeshBuilder, Vector3, type Scene } from '@babylonjs/core';

/** A smooth circular silhouette with a small cross-section for narrow trim. */
export function trimRing(name: string, options: {diameter:number; thickness:number; tessellation:number}, scene: Scene) {
  const segments = options.tessellation;
  const path = Array.from({length:segments + 1}, (_,i)=>{
    const angle = 2 * Math.PI * i / segments;
    return new Vector3(Math.cos(angle)*options.diameter/2, 0, Math.sin(angle)*options.diameter/2);
  });
  return MeshBuilder.CreateTube(name, {path, radius:options.thickness/2, tessellation:8},scene);
}
