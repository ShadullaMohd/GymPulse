import '@testing-library/jest-dom/vitest';
import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Users } from 'lucide-react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { PwaProvider } from '@/contexts/PwaContext';
import { InstallAppButton, InstallAppSheet } from '@/components/shared/InstallAppPrompt';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { KpiCard } from '@/components/shared/KpiCard';
import { EmptyState } from '@/components/shared/EmptyState';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('GymPulse UI primitives & theme', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
    document.documentElement.classList.remove('dark');
  });

  it('defaults to dark mode and toggles cleanly between dark and light', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    const toggleBtn = screen.getByRole('button', { name: 'Switch to light mode' });
    fireEvent.click(toggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('fitledger-theme')).toBe('light');

    const toDarkBtn = screen.getByRole('button', { name: 'Switch to dark mode' });
    fireEvent.click(toDarkBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('fitledger-theme')).toBe('dark');
  });

  it('renders StatusBadge labels cleanly', () => {
    render(
      <div>
        <StatusBadge status="EXPIRING_SOON" />
        <StatusBadge status="PARTIAL" />
      </div>,
    );
    expect(screen.getByText('Expiring Soon')).toBeInTheDocument();
    expect(screen.getByText('Partial')).toBeInTheDocument();
  });

  it('renders KpiCard with formatted metric and sublabel', () => {
    render(
      <KpiCard
        label="Monthly Revenue"
        value="₹42,500"
        sublabel="Current month"
        icon={Users}
      />,
    );
    expect(screen.getByText('Monthly Revenue')).toBeInTheDocument();
    expect(screen.getByText('₹42,500')).toBeInTheDocument();
    expect(screen.getByText('Current month')).toBeInTheDocument();
  });

  it('renders EmptyState title and description', () => {
    render(
      <EmptyState
        icon={Users}
        title="No members yet"
        description="Add your first member to start tracking."
      />,
    );
    expect(screen.getByText('No members yet')).toBeInTheDocument();
    expect(screen.getByText('Add your first member to start tracking.')).toBeInTheDocument();
  });

  it('renders Install Now PWA button and opens guided install sheet', () => {
    render(
      <PwaProvider>
        <InstallAppButton />
        <InstallAppSheet />
      </PwaProvider>,
    );
    const btn = screen.getByRole('button', { name: 'Install Now' });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(screen.getByText('Install GymPulse App')).toBeInTheDocument();
  });
});
