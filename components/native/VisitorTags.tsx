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
    function load(src: string, token?: string, retry = false) {
      const script = document.createElement('script');
      script.async = true;
      script.src = src;
      if (token) script.setAttribute('data-cf-beacon', JSON.stringify({ token }));
      // The mount guard prevents a second effect, even if the initial request fails.
      if (retry) script.onerror = () => {
        script.remove();
        window.setTimeout(() => {
          if (mayReport()) load(src, token);
        }, 1500);
      };
      document.head.appendChild(script);
    }
    if (plausible?.src && plausible.domain) {
      // A failed fetch must not leave Plausible disabled by the page-wide loaded guard.
      const loadPlausible = (retry: boolean) => {
        const script = document.createElement('script');
        script.defer = true;
        script.setAttribute('data-domain', plausible.domain);
        script.src = plausible.src;
        if (retry) script.onerror = () => {
          script.remove();
          window.setTimeout(() => {
            if (mayReport()) loadPlausible(false);
          }, 1500);
        };
        document.head.appendChild(script);
      };
      loadPlausible(true);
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
      load(`https://www.clarity.ms/tag/${clarity}`, undefined, true);
    }
    if (gtm) {
      w.dataLayer ||= [];
      w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      load(`https://www.googletagmanager.com/gtm.js?id=${gtm}`);
    }
    if (cloudflare) load('https://static.cloudflareinsights.com/beacon.min.js', cloudflare);
  }, []);
  return null;
}
