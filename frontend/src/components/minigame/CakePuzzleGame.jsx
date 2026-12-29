import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Spin } from 'antd';
import { CheckCircleFilled, ReloadOutlined } from '@ant-design/icons';
import { productApi } from '../../api/productApi';
import lhLogo from '../../assets/lh-logo.jpg';

const GRID_SIZE = 3;
const TOTAL_TILES = GRID_SIZE * GRID_SIZE;

const createShuffledBoard = () => {
  const arr = Array.from({ length: TOTAL_TILES }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (arr.every((val, idx) => val === idx)) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
};

export default function CakePuzzleGame({ disabled, completedResult, onPuzzleSolved }) {
  const [loadingCake, setLoadingCake] = useState(true);
  const [cakeInfo, setCakeInfo] = useState({ name: 'Bánh kem LH Bakery', image: lhLogo });
  const [board, setBoard] = useState(() => createShuffledBoard());
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);
  const [moves, setMoves] = useState(0);

  const solvedCalledRef = useRef(Boolean(completedResult));

  useEffect(() => {
    let active = true;
    const pickRandomShopCake = async () => {
      setLoadingCake(true);
      try {
        const { data } = await productApi.getProducts({ category: 'all', page: 1, limit: 60 });
        const allWithImage = (data?.products || []).filter((p) => p?.image);
        const inStock = allWithImage.filter((p) => Number(p.stock ?? 0) > 0);
        const pool = inStock.length > 0 ? inStock : allWithImage;
        if (active && pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          setCakeInfo(picked);
        }
      } catch (_) {
        // Giữ ảnh mặc định của tiệm nếu mạng chậm
      } finally {
        if (active) setLoadingCake(false);
      }
    };
    pickRandomShopCake();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!completedResult && !disabled) {
      solvedCalledRef.current = false;
    }
  }, [completedResult, disabled]);

  const correctCount = useMemo(
    () => board.filter((tileVal, idx) => tileVal === idx).length,
    [board]
  );

  const isSolved = Boolean(completedResult) || correctCount === TOTAL_TILES;

  const swapTiles = (idxA, idxB) => {
    if (disabled || isSolved || idxA === idxB || idxA === null || idxB === null) return;
    setBoard((prev) => {
      const next = [...prev];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      const nowSolved = next.every((val, idx) => val === idx);
      if (nowSolved && !solvedCalledRef.current) {
        solvedCalledRef.current = true;
        setTimeout(() => onPuzzleSolved?.(cakeInfo), 260);
      }
      return next;
    });
    setMoves((m) => m + 1);
    setSelectedIdx(null);
  };

  const handleTileClick = (idx) => {
    if (disabled || isSolved) return;
    if (selectedIdx === null) {
      setSelectedIdx(idx);
    } else if (selectedIdx === idx) {
      setSelectedIdx(null);
    } else {
      swapTiles(selectedIdx, idx);
    }
  };

  const handleResetPuzzle = () => {
    if (disabled || isSolved) return;
    setBoard(createShuffledBoard());
    setSelectedIdx(null);
    setMoves(0);
  };

  if (loadingCake) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <Spin />
        <span className="mt-2 text-xs text-[#8C6B5E]">Đang chọn mẫu bánh ngẫu nhiên...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center py-2">
      {/* Thanh tiến độ gọn phía trên bảng 3x3 */}
      <div className="mb-3 flex w-full max-w-[310px] items-center justify-between gap-3 text-xs font-semibold text-[#6E4D42]">
        <span className="truncate font-bold text-[#3F2722]" title={cakeInfo.name}>
          {cakeInfo.name}
        </span>
        <div className="flex shrink-0 items-center gap-2.5">
          <span>
            Đúng:{' '}
            <strong className="text-[#2F7A4D]">
              {isSolved ? TOTAL_TILES : correctCount}/{TOTAL_TILES}
            </strong>
          </span>
          <span>Bước: {moves}</span>
        </div>
      </div>

      {/* Bảng Puzzle 3x3 đánh số 1..9 */}
      <div
        className={`grid grid-cols-3 gap-1.5 rounded-2xl border-3 border-[#DFC1A3] bg-gradient-to-br from-[#F7E8D8] to-[#EAD1B8] p-2 shadow-[0_12px_28px_rgba(74,44,42,0.14)] ${
          disabled && !isSolved ? 'opacity-65' : ''
        }`}
        style={{ width: 310, height: 310 }}
      >
        {(isSolved ? Array.from({ length: TOTAL_TILES }, (_, i) => i) : board).map(
          (tileVal, slotIdx) => {
            const origRow = Math.floor(tileVal / GRID_SIZE);
            const origCol = tileVal % GRID_SIZE;
            const bgX = (origCol / (GRID_SIZE - 1)) * 100;
            const bgY = (origRow / (GRID_SIZE - 1)) * 100;
            const isSelected = selectedIdx === slotIdx;
            const isCorrectSlot = tileVal === slotIdx;

            return (
              <button
                key={slotIdx}
                type="button"
                draggable={!disabled && !isSolved}
                onDragStart={() => setDragIdx(slotIdx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  swapTiles(dragIdx, slotIdx);
                  setDragIdx(null);
                }}
                onClick={() => handleTileClick(slotIdx)}
                disabled={disabled && !isSolved}
                className={`relative h-full w-full overflow-hidden rounded-lg transition-all duration-150 ${
                  disabled || isSolved
                    ? 'cursor-default'
                    : 'cursor-pointer hover:scale-[1.03] hover:brightness-105'
                } ${
                  isSelected
                    ? 'z-10 scale-95 ring-3 ring-[#C84357] shadow-md'
                    : !isSolved && isCorrectSlot
                      ? 'ring-2 ring-[#2F7A4D]'
                      : 'ring-1 ring-white/80'
                }`}
                style={{
                  backgroundImage: `url("${cakeInfo.image}")`,
                  backgroundSize: '300% 300%',
                  backgroundPosition: `${bgX}% ${bgY}%`,
                  backgroundRepeat: 'no-repeat',
                }}
              >
                {isCorrectSlot && !isSolved && (
                  <CheckCircleFilled className="absolute right-1 bottom-1 text-xs text-[#2F7A4D] drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]" />
                )}
              </button>
            );
          }
        )}
      </div>

      {!isSolved && !disabled && (
        <Button
          size="small"
          icon={<ReloadOutlined />}
          onClick={handleResetPuzzle}
          className="!mt-3 !rounded-lg"
        >
          Xáo lại mảnh
        </Button>
      )}
    </div>
  );
}
