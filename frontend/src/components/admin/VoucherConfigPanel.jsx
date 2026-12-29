import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Switch,
  Table,
  Tag,
  message,
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  GiftOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  SendOutlined,
  SyncOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { adminApi } from '../../api/adminApi';

const GAME_META = [
  { key: 'LUCKY_DRAW', title: 'Bốc thăm may mắn', hasWinRate: true },
  { key: 'LUCKY_WHEEL', title: 'Vòng quay may mắn', hasWinRate: false },
  { key: 'SCRATCH_CARD', title: 'Cào thẻ bánh kem', hasWinRate: true },
  { key: 'COIN_SHAKE', title: 'Lắc xu may mắn', hasWinRate: true },
  { key: 'CAKE_PUZZLE', title: 'Ghép hình bánh kem', hasWinRate: true },
];

const DISCOUNT_TYPE_OPTIONS = [
  { value: 'FIXED', label: 'Giảm tiền mặt (₫)' },
  { value: 'PERCENT', label: 'Giảm theo %' },
  { value: 'FREESHIP', label: 'Freeship' },
];

const WHEEL_TYPE_OPTIONS = [
  ...DISCOUNT_TYPE_OPTIONS,
  { value: 'NONE', label: 'Chúc may mắn (Không thưởng)' },
];

const SOURCE_LABELS = {
  ALL: 'Tất cả nguồn',
  LUCKY_DRAW: 'Bốc thăm may mắn',
  LUCKY_WHEEL: 'Vòng quay may mắn',
  SCRATCH_CARD: 'Cào thẻ bánh kem',
  COIN_SHAKE: 'Lắc xu may mắn',
  CAKE_PUZZLE: 'Ghép hình bánh kem',
  LOYALTY_REDEEM: 'Đổi điểm tích lũy',
  ADMIN_CAMPAIGN: 'Chiến dịch lễ hội',
  ADMIN_GIFT: 'Admin phát tặng',
};

const TIER_OPTIONS = [
  { value: 'GOLD', label: 'Khách hàng Vàng (> 20 đơn)' },
  { value: 'SILVER', label: 'Khách hàng Bạc (> 10 đơn)' },
  { value: 'BRONZE', label: 'Khách hàng Đồng (> 5 đơn)' },
  { value: 'POTENTIAL', label: 'Khách hàng Tiềm năng (1–5 đơn)' },
  { value: 'NEW', label: 'Khách hàng Mới (0 đơn)' },
];

