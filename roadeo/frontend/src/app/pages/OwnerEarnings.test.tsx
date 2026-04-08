import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { OwnerEarnings } from './OwnerEarnings';
import { AuthProvider } from '../context/AuthContext';
import type { MonthlyEarning, OccupancyData } from '../services/earningsService';

vi.mock('gsap', () => ({
  gsap: { fromTo: vi.fn(), registerPlugin: vi.fn() },
  default: { fromTo: vi.fn(), registerPlugin: vi.fn() },
}));

vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: {} }));

vi.mock('../services/earningsService', () => ({
  fetchOwnerEarnings: vi.fn(),
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}));

import { fetchOwnerEarnings } from '../services/earningsService';

const mockFetchOwnerEarnings = vi.mocked(fetchOwnerEarnings);

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function buildEmptySummary() {
  return {
    totalEarnings: 0,
    totalBookings: 0,
    totalDaysRented: 0,
    averagePerBooking: 0,
    bestMonth: null as MonthlyEarning | null,
    monthlyBreakdown: Array.from({ length: 12 }, (_, i) => ({
      month: new Date(2026, i, 1).toLocaleDateString('en-CA', { month: 'short', year: 'numeric' }),
      year: 2026,
      monthIndex: i,
      earnings: 0,
      bookingCount: 0,
      daysRented: 0,
    })) as MonthlyEarning[],
    occupancyByCar: [] as OccupancyData[],
  };
}

function buildSummaryWithData() {
  const base = buildEmptySummary();
  base.totalEarnings = 347;
  base.totalBookings = 2;
  base.totalDaysRented = 7;
  base.averagePerBooking = 173.5;
  base.bestMonth = {
    month: 'Mar 2026',
    year: 2026,
    monthIndex: 2,
    earnings: 200,
    bookingCount: 1,
    daysRented: 4,
  };
  base.monthlyBreakdown[2].earnings = 200;
  base.monthlyBreakdown[2].bookingCount = 1;
  base.occupancyByCar = [
    { carId: 'car_1', carName: 'Toyota Camry 2022', totalDaysAvailable: 60, totalDaysRented: 7, occupancyRate: 12 },
  ];
  return base;
}

function renderOwnerEarnings() {
  const router = createMemoryRouter(
    [{ path: '/renter/earnings', element: <OwnerEarnings /> }],
    { initialEntries: ['/renter/earnings'] },
  );
  return render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  mockFetchOwnerEarnings.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  localStorage.setItem('roadeo_auth_token', 'test-token');
  fetchMock.mockResolvedValue(jsonResponse({
    id: 'user_1',
    email: 'sarah@example.com',
    name: 'Sarah Johnson',
    role: 'renter',
    createdAt: '2026-01-01T00:00:00.000Z',
  }));
});

describe('OwnerEarnings', () => {
  it('renders the page heading', async () => {
    mockFetchOwnerEarnings.mockResolvedValueOnce(buildEmptySummary());
    renderOwnerEarnings();
    expect(await screen.findByText('Earnings Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Track your rental income and car performance')).toBeInTheDocument();
  });

  it('shows empty state when there are no bookings', async () => {
    mockFetchOwnerEarnings.mockResolvedValueOnce(buildEmptySummary());
    renderOwnerEarnings();
    expect(await screen.findByText('No earnings yet', {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it('shows stat cards with correct values when data exists', async () => {
    mockFetchOwnerEarnings.mockResolvedValueOnce(buildSummaryWithData());
    renderOwnerEarnings();
    expect(await screen.findByText('$347')).toBeInTheDocument();
    expect(screen.getByText('2 completed bookings')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getAllByText('Mar 2026').length).toBeGreaterThan(0);
  });

  it('shows monthly earnings chart section', async () => {
    mockFetchOwnerEarnings.mockResolvedValueOnce(buildSummaryWithData());
    renderOwnerEarnings();
    expect(await screen.findByText('Monthly Earnings')).toBeInTheDocument();
  });

  it('shows best performing months section', async () => {
    mockFetchOwnerEarnings.mockResolvedValueOnce(buildSummaryWithData());
    renderOwnerEarnings();
    expect(await screen.findByText('Best Performing Months')).toBeInTheDocument();
  });

  it('shows occupancy rate section when car data exists', async () => {
    mockFetchOwnerEarnings.mockResolvedValueOnce(buildSummaryWithData());
    renderOwnerEarnings();
    expect(await screen.findByText('Occupancy Rate by Car')).toBeInTheDocument();
    expect(screen.getByText('Toyota Camry 2022')).toBeInTheDocument();
    expect(screen.getByText('7 days rented')).toBeInTheDocument();
  });

  it('shows back to dashboard link', async () => {
    mockFetchOwnerEarnings.mockResolvedValueOnce(buildEmptySummary());
    renderOwnerEarnings();
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });
});