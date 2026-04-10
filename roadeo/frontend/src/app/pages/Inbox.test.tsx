import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import type { Booking, Conversation, Message, User } from '../types';
import { InboxPage } from './Inbox';

const {
  MockAuthServiceError,
  fetchCurrentUserMock,
  loginWithBackendMock,
  registerWithBackendMock,
  fetchConversationsMock,
  fetchConversationMessagesMock,
  sendConversationMessageMock,
  markConversationReadMock,
  fetchOwnerBookingsMock,
  fetchRenteeBookingsMock,
  toastSuccess,
  toastError,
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
  fetchConversationsMock: vi.fn(),
  fetchConversationMessagesMock: vi.fn(),
  sendConversationMessageMock: vi.fn(),
  markConversationReadMock: vi.fn(),
  fetchOwnerBookingsMock: vi.fn(),
  fetchRenteeBookingsMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
}));

vi.mock('gsap', () => ({
  gsap: {
    context: (callback: () => void) => {
      callback();
      return { revert: () => undefined };
    },
    fromTo: () => undefined,
  },
}));

vi.mock('../services/messagingService', async () => {
  const actual = await vi.importActual('../services/messagingService');
  return {
    ...actual,
    fetchConversations: fetchConversationsMock,
    fetchConversationMessages: fetchConversationMessagesMock,
    sendConversationMessage: sendConversationMessageMock,
    markConversationRead: markConversationReadMock,
  };
});

vi.mock('../services/bookingService', async () => {
  const actual = await vi.importActual('../services/bookingService');
  return {
    ...actual,
    fetchOwnerBookings: fetchOwnerBookingsMock,
    fetchRenteeBookings: fetchRenteeBookingsMock,
  };
});

vi.mock('../services/authService', () => ({
  AuthServiceError: MockAuthServiceError,
  fetchCurrentUser: fetchCurrentUserMock,
  loginWithBackend: loginWithBackendMock,
  registerWithBackend: registerWithBackendMock,
  logoutFromBackend: vi.fn().mockResolvedValue(undefined),
}));

function seedRenterInboxSession(): User {
  const user: User = {
    id: 'owner_inbox_test',
    email: 'owner-inbox@example.com',
    name: 'Owner Inbox Test',
    role: 'renter',
    createdAt: '2026-03-30T10:00:00Z',
  };

  localStorage.setItem('roadeo_auth_token', 'token_inbox_test');
  fetchCurrentUserMock.mockResolvedValue(user);

  return user;
}

function buildConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: overrides.id ?? 'conv_default',
    participants: overrides.participants ?? {
      renterId: 'owner_inbox_test',
      renterName: 'Owner Inbox Test',
      renteeId: 'rentee_default',
      renteeName: 'Alex Rider',
    },
    carId: overrides.carId ?? 'car_default',
    carInfo: overrides.carInfo ?? '2024 Honda Civic',
    lastMessage: overrides.lastMessage,
    unreadCount: overrides.unreadCount ?? 0,
    updatedAt: overrides.updatedAt ?? '2026-03-30T12:00:00Z',
  };
}

function buildMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: overrides.id ?? 'msg_default',
    conversationId: overrides.conversationId ?? 'conv_default',
    senderId: overrides.senderId ?? 'rentee_default',
    senderName: overrides.senderName ?? 'Alex Rider',
    senderRole: overrides.senderRole ?? 'rentee',
    receiverId: overrides.receiverId ?? 'owner_inbox_test',
    receiverName: overrides.receiverName ?? 'Owner Inbox Test',
    content: overrides.content ?? 'Need pickup at 9:00?',
    bookingId: overrides.bookingId,
    carId: overrides.carId ?? 'car_default',
    read: overrides.read ?? false,
    createdAt: overrides.createdAt ?? '2026-03-30T12:05:00Z',
  };
}

function buildBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: overrides.id ?? 'booking_default',
    carId: overrides.carId ?? 'car_default',
    renteeId: overrides.renteeId ?? 'rentee_default',
    renteeName: overrides.renteeName ?? 'Alex Rider',
    renteeEmail: overrides.renteeEmail ?? 'alex@example.com',
    ownerId: overrides.ownerId ?? 'owner_inbox_test',
    startDate: overrides.startDate ?? '2026-04-10T09:00:00Z',
    endDate: overrides.endDate ?? '2026-04-12T18:00:00Z',
    totalPrice: overrides.totalPrice ?? 240,
    status: overrides.status ?? 'pending',
    message: overrides.message,
    createdAt: overrides.createdAt ?? '2026-03-30T10:00:00Z',
    updatedAt: overrides.updatedAt ?? '2026-03-30T10:00:00Z',
    car: overrides.car,
  };
}

function renderInboxPage(initialEntry = '/renter/messages') {
  const router = createMemoryRouter(
    [
      { path: '/renter/messages', element: <InboxPage /> },
      { path: '/renter/messages/:threadId', element: <InboxPage /> },
      { path: '/rentee/messages', element: <InboxPage /> },
      { path: '/rentee/messages/:threadId', element: <InboxPage /> },
      { path: '/login', element: <div>Login</div> },
      { path: '/profile', element: <div>Profile</div> },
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

describe('InboxPage', () => {
  beforeEach(() => {
    vi.useRealTimers();
    fetchCurrentUserMock.mockReset();
    loginWithBackendMock.mockReset();
    registerWithBackendMock.mockReset();
    fetchConversationsMock.mockReset();
    fetchConversationMessagesMock.mockReset();
    sendConversationMessageMock.mockReset();
    markConversationReadMock.mockReset();
    fetchOwnerBookingsMock.mockReset();
    fetchRenteeBookingsMock.mockReset();
    toastSuccess.mockClear();
    toastError.mockClear();
    localStorage.clear();
    sessionStorage.clear();
    fetchCurrentUserMock.mockRejectedValue(
      new MockAuthServiceError('Missing authentication token', 401, 'TOKEN_MISSING'),
    );

    Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
  });

  it('loads backend conversations and keeps pending filter backed by bookings', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: 'conv_pending',
        carId: 'car_pending',
        carInfo: '2024 Honda Civic',
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_pending',
          renteeName: 'Alex Rider',
        },
        unreadCount: 1,
        lastMessage: buildMessage({
          id: 'msg_pending',
          conversationId: 'conv_pending',
          carId: 'car_pending',
        }),
      }),
      buildConversation({
        id: 'conv_approved',
        carId: 'car_approved',
        carInfo: '2023 Toyota Corolla',
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_approved',
          renteeName: 'Jordan Miles',
        },
        unreadCount: 0,
        lastMessage: buildMessage({
          id: 'msg_approved',
          conversationId: 'conv_approved',
          senderId: 'rentee_approved',
          senderName: 'Jordan Miles',
          carId: 'car_approved',
          content: 'Looking forward to pickup.',
        }),
      }),
    ]);

    fetchOwnerBookingsMock.mockResolvedValue([
      buildBooking({
        id: 'booking_pending',
        carId: 'car_pending',
        renteeId: 'rentee_pending',
        renteeName: 'Alex Rider',
        status: 'pending',
      }),
      buildBooking({
        id: 'booking_approved',
        carId: 'car_approved',
        renteeId: 'rentee_approved',
        renteeName: 'Jordan Miles',
        status: 'approved',
      }),
    ]);
    fetchConversationMessagesMock.mockResolvedValue({ messages: [] });
    markConversationReadMock.mockResolvedValue({ marked: true });

    renderInboxPage();

    expect(await screen.findByText('Alex Rider')).toBeInTheDocument();
    expect(screen.getByText('Jordan Miles')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'pending' }));

    expect(screen.getByText('Alex Rider')).toBeInTheDocument();
    expect(screen.queryByText('Jordan Miles')).not.toBeInTheDocument();
    expect(fetchOwnerBookingsMock).toHaveBeenCalled();
    expect(fetchRenteeBookingsMock).not.toHaveBeenCalled();
  });

  it('redirects legacy conversation query params to the canonical thread path', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: 'conv_pending',
        carId: 'car_pending',
      }),
    ]);
    fetchOwnerBookingsMock.mockResolvedValue([
      buildBooking({
        id: 'booking_pending',
        carId: 'car_pending',
      }),
    ]);
    fetchConversationMessagesMock.mockResolvedValue({
      messages: [
        buildMessage({
          id: 'msg_pending',
          conversationId: 'conv_pending',
          carId: 'car_pending',
        }),
      ],
    });
    markConversationReadMock.mockResolvedValue({ marked: true });

    const { router } = renderInboxPage('/renter/messages?conversation=conv_pending&carId=car_pending');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/renter/messages/conv_pending');
      expect(router.state.location.search).toBe('?carId=car_pending');
    });

    expect(await screen.findByText('Need pickup at 9:00?')).toBeInTheDocument();
  });

  it('loads thread messages, marks the thread read, and clears the local unread badge', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: 'conv_pending',
        carId: 'car_pending',
        unreadCount: 2,
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_pending',
          renteeName: 'Alex Rider',
        },
      }),
    ]);
    fetchOwnerBookingsMock.mockResolvedValue([
      buildBooking({
        id: 'booking_pending',
        carId: 'car_pending',
        renteeId: 'rentee_pending',
        status: 'pending',
      }),
    ]);
    fetchConversationMessagesMock.mockResolvedValue({
      messages: [
        buildMessage({
          id: 'msg_thread_open',
          conversationId: 'conv_pending',
          carId: 'car_pending',
        }),
      ],
    });
    markConversationReadMock.mockResolvedValue({ marked: true });

    renderInboxPage('/renter/messages/conv_pending?carId=car_pending');

    expect(await screen.findByText('Need pickup at 9:00?')).toBeInTheDocument();

    await waitFor(() => {
      expect(markConversationReadMock).toHaveBeenCalledWith('conv_pending');
    });

    const threadButton = screen.getByRole('button', { name: /Alex Rider/i });
    await waitFor(() => {
      expect(within(threadButton).queryByText('2')).not.toBeInTheDocument();
    });
  });

  it('sends a backend-backed message and refreshes the conversation list', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: 'conv_pending',
        carId: 'car_pending',
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_pending',
          renteeName: 'Alex Rider',
        },
      }),
    ]);
    fetchOwnerBookingsMock.mockResolvedValue([
      buildBooking({
        id: 'booking_pending',
        carId: 'car_pending',
        renteeId: 'rentee_pending',
        status: 'pending',
      }),
    ]);
    fetchConversationMessagesMock.mockResolvedValue({
      messages: [
        buildMessage({
          id: 'msg_existing',
          conversationId: 'conv_pending',
          carId: 'car_pending',
        }),
      ],
    });
    markConversationReadMock.mockResolvedValue({ marked: true });
    sendConversationMessageMock.mockResolvedValue(
      buildMessage({
        id: 'msg_sent',
        conversationId: 'conv_pending',
        senderId: 'owner_inbox_test',
        senderName: 'Owner Inbox Test',
        senderRole: 'renter',
        receiverId: 'rentee_pending',
        receiverName: 'Alex Rider',
        carId: 'car_pending',
        content: 'Confirmed. See you there.',
        read: false,
        createdAt: '2026-03-30T12:10:00Z',
      }),
    );

    renderInboxPage('/renter/messages/conv_pending?carId=car_pending');

    expect(await screen.findByText('Need pickup at 9:00?')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('Type your message...'), 'Confirmed. See you there.');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Confirmed. See you there.')).toBeInTheDocument();
    expect(sendConversationMessageMock).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(fetchConversationsMock).toHaveBeenCalledTimes(2);
    });
    expect(toastSuccess).toHaveBeenCalledWith('Message sent');
  });

  it('shows the empty list state and surfaces a toast when conversation loading fails', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockRejectedValue(new Error('backend unavailable'));
    fetchOwnerBookingsMock.mockResolvedValue([]);

    renderInboxPage();

    expect(await screen.findByText('No conversations found')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Unable to load conversations right now');
  });

  it('renders backend last-message previews and supports searching by partner name', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: 'conv_search_match',
        carId: 'car_search_match',
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_search_match',
          renteeName: 'Taylor Price',
        },
        lastMessage: buildMessage({
          id: 'msg_search_match',
          conversationId: 'conv_search_match',
          senderId: 'owner_inbox_test',
          senderName: 'Owner Inbox Test',
          senderRole: 'renter',
          receiverId: 'rentee_search_match',
          receiverName: 'Taylor Price',
          carId: 'car_search_match',
          content: 'You are confirmed for tomorrow.',
        }),
      }),
      buildConversation({
        id: 'conv_search_other',
        carId: 'car_search_other',
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_search_other',
          renteeName: 'Jordan Miles',
        },
        lastMessage: buildMessage({
          id: 'msg_search_other',
          conversationId: 'conv_search_other',
          senderId: 'rentee_search_other',
          senderName: 'Jordan Miles',
          senderRole: 'rentee',
          receiverId: 'owner_inbox_test',
          receiverName: 'Owner Inbox Test',
          carId: 'car_search_other',
          content: 'Thanks for the update.',
        }),
      }),
    ]);

    fetchOwnerBookingsMock.mockResolvedValue([]);
    fetchConversationMessagesMock.mockResolvedValue({ messages: [] });
    markConversationReadMock.mockResolvedValue({ marked: true });

    renderInboxPage();

    expect(await screen.findByText('Taylor Price')).toBeInTheDocument();
    expect(screen.getByText('You: You are confirmed for tomorrow.')).toBeInTheDocument();
    expect(screen.getByText('Thanks for the update.')).toBeInTheDocument();

    await userEvent.setup().type(screen.getByPlaceholderText('Search conversations'), 'Taylor');

    expect(screen.getByText('Taylor Price')).toBeInTheDocument();
    expect(screen.queryByText('Jordan Miles')).not.toBeInTheDocument();
  });

  it('keeps thread messages grouped by day separators from backend data', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: 'conv_grouped',
        carId: 'car_grouped',
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_grouped',
          renteeName: 'Alex Rider',
        },
      }),
    ]);
    fetchOwnerBookingsMock.mockResolvedValue([
      buildBooking({
        id: 'booking_grouped',
        carId: 'car_grouped',
        renteeId: 'rentee_grouped',
        status: 'approved',
      }),
    ]);
    fetchConversationMessagesMock.mockResolvedValue({
      messages: [
        buildMessage({
          id: 'msg_yesterday',
          conversationId: 'conv_grouped',
          carId: 'car_grouped',
          content: 'March first message',
          createdAt: '2024-03-01T15:00:00Z',
        }),
        buildMessage({
          id: 'msg_today',
          conversationId: 'conv_grouped',
          carId: 'car_grouped',
          content: 'March second message',
          createdAt: '2024-03-02T15:00:00Z',
        }),
      ],
    });
    markConversationReadMock.mockResolvedValue({ marked: true });

    renderInboxPage('/renter/messages/conv_grouped?carId=car_grouped');

    expect(await screen.findByText('March first message')).toBeInTheDocument();
    expect(screen.getByText('March second message')).toBeInTheDocument();
    expect(screen.getByText('Mar 1, 2024')).toBeInTheDocument();
    expect(screen.getByText('Mar 2, 2024')).toBeInTheDocument();
  });

  it('restores a per-thread message draft after remounting the same conversation', async () => {
    seedRenterInboxSession();

    fetchConversationsMock.mockResolvedValue([
      buildConversation({
        id: 'conv_restore',
        carId: 'car_restore',
        participants: {
          renterId: 'owner_inbox_test',
          renterName: 'Owner Inbox Test',
          renteeId: 'rentee_restore',
          renteeName: 'Alex Rider',
        },
      }),
    ]);
    fetchOwnerBookingsMock.mockResolvedValue([
      buildBooking({
        id: 'booking_restore',
        carId: 'car_restore',
        renteeId: 'rentee_restore',
        status: 'approved',
      }),
    ]);
    fetchConversationMessagesMock.mockResolvedValue({ messages: [] });
    markConversationReadMock.mockResolvedValue({ marked: true });

    const user = userEvent.setup();
    const firstRender = renderInboxPage('/renter/messages/conv_restore?carId=car_restore');

    const draftInput = await screen.findByPlaceholderText('Type your message...');
    await user.type(draftInput, 'Still drafting pickup details');

    await waitFor(() => {
      expect(screen.getByText('Message drafts save locally on this device.')).toBeInTheDocument();
    });

    firstRender.unmount();

    renderInboxPage('/renter/messages/conv_restore?carId=car_restore');

    expect(await screen.findByDisplayValue('Still drafting pickup details')).toBeInTheDocument();
    expect(screen.getByText('Draft restored from this device.')).toBeInTheDocument();
  });
});
