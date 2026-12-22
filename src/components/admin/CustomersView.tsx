import React, { useEffect, useState } from 'react';
import { History, MessageCircle, Search, X } from 'lucide-react';
import { Customer, Order, formatRwf, formatShortDate, formatWhatsAppUrl } from '../../types.ts';
import { apiRequest } from '../../lib/api.ts';
import { StatusText } from '../StatusText.tsx';

export const CustomersView: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [history, setHistory] = useState<Order[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadCustomers = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<{ customers: Customer[] }>(`/api/admin/customers${qs}`);
      setCustomers(res.customers);
    } catch (err: any) {
      setError(err?.message || 'Unable to load customers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadCustomers, 180);
    return () => clearTimeout(timer);
  }, [search]);

  const openHistory = async (customer: Customer) => {
    setActiveCustomer(customer);
    setHistoryLoading(true);
    try {
      const res = await apiRequest<{ orders: Order[] }>(
        `/api/admin/customers/${customer.id}/orders`
      );
      setHistory(res.orders);
    } catch (err: any) {
      setError(err?.message || 'Unable to load customer order history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#8A8478] dark:text-[#8E8980] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name, email, phone, or city..."
          className="w-full bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none pl-9 pr-3 py-2 text-sm rounded-md"
        />
      </div>

      {error && (
        <div className="border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-[#E5E1D8] dark:border-[#26252B] bg-[#FAF9F6] dark:bg-[#17171B] text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">
                <th className="py-3 px-5">Customer</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4 text-right">Total orders</th>
                <th className="py-3 px-4 text-right">Lifetime spend</th>
                <th className="py-3 px-5 text-right">Order history</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] dark:divide-[#26252B] text-sm">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="py-4 px-5">
                      <div className="h-7 bg-[#EFECE5] dark:bg-[#1B1B20] rounded" />
                    </td>
                  </tr>
                ))
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-[#6B6456] dark:text-[#A8A295]">
                    No customers found.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1A1F] transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">{c.full_name}</p>
                      <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">{c.city}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4A463E] dark:text-[#C7C3BA]">{c.email}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#4A463E] dark:text-[#C7C3BA] whitespace-nowrap">
                      {c.phone}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6]">
                      {c.total_orders}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-medium tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap">
                      {formatRwf(c.total_spent_rwf)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => openHistory(c)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A681C] dark:text-[#D4B56A] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] whitespace-nowrap"
                      >
                        <History className="w-3.5 h-3.5" />
                        View history
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Order History Drawer */}
      {activeCustomer && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex justify-end"
          onClick={() => setActiveCustomer(null)}
        >
          <aside
            className="w-full max-w-lg bg-[#FAF9F6] dark:bg-[#111115] h-full flex flex-col border-l border-[#E5E1D8] dark:border-[#26252B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-white dark:bg-[#141418] border-b border-[#E5E1D8] dark:border-[#26252B] flex items-center justify-between">
              <div>
                <p className="text-xs text-[#8A681C] dark:text-[#D4B56A]">Customer profile</p>
                <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                  {activeCustomer.full_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveCustomer(null)}
                aria-label="Close history"
                className="p-1 text-[#6B6456] dark:text-[#A8A295] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
              <div className="space-y-1.5 pb-4 border-b border-[#E5E1D8] dark:border-[#26252B] text-xs text-[#4A463E] dark:text-[#C7C3BA]">
                <p>{activeCustomer.email}</p>
                <p className="font-mono">{activeCustomer.phone}</p>
                <p>{activeCustomer.address}, {activeCustomer.city}</p>
                <div className="flex items-center gap-4 pt-2 text-[#0D0D0F] dark:text-[#FAF9F6]">
                  <span className="font-mono tabular-nums">
                    {activeCustomer.total_orders} order{activeCustomer.total_orders === 1 ? '' : 's'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatRwf(activeCustomer.total_spent_rwf)}
                  </span>
                </div>
                {activeCustomer.phone && (
                  <a
                    href={formatWhatsAppUrl(
                      activeCustomer.phone,
                      `Hello ${activeCustomer.full_name}, thank you for shopping with NJ STORE.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 pt-2 text-xs font-medium text-[#166534] dark:text-[#86EFAC] hover:underline underline-offset-4"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Contact on WhatsApp
                  </a>
                )}
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Order History</h4>
                {historyLoading ? (
                  <div className="h-24 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded animate-pulse" />
                ) : history.length === 0 ? (
                  <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">No orders placed yet.</p>
                ) : (
                  <div className="space-y-3">
                    {history.map((o) => (
                      <div
                        key={o.id}
                        className="bg-white dark:bg-[#17171B] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-md p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                            {o.order_number}
                          </span>
                          <StatusText status={o.status} />
                        </div>
                        <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">
                          {formatShortDate(o.created_at)} · {o.payment_method}
                        </p>
                        {(o.items || []).length > 0 && (
                          <ul className="text-xs text-[#3F3B34] dark:text-[#DCD8CF] space-y-1 pt-1 border-t border-[#F0EDE6] dark:border-[#26252B]">
                            {(o.items || []).map((it) => (
                              <li key={it.id} className="flex justify-between gap-2">
                                <span className="truncate">
                                  {it.quantity}× {it.product_name}
                                </span>
                                <span className="font-mono tabular-nums whitespace-nowrap">
                                  {formatRwf(it.subtotal_rwf)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="flex justify-between pt-2 border-t border-[#E5E1D8] dark:border-[#26252B] text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                          <span>Total</span>
                          <span className="font-mono tabular-nums">{formatRwf(o.total_rwf)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
