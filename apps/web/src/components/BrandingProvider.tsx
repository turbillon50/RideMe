'use client';

import { ReactNode, useEffect } from 'react';

export type BrandingConfig = {
  app_name: string;
  primary_color: string;
  accent_color: string;
  logo_url: string;
  icon_url: string;
  theme: 'dark' | 'light';
};

const DEFAULT_BRANDING: BrandingConfig = {
  app_name: 'RideMe',
  primary_color: '#C6F432',
  accent_color: '#E4F53A',
  logo_url: '/brand/hero.jpg',
  icon_url: '/brand/icon-192.png',
  theme: 'dark',
};

function readCookie(name: string) {
  return document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.split('=')[1];
}

export function applyTheme(_theme: 'dark' | 'light') {
  // Un solo tema: negro absoluto (Luis 8-dic-2026). Se ignora lo guardado antes.
  document.documentElement.classList.add('dark');
  document.documentElement.classList.remove('light');
  try { localStorage.setItem('rideme_theme', 'dark'); localStorage.setItem('rideme-theme', 'dark'); } catch {}
  document.cookie = `rideme_theme=dark; path=/; max-age=31536000; SameSite=Lax`;
}

export function applyBranding(branding: BrandingConfig) {
  const root = document.documentElement;
  root.style.setProperty('--brand-primary', branding.primary_color);
  root.style.setProperty('--brand-accent', branding.accent_color);
  root.style.setProperty('--accent', branding.primary_color);
  root.style.setProperty('--secondary', branding.accent_color);
  root.style.setProperty('--gradient-cta', `linear-gradient(135deg, ${branding.primary_color}, ${branding.accent_color})`);

  
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const savedTheme = localStorage.getItem('rideme_theme') || localStorage.getItem('rideme-theme') || readCookie('rideme_theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      applyTheme(savedTheme);
    }

    let cancelled = false;
    fetch('/api/branding', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const branding = { ...DEFAULT_BRANDING, ...(data.branding ?? {}) } as BrandingConfig;
        applyBranding(branding);
        const preferred = localStorage.getItem('rideme_theme') || localStorage.getItem('rideme-theme') || readCookie('rideme_theme') || branding.theme;
        applyTheme(preferred === 'light' ? 'light' : 'dark');
      })
      .catch(() => {
        if (!cancelled) applyBranding(DEFAULT_BRANDING);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <>{children}</>;
}
