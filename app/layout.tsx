import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Outfit } from 'next/font/google';
import './globals.css';
import { AppProviders } from '@/components/shell/AppProviders';
import { Stage } from '@/components/shell/Stage';
import { SITE } from '@/config/site';
import { siteUrl } from '@/lib/utils';

// Outfit for headlines, Inter for reading, JetBrains Mono for small data labels.
const display = Outfit({ subsets: ['latin'], variable: '--ff-display', display: 'swap' });
const sans = Inter({ subsets: ['latin'], variable: '--ff-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--ff-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SITE.name} — ${SITE.tagline}`, template: `%s — ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.author }],
  creator: SITE.author,
  openGraph: {
    type: 'website',
    siteName: SITE.name,
    title: SITE.name,
    description: SITE.description,
  },
  twitter: { card: 'summary_large_image', title: SITE.name, description: SITE.description },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#050505',
  width: 'device-width',
  initialScale: 1,
};

/**
 * Runs before first paint. Dark is the default; a saved light theme switches it off.
 * Also marks repeat visits so the intro loader never flashes again in the same session.
 */
const BOOT = `try{var d=document.documentElement,s=JSON.parse(localStorage.getItem('cinesphere-ui')||'{}');if(!(s&&s.version>=2&&s.state&&s.state.theme==='day'))d.classList.add('dark');if(sessionStorage.getItem('cinesphere-intro')||matchMedia('(prefers-reduced-motion: reduce)').matches)d.classList.add('intro-done')}catch(e){document.documentElement.classList.add('dark')}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <style>{`.intro-done #intro{display:none!important}`}</style>
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[300] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent"
        >
          Skip to content
        </a>
        <AppProviders>
          {/* The whole site is one persistent stage; routes only carry metadata. */}
          <Suspense fallback={null}>
            <Stage />
          </Suspense>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
