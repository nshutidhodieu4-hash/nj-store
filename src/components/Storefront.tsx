import React, { useEffect, useState } from 'react';
import { Check, Copy, Instagram, Mail, MapPin, MessageCircle, Minus, Phone, Plus, ShoppingBag, Smartphone, Trash2, Upload, X } from 'lucide-react';
import { Category, Product, formatRwf } from '../types.ts';
import { apiRequest } from '../lib/api.ts';
import { SafeImage } from './SafeImage.tsx';
import { CampaignShowcase } from './CampaignShowcase.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

interface CartItem {
  product: Product;
  size: string;
  color: string;
  quantity: number;
}

interface StorefrontProps {
  onOpenAdmin: () => void;
}

export const Storefront: React.FC<StorefrontProps> = ({ onOpenAdmin }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');

  const [momoNumber, setMomoNumber] = useState('0793103336');
  const [momoAccountName, setMomoAccountName] = useState('NJ STORE');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Checkout state
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [checkoutCity, setCheckoutCity] = useState('Huye–Butare');
  const [checkoutAddress, setCheckoutAddress] = useState('');
  const [checkoutPayment, setCheckoutPayment] = useState('Mobile Money (MTN MoMo)');
  const [checkoutNotes, setCheckoutNotes] = useState('');
  const [momoPayerPhone, setMomoPayerPhone] = useState('');
  const [momoReference, setMomoReference] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [orderConfirmation, setOrderConfirmation] = useState<{
    orderNumber: string;
    totalRwf: number;
    paymentMethod: string;
    paymentStatus: string;
    momoNumber: string;
  } | null>(null);

  // Post-order MoMo proof submission
  const [proofPhone, setProofPhone] = useState('');
  const [proofRef, setProofRef] = useState('');
  const [proofBusy, setProofBusy] = useState(false);
  const [proofMessage, setProofMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Custom request form
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custGarment, setCustGarment] = useState('');
  const [custBudget, setCustBudget] = useState('');
  const [custDate, setCustDate] = useState('');
  const [custDesc, setCustDesc] = useState('');
  const [custMeasurements, setCustMeasurements] = useState('');
  const [custFile, setCustFile] = useState<File | null>(null);
  const [custBusy, setCustBusy] = useState(false);
  const [custFeedback, setCustFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Newsletter form
  const [subEmail, setSubEmail] = useState('');
  const [subFeedback, setSubFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadCatalog = async (slug = activeCategory) => {
    setLoading(true);
    setError('');
    try {
      const [prodRes, catRes] = await Promise.all([
        apiRequest<{ products: Product[]; momoNumber?: string; momoAccountName?: string }>(
          `/api/store/products${slug !== 'all' ? `?category=${encodeURIComponent(slug)}` : ''}`
        ),
        apiRequest<{ categories: Category[] }>('/api/store/categories'),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
      if (prodRes.momoNumber) setMomoNumber(prodRes.momoNumber);
      if (prodRes.momoAccountName) setMomoAccountName(prodRes.momoAccountName);
    } catch (err: any) {
      setError(err?.message || 'Unable to load collection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog(activeCategory);
  }, [activeCategory]);

  const openProductModal = (p: Product) => {
    setSelectedProduct(p);
    setSelectedSize(p.sizes[0] || 'M');
    setSelectedColor(p.colors[0] || 'Obsidian Black');
  };

  const addToCart = (product: Product, size: string, color: string) => {
    if (product.stock_qty <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.size === size && i.color === color
      );
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].quantity < product.stock_qty) {
          next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        }
        return next;
      }
      return [...prev, { product, size, color, quantity: 1 }];
    });
    setSelectedProduct(null);
    setOrderConfirmation(null);
    setBagOpen(true);
  };

  const updateCartQty = (index: number, delta: number) => {
    setCart((prev) => {
      const item = prev[index];
      if (!item) return prev;
      const nextQty = item.quantity + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== index);
      if (nextQty > item.product.stock_qty) return prev;
      const next = [...prev];
      next[index] = { ...item, quantity: nextQty };
      return next;
    });
  };

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = cart.reduce((sum, i) => sum + i.product.price_rwf * i.quantity, 0);

  const copyText = async (value: string, field: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const buildUssdCode = (num: string, amount: number) =>
    `*182*1*1*${num}*${Math.round(amount)}#`;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    setProofMessage(null);
    setCheckoutBusy(true);
    try {
      const res = await apiRequest<{
        orderNumber: string;
        totalRwf: number;
        paymentMethod: string;
        paymentStatus: string;
        momoNumber: string;
      }>('/api/store/orders', {
        method: 'POST',
        body: JSON.stringify({
          fullName: checkoutName,
          email: checkoutEmail,
          phone: checkoutPhone,
          city: checkoutCity,
          address: checkoutAddress,
          paymentMethod: checkoutPayment,
          notes: checkoutNotes,
          momoPayerPhone: checkoutPayment === 'Mobile Money (MTN MoMo)' ? momoPayerPhone : '',
          momoReference: checkoutPayment === 'Mobile Money (MTN MoMo)' ? momoReference : '',
          items: cart.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
            size: i.size,
            color: i.color,
          })),
        }),
      });
      setOrderConfirmation({
        orderNumber: res.orderNumber,
        totalRwf: res.totalRwf,
        paymentMethod: res.paymentMethod,
        paymentStatus: res.paymentStatus,
        momoNumber: res.momoNumber || momoNumber,
      });
      setProofPhone(momoPayerPhone || checkoutPhone);
      setProofRef(momoReference);
      setCart([]);
      setCheckoutNotes('');
      setMomoReference('');
      await loadCatalog(activeCategory);
    } catch (err: any) {
      setCheckoutError(err?.message || 'Unable to place order.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleSubmitMomoProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderConfirmation) return;
    setProofBusy(true);
    setProofMessage(null);
    try {
      const res = await apiRequest<{ message: string; paymentStatus: string }>(
        `/api/store/orders/${encodeURIComponent(orderConfirmation.orderNumber)}/momo-proof`,
        {
          method: 'POST',
          body: JSON.stringify({
            momoPayerPhone: proofPhone,
            momoReference: proofRef,
          }),
        }
      );
      setOrderConfirmation({ ...orderConfirmation, paymentStatus: res.paymentStatus });
      setProofMessage({ ok: true, text: res.message });
    } catch (err: any) {
      setProofMessage({ ok: false, text: err?.message || 'Unable to submit payment proof.' });
    } finally {
      setProofBusy(false);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustBusy(true);
    setCustFeedback(null);
    try {
      const formData = new FormData();
      formData.append('customerName', custName);
      formData.append('email', custEmail);
      formData.append('phone', custPhone);
      formData.append('garmentType', custGarment);
      formData.append('budgetRwf', custBudget || '0');
      formData.append('preferredDate', custDate);
      formData.append('description', custDesc);
      if (custMeasurements.trim()) {
        formData.append('measurements', JSON.stringify({ notes: custMeasurements.trim() }));
      }
      if (custFile) formData.append('inspirationImage', custFile);

      const res = await apiRequest<{ requestNumber: string }>('/api/store/custom-orders', {
        method: 'POST',
        body: formData,
      });
      setCustFeedback({
        ok: true,
        msg: `Request ${res.requestNumber} received. Our Huye–Butare atelier will contact you on WhatsApp.`,
      });
      setCustName('');
      setCustEmail('');
      setCustPhone('');
      setCustGarment('');
      setCustBudget('');
      setCustDate('');
      setCustDesc('');
      setCustMeasurements('');
      setCustFile(null);
    } catch (err: any) {
      setCustFeedback({ ok: false, msg: err?.message || 'Could not submit request.' });
    } finally {
      setCustBusy(false);
    }
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/store/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: subEmail }),
      });
      setSubFeedback({ ok: true, msg: res.message });
      setSubEmail('');
    } catch (err: any) {
      setSubFeedback({ ok: false, msg: err?.message || 'Could not subscribe.' });
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0D0D0F] text-[#141416] dark:text-[#FAF9F6] flex flex-col transition-colors">
      {/* Top Bar Contract: Brand wordmark — 4 concise links — theme toggle + primary action */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 dark:bg-[#0D0D0F]/95 backdrop-blur-sm border-b border-[#E5E1D8] dark:border-[#26252B] transition-colors">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            className="font-serif text-xl sm:text-2xl font-semibold tracking-[0.2em] text-[#0D0D0F] dark:text-[#FAF9F6] whitespace-nowrap shrink-0"
          >
            NJ STORE
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A463E] dark:text-[#C7C3BA]">
            <a href="#collection" className="hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap shrink-0">
              Collection
            </a>
            <a href="#new-arrivals" className="hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap shrink-0">
              New Arrivals
            </a>
            <a href="#founder" className="hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap shrink-0">
              CEO
            </a>
            <a href="#custom-atelier" className="hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap shrink-0">
              Custom Atelier
            </a>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-[#8A681C] dark:text-[#D4B56A] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap shrink-0"
            >
              Admin Panel
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle showLabel className="hidden sm:inline-flex" />
            <ThemeToggle className="sm:hidden" />
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="inline-flex items-center gap-2 bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] text-[#FAF9F6] dark:text-[#0D0D0F] px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#B8933F] dark:text-[#0D0D0F]" />
              <span>Bag ({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <section id="top" className="relative bg-[#0D0D0F] text-[#FAF9F6] overflow-hidden">
        <div className="max-w-[1320px] mx-auto grid lg:grid-cols-12 items-stretch min-h-[520px]">
          <div className="lg:col-span-5 flex flex-col justify-center px-6 py-16 lg:py-24 lg:pr-12 space-y-6">
            <p className="text-xs tracking-[0.2em] uppercase text-[#B8933F]">
              Huye–Butare · Ready-to-Wear
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] text-balance">
              Where sharp tailoring meets timeless Huye–Butare style.
            </h1>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href="#collection"
                className="bg-[#B8933F] hover:bg-[#C9A44F] text-[#0D0D0F] font-semibold text-sm px-6 py-3 rounded-md transition-colors whitespace-nowrap"
              >
                Explore Collection
              </a>
              <a
                href="#custom-atelier"
                className="border border-[#3A383E] hover:border-[#B8933F] text-[#FAF9F6] text-sm px-6 py-3 rounded-md transition-colors whitespace-nowrap"
              >
                Book Custom Piece
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[#ABA69C]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <MapPin className="w-3.5 h-3.5 text-[#B8933F]" />
                Huye–Butare
              </span>
              <a
                href="https://instagram.com/nshut__i"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#FAF9F6] transition-colors whitespace-nowrap"
              >
                <Instagram className="w-3.5 h-3.5 text-[#B8933F]" />
                @nshut__i
              </a>
              <a
                href="https://wa.me/250793103336"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#FAF9F6] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#B8933F]" />
                0793103336
              </a>
              <a
                href="mailto:nshutidhodieu4@gmail.com"
                className="inline-flex items-center gap-1.5 hover:text-[#FAF9F6] transition-colors whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5 text-[#B8933F]" />
                nshutidhodieu4@gmail.com
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[300px] lg:min-h-full">
            <img
              src="/src/assets/images/hero_luxury_fashion_1797951162625.jpg"
              alt="NJ STORE luxury fashion campaign"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="hidden lg:block absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0D0D0F] to-transparent" />
          </div>
        </div>
      </section>

      {/* Advertisement Campaign Showcase */}
      <CampaignShowcase onSelectCategory={(slug) => setActiveCategory(slug)} />

      {/* Featured Collection Grid */}
      <section id="collection" className="max-w-[1320px] w-full mx-auto px-6 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[#E5E1D8] dark:border-[#26252B] pb-6 mb-10">
          <div>
            <p className="text-xs tracking-[0.16em] uppercase text-[#8A681C] dark:text-[#D4B56A] mb-1.5">
              Curated Wardrobe
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
              The Collection
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F1EC] dark:bg-[#17171B] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeCategory === 'all'
                  ? 'bg-[#0D0D0F] dark:bg-[#B8933F] text-[#FAF9F6] dark:text-[#0D0D0F]'
                  : 'text-[#524E46] dark:text-[#ABA69C] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.slug)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeCategory === cat.slug
                    ? 'bg-[#0D0D0F] dark:bg-[#B8933F] text-[#FAF9F6] dark:text-[#0D0D0F]'
                    : 'text-[#524E46] dark:text-[#ABA69C] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-8 border border-[#DC2626]/30 dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-[#991B1B] dark:text-[#FCA5A5] px-4 py-3 text-sm rounded-md">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-3 animate-pulse">
                <div className="aspect-[4/5] bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-md" />
                <div className="h-3 w-1/3 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded" />
                <div className="h-4 w-3/4 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded" />
                <div className="h-4 w-1/4 bg-[#ECE8E0] dark:bg-[#1B1B20] rounded" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <p className="text-sm text-[#6B6456] dark:text-[#A8A295] py-12 text-center">
            No pieces are currently available in this category.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
            {products.map((product) => (
              <article key={product.id} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => openProductModal(product)}
                  className="relative aspect-[4/5] w-full overflow-hidden bg-[#ECE8E0] dark:bg-[#1B1B20] rounded-md mb-4 text-left"
                >
                  <SafeImage
                    src={product.image_url}
                    alt={product.name}
                    fallbackLabel={product.name}
                    className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>
                <div className="flex items-center gap-2 text-xs text-[#6B6456] dark:text-[#A8A295] mb-1">
                  <span>{product.category_name}</span>
                  {product.is_new_arrival && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#8A681C] dark:text-[#D4B56A]">New arrival</span>
                    </>
                  )}
                  {product.stock_qty === 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#991B1B] dark:text-[#FCA5A5]">Sold out</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openProductModal(product)}
                  className="text-left text-sm font-semibold text-[#141416] dark:text-[#FAF9F6] hover:text-[#8A681C] dark:hover:text-[#D4B56A] transition-colors line-clamp-1 mb-1"
                >
                  {product.name}
                </button>
                <div className="flex items-center justify-between mt-auto pt-1">
                  <span className="font-mono text-sm tabular-nums text-[#141416] dark:text-[#FAF9F6]">
                    {formatRwf(product.price_rwf)}
                  </span>
                  <button
                    type="button"
                    disabled={product.stock_qty === 0}
                    onClick={() =>
                      addToCart(
                        product,
                        product.sizes[0] || 'M',
                        product.colors[0] || 'Obsidian Black'
                      )
                    }
                    className="text-xs font-medium text-[#0D0D0F] dark:text-[#D4B56A] underline underline-offset-4 hover:text-[#8A681C] dark:hover:text-[#FAF9F6] disabled:opacity-40 disabled:no-underline transition-colors"
                  >
                    {product.stock_qty === 0 ? 'Unavailable' : 'Add to bag'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* New Arrivals highlight strip */}
      <section id="new-arrivals" className="bg-[#F3F1EC] dark:bg-[#141418] border-y border-[#E5E1D8] dark:border-[#26252B] transition-colors">
        <div className="max-w-[1320px] mx-auto px-6 py-14 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="max-w-lg space-y-2">
            <p className="text-xs tracking-[0.16em] uppercase text-[#8A681C] dark:text-[#D4B56A]">Seasonal Release</p>
            <h3 className="font-serif text-3xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
              {products.filter((p) => p.is_new_arrival).length} new silhouettes ready for dispatch across Rwanda.
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-[#4A463E] dark:text-[#C7C3BA]">
            <div>
              <p className="font-mono text-lg font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] tabular-nums">24h</p>
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Huye–Butare delivery</p>
            </div>
            <div className="h-8 w-px bg-[#D8D3C8] dark:bg-[#2E2D35]" aria-hidden="true" />
            <div>
              <p className="font-mono text-lg font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] tabular-nums">MoMo &amp; Card</p>
              <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">Flexible payments</p>
            </div>
          </div>
        </div>
      </section>

      {/* Founder & CEO Spotlight */}
      <section id="founder" className="border-b border-[#E5E1D8] dark:border-[#26252B] transition-colors">
        <div className="max-w-[1320px] w-full mx-auto px-6 py-16 sm:py-20 grid md:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="md:col-span-5 lg:col-span-4">
            <div className="relative w-full max-w-[380px] aspect-[2/3] overflow-hidden rounded-md bg-[#E5E1D8] dark:bg-[#1B1B20]">
              <img
                src="/assets/aistudio/IMG_E0084_010cd373.JPG"
                alt="CEO of NJ STORE in a tailored double-breasted suit"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-[50%_24%]"
              />
            </div>
          </div>

          <div className="md:col-span-7 lg:col-span-8 space-y-5 max-w-xl">
            <p className="text-xs tracking-[0.18em] uppercase text-[#8A681C] dark:text-[#D4B56A]">
              Founder &amp; CEO · Huye–Butare
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] leading-[1.15] text-balance">
              Vision behind NJ STORE
            </h2>
            <p className="text-sm sm:text-base text-[#4A463E] dark:text-[#C7C3BA] leading-relaxed">
              Built in Huye–Butare with an eye for sharp double-breasted tailoring, curated footwear, and bespoke commissions made to stand out.
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 text-xs text-[#6B6456] dark:text-[#A8A295]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <MapPin className="w-3.5 h-3.5 text-[#8A681C] dark:text-[#D4B56A]" />
                Huye–Butare
              </span>
              <a
                href="https://instagram.com/nshut__i"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap"
              >
                <Instagram className="w-3.5 h-3.5 text-[#8A681C] dark:text-[#D4B56A]" />
                @nshut__i
              </a>
              <a
                href="https://wa.me/250793103336"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#8A681C] dark:text-[#D4B56A]" />
                0793103336
              </a>
              <a
                href="mailto:nshutidhodieu4@gmail.com"
                className="inline-flex items-center gap-1.5 hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] transition-colors whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5 text-[#8A681C] dark:text-[#D4B56A]" />
                nshutidhodieu4@gmail.com
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Custom Atelier Request Section */}
      <section id="custom-atelier" className="max-w-[1320px] w-full mx-auto px-6 py-16 sm:py-20">
        <div className="grid lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-5 relative min-h-[360px] rounded-md overflow-hidden bg-[#ECE8E0] dark:bg-[#1B1B20]">
            <img
              src="/src/assets/images/custom_couture_atelier_1797951164401.jpg"
              alt="NJ STORE bespoke tailoring studio"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F]/80 via-[#0D0D0F]/20 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-[#FAF9F6] space-y-1.5">
              <p className="text-xs tracking-[0.16em] uppercase text-[#B8933F]">Bespoke Service</p>
              <h3 className="font-serif text-2xl font-semibold">Custom Clothing Requests</h3>
              <p className="text-xs text-[#DCD8CF] leading-relaxed">
                Share inspiration imagery, measurements, and event dates directly with our tailoring team.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center">
            <h2 className="font-serif text-3xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] mb-2">
              Commission a Bespoke Piece
            </h2>
            <p className="text-sm text-[#6B6456] dark:text-[#A8A295] mb-6">
              Submissions appear immediately inside the NJ STORE Admin Panel for quote approval and WhatsApp consultation.
            </p>

            {custFeedback && (
              <div
                className={`mb-5 px-4 py-3 text-sm rounded-md border ${
                  custFeedback.ok
                    ? 'bg-[#F0FDF4] dark:bg-[#0F2418] border-[#BBF7D0] dark:border-[#1E462C] text-[#166534] dark:text-[#86EFAC]'
                    : 'bg-[#FEF2F2] dark:bg-[#2A1414] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                }`}
              >
                {custFeedback.msg}
              </div>
            )}

            <form onSubmit={handleCustomSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Your full name"
                className="bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md"
              />
              <input
                required
                type="email"
                value={custEmail}
                onChange={(e) => setCustEmail(e.target.value)}
                placeholder="Email address"
                className="bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md"
              />
              <input
                required
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="Phone / WhatsApp (+250...)"
                className="bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md"
              />
              <input
                required
                value={custGarment}
                onChange={(e) => setCustGarment(e.target.value)}
                placeholder="Garment type (e.g. Evening Gown, Suit)"
                className="bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md"
              />
              <input
                type="number"
                min={0}
                value={custBudget}
                onChange={(e) => setCustBudget(e.target.value)}
                placeholder="Estimated budget (RWF)"
                className="bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md"
              />
              <input
                type="date"
                value={custDate}
                onChange={(e) => setCustDate(e.target.value)}
                className="bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md text-[#4A463E] dark:text-[#C7C3BA]"
              />
              <textarea
                required
                rows={3}
                value={custDesc}
                onChange={(e) => setCustDesc(e.target.value)}
                placeholder="Describe fabric, silhouette, colour, and details..."
                className="sm:col-span-2 bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md resize-none"
              />
              <input
                value={custMeasurements}
                onChange={(e) => setCustMeasurements(e.target.value)}
                placeholder="Measurements (optional: bust, waist, hips, shoulder, length)"
                className="sm:col-span-2 bg-white dark:bg-[#141418] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3.5 py-2.5 text-sm rounded-md"
              />
              <div className="sm:col-span-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#4A463E] dark:text-[#C7C3BA] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] cursor-pointer border border-[#DFDBD2] dark:border-[#2C2B33] bg-white dark:bg-[#141418] px-3.5 py-2 rounded-md">
                  <Upload className="w-3.5 h-3.5 text-[#8A681C] dark:text-[#D4B56A]" />
                  <span>{custFile ? custFile.name : 'Attach inspiration image (JPG/PNG/WEBP)'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setCustFile(e.target.files?.[0] || null)}
                    className="sr-only"
                  />
                </label>

                <button
                  type="submit"
                  disabled={custBusy}
                  className="bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] disabled:opacity-60 text-[#FAF9F6] dark:text-[#0D0D0F] text-sm font-semibold px-6 py-2.5 rounded-md transition-colors whitespace-nowrap"
                >
                  {custBusy ? 'Submitting...' : 'Submit Custom Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Footer with Newsletter */}
      <footer className="mt-auto bg-[#0D0D0F] text-[#FAF9F6]">
        <div className="max-w-[1320px] mx-auto px-6 py-14 grid md:grid-cols-12 gap-10 border-b border-[#222228]">
          <div className="md:col-span-5 space-y-3">
            <span className="font-serif text-2xl tracking-[0.2em]">NJ STORE</span>
            <p className="text-xs text-[#ABA69C] leading-relaxed max-w-sm">
              Welcome to NJ STORE, based in Huye–Butare. From structured suiting and silk eveningwear to everyday sneakers and bespoke commissions, every piece is built to stand out.
            </p>
            <div className="flex flex-col gap-1.5 pt-1 text-xs text-[#C7C3BA]">
              <span className="inline-flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#B8933F]" />
                Huye–Butare, Rwanda
              </span>
              <a
                href="https://instagram.com/nshut__i"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 hover:text-[#FAF9F6] transition-colors w-fit"
              >
                <Instagram className="w-3.5 h-3.5 text-[#B8933F]" />
                @nshut__i
              </a>
              <a
                href="https://wa.me/250793103336"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 hover:text-[#FAF9F6] transition-colors w-fit"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#B8933F]" />
                WhatsApp: 0793103336
              </a>
              <a
                href="mailto:nshutidhodieu4@gmail.com"
                className="inline-flex items-center gap-2 hover:text-[#FAF9F6] transition-colors w-fit"
              >
                <Mail className="w-3.5 h-3.5 text-[#B8933F]" />
                nshutidhodieu4@gmail.com
              </a>
            </div>
          </div>
          <div className="md:col-span-4 space-y-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[#B8933F]">Private List</p>
            <form onSubmit={handleNewsletter} className="flex gap-2">
              <input
                type="email"
                required
                value={subEmail}
                onChange={(e) => setSubEmail(e.target.value)}
                placeholder="Enter your email"
                className="flex-1 min-w-0 bg-[#17171B] border border-[#2C2B33] focus:border-[#B8933F] focus:outline-none px-3.5 py-2 text-xs text-[#FAF9F6] rounded-md"
              />
              <button
                type="submit"
                className="bg-[#B8933F] hover:bg-[#C9A44F] text-[#0D0D0F] text-xs font-semibold px-4 py-2 rounded-md transition-colors whitespace-nowrap"
              >
                Join
              </button>
            </form>
            {subFeedback && (
              <p className={`text-xs ${subFeedback.ok ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}`}>
                {subFeedback.msg}
              </p>
            )}
          </div>
          <div className="md:col-span-3 flex flex-col md:items-end gap-2 text-xs text-[#C7C3BA]">
            <p className="text-xs uppercase tracking-[0.16em] text-[#B8933F] mb-1">Portal</p>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hover:text-[#FAF9F6] underline underline-offset-4 transition-colors"
            >
              Open Admin Dashboard
            </button>
            <span className="text-[#8E8980]">Huye–Butare, Rwanda</span>
          </div>
        </div>
        <div className="max-w-[1320px] mx-auto px-6 py-5 text-xs text-[#78746C] flex flex-wrap items-center justify-between gap-4">
          <span>© {new Date().getFullYear()} NJ STORE. All rights reserved.</span>
          <span>Prices shown in Rwandan Francs (RWF).</span>
        </div>
      </footer>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="bg-[#FAF9F6] dark:bg-[#141418] max-w-2xl w-full rounded-lg overflow-hidden grid sm:grid-cols-2 border border-[#E5E1D8] dark:border-[#2C2B33]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[3/4] sm:aspect-auto bg-[#ECE8E0] dark:bg-[#1B1B20]">
              <SafeImage
                src={selectedProduct.image_url}
                alt={selectedProduct.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex flex-col">
              <div className="flex items-start justify-between gap-3 mb-2">
                <span className="text-xs text-[#8A681C] dark:text-[#D4B56A]">{selectedProduct.category_name}</span>
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  aria-label="Close product view"
                  className="text-[#6B6456] dark:text-[#A8A295] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h3 className="font-serif text-2xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] mb-2">
                {selectedProduct.name}
              </h3>
              <p className="font-mono text-base font-medium tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6] mb-4">
                {formatRwf(selectedProduct.price_rwf)}
              </p>
              <p className="text-xs text-[#524E46] dark:text-[#C7C3BA] leading-relaxed mb-5">
                {selectedProduct.description}
              </p>

              {selectedProduct.sizes.length > 0 && (
                <div className="mb-4">
                  <p className="text-xs font-medium text-[#141416] dark:text-[#FAF9F6] mb-1.5">Size</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProduct.sizes.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        className={`px-3 py-1.5 text-xs border rounded-md transition-colors ${
                          selectedSize === size
                            ? 'bg-[#0D0D0F] dark:bg-[#B8933F] text-[#FAF9F6] dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-[#B8933F]'
                            : 'bg-white dark:bg-[#1B1B20] text-[#141416] dark:text-[#FAF9F6] border-[#DFDBD2] dark:border-[#2E2D35] hover:border-[#0D0D0F] dark:hover:border-[#D4B56A]'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedProduct.colors.length > 0 && (
                <div className="mb-6">
                  <p className="text-xs font-medium text-[#141416] dark:text-[#FAF9F6] mb-1.5">Colour</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProduct.colors.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        className={`px-3 py-1.5 text-xs border rounded-md transition-colors ${
                          selectedColor === color
                            ? 'bg-[#0D0D0F] dark:bg-[#B8933F] text-[#FAF9F6] dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-[#B8933F]'
                            : 'bg-white dark:bg-[#1B1B20] text-[#141416] dark:text-[#FAF9F6] border-[#DFDBD2] dark:border-[#2E2D35] hover:border-[#0D0D0F] dark:hover:border-[#D4B56A]'
                        }`}
                      >
                        {color}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-auto space-y-2">
                <p className="text-xs text-[#6B6456] dark:text-[#A8A295] tabular-nums">
                  {selectedProduct.stock_qty > 0
                    ? `${selectedProduct.stock_qty} in stock`
                    : 'Currently out of stock'}
                </p>
                <button
                  type="button"
                  disabled={selectedProduct.stock_qty <= 0}
                  onClick={() => addToCart(selectedProduct, selectedSize, selectedColor)}
                  className="w-full bg-[#0D0D0F] dark:bg-[#B8933F] hover:bg-[#222228] dark:hover:bg-[#C9A44F] disabled:opacity-40 text-[#FAF9F6] dark:text-[#0D0D0F] text-sm font-semibold py-3 rounded-md transition-colors"
                >
                  {selectedProduct.stock_qty > 0 ? 'Add to Shopping Bag' : 'Out of Stock'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shopping Bag Drawer */}
      {bagOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex justify-end"
          onClick={() => setBagOpen(false)}
        >
          <aside
            className="w-full max-w-md bg-[#FAF9F6] dark:bg-[#111115] h-full flex flex-col border-l border-[#E5E1D8] dark:border-[#26252B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E5E1D8] dark:border-[#26252B] flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                Shopping Bag ({cartCount})
              </h3>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label="Close bag"
                className="p-1 text-[#524E46] dark:text-[#A8A295] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 scrollbar-thin">
              {orderConfirmation ? (
                <div className="py-4 space-y-5">
                  <div className="text-center space-y-2">
                    <div className="w-10 h-10 rounded-full bg-[#F0FDF4] dark:bg-[#0F2418] text-[#166534] dark:text-[#86EFAC] flex items-center justify-center mx-auto">
                      <Check className="w-5 h-5" />
                    </div>
                    <h4 className="font-serif text-2xl font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                      Order Confirmed
                    </h4>
                    <p className="text-xs text-[#524E46] dark:text-[#C7C3BA]">
                      Reference <span className="font-mono font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">{orderConfirmation.orderNumber}</span>
                    </p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[#8A681C] dark:text-[#D4B56A]">
                      {formatRwf(orderConfirmation.totalRwf)}
                    </p>
                  </div>

                  {orderConfirmation.paymentMethod === 'Mobile Money (MTN MoMo)' && (
                    <div className="bg-white dark:bg-[#17171B] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                          <Smartphone className="w-4 h-4 text-[#B8933F]" />
                          Pay with MTN Mobile Money
                        </span>
                        <span className="text-[11px] font-medium text-[#8A681C] dark:text-[#D4B56A]">
                          {orderConfirmation.paymentStatus}
                        </span>
                      </div>

                      <div className="bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-[#E5E1D8] dark:border-[#26252B] rounded-md p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#6B6456] dark:text-[#A8A295]">MoMo Number ({momoAccountName})</span>
                          <button
                            type="button"
                            onClick={() => copyText(orderConfirmation.momoNumber, 'conf-num')}
                            className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0D0D0F] dark:text-[#FAF9F6] hover:text-[#8A681C] dark:hover:text-[#D4B56A]"
                          >
                            {orderConfirmation.momoNumber}
                            {copiedField === 'conf-num' ? (
                              <Check className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#6B6456] dark:text-[#A8A295]">Dial Code</span>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                buildUssdCode(orderConfirmation.momoNumber, orderConfirmation.totalRwf),
                                'conf-ussd'
                              )
                            }
                            className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#0D0D0F] dark:text-[#FAF9F6] hover:text-[#8A681C] dark:hover:text-[#D4B56A]"
                          >
                            {buildUssdCode(orderConfirmation.momoNumber, orderConfirmation.totalRwf)}
                            {copiedField === 'conf-ussd' ? (
                              <Check className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <a
                        href={`tel:*182*1*1*${orderConfirmation.momoNumber}*${Math.round(orderConfirmation.totalRwf)}%23`}
                        className="w-full inline-flex items-center justify-center gap-2 bg-[#0D0D0F] dark:bg-[#26252B] hover:bg-[#222228] dark:hover:bg-[#33313A] text-[#FAF9F6] text-xs font-medium py-2.5 rounded-md transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#B8933F]" />
                        Dial to Pay ({formatRwf(orderConfirmation.totalRwf)})
                      </a>

                      {proofMessage && (
                        <p
                          className={`text-xs px-3 py-2 rounded border ${
                            proofMessage.ok
                              ? 'bg-[#F0FDF4] dark:bg-[#0F2418] border-[#BBF7D0] dark:border-[#1E462C] text-[#166534] dark:text-[#86EFAC]'
                              : 'bg-[#FEF2F2] dark:bg-[#2A1414] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {proofMessage.text}
                        </p>
                      )}

                      {orderConfirmation.paymentStatus !== 'Paid' && (
                        <form onSubmit={handleSubmitMomoProof} className="space-y-2.5 pt-2 border-t border-[#EFECE5] dark:border-[#26252B]">
                          <p className="text-[11px] text-[#524E46] dark:text-[#C7C3BA] leading-relaxed">
                            After sending payment to <span className="font-mono font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">{orderConfirmation.momoNumber}</span>, enter your MoMo confirmation details below:
                          </p>
                          <input
                            required
                            value={proofPhone}
                            onChange={(e) => setProofPhone(e.target.value)}
                            placeholder="Phone number you paid from (e.g. 0788...)"
                            className="w-full bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-xs rounded-md"
                          />
                          <input
                            required
                            value={proofRef}
                            onChange={(e) => setProofRef(e.target.value)}
                            placeholder="MTN MoMo Transaction ID / Reference"
                            className="w-full bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] focus:border-[#0D0D0F] dark:focus:border-[#D4B56A] focus:outline-none px-3 py-2 text-xs font-mono rounded-md"
                          />
                          <button
                            type="submit"
                            disabled={proofBusy}
                            className="w-full bg-[#B8933F] hover:bg-[#C9A44F] disabled:opacity-60 text-[#0D0D0F] text-xs font-semibold py-2.5 rounded-md transition-colors"
                          >
                            {proofBusy
                              ? 'Submitting...'
                              : orderConfirmation.paymentStatus === 'Awaiting verification'
                                ? 'Update Payment Reference'
                                : 'Confirm Payment Sent'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => setBagOpen(false)}
                      className="text-xs font-medium text-[#524E46] dark:text-[#C7C3BA] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6] underline underline-offset-4"
                    >
                      Continue browsing
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <p className="text-sm text-[#6B6456] dark:text-[#A8A295] py-16 text-center">
                  Your shopping bag is currently empty.
                </p>
              ) : (
                <>
                  <div className="divide-y divide-[#E5E1D8] dark:divide-[#26252B]">
                    {cart.map((item, idx) => (
                      <div key={`${item.product.id}-${item.size}-${item.color}`} className="py-4 flex gap-3.5">
                        <SafeImage
                          src={item.product.image_url}
                          alt={item.product.name}
                          className="w-16 h-20 object-cover rounded bg-[#ECE8E0] dark:bg-[#1B1B20] shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-[#141416] dark:text-[#FAF9F6] truncate">
                            {item.product.name}
                          </p>
                          <p className="text-xs text-[#6B6456] dark:text-[#A8A295]">
                            {item.size} · {item.color}
                          </p>
                          <p className="font-mono text-xs tabular-nums text-[#141416] dark:text-[#FAF9F6] mt-1">
                            {formatRwf(item.product.price_rwf * item.quantity)}
                          </p>
                          <div className="flex items-center gap-3 mt-2">
                            <div className="inline-flex items-center border border-[#DFDBD2] dark:border-[#2C2B33] rounded">
                              <button
                                type="button"
                                onClick={() => updateCartQty(idx, -1)}
                                className="p-1 hover:bg-[#F3F1EC] dark:hover:bg-[#1F1E24] text-[#141416] dark:text-[#FAF9F6]"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 text-xs font-mono tabular-nums text-[#141416] dark:text-[#FAF9F6]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(idx, 1)}
                                className="p-1 hover:bg-[#F3F1EC] dark:hover:bg-[#1F1E24] text-[#141416] dark:text-[#FAF9F6]"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-[#991B1B] dark:text-[#FCA5A5] hover:opacity-75 p-1"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form id="checkout-form" onSubmit={handleCheckout} className="space-y-3 pt-4 border-t border-[#E5E1D8] dark:border-[#26252B]">
                    <p className="text-xs font-semibold text-[#141416] dark:text-[#FAF9F6]">Delivery details</p>
                    {checkoutError && (
                      <p className="text-xs text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2A1414] border border-[#FECACA] dark:border-[#7F1D1D] px-3 py-2 rounded">
                        {checkoutError}
                      </p>
                    )}
                    <input
                      required
                      value={checkoutName}
                      onChange={(e) => setCheckoutName(e.target.value)}
                      placeholder="Full name"
                      className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-xs rounded-md focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        required
                        type="email"
                        value={checkoutEmail}
                        onChange={(e) => setCheckoutEmail(e.target.value)}
                        placeholder="Email"
                        className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-xs rounded-md focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                      />
                      <input
                        required
                        value={checkoutPhone}
                        onChange={(e) => setCheckoutPhone(e.target.value)}
                        placeholder="Phone (+250...)"
                        className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-xs rounded-md focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        required
                        value={checkoutCity}
                        onChange={(e) => setCheckoutCity(e.target.value)}
                        placeholder="City"
                        className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-xs rounded-md focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                      />
                      <select
                        value={checkoutPayment}
                        onChange={(e) => setCheckoutPayment(e.target.value)}
                        className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] px-2.5 py-2 text-xs rounded-md focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                      >
                        <option>Mobile Money (MTN MoMo)</option>
                        <option>Airtel Money</option>
                        <option>Visa / Mastercard</option>
                        <option>Bank Transfer</option>
                        <option>Cash on Delivery</option>
                      </select>
                    </div>
                    <input
                      required
                      value={checkoutAddress}
                      onChange={(e) => setCheckoutAddress(e.target.value)}
                      placeholder="Street address"
                      className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-xs rounded-md focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                    />
                    <input
                      value={checkoutNotes}
                      onChange={(e) => setCheckoutNotes(e.target.value)}
                      placeholder="Order notes (optional)"
                      className="w-full bg-white dark:bg-[#17171B] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-3 py-2 text-xs rounded-md focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                    />

                    {checkoutPayment === 'Mobile Money (MTN MoMo)' && (
                      <div className="bg-white dark:bg-[#17171B] border border-[#E5E1D8] dark:border-[#2C2B33] rounded-md p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">
                            <Smartphone className="w-3.5 h-3.5 text-[#B8933F]" />
                            MTN MoMo Payment
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(momoNumber, 'chk-num')}
                            className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#8A681C] dark:text-[#D4B56A] hover:text-[#0D0D0F] dark:hover:text-[#FAF9F6]"
                          >
                            {momoNumber}
                            {copiedField === 'chk-num' ? (
                              <Check className="w-3 h-3 text-[#166534] dark:text-[#86EFAC]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        <p className="text-[11px] text-[#524E46] dark:text-[#C7C3BA] leading-relaxed">
                          Send <span className="font-mono font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">{formatRwf(cartTotal)}</span> to <span className="font-mono font-semibold text-[#0D0D0F] dark:text-[#FAF9F6]">{momoNumber}</span> ({momoAccountName}) or dial{' '}
                          <span className="font-mono text-[#0D0D0F] dark:text-[#FAF9F6]">{buildUssdCode(momoNumber, cartTotal)}</span>. You can enter your transaction ID now or right after placing your order.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            value={momoPayerPhone}
                            onChange={(e) => setMomoPayerPhone(e.target.value)}
                            placeholder="MoMo sender phone"
                            className="w-full bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-2.5 py-1.5 text-xs rounded focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                          />
                          <input
                            value={momoReference}
                            onChange={(e) => setMomoReference(e.target.value)}
                            placeholder="Transaction ID (opt.)"
                            className="w-full bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-[#DFDBD2] dark:border-[#2C2B33] text-[#141416] dark:text-[#FAF9F6] placeholder:text-[#8A8478] dark:placeholder:text-[#78746C] px-2.5 py-1.5 text-xs font-mono rounded focus:outline-none focus:border-[#0D0D0F] dark:focus:border-[#D4B56A]"
                          />
                        </div>
                      </div>
                    )}
                  </form>
                </>
              )}
            </div>

            {cart.length > 0 && !orderConfirmation && (
              <div className="px-6 py-4 border-t border-[#E5E1D8] dark:border-[#26252B] bg-white dark:bg-[#141418] space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#524E46] dark:text-[#C7C3BA]">Total</span>
                  <span className="font-mono font-semibold tabular-nums text-[#0D0D0F] dark:text-[#FAF9F6]">
                    {formatRwf(cartTotal)}
                  </span>
                </div>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={checkoutBusy}
                  className="w-full bg-[#B8933F] hover:bg-[#C9A44F] disabled:opacity-60 text-[#0D0D0F] font-semibold text-sm py-3 rounded-md transition-colors"
                >
                  {checkoutBusy ? 'Placing order...' : 'Complete Order'}
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
