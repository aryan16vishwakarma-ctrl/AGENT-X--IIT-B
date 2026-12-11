import { useEffect, useRef } from "react";

export default function MatrixRain({ reduce }: { reduce: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reduce) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const chars = "01ABCDEF$#>/\\";
    const fontSize = 14;
    let drops: number[] = [];
    let raf = 0;
    let timer: number | undefined;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const cols = Math.floor(canvas.width / fontSize);
      drops = Array.from({ length: cols }, () =>
        Math.floor(Math.random() * (canvas.height / fontSize)),
      );
    };

    resize();
    window.addEventListener("resize", resize);

    const loop = () => {
      ctx.fillStyle = "rgba(9, 16, 11, 0.14)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = fontSize + 'px "Spline Sans Mono", monospace';
      for (let i = 0; i < drops.length; i++) {
        const ch = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillStyle =
          i % 7 === 0 ? "rgba(0, 229, 255, 0.45)" : "rgba(0, 255, 102, 0.36)";
        ctx.fillText(ch, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }
      timer = window.setTimeout(() => {
        raf = requestAnimationFrame(loop);
      }, 55);
    };

    loop();

    return () => {
      window.removeEventListener("resize", resize);
      if (timer) clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [reduce]);

  if (reduce) return null;

  return (
    <canvas
      ref={ref}
      id="bg-particles"
      className="fixed inset-0 pointer-events-none z-0 opacity-50"
      aria-hidden="true"
    />
  );
}
