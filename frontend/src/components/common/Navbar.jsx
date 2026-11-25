import { Badge, Dropdown, Input } from 'antd';
import {
  SearchOutlined,
  ShoppingCartOutlined,
  LogoutOutlined,
  UserOutlined,
  ScissorOutlined,
  HomeOutlined,
  AppstoreOutlined,
  HighlightOutlined,
  BellOutlined,
  RobotOutlined,
  GiftOutlined,
  InfoCircleOutlined,
  CarOutlined,
} from '@ant-design/icons';
import lhLogo from '../../assets/lh-logo.jpg';

export default function Navbar({
  activePage,
  onNavigateHome,
  onNavigateProducts,
  onNavigateCustomCake,
  onNavigateAiSearch,
  onNavigateAccount,
  onOpenAbout,
  searchValue,
  onSearchChange,
  onSearchSubmit,
  totalCartItems,
  onOpenCart,
  unreadNotifications = 0,
  onOpenNotifications,
  user,
  onOpenLogin,
  onOpenRegister,
  onLogout,
  onReplayGiantCake,
  onNavigateMinigame,
  onNavigateAdmin,
  onNavigateOrderTracking,
  onNavigateSavedCustomCakes,
}) {
  const userMenuItems = [
    ...(user?.role === 'ADMIN'
      ? [
          {
            key: 'admin',
            icon: <AppstoreOutlined />,
            label: 'Trang Quản trị (Admin)',
            onClick: onNavigateAdmin,
          },
        ]
      : []),
    {
      key: 'saved-custom-cakes',
      icon: <HighlightOutlined />,
      label: 'Mẫu bánh Custom đã đặt',
      onClick: onNavigateSavedCustomCakes,
    },
    {
      key: 'account',
      icon: <UserOutlined />,
      label: 'Tài khoản & Lịch sử đơn',
      onClick: onNavigateAccount,
    },
    {
      key: 'order-tracking',
      icon: <CarOutlined />,
      label: 'Theo dõi đơn hàng',
      onClick: onNavigateOrderTracking,
    },
    {
      key: 'replay',
      icon: <ScissorOutlined />,
      label: 'Cắt lại bánh khổng lồ',
      onClick: onReplayGiantCake,
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Đăng xuất',
      danger: true,
      onClick: onLogout,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#EFE1D3] bg-[#FCF7F1]/92 backdrop-blur-md">
      <div className="mx-auto max-w-[1380px] px-4 py-2.5 sm:px-5">
        {/* HÀNG 1: Luôn nằm gọn trên 1 hàng ở màn hình máy tính (lg:flex-nowrap) */}
        <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-nowrap lg:gap-3">
          {/* Logo & Slogan */}
          <div
            onClick={onNavigateHome}
            className="flex shrink-0 cursor-pointer items-center gap-2.5"
          >
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full">
              <img
                src={lhLogo}
                alt="LH Bakery"
                className="h-full w-full scale-[1.5] object-cover mix-blend-multiply"
              />
            </div>
            <div className="whitespace-nowrap">
              <div className="font-serif text-lg font-bold leading-tight text-[#4A2C2A] xl:text-xl">
                LH Bakery
              </div>
              <div className="text-[11px] font-medium text-[#8C6B5E]">
                Lắng nghe - Hoàn thiện
              </div>
            </div>
          </div>

          {/* Menu 6 mục ở giữa */}
          <nav className="order-3 flex w-full flex-wrap items-center justify-center gap-0.5 rounded-full border border-[#EAD7C5] bg-white/85 p-1 shadow-2xs lg:order-2 lg:w-auto lg:flex-nowrap">
            <button
              type="button"
              onClick={onNavigateHome}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition xl:px-3.5 xl:text-sm ${
                activePage === 'home'
                  ? 'bg-[#C87D55] text-white shadow-xs'
                  : 'text-[#5C3D35] hover:bg-[#FCF2E8] hover:text-[#C87D55]'
              }`}
            >
              <HomeOutlined />
              Trang chủ
            </button>

            <button
              type="button"
              onClick={() => onNavigateProducts()}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition xl:px-3.5 xl:text-sm ${
                activePage === 'products'
                  ? 'bg-[#C87D55] text-white shadow-xs'
                  : 'text-[#5C3D35] hover:bg-[#FCF2E8] hover:text-[#C87D55]'
              }`}
            >
              <AppstoreOutlined />
              Sản phẩm
            </button>

            <button
              type="button"
              onClick={onNavigateCustomCake}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition xl:px-3.5 xl:text-sm ${
                activePage === 'custom-cake'
                  ? 'bg-[#C84357] text-white shadow-xs'
                  : 'text-[#C84357] hover:bg-[#FDECEF]'
              }`}
            >
              <HighlightOutlined />
              Thiết kế bánh
            </button>

            <button
              type="button"
              onClick={onNavigateAiSearch}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition xl:px-3.5 xl:text-sm ${
                activePage === 'ai-search'
                  ? 'bg-[#4A2C2A] text-[#FFF7EE] shadow-xs'
                  : 'text-[#4A2C2A] hover:bg-[#F5E8DC]'
              }`}
            >
              <RobotOutlined />
              Tìm bánh AI
            </button>

            <button
              type="button"
              onClick={onNavigateMinigame}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition xl:px-3.5 xl:text-sm ${
                activePage === 'minigame'
                  ? 'bg-[#D97706] text-white shadow-xs'
                  : 'text-[#B45309] hover:bg-[#FEF3C7]'
              }`}
            >
              <GiftOutlined />
              Minigame
            </button>

            <button
              type="button"
              onClick={onOpenAbout}
              className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold text-[#6E4D42] transition hover:bg-[#FCF2E8] hover:text-[#C87D55] xl:px-3.5 xl:text-sm"
            >
              <InfoCircleOutlined />
              Giới thiệu
            </button>
          </nav>

          {/* Góc phải: Giỏ bánh luôn hiện; đã đăng nhập hiện Thông báo + Tài khoản, chưa đăng nhập hiện 2 nút Đăng nhập / Đăng ký */}
          <div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">
            {user && (
              <Badge count={unreadNotifications} color="#C84357" size="small">
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  title="Thông báo"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E4CEBA] bg-white text-base text-[#4A2C2A] shadow-xs transition hover:border-[#C87D55] hover:text-[#C87D55]"
                >
                  <BellOutlined />
                </button>
              </Badge>
            )}

            <Badge count={totalCartItems} color="#E0485C">
              <button
                type="button"
                onClick={onOpenCart}
                className="flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E4CEBA] bg-white px-3 text-xs font-semibold text-[#4A2C2A] shadow-xs transition hover:border-[#C87D55] hover:text-[#C87D55] xl:text-sm"
              >
                <ShoppingCartOutlined />
                <span className="hidden sm:inline">Giỏ bánh</span>
              </button>
            </Badge>

            {user ? (
              <Dropdown menu={{ items: userMenuItems }} placement="bottomRight" trigger={['click']}>
                <button
                  type="button"
                  className="flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E4CEBA] bg-white pr-2.5 pl-1 text-xs font-medium text-[#4A2C2A] shadow-xs transition hover:border-[#C87D55] xl:text-sm"
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F7E5D5] text-xs text-[#8C5230]">
                      <UserOutlined />
                    </span>
                  )}
                  <span className="hidden max-w-[85px] truncate sm:inline">
                    {user?.fullName || 'Khách hàng'}
                  </span>
                </button>
              </Dropdown>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="flex h-9 cursor-pointer items-center whitespace-nowrap rounded-full border border-[#E4CEBA] bg-white px-3 text-xs font-semibold text-[#4A2C2A] shadow-xs transition hover:border-[#C87D55] hover:text-[#C87D55] xl:px-3.5 xl:text-sm"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={onOpenRegister}
                  className="flex h-9 cursor-pointer items-center whitespace-nowrap rounded-full bg-[#C87D55] px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-[#B06842] xl:px-3.5 xl:text-sm"
                >
                  Đăng ký
                </button>
              </div>
            )}
          </div>
        </div>

        {/* HÀNG 2: Thanh tìm kiếm căn giữa */}
        <div className="mt-2.5 flex justify-center">
          <div className="w-full max-w-xl">
            <Input
              size="middle"
              allowClear
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              onPressEnter={() => onSearchSubmit(searchValue)}
              placeholder="Tìm tên bánh kem, bánh bắp, mousse, tiramisu..."
              prefix={<SearchOutlined className="text-[#C87D55]" />}
              suffix={
                <button
                  type="button"
                  onClick={() => onSearchSubmit(searchValue)}
                  className="cursor-pointer rounded-full bg-[#C87D55] px-3.5 py-0.5 text-xs font-semibold text-white transition hover:bg-[#B06842]"
                >
                  Tìm
                </button>
              }
              className="!rounded-full !border-[#E4CEBA] !bg-white/95 shadow-2xs"
            />
          </div>
        </div>
      </div>
    </header>
  );
}