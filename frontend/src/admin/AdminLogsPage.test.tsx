import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminLogsPage, adminConsoleUrl } from './AdminLogsPage';

describe('AdminLogsPage', () => {
  it('points to the console under the API prefix', () => {
    expect(adminConsoleUrl()).toBe('/api/admin/logs');
    expect(adminConsoleUrl('https://museum.example.org/api')).toBe('https://museum.example.org/api/admin/logs');
  });

  it('hands the admin over to Chronoscope, with a link if the redirect is blocked', () => {
    const open = vi.fn();
    render(<AdminLogsPage open={open} />);
    expect(open).toHaveBeenCalledWith('/api/admin/logs');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Console des incidents');
    expect(screen.getByRole('status')).toHaveTextContent('Ouverture de Chronoscope');
    expect(screen.getByRole('link', { name: 'ouvrir la console' })).toHaveAttribute('href', '/api/admin/logs');
  });

  it('uses the real location by default, and still renders its fallback link', () => {
    // jsdom does not navigate to another path, so the page simply stays rendered.
    render(<AdminLogsPage />);
    expect(screen.getByRole('link', { name: 'ouvrir la console' })).toHaveAttribute('href', '/api/admin/logs');
  });
});
