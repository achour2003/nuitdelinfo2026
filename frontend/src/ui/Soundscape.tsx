import { useEffect, useRef, useState } from 'react';
import { useGame } from '../game/GameContext';
import { readJson, writeJson } from '../lib/storage';

const chords = [[50,57,62,66],[47,54,59,62],[43,50,59,62],[45,52,57,61]];
function note(ctx: AudioContext, midi: number, when: number, length: number, gain: number) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.value = 440 * 2 ** ((midi-69)/12);
  env.gain.setValueAtTime(.0001, when);
  env.gain.exponentialRampToValueAtTime(gain, when + Math.min(.25,length/4));
  env.gain.exponentialRampToValueAtTime(.0001, when + length);
  osc.connect(env).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + length);
  osc.onended = () => { osc.disconnect(); env.disconnect(); };
}

export function Soundscape() {
  const { progress } = useGame();
  const [enabled,setEnabled] = useState(() => readJson('tempora.audio',false));
  const audio = useRef<AudioContext | null>(null);
  const era = useRef(progress.eraIndex);
  era.current = progress.eraIndex;
  useEffect(() => {
    if (!enabled || !window.AudioContext) return;
    const ctx = new AudioContext();
    audio.current = ctx;
    let bar = 0;
    const play = () => {
      if (ctx.state !== 'running' || document.hidden) return;
      const chord = chords[(bar++ + era.current) % chords.length];
      chord.forEach((pitch,i) => note(ctx,pitch,ctx.currentTime + i*.12,3.8,.019));
      [2,1,3].forEach((degree,i) => note(ctx,chord[degree]+12,ctx.currentTime+.35+i*.9,1.3,.018));
    };
    const resume = () => { if (!document.hidden && ctx.state === 'suspended') void ctx.resume().catch(()=>{}); };
    const visibility = () => { if (document.hidden) void ctx.suspend(); else resume(); };
    ctx.onstatechange = () => { if (ctx.state === 'running') play(); };
    if (ctx.state === 'running') play();
    resume();
    const timer = window.setInterval(play,4000);
    const click = (e: MouseEvent) => {
      resume();
      if (ctx.state === 'running' && (e.target as Element)?.closest?.('button,summary,a,canvas')) note(ctx,76,ctx.currentTime,.18,.022);
    };
    document.addEventListener('click',click);
    document.addEventListener('keydown',resume);
    document.addEventListener('visibilitychange',visibility);
    return () => { clearInterval(timer); document.removeEventListener('click',click); document.removeEventListener('keydown',resume); document.removeEventListener('visibilitychange',visibility); ctx.onstatechange=null; audio.current=null; void ctx.close(); };
  },[enabled]);
  useEffect(() => {
    const ctx=audio.current;
    if(ctx?.state !== 'running') return;
    [62,69,74].forEach((pitch,i)=>note(ctx,pitch,ctx.currentTime+i*.14,.65,.035));
  },[progress.discovered.length,progress.phase,progress.componentsEarned.length]);
  return <button className="sound-toggle" type="button" aria-pressed={enabled} onClick={()=>{
    writeJson('tempora.audio',!enabled); setEnabled(!enabled);
  }}>{enabled ? '♫ Son activé' : '♫ Activer le son'}</button>;
}
