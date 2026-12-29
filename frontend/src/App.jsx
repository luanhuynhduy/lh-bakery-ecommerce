import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ConfigProvider,
  Drawer,
  Empty,
  Button,
  Modal,
  Input,
  InputNumber,
  Radio,
  Select,
  message,
  notification,
  Checkbox,
} from 'antd';
import { DeleteOutlined, BellOutlined, CheckOutlined, ThunderboltOutlined, ReloadOutlined } from '@ant-design/icons';
import { signOut } from 'firebase/auth';
import { auth } from './config/firebase';
import { authApi } from './api/authApi';
import { notificationApi } from './api/notificationApi';
import { minigameApi } from './api/minigameApi';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import ProductListPage from './pages/ProductListPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CustomCakePage from './pages/CustomCakePage';
import { customCakeApi } from './api/customCakeApi';
import CheckoutPage from './pages/CheckoutPage';
import Navbar from './components/common/Navbar';
import CakeRollTransition from './components/common/CakeRollTransition';
import CakeAssembleTransition from './components/common/CakeAssembleTransition';
import AiSearchTransition from './components/common/AiSearchTransition';
import HomeCakeTransition from './components/common/HomeCakeTransition';
import MinigameCakeFallTransition from './components/common/MinigameCakeFallTransition';
import GiantCakeGate from './components/home/GiantCakeGate';
import AiCakeSearchPage from './pages/AiCakeSearchPage';
import AboutBakeryModal from './components/common/AboutBakeryModal';
import AccountPage from './pages/AccountPage';
import MinigamePage from './pages/MinigamePage';
import BakeryChatbot from './components/common/BakeryChatbot';
import AdminPage from './pages/AdminPage';
import OrderTrackingPage from './pages/OrderTrackingPage';
import AdminLoginPage from './pages/AdminLoginPage';
import SavedCustomCakesPage from './pages/SavedCustomCakesPage';
import SimulatorPage from './pages/SimulatorPage';

