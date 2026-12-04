import { useState } from 'react';
import { Modal } from '../ui/Modal';
import type { Era } from '../game/types';

const signals = ['Onde', 'Neurone', 'Photon'];
const symbols = ['∿','✣','✧'];
function shuffledSignals() {
  const deck = [0,0,1,1,2,2];
  for (let i=deck.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  return deck;
}

function Memory({ onFragment }: { onFragment: () => void }) {
  const [deck] = useState(shuffledSignals);
  const [matched,setMatched] = useState<number[]>([]);
  const [open,setOpen] = useState<number[]>([]);
  const pick = (i: number) => {
    const first = open.length === 1 ? open[0] : undefined;
    if (first !== undefined && deck[first] === deck[i]) {
      setMatched([...matched,first,i]); setOpen([]); onFragment();
    } else setOpen(first === undefined ? [i] : [first,i]);
  };
  return <><p>Retourne deux cartes. Chaque paire de signaux libère un fragment.</p>
    <div className="signal-deck">{deck.map((id,i)=>{
      const visible = matched.includes(i) || open.includes(i);
      return <button key={i} disabled={matched.includes(i) || (open.length===1 && open[0]===i)} onClick={()=>pick(i)} aria-label={`Carte ${i+1} · ${visible ? signals[id] : 'cachée'}`}>
        <b>{visible ? symbols[id] : '◇'}</b>{visible ? signals[id] : i+1}</button>;
    })}</div></>;
}

const paths = [[0,1,4,5,8],[0,3,4,7,8],[0,3,6,7,8]];
function Circuit({ stage,onFragment }: {stage:number;onFragment:()=>void}) {
  const path=paths[stage];
  const [trail,setTrail]=useState([0]);
  const [message,setMessage]=useState('');
  function connect(i:number) {
    const last=trail[trail.length-1];
    if (Math.abs(i%3-last%3)+Math.abs(Math.floor(i/3)-Math.floor(last/3))!==1 || trail.includes(i)) {
      setMessage('Choisis une case voisine, ou efface le tracé.'); return;
    }
    const next=[...trail,i]; setTrail(next); setMessage('');
    if(i===8 && path.every(n=>next.includes(n))) onFragment();
  }
  return <><p>Relie la source à la batterie en passant par tous les relais éclairés. Avance d’une case à la fois.</p>
    <div className="circuit-board">{Array.from({length:9},(_,i)=><button key={i} disabled={!path.includes(i)} aria-pressed={trail.includes(i)} onClick={()=>connect(i)} aria-label={`Case ${i+1} · ${i===0?'source':i===8?'batterie':'relais'}`}>{i===0?'⚡':i===8?'▣':trail.includes(i)?'●':path.includes(i)?'◇':'·'}</button>)}</div>
    <button onClick={()=>{setTrail([0]);setMessage('');}}>Effacer le tracé</button><p role="status">{message}</p></>;
}

function Orbit({stage,onFragment}:{stage:number;onFragment:()=>void}) {
  const [bearing,setBearing]=useState(0);
  const [message,setMessage]=useState('');
  const current=[60,180,300][stage], advance=[30,60,90][stage];
  return <><p>Vise la position du satellite à l’arrivée du signal. Il est à {current}° et avancera de {advance}°.</p>
    <div className="orbit-scope" aria-hidden="true"><i style={{transform:`rotate(${bearing}deg)`}}/><b style={{transform:`rotate(${current}deg)`}}>◆</b></div>
    <label className="bearing">Antenne · {bearing}°<input type="range" min="0" max="330" step="30" value={bearing} onChange={e=>setBearing(Number(e.target.value))}/></label>
    <button onClick={()=>{if(bearing===(current+advance)%360) onFragment(); else setMessage('Signal perdu. Compte les degrés dans le sens horaire.');}}>Transmettre</button><p role="status">{message}</p></>;
}

export function FragmentWorkshop({era,onWin,onClose}:{era:Era;onWin:()=>void;onClose:()=>void}) {
  const [stage,setStage]=useState(0);
  const title=era.id==='e2016'?'Mémoire des machines':era.id==='e2026'?'Circuit de stockage':'Rendez-vous orbital';
  const collect=()=>setStage(n=>Math.min(3,n+1));
  return <Modal title={title} kicker={era.name} onClose={onClose}><div className="fragment-workshop">
    <p className="fragment-meter" role="status">{'◆'.repeat(stage)}{'◇'.repeat(3-stage)} · {stage}/3 fragments</p>
    {stage===3 ? <button className="btn btn--primary" onClick={onWin}>Assembler · {era.component.name}</button>
      : era.id==='e2016' ? <Memory onFragment={collect}/> : era.id==='e2026' ? <Circuit key={stage} stage={stage} onFragment={collect}/> : <Orbit key={stage} stage={stage} onFragment={collect}/>}
  </div></Modal>;
}
