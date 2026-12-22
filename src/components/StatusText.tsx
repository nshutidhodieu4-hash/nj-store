import React from 'react';

interface StatusTextProps {
  status: string;
}

// Clean, unboxed typographic status styling with WCAG AA light/dark contrast
const STATUS_STYLES: Record<string, string> = {
  Pending: 'text-[#9A5B0B] dark:text-[#FBBF24] font-medium',
  Confirmed: 'text-[#1E40AF] dark:text-[#93C5FD] font-medium',
  Processing: 'text-[#8A681C] dark:text-[#E2C275] font-medium',
  'Ready for delivery': 'text-[#0F766E] dark:text-[#5EEAD4] font-medium',
  Shipped: 'text-[#3730A3] dark:text-[#A5B4FC] font-medium',
  Delivered: 'text-[#166534] dark:text-[#86EFAC] font-semibold',
  Cancelled: 'text-[#991B1B] dark:text-[#FCA5A5] font-medium',
  Accepted: 'text-[#1E40AF] dark:text-[#93C5FD] font-medium',
  'In Tailoring': 'text-[#8A681C] dark:text-[#E2C275] font-medium',
  Ready: 'text-[#0F766E] dark:text-[#5EEAD4] font-medium',
  Completed: 'text-[#166534] dark:text-[#86EFAC] font-semibold',
  Rejected: 'text-[#991B1B] dark:text-[#FCA5A5] font-medium',
  Active: 'text-[#166534] dark:text-[#86EFAC] font-medium',
  Unsubscribed: 'text-[#6B7280] dark:text-[#9CA3AF] font-normal',
  'In stock': 'text-[#166534] dark:text-[#86EFAC] font-medium',
  'Low stock': 'text-[#9A5B0B] dark:text-[#FBBF24] font-semibold',
  'Out of stock': 'text-[#991B1B] dark:text-[#FCA5A5] font-semibold',
  Paid: 'text-[#166534] dark:text-[#86EFAC] font-semibold',
  'Awaiting verification': 'text-[#9A5B0B] dark:text-[#FBBF24] font-semibold',
  Unpaid: 'text-[#6B7280] dark:text-[#A1A1AA] font-medium',
  Refunded: 'text-[#991B1B] dark:text-[#FCA5A5] font-medium',
};

export const StatusText: React.FC<StatusTextProps> = ({ status }) => {
  const cls = STATUS_STYLES[status] || 'text-[#3F3F46] dark:text-[#D4D4D8] font-medium';
  return <span className={`text-xs whitespace-nowrap ${cls}`}>{status}</span>;
};
