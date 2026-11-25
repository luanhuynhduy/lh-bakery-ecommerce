import { useState } from 'react';
import { Form, Input, Button, Divider, message } from 'antd';
import {
  LockOutlined,
  MailOutlined,
  GoogleOutlined,
  ArrowLeftOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../config/firebase';
import { authApi } from '../api/authApi';

export default function AdminLoginPage({ onLoginSuccess, onBackToShop }) {
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const finalizeAdminLogin = (data) => {
    const token = data?.token || data?.accessToken || data?.access_token;
    const loggedUser = data?.user;

    if (!token || !loggedUser) {
      message.error('Phản hồi đăng nhập không hợp lệ.');
      return;
    }

    if (loggedUser.role !== 'ADMIN') {
      message.error('Tài khoản này không có quyền Quản trị viên (ADMIN).');
      return;
    }

    sessionStorage.setItem('admin_access_token', token);
    sessionStorage.setItem('admin_user', JSON.stringify(loggedUser));
    message.success(`Chào mừng Quản trị viên ${loggedUser.fullName || ''}!`);
    onLoginSuccess(loggedUser);
  };

  const handlePasswordLogin = async (values) => {
    setLoading(true);
    try {
      const { data } = await authApi.login({
        email: values.email.trim(),
        password: values.password,
      });
      finalizeAdminLogin(data);
    } catch (err) {
      message.error(err.response?.data?.message || 'Sai email hoặc mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();
      const { data } = await authApi.googleFirebaseLogin(idToken);
      finalizeAdminLogin(data);
    } catch (err) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        message.error(err.response?.data?.message || 'Không thể đăng nhập bằng Google.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F9F4EE] px-4 py-8">
      <div className="w-full max-w-md rounded-3xl border border-[#E7D4C3] bg-white p-7 shadow-sm sm:p-8">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#4A2C2A] text-2xl text-[#FFF7EE]">
            <SafetyCertificateOutlined />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-bold text-[#4A2C2A]">
            LH Bakery — Quản Trị Viên
          </h1>
          <p className="mt-1 text-xs text-[#7A5B50]">
            Phiên đăng nhập Admin tách biệt hoàn toàn với tài khoản Khách hàng
          </p>
        </div>

        <Form layout="vertical" onFinish={handlePasswordLogin} className="mt-6">
          <Form.Item
            name="email"
            label="Email Quản trị viên"
            rules={[
              { required: true, message: 'Vui lòng nhập email' },
              { type: 'email', message: 'Email không hợp lệ' },
            ]}
          >
            <Input
              size="large"
              prefix={<MailOutlined className="text-[#9A7A6D]" />}
              placeholder="admin@lhbaker..."
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}
          >
            <Input.Password
              size="large"
              prefix={<LockOutlined className="text-[#9A7A6D]" />}
              placeholder="Nhập mật khẩu"
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            loading={loading}
            block
            className="!mt-2 !h-11 !rounded-full !font-semibold"
          >
            Đăng nhập Trang Quản Trị
          </Button>
        </Form>

        <Divider plain className="!my-5 !text-xs !text-[#9A7A6D]">
          hoặc
        </Divider>

        <Button
          size="large"
          icon={<GoogleOutlined />}
          loading={googleLoading}
          onClick={handleGoogleLogin}
          block
          className="!h-11 !rounded-full !border-[#E4CEBA] !font-medium !text-[#4A2C2A]"
        >
          Đăng nhập Admin bằng Google
        </Button>

        <div className="mt-5 text-center">
          <Button
            type="link"
            icon={<ArrowLeftOutlined />}
            onClick={onBackToShop}
            className="!text-xs !text-[#7A5B50]"
          >
            Quay lại trang cửa hàng
          </Button>
        </div>
      </div>
    </div>
  );
}