const toLocalDateInput = (dateVal) => {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const defaultFutureDateInput = (days = 30) =>
  toLocalDateInput(new Date(Date.now() + days * 24 * 60 * 60 * 1000));

const formatVoucherReceivedAt = (dateVal) => {
  if (!dateVal) return null;
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} • ${pad(d.getDate())}/${pad(
    d.getMonth() + 1
  )}/${d.getFullYear()}`;
};

const autoBuildRewardLabel = (type, value) => {
  if (type === 'NONE') return 'Chúc may mắn';
  if (type === 'PERCENT') return `Voucher giảm ${value || 10}%`;
  if (type === 'FREESHIP') {
    return Number(value || 0) > 0
      ? `Voucher Freeship ${Number(value).toLocaleString('vi-VN')} ₫`
      : 'Voucher Miễn phí vận chuyển';
  }
  return `Voucher giảm ${Number(value || 20000).toLocaleString('vi-VN')} ₫`;
};

export default function VoucherConfigPanel() {
  const [subTab, setSubTab] = useState('minigame'); // 'minigame' | 'campaigns' | 'distribute'

  // 1. Minigame Config State
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [minigameConfig, setMinigameConfig] = useState(null);
  const [activeGameKey, setActiveGameKey] = useState('LUCKY_DRAW');

  // 2. Campaigns & Issued Vouchers State
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [overview, setOverview] = useState({
    stats: {},
    campaigns: [],
    issuedVouchers: [],
    customers: [],
  });
  const [filterSource, setFilterSource] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterSearch, setFilterSearch] = useState('');

  // Modal tạo/sửa chiến dịch
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [campaignForm, setCampaignForm] = useState({
    code: '',
    title: '',
    description: '',
    discountType: 'FIXED',
    discountValue: 50000,
    minOrderValue: 0,
    maxDiscount: 0,
    usageLimit: 100,
    isActive: true,
    expiresAt: defaultFutureDateInput(30),
  });

  // Form phát tặng voucher trực tiếp
  const [distributing, setDistributing] = useState(false);
  const [giftForm, setGiftForm] = useState({
    targetType: 'ALL',
    targetTiers: ['GOLD', 'SILVER'],
    userIds: [],
    title: 'Voucher Tri Ân Khách Hàng LH Bakery',
    codePrefix: 'LHGIFT',
    discountType: 'FIXED',
    discountValue: 30000,
    minOrderValue: 0,
    maxDiscount: 0,
    expiryDays: 30,
    sendNotification: true,
  });

  const fetchVoucherOverview = useCallback(async () => {
    const { data } = await adminApi.getVouchers({
      source: filterSource,
      status: filterStatus,
      search: filterSearch,
    });
    return data;
  }, [filterSource, filterStatus, filterSearch]);

  const loadVoucherOverview = useCallback(async () => {
    setLoadingVouchers(true);
    try {
      const data = await fetchVoucherOverview();
      setOverview(data);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách Voucher.');
    } finally {
      setLoadingVouchers(false);
    }
  }, [fetchVoucherOverview]);

  useEffect(() => {
    let active = true;
    adminApi
      .getMinigameConfig()
      .then(({ data }) => {
        if (active) setMinigameConfig(data.config);
      })
      .catch((err) => {
        if (active) message.error(err.response?.data?.message || 'Không thể tải cấu hình Minigame.');
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoadingVouchers(true);
      fetchVoucherOverview()
        .then((data) => {
          if (active) setOverview(data);
        })
        .catch((err) => {
          if (active) message.error(err.response?.data?.message || 'Không thể tải danh sách Voucher.');
        })
        .finally(() => {
          if (active) setLoadingVouchers(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [fetchVoucherOverview]);

  // --- Handlers cho cấu hình Minigame ---
  const updateGameField = (gameKey, patch) => {
    setMinigameConfig((prev) => ({
      ...prev,
      games: {
        ...prev.games,
        [gameKey]: {
          ...prev.games[gameKey],
          ...patch,
        },
      },
    }));
  };

  const updateRewardRow = (gameKey, index, patch) => {
    setMinigameConfig((prev) => {
      const isWheel = gameKey === 'LUCKY_WHEEL';
      const listKey = isWheel ? 'slices' : 'rewards';
      const list = [...(prev.games[gameKey]?.[listKey] || [])];
      const current = { ...list[index], ...patch };

      if (patch.type && patch.type !== list[index]?.type) {
        if (patch.type === 'NONE') {
          current.value = 0;
          current.minOrderValue = 0;
          current.maxDiscount = 0;
          current.isWin = false;
          current.label = 'Chúc may mắn';
        } else {
          current.isWin = true;
          if (patch.type === 'PERCENT') {
            current.value = Math.min(100, Math.max(1, Number(current.value) > 100 ? 15 : Number(current.value) || 15));
          } else if (patch.type === 'FIXED') {
            current.value = Number(current.value) >= 1000 ? current.value : 20000;
          } else if (patch.type === 'FREESHIP') {
            current.value = 0;
          }
          current.label = autoBuildRewardLabel(patch.type, current.value);
        }
      }

      list[index] = current;
      return {
        ...prev,
        games: {
          ...prev.games,
          [gameKey]: {
            ...prev.games[gameKey],
            [listKey]: list,
          },
        },
      };
    });
  };

  const addRewardRow = (gameKey) => {
    setMinigameConfig((prev) => {
      const isWheel = gameKey === 'LUCKY_WHEEL';
      const listKey = isWheel ? 'slices' : 'rewards';
      const list = [...(prev.games[gameKey]?.[listKey] || [])];
      if (list.length >= 12) {
        message.warning('Tối đa 12 phần thưởng / ô cho mỗi trò chơi.');
        return prev;
      }
      const nextItem = isWheel
        ? {
            index: list.length,
            label: 'Voucher 30k',
            type: 'FIXED',
            value: 30000,
            minOrderValue: 0,
            maxDiscount: 0,
            weight: 10,
            isWin: true,
          }
        : {
            id: `rw-${Date.now()}`,
            label: 'Voucher giảm 30.000 ₫',
            type: 'FIXED',
            value: 30000,
            minOrderValue: 0,
            maxDiscount: 0,
            weight: 20,
          };
      return {
        ...prev,
        games: {
          ...prev.games,
          [gameKey]: {
            ...prev.games[gameKey],
            [listKey]: [...list, nextItem],
          },
        },
      };
    });
  };

  const removeRewardRow = (gameKey, index) => {
    setMinigameConfig((prev) => {
      const isWheel = gameKey === 'LUCKY_WHEEL';
      const listKey = isWheel ? 'slices' : 'rewards';
      const list = [...(prev.games[gameKey]?.[listKey] || [])];
      const minLen = isWheel ? 4 : 1;
      if (list.length <= minLen) {
        message.warning(`Cần giữ lại tối thiểu ${minLen} mục.`);
        return prev;
      }
      const next = list
        .filter((_, idx) => idx !== index)
        .map((item, idx) => (isWheel ? { ...item, index: idx } : item));
      return {
        ...prev,
        games: {
          ...prev.games,
          [gameKey]: {
            ...prev.games[gameKey],
            [listKey]: next,
          },
        },
      };
    });
  };

  const handleSaveMinigameConfig = async () => {
    if (!minigameConfig) return;
    setSavingConfig(true);
    try {
      const { data } = await adminApi.saveMinigameConfig(minigameConfig);
      setMinigameConfig(data.config);
      message.success(data.message || 'Đã lưu cấu hình Voucher cho Minigame!');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể lưu cấu hình Minigame.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetMinigameConfig = async () => {
    setSavingConfig(true);
    try {
      const { data } = await adminApi.resetMinigameConfig();
      setMinigameConfig(data.config);
      message.success(data.message || 'Đã khôi phục cấu hình Minigame mặc định!');
    } catch {
      message.error('Không thể khôi phục cấu hình mặc định.');
    } finally {
      setSavingConfig(false);
    }
  };

  // --- Handlers cho Chiến dịch Voucher ---
  const openCreateCampaignModal = () => {
    setEditingCampaign(null);
    setCampaignForm({
      code: '',
      title: '',
      description: '',
      discountType: 'FIXED',
      discountValue: 50000,
      minOrderValue: 200000,
      maxDiscount: 0,
      usageLimit: 100,
      isActive: true,
      expiresAt: defaultFutureDateInput(30),
    });
    setCampaignModalOpen(true);
  };

  const openEditCampaignModal = (camp) => {
    setEditingCampaign(camp);
    setCampaignForm({
      code: camp.code,
      title: camp.title,
      description: camp.description || '',
      discountType: camp.discountType,
      discountValue: camp.discountValue,
      minOrderValue: camp.minOrderValue || 0,
      maxDiscount: camp.maxDiscount || 0,
      usageLimit: camp.usageLimit || 0,
      isActive: Boolean(camp.isActive),
      expiresAt: toLocalDateInput(camp.expiresAt) || defaultFutureDateInput(30),
    });
    setCampaignModalOpen(true);
  };

  const handleSaveCampaign = async () => {
    if (!campaignForm.expiresAt) {
      message.warning('Vui lòng chọn ngày hết hạn cho chiến dịch voucher.');
      return;
    }
    const expDate = new Date(`${campaignForm.expiresAt}T23:59:59`);
    if (Number.isNaN(expDate.getTime())) {
      message.warning('Ngày hết hạn voucher không hợp lệ.');
      return;
    }
    setSavingCampaign(true);
    try {
      const payload = {
        ...campaignForm,
        expiresAt: expDate.toISOString(),
      };
      if (editingCampaign) {
        const { data } = await adminApi.updateVoucherCampaign(editingCampaign.id, payload);
        message.success(data.message || 'Đã cập nhật chiến dịch Voucher!');
      } else {
        const { data } = await adminApi.createVoucherCampaign(payload);
        message.success(data.message || 'Đã tạo chiến dịch Voucher mới!');
      }
      setCampaignModalOpen(false);
      loadVoucherOverview();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể lưu chiến dịch Voucher.');
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleToggleCampaignActive = async (camp, checked) => {
    try {
      await adminApi.updateVoucherCampaign(camp.id, { isActive: checked });
      message.success(checked ? `Đã bật mã ${camp.code}` : `Đã tạm tắt mã ${camp.code}`);
      loadVoucherOverview();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleDeleteCampaign = async (id) => {
    try {
      await adminApi.deleteVoucherCampaign(id);
      message.success('Đã xóa chiến dịch Voucher!');
      loadVoucherOverview();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xóa chiến dịch.');
    }
  };

  // --- Handlers cho Phát tặng & Thu hồi Voucher ---
  const handleDistributeVoucher = async () => {
    setDistributing(true);
    try {
      const { data } = await adminApi.distributeVouchers(giftForm);
      message.success(data.message || `Đã phát tặng voucher cho ${data.count} khách hàng!`);
      loadVoucherOverview();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể phát tặng voucher.');
    } finally {
      setDistributing(false);
    }
  };

  const handleRevokeVoucher = async (id) => {
    try {
      const { data } = await adminApi.revokeVoucher(id);
      message.success(data.message || 'Đã thu hồi voucher!');
      loadVoucherOverview();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể thu hồi voucher.');
    }
  };

  const activeGameObj = minigameConfig?.games?.[activeGameKey];
  const isWheelActive = activeGameKey === 'LUCKY_WHEEL';
  const activeRows = useMemo(
    () => (isWheelActive ? activeGameObj?.slices || [] : activeGameObj?.rewards || []),
    [isWheelActive, activeGameObj]
  );
  const totalRowWeight = useMemo(
    () => activeRows.reduce((s, r) => s + Math.max(1, Number(r.weight || 1)), 0),
    [activeRows]
  );

  const voucherColumns = [
    {
      title: 'Mã & Tên Voucher',
      key: 'title',
      render: (_, r) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-extrabold text-[#C53048]">{r.code}</span>
            <Tag
              color={
                r.discountType === 'FREESHIP'
                  ? 'green'
                  : r.discountType === 'PERCENT'
                    ? 'orange'
                    : 'volcano'
              }
              style={{ margin: 0, borderRadius: 999 }}
            >
              {r.discountType === 'FREESHIP'
                ? r.discountValue > 0
                  ? `Freeship ${Number(r.discountValue).toLocaleString('vi-VN')} ₫`
                  : 'Freeship 100%'
                : r.discountType === 'PERCENT'
                  ? `-${r.discountValue}%`
                  : `-${Number(r.discountValue || 0).toLocaleString('vi-VN')} ₫`}
            </Tag>
          </div>
          <div className="mt-0.5 text-xs font-semibold text-[#3F2722]">{r.title}</div>
          {Number(r.minOrderValue || 0) > 0 && (
            <div className="text-[11px] text-[#8C6B5E]">
              Đơn tối thiểu: {Number(r.minOrderValue).toLocaleString('vi-VN')} ₫
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Khách Hàng',
      key: 'user',
      render: (_, r) => (
        <div className="text-xs">
          <div className="font-semibold text-[#3F2722]">{r.user?.fullName || 'Khách hàng'}</div>
          <div className="text-[11px] text-[#8C6B5E]">{r.user?.email}</div>
        </div>
      ),
    },
    {
      title: 'Nguồn',
      dataIndex: 'source',
      width: 150,
      render: (s) => <Tag style={{ margin: 0 }}>{SOURCE_LABELS[s] || s}</Tag>,
    },
    {
      title: 'Thời Gian Nhận',
      dataIndex: 'createdAt',
      width: 145,
      render: (val) => (
        <span className="text-xs text-[#5C3D35]">
          {formatVoucherReceivedAt(val) || '—'}
        </span>
      ),
    },
    {
      title: 'Hạn Dùng & Trạng Thái',
      key: 'status',
      width: 165,
      render: (_, r) => {
        const expired = new Date(r.expiresAt) <= new Date();
        return (
          <div className="text-xs">
            <Tag
              color={r.isUsed ? 'default' : expired ? 'red' : 'green'}
              style={{ margin: 0, borderRadius: 999 }}
            >
              {r.isUsed ? 'Đã sử dụng' : expired ? 'Hết hạn' : 'Chưa dùng'}
            </Tag>
            <div className="mt-1 text-[11px] text-[#8C6B5E]">
              HSD: {new Date(r.expiresAt).toLocaleDateString('vi-VN')}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Thao Tác',
      key: 'action',
      width: 90,
      render: (_, r) =>
        !r.isUsed ? (
          <Popconfirm
            title="Thu hồi voucher chưa sử dụng này?"
            okText="Thu hồi"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleRevokeVoucher(r.id)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        ) : (
          <span className="text-[11px] text-[#9A7A6D]">Đã khóa</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Đầu mục & 3 tab con */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D3] pb-4">
        <div>
          <h3 className="font-serif text-xl font-bold text-[#4A2C2A]">
            Quản Lý &amp; Cấu Hình Voucher Toàn Hệ Thống
          </h3>
          <p className="text-xs text-[#8C6B5E]">
            Tùy chỉnh giải thưởng Voucher cho 5 Minigame, tạo mã chiến dịch lễ hội hoặc phát tặng trực tiếp cho khách hàng.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: 'minigame', label: 'Voucher Minigame (5 Game)' },
            { key: 'campaigns', label: `Chiến Dịch Mã Voucher (${overview.campaigns?.length || 0})` },
            { key: 'distribute', label: 'Phát Tặng & Kho Voucher' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                subTab === t.key
                  ? 'border-[#4A2C2A] bg-[#4A2C2A] text-[#FFF7EE]'
                  : 'border-[#E6D5C5] bg-[#FAF4ED] text-[#6E4D42] hover:border-[#C87D55]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: CẤU HÌNH VOUCHER CHO 5 MINIGAME */}
      {/* ================================================================= */}
      {subTab === 'minigame' && (
        <div>
          {loadingConfig || !minigameConfig ? (
            <div className="flex justify-center py-12">
              <Spin size="large" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Cài đặt chung Minigame */}
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1] p-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#4A2C2A]">
                      Thời gian chờ giữa các lượt (giờ)
                    </label>
                    <InputNumber
                      min={0}
                      max={168}
                      value={minigameConfig.cooldownHours}
                      onChange={(val) =>
                        setMinigameConfig((p) => ({ ...p, cooldownHours: Number(val ?? 0) }))
                      }
                      style={{ width: 140 }}
                    />
                    <div className="mt-0.5 text-[11px] text-[#8C6B5E]">
                      Nhập 0 nếu muốn cho phép chơi liên tục
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#4A2C2A]">
                      Hạn sử dụng Voucher trúng (ngày)
                    </label>
                    <InputNumber
                      min={1}
                      max={365}
                      value={minigameConfig.voucherExpiryDays}
                      onChange={(val) =>
                        setMinigameConfig((p) => ({
                          ...p,
                          voucherExpiryDays: Math.max(1, Number(val ?? 30)),
                        }))
                      }
                      style={{ width: 140 }}
                    />
                    <div className="mt-0.5 text-[11px] text-[#8C6B5E]">
                      Áp dụng cho voucher mới sinh từ Minigame
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Popconfirm
                    title="Khôi phục toàn bộ cấu hình Minigame về mặc định ban đầu?"
                    okText="Khôi phục"
                    cancelText="Hủy"
                    onConfirm={handleResetMinigameConfig}
                  >
                    <Button
                      icon={<UndoOutlined />}
                      loading={savingConfig}
                      className="!rounded-full"
                    >
                      Khôi phục mặc định
                    </Button>
                  </Popconfirm>

                  <Button
                    type="primary"
                    icon={<SaveOutlined />}
                    loading={savingConfig}
                    onClick={handleSaveMinigameConfig}
                    className="!rounded-full !font-semibold"
                  >
                    Lưu cấu hình Minigame
                  </Button>
                </div>
              </div>

              {/* Thanh chọn 1 trong 5 Minigame */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {GAME_META.map((g) => {
                  const cfg = minigameConfig.games?.[g.key];
                  const isActive = activeGameKey === g.key;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => setActiveGameKey(g.key)}
                      className={`cursor-pointer rounded-xl border-2 p-3 text-left transition ${
                        isActive
                          ? 'border-[#C87D55] bg-[#FFF8F1] shadow-2xs'
                          : 'border-[#EFE1D3] bg-white hover:border-[#DFC3AB]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-[#3F2722]">
                          {g.title}
                        </span>
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            cfg?.enabled !== false ? 'bg-[#2F7A4D]' : 'bg-[#9CA3AF]'
                          }`}
                        />
                      </div>
                      <div className="mt-1 text-[11px] text-[#8C6B5E]">
                        {g.key === 'LUCKY_WHEEL'
                          ? `${cfg?.slices?.length || 0} ô quay`
                          : `${cfg?.winRate ?? 0}% trúng • ${cfg?.rewards?.length || 0} mức quà`}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Chi tiết cấu hình game đang chọn */}
              {activeGameObj && (
                <div className="rounded-2xl border border-[#EFE1D3] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2E6DA] pb-3.5">
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <div className="font-serif text-lg font-bold text-[#4A2C2A]">
                          {GAME_META.find((g) => g.key === activeGameKey)?.title}
                        </div>
                        <div className="text-xs text-[#8C6B5E]">
                          {isWheelActive
                            ? 'Chỉnh sửa từ 4 đến 12 ô phần thưởng trên Vòng quay may mắn.'
                            : 'Chỉnh tỷ lệ trúng thưởng chung và danh sách các voucher có thể rơi ra.'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#4A2C2A]">
                        <span>Trạng thái trò chơi:</span>
                        <Switch
                          checked={activeGameObj.enabled !== false}
                          onChange={(checked) => updateGameField(activeGameKey, { enabled: checked })}
                          checkedChildren="Đang bật"
                          unCheckedChildren="Tạm tắt"
                        />
                      </div>

                      {!isWheelActive && (
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#4A2C2A]">
                          <span>Tỷ lệ trúng (%):</span>
                          <InputNumber
                            min={0}
                            max={100}
                            value={activeGameObj.winRate}
                            onChange={(val) =>
                              updateGameField(activeGameKey, { winRate: Number(val ?? 0) })
                            }
                            style={{ width: 85 }}
                          />
                        </div>
                      )}

                      <Button
                        type="dashed"
                        size="small"
                        icon={<PlusOutlined />}
                        onClick={() => addRewardRow(activeGameKey)}
                        className="!rounded-full !font-semibold"
                      >
                        {isWheelActive ? 'Thêm ô vòng quay' : 'Thêm mức Voucher'}
                      </Button>
                    </div>
                  </div>

                  {/* Danh sách phần thưởng / ô vòng quay */}
                  <div className="mt-4 space-y-3">
                    {activeRows.map((row, idx) => {
                      const sharePct =
                        totalRowWeight > 0
                          ? (Math.max(1, Number(row.weight || 1)) / totalRowWeight) * 100
                          : 0;
                      const effectiveChance = isWheelActive
                        ? sharePct
                        : (Number(activeGameObj.winRate || 0) * sharePct) / 100;

                      return (
                        <div
                          key={row.id || `slice-${idx}`}
                          className="grid grid-cols-1 items-end gap-2.5 rounded-xl border border-[#EFE1D3] bg-[#FCF7F1]/60 p-3 md:grid-cols-12"
                        >
                          <div className="md:col-span-3">
                            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                              {isWheelActive ? `Ô #${idx + 1} • Tên hiển thị` : `Mức #${idx + 1} • Tên Voucher`}
                            </label>
                            <Input
                              size="small"
                              value={row.label}
                              onChange={(e) =>
                                updateRewardRow(activeGameKey, idx, { label: e.target.value })
                              }
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                              Loại ưu đãi
                            </label>
                            <Select
                              size="small"
                              value={row.type}
                              options={isWheelActive ? WHEEL_TYPE_OPTIONS : DISCOUNT_TYPE_OPTIONS}
                              onChange={(val) => updateRewardRow(activeGameKey, idx, { type: val })}
                              className="w-full"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                              {row.type === 'PERCENT'
                                ? 'Mức giảm (%)'
                                : row.type === 'FREESHIP'
                                  ? 'Hỗ trợ ship (0=Free)'
                                  : 'Số tiền giảm (₫)'}
                            </label>
                            <InputNumber
                              size="small"
                              min={0}
                              max={row.type === 'PERCENT' ? 100 : 10000000}
                              step={row.type === 'PERCENT' ? 5 : 10000}
                              disabled={row.type === 'NONE'}
                              value={row.value}
                              onChange={(val) =>
                                updateRewardRow(activeGameKey, idx, { value: Number(val ?? 0) })
                              }
                              className="!w-full"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                              {row.type === 'PERCENT' ? 'Giảm tối đa (₫)' : 'Đơn tối thiểu (₫)'}
                            </label>
                            {row.type === 'PERCENT' ? (
                              <div className="space-y-1">
                                <InputNumber
                                  size="small"
                                  min={0}
                                  step={10000}
                                  value={row.maxDiscount || 0}
                                  onChange={(val) =>
                                    updateRewardRow(activeGameKey, idx, {
                                      maxDiscount: Number(val ?? 0),
                                    })
                                  }
                                  placeholder="Trần giảm (0 = không GH)"
                                  className="!w-full"
                                />
                                <InputNumber
                                  size="small"
                                  min={0}
                                  step={50000}
                                  value={row.minOrderValue || 0}
                                  onChange={(val) =>
                                    updateRewardRow(activeGameKey, idx, {
                                      minOrderValue: Number(val ?? 0),
                                    })
                                  }
                                  placeholder="Đơn tối thiểu (₫)"
                                  className="!w-full"
                                />
                              </div>
                            ) : (
                              <InputNumber
                                size="small"
                                min={0}
                                step={50000}
                                disabled={row.type === 'NONE'}
                                value={row.minOrderValue || 0}
                                onChange={(val) =>
                                  updateRewardRow(activeGameKey, idx, {
                                    minOrderValue: Number(val ?? 0),
                                  })
                                }
                                className="!w-full"
                              />
                            )}
                          </div>

                          <div className="md:col-span-2">
                            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                              Trọng số ({effectiveChance.toFixed(1)}%)
                            </label>
                            <InputNumber
                              size="small"
                              min={1}
                              max={10000}
                              value={row.weight}
                              onChange={(val) =>
                                updateRewardRow(activeGameKey, idx, {
                                  weight: Math.max(1, Number(val ?? 10)),
                                })
                              }
                              className="!w-full"
                            />
                          </div>

                          <div className="flex items-center justify-end md:col-span-1">
                            <Button
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={() => removeRewardRow(activeGameKey, idx)}
                              title="Xóa mục này"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CHIẾN DỊCH MÃ VOUCHER LỄ HỘI / KHUYẾN MÃI */}
      {/* ================================================================= */}
      {subTab === 'campaigns' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#EFE1D3] bg-[#FCF7F1] p-3.5">
              <div className="text-[11px] font-bold text-[#8C6B5E] uppercase">Tổng Chiến Dịch</div>
              <div className="mt-1 font-sans text-2xl font-extrabold text-[#4A2C2A]">
                {overview.stats?.totalCampaigns || 0}
              </div>
            </div>
            <div className="rounded-xl border border-[#D4EFDF] bg-[#F4FBF7] p-3.5">
              <div className="text-[11px] font-bold text-[#2F7A4D] uppercase">Đang Hoạt Động</div>
              <div className="mt-1 font-sans text-2xl font-extrabold text-[#1E6B3E]">
                {overview.stats?.activeCampaigns || 0}
              </div>
            </div>
            <div className="rounded-xl border border-[#EFE1D3] bg-white p-3.5">
              <div className="text-[11px] font-bold text-[#8C6B5E] uppercase">Voucher Khả Dụng</div>
              <div className="mt-1 font-sans text-2xl font-extrabold text-[#C87D55]">
                {overview.stats?.activeUnusedVouchers || 0}
              </div>
            </div>
            <div className="rounded-xl border border-[#EFE1D3] bg-white p-3.5">
              <div className="text-[11px] font-bold text-[#8C6B5E] uppercase">Đã Sử Dụng</div>
              <div className="mt-1 font-sans text-2xl font-extrabold text-[#C53048]">
                {overview.stats?.usedVouchers || 0}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#7A5B50]">
              Khách hàng có thể bấm <strong>Lưu ngay</strong> tại mục Kho Voucher hoặc nhập mã trực tiếp ở trang Thanh toán.
            </div>
            <div className="flex gap-2">
              <Button icon={<ReloadOutlined />} onClick={loadVoucherOverview} className="!rounded-full">
                Làm mới
              </Button>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openCreateCampaignModal}
                className="!rounded-full !font-semibold"
              >
                Tạo mã chiến dịch mới
              </Button>
            </div>
          </div>

          {(overview.campaigns || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E4C9B1] bg-[#FCF7F1] py-10 text-center text-xs text-[#8C6B5E]">
              Chưa có chiến dịch mã Voucher nào. Nhấn <strong>Tạo mã chiến dịch mới</strong> để phát hành mã khuyến mãi lễ hội!
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {overview.campaigns.map((camp) => {
                const expired = new Date(camp.expiresAt) <= new Date();
                return (
                  <div
                    key={camp.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EFE1D3] bg-white p-4 shadow-2xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-[#FFF1F3] px-2.5 py-0.5 font-mono text-sm font-extrabold text-[#C53048]">
                            {camp.code}
                          </span>
                          <Tag
                            color={
                              camp.discountType === 'FREESHIP'
                                ? 'green'
                                : camp.discountType === 'PERCENT'
                                  ? 'orange'
                                  : 'volcano'
                            }
                            style={{ margin: 0, borderRadius: 999 }}
                          >
                            {camp.discountType === 'FREESHIP'
                              ? camp.discountValue > 0
                                ? `Freeship ${Number(camp.discountValue).toLocaleString('vi-VN')} ₫`
                                : 'Freeship 100%'
                              : camp.discountType === 'PERCENT'
                                ? `Giảm ${camp.discountValue}%`
                                : `Giảm ${Number(camp.discountValue).toLocaleString('vi-VN')} ₫`}
                          </Tag>
                        </div>

                        <Switch
                          size="small"
                          checked={Boolean(camp.isActive)}
                          onChange={(checked) => handleToggleCampaignActive(camp, checked)}
                        />
                      </div>

                      <div className="mt-2 font-serif text-base font-bold text-[#3F2722]">
                        {camp.title}
                      </div>
                      {camp.description && (
                        <div className="mt-0.5 text-xs text-[#7A5B50]">{camp.description}</div>
                      )}

                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#8C6B5E]">
                        <span>
                          Đã nhận: <strong>{camp.claimedCount || 0}</strong>
                          {camp.usageLimit > 0 ? ` / ${camp.usageLimit}` : ' (Không giới hạn)'}
                        </span>
                        {camp.minOrderValue > 0 && (
                          <span>
                            Đơn tối thiểu:{' '}
                            <strong>{Number(camp.minOrderValue).toLocaleString('vi-VN')} ₫</strong>
                          </span>
                        )}
                        <span className={expired ? 'font-bold text-[#C53048]' : ''}>
                          HSD: {new Date(camp.expiresAt).toLocaleDateString('vi-VN')}
                          {expired ? ' (Đã hết hạn)' : ''}
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[#F4EAE0] pt-2.5">
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => openEditCampaignModal(camp)}
                        className="!rounded-full"
                      >
                        Chỉnh sửa
                      </Button>
                      <Popconfirm
                        title="Xóa chiến dịch voucher này?"
                        okText="Xóa"
                        cancelText="Hủy"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => handleDeleteCampaign(camp.id)}
                      >
                        <Button size="small" danger icon={<DeleteOutlined />} className="!rounded-full">
                          Xóa
                        </Button>
                      </Popconfirm>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: PHÁT TẶNG VOUCHER TRỰC TIẾP & QUẢN LÝ KHO VOUCHER */}
      {/* ================================================================= */}
      {subTab === 'distribute' && (
        <div className="space-y-6">
          {/* Form phát tặng voucher */}
          <div className="rounded-2xl border border-[#F0D9B5] bg-gradient-to-r from-[#FFFDF9] to-[#FCF3EA] p-5">
            <div className="mb-3 flex items-center gap-2 font-serif text-lg font-bold text-[#4A2C2A]">
              <GiftOutlined className="text-[#C84357]" />
              <span>Phát Tặng Voucher Trực Tiếp Vào Ví Khách Hàng</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                  Đối tượng nhận
                </label>
                <Select
                  value={giftForm.targetType}
                  onChange={(val) => setGiftForm((p) => ({ ...p, targetType: val }))}
                  options={[
                    { value: 'ALL', label: `Tất cả khách hàng (${overview.customers?.length || 0})` },
                    { value: 'TIER', label: 'Theo hạng thành viên' },
                    { value: 'USERS', label: 'Chọn khách hàng cụ thể' },
                  ]}
                  className="w-full"
                />
              </div>

              {giftForm.targetType === 'TIER' && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                    Chọn hạng thành viên
                  </label>
                  <Select
                    mode="multiple"
                    value={giftForm.targetTiers}
                    onChange={(vals) => setGiftForm((p) => ({ ...p, targetTiers: vals }))}
                    options={TIER_OPTIONS}
                    placeholder="Chọn ít nhất 1 hạng..."
                    className="w-full"
                  />
                </div>
              )}

              {giftForm.targetType === 'USERS' && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                    Chọn khách hàng ({giftForm.userIds.length} đã chọn)
                  </label>
                  <Select
                    mode="multiple"
                    showSearch
                    optionFilterProp="label"
                    value={giftForm.userIds}
                    onChange={(vals) => setGiftForm((p) => ({ ...p, userIds: vals }))}
                    options={(overview.customers || []).map((c) => ({
                      value: c.id,
                      label: `${c.fullName} (${c.email}) — ${c.totalOrders} đơn`,
                    }))}
                    placeholder="Tìm theo tên hoặc email khách hàng..."
                    className="w-full"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                  Tiền tố mã (Prefix)
                </label>
                <Input
                  value={giftForm.codePrefix}
                  onChange={(e) =>
                    setGiftForm((p) => ({ ...p, codePrefix: e.target.value.toUpperCase() }))
                  }
                  placeholder="LHGIFT"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                  Tên hiển thị Voucher
                </label>
                <Input
                  value={giftForm.title}
                  onChange={(e) => setGiftForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="VD: Quà tặng Giáng Sinh từ LH Bakery"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                  Loại giảm giá
                </label>
                <Select
                  value={giftForm.discountType}
                  onChange={(val) =>
                    setGiftForm((p) => ({
                      ...p,
                      discountType: val,
                      discountValue:
                        val === 'PERCENT' ? 15 : val === 'FREESHIP' ? 0 : 30000,
                    }))
                  }
                  options={DISCOUNT_TYPE_OPTIONS}
                  className="w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                  {giftForm.discountType === 'PERCENT'
                    ? 'Phần trăm giảm (%)'
                    : giftForm.discountType === 'FREESHIP'
                      ? 'Hỗ trợ ship (0 = Free)'
                      : 'Số tiền giảm (₫)'}
                </label>
                <InputNumber
                  min={0}
                  max={giftForm.discountType === 'PERCENT' ? 100 : 10000000}
                  step={giftForm.discountType === 'PERCENT' ? 5 : 10000}
                  value={giftForm.discountValue}
                  onChange={(val) => setGiftForm((p) => ({ ...p, discountValue: Number(val ?? 0) }))}
                  className="!w-full"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                  Đơn tối thiểu (₫)
                </label>
                <InputNumber
                  min={0}
                  step={50000}
                  value={giftForm.minOrderValue}
                  onChange={(val) => setGiftForm((p) => ({ ...p, minOrderValue: Number(val ?? 0) }))}
                  className="!w-full"
                />
              </div>

              {giftForm.discountType === 'PERCENT' && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                    Giảm tối đa (₫)
                  </label>
                  <InputNumber
                    min={0}
                    step={10000}
                    value={giftForm.maxDiscount}
                    onChange={(val) => setGiftForm((p) => ({ ...p, maxDiscount: Number(val ?? 0) }))}
                    className="!w-full"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                  Thời hạn dùng (ngày)
                </label>
                <InputNumber
                  min={1}
                  max={365}
                  value={giftForm.expiryDays}
                  onChange={(val) =>
                    setGiftForm((p) => ({ ...p, expiryDays: Math.max(1, Number(val ?? 30)) }))
                  }
                  className="!w-full"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE1D3] pt-3">
              <div className="flex items-center gap-2 text-xs text-[#5C3D35]">
                <Switch
                  size="small"
                  checked={giftForm.sendNotification}
                  onChange={(checked) => setGiftForm((p) => ({ ...p, sendNotification: checked }))}
                />
                <span>Tự động gửi thông báo (Popup) báo khách khi phát voucher</span>
              </div>

              <Button
                type="primary"
                icon={<SendOutlined />}
                loading={distributing}
                onClick={handleDistributeVoucher}
                className="!rounded-full !font-semibold"
              >
                Phát tặng Voucher ngay
              </Button>
            </div>
          </div>

          {/* Danh sách voucher đã phát hành */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="font-serif text-base font-bold text-[#4A2C2A]">
                Danh Sách Voucher Đã Cấp Trong Hệ Thống ({overview.issuedVouchers?.length || 0})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  allowClear
                  size="small"
                  placeholder="Tìm mã, tên khách..."
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  style={{ width: 190 }}
                />
                <Select
                  size="small"
                  value={filterSource}
                  onChange={setFilterSource}
                  style={{ width: 165 }}
                  options={Object.entries(SOURCE_LABELS).map(([k, v]) => ({ value: k, label: v }))}
                />
                <Select
                  size="small"
                  value={filterStatus}
                  onChange={setFilterStatus}
                  style={{ width: 130 }}
                  options={[
                    { value: 'ALL', label: 'Mọi trạng thái' },
                    { value: 'UNUSED', label: 'Chưa sử dụng' },
                    { value: 'USED', label: 'Đã sử dụng' },
                    { value: 'EXPIRED', label: 'Đã hết hạn' },
                  ]}
                />
                <Button
                  size="small"
                  icon={<SyncOutlined />}
                  onClick={loadVoucherOverview}
                  className="!rounded-full"
                >
                  Lọc
                </Button>
              </div>
            </div>

            <Table
              rowKey="id"
              loading={loadingVouchers}
              columns={voucherColumns}
              dataSource={overview.issuedVouchers || []}
              scroll={{ x: 820 }}
              pagination={{ pageSize: 8 }}
            />
          </div>
        </div>
      )}

      {/* Modal Tạo / Sửa Chiến dịch Voucher */}
      <Modal
        open={campaignModalOpen}
        onCancel={() => setCampaignModalOpen(false)}
        onOk={handleSaveCampaign}
        confirmLoading={savingCampaign}
        okText={editingCampaign ? 'Lưu thay đổi' : 'Tạo chiến dịch'}
        cancelText="Hủy"
        centered
        width={560}
        title={
          <span className="font-serif text-lg font-bold text-[#4A2C2A]">
            {editingCampaign ? `Chỉnh Sửa Mã ${editingCampaign.code}` : 'Tạo Chiến Dịch Mã Voucher'}
          </span>
        }
      >
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
              Mã Voucher <span className="text-[#E0485C]">*</span>
            </label>
            <Input
              value={campaignForm.code}
              onChange={(e) =>
                setCampaignForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
              }
              placeholder="VD: NOEL50K, TET2027"
              className="font-mono"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
              Ngày hết hạn <span className="text-[#E0485C]">*</span>
            </label>
            <Input
              type="date"
              value={campaignForm.expiresAt}
              onChange={(e) => setCampaignForm((p) => ({ ...p, expiresAt: e.target.value }))}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
              Tên hiển thị Voucher <span className="text-[#E0485C]">*</span>
            </label>
            <Input
              value={campaignForm.title}
              onChange={(e) => setCampaignForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="VD: Ưu đãi Giáng Sinh giảm 50.000 ₫"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#5C3D35]">Mô tả ngắn</label>
            <Input
              value={campaignForm.description}
              onChange={(e) => setCampaignForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Áp dụng cho tất cả bánh kem tươi dịp lễ hội..."
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C3D35]">Loại ưu đãi</label>
            <Select
              value={campaignForm.discountType}
              onChange={(val) =>
                setCampaignForm((p) => ({
                  ...p,
                  discountType: val,
                  discountValue: val === 'PERCENT' ? 15 : val === 'FREESHIP' ? 0 : 50000,
                }))
              }
              options={DISCOUNT_TYPE_OPTIONS}
              className="w-full"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
              {campaignForm.discountType === 'PERCENT'
                ? 'Phần trăm giảm (%)'
                : campaignForm.discountType === 'FREESHIP'
                  ? 'Hỗ trợ ship (0 = Free)'
                  : 'Số tiền giảm (₫)'}
            </label>
            <InputNumber
              min={0}
              max={campaignForm.discountType === 'PERCENT' ? 100 : 10000000}
              step={campaignForm.discountType === 'PERCENT' ? 5 : 10000}
              value={campaignForm.discountValue}
              onChange={(val) =>
                setCampaignForm((p) => ({ ...p, discountValue: Number(val ?? 0) }))
              }
              className="!w-full"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
              Đơn tối thiểu (₫)
            </label>
            <InputNumber
              min={0}
              step={50000}
              value={campaignForm.minOrderValue}
              onChange={(val) =>
                setCampaignForm((p) => ({ ...p, minOrderValue: Number(val ?? 0) }))
              }
              className="!w-full"
            />
          </div>

          {campaignForm.discountType === 'PERCENT' ? (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                Giảm tối đa (0 = không giới hạn)
              </label>
              <InputNumber
                min={0}
                step={10000}
                value={campaignForm.maxDiscount}
                onChange={(val) =>
                  setCampaignForm((p) => ({ ...p, maxDiscount: Number(val ?? 0) }))
                }
                className="!w-full"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                Giới hạn lượt nhận (0 = Không giới hạn)
              </label>
              <InputNumber
                min={0}
                value={campaignForm.usageLimit}
                onChange={(val) =>
                  setCampaignForm((p) => ({ ...p, usageLimit: Number(val ?? 0) }))
                }
                className="!w-full"
              />
            </div>
          )}

          {campaignForm.discountType === 'PERCENT' && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5C3D35]">
                Giới hạn lượt nhận (0 = Không giới hạn)
              </label>
              <InputNumber
                min={0}
                value={campaignForm.usageLimit}
                onChange={(val) =>
                  setCampaignForm((p) => ({ ...p, usageLimit: Number(val ?? 0) }))
                }
                className="!w-full"
              />
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 sm:col-span-2">
            <Switch
              checked={campaignForm.isActive}
              onChange={(checked) => setCampaignForm((p) => ({ ...p, isActive: checked }))}
            />
            <span className="text-xs font-semibold text-[#4A2C2A]">
              Kích hoạt chiến dịch ngay sau khi lưu
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
