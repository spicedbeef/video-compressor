'use client';

import { useEffect } from 'react';
import siteConfig from '../../lib/site-config.json';
import { mayReport } from '../../lib/shipsite-events';

type Tags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src: string; domain: string };
};
type Clarity = ((...args: unknown[]) => void) & { q?: IArguments[] };
let loaded = false;

export default function VisitorTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== 'production' || loaded || !mayReport()) return;
    const tags: Tags | undefined = siteConfig.analyticsTags;
    if (!tags) return;
    loaded = true;
    const { ga4, clarity, gtm, cloudflare, plausible } = tags;
    const w = window as Window & {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
      clarity?: Clarity;
    };
    function load(src: string, attributes: Record<string, string> = {}, retry = true) {
      if (Array.from(document.scripts).some(script => script.src === src)) return;
      const script = document.createElement('script');
      script.async = true;
      script.src = src;
      for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
      // Keep one stable tag per vendor, even when the initial request fails.
      // Retry on the same schedule without queuing another page view.
      if (retry) script.onerror = () => {
        window.setTimeout(() => {
          if (!mayReport() || !script.isConnected) return;
          script.remove();
          load(src, attributes, false);
        }, 1500);
      };
      document.head.appendChild(script);
    }
    if (ga4) {
      w.dataLayer ||= [];
      w.gtag = function () { w.dataLayer!.push(arguments); };
      w.gtag('js', new Date());
      w.gtag('config', ga4);
      load(`https://www.googletagmanager.com/gtag/js?id=${ga4}`);
    }
    if (clarity) {
      w.clarity ||= function () { (w.clarity!.q ||= []).push(arguments); };
      load(`https://www.clarity.ms/tag/${clarity}`);
    }
    if (gtm) {
      w.dataLayer ||= [];
      w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      load(`https://www.googletagmanager.com/gtm.js?id=${gtm}`);
    }
    if (cloudflare) load('https://static.cloudflareinsights.com/beacon.min.js', {
      'data-cf-beacon': JSON.stringify({ token: cloudflare }),
    });
    if (plausible?.src && plausible.domain) {
      try {
        if (new URL(plausible.src).protocol === 'https:') {
          load(plausible.src, { 'data-domain': plausible.domain });
        }
      } catch {
        // Ignore an invalid configured URL without affecting other vendors.
      }
    }
  }, []);
  return null;
}
