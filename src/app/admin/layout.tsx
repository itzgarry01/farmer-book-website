import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Farmer Card Studio — Live Admin Dashboard',
  description: 'Live sales analytics, stopped attempts, card PDF inspector & backend health monitor',
  manifest: '/admin-manifest.json',
  robots: {
    index: false,
    follow: false,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Card Studio',
  },
};

export const viewport: Viewport = {
  themeColor: '#FDFBF7',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="min-h-screen antialiased"
      style={{
        background: '#FDFBF7',
        color: '#3D342F',
      }}
    >
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link
        href="https://fonts.googleapis.com/css2?family=Nunito:wght@500;600;700;800;900&display=swap"
        rel="stylesheet"
      />
      <link rel="manifest" href="/admin-manifest.json" />
      <link rel="apple-touch-icon" href="/extension/icons/icon512.png" />
      <link rel="icon" type="image/png" href="/extension/icons/icon128.png" />
      {children}
    </div>
  );
}
