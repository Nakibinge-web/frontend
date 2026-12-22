import { useEffect } from 'react';

export const SITE_URL = 'https://catalogplus.app';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;
export const DEFAULT_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const PAGE_SCHEMA_ID = 'catalogplus-page-schema';

function upsertMeta(attrName, attrValue, content) {
  if (typeof document === 'undefined' || !content) return;
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href) {
  if (typeof document === 'undefined' || !href) return;
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function normalizeCanonicalUrl(pathOrUrl) {
  if (!pathOrUrl) {
    if (typeof window !== 'undefined' && window.location?.pathname) {
      const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
      return `${SITE_URL}${cleanPath}`;
    }
    return `${SITE_URL}/`;
  }
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  const trimmed = normalized === '/' ? '/' : normalized.replace(/\/+$/, '');
  return `${SITE_URL}${trimmed}`;
}

export function buildBreadcrumbSchema(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: normalizeCanonicalUrl(item.path || item.url),
    })),
  };
}

export function buildFaqSchema(faqs) {
  if (!Array.isArray(faqs) || faqs.length === 0) return null;
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.a,
      },
    })),
  };
}

export function buildHowToSchema({ name, description, steps }) {
  if (!Array.isArray(steps) || steps.length === 0) return null;
  return {
    '@type': 'HowTo',
    name,
    description,
    step: steps.map((step, idx) => ({
      '@type': 'HowToStep',
      position: idx + 1,
      name: step.title,
      text: step.desc,
    })),
  };
}

function setPageJsonLd(jsonLd) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(PAGE_SCHEMA_ID);
  if (!jsonLd) {
    if (existing) existing.remove();
    return;
  }
  const nodes = Array.isArray(jsonLd) ? jsonLd.filter(Boolean) : [jsonLd];
  if (nodes.length === 0) {
    if (existing) existing.remove();
    return;
  }
  const payload =
    nodes.length === 1 && nodes[0]['@context']
      ? nodes[0]
      : {
          '@context': 'https://schema.org',
          '@graph': nodes.map((node) => {
            const copy = { ...node };
            delete copy['@context'];
            return copy;
          }),
        };

  let script = existing;
  if (!script) {
    script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = PAGE_SCHEMA_ID;
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

/**
 * Set document title, description, canonical, robots, Open Graph, Twitter Card,
 * and optional route-level Schema.org JSON-LD structured data dynamically.
 */
export function setPageMeta(title, description, options = {}) {
  if (typeof document === 'undefined') return;

  const {
    path,
    canonical,
    robots = DEFAULT_ROBOTS,
    ogType = 'website',
    image = DEFAULT_OG_IMAGE,
    keywords,
    jsonLd,
    breadcrumbs,
  } = options || {};

  const canonicalUrl = normalizeCanonicalUrl(canonical || path);

  if (title) {
    document.title = title;
    upsertMeta('property', 'og:title', title);
    upsertMeta('name', 'twitter:title', title);
  }

  if (description) {
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:description', description);
    upsertMeta('name', 'twitter:description', description);
  }

  if (keywords) {
    upsertMeta('name', 'keywords', keywords);
  }

  upsertMeta('name', 'robots', robots);
  upsertCanonical(canonicalUrl);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:site_name', 'Catalog Plus');
  upsertMeta('property', 'og:locale', 'en_UG');
  upsertMeta('property', 'og:image', image);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:image', image);

  const schemaNodes = [];
  if (jsonLd) {
    if (Array.isArray(jsonLd)) {
      schemaNodes.push(...jsonLd.filter(Boolean));
    } else {
      schemaNodes.push(jsonLd);
    }
  }
  if (breadcrumbs && breadcrumbs.length > 0) {
    schemaNodes.push(buildBreadcrumbSchema(breadcrumbs));
  }
  setPageJsonLd(schemaNodes.length > 0 ? schemaNodes : null);
}

/**
 * React hook for per-route SEO & Answer Engine Optimization (AEO) metadata.
 */
export function usePageMeta(title, description, options = {}) {
  const optionsKey = JSON.stringify(options || {});
  useEffect(() => {
    setPageMeta(title, description, options);
    return () => {
      // Clear route-specific schema when navigating away to avoid stale structured data
      setPageJsonLd(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, optionsKey]);
}

export default usePageMeta;
