import { render, screen } from '@testing-library/react';
import App from './App';

test('renders Catalog Plus brand on landing page', () => {
  render(<App />);
  const brandElements = screen.getAllByText(/Catalog Plus/i);
  expect(brandElements.length).toBeGreaterThan(0);
  expect(screen.queryByText(/Stock\s*Pro/i)).toBeNull();
});

