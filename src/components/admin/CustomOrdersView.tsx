import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import {
  CUSTOM_ORDER_STATUS_LIST,
  CustomOrder,
  CustomOrderStatus,
  formatRwf,
  formatShortDate,
  formatWhatsAppUrl,
} from '../../types.ts';
import { apiRequest } from '../../lib/api.ts';
import { SafeImage } from '../SafeImage.tsx';
import { StatusText } from '../StatusText.tsx';

interface CustomOrdersViewProps {
  onDataChanged: () => void;
}

export const CustomOrdersView: React.FC<CustomOrdersViewProps> = ({ onDataChanged }) => {
  const [requests, setRequests] = useState<CustomOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const loadRequests = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiRequest<{ customOrders: CustomOrder[] }>(
        `/api/admin/custom-orders${qs}`
      );
      setRequests(res.customOrders);
      const map: Record<number, string> = {};
      for (const r of res.customOrders) map[r.id] = r.admin_notes || '';
      setNotesDraft(map);
    } catch (err: any) {
      setError(err?.message || 'Unable to load custom clothing requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [statusFilter]);

  const updateRequest = async (
    id: number,
    payload: { status?: CustomOrderStatus; admin_notes?: string }
  ) => {
    setSavingId(id);
    setError('');
    try {
      const res = await apiRequest<{ customOrder: CustomOrder }>(
        `/api/admin/custom-orders/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      setRequests((prev) => prev.map((r) => (r.id === id ? res.customOrder : r)));
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to update request.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F1EC] dark:bg-[#17171B] rounded-lg w-fit max-w-full">
        {['All', ...CUSTOM_ORDER_STATUS_LIST].map((st) => (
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

      {error && (
        <div className="border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 animate-pulse">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-64 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-lg" />
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-12 text-center text-sm text-[#6B6456] dark:text-[#A8A295]">
          No custom clothing requests match this status.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {requests.map((req) => {
            const measurementEntries = Object.entries(req.measurements || {});
            const waUrl = formatWhatsAppUrl(
              req.phone,
              `Hello ${req.customer_name}, thank you for your NJ STORE custom request ${req.request_number} (${req.garment_type}).`
            );
            return (
              <article
                key={req.id}
                className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden flex flex-col sm:flex-row"
              >
                <div className="sm:w-44 h-56 sm:h-auto shrink-0 bg-[#ECE8E0] dark:bg-[#1B1B20]">
                  <SafeImage
                    src={req.inspiration_image_url}
                    alt={`${req.garment_type} inspiration`}
                    fallbackLabel="No photo"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 p-5 flex flex-col gap-3 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-[#6B6456] dark:text-[#A8A295] font-mono">
                        {req.request_number} · {formatShortDate(req.created_at)}
                      </p>
                      <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] truncate">
                        {req.garment_type}
                      </h3>
                    </div>
                    <StatusText status={req.status} />
                  </div>

                  <div className="text-xs text-[#4A463E] dark:text-[#C7C3BA] space-y-0.5">
                    <p className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">
                      {req.customer_name} · <span className="font-normal text-[#6B6456] dark:text-[#A8A295]">{req.email}</span>
                    </p>
                    <p className="font-mono text-[#6B6456] dark:text-[#A8A295]">
                      {req.phone}
                      {req.budget_rwf > 0 && ` · Budget ${formatRwf(req.budget_rwf)}`}
                      {req.preferred_date && ` · Target ${req.preferred_date}`}
                    </p>
                  </div>

                  <p className="text-xs text-[#3F3B34] dark:text-[#DCD8CF] leading-relaxed">{req.description}</p>

                  {measurementEntries.length > 0 && (
                    <div className="text-xs text-[#524E46] dark:text-[#C7C3BA] bg-[#FAF9F6] dark:bg-[#1B1B20] border border-[#EFECE5] dark:border-[#2C2B33] rounded px-3 py-2">
                      <span className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">Measurements: </span>
                      {measurementEntries.map(([k, v], i) => (
                        <span key={k}>
                          {i > 0 && ' · '}
                          <span className="capitalize">{k}</span>: <span className="font-mono">{v}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <input
                      value={notesDraft[req.id] ?? ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      onBlur={() => {
                        if ((notesDraft[req.id] ?? '') !== (req.admin_notes || '')) {
                          updateRequest(req.id, { admin_notes: notesDraft[req.id] ?? '' });
                        }
                      }}
                      placeholder="Atelier notes (fitting date, deposit, fabric swatch...)"
                      className="w-full bg-[#FAF9F6] dark:bg-[#17171B] border border-[#E5E1D8] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-1.5 text-xs rounded-md"
                    />
                  </div>

                  <div className="mt-auto pt-3 border-t border-[#EFECE5] dark:border-[#26252B] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {req.status === 'Pending' && (
                        <>
                          <button
                            type="button"
                            disabled={savingId === req.id}
                            onClick={() => updateRequest(req.id, { status: 'Accepted' })}
                            className="bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] text-[#FAF9F6] dark:text-[#0D0D0F] text-xs font-semibold px-3 py-1.5 rounded-md"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={savingId === req.id}
                            onClick={() => updateRequest(req.id, { status: 'Rejected' })}
                            className="border border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] text-xs font-medium px-3 py-1.5 rounded-md"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <select
                        value={req.status}
                        disabled={savingId === req.id}
                        aria-label={`Update status for ${req.request_number}`}
                        onChange={(e) =>
                          updateRequest(req.id, { status: e.target.value as CustomOrderStatus })
                        }
                        className="bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] text-xs px-2.5 py-1.5 rounded-md"
                      >
                        {CUSTOM_ORDER_STATUS_LIST.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534] dark:text-[#86EFAC] hover:underline underline-offset-4 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
