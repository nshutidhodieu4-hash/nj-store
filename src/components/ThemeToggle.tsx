import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme.ts';

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  className = '',
  showLabel = false,
}) => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to white mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[#E5E1D8] dark:border-[#2C2B33] bg-white dark:bg-[#17171B] text-[#141416] dark:text-[#FAF9F6] hover:border-[#B8933F] dark:hover:border-[#B8933F] transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 text-[#D4B56A]" />
      ) : (
        <Moon className="w-3.5 h-3.5 text-[#8A681C]" />
      )}
      {showLabel && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
};
