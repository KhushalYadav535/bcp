import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono, Noto_Sans_Devanagari } from 'next/font/google';
import './globals.css';
import { PortalProvider } from '@/context/PortalContext';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700', '800'],
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  variable: '--font-hi',
  weight: ['400', '500', '600', '700'],
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'Branch Compliance Portal | RBI Regulatory Governance',
  description:
    'Perpetual RBI compliance register, geo-stamped evidence forensics, maker-checker governance, and audit portal.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${devanagari.variable} ${mono.variable}`}
    >
      <body className="min-h-screen antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <PortalProvider>{children}</PortalProvider>
      </body>
    </html>
  );
}
