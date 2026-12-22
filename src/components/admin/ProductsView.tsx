import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { Category, Product, formatRwf } from '../../types.ts';
import { apiRequest } from '../../lib/api.ts';
import { SafeImage } from '../SafeImage.tsx';

interface ProductsViewProps {
  onDataChanged: () => void;
}

interface ProductFormState {
  sku: string;
  name: string;
  description: string;
  price_rwf: string;
  category_id: string;
  sizes: string;
  colors: string;
  stock_qty: string;
  low_stock_threshold: string;
  image_url: string;
  is_trending: boolean;
  is_new_arrival: boolean;
  is_active: boolean;
}

const EMPTY_FORM: ProductFormState = {
  sku: '',
  name: '',
  description: '',
  price_rwf: '',
  category_id: '',
  sizes: 'XS, S, M, L, XL',
  colors: 'Obsidian Black',
  stock_qty: '10',
  low_stock_threshold: '5',
  image_url: '',
  is_trending: false,
  is_new_arrival: true,
  is_active: true,
};

export const ProductsView: React.FC<ProductsViewProps> = ({ onDataChanged }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryFilter) qs.set('categoryId', categoryFilter);
      const [prodRes, catRes] = await Promise.all([
        apiRequest<{ products: Product[] }>(`/api/admin/products?${qs.toString()}`),
        apiRequest<{ categories: Category[] }>('/api/admin/categories'),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
    } catch (err: any) {
      setError(err?.message || 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadData, 180);
    return () => clearTimeout(timer);
  }, [search, categoryFilter]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, category_id: categories[0] ? String(categories[0].id) : '' });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      description: p.description,
      price_rwf: String(p.price_rwf),
      category_id: p.category_id ? String(p.category_id) : '',
      sizes: p.sizes.join(', '),
      colors: p.colors.join(', '),
      stock_qty: String(p.stock_qty),
      low_stock_threshold: String(p.low_stock_threshold),
      image_url: p.image_url,
      is_trending: p.is_trending,
      is_new_arrival: p.is_new_arrival,
      is_active: p.is_active,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleImageUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest<{ url: string }>('/api/admin/uploads/product', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, image_url: res.url }));
    } catch (err: any) {
      setFormError(err?.message || 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddCategory = async () => {
    const clean = newCategoryName.trim();
    if (clean.length < 2) return;
    try {
      const res = await apiRequest<{ category: Category }>('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: clean }),
      });
      setCategories((prev) => [...prev, res.category]);
      setForm((prev) => ({ ...prev, category_id: String(res.category.id) }));
      setNewCategoryName('');
    } catch (err: any) {
      setFormError(err?.message || 'Could not add category.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        sku: form.sku.trim(),
        name: form.name.trim(),
        description: form.description.trim(),
        price_rwf: Number(form.price_rwf),
        category_id: form.category_id ? Number(form.category_id) : null,
        sizes: form.sizes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        colors: form.colors
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        stock_qty: Number(form.stock_qty),
        low_stock_threshold: Number(form.low_stock_threshold),
        image_url: form.image_url.trim(),
        is_trending: form.is_trending,
        is_new_arrival: form.is_new_arrival,
        is_active: form.is_active,
      };

      if (editing) {
        await apiRequest(`/api/admin/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setModalOpen(false);
      await loadData();
      onDataChanged();
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (product: Product, field: 'is_trending' | 'is_new_arrival') => {
    try {
      await apiRequest(`/api/admin/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ [field]: !product[field] }),
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, [field]: !p[field] } : p))
      );
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Could not update flag.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/admin/products/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadData();
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to delete product.');
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#8A8478] dark:text-[#8E8980] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or SKU..."
              className="w-full bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none pl-9 pr-3 py-2 text-sm rounded-md"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] px-3 py-2 text-sm rounded-md text-[#27241F] dark:text-[#FAF9F6]"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] text-[#FAF9F6] dark:text-[#0D0D0F] text-xs font-semibold px-4 py-2.5 rounded-md transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-[#B8933F] dark:text-[#0D0D0F]" />
          Add Product
        </button>
      </div>

      {error && (
        <div className="border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
          {error}
        </div>
      )}

      {/* Product Table */}
      <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E5E1D8] dark:border-[#26252B] bg-[#FAF9F6] dark:bg-[#17171B] text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">
                <th className="py-3 px-5">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4">Merchandising</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] dark:divide-[#26252B] text-sm">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 px-5" colSpan={6}>
                      <div className="h-8 bg-[#EFECE5] dark:bg-[#1B1B20] rounded" />
                    </td>
                  </tr>
                ))
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-sm text-[#6B6456] dark:text-[#A8A295]">
                    No products match your filter.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1A1F] transition-colors">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        <SafeImage
                          src={p.image_url}
                          alt={p.name}
                          className="w-10 h-12 object-cover rounded bg-[#ECE8E0] dark:bg-[#1B1B20] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6] truncate max-w-[260px]">{p.name}</p>
                          <p className="text-xs text-[#6B6456] dark:text-[#A8A295] font-mono">
                            {p.sku}
                            {p.sizes.length > 0 && ` · ${p.sizes.join(', ')}`}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4A463E] dark:text-[#C7C3BA] whitespace-nowrap">
                      {p.category_name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap">
                      {formatRwf(p.price_rwf)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span
                        className={
                          p.stock_qty === 0
                            ? 'text-[#991B1B] dark:text-[#F87171] font-semibold'
                            : p.stock_qty <= p.low_stock_threshold
                              ? 'text-[#9A5B0B] dark:text-[#FBBF24] font-semibold'
                              : 'text-[#141416] dark:text-[#FAF9F6]'
                        }
                      >
                        {p.stock_qty}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => handleQuickToggle(p, 'is_trending')}
                          className={`underline-offset-4 transition-colors whitespace-nowrap ${
                            p.is_trending
                              ? 'text-[#8A681C] dark:text-[#D4B56A] font-semibold underline'
                              : 'text-[#9C968A] dark:text-[#78746C] hover:text-[#141416] dark:hover:text-[#FAF9F6]'
                          }`}
                        >
                          {p.is_trending ? 'Trending' : 'Mark trending'}
                        </button>
                        <span className="text-[#D8D3C8] dark:text-[#3A3842]" aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => handleQuickToggle(p, 'is_new_arrival')}
                          className={`underline-offset-4 transition-colors whitespace-nowrap ${
                            p.is_new_arrival
                              ? 'text-[#0D0D0F] dark:text-[#FAF9F6] font-semibold underline'
                              : 'text-[#9C968A] dark:text-[#78746C] hover:text-[#141416] dark:hover:text-[#FAF9F6]'
                          }`}
                        >
                          {p.is_new_arrival ? 'New arrival' : 'Mark new'}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          aria-label={`Edit ${p.name}`}
                          className="p-2 text-[#4A463E] dark:text-[#C7C3BA] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] hover:bg-[#EFECE5] dark:hover:bg-[#26252B] rounded transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          aria-label={`Delete ${p.name}`}
                          className="p-2 text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1414] rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-[#FAF9F6] dark:bg-[#111115] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-lg max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E5E1D8] dark:border-[#26252B] flex items-center justify-between bg-white dark:bg-[#141418]">
              <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                {editing ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#6B6456] dark:text-[#A8A295] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-4 scrollbar-thin">
              {formError && (
                <div className="bg-[#FEF2F2] dark:bg-[#2A1414] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] px-3.5 py-2.5 text-xs rounded-md">
                  {formError}
                </div>
              )}

              {/* Image Upload */}
              <div className="flex items-center gap-4 pb-2 border-b border-[#E5E1D8] dark:border-[#26252B]">
                <SafeImage
                  src={form.image_url}
                  alt="Product preview"
                  fallbackLabel="No image"
                  className="w-20 h-24 object-cover rounded border border-[#E5E1D8] dark:border-[#2C2B33] shrink-0"
                />
                <div className="space-y-2 flex-1">
                  <label className="inline-flex items-center gap-2 bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] hover:border-[#0D0D0F] dark:hover:border-[#D4B56A] px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[#8A681C] dark:text-[#D4B56A]" />
                    <span>{uploading ? 'Uploading securely...' : 'Upload product image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleImageUpload(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                  </label>
                  <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">
                    JPG, PNG, or WEBP up to 5 MB. Files are validated and renamed on the server.
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Product name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-sm rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">SKU (auto if blank)</label>
                  <input
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="NJ-BLZ-009"
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-sm font-mono rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-sm rounded-md resize-none"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Price (RWF)</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.price_rwf}
                    onChange={(e) => setForm({ ...form, price_rwf: e.target.value })}
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-sm font-mono rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Stock quantity</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.stock_qty}
                    onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-sm font-mono rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Low-stock alert at</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.low_stock_threshold}
                    onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-sm font-mono rounded-md"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Category</label>
                  <select
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] px-3 py-2 text-sm rounded-md"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Create new category</label>
                  <div className="flex gap-2">
                    <input
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="e.g. Bridal"
                      className="flex-1 min-w-0 bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-sm rounded-md"
                    />
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      className="bg-[#EFECE5] dark:bg-[#26252B] hover:bg-[#E5E1D8] dark:hover:bg-[#33313A] text-[#0D0D0F] dark:text-[#FAF9F6] text-xs font-medium px-3 rounded-md"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Sizes (comma separated)</label>
                  <input
                    value={form.sizes}
                    onChange={(e) => setForm({ ...form, sizes: e.target.value })}
                    placeholder="XS, S, M, L, XL"
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-sm rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3B34] dark:text-[#C7C3BA] mb-1">Colours (comma separated)</label>
                  <input
                    value={form.colors}
                    onChange={(e) => setForm({ ...form, colors: e.target.value })}
                    placeholder="Obsidian Black, Ivory"
                    className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-sm rounded-md"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#27241F] dark:text-[#DCD8CF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_trending}
                    onChange={(e) => setForm({ ...form, is_trending: e.target.checked })}
                    className="accent-[#B8933F]"
                  />
                  Mark as trending
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#27241F] dark:text-[#DCD8CF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_new_arrival}
                    onChange={(e) => setForm({ ...form, is_new_arrival: e.target.checked })}
                    className="accent-[#B8933F]"
                  />
                  Mark as new arrival
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#27241F] dark:text-[#DCD8CF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="accent-[#B8933F]"
                  />
                  Visible on storefront
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E5E1D8] dark:border-[#26252B]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#4A463E] dark:text-[#C7C3BA] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="bg-[#B8933F] hover:bg-[#C9A44F] disabled:opacity-60 text-[#0D0D0F] font-semibold text-xs px-5 py-2.5 rounded-md transition-colors"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-lg max-w-sm w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Delete Product?</h4>
            <p className="text-sm text-[#524E46] dark:text-[#C7C3BA]">
              Remove <span className="font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">{deleteTarget.name}</span> from your catalog permanently?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-[#4A463E] dark:text-[#C7C3BA] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-semibold px-4 py-2 rounded-md"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
