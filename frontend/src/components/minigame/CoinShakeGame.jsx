import { useEffect, useRef, useState } from 'react';
import { Progress } from 'antd';

const SHAKE_DURATION_MS = 3000;

export default function CoinShakeGame({ disabled, result, onCompleteShake }) {
  const [shaking, setShaking] = useState(false);
  const [shakeMs, setShakeMs] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0, rot: 0 });
  const [phase, setPhase] = useState(result ? 'DROPPED' : 'IDLE'); // IDLE | SHAKING | DROPPING | DROPPED

  const isPointerDownRef = useRef(false);
  const lastPosRef = useRef(null);
  const lastMoveAtRef = useRef(0);
  const completedRef = useRef(Boolean(result));
  const shakeMsRef = useRef(0);

  useEffect(() => {
    if (result) {
      completedRef.current = true;
      setPhase('DROPPED');
      setShakeMs(SHAKE_DURATION_MS);
    } else if (!disabled) {
      completedRef.current = false;
      shakeMsRef.current = 0;
      setShakeMs(0);
      setPhase('IDLE');
    }
  }, [result, disabled]);

  useEffect(() => {
    if (phase !== 'SHAKING') return;
    const interval = setInterval(() => {
      const now = Date.now();
      if (now - lastMoveAtRef.current <= 220) {
        const next = Math.min(SHAKE_DURATION_MS, shakeMsRef.current + 80);
        shakeMsRef.current = next;
        setShakeMs(next);

        if (next >= SHAKE_DURATION_MS && !completedRef.current) {
          completedRef.current = true;
          isPointerDownRef.current = false;
          setShaking(false);
          setTilt({ x: 0, y: 0, rot: 0 });
          setPhase('DROPPING');
          onCompleteShake?.();
        }
      } else {
        setTilt({ x: 0, y: 0, rot: 0 });
      }
    }, 80);

    return () => clearInterval(interval);
  }, [phase, onCompleteShake]);

  const handlePointerDown = (e) => {
    if (disabled || completedRef.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}
    isPointerDownRef.current = true;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    lastMoveAtRef.current = Date.now();
    setShaking(true);
    setPhase('SHAKING');
  };

  const handlePointerMove = (e) => {
    if (disabled || completedRef.current || !isPointerDownRef.current) return;
    const prev = lastPosRef.current || { x: e.clientX, y: e.clientY };
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    const dist = Math.hypot(dx, dy);

    if (dist >= 3) {
      lastMoveAtRef.current = Date.now();
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      const clampedX = Math.max(-22, Math.min(22, dx * 0.95));
      const clampedY = Math.max(-14, Math.min(14, dy * 0.75));
      const rot = Math.max(-24, Math.min(24, dx * 1.2));
      setTilt({ x: clampedX, y: clampedY, rot });
    }
  };

  const stopShaking = () => {
    isPointerDownRef.current = false;
    setShaking(false);
    setTilt({ x: 0, y: 0, rot: 0 });
  };

  const percent = Math.min(100, Math.round((shakeMs / SHAKE_DURATION_MS) * 100));
  const coinLabel = result
    ? result.coinLabel ||
      (result.coinType === '100K'
        ? '100K'
        : result.coinType === 'FREESHIP'
          ? 'FREESHIP'
          : 'MAY MẮN')
    : '?';

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-[#FFFBF2] via-[#FFF4DF] to-[#FCE9C8] px-4 py-5 select-none">
      {/* Thanh tiến trình lắc 3 giây */}
      <div className="w-full max-w-xs text-center">
        <div className="mb-1 flex items-center justify-between text-xs font-bold text-[#6E4D42]">
          <span>
            {phase === 'DROPPED' || result
              ? 'Đồng xu may mắn đã rơi ra!'
              : phase === 'DROPPING'
                ? 'Đang mở đồng xu...'
                : shaking
                  ? 'Đang lắc mạnh bình...'
                  : disabled
                    ? 'Đang chờ lượt mới'
                    : 'Giữ chuột & lắc bình trong 3 giây'}
          </span>
          <span className="text-[#C84357]">
            {(shakeMs / 1000).toFixed(1)}s / 3.0s
          </span>
        </div>
        <Progress
          percent={percent}
          showInfo={false}
          strokeColor={{ from: '#F59E0B', to: '#C84357' }}
          trailColor="#EAD7BE"
          size="small"
        />
      </div>

      {/* Khu vực cái bình & đồng xu rơi */}
      <div className="relative mt-5 flex h-72 w-full max-w-sm flex-col items-center justify-between">
        {/* Hào quang lấp lánh khi lắc */}
        {shaking && (
          <div className="pointer-events-none absolute top-4 flex h-44 w-44 animate-ping items-center justify-center rounded-full bg-[#FBBF24]/25" />
        )}

        {/* Cái bình lắc xu */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={stopShaking}
          onPointerCancel={stopShaking}
          style={{
            transform: `translate(${tilt.x}px, ${tilt.y}px) rotate(${tilt.rot}deg)`,
            transition: shaking ? 'transform 55ms ease-out' : 'transform 220ms ease-out',
          }}
          className={`relative z-10 flex flex-col items-center touch-none ${
            disabled || completedRef.current
              ? 'cursor-default'
              : 'cursor-grab active:cursor-grabbing'
          }`}
        >
          {/* Nắp & miệng bình */}
          <div className="h-4.5 w-20 rounded-t-xl border-2 border-[#7C3E1D] bg-gradient-to-b from-[#F5C57A] to-[#C87D55] shadow-xs" />
          <div className="h-2.5 w-14 border-x-2 border-[#7C3E1D] bg-[#FFF2DF]" />

          {/* Thân bình */}
          <div className="relative flex h-36 w-34 flex-col items-center justify-center overflow-hidden rounded-[38px] border-3 border-[#B46E42] bg-gradient-to-br from-[#FFFDF7] via-[#FCEBD2] to-[#F2C999] shadow-[0_14px_30px_rgba(124,62,29,0.22)]">
            <div className="z-10 rounded-xl border border-[#DFC1A3] bg-white/95 px-3.5 py-1.5 text-center shadow-xs">
              <div className="font-serif text-xs font-bold text-[#3F2722]">Bình Lộc</div>
              <div className="text-[10px] font-extrabold text-[#C84357]">LH Bakery</div>
            </div>

            {/* Các đồng xu vàng xóc bên trong bình */}
            <div className={`mt-3 flex items-center justify-center gap-1.5 ${shaking ? 'animate-bounce' : ''}`}>
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#B45309] bg-gradient-to-br from-[#FEF08A] to-[#F59E0B] text-[9px] font-bold text-[#78350F]">
                ₫
              </span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#B45309] bg-gradient-to-br from-[#FEF9C3] to-[#D97706] text-[10px] font-extrabold text-[#78350F]">
                ₫
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#B45309] bg-gradient-to-br from-[#FEF08A] to-[#F59E0B] text-[9px] font-bold text-[#78350F]">
                ₫
              </span>
            </div>

            <div className="pointer-events-none absolute top-3 left-3 h-24 w-3 rounded-full bg-white/60" />
          </div>
        </div>

        {/* Đồng xu rơi ra sau 3s */}
        {(phase === 'DROPPING' || phase === 'DROPPED' || result) && (
          <div
            className={`z-20 -mt-3 flex h-17 w-17 animate-bounce flex-col items-center justify-center rounded-full border-3 shadow-[0_10px_22px_rgba(180,83,9,0.4)] ${
              result?.won
                ? 'border-[#B45309] bg-gradient-to-br from-[#FEF08A] via-[#FBBF24] to-[#D97706] text-[#5C2D0C]'
                : 'border-[#A89B95] bg-gradient-to-br from-[#F5F1EE] to-[#D6CCC6] text-[#5C4A44]'
            }`}
          >
            <span className="text-[10.5px] font-extrabold tracking-tight">{coinLabel}</span>
            {result?.voucher && (
              <span className="text-[8px] font-bold opacity-85">TRÚNG QUÀ</span>
            )}
          </div>
        )}

        {/* Khay hứng đồng xu */}
        <div className="flex h-8 w-60 items-center justify-center rounded-full border-2 border-[#DFC1A3] bg-gradient-to-r from-[#F4E1CD] via-[#FFFDF9] to-[#F4E1CD] px-3 text-[11px] font-semibold text-[#7A5B50] shadow-inner">
          {result
            ? result.won
              ? `Nhận: ${result.voucher?.title}`
              : 'Chưa trúng thưởng'
            : 'Kéo giữ chuột qua lại lên bình để lắc'}
        </div>
      </div>
    </div>
  );
}
