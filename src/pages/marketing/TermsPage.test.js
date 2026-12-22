import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, test, expect, beforeEach } from 'vitest';
import App from '../../App';
import TermsPage from './TermsPage';

describe('TermsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.scrollTo = () => {};
  });

  test('renders all 13 Terms sections and required content accurately', () => {
    render(<TermsPage />);

    expect(screen.getByRole('heading', { level: 1, name: /Terms and Conditions/i })).toBeTruthy();
    expect(screen.getByText('13 Sections')).toBeTruthy();

    expect(screen.getByTestId('terms-section-1')).toHaveTextContent(
      'Catalogplus is a full business platform. By creating an account, using the application or the website, you agree to these terms and privacy policy.'
    );

    const sec2 = screen.getByTestId('terms-section-2');
    expect(sec2).toHaveTextContent('You must be at least 18 years old and legally able to enter a contract.');
    expect(sec2).toHaveTextContent('Keep login details and verification codes confidential.');
    expect(sec2).toHaveTextContent('Use only payment and payout details you are authorised to use.');
    expect(sec2).toHaveTextContent('Tell us promptly about unauthorised access or suspicious activity.');
    expect(sec2).toHaveTextContent('Do not create misleading, duplicate, or fraudulent accounts.');

    expect(screen.getByTestId('terms-section-3')).toHaveTextContent(
      'Catalogplus provides commerce, analytics and AI-assisted tools.'
    );

    expect(screen.getByTestId('terms-section-4')).toHaveTextContent(
      'Catalogplus offers 30-day subscriptions.'
    );
    expect(screen.getByTestId('terms-section-4')).toHaveTextContent(
      'Extra charges like tax and other fees are not part of the subscription package price.'
    );

    const sec5 = screen.getByTestId('terms-section-5');
    expect(sec5).toHaveTextContent('Payments are processed through the partner and method shown at checkout');
    expect(sec5).toHaveTextContent('Displayed currency conversions may change before checkout confirmation.');
    expect(sec5).toHaveTextContent('Taxes will be added to the subscription package price.');

    expect(screen.getByTestId('terms-section-6')).toHaveTextContent(
      'AI output may be incomplete or inaccurate.'
    );
    expect(screen.getByTestId('terms-section-6')).toHaveTextContent(
      'Catalogplus does not guarantee any result.'
    );

    expect(screen.getByTestId('terms-section-7')).toHaveTextContent(
      'You retain ownership of content you submit.'
    );
    expect(screen.getByTestId('terms-section-7')).toHaveTextContent(
      'Catalogplus branding, software, and original content remain owned by its creators.'
    );

    const sec8 = screen.getByTestId('terms-section-8');
    expect(sec8).toHaveTextContent('Illegal, stolen, counterfeit, unsafe, recalled, or infringing goods or services.');
    expect(sec8).toHaveTextContent('Fraud, money laundering, deceptive earnings claims, impersonation, or payment abuse.');
    expect(sec8).toHaveTextContent('Weapons, explosives, illegal drugs, or regulated goods without required approval.');
    expect(sec8).toHaveTextContent('Sexual exploitation, child abuse material, non-consensual content, or services involving sexual acts.');
    expect(sec8).toHaveTextContent('Unlicensed gambling, financial services, fundraising, investment products, or pyramid schemes.');
    expect(sec8).toHaveTextContent('Spam, harassment, scraping, malware, account interference, or bypassing platform safeguards.');
    expect(sec8).toHaveTextContent('We may remove content, restrict payments or payouts, suspend accounts, preserve evidence, and report suspected unlawful conduct.');

    const sec9 = screen.getByTestId('terms-section-9');
    expect(sec9).toHaveTextContent('9. Communications and privacy');
    expect(sec9).toHaveTextContent('We send transactional messages about accounts, payments, security, and subscriptions.');
    expect(sec9).toHaveTextContent('Marketing messages include an available opt-out method. Our Privacy Policy explains our data and tracking practices.');

    const sec10 = screen.getByTestId('terms-section-10');
    expect(sec10).toHaveTextContent('10. Warranties');
    expect(sec10).toHaveTextContent('We do not promise uninterrupted service, error-free AI output, continuous availability, or approval of any transaction by a payment provider.');

    const sec11 = screen.getByTestId('terms-section-11');
    expect(sec11).toHaveTextContent('11. Suspension and termination');
    expect(sec11).toHaveTextContent('You may stop using Catalogplus and request account closure.');
    expect(sec11).toHaveTextContent('Termination does not automatically forfeit lawfully earned and verified funds.');

    const sec12 = screen.getByTestId('terms-section-12');
    expect(sec12).toHaveTextContent('12. Disputes');
    expect(sec12).toHaveTextContent('These Terms are governed by the laws of Uganda.');
    expect(sec12).toHaveTextContent('courts of competent jurisdiction in Uganda will have jurisdiction.');

    const sec13 = screen.getByTestId('terms-section-13');
    expect(sec13).toHaveTextContent('13. Changes and contact');
    expect(sec13).toHaveTextContent('We may update these Terms to reflect product, legal, or operational changes.');
    expect(sec13).toHaveTextContent('provide additional notice where a change materially affects your rights.');

    // Footer links to /terms
    const termsLinks = screen.getAllByRole('link', { name: /Terms/i });
    expect(termsLinks.some((a) => a.getAttribute('href') === '/terms')).toBe(true);
  });

  test('App routes /terms directly to TermsPage', () => {
    window.history.pushState(null, '', '/terms');
    render(<App />);
    expect(screen.getByTestId('terms-page')).toBeTruthy();
    expect(screen.getByTestId('terms-section-1')).toBeTruthy();
    expect(screen.getByTestId('terms-section-8')).toBeTruthy();
    expect(screen.getByTestId('terms-section-13')).toBeTruthy();
  });
});
