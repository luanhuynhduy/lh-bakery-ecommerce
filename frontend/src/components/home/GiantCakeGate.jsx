import { useEffect, useRef, useState } from 'react';
import lhLogo from '../../assets/lh-logo.jpg';

export default function GiantCakeGate({ onEnterHome }) {
  const canvasRef = useRef(null);
  const logoImgRef = useRef(null);
  const onEnterRef = useRef(onEnterHome);
  const [isOpening, setIsOpening] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    onEnterRef.current = onEnterHome;
  }, [onEnterHome]);

  useEffect(() => {
    const img = new Image();
    img.src = lhLogo;
    img.onload = () => {
      logoImgRef.current = img;
    };
  }, []);

  const stateRef = useRef({
    introProgress: 0, // 0 -> 1: hiệu ứng bánh lớn dần từ giữa trung tâm
    isDragging: false,
    hasMovedFar: false,
    isSliced: false,
    sliceAngle: -0.22,
    aimAngle: -0.22,
    splitProgress: 0,
    slashFlash: 0,
    pulse: 0,
    trail: [],
    particles: [],
    dragStart: null,
    crossedCenter: false,
  });

  useEffect(() => {
    const timer = setTimeout(() => setShowPrompt(true), 420);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let animId;
    let W;
    let H;
    let cx;
    let cy;
    let giantR;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W / 2;
      cy = H / 2 - 12;
      giantR = Math.max(185, Math.min(Math.min(W, H) * 0.4, 315));
    };

    const playSliceSound = () => {
      try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const len = Math.floor(audioCtx.sampleRate * 0.28);
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
        }
        const src = audioCtx.createBufferSource();
        src.buffer = buf;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, audioCtx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(280, audioCtx.currentTime + 0.24);

        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.26);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        src.start();
      } catch (_) {}
    };

    const spawnCrumbs = (angle) => {
      const colors = ['#FFF9F2', '#F7C7D0', '#E0485C', '#D4A373', '#FFE5B4', '#52946B', '#C87D55'];
      for (let i = 0; i < 75; i++) {
        const t = (Math.random() - 0.5) * giantR * 2.1;
        const perp = angle + (Math.random() > 0.5 ? Math.PI / 2 : -Math.PI / 2);
        const speed = 3 + Math.random() * 9;
        stateRef.current.particles.push({
          x: cx + Math.cos(angle) * t,
          y: cy + Math.sin(angle) * t,
          vx: Math.cos(perp + (Math.random() - 0.5) * 0.9) * speed,
          vy: Math.sin(perp + (Math.random() - 0.5) * 0.9) * speed,
          r: 3 + Math.random() * 6,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 1,
        });
      }
    };

    const executeSlice = (angle) => {
      const s = stateRef.current;
      if (s.isSliced || s.introProgress < 0.65) return;
      s.isSliced = true;
      s.isDragging = false;
      s.sliceAngle = angle;
      s.slashFlash = 1;
      setIsOpening(true);
      playSliceSound();
      spawnCrumbs(angle);
      setTimeout(() => {
        if (onEnterRef.current) onEnterRef.current();
      }, 720);
    };

    const drawGiantCake = (c, x, y, r, pulse) => {
      c.save();
      c.translate(x, y);

      // Đĩa bánh khổng lồ
      c.beginPath();
      c.arc(0, 0, r * 1.14, 0, Math.PI * 2);
      const plateGrad = c.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.2, 0, 0, r * 1.14);
      plateGrad.addColorStop(0, '#FFFFFF');
      plateGrad.addColorStop(0.84, '#F5ECE2');
      plateGrad.addColorStop(0.95, '#E4C8AE');
      plateGrad.addColorStop(1, '#C8925E');
      c.fillStyle = plateGrad;
      c.shadowColor = 'rgba(74, 44, 42, 0.28)';
      c.shadowBlur = 48;
      c.shadowOffsetY = 18;
      c.fill();
      c.shadowColor = 'transparent';

      c.beginPath();
      c.arc(0, 0, r * 1.07, 0, Math.PI * 2);
      c.setLineDash([4, 6]);
      c.strokeStyle = 'rgba(200, 125, 85, 0.45)';
      c.lineWidth = 2;
      c.stroke();
      c.setLineDash([]);

      // Thân bánh kem vani
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      const outerCream = c.createRadialGradient(-r * 0.22, -r * 0.22, r * 0.08, 0, 0, r);
      outerCream.addColorStop(0, '#FFFDF9');
      outerCream.addColorStop(0.68, '#FBF0E2');
      outerCream.addColorStop(1, '#E6CEB5');
      c.fillStyle = outerCream;
      c.fill();

      // 24 bông kem bắt sò vòng ngoài
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const px = Math.cos(a) * (r * 0.89);
        const py = Math.sin(a) * (r * 0.89);
        c.beginPath();
        c.arc(px, py, r * 0.085, 0, Math.PI * 2);
        const g = c.createRadialGradient(px - 3, py - 3, 2, px, py, r * 0.09);
        g.addColorStop(0, '#FFFFFF');
        g.addColorStop(0.75, '#FAEAD9');
        g.addColorStop(1, '#DEC0A3');
        c.fillStyle = g;
        c.fill();

        if (i % 2 === 0) {
          c.beginPath();
          c.arc(px, py, r * 0.022, 0, Math.PI * 2);
          c.fillStyle = '#E09F5A';
          c.fill();
        }
      }

      // 12 chiếc macaron xen kẽ
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.12;
        c.save();
        c.translate(Math.cos(a) * (r * 0.72), Math.sin(a) * (r * 0.72));
        c.rotate(a + Math.PI / 2);
        c.beginPath();
        c.ellipse(0, 0, r * 0.08, r * 0.052, 0, 0, Math.PI * 2);
        c.fillStyle = i % 2 === 0 ? '#F4A9B8' : '#D99B66';
        c.fill();
        c.beginPath();
        c.ellipse(0, 0, r * 0.072, r * 0.015, 0, 0, Math.PI * 2);
        c.fillStyle = '#FFF8F0';
        c.fill();
        c.restore();
      }

      // Tầng giữa phủ kem dâu
      c.beginPath();
      c.arc(0, 0, r * 0.58, 0, Math.PI * 2);
      const midGrad = c.createRadialGradient(-r * 0.1, -r * 0.1, r * 0.05, 0, 0, r * 0.58);
      midGrad.addColorStop(0, '#FFF0F3');
      midGrad.addColorStop(0.7, '#F8C5D0');
      midGrad.addColorStop(1, '#E692A3');
      c.fillStyle = midGrad;
      c.fill();

      // 8 quả dâu tây + lá bạc hà
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        c.save();
        c.translate(Math.cos(a + 0.25) * (r * 0.46), Math.sin(a + 0.25) * (r * 0.46));
        c.rotate(a + 0.8);
        c.beginPath();
        c.ellipse(0, 0, r * 0.07, r * 0.032, 0, 0, Math.PI * 2);
        c.fillStyle = '#4B8C62';
        c.fill();
        c.restore();

        c.save();
        c.translate(Math.cos(a) * (r * 0.41), Math.sin(a) * (r * 0.41));
        c.rotate(a + Math.PI / 2);
        c.beginPath();
        c.moveTo(0, -r * 0.1);
        c.bezierCurveTo(r * 0.095, -r * 0.06, r * 0.08, r * 0.08, 0, r * 0.1);
        c.bezierCurveTo(-r * 0.08, r * 0.08, -r * 0.095, -r * 0.06, 0, -r * 0.1);
        c.fillStyle = '#E0485C';
        c.fill();
        c.beginPath();
        c.ellipse(0, r * 0.01, r * 0.032, r * 0.052, 0, 0, Math.PI * 2);
        c.fillStyle = '#FCD5DC';
        c.fill();
        c.beginPath();
        c.arc(0, -r * 0.085, r * 0.028, 0, Math.PI * 2);
        c.fillStyle = '#3A744E';
        c.fill();
        c.restore();
      }

      // 4 ngọn nến sáng
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const nx = Math.cos(a) * (r * 0.26);
        const ny = Math.sin(a) * (r * 0.26);
        c.beginPath();
        c.arc(nx, ny, r * 0.036, 0, Math.PI * 2);
        c.fillStyle = '#FFF7D6';
        c.shadowColor = '#FFAD33';
        c.shadowBlur = 8 + Math.sin(pulse * 2 + i) * 3;
        c.fill();
        c.shadowBlur = 0;
        c.beginPath();
        c.arc(nx, ny, r * 0.018, 0, Math.PI * 2);
        c.fillStyle = '#FF8C1A';
        c.fill();
      }

      // Logo LH ở tâm bánh
      const badgeR = r * 0.2;
      c.save();
      c.beginPath();
      c.arc(0, 0, badgeR, 0, Math.PI * 2);
      c.fillStyle = '#FFFDF9';
      c.fill();

      const img = logoImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        c.save();
        c.beginPath();
        c.arc(0, 0, badgeR - 2, 0, Math.PI * 2);
        c.clip();
        const imgSize = badgeR * 3.1;
        c.drawImage(img, -imgSize / 2, -imgSize / 2, imgSize, imgSize);
        c.restore();
      } else {
        c.fillStyle = '#4A2C2A';
        c.font = `700 ${Math.round(r * 0.1)}px "Playfair Display", Georgia, serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('LH', 0, 1);
      }

      c.beginPath();
      c.arc(0, 0, badgeR, 0, Math.PI * 2);
      c.strokeStyle = '#C87D55';
      c.lineWidth = 3;
      c.stroke();
      c.restore();

      c.restore();
    };

    const drawCutGuide = (scale) => {
      const s = stateRef.current;
      const len = giantR * 1.22 * scale;
      const alpha = (0.55 + Math.sin(s.pulse) * 0.25) * scale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.aimAngle);
      ctx.beginPath();
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -s.pulse * 16;
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.strokeStyle = `rgba(224, 72, 92, ${alpha})`;
      ctx.lineWidth = 3;
      ctx.stroke();

      const runner = ((s.pulse * 55) % (len * 2)) - len;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(runner, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#E0485C';
      ctx.fill();
      ctx.restore();
    };

    const getPos = (e) => {
      if (e.touches && e.touches.length) {
        return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
      return { x: e.clientX, y: e.clientY };
    };

    const handleStart = (e) => {
      const s = stateRef.current;
      if (s.isSliced || s.introProgress < 0.65) return;
      const pos = getPos(e);
      s.isDragging = true;
      s.hasMovedFar = false;
      s.crossedCenter = false;
      s.dragStart = pos;
      s.trail = [{ ...pos, life: 1 }];
    };

    const handleMove = (e) => {
      const s = stateRef.current;
      const pos = getPos(e);
      const dist = Math.hypot(pos.x - cx, pos.y - cy);
      if (!s.isSliced && !s.isDragging && dist <= giantR * 1.15 && dist > 20) {
        s.aimAngle = Math.atan2(pos.y - cy, pos.x - cx);
      }

      if (!s.isDragging || s.isSliced) return;
      s.trail.push({ ...pos, life: 1 });
      if (s.trail.length > 26) s.trail.shift();

      if (dist < giantR * 0.65) s.crossedCenter = true;
      const dragDist = Math.hypot(pos.x - s.dragStart.x, pos.y - s.dragStart.y);
      if (dragDist > 22) s.hasMovedFar = true;

      if (s.crossedCenter && dragDist > giantR * 0.85 && dist > giantR * 0.5) {
        executeSlice(Math.atan2(pos.y - s.dragStart.y, pos.x - s.dragStart.x));
      }
    };

    const handleEnd = (e) => {
      const s = stateRef.current;
      if (!s.isDragging || s.isSliced) {
        s.isDragging = false;
        return;
      }
      const pos = e.changedTouches?.length
        ? { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY }
        : { x: e.clientX, y: e.clientY };
      if (!s.hasMovedFar && Math.hypot(pos.x - cx, pos.y - cy) <= giantR * 1.15) {
        executeSlice(s.aimAngle);
      }
      s.isDragging = false;
    };

    // Hàm easeOutBack tạo cảm giác chiếc bánh nở lớn dần mượt mà từ tâm màn hình
    const easeOutBack = (t) => {
      const c1 = 1.35;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    };

    const render = () => {
      const s = stateRef.current;
      s.pulse += 0.05;
      if (s.introProgress < 1) {
        s.introProgress = Math.min(1, s.introProgress + 0.022);
      }
      const currentScale = Math.max(0.04, easeOutBack(s.introProgress));

      ctx.clearRect(0, 0, W, H);

      if (!s.isSliced) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(currentScale, currentScale);
        drawGiantCake(ctx, 0, 0, giantR, s.pulse);
        ctx.restore();

        if (s.introProgress > 0.75) {
          drawCutGuide(Math.min(1, (s.introProgress - 0.75) * 4));
        }
      } else {
        s.splitProgress = Math.min(1, s.splitProgress + 0.034);
        const ease = 1 - Math.pow(1 - s.splitProgress, 3);
        const sep = ease * Math.max(W, H) * 0.72;
        const rot = ease * 0.18;
        const maxB = Math.max(W, H) * 1.5;

        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(s.sliceAngle);
          ctx.translate(0, side === 1 ? sep : -sep);
          ctx.rotate(side === 1 ? rot : -rot);

          ctx.beginPath();
          if (side === 1) ctx.rect(-maxB, 0, maxB * 2, maxB);
          else ctx.rect(-maxB, -maxB, maxB * 2, maxB);
          ctx.clip();

          ctx.rotate(-s.sliceAngle);
          drawGiantCake(ctx, 0, 0, giantR, s.pulse);
          ctx.restore();
        });

        if (s.slashFlash > 0) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(s.sliceAngle);
          ctx.beginPath();
          ctx.moveTo(-giantR * 1.5, 0);
          ctx.lineTo(giantR * 1.5, 0);
          ctx.strokeStyle = `rgba(255, 255, 255, ${s.slashFlash})`;
          ctx.lineWidth = 7 * s.slashFlash;
          ctx.lineCap = 'round';
          ctx.shadowColor = '#E0485C';
          ctx.shadowBlur = 20;
          ctx.stroke();
          ctx.restore();
          s.slashFlash = Math.max(0, s.slashFlash - 0.045);
        }
      }

      if (s.trail.length > 1) {
        for (let i = 1; i < s.trail.length; i++) {
          const p1 = s.trail[i - 1];
          const p2 = s.trail[i];
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = `rgba(224, 72, 92, ${p2.life * 0.85})`;
          ctx.lineWidth = (i / s.trail.length) * 8;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        s.trail.forEach((p) => { p.life -= 0.065; });
        s.trail = s.trail.filter((p) => p.life > 0);
      }

      s.particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= 0.018;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fill();
        ctx.globalAlpha = 1;
      });
      s.particles = s.particles.filter((p) => p.life > 0);

      animId = requestAnimationFrame(render);
    };

    resize();
    render();

    window.addEventListener('resize', resize);
    canvas.addEventListener('mousedown', handleStart);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleEnd);
    canvas.addEventListener('touchstart', handleStart, { passive: true });
    window.addEventListener('touchmove', handleMove, { passive: true });
    window.addEventListener('touchend', handleEnd);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('mousedown', handleStart);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleEnd);
      canvas.removeEventListener('touchstart', handleStart);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleEnd);
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden bg-[#4A2C2A]/25 backdrop-blur-[4px] transition-opacity duration-700 select-none ${
        isOpening ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <canvas ref={canvasRef} className="fixed inset-0 z-10 h-full w-full cursor-pointer touch-none" />

      {/* Duy nhất 1 dòng yêu cầu người dùng cắt bánh */}
      <div
        className={`pointer-events-none fixed right-4 bottom-8 left-4 z-20 flex justify-center transition-all duration-500 ${
          showPrompt && !isOpening ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        }`}
      >
        <p className="rounded-full border border-[#EAD5C2] bg-[#FCF7F1]/95 px-6 py-2.5 font-serif text-base font-bold text-[#4A2C2A] shadow-lg sm:text-lg">
          Bấm hoặc kéo chuột cắt chiếc bánh để vào trang chủ
        </p>
      </div>
    </div>
  );
}