import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { CargoQuiz } from './CargoQuiz';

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

function seedCargoQuizSession() {
  localStorage.setItem('roadeo_auth_token', 'cargo-quiz-token');
  fetchCurrentUserMock.mockResolvedValue({
    id: 'rentee_cargo_quiz_test',
    email: 'cargo-quiz@example.com',
    name: 'Cargo Quiz Test',
    role: 'rentee',
    createdAt: '2026-04-08T10:00:00Z',
  });
}

function renderCargoQuiz(initialEntry = '/rentee/cargo-quiz?city=Calgary&from=2026-04-12&to=2026-04-14&driver=without') {
  const router = createMemoryRouter(
    [
      { path: '/rentee/cargo-quiz', element: <CargoQuiz /> },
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

describe('CargoQuiz', () => {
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

  it('renders visible cargo choices and routes matched filters into search', async () => {
    seedCargoQuizSession();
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

    const { router } = renderCargoQuiz();

    expect(await screen.findByRole('heading', { name: 'Cargo assistant' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Light & Easy/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /2 Carry-ons/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /3 Large Suitcases/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stroller & Baby/i })).toBeInTheDocument();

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
