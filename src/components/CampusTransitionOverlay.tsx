import React, { useEffect, useRef } from 'react';

interface CampusTransitionOverlayProps {
  direction: 'to_hq' | 'to_campus';
  onMidpoint: () => void;
  onComplete: () => void;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
}

interface Gust {
  x: number;
  y: number;
  len: number;
  thickness: number;
  speed: number;
  alpha: number;
}

export function CampusTransitionOverlay({
  direction,
  onMidpoint,
  onComplete,
}: CampusTransitionOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const midpointFiredRef = useRef(false);
  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  onMidpointRef.current = onMidpoint;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const w = canvas.width;
    const h = canvas.height;
    const dirSign = direction === 'to_hq' ? -1 : 1; // sweeping west when traveling east!

    const flakes: Flake[] = Array.from({ length: 165 }, () => ({
      x: Math.random() * w * 1.4 - w * 0.2,
      y: Math.random() * h,
      r: 1.5 + Math.random() * 4.5,
      vx: (700 + Math.random() * 900) * dirSign,
      vy: 90 + Math.random() * 190,
      alpha: 0.45 + Math.random() * 0.5,
    }));

    const gusts: Gust[] = Array.from({ length: 42 }, () => ({
      x: Math.random() * w * 1.4 - w * 0.2,
      y: Math.random() * h,
      len: 140 + Math.random() * 340,
      thickness: 1.5 + Math.random() * 3.5,
      speed: (1400 + Math.random() * 1300) * dirSign,
      alpha: 0.22 + Math.random() * 0.48,
    }));

    const DURATION_MS = 1350;
    let startTime: number | null = null;
    let lastTime: number | null = null;
    let rafId = 0;

    const frame = (now: number) => {
      if (startTime === null) startTime = now;
      if (lastTime === null) lastTime = now;
      const elapsed = Math.max(0, now - startTime);
      const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;
      const p = Math.max(0, Math.min(1, elapsed / DURATION_MS));

      // Fire tab switch right at peak whiteout
      if (p >= 0.48 && !midpointFiredRef.current) {
        midpointFiredRef.current = true;
        onMidpointRef.current();
      }

      // Smooth bell curve intensity (rises fast, holds briefly at whiteout, clears cleanly)
      const intensity = Math.max(
        0,
        Math.min(
          1,
          p < 0.38
            ? Math.pow(Math.max(0, p / 0.38), 1.35)
            : p < 0.58
              ? 1
              : Math.pow(Math.max(0, 1 - (p - 0.58) / 0.42), 1.25)
        )
      );

      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      // Sweeping icy-mist whiteout veil
      const grad = ctx.createLinearGradient(0, 0, cw, ch);
      if (direction === 'to_hq') {
        grad.addColorStop(0, `rgba(186, 230, 253, ${intensity * 0.92})`);
        grad.addColorStop(0.5, `rgba(240, 249, 255, ${intensity * 0.97})`);
        grad.addColorStop(1, `rgba(148, 197, 235, ${intensity * 0.9})`);
      } else {
        grad.addColorStop(0, `rgba(254, 243, 199, ${intensity * 0.88})`);
        grad.addColorStop(0.5, `rgba(240, 249, 255, ${intensity * 0.96})`);
        grad.addColorStop(1, `rgba(186, 230, 253, ${intensity * 0.9})`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      // Wind streaks
      ctx.lineCap = 'round';
      for (const g of gusts) {
        g.x += g.speed * dt;
        g.y += 45 * dt;
        if (dirSign < 0 && g.x + g.len < 0) {
          g.x = cw + Math.random() * 220;
          g.y = Math.random() * ch;
        } else if (dirSign > 0 && g.x - g.len > cw) {
          g.x = -Math.random() * 220;
          g.y = Math.random() * ch;
        }
        ctx.strokeStyle = `rgba(255, 255, 255, ${g.alpha * (0.35 + intensity * 0.65)})`;
        ctx.lineWidth = g.thickness;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y);
        ctx.lineTo(g.x - g.len * dirSign, g.y - 12);
        ctx.stroke();
      }

      // Swirling snowflakes
      for (const f of flakes) {
        f.x += f.vx * dt;
        f.y += (f.vy + Math.sin(now * 0.008 + f.r) * 70) * dt;
        if (dirSign < 0 && f.x < -30) {
          f.x = cw + Math.random() * 60;
          f.y = Math.random() * ch;
        } else if (dirSign > 0 && f.x > cw + 30) {
          f.x = -Math.random() * 60;
          f.y = Math.random() * ch;
        }
        if (f.y > ch + 20) f.y = -20;

        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha * (0.35 + intensity * 0.65)})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (p < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        onCompleteRef.current();
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [direction]);

  return (
    <div className="fixed inset-0 z-[90] pointer-events-auto flex items-center justify-center overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <div className="relative z-10 text-center px-6 py-4 rounded-2xl bg-sky-950/65 text-white border border-white/40 shadow-2xl">
        <div className="flex items-center justify-center gap-2 text-sky-200 text-xs font-extrabold tracking-[2.5px] uppercase">
          <span className="material-symbols-outlined text-lg">
            {direction === 'to_hq' ? 'explore' : 'home'}
          </span>
          <span>{direction === 'to_hq' ? 'RUMBO AL ESTE' : 'RUMBO AL OESTE'}</span>
        </div>
        <h3 className="text-2xl sm:text-3xl font-extrabold mt-1">
          {direction === 'to_hq' ? 'Viajando al Cuartel General...' : 'Volviendo al Campus...'}
        </h3>
      </div>
    </div>
  );
}
