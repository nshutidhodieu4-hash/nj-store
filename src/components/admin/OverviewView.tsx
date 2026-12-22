import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import { AdminTab, OverviewData, formatRwf, formatShortDate } from '../../types.ts';
import { StatusText } from '../StatusText.tsx';
import { useTheme } from '../../hooks/useTheme.ts';

interface OverviewViewProps {
  data: OverviewData | null;
  loading: boolean;
  onNavigate: (tab: AdminTab, presetFilter?: string) => void;
}

const formatCompactRwf = (v: number) => {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(v);
};

const BAR_COLORS_LIGHT = ['#0D0D0F', '#B8933F', '#3F3F46', '#8A681C', '#71717A', '#D4B56A', '#991B1B'];
const BAR_COLORS_DARK = ['#E5E1D8', '#D4B56A', '#9CA3AF', '#B8933F', '#71717A', '#F0D58A', '#F87171'];

export const OverviewView: React.FC<OverviewViewProps> = ({ data, loading, onNavigate }) => {
  const { isDark } = useTheme();
  const gridStroke = isDark ? '#26252B' : '#EFECE5';
  const axisStroke = isDark ? '#2E2D35' : '#E5E1D8';
  const tickFill = isDark ? '#A8A295' : '#6B6456';
  const labelFill = isDark ? '#DCD8CF' : '#3F3B34';
  const dailyBarFill = isDark ? '#D4B56A' : '#0D0D0F';
  const barColors = isDark ? BAR_COLORS_DARK : BAR_COLORS_LIGHT;

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-24 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-lg" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-72 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-lg" />
          <div className="h-72 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-lg" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-10 text-center text-sm text-[#6B6456] dark:text-[#A8A295]">
        Unable to load store metrics.
      </div>
    );
  }

  const statCards: Array<{
    label: string;
    value: string;
    meta: string;
    tab: AdminTab;
    preset?: string;
    highlight?: 'gold' | 'warn';
  }> = [
    {
      label: 'Total revenue',
      value: formatRwf(data.stats.totalRevenueRwf),
      meta: 'Excluding cancelled orders',
      tab: 'reports',
      highlight: 'gold',
    },
    {
      label: 'Total orders',
      value: String(data.stats.totalOrders),
      meta: `${data.stats.pendingCustomOrders} custom requests pending`,
      tab: 'orders',
    },
    {
      label: 'Pending orders',
      value: String(data.stats.pendingOrders),
      meta: 'Require confirmation',
      tab: 'orders',
      preset: 'Pending',
      highlight: data.stats.pendingOrders > 0 ? 'warn' : undefined,
    },
    {
      label: 'Completed orders',
      value: String(data.stats.completedOrders),
      meta: 'Delivered to clients',
      tab: 'orders',
      preset: 'Delivered',
    },
    {
      label: 'Total customers',
      value: String(data.stats.totalCustomers),
      meta: `${data.stats.activeSubscribers} newsletter subscribers`,
      tab: 'customers',
    },
    {
      label: 'Total products',
      value: String(data.stats.totalProducts),
      meta: 'Active catalog items',
      tab: 'products',
    },
    {
      label: 'Low-stock products',
      value: String(data.stats.lowStockProducts),
      meta: `${data.stats.outOfStockProducts} out of stock`,
      tab: 'inventory',
      preset: 'low',
      highlight: data.stats.lowStockProducts + data.stats.outOfStockProducts > 0 ? 'warn' : undefined,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Interactive statistic cards */}
      <section aria-label="Key store statistics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card, idx) => (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.tab, card.preset)}
              className={`group text-left bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] hover:border-[#B8933F] dark:hover:border-[#D4B56A] rounded-lg p-5 transition-colors flex flex-col justify-between min-h-[112px] ${
                idx === 0 ? 'sm:col-span-2 lg:col-span-2' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">{card.label}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#A8A295] dark:text-[#78746C] group-hover:text-[#B8933F] dark:group-hover:text-[#D4B56A] transition-colors shrink-0" />
              </div>
              <p
                className={`font-mono tabular-nums tracking-tight mt-2 ${
                  idx === 0 ? 'text-2xl sm:text-3xl font-semibold' : 'text-xl font-semibold'
                } ${
                  card.highlight === 'gold'
                    ? 'text-[#0D0D0F] dark:text-[#FAF9F6]'
                    : card.highlight === 'warn'
                      ? 'text-[#9A5B0B] dark:text-[#FBBF24]'
                      : 'text-[#0D0D0F] dark:text-[#FAF9F6]'
                }`}
              >
                {card.value}
              </p>
              <p className="text-xs text-[#7D7669] dark:text-[#9C968A] mt-1">{card.meta}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Primary Charts Row: Monthly Revenue & Daily Sales */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Monthly Revenue</h3>
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Last 12 months in RWF from SQLite orders</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#8A681C] dark:text-[#D4B56A] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] whitespace-nowrap"
            >
              Open reports
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyRevenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="njGoldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B8933F" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#B8933F" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: tickFill }}
                  axisLine={{ stroke: axisStroke }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactRwf}
                  tick={{ fontSize: 11, fill: tickFill }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(value: any) => [formatRwf(Number(value)), 'Revenue']}
                  contentStyle={{
                    backgroundColor: '#0D0D0F',
                    border: '1px solid #2C2B33',
                    borderRadius: '6px',
                    color: '#FAF9F6',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#B8933F"
                  strokeWidth={2}
                  fill="url(#njGoldFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Daily Sales</h3>
            <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Trailing 14-day revenue (RWF)</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dailySales} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: tickFill }}
                  axisLine={{ stroke: axisStroke }}
                  tickLine={false}
                  interval={2}
                />
                <YAxis
                  tickFormatter={formatCompactRwf}
                  tick={{ fontSize: 11, fill: tickFill }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  formatter={(value: any) => [formatRwf(Number(value)), 'Sales']}
                  contentStyle={{
                    backgroundColor: '#0D0D0F',
                    border: '1px solid #2C2B33',
                    borderRadius: '6px',
                    color: '#FAF9F6',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="revenue" fill={dailyBarFill} radius={[3, 3, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Secondary Charts Row: Order Statistics & Best-Selling Products */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Order Statistics</h3>
            <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Current count by fulfilment status</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.orderStats}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: tickFill }}
                  axisLine={{ stroke: axisStroke }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="status"
                  width={118}
                  tick={{ fontSize: 11, fill: labelFill }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: any) => [value, 'Orders']}
                  contentStyle={{
                    backgroundColor: '#0D0D0F',
                    border: '1px solid #2C2B33',
                    borderRadius: '6px',
                    color: '#FAF9F6',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[0, 3, 3, 0]} maxBarSize={20}>
                  {data.orderStats.map((entry, idx) => (
                    <Cell key={entry.status} fill={barColors[idx % barColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Best-Selling Products</h3>
            <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Ranked by units sold (non-cancelled orders)</p>
          </div>
          {data.bestSellingProducts.length === 0 ? (
            <p className="text-xs text-[#6B6456] dark:text-[#A8A295] py-16 text-center">No sales data recorded yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.bestSellingProducts.map((p) => ({
                    ...p,
                    shortName:
                      p.product_name.length > 26
                        ? p.product_name.slice(0, 25) + '…'
                        : p.product_name,
                  }))}
                  layout="vertical"
                  margin={{ top: 0, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: tickFill }}
                    axisLine={{ stroke: axisStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={175}
                    tick={{ fontSize: 11, fill: labelFill }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: any, _name: any, item: any) => [
                      `${value} units (${formatRwf(item?.payload?.revenue_rwf || 0)})`,
                      'Sold',
                    ]}
                    contentStyle={{
                      backgroundColor: '#0D0D0F',
                      border: '1px solid #2C2B33',
                      borderRadius: '6px',
                      color: '#FAF9F6',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="units_sold" fill="#B8933F" radius={[0, 3, 3, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Recent Orders Ledger */}
      <section className="bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#26252B] rounded-lg overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E1D8] dark:border-[#26252B] flex items-center justify-between">
          <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Recent Orders</h3>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-medium text-[#8A681C] dark:text-[#D4B56A] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] whitespace-nowrap"
          >
            View all orders
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#E5E1D8] dark:border-[#26252B] bg-[#FAF9F6] dark:bg-[#17171B] text-xs font-medium text-[#6B6456] dark:text-[#A8A295]">
                <th className="py-3 px-6">Order</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] dark:divide-[#26252B] text-sm">
              {data.recentOrders.map((order) => (
                <tr key={order.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1A1A1F] transition-colors">
                  <td className="py-3 px-6 font-mono text-xs font-medium text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap">
                    {order.order_number}
                  </td>
                  <td className="py-3 px-4 text-[#27241F] dark:text-[#DCD8CF]">{order.customer_name}</td>
                  <td className="py-3 px-4 text-xs text-[#6B6456] dark:text-[#A8A295] tabular-nums whitespace-nowrap">
                    {formatShortDate(order.created_at)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={order.status} />
                  </td>
                  <td className="py-3 px-6 text-right font-mono text-xs font-medium tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap">
                    {formatRwf(order.total_rwf)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
