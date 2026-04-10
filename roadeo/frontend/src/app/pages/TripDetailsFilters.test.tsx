import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { TripDetailsFilters } from './TripDetailsFilters';

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  interpretCargoAssistantPromptMock,
} = vi.hoisted(() => ({
  MockAuthServiceError: class MockAuthServiceError extends Error {
    status: number;
    code: string;

    constructor(message: string, status: number, code: string) {
      super(message);
      this.name = 'AuthServiceError';
      this.status = status;
      this.code = code;
    }
  },
  fetchCurrentUserMock: vi.fn(),
  loginWithBackendMock: vi.fn(),
  registerWithBackendMock: vi.fn(),
  interpretCargoAssistantPromptMock: vi.fn(),
}));

vi.mock('gsap', () => ({
  gsap: {
    context: (callback: () => void) => {
      callback();
      return { revert: () => undefined };
    },
    timeline: () => ({
      from: function () {
        return this;
      },
    }),
    from: () => undefined,
  },
}));

vi.mock('../services/authService', () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../services/carInventoryService', async () => {
  const actual = await vi.importActual('../services/carInventoryService');
  return {
    ...actual,
    interpretCargoAssistantPrompt: interpretCargoAssistantPromptMock,
  };
});

function seedRenteeSession() {
  localStorage.setItem('roadeo_auth_token', 'trip-details-token');
  fetchCurrentUserMock.mockResolvedValue({
    id: 'rentee_trip_test',
    email: 'rentee@example.com',
    name: 'Rentee Trip Test',
    role: 'rentee',
    createdAt: '2026-04-08T10:00:00Z',
  });
}

function renderTripDetails(initialEntry = '/rentee/trip-details?city=Calgary&from=2026-04-12&to=2026-04-14&driver=without') {
  const router = createMemoryRouter(
    [
      { path: '/rentee/trip-details', element: <TripDetailsFilters /> },
      { path: '/rentee/search', element: <div>Search Results</div> },
      { path: '/rentee/dashboard', element: <div>Dashboard</div> },
      { path: '/login', element: <div>Login</div> },
    ],
    { initialEntries: [initialEntry] },
  );

  const view = render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );

  return { router, ...view };
}

describe('TripDetailsFilters', () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    interpretCargoAssistantPromptMock.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError('Missing authentication token', 401, 'TOKEN_MISSING'),
    );
  });

  it('restores trip-detail selections after the page remounts', async () => {
    seedRenteeSession();
    const user = userEvent.setup();

    const firstRender = renderTripDetails();

    expect(await screen.findByText('Where will you be driving?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Within province/i }));
    fireEvent.change(screen.getByLabelText('Estimated daily distance in kilometers'), {
      target: { value: '320' },
    });
    await user.click(screen.getByRole('button', { name: /Fine-tune exact cargo filters/i }));
    await user.click(screen.getByRole('button', { name: /Fits stroller/i }));
    fireEvent.change(screen.getByLabelText('Minimum cargo volume in liters'), {
      target: { value: '520' },
    });
    await user.click(screen.getByRole('button', { name: /Seats fold flat/i }));
    await user.type(screen.getByPlaceholderText('e.g., 800 km total'), '640');

    firstRender.unmount();

    const secondRender = renderTripDetails();

    expect(await screen.findByText('Draft restored')).toBeInTheDocument();
    expect(screen.getByText('320 km/day')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Seats fold flat/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue('640')).toBeInTheDocument();
    expect(screen.getByText('520L')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show Matching Cars' }));

    await waitFor(() => {
      expect(secondRender.router.state.location.pathname).toBe('/rentee/search');
      expect(secondRender.router.state.location.search).toContain('zone=within_province');
      expect(secondRender.router.state.location.search).toContain('dailyKm=320');
      expect(secondRender.router.state.location.search).toContain('cargoPreset=stroller');
      expect(secondRender.router.state.location.search).toContain('minCargoL=520');
      expect(secondRender.router.state.location.search).toContain('seatsFlat=1');
      expect(secondRender.router.state.location.search).toContain('totalKm=640');
    });
  });

  it('maps cargo assistant choices into the existing search filters', async () => {
    seedRenteeSession();
    const user = userEvent.setup();
    interpretCargoAssistantPromptMock.mockResolvedValue({
      valid: true,
      message: 'Mapped that to family cargo filters.',
      summary: 'Stroller and baby gear',
      filters: {
        cargoPreset: 'stroller',
        minCargoVolumeL: 430,
        requiresSeatsFoldFlat: true,
      },
      source: 'ai',
    });

    const { router } = renderTripDetails();

    expect(await screen.findByText('What are you bringing?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Within province/i }));
    await user.click(screen.getByRole('button', { name: /Stroller & Baby/i }));
    await user.click(screen.getByRole('button', { name: 'Apply cargo filter' }));

    expect(await screen.findByText('Mapped that to family cargo filters.')).toBeInTheDocument();
    expect(interpretCargoAssistantPromptMock).toHaveBeenCalledWith(
      'I need room for a stroller and baby gear.',
    );

    await user.click(screen.getByRole('button', { name: 'Show Matching Cars' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/rentee/search');
      expect(router.state.location.search).toContain('cargoPreset=stroller');
      expect(router.state.location.search).toContain('minCargoL=430');
      expect(router.state.location.search).toContain('seatsFlat=1');
    });
  });
});
