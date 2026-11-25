import { useEffect, useRef, useState } from 'react';
import { productApi } from '../../api/productApi';
import lhLogo from '../../assets/lh-logo.jpg';

const pickFourRandom = (items) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, 4);
};

export default function AiSearchTransition({ active, onMidpoint, onComplete }) {
  const [pool, setPool] = useState([]);
  const [fourCakes, setFourCakes] = useState([]);
  const [fadingOut, setFadingOut] = useState(false);
  const callbacksRef = useRef({ onMidpoint, onComplete });

  useEffect(() => {
    callbacksRef.current = { onMidpoint, onComplete };
  }, [onMidpoint, onComplete]);

  // Tải sẵn danh sách ảnh bánh một lần để khi bấm nút chạy ngay không bị trễ
  useEffect(() => {
    let mounted = true;
    productApi
      .getProducts({ category: 'all', page: 1, limit: 32 })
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

    // Chọn 4 ảnh ngẫu nhiên cho mỗi lần nhấn
    const chosen =
      pool.length >= 4
        ? pickFourRandom(pool)
        : [
            { id: 'f1', image: lhLogo, name: 'LH Bakery' },
            { id: 'f2', image: lhLogo, name: 'LH Bakery' },
            { id: 'f3', image: lhLogo, name: 'LH Bakery' },
            { id: 'f4', image: lhLogo, name: 'LH Bakery' },
          ];
    setFourCakes(chosen);
    setFadingOut(false);

    // Đổi sang trang Tìm bánh AI ở thời điểm ảnh thứ 3-4 đang phóng to
    const midTimer = setTimeout(() => {
      callbacksRef.current.onMidpoint?.();
    }, 1050);

    // Làm mờ nền phủ sau khi ảnh thứ 4 biến mất
    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, 1420);

    // Kết thúc hiệu ứng
    const endTimer = setTimeout(() => {
      callbacksRef.current.onComplete?.();
    }, 1720);

    return () => {
      clearTimeout(midTimer);
      clearTimeout(fadeTimer);
      clearTimeout(endTimer);
    };
  }, [active, pool]);

  if (!active) return null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-[#FCF7F1]/95 backdrop-blur-xs transition-opacity duration-300 ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <style>{`
        @keyframes aiCakeZoomVanish {
          0% {
            opacity: 0;
            transform: scale(0.35) rotate(var(--rot-start));
          }
          28% {
            opacity: 1;
            transform: scale(0.95) rotate(0deg);
          }
          72% {
            opacity: 1;
            transform: scale(1.22) rotate(0deg);
          }
          100% {
            opacity: 0;
            transform: scale(1.65) rotate(var(--rot-end));
          }
        }
      `}</style>

      {/* 4 ảnh bánh lần lượt hiện ra, phóng to và biến mất */}
      <div className="relative flex h-72 w-72 items-center justify-center sm:h-80 sm:w-80">
        {fourCakes.map((cake, idx) => {
          const rotStart = idx % 2 === 0 ? '-6deg' : '6deg';
          const rotEnd = idx % 2 === 0 ? '4deg' : '-4deg';
          return (
            <div
              key={`${cake.id}-${idx}`}
              style={{
                '--rot-start': rotStart,
                '--rot-end': rotEnd,
                animation: 'aiCakeZoomVanish 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
                animationDelay: `${idx * 290}ms`,
                opacity: 0,
              }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <div className="h-60 w-60 overflow-hidden rounded-full border-4 border-white bg-[#FFFDF9] shadow-[0_20px_50px_rgba(74,44,42,0.22)] ring-2 ring-[#E7CBB1] sm:h-68 sm:w-68">
                <img
                  src={cake.image}
                  alt={cake.name || 'LH Bakery'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}