import { useEffect, useState, useCallback, useRef } from 'react';
import { Button, Modal, Tag, Spin, message } from 'antd';
import {
  GiftOutlined,
  TrophyOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  PlayCircleOutlined,
  CreditCardOutlined,
} from '@ant-design/icons';
import { minigameApi } from '../api/minigameApi';
import CakeScratchCard from '../components/minigame/CakeScratchCard';

const DEFAULT_WHEEL_SLICES = [
  { index: 0, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
  { index: 1, label: 'Chúc may mắn', type: 'NONE', value: 0, isWin: false },
  { index: 2, label: 'Freeship', type: 'FREESHIP', value: 0, isWin: true },
  { index: 3, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
  { index: 4, label: 'Chúc may mắn', type: 'NONE', value: 0, isWin: false },
  { index: 5, label: 'Voucher 100k', type: 'FIXED', value: 100000, isWin: true },
  { index: 6, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
  { index: 7, label: 'Chúc may mắn', type: 'NONE', value: 0, isWin: false },
  { index: 8, label: 'Freeship', type: 'FREESHIP', value: 0, isWin: true },
  { index: 9, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
];

const SLICE_COLORS = [
  '#FDECEF',
  '#F5ECE4',
  '#E8F6EE',
  '#FFF3E0',
  '#F5ECE4',
  '#FCD5DC',
  '#FDECEF',
  '#F5ECE4',
  '#E8F6EE',
  '#FFF3E0',
];

const formatCountdown = (ms) => {
  if (!ms || ms <= 0) return 'Sẵn sàng';
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function MinigamePage({ onGoAccount }) {
  const [loading, setLoading] = useState(true);
  const [wheelSlices, setWheelSlices] = useState(DEFAULT_WHEEL_SLICES);
  const [drawRemainMs, setDrawRemainMs] = useState(0);
  const [wheelRemainMs, setWheelRemainMs] = useState(0);
  const [scratchRemainMs, setScratchRemainMs] = useState(0);

  const [activeGame, setActiveGame] = useState(null);
  const [drawingBox, setDrawingBox] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [wheelRotation, setWheelRotation] = useState(0);

  const [scratchedIndex, setScratchedIndex] = useState(null);
  const [scratchResult, setScratchResult] = useState(null);
  const scratchResultRef = useRef(null);

  const [resultModal, setResultModal] = useState(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await minigameApi.getStatus();
      if (Array.isArray(data.wheelSlices) && data.wheelSlices.length > 0) {
        setWheelSlices(data.wheelSlices);
      }
      setDrawRemainMs(data.luckyDraw?.remainingMs || 0);
      setWheelRemainMs(data.luckyWheel?.remainingMs || 0);
      setScratchRemainMs(data.scratchCard?.remainingMs || 0);
    } catch (_) {
      message.error('Không thể tải dữ liệu Minigame.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const timer = setInterval(() => {
      setDrawRemainMs((prev) => Math.max(0, prev - 1000));
      setWheelRemainMs((prev) => Math.max(0, prev - 1000));
      setScratchRemainMs((prev) => Math.max(0, prev - 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // 1. Bốc thăm may mắn
  const handlePickBox = async (boxIndex) => {
    if (drawingBox !== null || drawRemainMs > 0) return;
    setDrawingBox(boxIndex);
    try {
      const { data } = await minigameApi.playLuckyDraw();
      setTimeout(() => {
        setDrawingBox(null);
        setDrawRemainMs(data.cooldown?.remainingMs || 3600000);
        setResultModal({
          won: data.won,
          title: data.won ? 'Chúc mừng bạn đã trúng thưởng!' : 'Chúc bạn may mắn lần sau!',
          message: data.message,
          voucher: data.voucher,
        });
      }, 650);
    } catch (err) {
      setDrawingBox(null);
      message.warning(err.response?.data?.message || 'Chưa thể bốc thăm lúc này.');
    }
  };

  // 2. Vòng quay may mắn
  const handleSpinWheel = async () => {
    if (spinning || wheelRemainMs > 0 || wheelSlices.length === 0) return;
    setSpinning(true);
    try {
      const { data } = await minigameApi.playLuckyWheel();
      const sliceCount = wheelSlices.length;
      const sliceDeg = 360 / sliceCount;

      const targetAngle = 360 - (data.sliceIndex * sliceDeg + sliceDeg / 2);
      const currentMod = wheelRotation % 360;
      const delta = (targetAngle - currentMod + 360) % 360;
      const nextRotation = wheelRotation + 360 * 5 + delta;

      setWheelRotation(nextRotation);

      setTimeout(() => {
        setSpinning(false);
        setWheelRemainMs(data.cooldown?.remainingMs || 3600000);
        setResultModal({
          won: data.won,
          title: data.won ? 'Vòng quay may mắn trúng quà!' : 'Chúc bạn may mắn lần sau!',
          message: data.message,
          voucher: data.voucher,
        });
      }, 4200);
    } catch (err) {
      setSpinning(false);
      message.warning(err.response?.data?.message || 'Chưa thể quay thưởng lúc này.');
    }
  };

  // 3. Cào thẻ bánh kem
  const handleStartScratch = async (cardIdx) => {
    if (scratchedIndex !== null || scratchRemainMs > 0) return;
    setScratchedIndex(cardIdx);
    scratchResultRef.current = null;
    try {
      const { data } = await minigameApi.playScratchCard();
      scratchResultRef.current = data;
      setScratchResult(data);
    } catch (err) {
      setScratchedIndex(null);
      message.warning(err.response?.data?.message || 'Chưa thể cào thẻ lúc này.');
    }
  };

  const handleScratchRevealDone = () => {
    const res = scratchResultRef.current;
    if (!res) return;
    setScratchRemainMs(res.cooldown?.remainingMs || 3600000);
    setResultModal({
      won: res.won,
      title: res.won ? 'Chúc mừng bạn đã cào trúng!' : 'Chúc bạn may mắn lần sau!',
      message: res.message,
      voucher: res.voucher,
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <Spin size="large" />
      </div>
    );
  }

  const sliceCount = wheelSlices.length || 10;
  const sliceDeg = 360 / sliceCount;

  const gameList = [
    {
      key: 'draw',
      title: 'Bốc thăm may mắn',
      subtitle: 'Chọn 1 trong 3 hộp quà bí mật • 1 tiếng/lần',
      remainMs: drawRemainMs,
      iconBg: 'from-[#E05368] to-[#C84357]',
      icon: <GiftOutlined className="text-4xl text-white" />,
    },
    {
      key: 'wheel',
      title: 'Vòng quay may mắn',
      subtitle: '10 ô quà tặng: 100K, 20K, Freeship • 1 tiếng/lần',
      remainMs: wheelRemainMs,
      iconBg: 'from-[#E59858] to-[#C87D55]',
      icon: <SyncOutlined className="text-4xl text-white" />,
    },
    {
      key: 'scratch',
      title: 'Cào thẻ bánh kem',
      subtitle: 'Chọn 1 trong 2 thẻ bánh để cào • 1 tiếng/lần',
      remainMs: scratchRemainMs,
      iconBg: 'from-[#4B9B6E] to-[#2F7A4D]',
      icon: <CreditCardOutlined className="text-4xl text-white" />,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-5">
      <div className="rounded-3xl border border-[#EAD8C7] bg-gradient-to-r from-[#FFF9F2] via-[#FCEEF1] to-[#F7E3D0] px-6 py-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-0.5 text-xs font-semibold text-[#C84357]">
          <TrophyOutlined />
          Khu vực Minigame • LH Bakery
        </span>
        <h1 className="mt-2 font-serif text-2xl font-bold text-[#4A2C2A] sm:text-3xl">
          Chơi Minigame — Săn Voucher Bánh Kem Miễn Phí
        </h1>
      </div>

      {/* DANH SÁCH 3 GAME */}
      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
        {gameList.map((game) => (
          <button
            key={game.key}
            type="button"
            onClick={() => setActiveGame(game.key)}
            className="group flex cursor-pointer flex-col items-center rounded-3xl border border-[#EFE1D3] bg-white px-5 py-8 text-center shadow-2xs transition-all duration-300 hover:-translate-y-1.5 hover:border-[#C87D55] hover:shadow-[0_18px_40px_rgba(74,44,42,0.12)]"
          >
            <Tag
              color={game.remainMs > 0 ? 'orange' : 'green'}
              icon={<ClockCircleOutlined />}
              style={{ borderRadius: 999, fontWeight: 600, marginBottom: 16 }}
            >
              {game.remainMs > 0 ? `Chờ ${formatCountdown(game.remainMs)}` : 'Sẵn sàng chơi'}
            </Tag>

            <div
              className={`flex h-22 w-22 items-center justify-center rounded-3xl bg-gradient-to-br shadow-md transition-transform duration-300 group-hover:scale-110 ${game.iconBg}`}
            >
              {game.icon}
            </div>

            <h2 className="mt-5 font-serif text-xl font-bold text-[#4A2C2A] group-hover:text-[#C84357]">
              {game.title}
            </h2>
            <p className="mt-1.5 text-xs text-[#8C6B5E]">{game.subtitle}</p>

            <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#FCF2E8] px-5 py-2 text-xs font-bold text-[#C87D55] transition group-hover:bg-[#C87D55] group-hover:text-white">
              <PlayCircleOutlined />
              Mở trò chơi
            </span>
          </button>
        ))}
      </div>

      {/* POPUP GAME 1: BỐC THĂM */}
      <Modal
        open={activeGame === 'draw'}
        zIndex={1000}
        onCancel={() => {
          if (drawingBox === null) setActiveGame(null);
        }}
        footer={null}
        centered
        width={560}
        title={
          <div className="flex items-center justify-between pr-6">
            <span className="font-serif text-xl font-bold text-[#4A2C2A]">Bốc thăm may mắn</span>
            <Tag
              color={drawRemainMs > 0 ? 'orange' : 'green'}
              icon={<ClockCircleOutlined />}
              style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}
            >
              {drawRemainMs > 0 ? `Chờ ${formatCountdown(drawRemainMs)}` : 'Sẵn sàng'}
            </Tag>
          </div>
        }
      >
        <div className="pt-2">
          <p className="text-xs leading-relaxed text-[#7A5B50]">
            Mỗi <strong>1 tiếng</strong> được bốc 1 lần. Quà tặng ngẫu nhiên:{' '}
            <strong>Voucher 20k, 50k, 100k hoặc Freeship</strong>.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
            {[0, 1, 2].map((boxIdx) => {
              const isShaking = drawingBox === boxIdx;
              const disabled = drawRemainMs > 0 || drawingBox !== null;
              return (
                <button
                  key={boxIdx}
                  type="button"
                  disabled={disabled}
                  onClick={() => handlePickBox(boxIdx)}
                  className={`group flex flex-col items-center justify-center rounded-2xl border-2 px-3 py-7 transition ${
                    disabled
                      ? 'cursor-not-allowed border-[#EFE1D3] bg-[#FAF6F2] opacity-70'
                      : 'cursor-pointer border-[#E8C8AE] bg-gradient-to-b from-[#FFFDF9] to-[#FCEEE5] hover:-translate-y-1.5 hover:border-[#C84357] hover:shadow-md'
                  } ${isShaking ? 'animate-bounce border-[#C84357]' : ''}`}
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#C84357] text-2xl text-white shadow-sm transition group-hover:scale-110">
                    <GiftOutlined />
                  </span>
                  <span className="mt-3 font-serif text-sm font-bold text-[#4A2C2A]">
                    Hộp quà #{boxIdx + 1}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#8C6B5E]">
                    {isShaking ? 'Đang mở...' : 'Nhấn để bốc'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 rounded-2xl bg-[#FCF7F1] px-4 py-3 text-center text-xs text-[#7A5B50]">
            {drawRemainMs > 0
              ? `Lượt bốc thăm tiếp theo mở sau ${formatCountdown(drawRemainMs)}`
              : 'Chọn 1 trong 3 hộp quà bí mật phía trên để thử vận may!'}
          </div>
        </div>
      </Modal>

      {/* POPUP GAME 2: VÒNG QUAY */}
      <Modal
        open={activeGame === 'wheel'}
        zIndex={1000}
        onCancel={() => {
          if (!spinning) setActiveGame(null);
        }}
        footer={null}
        centered
        width={520}
        title={
          <div className="flex items-center justify-between pr-6">
            <span className="font-serif text-xl font-bold text-[#4A2C2A]">Vòng quay may mắn</span>
            <Tag
              color={wheelRemainMs > 0 ? 'orange' : 'green'}
              icon={<ClockCircleOutlined />}
              style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}
            >
              {wheelRemainMs > 0 ? `Chờ ${formatCountdown(wheelRemainMs)}` : 'Sẵn sàng'}
            </Tag>
          </div>
        }
      >
        <div className="flex flex-col items-center pt-2">
          <p className="w-full text-xs leading-relaxed text-[#7A5B50]">
            Gồm <strong>10 ô</strong>: 1 ô <strong>Voucher 100k</strong>, 2 ô{' '}
            <strong>Freeship</strong>, 4 ô <strong>Voucher 20k</strong> và 3 ô{' '}
            <strong>Không có quà</strong> (1 tiếng quay 1 lần).
          </p>

          <div className="relative my-5 flex items-center justify-center">
            <div
              className="absolute -top-3.5 z-20 h-0 w-0"
              style={{
                borderLeft: '13px solid transparent',
                borderRight: '13px solid transparent',
                borderTop: '26px solid #C84357',
                filter: 'drop-shadow(0 3px 5px rgba(74,44,42,0.35))',
              }}
            />

            <div
              className="relative h-80 w-80 rounded-full border-[6px] border-[#8C5230] bg-[#4A2C2A] p-1 shadow-[0_16px_40px_rgba(74,44,42,0.22)] sm:h-[340px] sm:w-[340px]"
              style={{
                transform: `rotate(${wheelRotation}deg)`,
                transition: spinning ? 'transform 4.1s cubic-bezier(0.15, 0.85, 0.15, 1)' : 'none',
              }}
            >
              <svg viewBox="0 0 320 320" className="h-full w-full">
                <circle cx="160" cy="160" r="156" fill="#5C342E" />
                {Array.from({ length: 20 }).map((_, i) => {
                  const a = (i / 20) * Math.PI * 2;
                  return (
                    <circle
                      key={`bulb-${i}`}
                      cx={160 + 152 * Math.cos(a)}
                      cy={160 + 152 * Math.sin(a)}
                      r="3"
                      fill={i % 2 === 0 ? '#FFE082' : '#FFF8E7'}
                    />
                  );
                })}

                {wheelSlices.map((slice, idx) => {
                  const startAngle = (idx * sliceDeg - 90) * (Math.PI / 180);
                  const endAngle = ((idx + 1) * sliceDeg - 90) * (Math.PI / 180);
                  const R = 144;
                  const x1 = 160 + R * Math.cos(startAngle);
                  const y1 = 160 + R * Math.sin(startAngle);
                  const x2 = 160 + R * Math.cos(endAngle);
                  const y2 = 160 + R * Math.sin(endAngle);
                  const pathD = `M 160 160 L ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2} Z`;
                  const midDeg = idx * sliceDeg + sliceDeg / 2;

                  let badgeBg = '#FFFFFF';
                  let badgeStroke = '#DFC7B2';
                  let textColor = '#7A5B50';
                  let mainText = 'May mắn';
                  let subText = 'LẦN SAU';

                  if (slice.value === 100000) {
                    badgeBg = '#C84357';
                    badgeStroke = '#FFE082';
                    textColor = '#FFFFFF';
                    mainText = '100K';
                    subText = 'VOUCHER';
                  } else if (slice.type === 'FREESHIP') {
                    badgeBg = '#2F7A4D';
                    badgeStroke = '#C8E6C9';
                    textColor = '#FFFFFF';
                    mainText = 'FREESHIP';
                    subText = 'MIỄN PHÍ';
                  } else if (slice.value === 20000) {
                    badgeBg = '#C87D55';
                    badgeStroke = '#FFE8D6';
                    textColor = '#FFFFFF';
                    mainText = '20K';
                    subText = 'VOUCHER';
                  }

                  return (
                    <g key={slice.index}>
                      <path
                        d={pathD}
                        fill={SLICE_COLORS[idx % SLICE_COLORS.length]}
                        stroke="#E4C8AE"
                        strokeWidth="1.2"
                      />
                      <g transform={`rotate(${midDeg} 160 160)`}>
                        <rect
                          x="133"
                          y="30"
                          width="54"
                          height="34"
                          rx="8"
                          fill={badgeBg}
                          stroke={badgeStroke}
                          strokeWidth="1.5"
                        />
                        <text
                          x="160"
                          y="42"
                          textAnchor="middle"
                          fill={textColor}
                          opacity="0.88"
                          fontSize="6.5"
                          fontWeight="700"
                          letterSpacing="0.5"
                        >
                          {subText}
                        </text>
                        <text
                          x="160"
                          y="56"
                          textAnchor="middle"
                          fill={textColor}
                          fontSize={mainText === 'FREESHIP' ? '9.2' : '11.5'}
                          fontWeight="800"
                        >
                          {mainText}
                        </text>
                      </g>
                    </g>
                  );
                })}

                <circle cx="160" cy="160" r="28" fill="#4A2C2A" stroke="#FFF7EE" strokeWidth="4" />
                <circle cx="160" cy="160" r="22" fill="none" stroke="#C87D55" strokeWidth="1.2" />
                <text
                  x="160"
                  y="165"
                  textAnchor="middle"
                  fill="#FFF7EE"
                  fontSize="14"
                  fontWeight="800"
                  fontFamily="Georgia, serif"
                >
                  LH
                </text>
              </svg>
            </div>
          </div>

          <Button
            type="primary"
            size="large"
            icon={<SyncOutlined spin={spinning} />}
            disabled={spinning || wheelRemainMs > 0}
            onClick={handleSpinWheel}
            className="!h-11 !w-full !max-w-xs !rounded-full !font-semibold"
          >
            {spinning
              ? 'Đang quay...'
              : wheelRemainMs > 0
                ? `Quay lại sau ${formatCountdown(wheelRemainMs)}`
                : 'Quay ngay'}
          </Button>
        </div>
      </Modal>

      {/* POPUP GAME 3: CÀO THẺ BÁNH KEM */}
      <Modal
        open={activeGame === 'scratch'}
        zIndex={1000}
        onCancel={() => {
          setActiveGame(null);
          setScratchedIndex(null);
          setScratchResult(null);
          scratchResultRef.current = null;
        }}
        footer={null}
        centered
        width={560}
        title={
          <div className="flex items-center justify-between pr-6">
            <span className="font-serif text-xl font-bold text-[#4A2C2A]">Cào thẻ bánh kem</span>
            <Tag
              color={scratchRemainMs > 0 ? 'orange' : 'green'}
              icon={<ClockCircleOutlined />}
              style={{ borderRadius: 999, fontWeight: 600, margin: 0 }}
            >
              {scratchRemainMs > 0 ? `Chờ ${formatCountdown(scratchRemainMs)}` : 'Sẵn sàng'}
            </Tag>
          </div>
        }
      >
        <div className="pt-2">
          <p className="text-xs leading-relaxed text-[#7A5B50]">
            Chọn <strong>1 trong 2 thẻ bánh kem</strong> bên dưới rồi giữ chuột kéo để cào lớp phủ.
            Quà tặng ngẫu nhiên: <strong>Voucher 20k, 50k, 100k hoặc Freeship</strong>.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {[0, 1].map((idx) => (
              <CakeScratchCard
                key={`scratch-${idx}-${activeGame}-${scratchRemainMs > 0}`}
                cardNumber={idx + 1}
                disabled={scratchRemainMs > 0 && scratchedIndex === null}
                lockedByOther={scratchedIndex !== null && scratchedIndex !== idx}
                result={scratchedIndex === idx ? scratchResult : null}
                onStartScratch={() => handleStartScratch(idx)}
                onRevealDone={handleScratchRevealDone}
              />
            ))}
          </div>

          <div className="mt-6 rounded-2xl bg-[#FCF7F1] px-4 py-3 text-center text-xs text-[#7A5B50]">
            {scratchRemainMs > 0
              ? `Lượt cào thẻ tiếp theo mở sau ${formatCountdown(scratchRemainMs)}`
              : 'Giữ chuột và cào trực tiếp lên 1 trong 2 thẻ bánh kem phía trên!'}
          </div>
        </div>
      </Modal>

      {/* POPUP KẾT QUẢ */}
      <Modal
        open={Boolean(resultModal)}
        onCancel={() => setResultModal(null)}
        footer={null}
        centered
        width={420}
      >
        {resultModal && (
          <div className="py-3 text-center">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl text-white ${
                resultModal.won ? 'bg-[#C84357]' : 'bg-[#9A8781]'
              }`}
            >
              <GiftOutlined />
            </div>
            <h3 className="mt-3 font-serif text-2xl font-bold text-[#4A2C2A]">
              {resultModal.title}
            </h3>
            <p className="mt-1.5 text-sm text-[#6E4D42]">{resultModal.message}</p>

            {resultModal.voucher && (
              <div className="mt-4 rounded-2xl border border-dashed border-[#C87D55] bg-[#FFF8F2] p-3">
                <div className="text-xs text-[#8C6B5E]">Mã Voucher của bạn</div>
                <div className="mt-0.5 font-mono text-lg font-extrabold tracking-wider text-[#C53048]">
                  {resultModal.voucher.code}
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-center gap-2.5">
              <Button onClick={() => setResultModal(null)} className="!rounded-full">
                Đóng
              </Button>
              {resultModal.won && (
                <Button
                  type="primary"
                  onClick={() => {
                    setResultModal(null);
                    setActiveGame(null);
                    onGoAccount?.();
                  }}
                  className="!rounded-full !font-semibold"
                >
                  Xem Kho Voucher
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}