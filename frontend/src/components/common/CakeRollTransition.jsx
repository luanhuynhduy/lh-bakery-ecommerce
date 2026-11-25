import { useEffect, useRef } from 'react';
import lhLogo from '../../assets/lh-logo.jpg';

export default function CakeRollTransition({ active, onMidpoint, onComplete }) {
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
    let W = window.innerWidth;
    let H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cakeR = Math.max(150, Math.min(Math.min(W, H) * 0.34, 260));
    const DURATION = 1050; // ms
    const startTime = performance.now();
    let switched = false;
    let animId;

    const crumbs = [];
    const crumbColors = ['#FFFDF9', '#F7C7D0', '#E0485C', '#D4A373', '#F5D8BA', '#52946B'];

    const drawRollingCake = (x, y, r, rot) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      // Đĩa vàng viền bánh
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
      const plateGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.2, 0, 0, r * 1.12);
      plateGrad.addColorStop(0, '#FFFFFF');
      plateGrad.addColorStop(0.86, '#F4E8DC');
      plateGrad.addColorStop(1, '#C8925E');
      ctx.fillStyle = plateGrad;
      ctx.shadowColor = 'rgba(74, 44, 42, 0.28)';
      ctx.shadowBlur = 36;
      ctx.fill();
      ctx.shadowColor = 'transparent';

      // Thân bánh kem tươi
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      const creamGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
      creamGrad.addColorStop(0, '#FFFDF9');
      creamGrad.addColorStop(0.7, '#FBF0E2');
      creamGrad.addColorStop(1, '#E7CEB5');
      ctx.fillStyle = creamGrad;
      ctx.fill();

      // 20 bông kem xung quanh
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * Math.PI * 2;
        const px = Math.cos(a) * (r * 0.87);
        const py = Math.sin(a) * (r * 0.87);
        ctx.beginPath();
        ctx.arc(px, py, r * 0.095, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#FAEAD9';
        ctx.fill();
      }

      // Vòng sốt dâu hồng
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = '#F7C7D0';
      ctx.fill();

      // 8 quả dâu tây
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        ctx.save();
        ctx.translate(Math.cos(a) * (r * 0.42), Math.sin(a) * (r * 0.42));
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.11);
        ctx.bezierCurveTo(r * 0.1, -r * 0.06, r * 0.08, r * 0.08, 0, r * 0.11);
        ctx.bezierCurveTo(-r * 0.08, r * 0.08, -r * 0.1, -r * 0.06, 0, -r * 0.11);
        ctx.fillStyle = '#E0485C';
        ctx.fill();
        ctx.restore();
      }

      // Huy hiệu logo LH ở giữa bánh
      const badgeR = r * 0.24;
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
        ctx.font = `700 ${Math.round(r * 0.12)}px "Playfair Display", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('LH', 0, 1);
      }

      ctx.beginPath();
      ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
      ctx.strokeStyle = '#C87D55';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.restore();
    };

    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    const frame = (now) => {
      const rawT = Math.min(1, (now - startTime) / DURATION);
      const t = easeInOutCubic(rawT);

      // Khi bánh chạy qua chính giữa màn hình -> đổi sang Trang Sản phẩm
      if (!switched && rawT >= 0.48) {
        switched = true;
        callbacksRef.current.onMidpoint?.();
      }

      ctx.clearRect(0, 0, W, H);

      const startX = -cakeR * 1.4;
      const endX = W + cakeR * 1.4;
      const x = startX + (endX - startX) * t;
      const y = H / 2 + Math.sin(rawT * Math.PI * 3) * 14;
      const rotation = t * Math.PI * 3.2;

      // Dải rèm kem mềm mờ quét theo lưng chiếc bánh
      const bandWidth = cakeR * 2.8;
      const veilAlpha = Math.sin(rawT * Math.PI) * 0.92;
      const veilGrad = ctx.createLinearGradient(x - bandWidth, 0, x + cakeR * 1.2, 0);
      veilGrad.addColorStop(0, 'rgba(252, 247, 241, 0)');
      veilGrad.addColorStop(0.5, `rgba(252, 240, 234, ${veilAlpha})`);
      veilGrad.addColorStop(0.85, `rgba(247, 199, 208, ${veilAlpha * 0.7})`);
      veilGrad.addColorStop(1, 'rgba(252, 247, 241, 0)');
      ctx.fillStyle = veilGrad;
      ctx.fillRect(0, 0, W, H);

      // Sinh vụn kem & cốm dâu tung theo đường lăn
      if (rawT < 0.88) {
        for (let i = 0; i < 4; i += 1) {
          crumbs.push({
            x: x - cakeR * 0.55 + (Math.random() - 0.5) * 60,
            y: y + (Math.random() - 0.5) * cakeR * 1.5,
            vx: -2 - Math.random() * 4,
            vy: (Math.random() - 0.5) * 3.5,
            r: 3 + Math.random() * 6,
            color: crumbColors[Math.floor(Math.random() * crumbColors.length)],
            life: 1,
          });
        }
      }

      crumbs.forEach((c) => {
        c.x += c.vx;
        c.y += c.vy;
        c.life -= 0.032;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fillStyle = c.color;
        ctx.globalAlpha = Math.max(0, c.life);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      drawRollingCake(x, y, cakeR, rotation);

      if (rawT < 1) {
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