'use client';

import { useEffect } from 'react';
import config from '../../lib/site-config.json';
import { mayReport } from '../../lib/shipsite-events';

type Tags = { ga4?: string; plausible?: { src: string; domain: string } };

export default function VisitorTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== 'production' || !mayReport()) return;
    const { ga4, plausible } = (config as { analyticsTags?: Tags }).analyticsTags ?? {};
    function load(src: string, domain?: string) {
      const script = document.createElement('script');
      script.async = true;
      script.src = src;
      if (domain) script.dataset.domain = domain;
      document.head.appendChild(script);
    }
    if (plausible && !document.querySelector('script[data-domain]')) {
      load(plausible.src, plausible.domain);
    }
    const w = window as Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
    if (ga4 && /^G-[A-Z0-9]+$/.test(ga4) && !w.gtag) {
      const queue = w.dataLayer ??= [];
      w.gtag = function () { queue.push(arguments); };
      w.gtag('js', new Date());
      // SiteEvents mounts first, before gtag can receive its initial page_view.
      w.gtag('config', ga4);
      load(`https://www.googletagmanager.com/gtag/js?id=${ga4}`);
    }
  }, []);
  return null;
}
