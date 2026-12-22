import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CampaignSlide {
  id: string;
  src: string;
  kicker: string;
  title: string;
  description: string;
  ctaLabel: string;
  categorySlug: string;
  fit: 'contain' | 'cover';
  bgClass: string;
  alt: string;
}

const CAMPAIGN_SLIDES: CampaignSlide[] = [
  {
    id: 'lineup',
    src: '/assets/aistudio/images__1__bd9209b0.jpg',
    kicker: 'Featured Campaign · Footwear Drop',
    title: 'Five Silhouettes. One Season.',
    description:
      'From court icons and retro runners to street-ready trainers, explore our curated footwear drop available with MTN Mobile Money checkout.',
    ctaLabel: 'Shop Footwear',
    categorySlug: 'footwear',
    fit: 'cover',
    bgClass: 'bg-[#17171B]',
    alt: 'NJ STORE multi-sneaker campaign lineup advertisement',
  },
  {
    id: 'addizello',
    src: '/assets/aistudio/images_4adff542.jpg',
    kicker: 'Spotlight · Performance',
    title: 'Addizello Black & White Edition',
    description:
      'Featherweight speed engineered for everyday city movement. Now in stock across sizes 38–45 with fast Huye–Butare delivery.',
    ctaLabel: 'Browse Footwear',
    categorySlug: 'footwear',
    fit: 'contain',
    bgClass: 'bg-[#F5F5F5]',
    alt: 'Addizello black and white performance running shoe advertisement',
  },
  {
    id: 'tailoring-strip',
    src: '/assets/aistudio/images__4__2c269be7.jpg',
    kicker: 'Lookbook · Modern Suiting',
    title: 'Relaxed Luxury Tailoring',
    description:
      'Neutral earth tones, ivory double-breasted cuts, and architectural wide-leg trousers styled for Huye–Butare evenings and executive wear.',
    ctaLabel: 'Shop Tailoring',
    categorySlug: 'tailoring',
    fit: 'contain',
    bgClass: 'bg-white',
    alt: 'NJ STORE men relaxed luxury suit lookbook advertisement',
  },
  {
    id: 'streetwear-runway',
    src: '/assets/aistudio/images__3__-_Copy_b3ce1aa6.jpg',
    kicker: 'Editorial · Runway Edit',
    title: 'Bold Prints & Layered Outerwear',
    description:
      'Statement separates and tailored coats blending structured menswear with fresh seasonal color accents.',
    ctaLabel: 'Shop Streetwear',
    categorySlug: 'streetwear',
    fit: 'cover',
    bgClass: 'bg-[#F3F1EC]',
    alt: 'NJ STORE runway streetwear and tailoring editorial advertisement',
  },
  {
    id: 'footwear-mix',
    src: '/assets/aistudio/images__2__7d26e089.jpg',
    kicker: 'Everyday Essentials',
    title: 'Loafers, Sneakers & Daily Classics',
    description:
      'Versatile pairs built for workdays, weekends, and travel — pay smoothly online via MTN MoMo on 0793103336.',
    ctaLabel: 'Explore All Styles',
    categorySlug: 'all',
    fit: 'cover',
    bgClass: 'bg-[#ECE8E0]',
    alt: 'NJ STORE everyday loafers sneakers and sandals advertisement collage',
  },
];

interface CampaignShowcaseProps {
  onSelectCategory: (slug: string) => void;
}

export const CampaignShowcase: React.FC<CampaignShowcaseProps> = ({ onSelectCategory }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % CAMPAIGN_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [paused]);

  const current = CAMPAIGN_SLIDES[activeIndex];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + CAMPAIGN_SLIDES.length) % CAMPAIGN_SLIDES.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % CAMPAIGN_SLIDES.length);
  };

  const handleCta = (slug: string) => {
    onSelectCategory(slug);
    const el = document.getElementById('collection');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section
      aria-label="Featured NJ STORE advertisements"
      className="bg-white dark:bg-[#111115] border-b border-[#E5E1D8] dark:border-[#26252B] transition-colors"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="max-w-[1320px] mx-auto px-6 py-12 sm:py-16 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.18em] uppercase text-[#8A681C] dark:text-[#D4B56A] mb-1">
              Campaign &amp; Promotions
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
              Featured Advertisements
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tabular-nums text-[#6B6456] dark:text-[#A8A295] mr-2">
              {String(activeIndex + 1).padStart(2, '0')} / {String(CAMPAIGN_SLIDES.length).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous advertisement"
              className="w-9 h-9 inline-flex items-center justify-center border border-[#DFDBD2] dark:border-[#2E2D35] hover:border-[#0D0D0F] dark:hover:border-[#D4B56A] text-[#0D0D0F] dark:text-[#FAF9F6] rounded-md transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next advertisement"
              className="w-9 h-9 inline-flex items-center justify-center border border-[#DFDBD2] dark:border-[#2E2D35] hover:border-[#0D0D0F] dark:hover:border-[#D4B56A] text-[#0D0D0F] dark:text-[#FAF9F6] rounded-md transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Split Advertisement Frame */}
        <div className="grid lg:grid-cols-12 rounded-lg overflow-hidden border border-[#E5E1D8] dark:border-[#26252B] items-stretch">
          <div
            className={`lg:col-span-8 relative min-h-[260px] sm:min-h-[360px] lg:min-h-[400px] ${current.bgClass} overflow-hidden flex items-center justify-center`}
          >
            <img
              key={current.id}
              src={current.src}
              alt={current.alt}
              className={`w-full h-full max-h-[420px] transition-opacity duration-300 ${
                current.fit === 'contain' ? 'object-contain p-4 sm:p-6' : 'object-cover object-center'
              }`}
            />
          </div>

          <div className="lg:col-span-4 bg-[#0D0D0F] text-[#FAF9F6] p-8 flex flex-col justify-center space-y-4">
            <p className="text-xs tracking-[0.16em] uppercase text-[#B8933F]">
              {current.kicker}
            </p>
            <h3 className="font-serif text-2xl sm:text-3xl font-semibold leading-tight text-balance">
              {current.title}
            </h3>
            <p className="text-sm text-[#C7C3BA] leading-relaxed">
              {current.description}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleCta(current.categorySlug)}
                className="bg-[#B8933F] hover:bg-[#C9A44F] text-[#0D0D0F] text-xs font-semibold px-5 py-2.5 rounded-md transition-colors whitespace-nowrap"
              >
                {current.ctaLabel}
              </button>
            </div>
          </div>
        </div>

        {/* 5-Thumbnail Advertisement Strip */}
        <div className="grid grid-cols-5 gap-2.5 sm:gap-4">
          {CAMPAIGN_SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show advertisement: ${slide.title}`}
                className={`group relative aspect-[16/10] rounded-md overflow-hidden border transition-colors ${
                  isActive
                    ? 'border-[#B8933F] ring-1 ring-[#B8933F]'
                    : 'border-[#E5E1D8] dark:border-[#2C2B33] opacity-70 hover:opacity-100 hover:border-[#0D0D0F] dark:hover:border-[#D4B56A]'
                } ${slide.bgClass}`}
              >
                <img
                  src={slide.src}
                  alt={slide.title}
                  className={`w-full h-full ${
                    slide.fit === 'contain' ? 'object-contain p-1' : 'object-cover object-center'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
