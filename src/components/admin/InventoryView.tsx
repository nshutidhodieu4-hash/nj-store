import React, { useEffect, useState } from 'react';
import { Product, formatRwf } from '../../types.ts';
import { apiRequest } from '../../lib/api.ts';
import { SafeImage } from '../SafeImage.tsx';
import { StatusText } from '../StatusText.tsx';

interface InventoryViewProps {
  initialFilter?: string;
  onDataChanged: () => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  initialFilter = 'all',
  onDataChanged,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    outOfStock: 0,
    lowStock: 0,
    totalUnits: 0,
    inventoryValueRwf: 0,
  });
  const [filter, setFilter] = useState(initialFilter || 'all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [savedNotice, setSavedNotice] = useState<number | null>(null);

  useEffect(() => {
    if (initialFilter) setFilter(initialFilter);
  }, [initialFilter]);

  const loadInventory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ products: Product[]; summary: typeof summary }>(
        `/api/admin/inventory?filter=${encodeURIComponent(filter)}`
      );
      setProducts(res.products);
      setSummary(res.summary);
      const nextDrafts: Record<number, string> = {};
      for (const p of res.products) {
        nextDrafts[p.id] = String(p.stock_qty);
      }
      setDrafts(nextDrafts);
    } catch (err: any) {
      setError(err?.message || 'Unable to load inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, [filter]);

  const saveStock = async (product: Product) => {
    const qty = Math.max(0, Math.floor(Number(drafts[product.id] ?? product.stock_qty)));
    setError('');
    try {
      await apiRequest(`/api/admin/products/${product.id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stock_qty: qty }),
      });
      setSavedNotice(product.id);
      setTimeout(() => setSavedNotice(null), 1800);
      await loadInventory();
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to update stock.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-4">
          <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Total units in stock</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] mt-1">
            {summary.totalUnits}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-4">
          <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Stock valuation</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] mt-1">
            {formatRwf(summary.inventoryValueRwf)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-4">
          <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Low-stock alerts</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#9A5B0B] dark:text-[#FBBF24] mt-1">
            {summary.lowStock}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-4">
          <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Out of stock</p>
          <p className="font-mono text-xl font-semibold tabular-nums text-[#991B1B] dark:text-[#F87171] mt-1">
            {summary.outOfStock}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F1EC] dark:bg-[#17171B] rounded-lg w-fit">
        {[
          { id: 'all', label: `All (${summary.total})` },
          { id: 'low', label: `Low stock (${summary.lowStock})` },
          { id: 'out', label: `Out of stock (${summary.outOfStock})` },
          { id: 'healthy', label: 'In stock' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === t.id
                ? 'bg-[#0D0D0F] dark:bg-[#B8933F] text-[#FAF9F6] dark:text-[#0D0D0F]'
                : 'text-[#524E46] dark:text-[#ABA69C] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
          {error}
        </div>
      )}

      {/* Stock Table */}
      <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[#E5E1D8] dark:border-[#26252B] bg-[#FAF9F6] dark:bg-[#17171B] text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">
                <th className="py-3 px-5">Product</th>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Alert threshold</th>
                <th className="py-3 px-5 text-right">Stock quantity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] dark:divide-[#26252B] text-sm">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={5} className="py-4 px-5">
                      <div className="h-7 bg-[#EFECE5] dark:bg-[#1B1B20] rounded" />
                    </td>
                  </tr>
                ))
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-[#6B6456] dark:text-[#A8A295]">
                    No products in this stock tier.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const statusLabel =
                    p.stock_qty === 0
                      ? 'Out of stock'
                      : p.stock_qty <= p.low_stock_threshold
                        ? 'Low stock'
                        : 'In stock';
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1A1F] transition-colors">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          <SafeImage
                            src={p.image_url}
                            alt={p.name}
                            className="w-9 h-11 object-cover rounded bg-[#ECE8E0] dark:bg-[#1B1B20] shrink-0"
                          />
                          <div>
                            <p className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">{p.name}</p>
                            <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">{p.category_name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#524E46] dark:text-[#C7C3BA]">{p.sku}</td>
                      <td className="py-3 px-4">
                        <StatusText status={statusLabel} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#6B6456] dark:text-[#A8A295]">
                        ≤ {p.low_stock_threshold}
                      </td>
                      <td className="py-3 px-5">
                        <div className="flex items-center justify-end gap-2">
                          <input
                            type="number"
                            min={0}
                            aria-label={`Stock quantity for ${p.name}`}
                            value={drafts[p.id] ?? String(p.stock_qty)}
                            onChange={(e) =>
                              setDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="w-20 text-right font-mono text-xs bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-2.5 py-1.5 rounded-md tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => saveStock(p)}
                            className="bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] text-[#FAF9F6] dark:text-[#0D0D0F] text-xs font-semibold px-3 py-1.5 rounded-md transition-colors whitespace-nowrap"
                          >
                            {savedNotice === p.id ? 'Saved' : 'Update'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
