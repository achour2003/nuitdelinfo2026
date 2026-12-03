import { useEffect, useRef } from 'react';

/** Animated "time tunnel": stars streaking toward the viewer + slow clock rings. Static under reduced motion. */
export function HeroCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const stars = Array.from({ length: 420 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }));
    const colors = ['#5ef2e0', '#ff4fa3', '#ffe066', '#7aa2ff', '#ffffff'];
    let raf = 0;
    let t = 0;
    const frame = () => {
      t += 0.016;
      ctx.fillStyle = reducedMotion ? '#05060f' : 'rgba(5,6,15,0.35)';
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.62;
      const cy = h * 0.48;
      // clock rings
      for (let i = 0; i < 7; i++) {
        const r = 60 + i * 70 + ((reducedMotion ? 0 : t * 25) % 70);
        ctx.strokeStyle = `rgba(94,242,224,${0.12 - i * 0.012})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + (reducedMotion ? 0 : t * (i % 2 ? 0.05 : -0.04));
          ctx.fillStyle = `rgba(255,224,102,${0.25 - i * 0.03})`;
          ctx.fillRect(cx + Math.cos(a) * r - 1, cy + Math.sin(a) * r - 1, 2.5, 2.5);
        }
      }
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const pz = s.z;
        if (!reducedMotion) s.z -= 0.006;
        if (s.z <= 0.02) {
          s.x = Math.random() * 2 - 1;
          s.y = Math.random() * 2 - 1;
          s.z = 1;
          continue;
        }
        const k = 0.6 * Math.max(w, h);
        const x = cx + (s.x / s.z) * k * 0.5;
        const y = cy + (s.y / s.z) * k * 0.5;
        const px = cx + (s.x / pz) * k * 0.5;
        const py = cy + (s.y / pz) * k * 0.5;
        ctx.strokeStyle = colors[i % colors.length];
        ctx.globalAlpha = Math.min(1, (1 - s.z) * 1.4);
        ctx.lineWidth = (1 - s.z) * 2.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x + 0.1, y + 0.1);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!reducedMotion) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);
  return <canvas ref={ref} className="hero__canvas" aria-hidden="true" />;
}
