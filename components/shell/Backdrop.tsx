'use client';

import { useEffect, useRef } from 'react';
import { useUi } from '@/store/ui';

const GAP = 28; // px between dots
const REACH = 240; // px: how far the pointer lights the field

/**
 * The canvas behind every screen: a field of fine dots on black. A slow wave of light
 * rolls through it and the dots near the pointer brighten and swell, so the page feels
 * lit from wherever you are. One soft key light from the top, film grain and a vignette
 * finish it. Purely decorative; still with reduced motion, paused when the tab is hidden.
 */
export function Backdrop({ reduced }: { reduced: boolean }) {
  const day = useUi((s) => s.theme) === 'day';
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;

    // Phones and tablets get the field drawn once and left still. There is no pointer to
    // follow, and a canvas repainting under the blurred navbar and tab bar forces those to
    // re-blur every frame, which is most of what makes a mid-range phone feel slow.
    const still = reduced || window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    const rgb = day ? '14,14,16' : '255,255,255';
    const base = day ? 0.16 : 0.1;
    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    // Pointer target and its eased position (starts off-screen: no highlight until you move).
    const aim = { x: -9999, y: -9999 };
    const at = { x: -9999, y: -9999 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (ms: number) => {
      const t = ms / 1000;
      at.x += (aim.x - at.x) * 0.12;
      at.y += (aim.y - at.y) * 0.12;
      ctx.clearRect(0, 0, w, h);
      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          // Two crossing waves: a slow swell of light across the field.
          const wave = Math.sin(x * 0.011 + t * 0.55) * Math.cos(y * 0.013 - t * 0.38);
          let alpha = base + Math.max(0, wave) * 0.14;
          let r = 0.9;
          const dx = x - at.x;
          const dy = y - at.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < REACH * REACH) {
            const near = 1 - Math.sqrt(d2) / REACH;
            alpha += near * near * 0.75;
            r += near * near * 1.5;
          }
          ctx.fillStyle = `rgba(${rgb},${Math.min(alpha, 0.95).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 6.2832);
          ctx.fill();
        }
      }
    };

    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop);
      if (ms - last < 33) return; // ~30 fps is plenty for this
      last = ms;
      draw(ms);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (still) draw(0);
      else if (!document.hidden) raf = requestAnimationFrame(loop);
    };
    const move = (e: PointerEvent) => {
      aim.x = e.clientX;
      aim.y = e.clientY;
    };
    const leave = () => {
      aim.x = -9999;
      aim.y = -9999;
    };
    const onResize = () => {
      resize();
      if (still) draw(0);
    };

    resize();
    start();
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', start);
    if (!still) {
      window.addEventListener('pointermove', move, { passive: true });
      document.documentElement.addEventListener('pointerleave', leave);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', start);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [day, reduced]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <span className="backdrop-key" />
      <canvas ref={canvas} className="backdrop-field absolute inset-0 h-full w-full" />
      <span className="backdrop-grain" />
      <span className="backdrop-vignette" />
    </div>
  );
}
