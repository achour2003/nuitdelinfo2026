import { useState } from 'react';
import type { Innovation } from '../game/types';

/** Twelve views of the actual museum model, also available without WebGL. */
export function Specimen({ exhibit, angle = 0 }: { exhibit: Innovation; angle?: number }) {
  return <span aria-hidden="true" className="specimen" style={{
    backgroundImage: `url("${import.meta.env.BASE_URL}art/objects/${exhibit.id}.webp")`,
    backgroundPositionX: `${angle / 11 * 100}%`,
  }} />;
}

export function ObjectTurntable({ exhibit }: { exhibit: Innovation }) {
  const [angle, setAngle] = useState(0);
  return (
    <figure className="turntable" aria-label={`Maquette de l’invention · ${exhibit.title}`}>
      <Specimen exhibit={exhibit} angle={angle} />
      <label>Tourner l’objet
        <input type="range" min="0" max="11" step="1" value={angle}
          aria-valuetext={`${angle * 30} degrés`} onChange={(e) => setAngle(Number(e.target.value))} />
      </label>
    </figure>
  );
}
