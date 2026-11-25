import { useState, useRef, useEffect } from 'react';
import { Input, Spin } from 'antd';
import { MessageOutlined, CloseOutlined, SendOutlined } from '@ant-design/icons';
import { aiApi } from '../../api/aiApi';
import lhLogo from '../../assets/lh-logo.jpg';

const QUICK_QUESTIONS = [
  'Phí giao hàng thế nào?',
  'Cách thanh toán chuyển khoản?',
  'Gợi ý bánh bắp',
  'Đặt bánh thiết kế riêng',
];

export default function BakeryChatbot({ onSelectProduct }) {
  const [open, setOpen] = useState(false);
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

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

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
    } catch (_) {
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

  return (
    <div className="fixed right-5 bottom-5 z-50">
      {/* Khung chat */}
      {open && (
        <div className="mb-3 flex h-[480px] w-[340px] flex-col overflow-hidden rounded-3xl border border-[#E7D4C3] bg-white shadow-[0_18px_50px_rgba(74,44,42,0.22)] sm:w-[370px]">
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

      {/* Nút tròn mở chat */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#C84357] text-2xl text-white shadow-[0_10px_28px_rgba(200,67,87,0.4)] transition hover:scale-105 hover:bg-[#B13347]"
        title="Tư vấn LH Bakery"
      >
        {open ? <CloseOutlined /> : <MessageOutlined />}
      </button>
    </div>
  );
}