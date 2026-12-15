import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Farmer Card Admin — Live Dashboard',
  description: 'Live sales analytics, daily card audit, PDF inspector & backend health monitor',
  manifest: '/admin-manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Card Admin',
  },
};

export const viewport: Viewport = {
  themeColor: '#064E3B',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F4F6F5] text-slate-900 antialiased selection:bg-emerald-200">
      <link rel="manifest" href="/admin-manifest.json" />
      <link rel="apple-touch-icon" href="/extension/icons/icon512.png" />
      {children}
    </div>
  );
}
