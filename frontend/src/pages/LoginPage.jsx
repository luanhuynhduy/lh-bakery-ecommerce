import { useState, useEffect } from 'react';
import { ConfigProvider, Form, Input, Button, Tabs, Modal, message } from 'antd';
import {
  MailOutlined,
  LockOutlined,
  UserOutlined,
  PhoneOutlined,
  KeyOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';
import { authApi } from '../api/authApi';
import CakeSliceCanvas from '../components/auth/CakeSliceCanvas';
import lhLogo from '../assets/lh-logo.jpg';

export default function LoginPage({ onLoginSuccess, initialMode = 'login', onBackToShop }) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [form] = Form.useForm();

  // Đồng bộ tab khi khách bấm nút "Đăng nhập" hoặc "Đăng ký" từ Navbar
  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
      form.resetFields();
    }
  }, [initialMode, form]);

  // State cho Modal Quên mật khẩu
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState(1); // 1: Nhập email | 2: Nhập OTP + mật khẩu mới
  const [resetEmail, setResetEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [emailForm] = Form.useForm();
  const [resetForm] = Form.useForm();

  const handleToggleGame = () => {
    if (isUnlocked) {
      setIsUnlocked(false);
      setResetKey((k) => k + 1);
    } else {
      setIsUnlocked(true);
    }
  };

  const completeAuth = (data) => {
    localStorage.setItem('access_token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    message.success(data.message || 'Đăng nhập thành công!');
    if (onLoginSuccess) onLoginSuccess(data.user);
  };

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await authApi.register(values)
          : await authApi.login(values);
      completeAuth(res.data);
    } catch (err) {
      message.error(err.response?.data?.message || 'Có lỗi xảy ra, vui lòng kiểm tra lại.');
    } finally {
      setLoading(false);
    }
  };

  const handleFirebaseGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();
      const res = await authApi.googleFirebaseLogin(idToken);
      completeAuth(res.data);
    } catch (err) {
      if (err.code === 'auth/popup-closed-by-user') {
        message.info('Bạn đã đóng cửa sổ đăng nhập Google.');
      } else {
        message.error(err.response?.data?.message || 'Không thể đăng nhập bằng Google.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  // Mở / đóng Modal Quên mật khẩu
  const openForgotModal = () => {
    const currentEmail = form.getFieldValue('email') || '';
    setForgotStep(1);
    setResetEmail(currentEmail);
    emailForm.setFieldsValue({ email: currentEmail });
    resetForm.resetFields();
    setForgotOpen(true);
  };

  const closeForgotModal = () => {
    setForgotOpen(false);
    setForgotStep(1);
    emailForm.resetFields();
    resetForm.resetFields();
  };

  // Bước 1: Gửi mã OTP về Gmail
  const handleSendOtp = async ({ email }) => {
    setForgotLoading(true);
    try {
      const res = await authApi.forgotPassword(email);
      setResetEmail(email);
      setForgotStep(2);
      message.success(res.data.message || 'Đã gửi mã OTP về Gmail của bạn!');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể gửi mã OTP.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Bước 2: Xác nhận OTP & đổi mật khẩu mới
  const handleResetPassword = async ({ otp, newPassword }) => {
    setForgotLoading(true);
    try {
      const res = await authApi.resetPassword({
        email: resetEmail,
        otp,
        newPassword,
      });
      message.success(res.data.message || 'Đổi mật khẩu thành công!');
      form.setFieldsValue({ email: resetEmail, password: '' });
      closeForgotModal();
    } catch (err) {
      message.error(err.response?.data?.message || 'Mã OTP không đúng hoặc đã hết hạn.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#C87D55',
          colorTextBase: '#4A2C2A',
          borderRadius: 12,
          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        },
      }}
    >
      <div className="relative min-h-screen w-full overflow-hidden bg-[#FCF7F1] text-[#4A2C2A] select-none">
        {/* Họa tiết nền chấm kem tối giản */}
        <div
          className="pointer-events-none fixed inset-0 z-0 opacity-60"
          style={{
            backgroundImage: 'radial-gradient(#E6CEB9 1.2px, transparent 1.2px)',
            backgroundSize: '28px 28px',
          }}
        />

        {/* Thanh thương hiệu LH Bakery */}
        <header className="fixed top-5 right-6 left-6 z-30 flex items-center justify-between sm:right-8 sm:left-8">
          <div
            onClick={onBackToShop}
            className={`flex items-center gap-3 ${onBackToShop ? 'cursor-pointer' : ''}`}
          >
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full">
              <img
                src={lhLogo}
                alt="LH Bakery Logo"
                className="h-full w-full scale-[1.5] object-cover mix-blend-multiply"
              />
            </div>
            <div>
              <div className="font-serif text-xl font-bold tracking-wide text-[#4A2C2A]">
                LH Bakery
              </div>
              <div className="text-xs font-medium tracking-wide text-[#8C6B5E]">
                Lắng nghe - Hoàn thiện
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onBackToShop && (
              <button
                type="button"
                onClick={onBackToShop}
                className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[#DFC7B2] bg-white/85 px-4 py-2 text-xs font-semibold text-[#6B4439] shadow-xs backdrop-blur-md transition hover:border-[#C87D55] hover:text-[#C87D55]"
              >
                <ArrowLeftOutlined />
                Về cửa hàng
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleGame}
              className="cursor-pointer rounded-full border border-[#DFC7B2] bg-white/85 px-4 py-2 text-xs font-semibold text-[#6B4439] shadow-xs backdrop-blur-md transition hover:border-[#C87D55] hover:bg-[#C87D55] hover:text-white"
            >
              {isUnlocked ? 'Cắt lại bánh' : 'Bỏ qua & Mở nhanh'}
            </button>
          </div>
        </header>

        {/* Mini-game cắt bánh kem */}
        <CakeSliceCanvas
          isUnlocked={isUnlocked}
          onUnlock={() => setIsUnlocked(true)}
          resetKey={resetKey}
          logoSrc={lhLogo}
        />

        {/* Dòng hướng dẫn phía dưới */}
        <div
          className={`pointer-events-none fixed bottom-10 left-1/2 z-20 -translate-x-1/2 text-center transition-all duration-500 ${
            isUnlocked ? 'translate-y-6 opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
          <h2 className="font-serif text-2xl font-bold text-[#4A2C2A]">
            Bấm chuột hoặc kéo ngang để cắt bánh kem
          </h2>
          <p className="mt-1 text-sm text-[#8C6B5E]">
            Cắt một lát ngọt ngào để mở khung {mode === 'register' ? 'đăng ký' : 'đăng nhập'}
          </p>
        </div>

        {/* Khung Đăng nhập / Đăng ký */}
        <div
          className={`fixed inset-0 flex items-center justify-center p-5 transition-all duration-700 ${
            isUnlocked ? 'pointer-events-auto z-20' : 'pointer-events-none z-0'
          }`}
        >
          <div
            className={`relative w-full max-w-[420px] overflow-hidden rounded-3xl border border-[#EAD8C7] bg-white/95 shadow-[0_24px_60px_rgba(74,44,42,0.14)] backdrop-blur-xl transition-all duration-700 select-text ${
              isUnlocked ? 'scale-100 opacity-100' : 'translate-y-8 scale-90 opacity-0'
            }`}
          >
            {/* Viền kem dâu chảy */}
            <div className="relative h-12 w-full bg-[#FDECEF]">
              <svg
                viewBox="0 0 420 48"
                preserveAspectRatio="none"
                className="absolute bottom-0 left-0 h-full w-full"
              >
                <path
                  d="M0,0 L420,0 L420,24 Q395,44 370,24 Q345,10 320,28 Q295,46 268,24 Q240,8 210,30 Q180,46 152,22 Q125,8 96,28 Q70,45 44,24 Q20,10 0,26 Z"
                  fill="#F7C7D0"
                />
              </svg>
            </div>

            <div className="px-8 pt-4 pb-8">
              <div className="mb-4 text-center">
                <h1 className="font-serif text-2xl font-bold text-[#4A2C2A]">
                  {mode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
                </h1>
                <p className="mt-1 text-xs text-[#8C6B5E]">
                  {mode === 'login'
                    ? 'Đăng nhập để đặt bánh tươi và lưu mẫu bánh yêu thích'
                    : 'Đăng ký thành viên để tích điểm & nhận gợi ý vị bánh'}
                </p>
              </div>

              <Tabs
                centered
                activeKey={mode}
                onChange={(key) => {
                  setMode(key);
                  form.resetFields();
                }}
                items={[
                  { key: 'login', label: 'Đăng nhập' },
                  { key: 'register', label: 'Đăng ký' },
                ]}
              />

              <Form form={form} layout="vertical" onFinish={handleSubmit} size="large">
                {mode === 'register' && (
                  <>
                    <Form.Item
                      name="fullName"
                      rules={[{ required: true, message: 'Vui lòng nhập họ và tên' }]}
                      className="!mb-3"
                    >
                      <Input
                        prefix={<UserOutlined className="text-[#C87D55]" />}
                        placeholder="Họ và tên"
                      />
                    </Form.Item>

                    <Form.Item name="phone" className="!mb-3">
                      <Input
                        prefix={<PhoneOutlined className="text-[#C87D55]" />}
                        placeholder="Số điện thoại (tùy chọn)"
                      />
                    </Form.Item>
                  </>
                )}

                <Form.Item
                  name="email"
                  rules={[
                    { required: true, message: 'Vui lòng nhập email' },
                    { type: 'email', message: 'Email chưa đúng định dạng' },
                  ]}
                  className="!mb-3"
                >
                  <Input
                    prefix={<MailOutlined className="text-[#C87D55]" />}
                    placeholder="Email của bạn"
                  />
                </Form.Item>

                <Form.Item
                  name="password"
                  rules={[
                    { required: true, message: 'Vui lòng nhập mật khẩu' },
                    { min: 6, message: 'Mật khẩu tối thiểu 6 ký tự' },
                  ]}
                  className={mode === 'login' ? '!mb-1.5' : '!mb-4'}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-[#C87D55]" />}
                    placeholder="Mật khẩu"
                  />
                </Form.Item>

                {mode === 'login' && (
                  <div className="mb-4 flex justify-end">
                    <button
                      type="button"
                      onClick={openForgotModal}
                      className="cursor-pointer text-xs font-medium text-[#C87D55] transition hover:text-[#9E5A35] hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                )}

                <Button
                  type="primary"
                  htmlType="submit"
                  loading={loading}
                  block
                  className="!h-11 !font-semibold !shadow-sm"
                >
                  {mode === 'login' ? 'Đăng nhập' : 'Đăng ký ngay'}
                </Button>
              </Form>

              <div className="my-4 flex items-center gap-3 text-xs text-[#A38478]">
                <div className="h-px flex-1 bg-[#EFE2D5]" />
                <span>hoặc tiếp tục với</span>
                <div className="h-px flex-1 bg-[#EFE2D5]" />
              </div>

              <Button
                block
                size="large"
                loading={googleLoading}
                onClick={handleFirebaseGoogleLogin}
                className="!flex !h-11 !items-center !justify-center !gap-2.5 !border-[#E3D1C1] !font-medium !text-[#4A2C2A] hover:!border-[#C87D55]"
              >
                <svg width="18" height="18" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                Đăng nhập bằng Google
              </Button>

              {onBackToShop && (
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={onBackToShop}
                    className="cursor-pointer text-xs font-medium text-[#8C6B5E] transition hover:text-[#C87D55] hover:underline"
                  >
                    ← Quay lại xem bánh (không cần đăng nhập)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Quên mật khẩu (2 bước: Nhập Gmail -> Nhập OTP & Mật khẩu mới) */}
        <Modal
          open={forgotOpen}
          onCancel={closeForgotModal}
          footer={null}
          centered
          width={400}
          title={
            <span className="font-serif text-lg font-bold text-[#4A2C2A]">
              {forgotStep === 1 ? 'Khôi phục mật khẩu' : 'Nhập mã xác nhận OTP'}
            </span>
          }
        >
          {forgotStep === 1 ? (
            <Form form={emailForm} layout="vertical" onFinish={handleSendOtp} size="large" className="mt-3">
              <p className="mb-4 text-xs text-[#8C6B5E]">
                Nhập địa chỉ Gmail đã đăng ký, LH Bakery sẽ gửi mã OTP 6 số để bạn tạo mật khẩu mới.
              </p>

              <Form.Item
                name="email"
                rules={[
                  { required: true, message: 'Vui lòng nhập Gmail đã đăng ký' },
                  { type: 'email', message: 'Email không đúng định dạng' },
                ]}
              >
                <Input
                  prefix={<MailOutlined className="text-[#C87D55]" />}
                  placeholder="example@gmail.com"
                />
              </Form.Item>

              <Button type="primary" htmlType="submit" loading={forgotLoading} block className="!h-11 !font-semibold">
                Gửi mã OTP về Gmail
              </Button>
            </Form>
          ) : (
            <Form form={resetForm} layout="vertical" onFinish={handleResetPassword} size="large" className="mt-3">
              <p className="mb-4 text-xs text-[#8C6B5E]">
                Mã OTP 6 số đã được gửi tới <strong className="text-[#4A2C2A]">{resetEmail}</strong> (có hiệu lực 10 phút).
              </p>

              <Form.Item
                name="otp"
                rules={[
                  { required: true, message: 'Vui lòng nhập mã OTP 6 số' },
                  { len: 6, message: 'Mã OTP gồm đúng 6 chữ số' },
                ]}
                className="!mb-3"
              >
                <Input
                  prefix={<KeyOutlined className="text-[#C87D55]" />}
                  placeholder="Nhập mã OTP 6 số"
                  maxLength={6}
                />
              </Form.Item>

              <Form.Item
                name="newPassword"
                rules={[
                  { required: true, message: 'Vui lòng nhập mật khẩu mới' },
                  { min: 6, message: 'Mật khẩu mới tối thiểu 6 ký tự' },
                ]}
                className="!mb-3"
              >
                <Input.Password
                  prefix={<LockOutlined className="text-[#C87D55]" />}
                  placeholder="Mật khẩu mới"
                />
              </Form.Item>

              <Form.Item
                name="confirmPassword"
                dependencies={['newPassword']}
                rules={[
                  { required: true, message: 'Vui lòng xác nhận mật khẩu mới' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!value || getFieldValue('newPassword') === value) {
                        return Promise.resolve();
                      }
                      return Promise.reject(new Error('Mật khẩu xác nhận chưa khớp'));
                    },
                  }),
                ]}
                className="!mb-4"
              >
                <Input.Password
                  prefix={<LockOutlined className="text-[#C87D55]" />}
                  placeholder="Nhập lại mật khẩu mới"
                />
              </Form.Item>

              <Button type="primary" htmlType="submit" loading={forgotLoading} block className="!h-11 !font-semibold">
                Xác nhận & Đổi mật khẩu
              </Button>

              <div className="mt-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setForgotStep(1)}
                  className="cursor-pointer text-[#8C6B5E] hover:text-[#4A2C2A]"
                >
                  Đổi email khác
                </button>
                <button
                  type="button"
                  disabled={forgotLoading}
                  onClick={() => handleSendOtp({ email: resetEmail })}
                  className="cursor-pointer font-medium text-[#C87D55] hover:underline disabled:opacity-50"
                >
                  Gửi lại mã OTP
                </button>
              </div>
            </Form>
          )}
        </Modal>
      </div>
    </ConfigProvider>
  );
}