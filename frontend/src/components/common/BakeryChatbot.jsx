import { useState, useRef, useEffect } from 'react';
import { Input, Spin, message } from 'antd';
import {
  MessageOutlined,
  CloseOutlined,
  SendOutlined,
  PhoneOutlined,
  MailOutlined,
  CustomerServiceOutlined,
} from '@ant-design/icons';
import { aiApi } from '../../api/aiApi';
import lhLogo from '../../assets/lh-logo.jpg';

const QUICK_QUESTIONS = [
  'Phí giao hàng thế nào?',
  'Cách thanh toán chuyển khoản?',
  'Gợi ý bánh bắp',
  'Bánh dưới 350k',
  'Đặt bánh thiết kế riêng',
  'Cách nhận mã giảm giá?',
];

const CONTACT_PHONE = '0395566131';
const CONTACT_GMAIL = '2224802010637@student.tdmu.edu.vn';

export default function BakeryChatbot({ onSelectProduct }) {
  const [open, setOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'bot',
      text: 'Xin chào! Mình là trợ lý tư vấn của LH Bakery. Bạn cần hỗ trợ về mẫu bánh, giá cả hay giao hàng ạ?',
      products: [],
    },
  ]);

  const listEndRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  useEffect(() => {
    if (!contactOpen) return undefined;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setContactOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [contactOpen]);

  const sendMessage = async (textToSend) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || loading) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setLoading(true);

    try {
      const { data } = await aiApi.chat(clean);
      setMessages((prev) => [
        ...prev,
        {
          role: 'bot',
          text: data.reply || 'Mình chưa hiểu rõ ý bạn, bạn thử hỏi lại về sản phẩm LH Bakery nhé.',
          products: data.products || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'bot',
          text: 'Hiện chưa kết nối được máy chủ tư vấn. Vui lòng thử lại sau ít phút.',
          products: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyText = async (text, label) => {
    try {
      await navigator.clipboard?.writeText(text);
      message.success(`Đã sao chép ${label}: ${text}`);
    } catch {
      message.info(`${label}: ${text}`);
    }
  };

  const handleToggleContact = () => {
    setContactOpen((prev) => {
      const next = !prev;
      if (next) setOpen(false);
      return next;
    });
  };

  const handleToggleChat = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) setContactOpen(false);
      return next;
    });
  };

  return (
    <div ref={containerRef} className="fixed right-5 bottom-5 z-50 flex flex-col items-end gap-3">
      {/* Khung chat */}
      {open && (
        <div className="mb-1 flex h-[480px] w-[340px] flex-col overflow-hidden rounded-3xl border border-[#E7D4C3] bg-white shadow-[0_18px_50px_rgba(74,44,42,0.22)] sm:absolute sm:right-[68px] sm:bottom-0 sm:mb-0 sm:w-[370px]">
          {/* Header */}
          <div className="flex items-center justify-between bg-[#4A2C2A] px-4 py-3 text-[#FFF7EE]">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 overflow-hidden rounded-full bg-white">
                <img
                  src={lhLogo}
                  alt="LH Bakery"
                  className="h-full w-full scale-[1.45] object-cover"
                />
              </div>
              <div>
                <div className="font-serif text-sm font-bold leading-tight">Tư vấn LH Bakery</div>
                <div className="text-[11px] text-[#E9D5C6]">Hỗ trợ sản phẩm & đặt bánh</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#FFF7EE]/80 transition hover:bg-white/15 hover:text-white"
            >
              <CloseOutlined />
            </button>
          </div>

          {/* Nội dung tin nhắn */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#FCF7F1] p-3.5">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'rounded-br-sm bg-[#C87D55] text-white'
                      : 'rounded-bl-sm border border-[#EFE1D3] bg-white text-[#4A2C2A]'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Thẻ bánh gợi ý bấm xem chi tiết ngay */}
                {msg.products?.length > 0 && (
                  <div className="mt-2 w-[88%] space-y-1.5">
                    {msg.products.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelectProduct?.(p);
                          setOpen(false);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFE1D3] bg-white p-2 text-left transition hover:border-[#C87D55]"
                      >
                        <img
                          src={p.image}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-[#4A2C2A]">{p.name}</div>
                          {(p.flavor || p.categoryLabel) && (
                            <div className="truncate text-[11px] text-[#8C6B5E]">
                              {p.categoryLabel}
                              {p.flavor ? ` · ${p.flavor}` : ''}
                            </div>
                          )}
                          <div className="font-price text-sm font-bold italic text-[#C53048]">
                            {p.priceText}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#8C6B5E]">
                <Spin size="small" />
                <span>Đang trả lời...</span>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Gợi ý hỏi nhanh */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#F0E3D6] bg-white px-3 py-2">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="shrink-0 cursor-pointer rounded-full border border-[#E7D4C3] bg-[#FCF7F1] px-2.5 py-1 text-[11px] font-medium text-[#5C3D35] transition hover:border-[#C87D55] hover:text-[#C87D55]"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Ô nhập tin nhắn */}
          <div className="flex items-center gap-2 border-t border-[#EFE1D3] bg-white p-2.5">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPressEnter={() => sendMessage()}
              placeholder="Nhập câu hỏi về LH Bakery..."
              className="!rounded-full !border-[#E4CEBA]"
            />
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#C87D55] text-white transition hover:bg-[#B06842] disabled:opacity-50"
            >
              <SendOutlined />
            </button>
          </div>
        </div>
      )}

      {/* CỤM NÚT LIÊN HỆ (NẰM PHÍA TRÊN NÚT CHATBOT) */}
      <div className="relative flex items-center">
        {contactOpen && (
          <div className="absolute right-[68px] bottom-0 flex w-[300px] flex-col gap-2 rounded-2xl border border-[#E7D4C3] bg-white p-3 shadow-[0_14px_40px_rgba(74,44,42,0.2)] sm:w-[325px]">
            <div className="flex items-center justify-between border-b border-[#F2E6DA] pb-2">
              <span className="font-serif text-sm font-bold text-[#4A2C2A]">
                Liên hệ trực tiếp LH Bakery
              </span>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-xs text-[#8C6B5E] transition hover:bg-[#FAF1E8] hover:text-[#4A2C2A]"
                aria-label="Đóng thông tin liên hệ"
              >
                <CloseOutlined />
              </button>
            </div>

            {/* Tag 1: SĐT */}
            <a
              href={`tel:${CONTACT_PHONE}`}
              onClick={() => handleCopyText(CONTACT_PHONE, 'SĐT')}
              className="flex items-center gap-2.5 rounded-xl border border-[#F0DFCE] bg-[#FFF8F2] px-3 py-2 text-xs font-semibold text-[#4A2C2A] no-underline transition hover:border-[#C87D55] hover:bg-[#FCEEE2]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2F7A4D] text-sm text-white">
                <PhoneOutlined />
              </span>
              <span className="min-w-0 flex-1 truncate">
                SĐT: <strong className="text-[#C53048]">{CONTACT_PHONE}</strong>
              </span>
            </a>

            {/* Tag 2: Zalo Luân Huỳnh -> mở thẳng trang Zalo 0395566131 */}
            <a
              href={`https://zalo.me/${CONTACT_PHONE}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5 rounded-xl border border-[#D2E6FC] bg-[#F2F8FF] px-3 py-2 text-xs font-semibold text-[#1E3A8A] no-underline transition hover:border-[#0068FF] hover:bg-[#E4F0FF]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0068FF] text-[10px] font-extrabold text-white">
                Zalo
              </span>
              <span className="min-w-0 flex-1 truncate">
                Zalo: <strong>Luân Huỳnh</strong> ({CONTACT_PHONE})
              </span>
            </a>

            {/* Tag 3: Gmail */}
            <a
              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
                CONTACT_GMAIL
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleCopyText(CONTACT_GMAIL, 'Gmail')}
              className="flex items-center gap-2.5 rounded-xl border border-[#F5D0D6] bg-[#FFF5F6] px-3 py-2 text-xs font-semibold text-[#4A2C2A] no-underline transition hover:border-[#EA4335] hover:bg-[#FDECEF]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EA4335] text-sm text-white">
                <MailOutlined />
              </span>
              <span className="min-w-0 flex-1 truncate">
                Gmail: <strong className="text-[#C53048]">{CONTACT_GMAIL}</strong>
              </span>
            </a>
          </div>
        )}

        <button
          type="button"
          onClick={handleToggleContact}
          className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border-2 border-[#FFF7EE] bg-gradient-to-br from-[#C87D55] to-[#4A2C2A] text-2xl text-white shadow-[0_10px_28px_rgba(74,44,42,0.35)] transition hover:scale-105"
          title="Liên hệ LH Bakery (SĐT, Zalo, Gmail)"
          aria-label="Liên hệ LH Bakery"
        >
          {contactOpen ? <CloseOutlined /> : <CustomerServiceOutlined />}
        </button>
      </div>

      {/* Nút tròn mở chat */}
      <button
        type="button"
        onClick={handleToggleChat}
        className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#C84357] text-2xl text-white shadow-[0_10px_28px_rgba(200,67,87,0.4)] transition hover:scale-105 hover:bg-[#B13347]"
        title="Tư vấn LH Bakery"
        aria-label="Tư vấn LH Bakery"
      >
        {open ? <CloseOutlined /> : <MessageOutlined />}
      </button>
    </div>
  );
}
