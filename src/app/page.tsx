'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Hero from '@/components/Hero';
import NewBooksLibrary from '@/components/NewBooksLibrary';
import BookPreviewCarousel from '@/components/BookPreviewCarousel';
import ChapterBreakdown from '@/components/ChapterBreakdown';
import ValueComparison from '@/components/ValueComparison';
import FarmerTestimonials from '@/components/FarmerTestimonials';
import FAQ from '@/components/FAQ';
import StickyBuyBar from '@/components/StickyBuyBar';
import CheckoutModal from '@/components/CheckoutModal';
import Footer from '@/components/Footer';
import { DEFAULT_BOOK, BookItem } from '@/lib/booksCatalog';

function ReturnUrlHandler({ onPaymentSuccess }: { onPaymentSuccess: (orderData: any) => void }) {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('order_id');
  const bookId = searchParams.get('book_id');

  useEffect(() => {
    if (orderId) {
      const qs = `order_id=${encodeURIComponent(orderId)}${bookId ? `&book_id=${encodeURIComponent(bookId)}` : ''}`;
      fetch(`/api/verify-order?${qs}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.isPaid) {
            onPaymentSuccess(data);
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', '/');
            }
          }
        })
        .catch((err) => console.error('Verification error:', err));
    }
  }, [orderId, bookId, onPaymentSuccess]);

  return null;
}

export default function HomePage() {
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [verifiedOrderData, setVerifiedOrderData] = useState<any>(null);
  const [selectedBook, setSelectedBook] = useState<BookItem>(DEFAULT_BOOK);
  const [modalKey, setModalKey] = useState(0);

  const handleOpenCheckout = (book?: BookItem) => {
    setSelectedBook(book || DEFAULT_BOOK);
    setVerifiedOrderData(null);
    setModalKey((prev) => prev + 1);
    setIsCheckoutOpen(true);
  };

  const handleCloseCheckout = () => {
    setIsCheckoutOpen(false);
    setVerifiedOrderData(null);
  };

  const handlePaymentSuccess = (data: any) => {
    setVerifiedOrderData(data);
    setModalKey((prev) => prev + 1);
    setIsCheckoutOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-slate-800">
      {/* Return URL Handler for Cashfree callback */}
      <Suspense fallback={null}>
        <ReturnUrlHandler onPaymentSuccess={handlePaymentSuccess} />
      </Suspense>

      {/* Navbar with Sticky Announcement Ribbon */}
      <Navbar onBuyClick={() => handleOpenCheckout(DEFAULT_BOOK)} />

      {/* Main Content Sections */}
      <main className="flex-1">
        {/* Hero Section with 3D Book Cover & CTA */}
        <Hero onBuyClick={() => handleOpenCheckout(DEFAULT_BOOK)} />

        {/* New 5-Book 42-Page Multi-Language Library (All ₹22) */}
        <NewBooksLibrary onSelectBook={(book) => handleOpenCheckout(book)} />

        {/* Interactive Look Inside Preview Carousel with Real Page Spreads */}
        <BookPreviewCarousel onBuyClick={() => handleOpenCheckout(DEFAULT_BOOK)} />

        {/* Complete 40-Page Curriculum & Chapter Breakdown */}
        <ChapterBreakdown />

        {/* Value Proposition & Acre Savings Calculator */}
        <ValueComparison onBuyClick={() => handleOpenCheckout(DEFAULT_BOOK)} />

        {/* Verified Punjabi Farmer Reviews & Testimonials */}
        <FarmerTestimonials />

        {/* Frequently Asked Questions */}
        <FAQ />
      </main>

      {/* Sticky Bottom Purchase Bar */}
      <StickyBuyBar onBuyClick={() => handleOpenCheckout(DEFAULT_BOOK)} />

      {/* Checkout & Instant Digital PDF Delivery Modal */}
      {isCheckoutOpen && (
        <CheckoutModal 
          key={modalKey}
          isOpen={isCheckoutOpen} 
          onClose={handleCloseCheckout} 
          initialOrderData={verifiedOrderData}
          selectedBook={selectedBook}
        />
      )}

      {/* Footer */}
      <Footer onBuyClick={() => handleOpenCheckout(DEFAULT_BOOK)} />
    </div>
  );
}
