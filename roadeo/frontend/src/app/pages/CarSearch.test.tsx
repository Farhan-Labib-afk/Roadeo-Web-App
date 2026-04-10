import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import type { Conversation, User } from "../types";
import { CarSearch } from "./CarSearch";

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  fetchCarInventoryMock,
  interpretCargoAssistantPromptMock,
  fetchConversationsMock,
} = vi.hoisted(() => ({
  MockAuthServiceError: class MockAuthServiceError extends Error {
    status: number;
    code: string;

    constructor(message: string, status: number, code: string) {
      super(message);
      this.name = "AuthServiceError";
      this.status = status;
      this.code = code;
    }
  },
  fetchCurrentUserMock: vi.fn(),
  loginWithBackendMock: vi.fn(),
  registerWithBackendMock: vi.fn(),
  fetchCarInventoryMock: vi.fn(),
  interpretCargoAssistantPromptMock: vi.fn(),
  fetchConversationsMock: vi.fn(),
}));

vi.mock("gsap", () => ({
  gsap: {
    context: (callback: () => void) => {
      callback();
      return { revert: () => undefined };
    },
    from: () => undefined,
  },
}));

vi.mock("../services/carInventoryService", async () => {
  const actual = await vi.importActual("../services/carInventoryService");
  return {
    ...actual,
    fetchCarInventory: fetchCarInventoryMock,
    interpretCargoAssistantPrompt: interpretCargoAssistantPromptMock,
  };
});

vi.mock("../services/messagingService", async () => {
  const actual = await vi.importActual("../services/messagingService");
  return {
    ...actual,
    fetchConversations: fetchConversationsMock,
  };
});

vi.mock("../services/authService", () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
}));

function seedCarSearchSession(): User {
  const user: User = {
    id: "rentee_search_test",
    email: "rentee-search@example.com",
    name: "Rentee Search Test",
    role: "rentee",
    createdAt: "2026-03-22T10:00:00Z",
  };

  localStorage.setItem("roadeo_auth_token", "search-token");
  fetchCurrentUserMock.mockResolvedValue(user);

  return user;
}

function buildConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: overrides.id ?? "conversation_search_test",
    participants: overrides.participants ?? {
      renterId: "owner_search_test",
      renterName: "Search Owner",
      renteeId: "rentee_search_test",
      renteeName: "Rentee Search Test",
    },
    carId: overrides.carId ?? "car_search_test",
    carInfo: overrides.carInfo ?? "Honda Civic 2024",
    lastMessage: overrides.lastMessage,
    unreadCount: overrides.unreadCount ?? 3,
    updatedAt: overrides.updatedAt ?? "2026-03-24T09:00:00Z",
  };
}

function renderCarSearchPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const router = createMemoryRouter(
    [
      { path: "/rentee/search", element: <CarSearch /> },
      { path: "/rentee/inbox", element: <div>Inbox</div> },
      { path: "/login", element: <div>Login</div> },
    ],
    { initialEntries: ["/rentee/search?city=Calgary&from=2026-04-10&to=2026-04-12"] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("CarSearch", () => {
  beforeEach(() => {
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    fetchCarInventoryMock.mockReset();
    fetchConversationsMock.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError("Missing authentication token", 401, "TOKEN_MISSING"),
    );

    fetchCarInventoryMock.mockResolvedValue({
      compatible: [],
      incompatible: [],
      hiddenByZoneCount: 0,
      hiddenByCargoCount: 0,
      totalAvailable: 0,
    });
    interpretCargoAssistantPromptMock.mockReset();
    fetchConversationsMock.mockResolvedValue([]);
  });

  it("derives unread messaging badges from backend conversation summaries", async () => {
    const user = userEvent.setup();
    seedCarSearchSession();
    fetchConversationsMock.mockResolvedValue([
      buildConversation({ unreadCount: 3 }),
    ]);

    renderCarSearchPage();

    expect(await screen.findByText("No cars match your filters")).toBeInTheDocument();

    await waitFor(() => {
      expect(fetchConversationsMock).toHaveBeenCalled();
    });

    expect(await screen.findByRole("link", { name: "Messages, 3 unread" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(await screen.findByText("No new notifications")).toBeInTheDocument();
  });

  it("maps a valid cargo prompt to the existing search filters", async () => {
    const user = userEvent.setup();
    seedCarSearchSession();
    interpretCargoAssistantPromptMock.mockResolvedValue({
      valid: true,
      message: "Mapped that to bulk cargo filters.",
      summary: "Boxes and furniture",
      filters: {
        cargoPreset: null,
        minCargoVolumeL: 760,
        requiresSeatsFoldFlat: true,
      },
      source: "ai",
    });

    renderCarSearchPage();

    expect(await screen.findByText("No cars match your filters")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(screen.getByRole("button", { name: /Boxes & Furniture/i }));
    await user.click(screen.getByRole("button", { name: "Map to cargo filters" }));

    expect(await screen.findByText("Mapped that to bulk cargo filters.")).toBeInTheDocument();
    expect(interpretCargoAssistantPromptMock).toHaveBeenCalledWith(
      "I need to move boxes, flat-pack furniture, or a chair.",
    );

    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(await screen.findByText("Cargo >= 760L")).toBeInTheDocument();
    expect(screen.getAllByText("Seats fold flat").length).toBeGreaterThan(0);
  });

  it("rejects irrelevant cargo prompts with a helpful message", async () => {
    const user = userEvent.setup();
    seedCarSearchSession();
    interpretCargoAssistantPromptMock.mockResolvedValue({
      valid: false,
      message: "Please describe what you need to move or carry in the car.",
      filters: {
        cargoPreset: null,
        minCargoVolumeL: null,
        requiresSeatsFoldFlat: null,
      },
      source: "ai",
    });

    renderCarSearchPage();

    expect(await screen.findByText("No cars match your filters")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.type(screen.getByLabelText("Describe what you are moving"), "Tell me a joke");
    await user.click(screen.getByRole("button", { name: "Map to cargo filters" }));

    expect(await screen.findByText("Please describe what you need to move or carry in the car.")).toBeInTheDocument();
  });
});
