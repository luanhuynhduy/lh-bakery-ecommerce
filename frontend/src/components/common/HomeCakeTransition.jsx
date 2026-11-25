import { useEffect, useRef } from 'react';
import lhLogo from '../../assets/lh-logo.jpg';

export default function HomeCakeTransition({ active, onMidpoint, onComplete }) {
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
    const baseR = Math.max(150, Math.min(Math.min(W, H) * 0.34, 260));

    const drawCake = (r) => {
      // Đĩa sứ viền vàng đồng
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.14, 0, Math.PI * 2);
      const plateGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.2, 0, 0, r * 1.14);
      plateGrad.addColorStop(0, '#FFFFFF');
      plateGrad.addColorStop(0.84, '#F5ECE2');
      plateGrad.addColorStop(0.95, '#E4C8AE');
      plateGrad.addColorStop(1, '#C8925E');
      ctx.fillStyle = plateGrad;
      ctx.shadowColor = 'rgba(74, 44, 42, 0.22)';
      ctx.shadowBlur = 40;
      ctx.fill();
      ctx.shadowColor = 'transparent';

      // Thân bánh kem vani
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      const outerCream = ctx.createRadialGradient(-r * 0.22, -r * 0.22, r * 0.08, 0, 0, r);
      outerCream.addColorStop(0, '#FFFDF9');
      outerCream.addColorStop(0.68, '#FBF0E2');
      outerCream.addColorStop(1, '#E6CEB5');
      ctx.fillStyle = outerCream;
      ctx.fill();

      // 20 bông kem bắt sò vòng ngoài
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * Math.PI * 2;
        const px = Math.cos(a) * (r * 0.89);
        const py = Math.sin(a) * (r * 0.89);
        ctx.beginPath();
        ctx.arc(px, py, r * 0.09, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#FAEAD9';
        ctx.fill();
      }

      // 12 chiếc macaron xen kẽ
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2 + 0.12;
        ctx.save();
        ctx.translate(Math.cos(a) * (r * 0.72), Math.sin(a) * (r * 0.72));
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.08, r * 0.052, 0, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#F4A9B8' : '#D99B66';
        ctx.fill();
        ctx.restore();
      }

      // Tầng giữa phủ kem dâu
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
      const midGrad = ctx.createRadialGradient(-r * 0.1, -r * 0.1, r * 0.05, 0, 0, r * 0.58);
      midGrad.addColorStop(0, '#FFF0F3');
      midGrad.addColorStop(0.7, '#F8C5D0');
      midGrad.addColorStop(1, '#E692A3');
      ctx.fillStyle = midGrad;
      ctx.fill();

      // 8 quả dâu tây
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        ctx.save();
        ctx.translate(Math.cos(a) * (r * 0.41), Math.sin(a) * (r * 0.41));
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.1);
        ctx.bezierCurveTo(r * 0.095, -r * 0.06, r * 0.08, r * 0.08, 0, r * 0.1);
        ctx.bezierCurveTo(-r * 0.08, r * 0.08, -r * 0.095, -r * 0.06, 0, -r * 0.1);
        ctx.fillStyle = '#E0485C';
        ctx.fill();
        ctx.restore();
      }

      // Logo LH ở tâm bánh
      const badgeR = r * 0.21;
      ctx.beginPath();
      ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDF9';
      ctx.fill();

      const img = logoImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, badgeR - 2, 0, Math.PI * 2);
        ctx.clip();
        const imgSize = badgeR * 3.1;
        ctx.drawImage(img, -imgSize / 2, -imgSize / 2, imgSize, imgSize);
        ctx.restore();
      } else {
        ctx.fillStyle = '#4A2C2A';
        ctx.font = `700 ${Math.round(r * 0.11)}px "Playfair Display", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('LH', 0, 1);
      }

      ctx.beginPath();
      ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
      ctx.strokeStyle = '#C87D55';
      ctx.lineWidth = 3;
      ctx.stroke();
    };

    const DURATION = 960; // ms
    const startTime = performance.now();
    let switched = false;
    let animId;

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const easeInCubic = (t) => t * t * t;

    const frame = (now) => {
      const t = Math.min(1, (now - startTime) / DURATION);
      ctx.clearRect(0, 0, W, H);

      // Chuyển sang Trang chủ ngay khi bánh phóng to qua chính giữa
      if (!switched && t >= 0.45) {
        switched = true;
        callbacksRef.current.onMidpoint?.();
      }

      // Giai đoạn 1 (0 -> 0.45): Hiện ra và lớn lên
      // Giai đoạn 2 (0.45 -> 1): Tiếp tục phóng to mạnh và biến mất dần
      let scale;
      let cakeAlpha;
      let bgAlpha;

      if (t < 0.45) {
        const p = t / 0.45;
        scale = 0.25 + easeOutCubic(p) * 0.85; // 0.25 -> 1.1
        cakeAlpha = Math.min(1, p * 2.2);
        bgAlpha = Math.min(0.92, p * 1.4);
      } else {
        const p = (t - 0.45) / 0.55;
        scale = 1.1 + easeInCubic(p) * 1.35; // 1.1 -> 2.45
        cakeAlpha = Math.max(0, 1 - Math.pow(p, 1.35));
        bgAlpha = Math.max(0, 0.92 * (1 - p));
      }

      ctx.fillStyle = `rgba(252, 247, 241, ${bgAlpha})`;
      ctx.fillRect(0, 0, W, H);

      if (cakeAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = cakeAlpha;
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        drawCake(baseR);
        ctx.restore();
      }

      if (t < 1) {
        animId = requestAnimationFrame(frame);
      } else {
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