import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Farmer Card Admin — Live Monitor',
  description: 'Daily Farmer Card progress, PDF inspector & alert dashboard',
  manifest: '/admin-manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Card Admin',
  },
};

export const viewport: Viewport = {
  themeColor: '#166534',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <link rel="manifest" href="/admin-manifest.json" />
      <link rel="apple-touch-icon" href="/extension/icons/icon512.png" />
      {children}
    </div>
  );
}
