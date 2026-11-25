import { Modal } from 'antd';
import {
  UserOutlined,
  EnvironmentOutlined,
  PhoneOutlined,
  FacebookOutlined,
  InstagramOutlined,
  MessageOutlined,
  HeartOutlined,
} from '@ant-design/icons';
import lhLogo from '../../assets/lh-logo.jpg';

export default function AboutBakeryModal({ open, onClose }) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={560}
      styles={{ body: { padding: '8px 4px' } }}
      title={
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
            <img
              src={lhLogo}
              alt="LH Bakery"
              className="h-full w-full scale-[1.5] object-cover mix-blend-multiply"
            />
          </div>
          <div>
            <div className="font-serif text-xl font-bold leading-tight text-[#4A2C2A]">
              Giới thiệu LH Bakery
            </div>
            <div className="text-xs font-normal text-[#8C6B5E]">
              Lắng nghe - Hoàn thiện • Thành lập năm 2026
            </div>
          </div>
        </div>
      }
    >
      <div className="mt-4 space-y-5">
        {/* Giới thiệu thương hiệu */}
        <div className="rounded-2xl border border-[#EFE1D3] bg-gradient-to-br from-[#FFF9F2] to-[#FCEEF1] p-4 text-sm leading-relaxed text-[#5C3D35]">
          <div className="mb-1.5 flex items-center gap-1.5 font-serif text-base font-bold text-[#4A2C2A]">
            <HeartOutlined className="text-[#C84357]" />
            Câu chuyện & Chuyên môn của LH Bakery
          </div>
          <p className="mb-2">
            Được thành lập vào năm <strong>2026</strong> với phương châm{' '}
            <strong>“Lắng nghe - Hoàn thiện”</strong>, <strong>LH Bakery</strong> là tiệm bánh
            tươi hiện đại kết hợp giữa nghệ thuật làm bánh thủ công và trải nghiệm đặt bánh thông
            minh.
          </p>
          <p className="mb-0">
            Chúng tôi chuyên các dòng <strong>bánh kem tươi sinh nhật</strong>,{' '}
            <strong>bánh bắp kem phô mai</strong>, <strong>Cheese Cake</strong>,{' '}
            <strong>Mousse trái cây</strong>, <strong>bánh nướng / Tea Break</strong> và đặc biệt
            là dịch vụ <strong>thiết kế bánh kem theo yêu cầu (Custom Cake)</strong> cá nhân hóa
            từng chi tiết, nguyên liệu chọn lọc ít ngọt và giao lạnh tận nơi.
          </p>
        </div>

        {/* Thông tin chủ sở hữu & địa chỉ */}
        <div className="space-y-2.5 rounded-2xl border border-[#EFE1D3] bg-white p-4 text-sm text-[#4A2C2A]">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FCF2E8] text-[#C87D55]">
              <UserOutlined />
            </span>
            <div>
              <span className="text-xs text-[#8C6B5E]">Chủ sở hữu: </span>
              <strong>Huỳnh Duy Luân</strong>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FCF2E8] text-[#C87D55]">
              <EnvironmentOutlined />
            </span>
            <div>
              <span className="text-xs text-[#8C6B5E]">Địa chỉ: </span>
              <strong>Phường Phú Lợi, TP. Hồ Chí Minh</strong>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FCF2E8] text-[#C87D55]">
              <PhoneOutlined />
            </span>
            <div>
              <span className="text-xs text-[#8C6B5E]">Số điện thoại: </span>
              <a
                href="tel:0395566131"
                className="font-bold text-[#C53048] hover:underline"
              >
                0395566131
              </a>
            </div>
          </div>
        </div>

        {/* Kênh liên hệ trực tiếp */}
        <div>
          <div className="mb-2.5 text-xs font-bold tracking-wide text-[#8C6B5E] uppercase">
            Kết nối & Liên hệ trực tiếp
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <a
              href="https://zalo.me/0395566131"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 rounded-full border border-[#CBE0FF] bg-[#F0F7FF] px-4 py-2.5 text-xs font-bold text-[#0068FF] transition hover:bg-[#0068FF] hover:text-white"
            >
              <MessageOutlined />
              Zalo: 0395566131
            </a>

            <a
              href="https://www.facebook.com/luan.huynh.948436"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 rounded-full border border-[#CADBFF] bg-[#EFF4FF] px-4 py-2.5 text-xs font-bold text-[#1877F2] transition hover:bg-[#1877F2] hover:text-white"
            >
              <FacebookOutlined />
              Facebook
            </a>

            <a
              href="https://www.instagram.com/luishuynh1274/"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 rounded-full border border-[#F6C8D9] bg-[#FFF0F6] px-4 py-2.5 text-xs font-bold text-[#D62976] transition hover:bg-[#D62976] hover:text-white"
            >
              <InstagramOutlined />
              Instagram
            </a>
          </div>
        </div>
      </div>
    </Modal>
  );
}