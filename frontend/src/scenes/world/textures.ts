/**
 * Procedural textures drawn on canvases: no asset download, works offline.
 */
import { DynamicTexture, Texture, type Scene } from '@babylonjs/core';
import type { Mood } from '../../companion/reactions';

type Ctx = CanvasRenderingContext2D;

function make(scene: Scene, name: string, w: number, h: number, draw: (ctx: Ctx, w: number, h: number) => void, alpha = false): DynamicTexture {
  const tex = new DynamicTexture(name, { width: w, height: h }, scene, true);
  draw(tex.getContext() as unknown as Ctx, w, h);
  tex.hasAlpha = alpha;
  tex.update();
  return tex;
}

/** Soft round dot used by every particle system. */
export function glowDot(scene: Scene): DynamicTexture {
  return make(
    scene,
    'glowDot',
    64,
    64,
    (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.clearRect(0, 0, w, w);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    },
    true,
  );
}

export type FloorKind = 'tiles' | 'wood' | 'grid' | 'marble';

export function floorTexture(scene: Scene, kind: FloorKind): DynamicTexture {
  const tex = make(scene, `floor-${kind}`, 512, 512, (ctx, w, h) => {
    if (kind === 'wood') {
      for (let i = 0; i < 8; i++) {
        const tone = 160 + ((i * 37) % 50);
        ctx.fillStyle = `rgb(${tone},${tone * 0.72},${tone * 0.48})`;
        ctx.fillRect(0, i * 64, w, 64);
        ctx.strokeStyle = 'rgba(60,35,15,0.35)';
        for (let k = 0; k < 9; k++) {
          ctx.beginPath();
          ctx.moveTo(0, i * 64 + 6 + k * 6);
          ctx.bezierCurveTo(w * 0.3, i * 64 + k * 7, w * 0.6, i * 64 + 12 + k * 5, w, i * 64 + 4 + k * 6);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(40,20,5,0.6)';
        ctx.fillRect(0, i * 64, w, 2);
        ctx.fillRect(((i * 173) % 400) + 40, i * 64, 2, 64);
      }
    } else if (kind === 'grid') {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      for (let i = 0; i <= w; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
    } else if (kind === 'marble') {
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(120,130,150,0.25)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 14; k++) {
        ctx.beginPath();
        ctx.moveTo(0, (k * 97) % h);
        ctx.bezierCurveTo(w * 0.3, ((k * 53) % h) + 30, w * 0.7, ((k * 131) % h) - 20, w, (k * 71) % h);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.strokeRect(0, 0, w, h);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 4;
      for (let i = 0; i <= w; i += 128) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
    }
  });
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

/** Night city seen through the 2046 window. */
export function skyline(scene: Scene): DynamicTexture {
  return make(scene, 'skyline', 1024, 512, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1033');
    sky.addColorStop(0.6, '#3b2a6b');
    sky.addColorStop(1, '#e0628a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 + ((i * 7) % 10) / 15})`;
      ctx.fillRect((i * 137) % w, (i * 61) % (h * 0.45), 2, 2);
    }
    ctx.fillStyle = 'rgba(255,240,220,0.9)';
    ctx.beginPath();
    ctx.arc(w * 0.8, h * 0.2, 28, 0, Math.PI * 2);
    ctx.fill();
    let x = 0;
    let i = 0;
    while (x < w) {
      const bw = 40 + ((i * 53) % 70);
      const bh = 120 + ((i * 97) % 260);
      ctx.fillStyle = i % 2 ? '#141432' : '#1c1a40';
      ctx.fillRect(x, h - bh, bw, bh);
      for (let wy = h - bh + 10; wy < h - 10; wy += 16) {
        for (let wx = x + 6; wx < x + bw - 8; wx += 12) {
          if ((wx * 13 + wy * 7 + i) % 5 < 2) {
            ctx.fillStyle = (wx + wy) % 3 ? '#ffd27a' : '#7ee8fa';
            ctx.fillRect(wx, wy, 5, 7);
          }
        }
      }
      if (i % 4 === 0) {
        ctx.fillStyle = '#ff5ea8';
        ctx.fillRect(x + bw / 2 - 1, h - bh - 30, 2, 30);
      }
      x += bw + 6;
      i++;
    }
  });
}

/** Tiko's screen face, redrawn when its mood changes. */
export function drawTikoFace(tex: DynamicTexture, mood: Mood): void {
  const ctx = tex.getContext() as unknown as Ctx;
  const { width: w, height: h } = tex.getSize();
  ctx.fillStyle = '#071019';
  ctx.fillRect(0, 0, w, h);
  const color = mood === 'worried' ? '#ff6b6b' : mood === 'proud' ? '#ffe066' : '#5ef2e0';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  const ey = h * 0.42;
  const ex = [w * 0.32, w * 0.68];
  for (const x of ex) {
    ctx.beginPath();
    if (mood === 'happy' || mood === 'proud') {
      ctx.arc(x, ey + 10, 26, Math.PI * 1.1, Math.PI * 1.9);
    } else if (mood === 'worried') {
      ctx.moveTo(x - 24, ey - 8 + (x < w / 2 ? 0 : 0));
      ctx.lineTo(x + 24, ey + (x < w / 2 ? 10 : -10) - 8);
    } else if (mood === 'thinking') {
      ctx.moveTo(x - 24, ey);
      ctx.lineTo(x + 24, ey);
    } else if (mood === 'surprised') {
      ctx.arc(x, ey, 22, 0, Math.PI * 2);
    } else {
      ctx.arc(x, ey, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.stroke();
  }
  ctx.beginPath();
  const my = h * 0.7;
  if (mood === 'worried') ctx.arc(w / 2, my + 30, 30, Math.PI * 1.2, Math.PI * 1.8);
  else if (mood === 'surprised') ctx.arc(w / 2, my, 14, 0, Math.PI * 2);
  else if (mood === 'thinking') {
    ctx.moveTo(w / 2 - 20, my);
    ctx.lineTo(w / 2 + 20, my);
  } else ctx.arc(w / 2, my - 20, 34, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  ctx.shadowBlur = 0;
  tex.update();
}

export function tikoFaceTexture(scene: Scene, mood: Mood): DynamicTexture {
  const tex = new DynamicTexture('tikoFace', { width: 256, height: 192 }, scene, true);
  drawTikoFace(tex, mood);
  return tex;
}

/** Attract-mode screen of the arcade cabinet (animated by the world). */
export function drawArcadeScreen(tex: DynamicTexture, t: number, locked: boolean): void {
  const ctx = tex.getContext() as unknown as Ctx;
  const { width: w, height: h } = tex.getSize();
  ctx.fillStyle = '#05060f';
  ctx.fillRect(0, 0, w, h);
  const colors = ['#ff4fa3', '#ffb347', '#ffe066', '#5ef2e0', '#7aa2ff'];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r * 8 + c + Math.floor(t * 2)) % 11 === 0) continue;
      ctx.fillStyle = (r * 8 + c) % 9 === 4 ? '#ffd700' : colors[r];
      ctx.fillRect(16 + c * 60, 40 + r * 24, 54, 18);
    }
  }
  const bx = w / 2 + Math.sin(t * 2.1) * (w * 0.4);
  const by = h * 0.62 + Math.cos(t * 3.3) * 50;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(bx, by, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5ef2e0';
  ctx.fillRect(bx - 40, h - 40, 80, 10);
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px monospace';
  ctx.fillStyle = '#ffe066';
  ctx.fillText('CASSE-TEMPS', w / 2, 30 + 3);
  if (Math.floor(t * 2) % 2 === 0) {
    ctx.font = 'bold 24px monospace';
    ctx.fillStyle = locked ? '#ff6b6b' : '#5ef2e0';
    ctx.fillText(locked ? 'HORS SERVICE — EXPLORE LE MUSÉE' : 'APPUIE SUR E POUR JOUER', w / 2, h - 60);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  tex.update();
}

export function arcadeScreenTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('arcadeScreen', { width: 512, height: 384 }, scene, true);
  drawArcadeScreen(tex, 0, true);
  return tex;
}

export function marqueeTexture(scene: Scene): DynamicTexture {
  return make(scene, 'marquee', 512, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#ff4fa3');
    g.addColorStop(0.5, '#7a3cff');
    g.addColorStop(1, '#2fd3ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.font = 'bold 64px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 12;
    ctx.fillText('CASSE-TEMPS', w / 2, h / 2 + 4);
  });
}

/** A framed poster with a big year and a caption. */
export function posterTexture(scene: Scene, year: string, caption: string, from: string, to: string): DynamicTexture {
  return make(scene, `poster-${year}-${caption}`, 384, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.42, 40 + i * 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 96px sans-serif';
    ctx.fillText(year, w / 2, h * 0.47);
    ctx.font = 'bold 30px sans-serif';
    const words = caption.split(' ');
    let line = '';
    let y = h * 0.78;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > w - 40 && line) {
        ctx.fillText(line, w / 2, y);
        line = word;
        y += 36;
      } else line = test;
    }
    ctx.fillText(line, w / 2, y);
  });
}

/** Wall screen with an abstract data/AI visual. */
export function screenTexture(scene: Scene, accent: string, label: string): DynamicTexture {
  return make(scene, `screen-${label}`, 512, 288, (ctx, w, h) => {
    ctx.fillStyle = '#060b18';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = h * 0.55 + Math.sin(x / (30 + k * 12) + k) * (20 + k * 10);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = accent;
      ctx.fillRect(20 + i * 20, h - 20 - ((i * 37) % 90), 12, (i * 37) % 90);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(label, 20, 44);
  });
}
