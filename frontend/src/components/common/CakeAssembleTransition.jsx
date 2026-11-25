import { useEffect, useRef } from 'react';
import lhLogo from '../../assets/lh-logo.jpg';

const SLICE_COUNT = 8;

export default function CakeAssembleTransition({ active, onMidpoint, onComplete }) {
  const canvasRef = useRef(null);
  const logoImgRef = useRef(null);
  const callbacksRef = useRef({ onMidpoint, onComplete });

  useEffect(() => {
    callbacksRef.current = { onMidpoint, onComplete };
  }, [onMidpoint, onComplete]);

  useEffect(() => {
    const img = new Image();
    img.src = lhLogo;
    img.onload = () => {
      logoImgRef.current = img;
    };
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = W / 2;
    const cy = H / 2;
    const cakeR = Math.max(130, Math.min(Math.min(W, H) * 0.27, 210));

    // Vẽ sẵn chiếc bánh kem hoàn chỉnh lên offscreen canvas để cắt 8 mảnh mượt ở 60fps
    const offSize = Math.ceil(cakeR * 2.6);
    const halfOff = offSize / 2;
    const offCanvas = document.createElement('canvas');
    offCanvas.width = offSize * dpr;
    offCanvas.height = offSize * dpr;
    const offCtx = offCanvas.getContext('2d');
    offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawCompleteCake = (c, x, y, r) => {
      c.save();
      c.translate(x, y);

      // 1. Đĩa sứ viền vàng đồng
      c.beginPath();
      c.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      const plateGrad = c.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.25, 0, 0, r * 1.15);
      plateGrad.addColorStop(0, '#FFFFFF');
      plateGrad.addColorStop(0.86, '#F4EAE0');
      plateGrad.addColorStop(0.96, '#E4C8AE');
      plateGrad.addColorStop(1, '#C8925E');
      c.fillStyle = plateGrad;
      c.fill();

      c.beginPath();
      c.arc(0, 0, r * 1.08, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(200, 125, 85, 0.4)';
      c.lineWidth = 1.8;
      c.stroke();

      // 2. Thân bánh phủ kem vani
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      const creamGrad = c.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
      creamGrad.addColorStop(0, '#FFFDF9');
      creamGrad.addColorStop(0.7, '#FBF0E2');
      creamGrad.addColorStop(1, '#E7CEB5');
      c.fillStyle = creamGrad;
      c.fill();

      // 3. Viền 16 bông kem bắt sò
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const px = Math.cos(a) * (r * 0.87);
        const py = Math.sin(a) * (r * 0.87);
        c.beginPath();
        c.arc(px, py, r * 0.105, 0, Math.PI * 2);
        const pip = c.createRadialGradient(px - 2, py - 2, 1.5, px, py, r * 0.11);
        pip.addColorStop(0, '#FFFFFF');
        pip.addColorStop(0.75, '#FAEAD9');
        pip.addColorStop(1, '#E2C3A5');
        c.fillStyle = pip;
        c.fill();
      }

      // 4. Vòng sốt dâu hồng phấn
      c.beginPath();
      c.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      const berry = c.createRadialGradient(0, 0, r * 0.08, 0, 0, r * 0.62);
      berry.addColorStop(0, '#FFEFF2');
      berry.addColorStop(0.75, '#F7C4CE');
      berry.addColorStop(1, '#E692A3');
      c.fillStyle = berry;
      c.fill();

      // 5. 8 quả dâu tây + lá bạc hà (mỗi mảnh bánh giữ trọn 1 quả dâu)
      for (let i = 0; i < SLICE_COUNT; i += 1) {
        const a = ((i + 0.5) / SLICE_COUNT) * Math.PI * 2;
        const sx = Math.cos(a) * (r * 0.42);
        const sy = Math.sin(a) * (r * 0.42);

        c.save();
        c.translate(Math.cos(a + 0.22) * (r * 0.48), Math.sin(a + 0.22) * (r * 0.48));
        c.rotate(a + 0.9);
        c.beginPath();
        c.ellipse(0, 0, r * 0.075, r * 0.035, 0, 0, Math.PI * 2);
        c.fillStyle = '#4B8C62';
        c.fill();
        c.restore();

        c.save();
        c.translate(sx, sy);
        c.rotate(a + Math.PI / 2);
        c.beginPath();
        c.moveTo(0, -r * 0.11);
        c.bezierCurveTo(r * 0.1, -r * 0.06, r * 0.085, r * 0.085, 0, r * 0.11);
        c.bezierCurveTo(-r * 0.085, r * 0.085, -r * 0.1, -r * 0.06, 0, -r * 0.11);
        c.fillStyle = '#E0485C';
        c.fill();

        c.beginPath();
        c.ellipse(0, r * 0.01, r * 0.034, r * 0.055, 0, 0, Math.PI * 2);
        c.fillStyle = '#FCD6DD';
        c.fill();

        c.beginPath();
        c.arc(0, -r * 0.095, r * 0.028, 0, Math.PI * 2);
        c.fillStyle = '#3A744E';
        c.fill();
        c.restore();
      }

      // 6. Huy hiệu logo LH chính giữa
      const badgeR = r * 0.22;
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
        c.font = `700 ${Math.round(r * 0.11)}px "Playfair Display", Georgia, serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('LH', 0, 1);
      }

      c.beginPath();
      c.arc(0, 0, badgeR, 0, Math.PI * 2);
      c.strokeStyle = '#C87D55';
      c.lineWidth = 2.5;
      c.stroke();

      c.restore();
    };

    drawCompleteCake(offCtx, halfOff, halfOff, cakeR);

    // Khởi tạo vị trí phân tán ban đầu cho từng mảnh bánh
    const slices = Array.from({ length: SLICE_COUNT }, (_, i) => {
      const startAngle = (i / SLICE_COUNT) * Math.PI * 2;
      const endAngle = ((i + 1) / SLICE_COUNT) * Math.PI * 2;
      const midAngle = (startAngle + endAngle) / 2;
      return {
        startAngle,
        endAngle,
        midAngle,
        startDist: Math.max(W, H) * 0.42 + (i % 2) * 70,
        startRot: (i % 2 === 0 ? 1 : -1) * 0.72,
        delay: i * 0.022,
      };
    });

    // Hạt kem & cốm màu bắn bung ra ở giai đoạn cuối
    const confetti = [];
    const confettiColors = ['#FFF9F2', '#F7C7D0', '#E0485C', '#D4A373', '#FFE0A3', '#52946B', '#C87D55'];
    let burstSpawned = false;

    const spawnBurstParticles = () => {
      for (let i = 0; i < 75; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const speed = 5 + Math.random() * 14;
        confetti.push({
          x: cx + Math.cos(a) * (cakeR * (0.2 + Math.random() * 0.75)),
          y: cy + Math.sin(a) * (cakeR * (0.2 + Math.random() * 0.75)),
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          r: 3 + Math.random() * 6.5,
          color: confettiColors[Math.floor(Math.random() * confettiColors.length)],
          life: 1,
        });
      }
    };

    const easeOutBack = (t) => {
      const c1 = 1.25;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    };
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    const DURATION = 1380; // Tổng thời lượng (ms)
    const ASSEMBLE_END = 0.54;
    const HOLD_END = 0.67;
    const startTime = performance.now();
    let switched = false;
    let animId;

    const frame = (now) => {
      const rawT = Math.min(1, (now - startTime) / DURATION);
      ctx.clearRect(0, 0, W, H);

      // Đổi sang Trang Thiết kế bánh ngay trước khoảnh khắc bánh bung mở
      if (!switched && rawT >= 0.63) {
        switched = true;
        callbacksRef.current.onMidpoint?.();
      }

      if (rawT < ASSEMBLE_END) {
        // GIAI ĐOẠN 1: Các mảnh bánh bay từ xung quanh ghép lại thành chiếc bánh kem
        const phaseT = rawT / ASSEMBLE_END;
        const veilAlpha = Math.min(0.95, phaseT * 1.45);
        ctx.fillStyle = `rgba(252, 247, 241, ${veilAlpha})`;
        ctx.fillRect(0, 0, W, H);

        slices.forEach((sl) => {
          const localT = Math.max(0, Math.min(1, (phaseT - sl.delay) / (1 - sl.delay)));
          const eased = easeOutBack(localT);
          const remaining = 1 - eased;

          const x = cx + Math.cos(sl.midAngle) * sl.startDist * remaining;
          const y = cy + Math.sin(sl.midAngle) * sl.startDist * remaining;
          const rot = sl.startRot * remaining;

          ctx.save();
          ctx.globalAlpha = Math.min(1, localT * 2.2);
          ctx.translate(x, y);
          ctx.rotate(rot);

          // Đổ bóng nhẹ cho từng mảnh đang bay
          ctx.shadowColor = 'rgba(74, 44, 42, 0.16)';
          ctx.shadowBlur = 16 * Math.max(0, remaining);
          ctx.shadowOffsetY = 8 * Math.max(0, remaining);

          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, halfOff, sl.startAngle, sl.endAngle);
          ctx.closePath();
          ctx.clip();

          ctx.drawImage(offCanvas, -halfOff, -halfOff, offSize, offSize);

          // Viền kem cắt trắng ở cạnh lát bánh, mờ dần khi các mảnh khít lại
          if (remaining > 0.04) {
            ctx.strokeStyle = `rgba(255, 250, 244, ${Math.min(0.9, remaining * 1.3)})`;
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }

          ctx.restore();
        });
      } else if (rawT < HOLD_END) {
        // GIAI ĐOẠN 2: Chiếc bánh hoàn chỉnh khóa khớp, nhún nhẹ & lóe sáng chuẩn bị bung
        const holdT = (rawT - ASSEMBLE_END) / (HOLD_END - ASSEMBLE_END);
        const pulseScale = 1 + Math.sin(holdT * Math.PI) * 0.09;

        ctx.fillStyle = 'rgba(252, 247, 241, 0.96)';
        ctx.fillRect(0, 0, W, H);

        // Vòng sáng hồng-vàng tỏa ra khi bánh vừa ghép xong
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, cakeR * (1.12 + holdT * 0.45), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(200, 125, 85, ${(1 - holdT) * 0.7})`;
        ctx.lineWidth = 6 * (1 - holdT);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(pulseScale, pulseScale);
        ctx.shadowColor = 'rgba(74, 44, 42, 0.22)';
        ctx.shadowBlur = 32;
        ctx.drawImage(offCanvas, -halfOff, -halfOff, offSize, offSize);
        ctx.restore();
      } else {
        // GIAI ĐOẠN 3: Chiếc bánh bung tròn mở toang ra Trang Thiết kế bánh
        if (!burstSpawned) {
          burstSpawned = true;
          spawnBurstParticles();
        }

        const burstT = (rawT - HOLD_END) / (1 - HOLD_END);
        const easedBurst = easeOutCubic(burstT);
        const maxRadius = Math.hypot(W, H) * 0.65;
        const holeR = easedBurst * maxRadius;

        // Màn kem mở lỗ tròn từ tâm bánh ra toàn màn hình (evenodd) để lộ trang mới
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.arc(cx, cy, Math.max(0, holeR), 0, Math.PI * 2, true);
        ctx.fillStyle = `rgba(252, 247, 241, ${Math.max(0, 0.96 * (1 - burstT * 0.7))})`;
        ctx.fill('evenodd');
        ctx.restore();

        // Viền sóng kem dâu bung rộng theo vòng mở
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, holeR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(247, 199, 208, ${Math.max(0, (1 - burstT) * 0.95)})`;
        ctx.lineWidth = Math.max(2, 26 * (1 - burstT));
        ctx.stroke();
        ctx.restore();

        // Chiếc bánh phóng lớn rồi tan mờ ngay khi bung
        const cakeFade = Math.max(0, 1 - burstT * 1.9);
        if (cakeFade > 0) {
          const popScale = 1.05 + easedBurst * 0.65;
          ctx.save();
          ctx.globalAlpha = cakeFade;
          ctx.translate(cx, cy);
          ctx.scale(popScale, popScale);
          ctx.drawImage(offCanvas, -halfOff, -halfOff, offSize, offSize);
          ctx.restore();
        }

        // Vụn kem & cốm màu bắn tung tóe khắp màn hình
        confetti.forEach((p) => {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.95;
          p.vy *= 0.95;
          p.life -= 0.032;
          if (p.life <= 0) return;
          ctx.save();
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fill();
          ctx.restore();
        });
      }

      if (rawT < 1) {
        animId = requestAnimationFrame(frame);
      } else {
        if (!switched) {
          switched = true;
          callbacksRef.current.onMidpoint?.();
        }
        callbacksRef.current.onComplete?.();
      }
    };

    animId = requestAnimationFrame(frame);

    return () => cancelAnimationFrame(animId);
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[70] h-full w-full"
    />
  );
}