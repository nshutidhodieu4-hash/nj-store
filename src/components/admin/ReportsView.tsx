import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download } from 'lucide-react';
import { ReportData, formatRwf } from '../../types.ts';
import { apiRequest, downloadProtectedCsv } from '../../lib/api.ts';
import { useTheme } from '../../hooks/useTheme.ts';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'annual';

export const ReportsView: React.FC = () => {
  const { isDark } = useTheme();
  const gridStroke = isDark ? '#26252B' : '#EFECE5';
  const axisStroke = isDark ? '#2E2D35' : '#E5E1D8';
  const tickFill = isDark ? '#A8A295' : '#6B6456';

  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadReport = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ period });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const data = await apiRequest<ReportData>(`/api/admin/reports?${qs.toString()}`);
      setReport(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to generate report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [period, from, to]);

  const handleExport = async () => {
    setExporting(true);
    setError('');
    try {
      const qs = new URLSearchParams({ period });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      await downloadProtectedCsv(
        `/api/admin/reports/export?${qs.toString()}`,
        `njstore-${period}-report.csv`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to export CSV report.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F3F1EC] dark:bg-[#17171B] rounded-lg">
            {(['daily', 'weekly', 'monthly', 'annual'] as ReportPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPeriod(p);
                  setFrom('');
                  setTo('');
                }}
                className={`px-3 py-1.5 text-xs font-medium capitalize rounded-md transition-colors whitespace-nowrap ${
                  period === p
                    ? 'bg-[#0D0D0F] dark:bg-[#B8933F] text-[#FAF9F6] dark:text-[#0D0D0F]'
                    : 'text-[#524E46] dark:text-[#ABA69C] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-[#6B6456] dark:text-[#A8A295]">
            <input
              type="date"
              aria-label="From date"
              value={from || report?.from || ''}
              onChange={(e) => setFrom(e.target.value)}
              className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] px-2.5 py-1.5 rounded-md text-xs text-[#141416] dark:text-[#FAF9F6]"
            />
            <span>to</span>
            <input
              type="date"
              aria-label="To date"
              value={to || report?.to || ''}
              onChange={(e) => setTo(e.target.value)}
              className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] px-2.5 py-1.5 rounded-md text-xs text-[#141416] dark:text-[#FAF9F6]"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={exporting || !report}
          onClick={handleExport}
          className="inline-flex items-center justify-center gap-2 bg-[#B8933F] hover:bg-[#C9A44F] disabled:opacity-50 text-[#0D0D0F] text-xs font-semibold px-4 py-2.5 rounded-md transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          {exporting ? 'Exporting...' : 'Export CSV Report'}
        </button>
      </div>

      {error && (
        <div className="border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="space-y-4 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-lg" />
            ))}
          </div>
          <div className="h-72 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-lg" />
        </div>
      ) : report ? (
        <>
          {/* Summary metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5">
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Total revenue</p>
              <p className="font-mono text-xl font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] mt-1">
                {formatRwf(report.summary.totalRevenueRwf)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5">
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Orders in period</p>
              <p className="font-mono text-xl font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] mt-1">
                {report.summary.totalOrders}
              </p>
              <p className="text-xs text-[#7D7669] dark:text-[#9C968A] mt-0.5">
                {report.summary.deliveredOrders} delivered
              </p>
            </div>
            <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5">
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Average order value</p>
              <p className="font-mono text-xl font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] mt-1">
                {formatRwf(report.summary.averageOrderValueRwf)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5">
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Units sold</p>
              <p className="font-mono text-xl font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] mt-1">
                {report.summary.unitsSold}
              </p>
            </div>
          </div>

          {/* Chart */}
          <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-6">
            <div className="mb-5">
              <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] capitalize">
                {report.period} Sales Revenue
              </h3>
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">
                {report.from} to {report.to}
              </p>
            </div>
            {report.series.length === 0 ? (
              <p className="text-sm text-[#6B6456] dark:text-[#A8A295] py-16 text-center">
                No sales recorded for the selected date range.
              </p>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.series} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: tickFill }}
                      axisLine={{ stroke: axisStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) =>
                        v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : `${Math.round(v / 1_000)}k`
                      }
                      tick={{ fontSize: 11, fill: tickFill }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip
                      formatter={(val: any) => [formatRwf(Number(val)), 'Revenue']}
                      contentStyle={{
                        backgroundColor: '#0D0D0F',
                        border: '1px solid #2C2B33',
                        borderRadius: '6px',
                        color: '#FAF9F6',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="revenue" fill="#B8933F" radius={[3, 3, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Best-selling products table */}
          <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E1D8] dark:border-[#26252B]">
              <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                Best-Selling Products in Period
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E1D8] dark:border-[#26252B] bg-[#FAF9F6] dark:bg-[#17171B] text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">
                    <th className="py-3 px-6">Product</th>
                    <th className="py-3 px-4 text-right">Units sold</th>
                    <th className="py-3 px-6 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE5] dark:divide-[#26252B] text-sm">
                  {report.bestSellingProducts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-10 text-center text-xs text-[#6B6456] dark:text-[#A8A295]">
                        No product sales in this date window.
                      </td>
                    </tr>
                  ) : (
                    report.bestSellingProducts.map((p) => (
                      <tr key={p.product_name} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1A1F]">
                        <td className="py-3 px-6 font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">{p.product_name}</td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#4A463E] dark:text-[#C7C3BA]">
                          {p.units_sold}
                        </td>
                        <td className="py-3 px-6 text-right font-mono text-xs font-medium tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6]">
                          {formatRwf(p.revenue_rwf)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
