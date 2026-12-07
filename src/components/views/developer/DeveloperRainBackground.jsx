import { useEffect, useRef } from 'react';

// Animated "digital rain" backdrop used only on the Developer Portal sign-in screen.
// Thin indigo streaks with a bright head and a tail fading upward, falling over black.
const HEAD_COLORS = ['8, 8, 130', '12, 12, 145', '6, 8, 110', '16, 18, 160'];

function createDrop(width, height, scatter) {
  const length = 60 + Math.random() * 240;
  return {
    x: Math.random() * width,
    y: scatter ? Math.random() * (height + length) - length : -length - Math.random() * height * 0.5,
    length,
    width: Math.random() < 0.2 ? 3 : Math.random() < 0.6 ? 2.5 : 2,
    speed: 2.5 + Math.random() * 5.5,
    alpha: 0.45 + Math.random() * 0.55,
    color: HEAD_COLORS[Math.floor(Math.random() * HEAD_COLORS.length)],
  };
}

export default function DeveloperRainBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let drops = [];
    let frameId = 0;

    const draw = () => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      for (const d of drops) {
        const grad = ctx.createLinearGradient(0, d.y, 0, d.y + d.length);
        grad.addColorStop(0, `rgba(${d.color}, 0)`);
        grad.addColorStop(1, `rgba(${d.color}, ${d.alpha})`);
        ctx.fillStyle = grad;
        ctx.fillRect(d.x, d.y, d.width, d.length);
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round((width * height) / 6500);
      drops = Array.from({ length: count }, () => createDrop(width, height, true));
      if (reduceMotion) draw();
    };

    const tick = () => {
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y += d.speed;
        if (d.y > height) drops[i] = createDrop(width, height, false);
      }
      draw();
      frameId = requestAnimationFrame(tick);
    };

    resize();
    window.addEventListener('resize', resize);
    if (!reduceMotion) frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none" />;
}
