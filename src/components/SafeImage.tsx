import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel = 'NJ STORE',
}) => {
  const [failed, setFailed] = useState(false);

  const normalized = (src || '').trim();
  const hasValidSrc =
    Boolean(normalized) &&
    !failed &&
    (normalized.startsWith('/uploads/') ||
      normalized.startsWith('/src/assets/images/') ||
      normalized.startsWith('https://'));

  if (!hasValidSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F3F1EC] to-[#E5E1D8] dark:from-[#1B1B20] dark:to-[#141418] text-[#6B6456] dark:text-[#A8A295] select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sparkles className="w-5 h-5 text-[#B8933F] mb-1.5 opacity-80" strokeWidth={1.5} />
        <span className="font-serif text-xs tracking-widest uppercase px-2 text-center truncate max-w-full">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={normalized}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
