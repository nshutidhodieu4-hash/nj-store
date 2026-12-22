export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Ready for delivery'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type CustomOrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'In Tailoring'
  | 'Ready'
  | 'Completed'
  | 'Rejected';

export const ORDER_STATUS_LIST: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Ready for delivery',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export const CUSTOM_ORDER_STATUS_LIST: CustomOrderStatus[] = [
  'Pending',
  'Accepted',
  'In Tailoring',
  'Ready',
  'Completed',
  'Rejected',
];

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: string;
  avatar_initials: string;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  setupRequired: boolean;
  envManaged: boolean;
  admin: AdminUser | null;
  csrfToken: string | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  price_rwf: number;
  category_id: number | null;
  category_name: string;
  sizes: string[];
  colors: string[];
  stock_qty: number;
  low_stock_threshold: number;
  image_url: string;
  is_trending: boolean;
  is_new_arrival: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  unit_price_rwf: number;
  quantity: number;
  size: string;
  color: string;
  subtotal_rwf: number;
}

export type PaymentStatus =
  | 'Unpaid'
  | 'Awaiting verification'
  | 'Paid'
  | 'Refunded';

export const PAYMENT_STATUS_LIST: PaymentStatus[] = [
  'Unpaid',
  'Awaiting verification',
  'Paid',
  'Refunded',
];

export interface Order {
  id: number;
  order_number: string;
  customer_id: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: PaymentStatus;
  momo_payer_phone: string;
  momo_reference: string;
  payment_verified_at: string | null;
  shipping_address: string;
  notes: string;
  total_rwf: number;
  item_count: number;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
}

export interface Customer {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  total_orders: number;
  total_spent_rwf: number;
  last_order_date: string | null;
  created_at: string;
}

export interface CustomOrder {
  id: number;
  request_number: string;
  customer_name: string;
  email: string;
  phone: string;
  garment_type: string;
  description: string;
  measurements: Record<string, string>;
  budget_rwf: number;
  inspiration_image_url: string;
  preferred_date: string;
  status: CustomOrderStatus;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

export interface NewsletterSubscriber {
  id: number;
  email: string;
  full_name: string;
  source: string;
  status: 'Active' | 'Unsubscribed';
  subscribed_at: string;
}

export interface OverviewData {
  stats: {
    totalRevenueRwf: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
    pendingCustomOrders: number;
    activeSubscribers: number;
  };
  dailySales: Array<{ date: string; label: string; revenue: number; orders: number }>;
  monthlyRevenue: Array<{ month: string; label: string; revenue: number; orders: number }>;
  orderStats: Array<{ status: string; count: number }>;
  bestSellingProducts: Array<{
    product_id: number | null;
    product_name: string;
    units_sold: number;
    revenue_rwf: number;
  }>;
  recentOrders: Order[];
  notifications: Array<{
    id: string;
    type: 'order' | 'stock' | 'custom';
    title: string;
    detail: string;
    tab: AdminTab;
  }>;
}

export interface ReportData {
  period: 'daily' | 'weekly' | 'monthly' | 'annual';
  from: string;
  to: string;
  summary: {
    totalRevenueRwf: number;
    totalOrders: number;
    deliveredOrders: number;
    averageOrderValueRwf: number;
    unitsSold: number;
  };
  series: Array<{ bucket: string; label: string; revenue: number; orders: number }>;
  bestSellingProducts: Array<{
    product_name: string;
    units_sold: number;
    revenue_rwf: number;
  }>;
}

export type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'customers'
  | 'custom-orders'
  | 'inventory'
  | 'newsletter'
  | 'reports';

export function formatRwf(amount: number): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `RWF ${num.toLocaleString('en-US')}`;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const normalized = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
