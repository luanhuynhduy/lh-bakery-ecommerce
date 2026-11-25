import { useEffect, useRef, useState } from 'react';
import { GiftOutlined } from '@ant-design/icons';

export default function CakeScratchCard({
  cardNumber,
  disabled,
  lockedByOther,
  result,
  onStartScratch,
  onRevealDone,
}) {
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const startedRef = useRef(false);
  const revealedRef = useRef(false);
  const [revealed, setRevealed] = useState(false);

  // Vẽ lớp phủ cào ban đầu
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.globalCompositeOperation = 'source-over';
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#E6C7A8');
    grad.addColorStop(0.5, '#D4A373');
    grad.addColorStop(1, '#C87D55');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Họa tiết chấm kem trên lớp cào
    ctx.fillStyle = 'rgba(255, 250, 244, 0.25)';
    for (let x = 16; x < w; x += 26) {
      for (let y = 16; y < h; y += 26) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#FFFDF9';
    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Cào thẻ bánh #${cardNumber}`, w / 2, h / 2 - 8);

    ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(255, 253, 249, 0.9)';
    ctx.fillText('Giữ chuột kéo để cào', w / 2, h / 2 + 12);

    startedRef.current = false;
    revealedRef.current = false;
    setRevealed(false);
  }, [cardNumber, disabled]);

  const checkScratchedPercent = () => {
    const canvas = canvasRef.current;
    if (!canvas || revealedRef.current) return;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0;
    const total = pixels.length / 4;
    for (let i = 3; i < pixels.length; i += 16) {
      if (pixels[i] === 0) transparent += 1;
    }
    const percent = (transparent / (total / 4)) * 100;
    if (percent >= 45) {
      revealedRef.current = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setRevealed(true);
      onRevealDone?.();
    }
  };

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const scratchAt = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getPos(e);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerDown = (e) => {
    if (disabled || lockedByOther || revealedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (!startedRef.current) {
      startedRef.current = true;
      onStartScratch?.();
    }
    scratchAt(e);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || revealedRef.current) return;
    scratchAt(e);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    checkScratchedPercent();
  };

  return (
    <div
      className={`flex flex-col items-center transition ${
        lockedByOther ? 'pointer-events-none opacity-45' : ''
      }`}
    >
      {/* Ngọn nến & thân nến trên đỉnh thẻ bánh */}
      <div className="flex flex-col items-center">
        <div className="h-3.5 w-2.5 rounded-full bg-gradient-to-t from-[#F59E0B] to-[#FEF08A] shadow-[0_0_8px_#F59E0B]" />
        <div className="h-4 w-2 rounded-t-xs bg-[#C84357]" />
      </div>

      {/* Khung thẻ hình chiếc bánh kem */}
      <div className="relative w-full max-w-[230px] overflow-hidden rounded-t-[28px] rounded-b-2xl border-2 border-[#E4C8AE] bg-[#FFFDF9] shadow-sm">
        {/* Lớp kem phủ dâu gợn sóng trên đỉnh bánh */}
        <div className="relative flex h-6 w-full items-end justify-around bg-[#F9D1DC]">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className="-mb-2 h-4 w-6 rounded-full bg-[#F9D1DC]"
            />
          ))}
        </div>

        {/* Vùng cào thẻ */}
        <div className="relative h-[136px] w-full select-none bg-[#FCF7F1]">
          {/* Kết quả ẩn bên dưới lớp cào */}
          <div className="flex h-full w-full flex-col items-center justify-center px-3 text-center">
            {result ? (
              result.won ? (
                <>
                  <GiftOutlined className="text-2xl text-[#C84357]" />
                  <div className="mt-1 font-serif text-sm font-bold text-[#4A2C2A]">
                    {result.voucher?.title}
                  </div>
                  <div className="mt-1 rounded-full bg-[#FDECEF] px-3 py-0.5 font-mono text-xs font-extrabold text-[#C53048]">
                    {result.voucher?.code}
                  </div>
                </>
              ) : (
                <div className="font-serif text-sm font-bold text-[#8C6B5E]">
                  Chúc bạn may mắn lần sau!
                </div>
              )
            ) : (
              <div className="text-xs text-[#9A7A6D]">Đang mở quà...</div>
            )}
          </div>

          {/* Lớp phủ Canvas để khách cào */}
          {!revealed && (
            <canvas
              ref={canvasRef}
              width={230}
              height={136}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className={`absolute inset-0 h-full w-full touch-none ${
                disabled || lockedByOther ? 'cursor-not-allowed' : 'cursor-crosshair'
              }`}
            />
          )}
        </div>

        {/* Đế bánh */}
        <div className="h-3 w-full bg-[#E8D5C3]" />
      </div>
    </div>
  );
}