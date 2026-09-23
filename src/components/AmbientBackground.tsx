import React, { useEffect, useRef } from 'react';

export type BackgroundTheme = 'royal-amber' | 'cosmic-slate' | 'subtle-grid';

interface AmbientBackgroundProps {
  theme?: BackgroundTheme;
}

export const AmbientBackground: React.FC<AmbientBackgroundProps> = ({
  theme = 'royal-amber',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // HTML5 Canvas animation loop for in-app motion
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // Track mouse coordinates smoothly for subtle parallax
    let mouseX = width / 2;
    let mouseY = height / 2;
    let targetMouseX = width / 2;
    let targetMouseY = height / 2;

    const handleMouseMove = (e: MouseEvent) => {
      targetMouseX = e.clientX;
      targetMouseY = e.clientY;
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    // Interactive floating particles (dust, sparks, and chess glyphs)
    const chessChars = ['♔', '♕', '♖', '♗', '♘', '♙'];
    const particleCount = 42;
    const particles: Array<{
      x: number;
      y: number;
      baseX: number;
      baseY: number;
      radius: number;
      vx: number;
      vy: number;
      alpha: number;
      pulseSpeed: number;
      pulseVal: number;
      char?: string;
      charSize?: number;
    }> = [];

    for (let i = 0; i < particleCount; i++) {
      const isGlyph = i < 14;
      const x = Math.random() * width;
      const y = Math.random() * height;
      particles.push({
        x,
        y,
        baseX: x,
        baseY: y,
        radius: isGlyph ? 0 : Math.random() * 2 + 1,
        vx: (Math.random() - 0.5) * 0.45,
        vy: -Math.random() * 0.4 - 0.15,
        alpha: Math.random() * 0.35 + 0.1,
        pulseSpeed: Math.random() * 0.02 + 0.01,
        pulseVal: Math.random() * Math.PI * 2,
        char: isGlyph ? chessChars[Math.floor(Math.random() * chessChars.length)] : undefined,
        charSize: isGlyph ? Math.floor(Math.random() * 16 + 18) : undefined,
      });
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Interpolate mouse with smoothing
      mouseX += (targetMouseX - mouseX) * 0.03;
      mouseY += (targetMouseY - mouseY) * 0.03;
      const offsetX = (mouseX - width / 2) * 0.02;
      const offsetY = (mouseY - height / 2) * 0.02;

      // Color scheme based on theme
      const primaryR = theme === 'cosmic-slate' ? 99 : 245;
      const primaryG = theme === 'cosmic-slate' ? 102 : 158;
      const primaryB = theme === 'cosmic-slate' ? 241 : 11;

      // Draw faint connection lines between close particles (constellation effect)
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 110) {
            const lineAlpha = (1 - dist / 110) * 0.07;
            ctx.strokeStyle = `rgba(${primaryR}, ${primaryG}, ${primaryB}, ${lineAlpha})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(particles[i].x + offsetX, particles[i].y + offsetY);
            ctx.lineTo(particles[j].x + offsetX, particles[j].y + offsetY);
            ctx.stroke();
          }
        }
      }

      // Update & render particles
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.pulseVal += p.pulseSpeed;
        const dynamicAlpha = Math.max(0.05, p.alpha + Math.sin(p.pulseVal) * 0.1);

        // Screen wrap
        if (p.y < -30) {
          p.y = height + 30;
          p.x = Math.random() * width;
        }
        if (p.x < -30) p.x = width + 30;
        if (p.x > width + 30) p.x = -30;

        const drawX = p.x + offsetX;
        const drawY = p.y + offsetY;

        if (p.char) {
          ctx.font = `${p.charSize}px serif`;
          ctx.fillStyle = `rgba(${primaryR}, ${primaryG}, ${primaryB}, ${dynamicAlpha * 0.55})`;
          ctx.fillText(p.char, drawX, drawY);
        } else {
          ctx.beginPath();
          ctx.arc(drawX, drawY, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${primaryR}, ${primaryG}, ${primaryB}, ${dynamicAlpha * 0.8})`;
          ctx.shadowBlur = 6;
          ctx.shadowColor = `rgba(${primaryR}, ${primaryG}, ${primaryB}, 0.5)`;
          ctx.fill();
        }
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, [theme]);

  // Floating larger decorative chess pieces drifting with Tailwind CSS animations
  const floatingPieces = [
    { symbol: '♔', top: '10%', left: '6%', size: 'text-7xl', anim: 'animate-chess-float-1' },
    { symbol: '♕', top: '70%', left: '90%', size: 'text-8xl', anim: 'animate-chess-float-2' },
    { symbol: '♘', top: '18%', left: '86%', size: 'text-6xl', anim: 'animate-chess-float-3' },
    { symbol: '♗', top: '60%', left: '10%', size: 'text-6xl', anim: 'animate-chess-float-4' },
    { symbol: '♖', top: '80%', left: '38%', size: 'text-7xl', anim: 'animate-chess-float-1' },
    { symbol: '♙', top: '32%', left: '48%', size: 'text-5xl', anim: 'animate-chess-float-3' },
    { symbol: '♘', top: '6%', left: '56%', size: 'text-6xl', anim: 'animate-chess-float-2' },
  ];

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 select-none">
      {/* HTML5 Particle Motion Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-0" />

      {/* Dynamic Animated Glowing Aurora Waves */}
      {theme === 'royal-amber' && (
        <>
          <div className="absolute top-[-10%] left-[15%] w-[550px] h-[550px] rounded-full bg-amber-500/10 blur-[130px] pointer-events-none animate-aurora-1" />
          <div className="absolute bottom-[-10%] right-[10%] w-[650px] h-[650px] rounded-full bg-amber-600/8 blur-[150px] pointer-events-none animate-aurora-2" />
          <div className="absolute top-[35%] right-[5%] w-[400px] h-[400px] rounded-full bg-yellow-600/6 blur-[110px] pointer-events-none animate-aurora-1" />
        </>
      )}

      {theme === 'cosmic-slate' && (
        <>
          <div className="absolute top-[-15%] right-[15%] w-[600px] h-[600px] rounded-full bg-indigo-500/10 blur-[140px] pointer-events-none animate-aurora-1" />
          <div className="absolute bottom-[-10%] left-[10%] w-[550px] h-[550px] rounded-full bg-cyan-600/8 blur-[130px] pointer-events-none animate-aurora-2" />
          <div className="absolute top-[45%] left-[25%] w-[450px] h-[450px] rounded-full bg-purple-600/7 blur-[120px] pointer-events-none animate-aurora-1" />
        </>
      )}

      {/* Subtle Perspective Chess Grid with Breathing Glow */}
      <div
        className="absolute inset-0 opacity-[0.035] animate-grid-glow pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(to right, #f59e0b 1px, transparent 1px),
            linear-gradient(to bottom, #f59e0b 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }}
      />

      {/* Floating Animated Chess Silhouettes */}
      <div className="absolute inset-0 pointer-events-none">
        {floatingPieces.map((p, idx) => (
          <div
            key={idx}
            className={`absolute ${p.size} text-amber-500/10 font-serif ${p.anim} pointer-events-none`}
            style={{
              top: p.top,
              left: p.left,
              filter: 'blur(0.8px)',
            }}
          >
            {p.symbol}
          </div>
        ))}
      </div>

      {/* Soft Vignette Overlay to maintain pristine board contrast */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,rgba(22,21,18,0.72)_88%)] pointer-events-none" />
    </div>
  );
};
