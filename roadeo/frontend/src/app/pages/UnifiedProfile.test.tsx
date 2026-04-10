import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { UnifiedProfile } from "./UnifiedProfile";

const navigateMock = vi.fn();
const logoutMock = vi.fn();
const invalidateQueriesMock = vi.fn();

// Fix hoisting issue for sonner mock in Vitest CI
const { toastSuccessMock, toastErrorMock } = vi.hoisted(() => ({
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("react-router", async () => {
  const actual =
    await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => navigateMock,
    useLocation: () => ({ pathname: "/rentee/profile" }),
    // Typed Link mock to replace previous `any` usage and satisfy ESLint rules
    Link: ({
      children,
      to,
      ...props
    }: { children: React.ReactNode; to: string } & Record<string, unknown>) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
  };
});

vi.mock("../context/authShared", () => ({
  useAuth: () => ({
    user: {
      id: "user_1",
      name: "Test User",
      email: "test@example.com",
      role: "rentee",
    },
    logout: logoutMock,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
    info: vi.fn(),
  },
}));

const fetchMeMock = vi.fn();
const patchMeMock = vi.fn();
const fetchMePreferencesMock = vi.fn();
const patchMePreferencesMock = vi.fn();
const fetchOwnerStatusMock = vi.fn();

// Using `unknown[]` instead of `any[]` to avoid ESLint no-explicit-any errors
vi.mock("../services/profileService", () => ({
  fetchMe: (...args: unknown[]) => fetchMeMock(...args),
  patchMe: (...args: unknown[]) => patchMeMock(...args),
  fetchMePreferences: (...args: unknown[]) => fetchMePreferencesMock(...args),
  patchMePreferences: (...args: unknown[]) => patchMePreferencesMock(...args),
  fetchOwnerStatus: (...args: unknown[]) => fetchOwnerStatusMock(...args),
}));

vi.mock("gsap", () => ({
  gsap: {
    context: (fn: () => void) => {
      fn();
      return { revert: vi.fn() };
    },
    from: vi.fn(),
  },
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  // Use correct parameter typing instead of `any` to comply with TypeScript and ESLint rules
  const originalInvalidateQueries =
    queryClient.invalidateQueries.bind(queryClient);

  vi.spyOn(queryClient, "invalidateQueries").mockImplementation(
    (...args: Parameters<typeof queryClient.invalidateQueries>) => {
      invalidateQueriesMock(...args);
      return originalInvalidateQueries(...args);
    },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <UnifiedProfile />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("UnifiedProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fetchMeMock.mockResolvedValue({
      id: "user_1",
      name: "Test User",
      email: "test@example.com",
      phone: "1234567890",
      role: "rentee",
      createdAt: "2026-01-01T00:00:00.000Z",
      location: "Calgary, AB",
      verification: {
        emailVerified: true,
        phoneVerified: true,
        idVerified: false,
      },
    });

    fetchMePreferencesMock.mockResolvedValue({
      activeMode: "rentee",
      notificationsEnabled: true,
      rentee: {
        defaultDriverMode: "without",
        preferredTravelZone: "province",
        typicalDailyDistanceBand: "100_250",
      },
      owner: {
        ownerEnabled: false,
        defaultTravelZoneAllowed: "province",
        defaultDailyKmIncluded: 200,
        extraKmFeeDefault: "",
        withDriverOffering: false,
        defaultDriverRate: "",
      },
    });

    fetchOwnerStatusMock.mockResolvedValue({
      ownerEnabled: false,
      listingCount: 0,
    });

    patchMeMock.mockResolvedValue({
      id: "user_1",
      name: "Updated User",
      email: "updated@example.com",
      phone: "1234567890",
      role: "rentee",
      createdAt: "2026-01-01T00:00:00.000Z",
      location: "Edmonton, AB",
      verification: {
        emailVerified: true,
        phoneVerified: true,
        idVerified: false,
      },
    });

    patchMePreferencesMock.mockResolvedValue({
      activeMode: "rentee",
      notificationsEnabled: false,
      rentee: {
        defaultDriverMode: "with",
        preferredTravelZone: "province",
        typicalDailyDistanceBand: "100_250",
      },
      owner: {
        ownerEnabled: false,
        defaultTravelZoneAllowed: "province",
        defaultDailyKmIncluded: 200,
        extraKmFeeDefault: "",
        withDriverOffering: false,
        defaultDriverRate: "",
      },
    });
  });

  it("loads profile, preferences, and owner status", async () => {
    renderPage();

    await waitFor(() => {
      expect(fetchMeMock).toHaveBeenCalledWith("user_1");
      expect(fetchMePreferencesMock).toHaveBeenCalledWith("user_1");
      expect(fetchOwnerStatusMock).toHaveBeenCalledWith("user_1");
    });

    expect(
      await screen.findByRole("heading", { name: "Test User" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Calgary, AB")).toBeInTheDocument();
  });

  it("updates profile via patchMe", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole("button", { name: /edit/i });

    await user.click(screen.getByRole("button", { name: /edit/i }));

    const nameInput = screen.getByDisplayValue("Test User");
    await user.clear(nameInput);
    await user.type(nameInput, "Updated User");

    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(patchMeMock).toHaveBeenCalled();
    });

    expect(toastSuccessMock).toHaveBeenCalledWith("Profile updated");
  });

  it("shows backend error on profile failure", async () => {
    const user = userEvent.setup();
    patchMeMock.mockRejectedValueOnce(new Error("Email already used"));

    renderPage();
    await screen.findByRole("button", { name: /edit/i });

    await user.click(screen.getByRole("button", { name: /edit/i }));
    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Email already used");
    });
  });

  it("uses the shared notifications switch and saves preference changes", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole("heading", { name: "Test User" });
    await user.click(screen.getByRole("button", { name: /preferences/i }));

    const notificationSwitch = await screen.findByRole("switch", {
      name: "Toggle notifications",
    });
    expect(notificationSwitch).toHaveAttribute("aria-checked", "true");

    await user.click(notificationSwitch);

    await waitFor(() => {
      expect(patchMePreferencesMock).toHaveBeenCalledWith("user_1", {
        notificationsEnabled: false,
      });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("Preferences saved");
  });

  it("toggles owner driver offering from the preferences screen", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole("heading", { name: "Test User" });
    await user.click(screen.getByRole("button", { name: /preferences/i }));

    const driverSwitch = await screen.findByRole("switch", {
      name: "Toggle driver offering",
    });

    await user.click(driverSwitch);

    await waitFor(() => {
      expect(patchMePreferencesMock).toHaveBeenCalledWith("user_1", {
        owner: {
          ownerEnabled: false,
          defaultTravelZoneAllowed: "province",
          defaultDailyKmIncluded: 200,
          extraKmFeeDefault: "",
          withDriverOffering: true,
          defaultDriverRate: "",
        },
      });
    });
  });
});