const SELECTED_PRODUCT_STORAGE_KEY = 'lh_selected_product';
const OPEN_PRODUCT_TAB_STORAGE_KEY = 'lh_open_product_tab';
const getCartStorageKey = (u) => `lh_bakery_cart_${u?.id || 'guest'}`;
const readSavedCart = (u) => {
  try {
    const raw = localStorage.getItem(getCartStorageKey(u));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const PROTECTED_PAGES = ['checkout', 'account', 'order-tracking', 'saved-custom-cakes', 'minigame'];
const APP_THEME = {
  token: {
    colorPrimary: '#C87D55',
    colorTextBase: '#3F2722',
    borderRadius: 10,
    fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, sans-serif",
  },
};

const getInitialRoute = () => {
  if (typeof window === 'undefined') {
    return { page: 'home', tag: 'all', search: '', product: null };
  }

  const st = window.history.state;
  const hash = window.location.hash || '#/';
  const path = window.location.pathname || '/';

  if (st?.page === 'admin' || hash.startsWith('#/admin') || path.startsWith('/admin')) {
    return { page: 'admin', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'simulator' || hash.startsWith('#/simulator') || path.startsWith('/simulator')) {
    return { page: 'simulator', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'login' || hash.startsWith('#/login')) {
    return { page: 'login', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'checkout' || hash.startsWith('#/checkout')) {
    return { page: 'checkout', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'ai-search' || hash.startsWith('#/ai-search')) {
    return { page: 'ai-search', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'account' || hash.startsWith('#/account')) {
    return { page: 'account', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'order-tracking' || hash.startsWith('#/order-tracking')) {
    return { page: 'order-tracking', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'saved-custom-cakes' || hash.startsWith('#/saved-custom-cakes')) {
    return { page: 'saved-custom-cakes', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'minigame' || hash.startsWith('#/minigame')) {
    return { page: 'minigame', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'custom-cake' || hash.startsWith('#/custom-cake')) {
    return { page: 'custom-cake', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'product-detail' || hash.startsWith('#/product-detail')) {
    const qIdx = hash.indexOf('?');
    const searchParams = qIdx >= 0 ? new URLSearchParams(hash.slice(qIdx + 1)) : null;
    const urlParam = searchParams?.get('url') || '';
    const nameParam = searchParams?.get('name') || '';
    if (searchParams?.get('scrollReviews') === '1') {
      try {
        sessionStorage.setItem('lh_scroll_to_reviews', '1');
      } catch (_) {}
    }

    let savedProduct = st?.product || null;
    if (!savedProduct) {
      try {
        const raw = sessionStorage.getItem(SELECTED_PRODUCT_STORAGE_KEY);
        if (raw) savedProduct = JSON.parse(raw);
      } catch (_) {}
    }
    if (!savedProduct || (urlParam && savedProduct.sourceUrl !== urlParam)) {
      try {
        const tabRaw = localStorage.getItem(OPEN_PRODUCT_TAB_STORAGE_KEY);
        if (tabRaw) {
          const parsedTab = JSON.parse(tabRaw);
          if (!urlParam || parsedTab?.sourceUrl === urlParam) {
            savedProduct = parsedTab;
          }
        }
      } catch (_) {}
    }
    if (!savedProduct && urlParam) {
      savedProduct = {
        id: `tab-${Date.now()}`,
        name: nameParam || 'Chi tiết bánh LH Bakery',
        sourceUrl: urlParam,
        category: 'all',
        categoryLabel: 'LH Bakery',
        priceNumber: 0,
        priceText: 'Đang tải...',
        stock: 5,
        image: '',
      };
    }
    if (savedProduct) {
      try {
        sessionStorage.setItem(SELECTED_PRODUCT_STORAGE_KEY, JSON.stringify(savedProduct));
      } catch (_) {}
      return {
        page: 'product-detail',
        tag: st?.tag || 'all',
        search: st?.search || '',
        product: savedProduct,
      };
    }
    return { page: 'products', tag: 'all', search: '', product: null };
  }
  if (st?.page === 'products' || hash.startsWith('#/products')) {
    return {
      page: 'products',
      tag: st?.tag || 'all',
      search: st?.search || '',
      product: null,
    };
  }

  return { page: 'home', tag: 'all', search: '', product: null };
};

const getHashForPage = (page) => {
  if (page === 'login') return '/#/login';
  if (page === 'ai-search') return '/#/ai-search';
  if (page === 'checkout') return '/#/checkout';
  if (page === 'custom-cake') return '/#/custom-cake';
  if (page === 'product-detail') return '/#/product-detail';
  if (page === 'products') return '/#/products';
  if (page === 'account') return '/#/account';
  if (page === 'minigame') return '/#/minigame';
  if (page === 'admin') return '/#/admin';
  if (page === 'simulator') return '/#/simulator';
  if (page === 'order-tracking') return '/#/order-tracking';
  if (page === 'saved-custom-cakes') return '/#/saved-custom-cakes';
  return '/#/';
};

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem('access_token');
      const saved = JSON.parse(localStorage.getItem('user') || 'null');
      return token && saved ? saved : null;
    } catch {
      return null;
    }
  });
  const [reorderCustomDesign, setReorderCustomDesign] = useState(null);
  const [adminUser, setAdminUser] = useState(() => {
    try {
      const token = sessionStorage.getItem('admin_access_token');
      const saved = JSON.parse(sessionStorage.getItem('admin_user') || 'null');
      return token && saved?.role === 'ADMIN' ? saved : null;
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState('login');
  const [pendingAfterLogin, setPendingAfterLogin] = useState(null);
  const [showGiantCake, setShowGiantCake] = useState(false);

  const [initialRoute] = useState(() => getInitialRoute());
  const [activePage, setActivePage] = useState(initialRoute.page);
  const [previousPage, setPreviousPage] = useState('home');
  const [selectedProduct, setSelectedProduct] = useState(initialRoute.product);

  const [productInitialTag, setProductInitialTag] = useState(initialRoute.tag);
  const [searchInput, setSearchInput] = useState(initialRoute.search);
  const [appliedSearch, setAppliedSearch] = useState(initialRoute.search);

  // Hiệu ứng chuyển trang
  const [rollingActive, setRollingActive] = useState(false);
  const [pendingNav, setPendingNav] = useState(null);
  const [assembleActive, setAssembleActive] = useState(false);
  const [aiSearchTransitionActive, setAiSearchTransitionActive] = useState(false);
  const [homeTransitionActive, setHomeTransitionActive] = useState(false);
  const [minigameTransitionActive, setMinigameTransitionActive] = useState(false);

  // Giỏ hàng & Thanh toán trực tiếp (lưu riêng theo từng tài khoản, tránh rò rỉ giữa các phiên)
  const [cart, setCart] = useState(() => readSavedCart(user));
  const cartOwnerRef = useRef(getCartStorageKey(user));
  const [selectedCartKeys, setSelectedCartKeys] = useState(() =>
    readSavedCart(user).map((i) => i.cartKey).filter(Boolean)
  );
  const [checkoutCartKeys, setCheckoutCartKeys] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [directCheckoutItems, setDirectCheckoutItems] = useState(null);

  useEffect(() => {
    const currentKey = getCartStorageKey(user);
    if (cartOwnerRef.current !== currentKey) return;
    try {
      localStorage.setItem(currentKey, JSON.stringify(cart));
    } catch (_) {}
  }, [cart, user]);

  // Popup chọn số lượng khi nhấn "Đặt bánh" trên thẻ sản phẩm
  const [quickOrderProduct, setQuickOrderProduct] = useState(null);
  const [quickOrderQty, setQuickOrderQty] = useState(1);

  // Hệ thống Thông báo + Popup
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [minigameResetTick, setMinigameResetTick] = useState(0);
  const [resettingMinigame, setResettingMinigame] = useState(false);
  const seenNotifIdsRef = useRef(new Set());
  const [notifApi, notifContextHolder] = notification.useNotification();

  const handleResetMinigameCooldown = async () => {
    if (!user || resettingMinigame) return;
    setResettingMinigame(true);
    try {
      await minigameApi.resetCooldown();
      setMinigameResetTick((prev) => prev + 1);
      message.success('Đã đặt lại thời gian chơi cho tất cả Minigame!');
    } catch (_) {
      message.error('Không thể reset thời gian chơi Minigame.');
    } finally {
      setResettingMinigame(false);
    }
  };

  const showNotificationPopup = useCallback(
    (item) => {
      if (!item) return;
      notifApi.info({
        key: item.id,
        message: <span className="font-serif font-bold text-[#4A2C2A]">{item.title}</span>,
        description: <span className="text-xs text-[#6E4D42]">{item.message}</span>,
        icon: <BellOutlined style={{ color: '#C87D55' }} />,
        placement: 'topRight',
        duration: 6,
      });
    },
    [notifApi]
  );

  const fetchNotifications = useCallback(
    async (enablePopup = true) => {
      try {
        const { data } = await notificationApi.getNotifications();
        const list = data.notifications || [];
        setNotifications(list);
        setUnreadCount(data.unreadCount || 0);

        if (enablePopup) {
          list.forEach((item) => {
            if (!item.isRead && !seenNotifIdsRef.current.has(item.id)) {
              seenNotifIdsRef.current.add(item.id);
              showNotificationPopup(item);
            }
          });
        } else {
          list.forEach((item) => seenNotifIdsRef.current.add(item.id));
        }
      } catch (_) {}
    },
    [showNotificationPopup]
  );

  useEffect(() => {
    if (!user || activePage === 'admin') return undefined;
    fetchNotifications(true);
    const timer = setInterval(() => fetchNotifications(true), 20000);
    return () => clearInterval(timer);
  }, [user, activePage, fetchNotifications]);

  const handleMarkNotifRead = async (id) => {
    try {
      await notificationApi.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (_) {}
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (_) {}
  };

  const [respondingNotifId, setRespondingNotifId] = useState(null);
  const [respondedNotifs, setRespondedNotifs] = useState({});
  const [accountRefreshKey, setAccountRefreshKey] = useState(0);
  const [quoteModalTarget, setQuoteModalTarget] = useState(null);
  const [quotePayMethod, setQuotePayMethod] = useState('BANK_TRANSFER');
  const [quoteArea, setQuoteArea] = useState('THU_DAU_MOT');
  const [quotePhone, setQuotePhone] = useState('');
  const [quoteAddress, setQuoteAddress] = useState('');
  const [submittingQuoteAccept, setSubmittingQuoteAccept] = useState(false);

  const openQuoteAcceptModal = (info) => {
    setQuoteModalTarget(info);
    setQuotePayMethod('BANK_TRANSFER');
    setQuoteArea('THU_DAU_MOT');
    setQuotePhone(info?.recipientPhone || user?.phone || '');
    setQuoteAddress(info?.deliveryAddress || '');
  };

  const handleConfirmQuoteAccept = async () => {
    if (!quoteModalTarget?.orderId) return;
    if (!quotePhone.trim() || !quoteAddress.trim()) {
      message.warning('Vui lòng nhập số điện thoại và địa chỉ giao bánh.');
      return;
    }

    setSubmittingQuoteAccept(true);
    try {
      const { data } = await customCakeApi.respondToQuote(quoteModalTarget.orderId, 'ACCEPT', {
        paymentMethod: quotePayMethod,
        deliveryArea: quoteArea,
        deliveryAddress: quoteAddress.trim(),
        recipientPhone: quotePhone.trim(),
        recipientName: quoteModalTarget.recipientName || user?.fullName || '',
      });
      message.success(data.message);
      if (quoteModalTarget.notifId) {
        setRespondedNotifs((prev) => ({ ...prev, [quoteModalTarget.notifId]: 'ACCEPT' }));
        if (!quoteModalTarget.notifIsRead) handleMarkNotifRead(quoteModalTarget.notifId);
      }
      setQuoteModalTarget(null);
      setAccountRefreshKey((k) => k + 1);
      fetchNotifications(false);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xác nhận báo giá lúc này.');
    } finally {
      setSubmittingQuoteAccept(false);
    }
  };

  const handleRespondQuoteFromNotif = async (e, item, action) => {
    e.stopPropagation();
    if (!item?.orderId) return;
    if (action === 'ACCEPT') {
      const matchPrice = String(item.message || '').match(/([\d.]+)\s*₫/);
      const parsedPrice = matchPrice ? Number(matchPrice[1].replace(/[^\d]/g, '')) : 0;
      openQuoteAcceptModal({
        orderId: item.orderId,
        notifId: item.id,
        notifIsRead: item.isRead,
        title: item.title,
        price: parsedPrice,
        recipientName: user?.fullName || '',
        recipientPhone: user?.phone || '',
        deliveryAddress: '',
      });
      return;
    }

    setRespondingNotifId(item.id);
    try {
      const { data } = await customCakeApi.respondToQuote(item.orderId, action);
      message.success(data.message);
      setRespondedNotifs((prev) => ({ ...prev, [item.id]: action }));
      if (!item.isRead) handleMarkNotifRead(item.id);
      setAccountRefreshKey((k) => k + 1);
      fetchNotifications(false);
    } catch (err) {
      const msg = err.response?.data?.message || 'Không thể xử lý xác nhận báo giá.';
      message.warning(msg);
      if (err.response?.status === 400) {
        setRespondedNotifs((prev) => ({ ...prev, [item.id]: 'DONE' }));
      }
    } finally {
      setRespondingNotifId(null);
    }
  };

  useEffect(() => {
    if (!window.history.state?.page) {
      window.history.replaceState(
        {
          page: initialRoute.page,
          tag: initialRoute.tag,
          search: initialRoute.search,
          product: initialRoute.product,
          appIndex: 0,
        },
        '',
        getHashForPage(initialRoute.page)
      );
    }
  }, [initialRoute]);

  useEffect(() => {
    const handlePopState = (event) => {
      setRollingActive(false);
      setAssembleActive(false);
      setAiSearchTransitionActive(false);
      setHomeTransitionActive(false);
      setMinigameTransitionActive(false);
      setShowGiantCake(false);
      setPendingNav(null);

      const st = event.state;
      const hash = window.location.hash || '#/';
      const path = window.location.pathname || '/';

      if (st?.page === 'admin' || hash.startsWith('#/admin') || path.startsWith('/admin')) {
        setActivePage('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'simulator' || hash.startsWith('#/simulator') || path.startsWith('/simulator')) {
        setActivePage('simulator');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'login' || hash.startsWith('#/login')) {
        setActivePage('login');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'checkout' || hash.startsWith('#/checkout')) {
        setActivePage('checkout');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'minigame' || hash.startsWith('#/minigame')) {
        setActivePage('minigame');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'account' || hash.startsWith('#/account')) {
        setActivePage('account');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'order-tracking' || hash.startsWith('#/order-tracking')) {
        setActivePage('order-tracking');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'saved-custom-cakes' || hash.startsWith('#/saved-custom-cakes')) {
        setActivePage('saved-custom-cakes');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'ai-search' || hash.startsWith('#/ai-search')) {
        setActivePage('ai-search');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'custom-cake' || hash.startsWith('#/custom-cake')) {
        setActivePage('custom-cake');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (st?.page === 'product-detail' || hash.startsWith('#/product-detail')) {
        let prod = st?.product || null;
        if (!prod) {
          try {
            const raw = sessionStorage.getItem(SELECTED_PRODUCT_STORAGE_KEY);
            if (raw) prod = JSON.parse(raw);
          } catch (_) {}
        }
        if (prod) {
          setSelectedProduct(prod);
          setActivePage('product-detail');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      if (st?.page === 'products' || hash.startsWith('#/products')) {
        const nextTag = st?.tag || 'all';
        const nextSearch = st?.search || '';
        setProductInitialTag(nextTag);
        setAppliedSearch(nextSearch);
        setSearchInput(nextSearch);
        setActivePage('products');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      setActivePage('home');
      setSearchInput('');
      setAppliedSearch('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const pushRoute = useCallback((nextState) => {
    const currentIndex = window.history.state?.appIndex ?? 0;
    const nextIndex = currentIndex + 1;

    if (nextState.page === 'product-detail' && nextState.product) {
      try {
        sessionStorage.setItem(SELECTED_PRODUCT_STORAGE_KEY, JSON.stringify(nextState.product));
      } catch (_) {}
    }

    window.history.pushState(
      { ...nextState, appIndex: nextIndex },
      '',
      getHashForPage(nextState.page)
    );
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token) {
      authApi
        .getMe()
        .then((res) => {
          setUser(res.data.user);
          localStorage.setItem('user', JSON.stringify(res.data.user));
        })
        .catch(() => {
          localStorage.removeItem('access_token');
          localStorage.removeItem('user');
          const guestCart = readSavedCart(null);
          cartOwnerRef.current = getCartStorageKey(null);
          setCart(guestCart);
          setSelectedCartKeys(guestCart.map((i) => i.cartKey).filter(Boolean));
          setUser(null);
        });
    }
  }, []);

  useEffect(() => {
    const adminToken = sessionStorage.getItem('admin_access_token');
    if (!adminToken) {
      setAdminUser(null);
      return;
    }
    authApi
      .getAdminMe()
      .then((res) => {
        if (res.data.user?.role === 'ADMIN') {
          setAdminUser(res.data.user);
          sessionStorage.setItem('admin_user', JSON.stringify(res.data.user));
        } else {
          sessionStorage.removeItem('admin_access_token');
          sessionStorage.removeItem('admin_user');
          setAdminUser(null);
        }
      })
      .catch(() => {
        sessionStorage.removeItem('admin_access_token');
        sessionStorage.removeItem('admin_user');
        setAdminUser(null);
      });
  }, []);

  const handleOpenAuth = useCallback(
    (mode = 'login', redirectPage = null) => {
      setAuthMode(mode);
      setPendingAfterLogin(redirectPage);
      if (activePage !== 'login') {
        pushRoute({ page: 'login', tag: 'all', search: '', product: null });
      }
      setActivePage('login');
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [activePage, pushRoute]
  );

  const handleGoHomeInstant = useCallback(() => {
    setPendingAfterLogin(null);
    pushRoute({ page: 'home', tag: 'all', search: '', product: null });
    setActivePage('home');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pushRoute]);

  const handleAdminLogout = () => {
    sessionStorage.removeItem('admin_access_token');
    sessionStorage.removeItem('admin_user');
    setAdminUser(null);
  };

  const handleBackFromAdmin = useCallback(() => {
    pushRoute({ page: 'home', tag: 'all', search: '', product: null });
    setActivePage('home');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pushRoute]);

  const handleNavigateSavedCustomCakes = useCallback(() => {
    if (!user) {
      message.info('Vui lòng đăng nhập để xem mẫu bánh Custom đã đặt.');
      handleOpenAuth('login', 'saved-custom-cakes');
      return;
    }
    if (activePage !== 'saved-custom-cakes') {
      pushRoute({ page: 'saved-custom-cakes', tag: 'all', search: '', product: null });
    }
    setActivePage('saved-custom-cakes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [user, activePage, pushRoute, handleOpenAuth]);

  const handleReorderCustomDesign = useCallback(
    (design) => {
      setReorderCustomDesign(design);
      pushRoute({ page: 'custom-cake', tag: 'all', search: '', product: null });
      setActivePage('custom-cake');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushRoute]
  );

  const handleLoginSuccess = (loggedInUser) => {
    const guestCart = readSavedCart(null);
    const savedUserCart = readSavedCart(loggedInUser);
    const mergedMap = new Map(savedUserCart.map((item) => [item.cartKey, { ...item }]));
    for (const gItem of guestCart) {
      if (!gItem?.cartKey) continue;
      if (mergedMap.has(gItem.cartKey)) {
        const cur = mergedMap.get(gItem.cartKey);
        mergedMap.set(gItem.cartKey, {
          ...cur,
          quantity: Math.min(cur.stock || 99, (cur.quantity || 1) + (gItem.quantity || 1)),
        });
      } else {
        mergedMap.set(gItem.cartKey, gItem);
      }
    }
    const mergedCart = Array.from(mergedMap.values());
    if (guestCart.length > 0) {
      try {
        localStorage.removeItem(getCartStorageKey(null));
      } catch (_) {}
    }

    cartOwnerRef.current = getCartStorageKey(loggedInUser);
    setUser(loggedInUser);
    localStorage.setItem('user', JSON.stringify(loggedInUser));
    setCart(mergedCart);
    setSelectedCartKeys(mergedCart.map((i) => i.cartKey).filter(Boolean));

    const targetPage = pendingAfterLogin || 'home';
    setPendingAfterLogin(null);

    if (targetPage === 'home') {
      setActivePage('home');
      setSelectedProduct(null);
      window.history.replaceState(
        { page: 'home', tag: 'all', search: '', product: null, appIndex: 0 },
        '',
        '/#/'
      );
      setShowGiantCake(true);
    } else {
      setActivePage(targetPage);
      window.history.replaceState(
        { page: targetPage, tag: 'all', search: '', product: null, appIndex: 1 },
        '',
        getHashForPage(targetPage)
      );
    }
  };

  const handleNavigateAdmin = useCallback(() => {
    pushRoute({ page: 'admin', tag: 'all', search: '', product: null });
    setActivePage('admin');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pushRoute]);

  const handleLogout = async () => {
    await signOut(auth).catch(() => {});
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    sessionStorage.removeItem(SELECTED_PRODUCT_STORAGE_KEY);
    seenNotifIdsRef.current.clear();
    setNotifications([]);
    setUnreadCount(0);
    const guestCart = readSavedCart(null);
    cartOwnerRef.current = getCartStorageKey(null);
    setCart(guestCart);
    setSelectedCartKeys(guestCart.map((i) => i.cartKey).filter(Boolean));
    setCheckoutCartKeys(null);
    setCartOpen(false);
    setDirectCheckoutItems(null);
    setPendingAfterLogin(null);
    setShowGiantCake(false);
    setActivePage('home');
    setSelectedProduct(null);
    window.history.replaceState(
      { page: 'home', tag: 'all', search: '', product: null, appIndex: 0 },
      '',
      '/#/'
    );
    setUser(null);
  };

  const handleNavigateMinigame = useCallback(() => {
    if (!user) {
      message.info('Vui lòng đăng nhập để tham gia Minigame nhận Voucher.');
      handleOpenAuth('login', 'minigame');
      return;
    }

    if (
      rollingActive ||
      assembleActive ||
      aiSearchTransitionActive ||
      homeTransitionActive ||
      minigameTransitionActive
    ) {
      return;
    }

    if (activePage === 'minigame') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setMinigameTransitionActive(true);
  }, [
    user,
    activePage,
    rollingActive,
    assembleActive,
    aiSearchTransitionActive,
    homeTransitionActive,
    minigameTransitionActive,
    handleOpenAuth,
  ]);

  const handleMinigameTransitionMidpoint = useCallback(() => {
    pushRoute({ page: 'minigame', tag: 'all', search: '', product: null });
    setActivePage('minigame');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pushRoute]);

  const handleMinigameTransitionComplete = useCallback(() => {
    setMinigameTransitionActive(false);
  }, []);

  const handleOpenProductDetail = useCallback(
    (product) => {
      if (!product) return;
      if (activePage !== 'product-detail') {
        setPreviousPage(activePage);
      }
      pushRoute({
        page: 'product-detail',
        tag: productInitialTag,
        search: appliedSearch,
        product,
      });
      setSelectedProduct(product);
      setActivePage('product-detail');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activePage, productInitialTag, appliedSearch, pushRoute]
  );

  const handleBack = useCallback(() => {
    const currentIndex = window.history.state?.appIndex ?? 0;
    if (currentIndex > 0) {
      window.history.back();
      return;
    }

    const fallbackPage = previousPage === 'home' ? 'home' : 'products';
    window.history.replaceState(
      {
        page: fallbackPage,
        tag: productInitialTag,
        search: appliedSearch,
        product: null,
        appIndex: 0,
      },
      '',
      getHashForPage(fallbackPage)
    );
    setActivePage(fallbackPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [previousPage, productInitialTag, appliedSearch]);

  const handleNavigateCustomCake = useCallback(() => {
    if (rollingActive || assembleActive) return;
    if (activePage === 'custom-cake') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setAssembleActive(true);
  }, [activePage, rollingActive, assembleActive]);

  const handleNavigateAiSearch = useCallback(() => {
    if (rollingActive || assembleActive || aiSearchTransitionActive) return;

    if (activePage === 'ai-search') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setAiSearchTransitionActive(true);
  }, [activePage, rollingActive, assembleActive, aiSearchTransitionActive]);

  const handleAiTransitionMidpoint = useCallback(() => {
    pushRoute({ page: 'ai-search', tag: 'all', search: '', product: null });
    setActivePage('ai-search');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pushRoute]);

  const handleAiTransitionComplete = useCallback(() => {
    setAiSearchTransitionActive(false);
  }, []);

  const handleAssembleMidpoint = useCallback(() => {
    pushRoute({ page: 'custom-cake', tag: 'all', search: '', product: null });
    setActivePage('custom-cake');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pushRoute]);

  const handleAssembleComplete = useCallback(() => {
    setAssembleActive(false);
  }, []);

  // Mở Trang Thanh toán (từ Giỏ hàng hoặc từ luồng Mua ngay)
  const openCheckoutPage = useCallback(
    (directItems = null, fromCartKeys = null) => {
      setCartOpen(false);
      setDirectCheckoutItems(directItems);
      setCheckoutCartKeys(fromCartKeys);

      if (!user) {
        message.info('Vui lòng đăng nhập để tiến hành thanh toán đơn bánh.');
        handleOpenAuth('login', 'checkout');
        return;
      }

      if (activePage !== 'checkout') {
        setPreviousPage(activePage);
        pushRoute({ page: 'checkout', tag: 'all', search: '', product: null });
      }
      setActivePage('checkout');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user, activePage, pushRoute, handleOpenAuth]
  );

  // 1) Nhấn "Đặt bánh" trên thẻ sản phẩm -> Mở popup chọn số lượng (không thêm giỏ)
  const handleQuickOrderFromCard = useCallback((product) => {
    const maxStock = typeof product.stock === 'number' ? product.stock : 0;
    if (maxStock <= 0) {
      message.warning(`"${product.name}" hiện đã hết bánh!`);
      return;
    }
    setQuickOrderProduct(product);
    setQuickOrderQty(1);
  }, []);

  // Xác nhận số lượng trong popup -> chuyển thẳng sang Trang Thanh toán
  const handleConfirmQuickOrder = () => {
    if (!quickOrderProduct) return;
    const maxStock = typeof quickOrderProduct.stock === 'number' ? quickOrderProduct.stock : 1;
    const qty = Math.min(Math.max(1, quickOrderQty || 1), maxStock);
    const directItem = { ...quickOrderProduct, quantity: qty };
    setQuickOrderProduct(null);
    openCheckoutPage([directItem]);
  };

  // 2) Nhấn "Đặt bánh ngay" trong Trang Chi tiết -> Chuyển thẳng sang Thanh toán (không thêm giỏ)
  const handleBuyNowFromDetail = useCallback(
    (product, qty = 1) => {
      const maxStock = typeof product.stock === 'number' ? product.stock : 0;
      if (maxStock <= 0) {
        message.warning(`"${product.name}" hiện đã hết bánh!`);
        return;
      }
      const safeQty = Math.min(Math.max(1, qty || 1), maxStock);
      openCheckoutPage([{ ...product, quantity: safeQty }]);
    },
    [openCheckoutPage]
  );

  const triggerNavigateToProducts = useCallback(
    ({ tag = 'all', search } = {}) => {
      if (rollingActive || assembleActive) return;

      const nextSearch = typeof search === 'string' ? search.trim() : appliedSearch;

      if (activePage === 'products') {
        setProductInitialTag(tag);
        if (typeof search === 'string') setAppliedSearch(nextSearch);
        window.history.replaceState(
          {
            page: 'products',
            tag,
            search: nextSearch,
            product: null,
            appIndex: window.history.state?.appIndex ?? 0,
          },
          '',
          '/#/products'
        );
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      setPendingNav({ page: 'products', tag, search: nextSearch });
      setRollingActive(true);
    },
    [activePage, appliedSearch, rollingActive, assembleActive]
  );

  const handleNavigateAccount = useCallback(() => {
    if (!user) {
      message.info('Vui lòng đăng nhập để xem thông tin tài khoản.');
      handleOpenAuth('login', 'account');
      return;
    }
    if (activePage !== 'account') {
      pushRoute({ page: 'account', tag: 'all', search: '', product: null });
    }
    setActivePage('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [user, activePage, pushRoute, handleOpenAuth]);

  const handleRollMidpoint = useCallback(() => {
    if (!pendingNav) return;
    const nextTag = pendingNav.tag || 'all';
    const nextSearch = pendingNav.search || '';

    pushRoute({
      page: 'products',
      tag: nextTag,
      search: nextSearch,
      product: null,
    });

    setProductInitialTag(nextTag);
    setAppliedSearch(nextSearch);
    setActivePage('products');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pendingNav, pushRoute]);

  const handleRollComplete = useCallback(() => {
    setRollingActive(false);
    setPendingNav(null);
  }, []);

  const handleNavigateOrderTracking = useCallback(() => {
    if (!user) {
      message.info('Vui lòng đăng nhập để theo dõi đơn hàng.');
      handleOpenAuth('login', 'order-tracking');
      return;
    }
    if (activePage !== 'order-tracking') {
      pushRoute({ page: 'order-tracking', tag: 'all', search: '', product: null });
    }
    setActivePage('order-tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [user, activePage, pushRoute, handleOpenAuth]);

  const handleNavigateHome = useCallback(() => {
    if (rollingActive || assembleActive || aiSearchTransitionActive || homeTransitionActive) return;

    if (activePage === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setHomeTransitionActive(true);
  }, [
    activePage,
    rollingActive,
    assembleActive,
    aiSearchTransitionActive,
    homeTransitionActive,
  ]);

  const handleHomeTransitionMidpoint = useCallback(() => {
    pushRoute({ page: 'home', tag: 'all', search: '', product: null });
    setActivePage('home');
    setSearchInput('');
    setAppliedSearch('');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pushRoute]);

  const handleHomeTransitionComplete = useCallback(() => {
    setHomeTransitionActive(false);
  }, []);

  const handleSearchSubmit = (val) => {
    const q = (val || '').trim();
    setAppliedSearch(q);
    if (activePage !== 'products') {
      triggerNavigateToProducts({ tag: 'all', search: q });
    }
  };

  const handleAddToCart = (product, qty = 1) => {
    const isCustom = Boolean(product.isCustom);
    const maxStock = typeof product.stock === 'number' ? product.stock : 0;

    if (!isCustom) {
      if (maxStock <= 0) {
        message.warning(`"${product.name}" hiện đã hết bánh!`);
        return false;
      }

      const currentInCart = cart
        .filter((item) => !item.isCustom && item.id === product.id)
        .reduce((sum, item) => sum + item.quantity, 0);

      if (currentInCart + qty > maxStock) {
        message.warning(`"${product.name}" chỉ còn tối đa ${maxStock} bánh tại tiệm!`);
        return false;
      }
    }

    const itemKey = isCustom
      ? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      : `${product.id}-${product.name}`;

    setCart((prev) => {
      if (!isCustom) {
        const idx = prev.findIndex(
          (item) => !item.isCustom && item.id === product.id && item.name === product.name
        );
        if (idx > -1) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
          return next;
        }
      }
      return [...prev, { ...product, cartKey: itemKey, quantity: qty }];
    });

    // Tự động chọn sẵn sản phẩm vừa thêm vào giỏ
    setSelectedCartKeys((prev) => (prev.includes(itemKey) ? prev : [...prev, itemKey]));
    message.success(`Đã thêm "${product.name}" vào giỏ bánh!`);
    return true;
  };

  const handleRemoveCartItem = (cartKey) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
    setSelectedCartKeys((prev) => prev.filter((k) => k !== cartKey));
  };

  const handleToggleCartItem = (cartKey) => {
    setSelectedCartKeys((prev) =>
      prev.includes(cartKey) ? prev.filter((k) => k !== cartKey) : [...prev, cartKey]
    );
  };

  const handleToggleAllCart = (checked) => {
    setSelectedCartKeys(checked ? cart.map((item) => item.cartKey) : []);
  };

  // Nhấn vào sản phẩm bất kỳ trong giỏ -> đóng giỏ & chuyển sang trang chi tiết
  const handleClickCartItem = (item) => {
    setCartOpen(false);
    if (item.isCustom) {
      handleReorderCustomDesign({
        ...(item.customSpecs || {}),
        referenceImage: item.image,
      });
      return;
    }
    handleOpenProductDetail(item);
  };

  const handleOrderSuccess = (_, newNotification) => {
    if (checkoutCartKeys && checkoutCartKeys.length > 0) {
      // Chỉ xóa những sản phẩm đã chọn thanh toán khỏi giỏ, giữ lại sản phẩm chưa chọn
      const paidSet = new Set(checkoutCartKeys);
      setCart((prev) => prev.filter((item) => !paidSet.has(item.cartKey)));
      setSelectedCartKeys((prev) => prev.filter((k) => !paidSet.has(k)));
      setCheckoutCartKeys(null);
      setDirectCheckoutItems(null);
    } else if (directCheckoutItems) {
      setDirectCheckoutItems(null);
    } else {
      setCart([]);
      setSelectedCartKeys([]);
    }

    if (newNotification) {
      seenNotifIdsRef.current.add(newNotification.id);
      setNotifications((prev) => [newNotification, ...prev]);
      setUnreadCount((c) => c + 1);
      showNotificationPopup(newNotification);
    } else {
      fetchNotifications(true);
    }
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const selectedCartItems = cart.filter((item) => selectedCartKeys.includes(item.cartKey));
  const selectedCartQty = selectedCartItems.reduce((sum, item) => sum + item.quantity, 0);
  const totalSelectedPrice = selectedCartItems.reduce(
    (sum, item) => sum + (!item.isCustom && item.priceNumber ? item.priceNumber * item.quantity : 0),
    0
  );
  const allCartSelected = cart.length > 0 && selectedCartItems.length === cart.length;
  const someCartSelected = selectedCartItems.length > 0 && selectedCartItems.length < cart.length;

  const handleCheckoutSelectedCart = () => {
    if (selectedCartItems.length === 0) {
      message.warning('Vui lòng chọn ít nhất 1 sản phẩm trong giỏ để thanh toán.');
      return;
    }
    openCheckoutPage(
      selectedCartItems,
      selectedCartItems.map((item) => item.cartKey)
    );
  };

  // 0. Trình giả lập tách thành trang web riêng (#/simulator) — yêu cầu đăng nhập Quản trị viên
  if (activePage === 'simulator') {
    return (
      <ConfigProvider theme={APP_THEME}>
        {adminUser?.role === 'ADMIN' ? (
          <SimulatorPage
            onGoShop={handleGoHomeInstant}
            onGoAdmin={handleNavigateAdmin}
          />
        ) : (
          <AdminLoginPage
            onLoginSuccess={(loggedAdmin) => {
              setAdminUser(loggedAdmin);
              sessionStorage.setItem('admin_user', JSON.stringify(loggedAdmin));
            }}
            onBackShop={handleGoHomeInstant}
          />
        )}
      </ConfigProvider>
    );
  }

  // 1. Cổng Quản trị tách biệt hoàn toàn
  if (activePage === 'admin') {
    return (
      <ConfigProvider theme={APP_THEME}>
        {adminUser ? (
          <AdminPage
            user={adminUser}
            onBackToShop={handleBackFromAdmin}
            onLogout={handleAdminLogout}
            onViewProduct={(prod) => {
              if (!prod) return;
              try {
                localStorage.setItem(OPEN_PRODUCT_TAB_STORAGE_KEY, JSON.stringify(prod));
              } catch (_) {}
              const params = new URLSearchParams();
              if (prod.sourceUrl) params.set('url', prod.sourceUrl);
              if (prod.name) params.set('name', prod.name);
              params.set('scrollReviews', '1');
              window.open(`/#/product-detail?${params.toString()}`, '_blank');
            }}
          />
        ) : (
          <AdminLoginPage
            onLoginSuccess={(ad) => setAdminUser(ad)}
            onBackToShop={handleBackFromAdmin}
          />
        )}
      </ConfigProvider>
    );
  }

  // 2. Chỉ mở trang Đăng nhập / Đăng ký khi khách bấm nút hoặc vào trang cần tài khoản
  if (activePage === 'login' || (!user && PROTECTED_PAGES.includes(activePage))) {
    return (
      <ConfigProvider theme={APP_THEME}>
        <LoginPage
          initialMode={authMode}
          onLoginSuccess={handleLoginSuccess}
          onBackToShop={handleGoHomeInstant}
        />
      </ConfigProvider>
    );
  }

  const quickOrderMaxStock =
    typeof quickOrderProduct?.stock === 'number' ? Math.max(1, quickOrderProduct.stock) : 1;

  return (
    <ConfigProvider theme={APP_THEME}>
      {notifContextHolder}

      <div className="min-h-screen bg-[#FAF6F2] text-[#3F2722]">
        <Navbar
          activePage={activePage === 'product-detail' ? 'products' : activePage}
          isAboutOpen={aboutOpen}
          onNavigateHome={handleNavigateHome}
          onNavigateProducts={() => triggerNavigateToProducts({ tag: 'all' })}
          onNavigateCustomCake={handleNavigateCustomCake}
          onNavigateAdmin={handleNavigateAdmin}
          onNavigateAiSearch={handleNavigateAiSearch}
          onNavigateMinigame={handleNavigateMinigame}
          onNavigateAccount={handleNavigateAccount}
          onNavigateOrderTracking={handleNavigateOrderTracking}
          onNavigateSavedCustomCakes={handleNavigateSavedCustomCakes}
          onOpenAbout={() => setAboutOpen(true)}
          searchValue={searchInput}
          onSearchChange={(val) => {
            setSearchInput(val);
            if (!val) setAppliedSearch('');
          }}
          onSearchSubmit={handleSearchSubmit}
          totalCartItems={totalCartItems}
          onOpenCart={() => setCartOpen(true)}
          unreadNotifications={unreadCount}
          onOpenNotifications={() => setNotifOpen(true)}
          user={user}
          onOpenLogin={() => handleOpenAuth('login')}
          onOpenRegister={() => handleOpenAuth('register')}
          onLogout={handleLogout}
          onReplayGiantCake={() => setShowGiantCake(true)}
        />

        {activePage === 'home' && (
          <HomePage
            onSelectProduct={handleOpenProductDetail}
            onAddToCart={handleQuickOrderFromCard}
            onGoToProducts={(opts) => triggerNavigateToProducts(opts)}
            onGoToMinigame={handleNavigateMinigame}
            onGoToCustomCake={handleNavigateCustomCake}
          />
        )}

        {activePage === 'account' && user && (
          <AccountPage
            key={accountRefreshKey}
            user={user}
            onGoProducts={() => triggerNavigateToProducts({ tag: 'all' })}
            onGoCustomCake={handleNavigateCustomCake}
            onAcceptCustomQuote={openQuoteAcceptModal}
            onDeclineCustomQuote={async (orderId) => {
              try {
                const { data } = await customCakeApi.respondToQuote(orderId, 'DECLINE');
                message.success(data.message || 'Đã từ chối báo giá.');
                setAccountRefreshKey((k) => k + 1);
                fetchNotifications(false);
              } catch (err) {
                message.error(err.response?.data?.message || 'Không thể từ chối báo giá.');
              }
            }}
          />
        )}

        {activePage === 'order-tracking' && user && (
          <OrderTrackingPage
            key={accountRefreshKey}
            onGoProducts={() => triggerNavigateToProducts({ tag: 'all' })}
          />
        )}

        {activePage === 'saved-custom-cakes' && user && (
          <SavedCustomCakesPage
            onReorderCustom={handleReorderCustomDesign}
            onGoCustomCake={handleNavigateCustomCake}
          />
        )}

        {activePage === 'minigame' && user && (
          <MinigamePage
            key={minigameResetTick}
            onGoAccount={handleNavigateAccount}
            onBuyCake={handleQuickOrderFromCard}
            onSelectProduct={handleOpenProductDetail}
          />
        )}

        {activePage === 'products' && (
          <ProductListPage
            initialTag={productInitialTag}
            searchQuery={appliedSearch}
            onClearSearch={() => {
              setSearchInput('');
              setAppliedSearch('');
            }}
            onSelectProduct={handleOpenProductDetail}
            onAddToCart={handleQuickOrderFromCard}
          />
        )}

        {activePage === 'product-detail' && selectedProduct && (
          <ProductDetailPage
            product={selectedProduct}
            user={user}
            adminUser={adminUser}
            onBack={handleBack}
            onSelectProduct={handleOpenProductDetail}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNowFromDetail}
            onQuickOrder={handleQuickOrderFromCard}
          />
        )}

        {activePage === 'custom-cake' && (
          <CustomCakePage
            user={user}
            onAddToCart={handleAddToCart}
            onRequireLogin={() => {
              message.info('Vui lòng đăng nhập để gửi yêu cầu thiết kế bánh riêng.');
              handleOpenAuth('login', 'custom-cake');
            }}
            initialDesign={reorderCustomDesign}
            onClearInitialDesign={() => setReorderCustomDesign(null)}
          />
        )}

        {activePage === 'checkout' && user && (
          <CheckoutPage
            user={user}
            cart={directCheckoutItems || cart}
            onBack={handleBack}
            onOrderSuccess={handleOrderSuccess}
            onGoHome={handleNavigateHome}
          />
        )}

        {activePage === 'ai-search' && (
          <AiCakeSearchPage
            onSelectProduct={handleOpenProductDetail}
            onQuickOrder={handleQuickOrderFromCard}
            onGoCustomCake={handleNavigateCustomCake}
          />
        )}

        <footer className="border-t border-[#EFE1D3] bg-[#F7EEE4] py-8 text-center text-xs text-[#7D5E52]">
          <div className="font-serif text-lg font-bold text-[#4A2C2A]">LH Bakery</div>
          <p className="mt-1">Lắng nghe - Hoàn thiện • Bánh kem tươi mỗi ngày</p>
        </footer>

        {/* POPUP CHỌN SỐ LƯỢNG KHI NHẤN "ĐẶT BÁNH" TRÊN THẺ SẢN PHẨM */}
        <Modal
          open={Boolean(quickOrderProduct)}
          onCancel={() => setQuickOrderProduct(null)}
          footer={null}
          centered
          width={400}
          title={
            <span className="font-serif text-lg font-bold text-[#4A2C2A]">
              Chọn số lượng đặt bánh
            </span>
          }
        >
          {quickOrderProduct && (
            <div className="mt-3">
              <div className="flex items-center gap-3.5 rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1] p-3">
                <img
                  src={quickOrderProduct.image}
                  alt={quickOrderProduct.name}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 font-serif text-sm font-bold text-[#4A2C2A]">
                    {quickOrderProduct.name}
                  </div>
                  <div className="font-price mt-0.5 text-xl font-bold italic text-[#C53048]">
                    {quickOrderProduct.priceText}
                  </div>
                  <div className="text-[11px] text-[#2F7A4D]">
                    Còn {quickOrderMaxStock} bánh tại tiệm
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-[#F0E3D6] px-4 py-3">
                <span className="text-sm font-semibold text-[#4A2C2A]">Số lượng muốn đặt:</span>
                <InputNumber
                  min={1}
                  max={quickOrderMaxStock}
                  value={quickOrderQty}
                  onChange={(val) => setQuickOrderQty(val || 1)}
                  size="large"
                  style={{ width: 90 }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between px-1 text-sm">
                <span className="text-[#7A5B50]">Tạm tính:</span>
                <strong className="font-price text-2xl font-bold italic text-[#C53048]">
                  {((quickOrderProduct.priceNumber || 0) * (quickOrderQty || 1)).toLocaleString(
                    'vi-VN'
                  )}{' '}
                  ₫
                </strong>
              </div>

              <div className="mt-5 flex gap-2.5">
                <Button
                  size="large"
                  onClick={() => setQuickOrderProduct(null)}
                  className="!h-11 !flex-1 !rounded-full"
                >
                  Hủy
                </Button>
                <Button
                  type="primary"
                  size="large"
                  icon={<ThunderboltOutlined />}
                  onClick={handleConfirmQuickOrder}
                  className="!h-11 !flex-1 !rounded-full !font-semibold"
                >
                  Thanh toán ngay
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Ngăn kéo Thông báo */}
        <Drawer
          title={
            <div className="flex items-center justify-between pr-2">
              <span className="font-serif text-lg font-bold text-[#4A2C2A]">
                Thông báo ({unreadCount} mới)
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="cursor-pointer text-xs font-semibold text-[#C87D55] hover:underline"
                >
                  <CheckOutlined className="mr-1" />
                  Đọc tất cả
                </button>
              )}
            </div>
          }
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          width={390}
        >
          {notifications.length === 0 ? (
            <Empty description="Chưa có thông báo nào." />
          ) : (
            <div className="space-y-3">
              {notifications.map((item) => {
                const doneStatus = respondedNotifs[item.id];
                const isQuoteNotif = item.type === 'CUSTOM_QUOTE' && Boolean(item.orderId);

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (!item.isRead) handleMarkNotifRead(item.id);
                      setNotifOpen(false);
                      if (
                        [
                          'ADMIN_BANK_TRANSFER',
                          'ADMIN_NEW_COD',
                          'ADMIN_COD_VERIFY',
                          'ADMIN_CUSTOM_ORDER',
                        ].includes(item.type) &&
                        user?.role === 'ADMIN'
                      ) {
                        handleNavigateAdmin();
                      } else if (
                        ['PAYMENT_SUCCESS', 'ORDER_SHIPPING_UPDATE', 'ORDER'].includes(item.type)
                      ) {
                        handleNavigateOrderTracking();
                      } else {
                        handleNavigateAccount();
                      }
                    }}
                    className={`cursor-pointer rounded-2xl border p-3.5 transition hover:border-[#C87D55] ${
                      item.isRead
                        ? 'border-[#F0E3D6] bg-white'
                        : 'border-[#E6BFA0] bg-[#FFF7F0] shadow-2xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-serif text-sm font-bold text-[#4A2C2A]">
                        {item.title}
                      </div>
                      {!item.isRead && (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#C84357]" />
                      )}
                    </div>
                    <p className="mt-1 mb-1.5 text-xs leading-relaxed text-[#6E4D42]">
                      {item.message}
                    </p>

                    {isQuoteNotif && (
                      <div className="mt-2.5 mb-2 flex flex-wrap items-center gap-2">
                        {doneStatus ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              doneStatus === 'ACCEPT'
                                ? 'bg-[#E8F6EE] text-[#2F7A4D]'
                                : doneStatus === 'DECLINE'
                                  ? 'bg-[#FDECEF] text-[#C84357]'
                                  : 'bg-[#F5ECE4] text-[#7A5B50]'
                            }`}
                          >
                            {doneStatus === 'ACCEPT'
                              ? 'Đã đồng ý & duyệt đơn'
                              : doneStatus === 'DECLINE'
                                ? 'Đã từ chối báo giá'
                                : 'Báo giá đã được xử lý'}
                          </span>
                        ) : (
                          <>
                            <Button
                              type="primary"
                              size="small"
                              loading={respondingNotifId === item.id}
                              onClick={(e) => handleRespondQuoteFromNotif(e, item, 'ACCEPT')}
                              className="!rounded-full !text-xs !font-semibold"
                            >
                              Đồng ý & Duyệt đơn
                            </Button>
                            <Button
                              danger
                              size="small"
                              disabled={respondingNotifId === item.id}
                              onClick={(e) => handleRespondQuoteFromNotif(e, item, 'DECLINE')}
                              className="!rounded-full !text-xs"
                            >
                              Từ chối
                            </Button>
                          </>
                        )}
                      </div>
                    )}

                    <div className="text-[11px] text-[#9A7A6D]">
                      {new Date(item.createdAt).toLocaleString('vi-VN')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Drawer>

        {/* Ngăn kéo Giỏ bánh */}
        <Drawer
          title={
            <span className="font-serif text-lg font-bold text-[#4A2C2A]">
              Giỏ bánh của bạn ({totalCartItems})
            </span>
          }
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          width={420}
        >
          {cart.length === 0 ? (
            <Empty description="Giỏ bánh đang trống. Hãy chọn chiếc bánh bạn thích nhé!" />
          ) : (
            <div className="flex h-full flex-col justify-between">
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Thanh chọn tất cả */}
                <div className="mb-3 flex items-center justify-between rounded-xl border border-[#EFE1D3] bg-[#FFFBF6] px-3 py-2">
                  <Checkbox
                    indeterminate={someCartSelected}
                    checked={allCartSelected}
                    onChange={(e) => handleToggleAllCart(e.target.checked)}
                  >
                    <span className="text-xs font-semibold text-[#4A2C2A]">
                      Chọn tất cả ({selectedCartItems.length}/{cart.length} món)
                    </span>
                  </Checkbox>
                  <span className="text-[11px] text-[#8C6B5E]">Nhấn vào bánh để xem chi tiết</span>
                </div>

                {/* Danh sách sản phẩm trong giỏ */}
                <div className="space-y-3 overflow-y-auto pr-1">
                  {cart.map((item) => {
                    const isChecked = selectedCartKeys.includes(item.cartKey);
                    return (
                      <div
                        key={item.cartKey}
                        onClick={() => handleClickCartItem(item)}
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition hover:border-[#C87D55] ${
                          isChecked
                            ? 'border-[#DFB895] bg-[#FCF7F1]'
                            : 'border-[#EFE1D3] bg-white opacity-80'
                        }`}
                      >
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="pt-1"
                        >
                          <Checkbox
                            checked={isChecked}
                            onChange={() => handleToggleCartItem(item.cartKey)}
                          />
                        </div>

                        <img
                          src={item.image}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-14 w-14 shrink-0 rounded-xl object-cover"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="truncate font-serif text-sm font-bold text-[#4A2C2A] hover:text-[#C87D55]">
                            {item.name}
                          </div>

                          {item.isCustom && item.customSpecs && (
                            <div className="mt-0.5 space-y-0.5 text-[11px] text-[#7A5B50]">
                              <div>Màu: {item.customSpecs.color}</div>
                              <div className="truncate">Chữ: {item.customSpecs.inscription}</div>
                            </div>
                          )}

                          <div className="font-price mt-1 text-base font-bold italic text-[#C53048]">
                            {item.priceText} × {item.quantity}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCartItem(item.cartKey);
                          }}
                          className="cursor-pointer p-1.5 text-[#9A7A6D] hover:text-[#E0485C]"
                        >
                          <DeleteOutlined />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Phần tính tiền theo các sản phẩm đã chọn */}
              <div className="mt-4 border-t border-[#EFE1D3] pt-4">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-[#7A5B50]">
                    Tạm tính ({selectedCartQty} bánh đã chọn):
                  </span>
                  <strong className="font-price text-xl font-bold italic text-[#C53048]">
                    {totalSelectedPrice.toLocaleString('vi-VN')} ₫
                  </strong>
                </div>
                <Button
                  type="primary"
                  size="large"
                  block
                  disabled={selectedCartItems.length === 0}
                  className="!h-11 !rounded-full !font-semibold"
                  onClick={handleCheckoutSelectedCart}
                >
                  Tiến hành thanh toán ({selectedCartQty})
                </Button>
              </div>
            </div>
          )}
        </Drawer>

        {/* Hiệu ứng chuyển trang */}
        <CakeRollTransition
          active={rollingActive}
          onMidpoint={handleRollMidpoint}
          onComplete={handleRollComplete}
        />

        <CakeAssembleTransition
          active={assembleActive}
          onMidpoint={handleAssembleMidpoint}
          onComplete={handleAssembleComplete}
        />

        <AiSearchTransition
          active={aiSearchTransitionActive}
          onMidpoint={handleAiTransitionMidpoint}
          onComplete={handleAiTransitionComplete}
        />

        <HomeCakeTransition
          active={homeTransitionActive}
          onMidpoint={handleHomeTransitionMidpoint}
          onComplete={handleHomeTransitionComplete}
        />

        <MinigameCakeFallTransition
          active={minigameTransitionActive}
          onMidpoint={handleMinigameTransitionMidpoint}
          onComplete={handleMinigameTransitionComplete}
        />

        <AboutBakeryModal
          open={aboutOpen}
          onClose={() => setAboutOpen(false)}
        />

        {/* Modal chọn phương thức thanh toán & xác nhận địa chỉ khi đồng ý báo giá bánh Custom */}
        <Modal
          open={Boolean(quoteModalTarget)}
          onCancel={() => {
            if (!submittingQuoteAccept) setQuoteModalTarget(null);
          }}
          onOk={handleConfirmQuoteAccept}
          confirmLoading={submittingQuoteAccept}
          okText="Xác nhận & Đặt bánh"
          cancelText="Đóng"
          centered
          title={
            <span className="font-serif text-lg font-bold text-[#4A2C2A]">
              Xác Nhận Báo Giá &amp; Thanh Toán Bánh Custom
            </span>
          }
        >
          {quoteModalTarget && (() => {
            const shipFee = quoteArea === 'TPHCM' ? 30000 : 0;
            const codFee = quotePayMethod === 'COD' ? 15000 : 0;
            const basePrice = Math.max(0, Number(quoteModalTarget.price || 0));
            const discountAmt = Number(quoteModalTarget.discountAmount || 0);
            const finalTotal = basePrice > 0 ? Math.max(0, basePrice + shipFee + codFee - discountAmt) : 0;
            const qrUrl = `https://img.vietqr.io/image/TCB-7722227722-compact2.png?amount=${finalTotal}&addInfo=${encodeURIComponent(
              `LH BAKERY ${(user?.fullName || 'CUSTOM').toUpperCase()}`
            )}&accountName=${encodeURIComponent('HUYNH DUY LUAN')}`;

            return (
              <div className="space-y-3 pt-2 text-xs text-[#5C3D35]">
                <div className="rounded-xl bg-[#FCF7F1] p-3">
                  <div className="font-semibold text-[#4A2C2A]">{quoteModalTarget.title}</div>
                  {finalTotal > 0 && (
                    <div className="mt-1">
                      Tổng thanh toán dự kiến:{' '}
                      <strong className="font-price text-base italic text-[#C53048]">
                        {finalTotal.toLocaleString('vi-VN')} ₫
                      </strong>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Khu vực giao hàng</label>
                  <Select
                    value={quoteArea}
                    onChange={setQuoteArea}
                    className="w-full"
                    options={[
                      { value: 'THU_DAU_MOT', label: 'TP. Thủ Dầu Một (Miễn phí ship)' },
                      { value: 'THUAN_AN', label: 'TP. Thuận An (Miễn phí ship)' },
                      { value: 'TAN_UYEN', label: 'TP. Tân Uyên (Miễn phí ship)' },
                      { value: 'CU_CHI', label: 'Huyện Củ Chi (Miễn phí ship)' },
                      { value: 'TPHCM', label: 'TP. Hồ Chí Minh (+30.000 ₫)' },
                    ]}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Số điện thoại nhận hàng</label>
                  <Input
                    value={quotePhone}
                    onChange={(e) => setQuotePhone(e.target.value)}
                    placeholder="09xx xxx xxx"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Địa chỉ giao bánh</label>
                  <Input
                    value={quoteAddress}
                    onChange={(e) => setQuoteAddress(e.target.value)}
                    placeholder="Số nhà, đường, phường/xã..."
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Phương thức thanh toán</label>
                  <Radio.Group
                    value={quotePayMethod}
                    onChange={(e) => setQuotePayMethod(e.target.value)}
                    className="flex flex-col gap-2"
                  >
                    <Radio value="BANK_TRANSFER">Chuyển khoản Techcombank (VietQR)</Radio>
                    <Radio value="COD">Thanh toán khi nhận hàng — COD (+15.000 ₫)</Radio>
                  </Radio.Group>
                </div>

                {quotePayMethod === 'BANK_TRANSFER' && finalTotal > 0 && (
                  <div className="flex items-center gap-3 rounded-xl border border-[#EFE1D3] bg-[#FFFDF9] p-3">
                    <img
                      src={qrUrl}
                      alt="VietQR Techcombank"
                      className="h-24 w-24 shrink-0 rounded-lg border border-[#EFE1D3] object-contain"
                    />
                    <div className="space-y-1">
                      <div>Ngân hàng: <strong>Techcombank</strong></div>
                      <div>STK: <strong className="text-[#C53048]">7722227722</strong></div>
                      <div>Chủ TK: <strong>HUYNH DUY LUAN</strong></div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </Modal>

        {showGiantCake && (
          <GiantCakeGate onEnterHome={() => setShowGiantCake(false)} />
        )}

        <BakeryChatbot onSelectProduct={handleOpenProductDetail} />

        {/* Nút nhỏ góc trái (chỉ hiện ở dev hoặc khi đăng nhập Admin) để reset cooldown kiểm thử */}
        {user && activePage === 'minigame' && (import.meta.env.DEV || adminUser?.role === 'ADMIN') && (
          <button
            type="button"
            disabled={resettingMinigame}
            onClick={handleResetMinigameCooldown}
            title="Reset thời gian chờ Minigame"
            className="fixed bottom-2 left-2 z-40 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-[#DFC7B2]/70 bg-white/75 text-[#7D6056] opacity-40 backdrop-blur-xs transition hover:border-[#C87D55] hover:bg-white hover:text-[#C87D55] hover:opacity-100"
          >
            <ReloadOutlined spin={resettingMinigame} className="text-[10px]" />
          </button>
        )}
      </div>
    </ConfigProvider>
  );
}