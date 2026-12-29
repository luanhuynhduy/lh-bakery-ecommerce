import { useEffect, useState, useCallback } from 'react';
import { Button, InputNumber, Popconfirm, Tag, Spin, message } from 'antd';
import {
  PlayCircleOutlined,
  DeleteOutlined,
  ReloadOutlined,
  ShopOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { simulatorApi } from '../api/simulatorApi';

export default function SimulatorPage({ onGoShop, onGoAdmin }) {
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [orderCount, setOrderCount] = useState(12);
  const [minReviewsPerCake, setMinReviewsPerCake] = useState(5);

  const [summary, setSummary] = useState({
    simUsersCount: 0,
    simOrdersCount: 0,
    simRevenue: 0,
    simApprovedReviews: 0,
    simPendingReviews: 0,
  });

  const [lastResult, setLastResult] = useState(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await simulatorApi.getStatus();
      setSummary(data);
    } catch {
      message.error('Không thể kết nối tới máy chủ để lấy trạng thái giả lập.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleRunSimulation = async () => {
    setRunning(true);
    try {
      const { data } = await simulatorApi.runSimulation({ orderCount, minReviewsPerCake });
      setSummary(data.summary);
      setLastResult(data);
      message.success(data.message || 'Đã tạo dữ liệu giả lập thành công.');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể chạy giả lập lúc này.');
    } finally {
      setRunning(false);
    }
  };

  const handleResetSimulation = async () => {
    setResetting(true);
    try {
      const { data } = await simulatorApi.resetSimulation();
      setSummary(data.summary);
      setLastResult(null);
      message.success(data.message || 'Đã xóa dữ liệu giả lập.');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xóa dữ liệu giả lập.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F2] font-sans text-[#3F2722]">
      <header className="border-b border-[#E6DCD2] bg-white px-5 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-[#3F2722] sm:text-xl">
              Trang giả lập dữ liệu kiểm thử
            </h1>
            <p className="mt-0.5 text-xs text-[#7A655C]">
              Dùng để tạo nhanh đơn hàng và bình luận mẫu khi kiểm tra thống kê doanh thu và bộ lọc bình luận
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button icon={<ShopOutlined />} onClick={onGoShop}>
              Về trang bán hàng
            </Button>
            <Button type="primary" icon={<SettingOutlined />} onClick={onGoAdmin}>
              Trang quản trị
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-5 py-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E6DCD2] bg-white p-4">
            <div className="text-xs text-[#7A655C]">Số đơn giả lập</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[#3F2722]">
              {loading ? '...' : `${summary.simOrdersCount} đơn`}
            </div>
          </div>

          <div className="rounded-xl border border-[#E6DCD2] bg-white p-4">
            <div className="text-xs text-[#7A655C]">Doanh thu giả lập</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[#3F2722]">
              {loading ? '...' : `${Number(summary.simRevenue || 0).toLocaleString('vi-VN')} ₫`}
            </div>
          </div>

          <div className="rounded-xl border border-[#E6DCD2] bg-white p-4">
            <div className="text-xs text-[#7A655C]">Bình luận đang hiển thị</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[#3F2722]">
              {loading ? '...' : summary.simApprovedReviews}
            </div>
          </div>

          <div className="rounded-xl border border-[#E6DCD2] bg-white p-4">
            <div className="text-xs text-[#7A655C]">Bình luận chờ duyệt</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[#3F2722]">
              {loading ? '...' : summary.simPendingReviews}
            </div>
          </div>
        </div>

        <section className="rounded-xl border border-[#E6DCD2] bg-white p-5">
          <h2 className="text-base font-semibold text-[#3F2722]">Thiết lập dữ liệu tạo thử</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#5C4A42]">
            Hệ thống sẽ tạo các tài khoản khách hàng ảo đặt mua bánh rải trong 14 ngày gần nhất để
            kiểm tra biểu đồ doanh thu, đồng thời thêm tối thiểu {minReviewsPerCake} bình luận hợp
            lệ cho mỗi mẫu bánh và trộn ngẫu nhiên khoảng 30 đến 40 bình luận spam hoặc từ ngữ không
            phù hợp để đưa vào danh sách chờ duyệt.
          </p>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs text-[#5C4A42]">Số đơn hàng cần tạo</label>
              <InputNumber
                min={1}
                max={40}
                value={orderCount}
                onChange={(v) => setOrderCount(v || 10)}
                style={{ width: 150 }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#5C4A42]">
                Số bình luận sạch mỗi bánh
              </label>
              <InputNumber
                min={5}
                max={10}
                value={minReviewsPerCake}
                onChange={(v) => setMinReviewsPerCake(Math.max(5, v || 5))}
                style={{ width: 170 }}
              />
            </div>

            <Button
              type="primary"
              icon={<PlayCircleOutlined />}
              loading={running}
              onClick={handleRunSimulation}
            >
              Chạy giả lập
            </Button>

            <Popconfirm
              title="Xóa toàn bộ dữ liệu giả lập?"
              description="Các đơn hàng, bình luận và tài khoản gắn cờ giả lập sẽ được xóa khỏi cơ sở dữ liệu."
              okText="Xóa"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
              onConfirm={handleResetSimulation}
            >
              <Button danger icon={<DeleteOutlined />} loading={resetting}>
                Xóa dữ liệu giả lập
              </Button>
            </Popconfirm>

            <Button icon={<ReloadOutlined />} onClick={loadStatus} disabled={loading}>
              Tải lại
            </Button>
          </div>
        </section>

        {running && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#E6DCD2] bg-white py-10">
            <Spin />
            <p className="mt-2.5 text-xs text-[#7A655C]">
              Đang sinh đơn hàng và phân loại bình luận mẫu...
            </p>
          </div>
        )}

        {lastResult && !running && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E6DCD2] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#3F2722]">
                Danh sách bình luận vừa tạo ({lastResult.createdReviews?.length || 0})
              </h3>
              <div className="mt-3 max-h-[400px] divide-y divide-[#EFE6DD] overflow-y-auto pr-1">
                {(lastResult.createdReviews || []).map((rev) => {
                  const isPending = rev.status === 'PENDING_REVIEW';
                  return (
                    <div key={rev.id} className="py-2.5 first:pt-0 last:pb-0 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#5C4A42]">
                          {rev.customer} - {rev.productName}
                        </span>
                        {isPending ? (
                          <Tag color="volcano" style={{ margin: 0 }}>
                            Chờ duyệt ({rev.aiLabel})
                          </Tag>
                        ) : (
                          <Tag color="green" style={{ margin: 0 }}>
                            Đã hiển thị
                          </Tag>
                        )}
                      </div>
                      <p className="mt-1 text-[#3F2722]">{rev.content}</p>
                      {isPending && rev.reason && (
                        <div className="mt-0.5 text-[11px] text-[#B02A37]">
                          Ghi chú lọc: {rev.reason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6DCD2] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#3F2722]">
                Danh sách đơn hàng vừa tạo ({lastResult.createdOrders?.length || 0})
              </h3>
              <div className="mt-3 max-h-[400px] divide-y divide-[#EFE6DD] overflow-y-auto pr-1">
                {(lastResult.createdOrders || []).map((ord) => (
                  <div
                    key={ord.orderCode}
                    className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div>
                      <div className="text-[#3F2722]">
                        Mã {ord.orderCode} - {ord.customer}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#7A655C]">
                        {new Date(ord.paidAt).toLocaleDateString('vi-VN')} (
                        {ord.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'COD'})
                      </div>
                    </div>
                    <span className="tabular-nums text-[#3F2722]">
                      {Number(ord.totalPayNow).toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
