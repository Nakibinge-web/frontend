import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, test, expect, beforeEach } from 'vitest';
import App from '../../App';
import PrivacyPolicyPage from './PrivacyPolicyPage';

describe('PrivacyPolicyPage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.scrollTo = () => {};
  });

  test('renders all 9 Privacy Policy sections and required content accurately', () => {
    render(<PrivacyPolicyPage />);

    expect(screen.getByRole('heading', { level: 1, name: /Privacy Policy/i })).toBeTruthy();
    expect(screen.getByText('9 Sections')).toBeTruthy();

    const sec1 = screen.getByTestId('privacy-section-1');
    expect(sec1).toHaveTextContent('1. Information we collect');
    expect(sec1).toHaveTextContent('Account and identity data: name, email, phone number, login records, and verification information.');
    expect(sec1).toHaveTextContent('Business data: business details, images, prices, inventory.');
    expect(sec1).toHaveTextContent('Catalogplus does not store full payment details.');
    expect(sec1).toHaveTextContent('AI and personalization data:');
    expect(sec1).toHaveTextContent('Device and usage data:');
    expect(sec1).toHaveTextContent('Communications:');

    const sec2 = screen.getByTestId('privacy-section-2');
    expect(sec2).toHaveTextContent('2. Why we use information');
    expect(sec2).toHaveTextContent('Create and secure accounts, verify users, and provide support.');
    expect(sec2).toHaveTextContent('Operate subscriptions, mobile-money payments and disputes.');
    expect(sec2).toHaveTextContent('Meet accounting, tax, regulatory, child-safety, and lawful disclosure obligations.');

    const sec3 = screen.getByTestId('privacy-section-3');
    expect(sec3).toHaveTextContent('3. When we share information');
    expect(sec3).toHaveTextContent('NexumPay, participating mobile-money networks, banks');
    expect(sec3).toHaveTextContent('Meta and Google may receive identifiers and event information');
    expect(sec3).toHaveTextContent('We do not sell personal information for money.');

    const sec4 = screen.getByTestId('privacy-section-4');
    expect(sec4).toHaveTextContent('4. Cookies, analytics, and advertising');
    expect(sec4).toHaveTextContent('Meta cookie identifiers such as _fbp or _fbc');
    expect(sec4).toHaveTextContent('Blocking essential storage may prevent sign-in or payment features from working.');

    const sec5 = screen.getByTestId('privacy-section-5');
    expect(sec5).toHaveTextContent('5. Communications');
    expect(sec5).toHaveTextContent('Account, security, payment, and subscription messages are necessary service communications.');

    const sec6 = screen.getByTestId('privacy-section-6');
    expect(sec6).toHaveTextContent('6. Retention');
    expect(sec6).toHaveTextContent('retained for up to 10 years');
    expect(sec6).toHaveTextContent('kept for up to 5 years');

    const sec7 = screen.getByTestId('privacy-section-7');
    expect(sec7).toHaveTextContent('7. Security');
    expect(sec7).toHaveTextContent('No internet service can guarantee absolute security.');

    const sec8 = screen.getByTestId('privacy-section-8');
    expect(sec8).toHaveTextContent('8. Children and safety');
    expect(sec8).toHaveTextContent('Catalogplus accounts and commercial services are intended for people aged 18 or older.');
    expect(sec8).toHaveTextContent('Catalogplus prohibits child sexual abuse and exploitation, grooming, trafficking, and child sexual abuse material.');

    const sec9 = screen.getByTestId('privacy-section-9');
    expect(sec9).toHaveTextContent('9. Changes and contact');
    expect(sec9).toHaveTextContent('We may update this policy as our services or legal obligations change.');

    // Footer links to /privacy
    const privacyLinks = screen.getAllByRole('link', { name: /Privacy Policy/i });
    expect(privacyLinks.some((a) => a.getAttribute('href') === '/privacy')).toBe(true);
  });

  test('App routes /privacy and /privacy-policy directly to PrivacyPolicyPage', () => {
    window.history.pushState(null, '', '/privacy');
    const { unmount } = render(<App />);
    expect(screen.getByTestId('privacy-page')).toBeTruthy();
    expect(screen.getByTestId('privacy-section-1')).toBeTruthy();
    expect(screen.getByTestId('privacy-section-9')).toBeTruthy();
    unmount();

    window.history.pushState(null, '', '/privacy-policy');
    render(<App />);
    expect(screen.getByTestId('privacy-page')).toBeTruthy();
  });
});
