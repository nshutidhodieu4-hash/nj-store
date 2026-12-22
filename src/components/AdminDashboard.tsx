import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Package,
  Scissors,
  Search,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { AdminTab, AdminUser, OverviewData, formatRwf } from '../types.ts';
import { apiRequest } from '../lib/api.ts';
import { OverviewView } from './admin/OverviewView.tsx';
import { ProductsView } from './admin/ProductsView.tsx';
import { OrdersView } from './admin/OrdersView.tsx';
import { CustomersView } from './admin/CustomersView.tsx';
import { CustomOrdersView } from './admin/CustomOrdersView.tsx';
import { InventoryView } from './admin/InventoryView.tsx';
import { NewsletterView } from './admin/NewsletterView.tsx';
import { ReportsView } from './admin/ReportsView.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

interface AdminDashboardProps {
  admin: AdminUser;
  onLogout: () => void;
  onViewStore: () => void;
}

const NAV_ITEMS: Array<{
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'custom-orders', label: 'Custom Orders', icon: Scissors },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'newsletter', label: 'Newsletter', icon: Mail },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

const TAB_TITLES: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Live store revenue, fulfilment progress, and catalog alerts from SQLite.',
  },
  products: {
    title: 'Products',
    subtitle: 'Manage garments, RWF pricing, imagery, variants, and merchandising flags.',
  },
  orders: {
    title: 'Orders',
    subtitle: 'Search orders, inspect client details, and update delivery status.',
  },
  customers: {
    title: 'Customers',
    subtitle: 'Client directory with order counts, lifetime spend, and purchase history.',
  },
  'custom-orders': {
    title: 'Custom Orders',
    subtitle: 'Review bespoke tailoring requests, measurements, inspiration images, and WhatsApp follow-ups.',
  },
  inventory: {
    title: 'Inventory',
    subtitle: 'Monitor stock availability, low-stock thresholds, and restock quantities.',
  },
  newsletter: {
    title: 'Newsletter',
    subtitle: 'Manage private list subscribers and export email lists as CSV.',
  },
  reports: {
    title: 'Reports & Analytics',
    subtitle: 'Generate daily, weekly, monthly, and annual sales reports with CSV export.',
  },
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  admin,
  onLogout,
  onViewStore,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [orderPreset, setOrderPreset] = useState<string>('All');
  const [inventoryPreset, setInventoryPreset] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [notifOpen, setNotifOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    products: any[];
    orders: any[];
    customers: any[];
    customOrders: any[];
  } | null>(null);

  const notifRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await apiRequest<OverviewData>('/api/admin/overview');
      setOverview(data);
    } catch {
      // Errors handled globally on 401; overview keeps last state if transient
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Global search debounced
  useEffect(() => {
    if (globalQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<any>(
          `/api/admin/search?q=${encodeURIComponent(globalQuery.trim())}`
        );
        setSearchResults(res);
        setSearchOpen(true);
      } catch {
        setSearchResults(null);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [globalQuery]);

  // Close popovers on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const navigateToTab = (tab: AdminTab, presetFilter?: string) => {
    if (tab === 'orders') setOrderPreset(presetFilter || 'All');
    if (tab === 'inventory') setInventoryPreset(presetFilter || 'all');
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setSearchOpen(false);
  };

  const notifCount = overview?.notifications.length || 0;
  const totalSearchMatches = searchResults
    ? searchResults.products.length +
      searchResults.orders.length +
      searchResults.customers.length +
      searchResults.customOrders.length
    : 0;

  const currentHeader = TAB_TITLES[activeTab];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0D0D0F] text-[#FAF9F6]">
      {/* Brand Header */}
      <div className="px-6 py-6 border-b border-[#222228] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-serif text-xl font-semibold tracking-[0.18em] text-[#FAF9F6] whitespace-nowrap">
            NJ STORE
          </p>
          <p className="text-[11px] tracking-[0.14em] uppercase text-[#B8933F] mt-0.5 whitespace-nowrap">
            Admin Panel
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-[#ABA69C] hover:text-[#FAF9F6]"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-1 scrollbar-thin">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const count =
            item.id === 'orders'
              ? overview?.stats.pendingOrders
              : item.id === 'custom-orders'
                ? overview?.stats.pendingCustomOrders
                : item.id === 'inventory'
                  ? (overview?.stats.lowStockProducts || 0) +
                    (overview?.stats.outOfStockProducts || 0)
                  : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToTab(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1E1D22] text-[#FAF9F6] font-medium'
                  : 'text-[#B5B0A6] hover:text-[#FAF9F6] hover:bg-[#17171B]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#B8933F]' : 'text-[#8E8980]'}`}
                  strokeWidth={1.7}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {Boolean(count && count > 0) && (
                <span className="font-mono text-[11px] tabular-nums text-[#B8933F]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Storefront Link & Admin Profile */}
      <div className="p-4 border-t border-[#222228] space-y-3">
        <button
          type="button"
          onClick={onViewStore}
          className="w-full flex items-center justify-between px-3 py-2 text-xs text-[#C7C3BA] hover:text-[#B8933F] border border-[#26252B] hover:border-[#B8933F]/60 rounded-md transition-colors"
        >
          <span>View live storefront</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-3 pt-1">
          <div className="w-9 h-9 rounded-full bg-[#B8933F] text-[#0D0D0F] font-semibold text-xs flex items-center justify-center shrink-0">
            {admin.avatar_initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#FAF9F6] truncate">{admin.name}</p>
            <p className="text-[11px] text-[#9C968A] truncate">{admin.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 text-[#9C968A] hover:text-[#FCA5A5] transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0B0B0D] text-[#141416] dark:text-[#FAF9F6] flex transition-colors">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 sticky top-0 h-screen border-r border-[#222228]">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/60 flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside className="w-[270px] max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#111115]/95 backdrop-blur-sm border-b border-[#E5E1D8] dark:border-[#26252B] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#141416] dark:text-[#FAF9F6] hover:bg-[#F3F1EC] dark:hover:bg-[#1E1D22] rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="hidden sm:inline text-xs font-medium tracking-[0.12em] uppercase text-[#8A681C] dark:text-[#D4B56A] whitespace-nowrap">
              NJ STORE ADMIN PANEL
            </span>
            <span className="hidden sm:inline text-[#D8D3C8] dark:text-[#3A3842]" aria-hidden="true">/</span>
            <span className="text-sm font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] truncate">
              {currentHeader.title}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Global Search */}
            <div ref={searchRef} className="relative hidden md:block w-56 lg:w-72">
              <Search className="w-3.5 h-3.5 text-[#8A8478] dark:text-[#8E8980] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                onFocus={() => searchResults && setSearchOpen(true)}
                placeholder="Search products, orders, clients..."
                aria-label="Global admin search"
                className="w-full bg-[#FAF9F6] dark:bg-[#17171B] border border-[#E5E1D8] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:bg-white dark:focus:bg-[#1B1B20] focus:outline-none pl-9 pr-3 py-1.5 text-xs rounded-md transition-colors"
              />
              {searchOpen && searchResults && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-lg shadow-lg overflow-hidden z-40">
                  {totalSearchMatches === 0 ? (
                    <p className="p-4 text-xs text-[#6B6456] dark:text-[#A8A295] text-center">
                      No matching records for &ldquo;{globalQuery}&rdquo;.
                    </p>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#EFECE5] dark:divide-[#26252B] scrollbar-thin">
                      {searchResults.orders.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-medium text-[#8A681C] dark:text-[#D4B56A]">Orders</p>
                          {searchResults.orders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => navigateToTab('orders', 'All')}
                              className="w-full text-left px-2 py-1.5 hover:bg-[#FAF9F6] dark:hover:bg-[#1E1D22] rounded flex justify-between gap-2 text-xs"
                            >
                              <span className="truncate font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">
                                {o.order_number} · {o.customer_name}
                              </span>
                              <span className="font-mono text-[#6B6456] dark:text-[#A8A295] shrink-0">
                                {formatRwf(o.total_rwf)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.products.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-medium text-[#8A681C] dark:text-[#D4B56A]">Products</p>
                          {searchResults.products.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => navigateToTab('products')}
                              className="w-full text-left px-2 py-1.5 hover:bg-[#FAF9F6] dark:hover:bg-[#1E1D22] rounded flex justify-between gap-2 text-xs"
                            >
                              <span className="truncate text-[#0D0D0F] dark:text-[#FAF9F6]">{p.name}</span>
                              <span className="font-mono text-[#6B6456] dark:text-[#A8A295] shrink-0">{p.sku}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.customers.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-medium text-[#8A681C] dark:text-[#D4B56A]">Customers</p>
                          {searchResults.customers.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => navigateToTab('customers')}
                              className="w-full text-left px-2 py-1.5 hover:bg-[#FAF9F6] dark:hover:bg-[#1E1D22] rounded text-xs"
                            >
                              <p className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">{c.full_name}</p>
                              <p className="text-[11px] text-[#6B6456] dark:text-[#A8A295]">{c.email}</p>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.customOrders.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[11px] font-medium text-[#8A681C] dark:text-[#D4B56A]">Custom Requests</p>
                          {searchResults.customOrders.map((co) => (
                            <button
                              key={co.id}
                              type="button"
                              onClick={() => navigateToTab('custom-orders')}
                              className="w-full text-left px-2 py-1.5 hover:bg-[#FAF9F6] dark:hover:bg-[#1E1D22] rounded text-xs"
                            >
                              <p className="font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">
                                {co.request_number} · {co.garment_type}
                              </p>
                              <p className="text-[11px] text-[#6B6456] dark:text-[#A8A295]">{co.customer_name}</p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dark / White Theme Toggle */}
            <ThemeToggle />

            {/* Notification Popover (Real SQLite alerts) */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={`Notifications (${notifCount})`}
                className="relative p-2 text-[#4A463E] dark:text-[#C7C3BA] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] hover:bg-[#F3F1EC] dark:hover:bg-[#1E1D22] rounded-md transition-colors"
              >
                <Bell className="w-4 h-4" />
                {notifCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B8933F] text-[#0D0D0F] text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                    {notifCount > 9 ? '9+' : notifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#141418] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-lg shadow-lg overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#E5E1D8] dark:border-[#26252B] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">Store Alerts</span>
                    <span className="text-[11px] text-[#6B6456] dark:text-[#A8A295] font-mono tabular-nums">
                      {notifCount} open
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#EFECE5] dark:divide-[#26252B] scrollbar-thin">
                    {!overview || overview.notifications.length === 0 ? (
                      <p className="p-5 text-xs text-[#6B6456] dark:text-[#A8A295] text-center">
                        All orders and inventory thresholds are up to date.
                      </p>
                    ) : (
                      overview.notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() =>
                            navigateToTab(
                              n.tab,
                              n.type === 'stock' ? 'low' : n.type === 'order' ? 'Pending' : undefined
                            )
                          }
                          className="w-full text-left px-4 py-3 hover:bg-[#FAF9F6] dark:hover:bg-[#1E1D22] transition-colors"
                        >
                          <p className="text-xs font-medium text-[#0D0D0F] dark:text-[#FAF9F6]">{n.title}</p>
                          <p className="text-[11px] text-[#6B6456] dark:text-[#A8A295] mt-0.5">{n.detail}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Compact Admin Profile Badge in Header */}
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-[#E5E1D8] dark:border-[#26252B]">
              <div className="w-8 h-8 rounded-full bg-[#0D0D0F] dark:bg-[#B8933F] text-[#B8933F] dark:text-[#0D0D0F] font-semibold text-xs flex items-center justify-center">
                {admin.avatar_initials}
              </div>
              <span className="text-xs font-medium text-[#141416] dark:text-[#FAF9F6] max-w-[120px] truncate">
                {admin.name}
              </span>
            </div>
          </div>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <div className="mb-6">
            <h1 className="font-serif text-3xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
              {currentHeader.title}
            </h1>
            <p className="text-sm text-[#6B6456] dark:text-[#A8A295] mt-1">{currentHeader.subtitle}</p>
          </div>

          {activeTab === 'overview' && (
            <OverviewView
              data={overview}
              loading={overviewLoading}
              onNavigate={navigateToTab}
            />
          )}
          {activeTab === 'products' && <ProductsView onDataChanged={loadOverview} />}
          {activeTab === 'orders' && (
            <OrdersView initialStatus={orderPreset} onDataChanged={loadOverview} />
          )}
          {activeTab === 'customers' && <CustomersView />}
          {activeTab === 'custom-orders' && (
            <CustomOrdersView onDataChanged={loadOverview} />
          )}
          {activeTab === 'inventory' && (
            <InventoryView initialFilter={inventoryPreset} onDataChanged={loadOverview} />
          )}
          {activeTab === 'newsletter' && <NewsletterView />}
          {activeTab === 'reports' && <ReportsView />}
        </main>
      </div>
    </div>
  );
};
