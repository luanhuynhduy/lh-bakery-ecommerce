import { useEffect, useRef } from 'react';

export default function CakeSliceCanvas({ isUnlocked, onUnlock, resetKey, logoSrc }) {
  const canvasRef = useRef(null);
  const logoImgRef = useRef(null);
  const onUnlockRef = useRef(onUnlock);

  useEffect(() => {
    onUnlockRef.current = onUnlock;
  }, [onUnlock]);

  const stateRef = useRef({
    isDragging: false,
    hasMovedFar: false,
    isSliced: false,
    sliceAngle: -0.38,
    aimAngle: -0.38,
    splitProgress: 0,
    slashFlash: 0,
    pulse: 0,
    isHoveringCake: false,
    trail: [],
    particles: [],
    dragStart: null,
    crossedCenter: false,
  });

  useEffect(() => {
    if (!logoSrc) {
      logoImgRef.current = null;
      return;
    }
    const img = new Image();
    img.src = logoSrc;
    img.onload = () => {
      logoImgRef.current = img;
    };
  }, [logoSrc]);

  useEffect(() => {
    const s = stateRef.current;
    if (isUnlocked && !s.isSliced) {
      s.isSliced = true;
      s.sliceAngle = -0.38;
      s.slashFlash = 1;
    } else if (!isUnlocked) {
      s.isSliced = false;
      s.splitProgress = 0;
      s.slashFlash = 0;
      s.trail = [];
      s.particles = [];
    }
  }, [isUnlocked, resetKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let animId;
    let W;
    let H;
    let cx;
    let cy;
    let cakeR;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W / 2;
      cy = H / 2 - 14;
      cakeR = Math.max(120, Math.min(Math.min(W, H) * 0.25, 178));
    };

    const playSliceSound = () => {
      try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const len = Math.floor(audioCtx.sampleRate * 0.22);
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
        }
        const src = audioCtx.createBufferSource();
        src.buffer = buf;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1600, audioCtx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(380, audioCtx.currentTime + 0.19);

        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.28, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.21);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        src.start();
      } catch (_) {
        // Bỏ qua nếu trình duyệt chặn audio trước khi tương tác
      }
    };

    const spawnCrumbs = (angle) => {
      const colors = ['#FFF9F2', '#F7D9C4', '#E05A6D', '#F3B6C0', '#D99B66', '#4F8A5B'];
      for (let i = 0; i < 42; i++) {
        const t = (Math.random() - 0.5) * cakeR * 1.9;
        const perp = angle + (Math.random() > 0.5 ? Math.PI / 2 : -Math.PI / 2);
        const speed = 2 + Math.random() * 5.8;
        stateRef.current.particles.push({
          x: cx + Math.cos(angle) * t,
          y: cy + Math.sin(angle) * t,
          vx: Math.cos(perp + (Math.random() - 0.5) * 0.85) * speed,
          vy: Math.sin(perp + (Math.random() - 0.5) * 0.85) * speed,
          r: 2.5 + Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 1,
        });
      }
    };

    const executeSlice = (angle) => {
      const s = stateRef.current;
      if (s.isSliced) return;
      s.isSliced = true;
      s.isDragging = false;
      s.sliceAngle = angle;
      s.slashFlash = 1;
      playSliceSound();
      spawnCrumbs(angle);
      setTimeout(() => {
        if (onUnlockRef.current) onUnlockRef.current();
      }, 360);
    };

    const drawCreamCake = (c, x, y, r) => {
      c.save();
      c.translate(x, y);

      // 1. Đĩa sứ trắng viền vàng champagne
      c.beginPath();
      c.arc(0, 0, r * 1.18, 0, Math.PI * 2);
      const plateGrad = c.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.3, 0, 0, r * 1.18);
      plateGrad.addColorStop(0, '#FFFFFF');
      plateGrad.addColorStop(0.86, '#F4ECE4');
      plateGrad.addColorStop(0.96, '#E8D5C4');
      plateGrad.addColorStop(1, '#D4A373');
      c.fillStyle = plateGrad;
      c.shadowColor = 'rgba(74, 44, 42, 0.16)';
      c.shadowBlur = 32;
      c.shadowOffsetY = 14;
      c.fill();
      c.shadowColor = 'transparent';

      c.beginPath();
      c.arc(0, 0, r * 1.1, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(200, 125, 85, 0.35)';
      c.lineWidth = 1.5;
      c.stroke();

      // 2. Thân bánh phủ kem tươi
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      const creamGrad = c.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r);
      creamGrad.addColorStop(0, '#FFFDF9');
      creamGrad.addColorStop(0.68, '#FDF3E7');
      creamGrad.addColorStop(1, '#EEDAC5');
      c.fillStyle = creamGrad;
      c.fill();

      // 3. Vân chà láng kem đồng tâm
      c.strokeStyle = 'rgba(217, 179, 146, 0.24)';
      c.lineWidth = 1.2;
      for (let ring = 0.28; ring <= 0.72; ring += 0.14) {
        c.beginPath();
        c.arc(0, 0, r * ring, 0, Math.PI * 2);
        c.stroke();
      }

      // 4. Viền 18 bông kem bắt sò
      const rosettes = 18;
      for (let i = 0; i < rosettes; i++) {
        const a = (i / rosettes) * Math.PI * 2;
        const px = Math.cos(a) * (r * 0.86);
        const py = Math.sin(a) * (r * 0.86);

        c.beginPath();
        c.arc(px, py, r * 0.105, 0, Math.PI * 2);
        const pipGrad = c.createRadialGradient(px - 3, py - 3, 1.5, px, py, r * 0.11);
        pipGrad.addColorStop(0, '#FFFFFF');
        pipGrad.addColorStop(0.75, '#FAEAD9');
        pipGrad.addColorStop(1, '#E4C5A8');
        c.fillStyle = pipGrad;
        c.fill();

        c.beginPath();
        c.arc(px - 1.5, py - 1.5, r * 0.032, 0, Math.PI * 2);
        c.fillStyle = '#FFFFFF';
        c.fill();
      }

      // 5. Vòng mứt dâu hồng nhạt
      c.beginPath();
      c.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      const berryRing = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.56);
      berryRing.addColorStop(0, '#FCE4E8');
      berryRing.addColorStop(0.78, '#F6C2CC');
      berryRing.addColorStop(1, '#E997A6');
      c.fillStyle = berryRing;
      c.fill();

      // 6. 6 quả dâu tây tươi + lá bạc hà
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const sx = Math.cos(a) * (r * 0.36);
        const sy = Math.sin(a) * (r * 0.36);

        c.save();
        c.translate(Math.cos(a + 0.32) * (r * 0.43), Math.sin(a + 0.32) * (r * 0.43));
        c.rotate(a + 0.9);
        c.beginPath();
        c.ellipse(0, 0, r * 0.085, r * 0.04, 0, 0, Math.PI * 2);
        c.fillStyle = '#52946B';
        c.fill();
        c.restore();

        c.save();
        c.translate(sx, sy);
        c.rotate(a + Math.PI / 2);

        c.beginPath();
        c.moveTo(0, -r * 0.13);
        c.bezierCurveTo(r * 0.12, -r * 0.08, r * 0.1, r * 0.1, 0, r * 0.13);
        c.bezierCurveTo(-r * 0.1, r * 0.1, -r * 0.12, -r * 0.08, 0, -r * 0.13);
        c.fillStyle = '#E0485C';
        c.fill();

        c.beginPath();
        c.ellipse(0, r * 0.01, r * 0.042, r * 0.068, 0, 0, Math.PI * 2);
        c.fillStyle = '#FAD4DA';
        c.fill();

        c.beginPath();
        c.arc(0, -r * 0.11, r * 0.035, 0, Math.PI * 2);
        c.fillStyle = '#3E7A53';
        c.fill();
        c.restore();
      }

      // 7. Hạt ngọc trai đường trắng
      const pearls = [
        [0.64, -0.18],
        [-0.62, 0.24],
        [0.22, 0.65],
        [-0.28, -0.62],
        [0.52, 0.44],
        [-0.52, -0.44],
      ];
      pearls.forEach(([px, py]) => {
        c.beginPath();
        c.arc(px * r, py * r, r * 0.026, 0, Math.PI * 2);
        c.fillStyle = '#FFFDF9';
        c.strokeStyle = '#E5C5A8';
        c.lineWidth = 1;
        c.fill();
        c.stroke();
      });

      // 8. Đồng xu logo LH giữa bánh
      const badgeR = r * 0.21;
      c.save();
      c.beginPath();
      c.arc(0, 0, badgeR, 0, Math.PI * 2);
      c.fillStyle = '#FFFDF9';
      c.fill();

      const img = logoImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        c.save();
        c.beginPath();
        c.arc(0, 0, badgeR - 1.5, 0, Math.PI * 2);
        c.clip();
        const imgSize = badgeR * 3.1;
        c.drawImage(img, -imgSize / 2, -imgSize / 2, imgSize, imgSize);
        c.restore();
      } else {
        c.fillStyle = '#4A2C2A';
        c.font = `700 ${Math.round(r * 0.11)}px "Playfair Display", Georgia, serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('LH', 0, 1);
      }

      c.beginPath();
      c.arc(0, 0, badgeR, 0, Math.PI * 2);
      c.strokeStyle = '#D4A373';
      c.lineWidth = 2;
      c.stroke();
      c.restore();

      c.restore();
    };

    const drawCutGuide = () => {
      const s = stateRef.current;
      s.pulse += 0.045;
      const alpha = s.isHoveringCake ? 0.85 : 0.4 + Math.sin(s.pulse) * 0.18;
      const len = cakeR * 1.38;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.aimAngle);

      ctx.beginPath();
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -s.pulse * 12;
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.strokeStyle = `rgba(200, 90, 109, ${alpha})`;
      ctx.lineWidth = s.isHoveringCake ? 2.5 : 2;
      ctx.stroke();

      const runner = ((s.pulse * 42) % (len * 2)) - len;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(runner, 0, 4.5, 0, Math.PI * 2);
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
      if (s.isSliced) return;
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
      const distToCenter = Math.hypot(pos.x - cx, pos.y - cy);
      s.isHoveringCake = distToCenter <= cakeR * 1.15;

      if (!s.isSliced && !s.isDragging && s.isHoveringCake && distToCenter > 18) {
        s.aimAngle = Math.atan2(pos.y - cy, pos.x - cx);
      }

      if (!s.isDragging || s.isSliced) return;
      s.trail.push({ ...pos, life: 1 });
      if (s.trail.length > 24) s.trail.shift();

      if (distToCenter < cakeR * 0.65) s.crossedCenter = true;

      const dragDist = Math.hypot(pos.x - s.dragStart.x, pos.y - s.dragStart.y);
      if (dragDist > 20) s.hasMovedFar = true;

      if (s.crossedCenter && dragDist > cakeR * 1.05 && distToCenter > cakeR * 0.68) {
        const ang = Math.atan2(pos.y - s.dragStart.y, pos.x - s.dragStart.x);
        executeSlice(ang);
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

      const distToCenter = Math.hypot(pos.x - cx, pos.y - cy);
      if (!s.hasMovedFar && distToCenter <= cakeR * 1.18) {
        executeSlice(s.aimAngle);
      }
      s.isDragging = false;
    };

    const render = () => {
      const s = stateRef.current;
      ctx.clearRect(0, 0, W, H);

      if (!s.isSliced) {
        drawCreamCake(ctx, cx, cy, cakeR);
        drawCutGuide();
      } else {
        s.splitProgress = Math.min(1, s.splitProgress + 0.035);
        const ease = 1 - Math.pow(1 - s.splitProgress, 3);
        const sep = ease * (Math.min(W, H) * 0.36);
        const rot = ease * 0.14;
        const maxB = Math.max(W, H);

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
          drawCreamCake(ctx, 0, 0, cakeR);
          ctx.restore();
        });

        if (s.slashFlash > 0) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(s.sliceAngle);
          ctx.beginPath();
          ctx.moveTo(-cakeR * 1.5, 0);
          ctx.lineTo(cakeR * 1.5, 0);
          ctx.strokeStyle = `rgba(224, 72, 92, ${s.slashFlash})`;
          ctx.lineWidth = 4 * s.slashFlash;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
          s.slashFlash = Math.max(0, s.slashFlash - 0.05);
        }
      }

      if (s.trail.length > 1) {
        for (let i = 1; i < s.trail.length; i++) {
          const p1 = s.trail[i - 1];
          const p2 = s.trail[i];
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = `rgba(224, 72, 92, ${p2.life * 0.75})`;
          ctx.lineWidth = (i / s.trail.length) * 6;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        s.trail.forEach((p) => {
          p.life -= 0.07;
        });
        s.trail = s.trail.filter((p) => p.life > 0);
      }

      s.particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life -= 0.022;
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
    <canvas
      ref={canvasRef}
      className={`fixed inset-0 h-full w-full touch-none transition-opacity duration-700 ${
        isUnlocked ? 'pointer-events-none z-10 opacity-30' : 'z-20 cursor-pointer opacity-100'
      }`}
    />
  );
}