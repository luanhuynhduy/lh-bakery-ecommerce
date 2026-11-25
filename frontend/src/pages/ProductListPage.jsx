import { useEffect, useState, useCallback } from 'react';
import { Pagination, Select, Switch, Spin, Empty, message } from 'antd';
import { FireOutlined, TagOutlined, StarOutlined } from '@ant-design/icons';
import { productApi } from '../api/productApi';
import CakeShapedCard from '../components/product/CakeShapedCard';

const TAG_FILTERS = [
  { key: 'all', label: 'Tất cả nhãn' },
  { key: 'hot', label: 'Đang Hot', icon: <FireOutlined /> },
  { key: 'sale', label: 'Khuyến mãi', icon: <TagOutlined /> },
  { key: 'new', label: 'Bánh mới', icon: <StarOutlined /> },
];

export default function ProductListPage({
  initialTag = 'all',
  searchQuery = '',
  onClearSearch,
  onSelectProduct,
  onAddToCart,
}) {
  const [categories, setCategories] = useState([{ key: 'all', label: 'Tất cả bánh' }]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [activeTag, setActiveTag] = useState(initialTag);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState('default');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [totalProducts, setTotalProducts] = useState(0);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveTag(initialTag || 'all');
    setPage(1);
  }, [initialTag]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery]);

  useEffect(() => {
    productApi
      .getCategories()
      .then((res) => {
        if (res.data.categories?.length) setCategories(res.data.categories);
      })
      .catch(() => {});
  }, []);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await productApi.getProducts({
        category: activeCategory,
        page,
        limit: pageSize,
        search: searchQuery,
        tag: activeTag,
        inStockOnly: inStockOnly ? 'true' : 'false',
        sort,
      });

      setProducts(data.products || []);
      setTotalProducts(data.totalProducts || 0);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách sản phẩm.');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, page, pageSize, searchQuery, activeTag, inStockOnly, sort]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const handlePageChange = (nextPage, nextSize) => {
    setPage(nextPage);
    if (nextSize && nextSize !== pageSize) {
      setPageSize(nextSize);
      setPage(1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-8">
      {/* Tiêu đề trang sản phẩm */}
      <div className="rounded-3xl border border-[#EFE1D3] bg-gradient-to-r from-[#FFF9F2] via-[#FCEEF1] to-[#F9E7D7] px-6 py-6">
        <span className="text-xs font-semibold tracking-widest text-[#C84357] uppercase">
          Thực đơn đầy đủ • LH Bakery
        </span>
        <h1 className="mt-1 font-serif text-3xl font-bold text-[#4A2C2A]">
          Tất cả sản phẩm bánh kem
        </h1>
        <p className="mt-1 text-sm text-[#7A5B50]">
          Tìm thấy <strong className="text-[#4A2C2A]">{totalProducts}</strong> chiếc bánh phù hợp
          {searchQuery && (
            <>
              {' '}cho từ khóa <strong className="text-[#C84357]">"{searchQuery}"</strong>
              <button
                type="button"
                onClick={onClearSearch}
                className="ml-2 cursor-pointer text-xs font-semibold text-[#C87D55] underline"
              >
                Xóa tìm kiếm
              </button>
            </>
          )}
        </p>
      </div>

      {/* Bộ lọc danh mục */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {categories.map((cat) => {
          const isActive = activeCategory === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => {
                setActiveCategory(cat.key);
                setPage(1);
              }}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition sm:text-sm ${
                isActive
                  ? 'bg-[#C87D55] text-white shadow-sm'
                  : 'border border-[#E7D4C3] bg-white text-[#5D3D35] hover:border-[#C87D55] hover:text-[#C87D55]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Thanh lọc nhãn + Còn hàng + Sắp xếp */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFE1D3] bg-white/85 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {TAG_FILTERS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveTag(t.key);
                setPage(1);
              }}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                activeTag === t.key
                  ? 'bg-[#4A2C2A] text-[#FFF7EE]'
                  : 'bg-[#F8EFE6] text-[#6E4D42] hover:bg-[#EFE0D2]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#5D3D35]">
            <Switch
              size="small"
              checked={inStockOnly}
              onChange={(checked) => {
                setInStockOnly(checked);
                setPage(1);
              }}
            />
            Chỉ hiện bánh còn hàng
          </label>

          <Select
            size="middle"
            value={sort}
            onChange={(val) => {
              setSort(val);
              setPage(1);
            }}
            style={{ width: 175 }}
            options={[
              { value: 'default', label: 'Sắp xếp: Mặc định' },
              { value: 'price_asc', label: 'Giá: Thấp đến cao' },
              { value: 'price_desc', label: 'Giá: Cao đến thấp' },
            ]}
          />
        </div>
      </div>

      {/* Lưới sản phẩm hình chiếc bánh kem */}
      <div className="mt-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <Spin size="large" />
            <p className="mt-4 font-serif text-base text-[#7A5B50]">
              Đang bày bánh tươi lên kệ LH Bakery...
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-3xl border border-[#EFE1D3] bg-white/80 py-16">
            <Empty description="Không tìm thấy chiếc bánh nào khớp với bộ lọc hiện tại." />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <CakeShapedCard
                  key={product.id}
                  product={product}
                  onViewDetail={onSelectProduct}
                  onAddToCart={(p) => onAddToCart(p, 1)}
                />
              ))}
            </div>

            {/* Phân trang */}
            <div className="mt-12 flex flex-col items-center justify-center rounded-2xl border border-[#EFE1D3] bg-white/90 px-4 py-5 shadow-2xs">
              <Pagination
                current={page}
                pageSize={pageSize}
                total={totalProducts}
                onChange={handlePageChange}
                showSizeChanger
                pageSizeOptions={['12', '16', '24', '36']}
                showQuickJumper
                showTotal={(total, range) =>
                  `Hiển thị bánh ${range[0]}–${range[1]} / tổng ${total} mẫu`
                }
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}