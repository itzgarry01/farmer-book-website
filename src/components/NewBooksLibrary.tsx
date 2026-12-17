'use client';

import React, { useState } from 'react';
import { BookOpen, Download, Eye, CheckCircle2, Sparkles, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { NEW_PICTORIAL_BOOKS, BookItem } from '@/lib/booksCatalog';

interface NewBooksLibraryProps {
  onSelectBook: (book: BookItem) => void;
}

const LANG_FILTERS = ['All', 'English', 'Punjabi', 'Hindi', 'Tamil'] as const;

export default function NewBooksLibrary({ onSelectBook }: NewBooksLibraryProps) {
  const [selectedLang, setSelectedLang] = useState<string>('All');
  const [previewBook, setPreviewBook] = useState<BookItem | null>(null);
  const [previewIdx, setPreviewIdx] = useState<number>(0);

  const visibleBooks =
    selectedLang === 'All'
      ? NEW_PICTORIAL_BOOKS
      : NEW_PICTORIAL_BOOKS.filter((b) => b.language === selectedLang);

  const openPreview = (book: BookItem) => {
    setPreviewBook(book);
    setPreviewIdx(0);
  };

  return (
    <section id="new-books" className="py-14 sm:py-20 bg-white border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <div className="inline-flex items-center gap-1.5 bg-emerald-100 border border-emerald-300 text-emerald-900 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3">
            <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
            <span>ਨਵੀਂ 42-ਪੰਨਿਆਂ ਦੀ ਸਚਿੱਤਰ ਖੇਤੀਬਾੜੀ ਲਾਇਬ੍ਰੇਰੀ • New Edition</span>
          </div>
          <h2 className="font-gurmukhi font-black text-2xl sm:text-3xl md:text-4xl text-farm-950 mb-3">
            5 ਨਵੀਆਂ ਖੇਤੀਬਾੜੀ ਤੇ ਸਰਕਾਰੀ ਯੋਜਨਾ ਕਿਤਾਬਾਂ — ਸਿਰਫ਼ ₹22 ਹਰੇਕ
          </h2>
          <p className="font-gurmukhi text-stone-600 text-sm sm:text-base leading-relaxed">
            English, ਪੰਜਾਬੀ, हिन्दी ਅਤੇ தமிழ் ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ 42-42 ਰੰਗਦਾਰ ਪੰਨਿਆਂ ਦੀਆਂ HD PDF ਕਿਤਾਬਾਂ। ਆਪਣੀ ਪਸੰਦ ਦੀ ਕਿਤਾਬ ਚੁਣੋ ਤੇ ਤੁਰੰਤ ਡਾਊਨਲੋਡ ਕਰੋ।
          </p>

          {/* Language Filter Tabs */}
          <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-2 bg-stone-100 p-1.5 rounded-2xl border border-stone-200">
            {LANG_FILTERS.map((lang) => {
              const active = selectedLang === lang;
              const label =
                lang === 'All'
                  ? `ਸਾਰੀਆਂ (${NEW_PICTORIAL_BOOKS.length})`
                  : lang === 'Punjabi'
                  ? 'ਪੰਜਾਬੀ'
                  : lang === 'Hindi'
                  ? 'हिन्दी'
                  : lang === 'Tamil'
                  ? 'தமிழ்'
                  : 'English (2)';
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSelectedLang(lang)}
                  className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    active
                      ? 'bg-farm-700 text-white shadow-sm'
                      : 'text-stone-600 hover:text-farm-900 hover:bg-white/70'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Books Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {visibleBooks.map((book) => (
            <div
              key={book.id}
              className="flex flex-col bg-stone-50 rounded-3xl border border-stone-200 overflow-hidden shadow-sm hover:shadow-xl hover:border-emerald-300 transition-all"
            >
              {/* Cover Image */}
              <div
                onClick={() => openPreview(book)}
                className="relative bg-gradient-to-b from-emerald-50 to-stone-100 p-4 flex items-center justify-center cursor-pointer group border-b border-stone-200"
              >
                <span className="absolute top-3 left-3 z-10 bg-farm-800 text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow">
                  {book.badge}
                </span>
                <span className="absolute top-3 right-3 z-10 bg-amber-400 text-amber-950 text-xs font-black px-2.5 py-1 rounded-full shadow">
                  ₹{book.price}
                </span>
                <img
                  src={book.coverImage}
                  alt={book.title}
                  loading="lazy"
                  className="h-64 w-auto object-contain rounded-xl shadow-md group-hover:scale-[1.03] transition-transform"
                />
                <div className="absolute bottom-3 right-3 bg-white/95 text-farm-900 text-[11px] font-bold px-2.5 py-1 rounded-lg border border-stone-300 flex items-center gap-1 shadow-sm">
                  <Eye className="w-3.5 h-3.5 text-farm-700" />
                  <span>Preview</span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 flex-1 flex flex-col">
                <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide mb-1 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{book.languageNative} • {book.pages} Pages PDF ({book.fileSizeLabel})</span>
                </div>

                <h3 className="font-gurmukhi font-black text-lg text-farm-950 leading-snug mb-1.5">
                  {book.title}
                </h3>

                <p className="text-xs text-stone-600 leading-relaxed mb-4 line-clamp-2">
                  {book.subtitle}
                </p>

                <ul className="space-y-1.5 mb-5 flex-1">
                  {book.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-stone-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                {/* Price + Buy CTA */}
                <div className="pt-4 border-t border-stone-200 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-farm-900">₹{book.price}</span>
                      <span className="text-xs text-stone-400 line-through">₹{book.originalPrice}</span>
                    </div>
                    <div className="text-[10px] font-semibold text-emerald-700">Instant HD PDF</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectBook(book)}
                    className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-farm-700 to-farm-800 hover:from-farm-800 hover:to-farm-900 text-white font-gurmukhi font-bold text-sm py-3 px-4 rounded-xl shadow-md hover:shadow-lg transition-all active:scale-[0.98]"
                  >
                    <Download className="w-4 h-4 text-amber-300" />
                    <span>ਖਰੀਦੋ (₹{book.price})</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Look Inside Preview Modal */}
      {previewBook && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl border border-stone-200 flex flex-col max-h-[90vh]">
            <div className="bg-farm-900 text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="font-bold text-sm sm:text-base truncate">{previewBook.title}</h4>
                <p className="text-xs text-amber-300">
                  {previewBook.previewPages[previewIdx]?.label} • {previewBook.pages} Pages • ₹{previewBook.price}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBook(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative flex-1 bg-stone-100 p-4 flex items-center justify-center overflow-auto">
              <img
                src={previewBook.previewPages[previewIdx]?.src}
                alt={previewBook.title}
                className="max-h-[62vh] w-auto object-contain rounded-xl shadow-lg"
              />
              <button
                type="button"
                onClick={() =>
                  setPreviewIdx((p) => (p === 0 ? previewBook.previewPages.length - 1 : p - 1))
                }
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-farm-900 shadow-lg flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setPreviewIdx((p) => (p === previewBook.previewPages.length - 1 ? 0 : p + 1))
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-farm-900 shadow-lg flex items-center justify-center"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-stone-200 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1.5">
                {previewBook.previewPages.map((pg, idx) => (
                  <button
                    key={pg.src}
                    type="button"
                    onClick={() => setPreviewIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      idx === previewIdx
                        ? 'bg-farm-700 text-white border-farm-700'
                        : 'bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200'
                    }`}
                  >
                    {pg.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const chosen = previewBook;
                  setPreviewBook(null);
                  onSelectBook(chosen);
                }}
                className="flex items-center gap-2 bg-farm-700 hover:bg-farm-800 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow"
              >
                <Download className="w-4 h-4 text-amber-300" />
                <span>ਹੁਣੇ ਖਰੀਦੋ (₹{previewBook.price})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
