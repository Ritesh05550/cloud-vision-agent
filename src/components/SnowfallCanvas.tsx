import { useEffect, useRef } from 'react';

interface Snowflake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  maxAlpha: number;
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
  life: number;
  maxLife: number;
  isBurst: boolean;
  isCrystal: boolean;
  rotation: number;
  rotSpeed: number;
}

interface SnowfallCanvasProps {
  isDarkTheme: boolean;
  snowEnabled: boolean;
}

export function SnowfallCanvas({ isDarkTheme, snowEnabled }: SnowfallCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const darkRef = useRef(isDarkTheme);
  const snowEnabledRef = useRef(snowEnabled);

  useEffect(() => {
    darkRef.current = isDarkTheme;
  }, [isDarkTheme]);

  useEffect(() => {
    snowEnabledRef.current = snowEnabled;
  }, [snowEnabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const flakes: Snowflake[] = [];
    const AMBIENT_COUNT = 42;

    const createAmbientFlake = (startAtTop = false): Snowflake => ({
      x: Math.random() * width,
      y: startAtTop ? -12 - Math.random() * 40 : Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: 0.45 + Math.random() * 0.85,
      radius: 1.6 + Math.random() * 2.8,
      alpha: 0,
      maxAlpha: 0.45 + Math.random() * 0.4,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.012 + Math.random() * 0.02,
      swayAmp: 0.25 + Math.random() * 0.55,
      life: 0,
      maxLife: Infinity,
      isBurst: false,
      isCrystal: Math.random() > 0.82,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.02,
    });

    for (let i = 0; i < AMBIENT_COUNT; i++) {
      flakes.push(createAmbientFlake(false));
    }

    const spawnBurst = (originX: number, originY: number, count: number) => {
      const cap = 260;
      if (flakes.length > cap) {
        // Trim oldest burst flakes first so animation stays buttery smooth
        let removed = 0;
        for (let i = 0; i < flakes.length && removed < count; i++) {
          if (flakes[i].isBurst) {
            flakes.splice(i, 1);
            i--;
            removed++;
          }
        }
      }

      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.35 + Math.random() * 1.45;
        flakes.push({
          x: originX + (Math.random() - 0.5) * 24,
          y: originY + (Math.random() - 0.5) * 18,
          vx: Math.cos(angle) * speed * 0.75,
          vy: 0.55 + Math.abs(Math.sin(angle)) * speed + Math.random() * 0.65,
          radius: 1.8 + Math.random() * 3.4,
          alpha: 0.9,
          maxAlpha: 0.85 + Math.random() * 0.15,
          swayPhase: Math.random() * Math.PI * 2,
          swaySpeed: 0.02 + Math.random() * 0.03,
          swayAmp: 0.35 + Math.random() * 0.75,
          life: 0,
          maxLife: 130 + Math.random() * 110,
          isBurst: true,
          isCrystal: Math.random() > 0.55,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.04,
        });
      }
    };

    let lastMoveSpawn = 0;
    const handlePointerDown = (e: PointerEvent) => {
      spawnBurst(e.clientX, e.clientY, 18);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.buttons > 0 || e.pointerType === 'touch') {
        const now = performance.now();
        if (now - lastMoveSpawn > 75) {
          lastMoveSpawn = now;
          spawnBurst(e.clientX, e.clientY, 4);
        }
      }
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const drawCrystal = (x: number, y: number, r: number, rot: number, alpha: number, dark: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = dark
        ? `rgba(255, 250, 240, ${alpha})`
        : `rgba(148, 163, 184, ${alpha * 0.95})`;
      ctx.lineWidth = 1.1;
      for (let arm = 0; arm < 3; arm++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-r * 1.4, 0);
        ctx.lineTo(r * 1.4, 0);
        ctx.stroke();
      }
      ctx.restore();
    };

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      const dark = darkRef.current;
      const ambientActive = snowEnabledRef.current;

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (!f.isBurst && !ambientActive) {
          continue;
        }

        f.life += 1;
        f.swayPhase += f.swaySpeed;
        f.rotation += f.rotSpeed;

        const sway = Math.sin(f.swayPhase) * f.swayAmp;
        f.x += f.vx + sway;
        f.y += f.vy;

        if (f.isBurst) {
          f.vx *= 0.985;
          const progress = f.life / f.maxLife;
          f.alpha = f.maxAlpha * (1 - Math.pow(progress, 1.6));
          if (f.life >= f.maxLife || f.y > height + 20) {
            flakes.splice(i, 1);
            i--;
            continue;
          }
        } else {
          // Gentle fade in
          f.alpha = Math.min(f.maxAlpha, f.alpha + 0.015);
          if (f.y > height + 16) {
            const recycled = createAmbientFlake(true);
            flakes[i] = recycled;
            continue;
          }
          if (f.x < -20) f.x = width + 15;
          if (f.x > width + 20) f.x = -15;
        }

        if (f.alpha <= 0.01) continue;

        if (f.isCrystal) {
          drawCrystal(f.x, f.y, f.radius, f.rotation, f.alpha, dark);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          if (dark) {
            ctx.fillStyle = `rgba(255, 250, 242, ${f.alpha})`;
            ctx.shadowColor = 'rgba(255, 244, 214, 0.45)';
            ctx.shadowBlur = 6;
          } else {
            ctx.fillStyle = f.isBurst
              ? `rgba(180, 123, 43, ${f.alpha * 0.35})`
              : `rgba(148, 163, 184, ${f.alpha * 0.72})`;
            ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
            ctx.shadowBlur = 4;
          }
          ctx.fill();
          ctx.shadowBlur = 0;

          if (!dark && f.isBurst) {
            // Soft inner ivory highlight for light parchment contrast
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius * 0.62, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha * 0.95})`;
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-50"
    />
  );
}
