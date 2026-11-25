import { useEffect, useRef, useState } from 'react';
import { productApi } from '../../api/productApi';
import lhLogo from '../../assets/lh-logo.jpg';

const FALL_SLOTS = [
  { left: '6%', size: 86, delay: 0, dur: 950, rot: -25 },
  { left: '18%', size: 104, delay: 110, dur: 1020, rot: 20 },
  { left: '30%', size: 92, delay: 50, dur: 900, rot: -18 },
  { left: '42%', size: 112, delay: 160, dur: 980, rot: 28 },
  { left: '54%', size: 96, delay: 30, dur: 940, rot: -22 },
  { left: '66%', size: 108, delay: 130, dur: 1000, rot: 16 },
  { left: '78%', size: 90, delay: 80, dur: 920, rot: -28 },
  { left: '88%', size: 98, delay: 180, dur: 970, rot: 22 },
  { left: '24%', size: 84, delay: 220, dur: 880, rot: -15 },
  { left: '72%', size: 88, delay: 200, dur: 910, rot: 24 },
];

export default function MinigameCakeFallTransition({ active, onMidpoint, onComplete }) {
  const [pool, setPool] = useState([]);
  const [fallingCakes, setFallingCakes] = useState([]);
  const [fadingOut, setFadingOut] = useState(false);
  const callbacksRef = useRef({ onMidpoint, onComplete });

  useEffect(() => {
    callbacksRef.current = { onMidpoint, onComplete };
  }, [onMidpoint, onComplete]);

  useEffect(() => {
    let mounted = true;
    productApi
      .getProducts({ category: 'all', page: 1, limit: 30 })
      .then((res) => {
        if (!mounted) return;
        const valid = (res.data?.products || []).filter((p) => p.image);
        if (valid.length > 0) setPool(valid);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!active) {
      setFadingOut(false);
      return undefined;
    }

    const items = FALL_SLOTS.map((slot, idx) => {
      const picked =
        pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : { image: lhLogo };
      return { ...slot, id: `${idx}-${Date.now()}`, image: picked.image };
    });

    setFallingCakes(items);
    setFadingOut(false);

    // Chuyển sang trang Minigame khi bánh đang rơi giữa màn hình
    const midTimer = setTimeout(() => {
      callbacksRef.current.onMidpoint?.();
    }, 620);

    // Làm mờ nền phủ
    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, 1020);

    // Kết thúc hiệu ứng
    const endTimer = setTimeout(() => {
      callbacksRef.current.onComplete?.();
    }, 1300);

    return () => {
      clearTimeout(midTimer);
      clearTimeout(fadeTimer);
      clearTimeout(endTimer);
    };
  }, [active, pool]);

  if (!active) return null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[70] overflow-hidden bg-[#FCF7F1]/90 backdrop-blur-[2px] transition-opacity duration-300 ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <style>{`
        @keyframes lhCakeRainFall {
          0% {
            transform: translateY(-150px) rotate(0deg) scale(0.85);
            opacity: 0;
          }
          12% {
            opacity: 1;
          }
          85% {
            opacity: 1;
          }
          100% {
            transform: translateY(112vh) rotate(var(--end-rot)) scale(1.05);
            opacity: 0.4;
          }
        }
      `}</style>

      {fallingCakes.map((cake) => (
        <div
          key={cake.id}
          style={{
            left: cake.left,
            width: cake.size,
            height: cake.size,
            '--end-rot': `${cake.rot}deg`,
            animation: `lhCakeRainFall ${cake.dur}ms cubic-bezier(0.35, 0, 0.75, 0.95) forwards`,
            animationDelay: `${cake.delay}ms`,
            opacity: 0,
          }}
          className="absolute top-0 overflow-hidden rounded-full border-4 border-white bg-[#FFFDF9] shadow-[0_14px_30px_rgba(74,44,42,0.22)]"
        >
          <img
            src={cake.image}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
      ))}
    </div>
  );
}