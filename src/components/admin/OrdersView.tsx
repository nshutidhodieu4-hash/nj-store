import React, { useEffect, useState } from 'react';
import { Check, Eye, MessageCircle, Search, Smartphone, X } from 'lucide-react';
import {
  ORDER_STATUS_LIST,
  PAYMENT_STATUS_LIST,
  Order,
  OrderStatus,
  PaymentStatus,
  formatRwf,
  formatShortDate,
  formatWhatsAppUrl,
} from '../../types.ts';
import { apiRequest } from '../../lib/api.ts';
import { StatusText } from '../StatusText.tsx';

interface OrdersViewProps {
  initialStatus?: string;
  onDataChanged: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({ initialStatus = 'All', onDataChanged }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus || 'All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  useEffect(() => {
    if (initialStatus) setStatusFilter(initialStatus);
  }, [initialStatus]);

  const loadOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter && statusFilter !== 'All') qs.set('status', statusFilter);
      const res = await apiRequest<{ orders: Order[] }>(`/api/admin/orders?${qs.toString()}`);
      setOrders(res.orders);
    } catch (err: any) {
      setError(err?.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadOrders, 180);
    return () => clearTimeout(timer);
  }, [search, statusFilter]);

  const openOrderDetail = async (orderId: number) => {
    try {
      const res = await apiRequest<{ order: Order }>(`/api/admin/orders/${orderId}`);
      setSelectedOrder(res.order);
    } catch (err: any) {
      setError(err?.message || 'Unable to load order details.');
    }
  };

  const handleStatusChange = async (orderId: number, status: OrderStatus) => {
    setUpdatingId(orderId);
    setError('');
    try {
      const res = await apiRequest<{ order: Order }>(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder({ ...selectedOrder, status: res.order.status });
      }
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to update order status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePaymentUpdate = async (
    orderId: number,
    paymentStatus: PaymentStatus,
    confirmOrder = false
  ) => {
    setUpdatingId(orderId);
    setError('');
    try {
      const res = await apiRequest<{ order: Order }>(`/api/admin/orders/${orderId}/payment`, {
        method: 'PATCH',
        body: JSON.stringify({ payment_status: paymentStatus, confirm_order: confirmOrder }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder({
          ...selectedOrder,
          status: res.order.status,
          payment_status: res.order.payment_status,
          payment_verified_at: res.order.payment_verified_at,
        });
      }
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to update payment status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search + Status Filter Tabs */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#8A8478] dark:text-[#8E8980] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order number, customer name, email, or phone..."
            className="w-full bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none pl-9 pr-3 py-2 text-sm rounded-md"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F1EC] dark:bg-[#17171B] rounded-lg w-fit max-w-full">
          {['All', ...ORDER_STATUS_LIST].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#0D0D0F] dark:bg-[#B8933F] text-[#FAF9F6] dark:text-[#0D0D0F]'
                  : 'text-[#524E46] dark:text-[#ABA69C] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
          {error}
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="border-b border-[#E5E1D8] dark:border-[#26252B] bg-[#FAF9F6] dark:bg-[#17171B] text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">
                <th className="py-3 px-5">Order</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] dark:divide-[#26252B] text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td colSpan={7} className="py-4 px-5">
                      <div className="h-7 bg-[#EFECE5] dark:bg-[#1B1B20] rounded" />
                    </td>
                  </tr>
                ))
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-sm text-[#6B6456] dark:text-[#A8A295]">
                    No orders match your current search or status filter.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1A1F] transition-colors">
                    <td className="py-3 px-5 font-mono text-xs font-medium text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap">
                      {order.order_number}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">{order.customer_name}</p>
                      <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">{order.customer_phone}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B6456] dark:text-[#A8A295] tabular-nums whitespace-nowrap">
                      {formatShortDate(order.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={order.payment_status || 'Unpaid'} />
                      <p className="text-[11px] text-[#6B6456] dark:text-[#A8A295] truncate max-w-[160px]">
                        {order.momo_reference
                          ? `Ref: ${order.momo_reference}`
                          : order.payment_method}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={order.status}
                        disabled={updatingId === order.id}
                        aria-label={`Update status for order ${order.order_number}`}
                        onChange={(e) =>
                          handleStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className="bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] text-xs px-2.5 py-1.5 rounded-md text-[#141416] dark:text-[#FAF9F6]"
                      >
                        {ORDER_STATUS_LIST.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-medium tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap">
                      {formatRwf(order.total_rwf)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => openOrderDetail(order.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A681C] dark:text-[#D4B56A] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex justify-end"
          onClick={() => setSelectedOrder(null)}
        >
          <aside
            className="w-full max-w-lg bg-[#FAF9F6] dark:bg-[#111115] h-full flex flex-col border-l border-[#E5E1D8] dark:border-[#26252B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-white dark:bg-[#141418] border-b border-[#E5E1D8] dark:border-[#26252B] flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-[#6B6456] dark:text-[#A8A295]">{selectedOrder.order_number}</p>
                <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Order Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-[#6B6456] dark:text-[#A8A295] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]"
                aria-label="Close order details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E5E1D8] dark:border-[#26252B]">
                <div>
                  <p className="text-xs text-[#6B6456] dark:text-[#A8A295] mb-1">Current status</p>
                  <StatusText status={selectedOrder.status} />
                </div>
                <select
                  value={selectedOrder.status}
                  onChange={(e) =>
                    handleStatusChange(selectedOrder.id, e.target.value as OrderStatus)
                  }
                  className="bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] text-xs px-3 py-2 rounded-md"
                >
                  {ORDER_STATUS_LIST.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white dark:bg-[#17171B] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                    <Smartphone className="w-3.5 h-3.5 text-[#B8933F]" />
                    Payment Verification
                  </span>
                  <StatusText status={selectedOrder.payment_status || 'Unpaid'} />
                </div>
                <div className="text-xs text-[#4A463E] dark:text-[#C7C3BA] space-y-1">
                  <p>Method: {selectedOrder.payment_method}</p>
                  {selectedOrder.momo_payer_phone && (
                    <p>
                      Sender MoMo: <span className="font-mono text-[#0D0D0F] dark:text-[#FAF9F6]">{selectedOrder.momo_payer_phone}</span>
                    </p>
                  )}
                  {selectedOrder.momo_reference && (
                    <p>
                      Transaction ID: <span className="font-mono font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">{selectedOrder.momo_reference}</span>
                    </p>
                  )}
                  {selectedOrder.payment_verified_at && (
                    <p className="text-[#6B6456] dark:text-[#A8A295]">
                      Verified: {formatShortDate(selectedOrder.payment_verified_at)}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EFECE5] dark:border-[#26252B]">
                  {selectedOrder.payment_status !== 'Paid' && (
                    <button
                      type="button"
                      disabled={updatingId === selectedOrder.id}
                      onClick={() => handlePaymentUpdate(selectedOrder.id, 'Paid', true)}
                      className="inline-flex items-center gap-1.5 bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] disabled:opacity-50 text-[#FAF9F6] dark:text-[#0D0D0F] text-xs font-semibold px-3 py-1.5 rounded-md transition-colors"
                    >
                      <Check className="w-3.5 h-3.5 text-[#B8933F] dark:text-[#0D0D0F]" />
                      Verify Paid &amp; Confirm
                    </button>
                  )}
                  <select
                    value={selectedOrder.payment_status || 'Unpaid'}
                    disabled={updatingId === selectedOrder.id}
                    aria-label="Update payment status"
                    onChange={(e) =>
                      handlePaymentUpdate(selectedOrder.id, e.target.value as PaymentStatus)
                    }
                    className="bg-white dark:bg-[#0D0D0F] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] text-xs px-2.5 py-1.5 rounded-md"
                  >
                    {PAYMENT_STATUS_LIST.map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2 pb-4 border-b border-[#E5E1D8] dark:border-[#26252B]">
                <h4 className="text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Customer Information</h4>
                <p className="text-sm font-medium text-[#141416] dark:text-[#FAF9F6]">{selectedOrder.customer_name}</p>
                <p className="text-xs text-[#524E46] dark:text-[#C7C3BA]">{selectedOrder.customer_email}</p>
                <p className="text-xs text-[#524E46] dark:text-[#C7C3BA]">{selectedOrder.customer_phone}</p>
                <p className="text-xs text-[#524E46] dark:text-[#C7C3BA] pt-1">
                  Delivery: {selectedOrder.shipping_address || 'Not provided'}
                </p>
                {selectedOrder.notes && (
                  <p className="text-xs text-[#6B6456] dark:text-[#A8A295] italic pt-1">Note: {selectedOrder.notes}</p>
                )}
                {selectedOrder.customer_phone && (
                  <a
                    href={formatWhatsAppUrl(
                      selectedOrder.customer_phone,
                      `Hello ${selectedOrder.customer_name}, regarding your NJ STORE order ${selectedOrder.order_number} (payment: ${selectedOrder.payment_status}, status: ${selectedOrder.status}).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium text-[#166534] dark:text-[#86EFAC] hover:underline underline-offset-4"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Message customer on WhatsApp
                  </a>
                )}
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Ordered Products</h4>
                <div className="divide-y divide-[#E5E1D8] dark:divide-[#26252B] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-md bg-white dark:bg-[#17171B]">
                  {(selectedOrder.items || []).map((item) => (
                    <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#FAF9F6] truncate">
                          {item.product_name}
                        </p>
                        <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">
                          {item.size} · {item.color} · Qty {item.quantity} × {formatRwf(item.unit_price_rwf)}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-medium tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap">
                        {formatRwf(item.subtotal_rwf)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-white dark:bg-[#141418] border-t border-[#E5E1D8] dark:border-[#26252B] flex items-center justify-between">
              <span className="text-sm text-[#524E46] dark:text-[#C7C3BA]">Order total</span>
              <span className="font-mono text-lg font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6]">
                {formatRwf(selectedOrder.total_rwf)}
              </span>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
