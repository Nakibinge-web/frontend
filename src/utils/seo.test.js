import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import { describe, test, expect, beforeEach } from 'vitest';
import LandingPage from '../pages/marketing/LandingPage';
import PricingPage from '../pages/marketing/PricingPage';
import HowItWorksPage from '../pages/marketing/HowItWorksPage';
import CheckoutPage from '../pages/marketing/CheckoutPage';
import { PAGE_SCHEMA_ID, SITE_URL, normalizeCanonicalUrl } from './seo';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(currentDir, '../..');

describe('SEO and Answer Engine Optimization (AEO)', () => {
  beforeEach(() => {
    window.scrollTo = () => {};
    Element.prototype.scrollIntoView = () => {};
    document.head.innerHTML = '';
  });

  test('static crawler, sitemap, llms.txt, llms-full.txt, headers, and og-image files exist and are well-formed', () => {
    const robots = fs.readFileSync(path.join(frontendRoot, 'public/robots.txt'), 'utf8');
    expect(robots).toContain('Sitemap: https://catalogplus.app/sitemap.xml');
    expect(robots).toContain('User-agent: OAI-SearchBot');
    expect(robots).toContain('User-agent: PerplexityBot');
    expect(robots).toContain('User-agent: ClaudeBot');
    expect(robots).toContain('Disallow: /overview');

    const sitemap = fs.readFileSync(path.join(frontendRoot, 'public/sitemap.xml'), 'utf8');
    expect(sitemap).toContain('<loc>https://catalogplus.app/</loc>');
    expect(sitemap).toContain('<loc>https://catalogplus.app/pricing</loc>');
    expect(sitemap).toContain('<loc>https://catalogplus.app/how-it-works</loc>');
    expect(sitemap).toContain('<loc>https://catalogplus.app/contact</loc>');
    expect(sitemap).toContain('<loc>https://catalogplus.app/terms</loc>');
    expect(sitemap).toContain('<loc>https://catalogplus.app/privacy</loc>');

    const llms = fs.readFileSync(path.join(frontendRoot, 'public/llms.txt'), 'utf8');
    expect(llms).toContain('Catalog Plus');
    expect(llms).toContain('Uganda');
    expect(llms).toContain('MTN Mobile Money');
    expect(llms).toContain('https://catalogplus.app/llms-full.txt');

    const llmsFull = fs.readFileSync(path.join(frontendRoot, 'public/llms-full.txt'), 'utf8');
    expect(llmsFull).toContain('Kampala, Uganda');
    expect(llmsFull).toContain('UGX');
    expect(llmsFull).toMatch(/30-day free trial/i);

    const headers = fs.readFileSync(path.join(frontendRoot, 'public/_headers'), 'utf8');
    expect(headers).toContain('/llms.txt');
    expect(headers).toContain('/sitemap.xml');

    const ogStat = fs.statSync(path.join(frontendRoot, 'public/og-image.png'));
    expect(ogStat.size).toBeGreaterThan(20000);
  });

  test('index.html ships valid base Schema.org JSON-LD, Open Graph, canonical, and noscript AEO fallback', () => {
    const html = fs.readFileSync(path.join(frontendRoot, 'index.html'), 'utf8');
    expect(html).toContain('<link rel="canonical" href="https://catalogplus.app/" />');
    expect(html).toContain('property="og:image" content="https://catalogplus.app/og-image.png"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('name="geo.region" content="UG"');
    expect(html).toContain('href="https://catalogplus.app/llms.txt"');

    const match = html.match(/<script type="application\/ld\+json" id="catalogplus-base-schema">([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    const parsed = JSON.parse(match[1]);
    expect(parsed['@context']).toBe('https://schema.org');
    const types = parsed['@graph'].map((n) => n['@type']);
    expect(types).toEqual(expect.arrayContaining(['Organization', 'WebSite', 'SoftwareApplication']));

    const software = parsed['@graph'].find((n) => n['@type'] === 'SoftwareApplication');
    expect(software.applicationCategory).toBe('BusinessApplication');
    expect(software.offers.some((o) => o.priceCurrency === 'UGX' && o.price === '0')).toBe(true);
  });

  test('normalizeCanonicalUrl normalizes relative and absolute paths cleanly', () => {
    expect(normalizeCanonicalUrl('/')).toBe(`${SITE_URL}/`);
    expect(normalizeCanonicalUrl('/pricing/')).toBe(`${SITE_URL}/pricing`);
    expect(normalizeCanonicalUrl('contact')).toBe(`${SITE_URL}/contact`);
  });

  test('LandingPage renders visible Uganda AEO FAQs and injects matching FAQPage JSON-LD', () => {
    render(<LandingPage />);

    expect(document.title).toContain('Uganda');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://catalogplus.app/');
    expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://catalogplus.app/');
    expect(screen.getByText(/Business Software in Uganda — Frequently Asked Questions/i)).toBeTruthy();

    const schemaEl = document.getElementById(PAGE_SCHEMA_ID);
    expect(schemaEl).not.toBeNull();
    const schema = JSON.parse(schemaEl.textContent);
    const faqNode = schema['@graph'].find((n) => n['@type'] === 'FAQPage');
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.length).toBeGreaterThanOrEqual(6);
    expect(faqNode.mainEntity[0].name).toContain('Uganda');
  });

  test('PricingPage and HowItWorksPage inject canonical URLs, breadcrumbs, and structured data', () => {
    const { unmount } = render(<PricingPage />);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://catalogplus.app/pricing');
    const pricingSchema = JSON.parse(document.getElementById(PAGE_SCHEMA_ID).textContent);
    expect(pricingSchema['@graph'].map((n) => n['@type'])).toEqual(expect.arrayContaining(['FAQPage', 'BreadcrumbList']));
    unmount();

    const { unmount: unmountHow } = render(<HowItWorksPage />);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://catalogplus.app/how-it-works');
    const howSchema = JSON.parse(document.getElementById(PAGE_SCHEMA_ID).textContent);
    expect(howSchema['@graph'].map((n) => n['@type'])).toEqual(expect.arrayContaining(['HowTo', 'BreadcrumbList']));
    unmountHow();
  });

  test('CheckoutPage sets noindex, nofollow robots directive', () => {
    render(<CheckoutPage />);
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
  });
});
