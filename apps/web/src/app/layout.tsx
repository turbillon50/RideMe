import './globals.css';
import { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { esMX } from '@clerk/localizations';
import { Providers } from './providers';
import { Splash } from '@/components/Splash';
import { Hapticos } from '@/components/Hapticos';
import { Actualizar } from '@/components/sistema/Actualizar';
import { Letra } from '@/components/Letra';
import { AmarrarLlave } from '@/components/AmarrarLlave';

export const metadata = {
  title: 'RideMe — Tú pones la tarifa',
  description: 'Plataforma de viajes donde el pasajero propone el precio y el chofer decide. Sin tarifa dinámica.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#000000',
};

const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
const clerkEnabled = /^pk_(test|live)_/.test(pk) && !/placeholder|REPLACE|xxx|^pk_test_demo$/i.test(pk);

export default function RootLayout({ children }: { children: ReactNode }) {
  const tree = (
    <html lang="es" className="dark">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
  (function(){
    try {
      var t = 'dark'; // RideMe vive en negro absoluto (Luis 8-dic-2026): un solo tema, estable en todas partes
      document.documentElement.classList.remove('dark','light');
      document.documentElement.classList.add(t);
    } catch(e) {}
  })();
`,
          }}
        />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="RideMe" />
        <meta name="theme-color" content="#000000" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/brand/icon.svg" type="image/svg+xml" />
        <link rel="icon" href="/brand/icon-192.png" sizes="192x192" />
        <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png" />
      </head>
      <body className="min-h-screen bg-background text-foreground">
        <Splash />
        <Hapticos />
        <Actualizar />
        <Letra />
        {clerkEnabled && <AmarrarLlave />}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
  return clerkEnabled ? <ClerkProvider localization={esMX} signInUrl="/sign-in" signUpUrl="/sign-up" signInFallbackRedirectUrl="/app" signUpFallbackRedirectUrl="/bienvenida">{tree}</ClerkProvider> : tree;
}
