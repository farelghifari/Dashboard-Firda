import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Credit Card Business Control Tower | Bank Mandiri Region VII / Jawa 2',
  description:
    'Enterprise Credit Card Acquisition Control, Transaction Monitoring, BI & Forecasting Platform — PT Bank Mandiri (Persero) Tbk Region VII / Jawa 2',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased">{children}</body>
    </html>
  );
}
