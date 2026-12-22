import React, { useEffect, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { NewsletterSubscriber, formatShortDate } from '../../types.ts';
import { apiRequest, downloadProtectedCsv } from '../../lib/api.ts';
import { StatusText } from '../StatusText.tsx';

export const NewsletterView: React.FC = () => {
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadSubscribers = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<{ subscribers: NewsletterSubscriber[] }>(
        `/api/admin/newsletter${qs}`
      );
      setSubscribers(res.subscribers);
    } catch (err: any) {
      setError(err?.message || 'Unable to load subscribers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadSubscribers, 180);
    return () => clearTimeout(timer);
  }, [search]);

  const handleExport = async () => {
    setExporting(true);
    setError('');
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      await downloadProtectedCsv(
        `/api/admin/newsletter/export${qs}`,
        'njstore-subscribers.csv'
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to export subscribers.');
    } finally {
      setExporting(false);
    }
  };

  const handleRemove = async (sub: NewsletterSubscriber) => {
    try {
      await apiRequest(`/api/admin/newsletter/${sub.id}`, { method: 'DELETE' });
      setSubscribers((prev) => prev.filter((s) => s.id !== sub.id));
    } catch (err: any) {
      setError(err?.message || 'Unable to remove subscriber.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#8A8478] dark:text-[#8E8980] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subscriber email or name..."
            className="w-full bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none pl-9 pr-3 py-2 text-sm rounded-md"
          />
        </div>
        <button
          type="button"
          disabled={exporting || subscribers.length === 0}
          onClick={handleExport}
          className="inline-flex items-center justify-center gap-2 bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] disabled:opacity-50 text-[#FAF9F6] dark:text-[#0D0D0F] text-xs font-semibold px-4 py-2.5 rounded-md transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 text-[#B8933F] dark:text-[#0D0D0F]" />
          {exporting ? 'Exporting...' : 'Export CSV'}
        </button>
      </div>

      {error && (
        <div className="border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#E5E1D8] dark:border-[#26252B] bg-[#FAF9F6] dark:bg-[#17171B] text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">
                <th className="py-3 px-5">Email</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Subscribed</th>
                <th className="py-3 px-5 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] dark:divide-[#26252B] text-sm">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="py-4 px-5">
                      <div className="h-6 bg-[#EFECE5] dark:bg-[#1B1B20] rounded" />
                    </td>
                  </tr>
                ))
              ) : subscribers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-[#6B6456] dark:text-[#A8A295]">
                    No subscribers found.
                  </td>
                </tr>
              ) : (
                subscribers.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1A1F] transition-colors">
                    <td className="py-3 px-5 font-medium text-[#0D0D0F] dark:text-[#FAF9F6] text-xs">{s.email}</td>
                    <td className="py-3 px-4 text-xs text-[#4A463E] dark:text-[#C7C3BA]">{s.full_name || '—'}</td>
                    <td className="py-3 px-4 text-xs text-[#6B6456] dark:text-[#A8A295]">{s.source}</td>
                    <td className="py-3 px-4">
                      <StatusText status={s.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B6456] dark:text-[#A8A295] tabular-nums whitespace-nowrap">
                      {formatShortDate(s.subscribed_at)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemove(s)}
                        aria-label={`Remove ${s.email}`}
                        className="p-1.5 text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1414] rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
