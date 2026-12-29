import { useEffect, useState, useCallback, useRef } from 'react';
import { Button, Modal, Tag, Spin, message } from 'antd';
import {
  GiftOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  CreditCardOutlined,
  CopyOutlined,
  RightOutlined,
  DollarOutlined,
  AppstoreOutlined,
  TrophyOutlined,
  SmileOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons';
import { minigameApi } from '../api/minigameApi';
import CakeScratchCard from '../components/minigame/CakeScratchCard';
import CoinShakeGame from '../components/minigame/CoinShakeGame';
import CakePuzzleGame from '../components/minigame/CakePuzzleGame';

const COOLDOWN_FALLBACK_MS = 12 * 60 * 60 * 1000;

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
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const formatRewardTag = (r) => {
  if (!r) return '';
  if (r.type === 'NONE') return 'Chúc may mắn';
  if (r.type === 'PERCENT') return `Giảm ${r.value}%`;
  if (r.type === 'FREESHIP') {
    return r.value > 0 ? `Freeship ${Math.round(r.value / 1000)}K` : 'Freeship';
  }
  return r.value >= 1000 ? `Voucher ${Math.round(r.value / 1000)}K` : `Voucher ${r.value}₫`;
};

const formatCooldownLabel = (hours) => {
  if (!hours || hours <= 0) return 'không giới hạn lượt';
  return `${hours} tiếng/lần`;
};

const formatVoucherReceivedAt = (dateVal) => {
  if (!dateVal) return null;
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ngày ${pad(d.getDate())}/${pad(
    d.getMonth() + 1
  )}/${d.getFullYear()}`;
};

export default function MinigamePage({ onGoAccount, onBuyCake, onSelectProduct }) {
  const [loading, setLoading] = useState(true);
  const [gameConfig, setGameConfig] = useState(null);
  const [wheelSlices, setWheelSlices] = useState(DEFAULT_WHEEL_SLICES);
  const [drawRemainMs, setDrawRemainMs] = useState(0);
  const [wheelRemainMs, setWheelRemainMs] = useState(0);
  const [scratchRemainMs, setScratchRemainMs] = useState(0);
  const [coinRemainMs, setCoinRemainMs] = useState(0);
  const [puzzleRemainMs, setPuzzleRemainMs] = useState(0);

  const [activeGame, setActiveGame] = useState('draw');

  // 1. Bốc thăm may mắn
  const [drawingBox, setDrawingBox] = useState(null);
  const [openedBox, setOpenedBox] = useState(null);
  const [drawResult, setDrawResult] = useState(null);

  // 2. Vòng quay may mắn
  const [spinning, setSpinning] = useState(false);
  const [wheelRotation, setWheelRotation] = useState(0);

  // 3. Cào thẻ bánh kem
  const [scratchedIndex, setScratchedIndex] = useState(null);
  const [scratchResult, setScratchResult] = useState(null);
  const [scratchRound, setScratchRound] = useState(0);
  const scratchPromiseRef = useRef(null);
  const scratchResultRef = useRef(null);

  // 4. Lắc xu may mắn
  const [coinBusy, setCoinBusy] = useState(false);
  const [coinResult, setCoinResult] = useState(null);

  // 5. Ghép hình bánh kem 5x5
  const [puzzleBusy, setPuzzleBusy] = useState(false);
  const [puzzleResult, setPuzzleResult] = useState(null);

  const [resultModal, setResultModal] = useState(null);

  const drawTimerRef = useRef(null);
  const wheelTimerRef = useRef(null);
  const coinTimerRef = useRef(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await minigameApi.getStatus();
      if (data.config) {
        setGameConfig(data.config);
      }
      if (Array.isArray(data.wheelSlices) && data.wheelSlices.length > 0) {
        setWheelSlices(data.wheelSlices);
      }
      setDrawRemainMs(data.luckyDraw?.remainingMs || 0);
      setWheelRemainMs(data.luckyWheel?.remainingMs || 0);
      setScratchRemainMs(data.scratchCard?.remainingMs || 0);
      setCoinRemainMs(data.coinShake?.remainingMs || 0);
      setPuzzleRemainMs(data.cakePuzzle?.remainingMs || 0);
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
      setDrawRemainMs((prev) => {
        if (prev > 0 && prev <= 1000) {
          setOpenedBox(null);
          setDrawResult(null);
        }
        return Math.max(0, prev - 1000);
      });
      setWheelRemainMs((prev) => Math.max(0, prev - 1000));
      setScratchRemainMs((prev) => {
        if (prev > 0 && prev <= 1000) {
          setScratchedIndex(null);
          setScratchResult(null);
          scratchResultRef.current = null;
          scratchPromiseRef.current = null;
          setScratchRound((r) => r + 1);
        }
        return Math.max(0, prev - 1000);
      });
      setCoinRemainMs((prev) => {
        if (prev > 0 && prev <= 1000) setCoinResult(null);
        return Math.max(0, prev - 1000);
      });
      setPuzzleRemainMs((prev) => {
        if (prev > 0 && prev <= 1000) setPuzzleResult(null);
        return Math.max(0, prev - 1000);
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (drawTimerRef.current) clearTimeout(drawTimerRef.current);
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
      if (coinTimerRef.current) clearTimeout(coinTimerRef.current);
    };
  }, []);

  const handleSelectGame = (key) => {
    if (spinning) {
      message.info('Vòng quay đang chạy, bạn chờ xíu để nhận kết quả nhé!');
      return;
    }
    if (drawingBox !== null || coinBusy || puzzleBusy) return;
    setActiveGame(key);
  };

  const cooldownHours = gameConfig?.cooldownHours ?? 12;
  const voucherExpiryDays = gameConfig?.voucherExpiryDays ?? 30;
  const cooldownFallbackMs = cooldownHours > 0 ? cooldownHours * 60 * 60 * 1000 : 0;

  // 1. Bốc thăm may mắn
  const handlePickBox = async (boxIndex) => {
    if (drawingBox !== null || drawRemainMs > 0) return;
    setDrawingBox(boxIndex);
    setOpenedBox(null);
    setDrawResult(null);
    try {
      const { data } = await minigameApi.playLuckyDraw();
      drawTimerRef.current = setTimeout(() => {
        setDrawingBox(null);
        setOpenedBox(boxIndex);
        setDrawResult(data);
        setDrawRemainMs(data.cooldown?.remainingMs ?? cooldownFallbackMs);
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

      wheelTimerRef.current = setTimeout(() => {
        setSpinning(false);
        setWheelRemainMs(data.cooldown?.remainingMs ?? cooldownFallbackMs);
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
  const handleStartScratch = (cardIdx) => {
    if (scratchedIndex !== null || scratchRemainMs > 0) return;
    setScratchedIndex(cardIdx);
    setScratchResult(null);
    scratchResultRef.current = null;

    const reqPromise = minigameApi
      .playScratchCard()
      .then(({ data }) => {
        scratchResultRef.current = data;
        setScratchResult(data);
        return data;
      })
      .catch((err) => {
        setScratchedIndex(null);
        scratchPromiseRef.current = null;
        message.warning(err.response?.data?.message || 'Chưa thể cào thẻ lúc này.');
        return null;
      });

    scratchPromiseRef.current = reqPromise;
  };

  const handleScratchRevealDone = async () => {
    let res = scratchResultRef.current;
    if (!res && scratchPromiseRef.current) {
      res = await scratchPromiseRef.current;
    }
    if (!res) return;

    setScratchRemainMs(res.cooldown?.remainingMs ?? cooldownFallbackMs);
    setResultModal({
      won: res.won,
      title: res.won ? 'Chúc mừng bạn đã cào trúng!' : 'Chúc bạn may mắn lần sau!',
      message: res.message,
      voucher: res.voucher,
    });
  };

  // 4. Lắc xu may mắn (sau khi lắc đủ 3s)
  const handleCompleteCoinShake = async () => {
    if (coinBusy || coinRemainMs > 0) return;
    setCoinBusy(true);
    try {
      const { data } = await minigameApi.playCoinShake();
      setCoinResult(data);
      setCoinRemainMs(data.cooldown?.remainingMs ?? cooldownFallbackMs);
      coinTimerRef.current = setTimeout(() => {
        setCoinBusy(false);
        setResultModal({
          won: data.won,
          title: data.won ? 'Đồng xu may mắn đã rơi ra!' : 'Chúc bạn may mắn lần sau!',
          message: data.message,
          voucher: data.voucher,
        });
      }, 650);
    } catch (err) {
      setCoinBusy(false);
      message.warning(err.response?.data?.message || 'Chưa thể lắc xu lúc này.');
    }
  };

  // 5. Ghép hình bánh kem 3x3
  const handlePuzzleSolved = async (solvedCake) => {
    if (puzzleBusy || puzzleRemainMs > 0) return;
    setPuzzleBusy(true);
    try {
      const { data } = await minigameApi.playCakePuzzle();
      setPuzzleResult(data);
      setPuzzleRemainMs(data.cooldown?.remainingMs ?? cooldownFallbackMs);
      const isWon = Boolean(data.won);
      setResultModal({
        won: isWon,
        title: isWon ? 'Hoàn thành ghép hình 3×3!' : 'Hoàn thành ghép hình 3×3 (Chưa trúng voucher)',
        message: data.message,
        voucher: data.voucher,
        puzzleCake: solvedCake?.id ? solvedCake : null,
      });
    } catch (err) {
      message.warning(err.response?.data?.message || 'Chưa thể nhận thưởng ghép hình lúc này.');
    } finally {
      setPuzzleBusy(false);
    }
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      message.success(`Đã sao chép mã ${code}`);
    } catch (_) {
      message.info(`Mã voucher của bạn: ${code}`);
    }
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

  const drawCfg = gameConfig?.games?.LUCKY_DRAW || { enabled: true, winRate: 20, rewards: [] };
  const wheelCfg = gameConfig?.games?.LUCKY_WHEEL || { enabled: true, slices: wheelSlices };
  const scratchCfg = gameConfig?.games?.SCRATCH_CARD || { enabled: true, winRate: 20, rewards: [] };
  const coinCfg = gameConfig?.games?.COIN_SHAKE || { enabled: true, winRate: 30, rewards: [] };
  const puzzleCfg = gameConfig?.games?.CAKE_PUZZLE || { enabled: true, winRate: 100, rewards: [] };

  const drawTags =
    drawCfg.rewards?.length > 0
      ? drawCfg.rewards.map(formatRewardTag)
      : ['Voucher 100K', 'Voucher 50K', 'Voucher 20K', 'Freeship'];
  const scratchTags =
    scratchCfg.rewards?.length > 0
      ? scratchCfg.rewards.map(formatRewardTag)
      : ['Voucher 100K', 'Voucher 50K', 'Voucher 20K', 'Freeship'];
  const coinSummary =
    coinCfg.rewards?.length > 0
      ? coinCfg.rewards.map(formatRewardTag).join(', ')
      : '100K / Freeship';
  const puzzleMainReward = puzzleCfg.rewards?.[0];

  const gameList = [
    {
      key: 'draw',
      title: 'Bốc thăm may mắn',
      subtitle: drawCfg.enabled
        ? `Chọn 1 trong 3 hộp quà bí mật (${drawCfg.winRate}% trúng)`
        : 'Đang tạm tắt bởi quản trị viên',
      enabled: drawCfg.enabled !== false,
      remainMs: drawRemainMs,
      iconBg: 'from-[#E05368] to-[#C84357]',
      activeBorder: 'border-[#C84357] bg-[#FFF6F7]',
      icon: <GiftOutlined className="text-xl text-white" />,
    },
    {
      key: 'wheel',
      title: 'Vòng quay may mắn',
      subtitle: wheelCfg.enabled
        ? `${sliceCount} ô quà tùy chỉnh từ cửa hàng`
        : 'Đang tạm tắt bởi quản trị viên',
      enabled: wheelCfg.enabled !== false,
      remainMs: wheelRemainMs,
      iconBg: 'from-[#E59858] to-[#C87D55]',
      activeBorder: 'border-[#C87D55] bg-[#FFF8F1]',
      icon: <SyncOutlined className="text-xl text-white" />,
    },
    {
      key: 'scratch',
      title: 'Cào thẻ bánh kem',
      subtitle: scratchCfg.enabled
        ? `Cào lớp phủ nhận quà (${scratchCfg.winRate}% trúng)`
        : 'Đang tạm tắt bởi quản trị viên',
      enabled: scratchCfg.enabled !== false,
      remainMs: scratchRemainMs,
      iconBg: 'from-[#4B9B6E] to-[#2F7A4D]',
      activeBorder: 'border-[#2F7A4D] bg-[#F3FAF6]',
      icon: <CreditCardOutlined className="text-xl text-white" />,
    },
    {
      key: 'coin',
      title: 'Lắc xu may mắn',
      subtitle: coinCfg.enabled
        ? `Lắc bình 3s — ${coinCfg.winRate}% trúng quà`
        : 'Đang tạm tắt bởi quản trị viên',
      enabled: coinCfg.enabled !== false,
      remainMs: coinRemainMs,
      iconBg: 'from-[#F59E0B] to-[#D97706]',
      activeBorder: 'border-[#D97706] bg-[#FFFBEB]',
      icon: <DollarOutlined className="text-xl text-white" />,
    },
    {
      key: 'puzzle',
      title: 'Ghép hình bánh kem',
      subtitle: puzzleCfg.enabled
        ? `Xếp hình 3×3 nhận ${puzzleMainReward ? formatRewardTag(puzzleMainReward) : 'Freeship 10K'}`
        : 'Đang tạm tắt bởi quản trị viên',
      enabled: puzzleCfg.enabled !== false,
      remainMs: puzzleRemainMs,
      iconBg: 'from-[#8B5CF6] to-[#6D28D9]',
      activeBorder: 'border-[#7C3AED] bg-[#F5F3FF]',
      icon: <AppstoreOutlined className="text-xl text-white" />,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-5">
      {/* Banner đầu trang gọn gàng */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EAD8C7] bg-gradient-to-r from-[#FFF9F2] via-[#FCEEF1] to-[#F7E3D0] px-6 py-5">
        <div>
          <span className="text-xs font-semibold tracking-wider text-[#C84357] uppercase">
            Giải trí cùng LH Bakery
          </span>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#3F2722] sm:text-3xl">
            Góc Minigame Săn Voucher
          </h1>
          <p className="mt-1 text-xs text-[#7A5B50] sm:text-sm">
            Chọn trò chơi ở cột bên trái để thử vận may —{' '}
            {cooldownHours > 0
              ? `mỗi trò được chơi lại sau ${cooldownHours} tiếng.`
              : 'hiện đang mở chơi không giới hạn lượt!'}
          </p>
        </div>

        <Button
          onClick={onGoAccount}
          className="!h-10 !rounded-xl !border-[#DFC3AB] !font-semibold !text-[#4A2C2A] hover:!border-[#C87D55] hover:!text-[#C87D55]"
        >
          Xem kho Voucher của tôi
        </Button>
      </div>

      {/* BỐ CỤC CHÍNH: TRÁI (CHỌN TRÒ CHƠI) — PHẢI (KHU VỰC CHƠI GAME) */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* CỘT TRÁI: BIỂU TƯỢNG & TÊN 5 TRÒ CHƠI */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="rounded-2xl border border-[#EAD8C7] bg-white p-3.5 shadow-[0_4px_18px_rgba(63,39,34,0.04)]">
            <div className="mb-3 px-1 text-xs font-bold tracking-wider text-[#8C6B5E] uppercase">
              Danh Sách 5 Trò Chơi
            </div>

            <div className="space-y-2.5">
              {gameList.map((game) => {
                const isSelected = activeGame === game.key;
                const isReady = game.remainMs <= 0;
                return (
                  <button
                    key={game.key}
                    type="button"
                    onClick={() => handleSelectGame(game.key)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border-2 p-3 text-left transition-all ${
                      isSelected
                        ? `${game.activeBorder} shadow-xs`
                        : 'border-[#F1E5D9] bg-white hover:border-[#DFC3AB] hover:bg-[#FCF8F4]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br shadow-xs ${game.iconBg}`}
                      >
                        {game.icon}
                      </div>

                      <div className="min-w-0">
                        <div className="truncate font-serif text-[14.5px] font-bold text-[#3F2722]">
                          {game.title}
                        </div>
                        <div className="truncate text-xs text-[#8C6B5E]">{game.subtitle}</div>
                        <div className="mt-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              !game.enabled
                                ? 'bg-[#F3F4F6] text-[#6B7280]'
                                : isReady
                                  ? 'bg-[#EAF6EE] text-[#2F7A4D]'
                                  : 'bg-[#FFF2E2] text-[#C86416]'
                            }`}
                          >
                            <ClockCircleOutlined />
                            {!game.enabled
                              ? 'Đang tạm tắt'
                              : isReady
                                ? 'Sẵn sàng chơi'
                                : `Chờ ${formatCountdown(game.remainMs)}`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <RightOutlined
                      className={`shrink-0 text-xs transition-transform ${
                        isSelected ? 'translate-x-0.5 text-[#3F2722]' : 'text-[#BCA79A]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[#EAD8C7] bg-[#FAF4ED] p-4 text-xs leading-relaxed text-[#6E4D42]">
            <div className="font-bold text-[#3F2722]">Quy định lượt chơi</div>
            <p className="mt-1">
              {cooldownHours > 0 ? (
                <>
                  Mỗi trò chơi có thời gian chờ <strong>{cooldownHours} tiếng</strong> giữa các lượt.
                </>
              ) : (
                <>Hiện các trò chơi đang mở miễn phí thời gian chờ.</>
              )}{' '}
              Voucher trúng thưởng có hạn sử dụng <strong>{voucherExpiryDays} ngày</strong>.
            </p>
          </div>
        </aside>

        {/* CỘT PHẢI: SÂN KHẤU HIỂN THỊ GAME ĐANG CHỌN */}
        <section className="lg:col-span-8">
          <div className="flex min-h-[530px] flex-col justify-between rounded-2xl border border-[#EAD8C7] bg-white p-6 shadow-[0_6px_24px_rgba(63,39,34,0.05)] sm:p-7">
            {/* GAME 1: BỐC THĂM MAY MẮN */}
            {activeGame === 'draw' && (
              <div className="flex flex-1 flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2E6DA] pb-4">
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-[#3F2722]">
                      Bốc Thăm May Mắn
                    </h2>
                    <p className="mt-0.5 text-xs text-[#7A5B50]">
                      Chọn 1 trong 3 hộp quà bí mật bên dưới để mở phần thưởng ngay ({formatCooldownLabel(cooldownHours)}).
                    </p>
                  </div>
                  <Tag
                    color={!drawCfg.enabled ? 'default' : drawRemainMs > 0 ? 'orange' : 'green'}
                    icon={<ClockCircleOutlined />}
                    style={{ borderRadius: 999, fontWeight: 600, margin: 0, padding: '2px 10px' }}
                  >
                    {!drawCfg.enabled
                      ? 'Tạm tắt'
                      : drawRemainMs > 0
                        ? `Chờ ${formatCountdown(drawRemainMs)}`
                        : 'Sẵn sàng'}
                  </Tag>
                </div>

                {!drawCfg.enabled && (
                  <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-center text-xs font-semibold text-[#6B7280]">
                    Trò chơi Bốc thăm may mắn hiện đang được quản trị viên tạm tắt.
                  </div>
                )}

                <div className="my-4 rounded-2xl bg-gradient-to-b from-[#FFF9FA] via-[#FFF1F3] to-[#FDE6EA] px-4 py-7">
                  <div className="mb-5 flex flex-wrap justify-center gap-2">
                    {drawTags.map((p, idx) => (
                      <span
                        key={`${p}-${idx}`}
                        className="rounded-full border border-[#F5CBD3] bg-white/90 px-3 py-0.5 text-[11px] font-bold text-[#C53048]"
                      >
                        {p}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {[0, 1, 2].map((boxIdx) => {
                      const isShaking = drawingBox === boxIdx;
                      const isOpened = openedBox === boxIdx;
                      const disabled = !drawCfg.enabled || drawRemainMs > 0 || drawingBox !== null;
                      const boxPalettes = [
                        { body: 'from-[#E2556A] to-[#C84357]', ribbon: 'bg-[#FDE68A]' },
                        { body: 'from-[#E59858] to-[#C87D55]', ribbon: 'bg-[#FFF3C4]' },
                        { body: 'from-[#4B9B6E] to-[#2F7A4D]', ribbon: 'bg-[#FDE68A]' },
                      ][boxIdx];

                      return (
                        <button
                          key={boxIdx}
                          type="button"
                          disabled={disabled}
                          onClick={() => handlePickBox(boxIdx)}
                          className={`group flex flex-col items-center justify-center rounded-2xl border-2 px-4 py-7 transition-all ${
                            isOpened
                              ? 'border-[#C84357] bg-white shadow-md'
                              : disabled
                                ? 'cursor-not-allowed border-[#EFE1D3] bg-white/75 opacity-70'
                                : 'cursor-pointer border-[#F2CFD6] bg-white/95 hover:-translate-y-2 hover:border-[#C84357] hover:shadow-[0_14px_28px_rgba(200,67,87,0.18)]'
                          } ${isShaking ? 'animate-bounce border-[#C84357]' : ''}`}
                        >
                          {/* Hình hộp quà có nơ ruy băng */}
                          <div className="relative flex flex-col items-center transition-transform duration-200 group-hover:scale-110">
                            {/* Nơ trên nắp */}
                            <div className="-mb-1 flex items-center gap-0.5">
                              <span className={`h-3 w-4 -rotate-15 rounded-full border border-[#D97706]/50 ${boxPalettes.ribbon}`} />
                              <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                              <span className={`h-3 w-4 rotate-15 rounded-full border border-[#D97706]/50 ${boxPalettes.ribbon}`} />
                            </div>
                            {/* Nắp hộp */}
                            <div className={`h-3.5 w-19 rounded-md bg-gradient-to-r ${boxPalettes.body} shadow-xs`} />
                            {/* Thân hộp + dải ruy băng dọc */}
                            <div
                              className={`relative flex h-14 w-16 items-center justify-center overflow-hidden rounded-b-xl bg-gradient-to-b ${boxPalettes.body} shadow-sm`}
                            >
                              <span className={`absolute inset-y-0 w-3 ${boxPalettes.ribbon} opacity-90`} />
                              <GiftOutlined className="relative z-10 text-xl text-[#78350F]" />
                            </div>
                          </div>

                          <span className="mt-4 font-serif text-base font-bold text-[#3F2722]">
                            Hộp quà #{boxIdx + 1}
                          </span>

                          {isOpened && drawResult ? (
                            <span
                              className={`mt-1.5 text-center text-xs font-bold ${
                                drawResult.won ? 'text-[#C53048]' : 'text-[#8C6B5E]'
                              }`}
                            >
                              {drawResult.won
                                ? drawResult.voucher?.title
                                : 'Chúc may mắn lần sau'}
                            </span>
                          ) : (
                            <span className="mt-1 text-xs font-medium text-[#8C6B5E]">
                              {isShaking
                                ? 'Đang mở hộp...'
                                : drawRemainMs > 0
                                  ? 'Đã hết lượt'
                                  : 'Nhấn để mở quà'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAF4ED] px-4 py-3 text-center text-xs text-[#7A5B50]">
                  {drawRemainMs > 0
                    ? `Lượt bốc thăm tiếp theo mở lại sau ${formatCountdown(drawRemainMs)}`
                    : `Tỷ lệ trúng ${drawCfg.winRate}% — Phần thưởng: ${drawTags.join(', ')}!`}
                </div>
              </div>
            )}

            {/* GAME 2: VÒNG QUAY MAY MẮN */}
            {activeGame === 'wheel' && (
              <div className="flex flex-1 flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2E6DA] pb-4">
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-[#3F2722]">
                      Vòng Quay May Mắn
                    </h2>
                    <p className="mt-0.5 text-xs text-[#7A5B50]">
                      Gồm {sliceCount} ô thưởng do cửa hàng thiết lập ({formatCooldownLabel(cooldownHours)}).
                    </p>
                  </div>
                  <Tag
                    color={!wheelCfg.enabled ? 'default' : wheelRemainMs > 0 ? 'orange' : 'green'}
                    icon={<ClockCircleOutlined />}
                    style={{ borderRadius: 999, fontWeight: 600, margin: 0, padding: '2px 10px' }}
                  >
                    {!wheelCfg.enabled
                      ? 'Tạm tắt'
                      : wheelRemainMs > 0
                        ? `Chờ ${formatCountdown(wheelRemainMs)}`
                        : 'Sẵn sàng'}
                  </Tag>
                </div>

                {!wheelCfg.enabled && (
                  <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-center text-xs font-semibold text-[#6B7280]">
                    Vòng quay may mắn hiện đang được quản trị viên tạm tắt.
                  </div>
                )}

                <div className="my-3 flex flex-col items-center rounded-2xl bg-gradient-to-b from-[#FFFBF4] via-[#FFF3E6] to-[#FCE5CE] px-4 py-5">
                  <div className="relative flex items-center justify-center">
                    <div
                      className="absolute -top-3.5 z-20 h-0 w-0"
                      style={{
                        borderLeft: '14px solid transparent',
                        borderRight: '14px solid transparent',
                        borderTop: '28px solid #C84357',
                        filter: 'drop-shadow(0 3px 5px rgba(74,44,42,0.35))',
                      }}
                    />

                    <div
                      className="relative h-76 w-76 rounded-full border-[6px] border-[#8C5230] bg-[#4A2C2A] p-1 shadow-[0_16px_38px_rgba(74,44,42,0.24)] sm:h-[330px] sm:w-[330px]"
                      style={{
                        transform: `rotate(${wheelRotation}deg)`,
                        transition: spinning
                          ? 'transform 4.1s cubic-bezier(0.15, 0.85, 0.15, 1)'
                          : 'none',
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
                              r={i % 2 === 0 ? '3.4' : '2.8'}
                              fill={i % 2 === 0 ? '#FFE082' : '#FFF8E7'}
                              className={spinning ? 'animate-pulse' : ''}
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

                          if (slice.type === 'FREESHIP') {
                            badgeBg = '#2F7A4D';
                            badgeStroke = '#C8E6C9';
                            textColor = '#FFFFFF';
                            mainText = slice.value > 0 ? `FS ${Math.round(slice.value / 1000)}K` : 'FREESHIP';
                            subText = 'MIỄN PHÍ';
                          } else if (slice.type === 'PERCENT') {
                            badgeBg = '#B45309';
                            badgeStroke = '#FDE68A';
                            textColor = '#FFFFFF';
                            mainText = `-${slice.value}%`;
                            subText = 'GIẢM GIÁ';
                          } else if (slice.type === 'FIXED') {
                            const isHigh = Number(slice.value || 0) >= 80000;
                            badgeBg = isHigh ? '#C84357' : '#C87D55';
                            badgeStroke = isHigh ? '#FFE082' : '#FFE8D6';
                            textColor = '#FFFFFF';
                            mainText =
                              slice.value >= 1000
                                ? `${Math.round(slice.value / 1000)}K`
                                : `${slice.value}₫`;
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
                      </svg>
                    </div>

                    {/* Nút QUAY bấm trực tiếp ở tâm vòng quay */}
                    <button
                      type="button"
                      disabled={!wheelCfg.enabled || spinning || wheelRemainMs > 0}
                      onClick={handleSpinWheel}
                      className={`absolute z-20 flex h-16 w-16 flex-col items-center justify-center rounded-full border-4 border-[#FFF7EE] shadow-md transition ${
                        !wheelCfg.enabled || spinning || wheelRemainMs > 0
                          ? 'cursor-not-allowed bg-[#6E5C57] text-white/80'
                          : 'cursor-pointer bg-gradient-to-b from-[#D9475C] to-[#A62438] text-white hover:scale-110 active:scale-95'
                      }`}
                    >
                      <span className="text-xs font-extrabold tracking-wider">
                        {spinning ? '...' : 'QUAY'}
                      </span>
                    </button>
                  </div>

                  {/* Chân đế vòng quay */}
                  <div className="-mt-1 h-4 w-36 rounded-b-xl border-x-2 border-b-2 border-[#7C4527] bg-gradient-to-r from-[#8C5230] via-[#B47047] to-[#8C5230]" />

                  <Button
                    type="primary"
                    size="large"
                    icon={<SyncOutlined spin={spinning} />}
                    disabled={!wheelCfg.enabled || spinning || wheelRemainMs > 0}
                    onClick={handleSpinWheel}
                    className="!mt-4 !h-11 !w-full !max-w-xs !rounded-full !font-semibold"
                  >
                    {!wheelCfg.enabled
                      ? 'Trò chơi đang tạm tắt'
                      : spinning
                        ? 'Đang quay...'
                        : wheelRemainMs > 0
                          ? `Quay lại sau ${formatCountdown(wheelRemainMs)}`
                          : 'Quay thưởng ngay'}
                  </Button>
                </div>
              </div>
            )}

            {/* GAME 3: CÀO THẺ BÁNH KEM */}
            {activeGame === 'scratch' && (
              <div className="flex flex-1 flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2E6DA] pb-4">
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-[#3F2722]">
                      Cào Thẻ Bánh Kem
                    </h2>
                    <p className="mt-0.5 text-xs text-[#7A5B50]">
                      Chọn 1 trong 2 thẻ bánh kem rồi giữ chuột kéo để cào lớp phủ nhận quà ({formatCooldownLabel(cooldownHours)}).
                    </p>
                  </div>
                  <Tag
                    color={!scratchCfg.enabled ? 'default' : scratchRemainMs > 0 ? 'orange' : 'green'}
                    icon={<ClockCircleOutlined />}
                    style={{ borderRadius: 999, fontWeight: 600, margin: 0, padding: '2px 10px' }}
                  >
                    {!scratchCfg.enabled
                      ? 'Tạm tắt'
                      : scratchRemainMs > 0
                        ? `Chờ ${formatCountdown(scratchRemainMs)}`
                        : 'Sẵn sàng'}
                  </Tag>
                </div>

                {!scratchCfg.enabled && (
                  <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-center text-xs font-semibold text-[#6B7280]">
                    Trò chơi Cào thẻ bánh kem hiện đang được quản trị viên tạm tắt.
                  </div>
                )}

                <div className="my-4 rounded-2xl bg-gradient-to-b from-[#F4FBF7] via-[#EDF8F1] to-[#E1F2E8] px-4 py-6">
                  <div className="mb-4 flex flex-wrap justify-center gap-1.5">
                    {scratchTags.map((p, idx) => (
                      <span
                        key={`${p}-${idx}`}
                        className="rounded-full border border-[#BFE4CE] bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#2F7A4D]"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    {[0, 1].map((idx) => (
                      <CakeScratchCard
                        key={`scratch-${idx}-${scratchRound}`}
                        cardNumber={idx + 1}
                        disabled={!scratchCfg.enabled || (scratchRemainMs > 0 && scratchedIndex === null)}
                        lockedByOther={scratchedIndex !== null && scratchedIndex !== idx}
                        result={scratchedIndex === idx ? scratchResult : null}
                        onStartScratch={() => handleStartScratch(idx)}
                        onRevealDone={handleScratchRevealDone}
                      />
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAF4ED] px-4 py-3 text-center text-xs text-[#7A5B50]">
                  {scratchRemainMs > 0
                    ? `Lượt cào thẻ tiếp theo mở lại sau ${formatCountdown(scratchRemainMs)}`
                    : `Tỷ lệ trúng ${scratchCfg.winRate}% — Giữ chuột và kéo trực tiếp lên mặt 1 trong 2 thẻ để cào!`}
                </div>
              </div>
            )}

            {/* GAME 4: LẮC XU MAY MẮN */}
            {activeGame === 'coin' && (
              <div className="flex flex-1 flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2E6DA] pb-4">
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-[#3F2722]">
                      Lắc Xu May Mắn
                    </h2>
                    <p className="mt-0.5 text-xs text-[#7A5B50]">
                      Giữ chuột lắc chiếc bình trong 3 giây để đồng xu rơi ra (Tỷ lệ trúng {coinCfg.winRate}% • {formatCooldownLabel(cooldownHours)}).
                    </p>
                  </div>
                  <Tag
                    color={!coinCfg.enabled ? 'default' : coinRemainMs > 0 ? 'orange' : 'green'}
                    icon={<ClockCircleOutlined />}
                    style={{ borderRadius: 999, fontWeight: 600, margin: 0, padding: '2px 10px' }}
                  >
                    {!coinCfg.enabled
                      ? 'Tạm tắt'
                      : coinRemainMs > 0
                        ? `Chờ ${formatCountdown(coinRemainMs)}`
                        : 'Sẵn sàng'}
                  </Tag>
                </div>

                {!coinCfg.enabled && (
                  <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-center text-xs font-semibold text-[#6B7280]">
                    Trò chơi Lắc xu may mắn hiện đang được quản trị viên tạm tắt.
                  </div>
                )}

                <div className="my-3">
                  <CoinShakeGame
                    disabled={!coinCfg.enabled || coinRemainMs > 0 || coinBusy}
                    result={coinResult}
                    onCompleteShake={handleCompleteCoinShake}
                  />
                </div>

                <div className="rounded-xl bg-[#FAF4ED] px-4 py-3 text-center text-xs text-[#7A5B50]">
                  {coinRemainMs > 0
                    ? `Lượt lắc xu tiếp theo mở lại sau ${formatCountdown(coinRemainMs)}`
                    : `Tỷ lệ trúng ${coinCfg.winRate}% — Quà tặng: ${coinSummary}!`}
                </div>
              </div>
            )}

            {/* GAME 5: GHÉP HÌNH BÁNH KEM 3x3 */}
            {activeGame === 'puzzle' && (
              <div className="flex flex-1 flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2E6DA] pb-4">
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-[#3F2722]">
                      Ghép Hình Bánh Kem (3×3)
                    </h2>
                    <p className="mt-0.5 text-xs text-[#7A5B50]">
                      Bấm chọn 2 mảnh hoặc kéo thả để đổi chỗ. Hoàn thành 9 mảnh nhận ngay{' '}
                      <strong>{puzzleMainReward?.label || 'Voucher Freeship 10.000 ₫'}</strong>!
                    </p>
                  </div>
                  <Tag
                    color={!puzzleCfg.enabled ? 'default' : puzzleRemainMs > 0 ? 'orange' : 'green'}
                    icon={<ClockCircleOutlined />}
                    style={{ borderRadius: 999, fontWeight: 600, margin: 0, padding: '2px 10px' }}
                  >
                    {!puzzleCfg.enabled
                      ? 'Tạm tắt'
                      : puzzleRemainMs > 0
                        ? `Chờ ${formatCountdown(puzzleRemainMs)}`
                        : 'Sẵn sàng'}
                  </Tag>
                </div>

                {!puzzleCfg.enabled && (
                  <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-center text-xs font-semibold text-[#6B7280]">
                    Trò chơi Ghép hình bánh kem hiện đang được quản trị viên tạm tắt.
                  </div>
                )}

                <div className="my-3 rounded-2xl bg-gradient-to-b from-[#FAF8FF] via-[#F4F0FF] to-[#ECE5FF] px-4 py-5">
                  <CakePuzzleGame
                    disabled={!puzzleCfg.enabled || puzzleRemainMs > 0 || puzzleBusy}
                    completedResult={puzzleResult}
                    onPuzzleSolved={handlePuzzleSolved}
                  />
                </div>

                <div className="rounded-xl bg-[#FAF4ED] px-4 py-3 text-center text-xs text-[#7A5B50]">
                  {puzzleRemainMs > 0
                    ? `Lượt ghép hình tiếp theo mở lại sau ${formatCountdown(puzzleRemainMs)}`
                    : 'Mảnh đặt đúng vị trí sẽ hiện viền xanh lá. Hoàn thành 9/9 để nhận quà!'}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* POPUP KẾT QUẢ GIẢI TRÍ + TẤM VÉ VOUCHER THẬT */}
      <Modal
        open={Boolean(resultModal)}
        onCancel={() => setResultModal(null)}
        footer={null}
        centered
        width={480}
        styles={{ body: { padding: 0, overflow: 'hidden', borderRadius: 20 } }}
      >
        {resultModal && (() => {
          const v = resultModal.voucher;
          const isFreeship = v?.discountType === 'FREESHIP';
          const isPercent = v?.discountType === 'PERCENT';
          const shortValue = v
            ? isFreeship
              ? v.discountValue > 0
                ? `${Math.round(v.discountValue / 1000)}K`
                : 'FREE'
              : isPercent
                ? `-${v.discountValue}%`
                : v.discountValue >= 1000
                  ? `${Math.round(Number(v.discountValue || 0) / 1000)}K`
                  : `${v.discountValue}₫`
            : '';

          return (
            <div className="overflow-hidden rounded-[20px] bg-white">
              {/* Phần đầu popup mang không khí lễ hội */}
              <div
                className={`relative px-6 pt-7 pb-6 text-center ${
                  resultModal.won
                    ? 'bg-gradient-to-br from-[#C84357] via-[#DD6452] to-[#E59858] text-white'
                    : 'bg-gradient-to-br from-[#F7ECE1] to-[#EAD8C7] text-[#3F2722]'
                }`}
              >
                {/* Hạt confetti trang trí khi trúng thưởng */}
                {resultModal.won && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-45">
                    <span className="absolute top-4 left-8 h-2.5 w-2.5 rotate-12 rounded-xs bg-[#FDE68A]" />
                    <span className="absolute top-10 right-12 h-2 w-2 rounded-full bg-white" />
                    <span className="absolute bottom-5 left-14 h-2 w-2 rounded-full bg-[#FDE68A]" />
                    <span className="absolute top-5 right-24 h-3 w-1.5 -rotate-45 rounded-full bg-[#A7F3D0]" />
                    <span className="absolute right-8 bottom-6 h-2.5 w-2.5 rotate-45 rounded-xs bg-[#FDE68A]" />
                  </div>
                )}

                <div
                  className={`relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg ${
                    resultModal.won
                      ? 'animate-bounce border-2 border-[#FEF08A] bg-white/20 text-3xl text-[#FEF08A] backdrop-blur-xs'
                      : 'bg-white text-3xl text-[#B08D7C]'
                  }`}
                >
                  {resultModal.won ? <TrophyOutlined /> : <SmileOutlined />}
                </div>

                {resultModal.won && (
                  <div className="mt-3 inline-block rounded-full bg-white/20 px-3 py-0.5 text-[10px] font-extrabold tracking-widest uppercase">
                    Ting Ting • Trúng Quà Rồi!
                  </div>
                )}

                <h3
                  className={`mt-2 font-serif text-2xl font-bold ${
                    resultModal.won ? 'text-white' : 'text-[#3F2722]'
                  }`}
                >
                  {resultModal.title}
                </h3>
                <p
                  className={`mt-1 text-xs sm:text-sm ${
                    resultModal.won ? 'text-white/90' : 'text-[#6E4D42]'
                  }`}
                >
                  {resultModal.message}
                </p>
              </div>

              {/* Phần thân popup: Tấm vé thật có cuống xé và răng cưa */}
              <div className="bg-[#FAF5EF] px-5 py-6">
                {v ? (
                  <div className="relative mx-auto flex w-full overflow-hidden rounded-2xl border-2 border-[#E3B873] bg-[#FFFDF9] shadow-[0_10px_26px_rgba(180,83,9,0.16)]">
                    {/* Cuống vé bên trái */}
                    <div
                      className={`flex w-28 shrink-0 flex-col items-center justify-center px-2 py-4 text-center text-white ${
                        isFreeship
                          ? 'bg-gradient-to-b from-[#2F7A4D] to-[#215B38]'
                          : 'bg-gradient-to-b from-[#C84357] to-[#9E2A3D]'
                      }`}
                    >
                      <span className="text-[9px] font-bold tracking-widest uppercase opacity-85">
                        {isFreeship ? 'FREESHIP' : 'GIẢM GIÁ'}
                      </span>
                      <span className="mt-0.5 font-serif text-3xl leading-none font-extrabold text-[#FEF08A]">
                        {shortValue}
                      </span>
                      <span className="mt-1.5 rounded-full bg-white/20 px-2 py-0.5 text-[9px] font-semibold">
                        LH Bakery
                      </span>
                    </div>

                    {/* Đường răng cưa & 2 lỗ khuyết hình bán nguyệt ở đường xé vé */}
                    <div className="relative w-0 border-r-2 border-dashed border-[#DFC1A3]">
                      <span className="absolute -top-3 -left-2.5 h-5 w-5 rounded-full border-b-2 border-[#E3B873] bg-[#FAF5EF]" />
                      <span className="absolute -bottom-3 -left-2.5 h-5 w-5 rounded-full border-t-2 border-[#E3B873] bg-[#FAF5EF]" />
                    </div>

                    {/* Thân vé bên phải chứa tên ưu đãi, hạn dùng & mã vé */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between px-4 py-3.5 text-left">
                      <div>
                        <div className="text-[10px] font-bold tracking-wider text-[#B4693E] uppercase">
                          Phiếu Quà Tặng Chính Thức
                        </div>
                        <div className="mt-0.5 line-clamp-2 font-serif text-sm font-bold text-[#3F2722]">
                          {v.title}
                        </div>
                        {formatVoucherReceivedAt(v.createdAt) && (
                          <div className="mt-1 text-[11px] text-[#6E4D42]">
                            Nhận lúc: {formatVoucherReceivedAt(v.createdAt)}
                          </div>
                        )}
                        <div className="mt-1 text-[11px] text-[#8C6B5E]">
                          HSD: {new Date(v.expiresAt).toLocaleDateString('vi-VN')}
                          {Number(v.minOrderValue || 0) > 0 && (
                            <span>
                              {' '}• Đơn từ {Number(v.minOrderValue).toLocaleString('vi-VN')} ₫
                            </span>
                          )}
                          {isPercent && Number(v.maxDiscount || 0) > 0 && (
                            <span>
                              {' '}• Tối đa {Number(v.maxDiscount).toLocaleString('vi-VN')} ₫
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-dashed border-[#DFB895] bg-[#FFF6EC] px-2.5 py-1.5">
                        <span className="truncate font-mono text-sm font-extrabold tracking-wider text-[#C53048]">
                          {v.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(v.code)}
                          className="flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-bold text-[#5C3D35] shadow-2xs transition hover:bg-[#C87D55] hover:text-white"
                          title="Sao chép mã"
                        >
                          <CopyOutlined />
                          <span>Chép</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#EAD8C7] bg-white px-4 py-3 text-center text-xs text-[#7A5B50]">
                    Chưa trúng đợt này rồi! Chúc bạn may mắn hơn ở lượt tiếp theo nhé.
                  </div>
                )}

                {resultModal.puzzleCake && (
                  <div className="mt-4 rounded-2xl border border-[#E7D4C3] bg-white p-3.5 text-left shadow-2xs">
                    <div className="text-xs font-bold text-[#C84357]">
                      Bạn có muốn đưa chiếc bánh mình vừa tự tay hoàn thành về nhà không?
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <img
                        src={resultModal.puzzleCake.image}
                        alt={resultModal.puzzleCake.name}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 shrink-0 rounded-xl border border-[#EFE1D3] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-serif text-sm font-bold text-[#3F2722]">
                          {resultModal.puzzleCake.name}
                        </div>
                        <div className="font-price text-sm font-bold text-[#C53048]">
                          {resultModal.puzzleCake.priceText || 'Xem giá tại tiệm'}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <Button
                          type="primary"
                          size="small"
                          icon={<ShoppingCartOutlined />}
                          onClick={() => {
                            const cake = resultModal.puzzleCake;
                            setResultModal(null);
                            if (Number(cake.stock ?? 0) > 0 && onBuyCake) {
                              onBuyCake(cake);
                            } else {
                              onSelectProduct?.(cake);
                            }
                          }}
                          className="!rounded-lg !font-semibold"
                        >
                          Mua ngay
                        </Button>
                        <button
                          type="button"
                          onClick={() => {
                            const cake = resultModal.puzzleCake;
                            setResultModal(null);
                            onSelectProduct?.(cake);
                          }}
                          className="cursor-pointer text-[11px] font-semibold text-[#7A5B50] underline hover:text-[#C87D55]"
                        >
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-5 flex justify-center gap-2.5">
                  <Button
                    onClick={() => setResultModal(null)}
                    className="!h-10 !rounded-full !px-5 !font-semibold"
                  >
                    Đóng
                  </Button>
                  {resultModal.won && (
                    <Button
                      type="primary"
                      onClick={() => {
                        setResultModal(null);
                        onGoAccount?.();
                      }}
                      className="!h-10 !rounded-full !px-6 !font-semibold"
                    >
                      Dùng ngay tại Kho Voucher
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
