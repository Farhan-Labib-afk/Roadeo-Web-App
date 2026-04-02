import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyConversationReadToSummaries,
  buildCreateConversationPayloadForCarOwner,
  buildSendConversationMessagePayloadForParticipant,
  buildSendConversationMessagePayloadForConversation,
  fetchConversationMessages,
  fetchConversations,
  getOrCreateConversation,
  markConversationRead,
  normalizeConversationListResponse,
  normalizeConversationMessagesResponse,
  sendConversationMessage,
  type MessagingParticipantContext,
} from "./messagingService";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

const renterParticipantContext: MessagingParticipantContext = {
  currentUserId: "owner_123",
  currentUserName: "Farhan Owner",
  activeRole: "renter",
};

function buildConversationSummaryPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "conv_123",
    renterId: "owner_123",
    renteeId: "rentee_123",
    carId: "car_123",
    car: {
      id: "car_123",
      make: "Toyota",
      model: "RAV4",
      year: 2024,
      imageUrl: "https://example.com/car.jpg",
    },
    otherParticipantName: "Alex Rentee",
    unreadCount: 2,
    updatedAt: "2026-03-27T12:00:00.000Z",
    lastMessage: {
      id: "msg_last_123",
      senderId: "rentee_123",
      content: "Can I pick it up at 10?",
      createdAt: "2026-03-27T11:00:00.000Z",
      read: false,
    },
    ...overrides,
  };
}

function buildMessagePayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "msg_123",
    conversationId: "conv_123",
    senderId: "owner_123",
    senderName: "Farhan Owner",
    senderRole: "renter",
    receiverId: "rentee_123",
    receiverName: "Alex Rentee",
    content: "Pickup at 10 works.",
    read: false,
    createdAt: "2026-03-27T11:00:00.000Z",
    ...overrides,
  };
}

describe("messagingService", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    sessionStorage.clear();
  });

  it("fetches conversations with auth, filters malformed rows, dedupes ids, and sorts by updatedAt", async () => {
    localStorage.setItem("roadeo_auth_token", "messaging-token");

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: {
          conversations: [
            buildConversationSummaryPayload({
              id: "conv_a",
              updatedAt: "2026-03-25T12:00:00.000Z",
              unreadCount: 1,
            }),
            buildConversationSummaryPayload({
              id: "conv_b",
              carId: "car_456",
              otherParticipantName: "Jamie Rentee",
              updatedAt: "2026-03-27T13:00:00.000Z",
              lastMessage: {
                senderId: "owner_123",
                content: "See you tomorrow.",
                createdAt: "2026-03-27T12:45:00.000Z",
              },
            }),
            null,
            buildConversationSummaryPayload({
              id: "conv_a",
              unreadCount: 4,
              updatedAt: "2026-03-26T15:00:00.000Z",
              lastMessage: {
                id: "msg_last_newer",
                senderId: "rentee_123",
                content: "Newest follow-up",
                createdAt: "2026-03-26T14:55:00.000Z",
              },
            }),
          ],
        },
      }),
    );

    const conversations = await fetchConversations({
      participantContext: renterParticipantContext,
    });

    expect(conversations).toHaveLength(2);
    expect(conversations.map((conversation) => conversation.id)).toEqual(["conv_b", "conv_a"]);
    expect(conversations[1]).toMatchObject({
      id: "conv_a",
      unreadCount: 4,
      carInfo: "2024 Toyota RAV4",
      participants: {
        renterId: "owner_123",
        renterName: "Farhan Owner",
        renteeId: "rentee_123",
        renteeName: "Alex Rentee",
      },
    });
    expect(conversations[1].lastMessage).toMatchObject({
      id: "msg_last_newer",
      senderRole: "rentee",
      receiverName: "Farhan Owner",
      content: "Newest follow-up",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, requestInit] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://localhost:4000/api/conversations");
    expect(requestInit?.method).toBe("GET");
    expect(requestInit?.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer messaging-token",
    });
  });

  it("falls back to the legacy thread route, filters malformed rows, dedupes message ids, and sorts oldest-first", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "NOT_FOUND",
              message: "Route not found",
            },
          },
          { status: 404 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          messages: [
            buildMessagePayload({
              id: "msg_later",
              createdAt: "2026-03-27T11:05:00.000Z",
            }),
            { id: "msg_broken" },
            buildMessagePayload({
              id: "msg_first",
              createdAt: "2026-03-27T10:55:00.000Z",
            }),
            buildMessagePayload({
              id: "msg_dup",
              content: "Older duplicate",
              createdAt: "2026-03-27T10:50:00.000Z",
            }),
            buildMessagePayload({
              id: "msg_dup",
              content: "Newer duplicate",
              createdAt: "2026-03-27T11:01:00.000Z",
            }),
          ],
          pagination: {
            total: 3,
            limit: 20,
            offset: 5,
          },
        }),
      );

    const result = await fetchConversationMessages(
      "conv_123",
      { limit: 20, offset: 5 },
      { token: "thread-token" },
    );

    expect(result.pagination).toEqual({
      total: 3,
      limit: 20,
      offset: 5,
    });
    expect(result.messages.map((message) => message.id)).toEqual([
      "msg_first",
      "msg_dup",
      "msg_later",
    ]);
    expect(result.messages[1].content).toBe("Newer duplicate");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "http://localhost:4000/api/conversations/conv_123/messages?limit=20&offset=5",
    );
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      "http://localhost:4000/api/conversations/conv_123?limit=20&offset=5",
    );
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({
      Authorization: "Bearer thread-token",
    });
  });

  it("creates or reuses a conversation with trimmed car-owner payload mapping", async () => {
    sessionStorage.setItem("roadeo_token", "conversation-token");

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        conversation: {
          id: "conv_created",
          carId: "car_123",
          renterId: "owner_123",
          renteeId: "rentee_123",
          createdAt: "2026-03-27T12:00:00.000Z",
          updatedAt: "2026-03-27T12:00:00.000Z",
        },
      }),
    );

    const identity = await getOrCreateConversation(
      buildCreateConversationPayloadForCarOwner(
        { id: "car_123", ownerId: "owner_123" },
        "  rentee_123  ",
      ),
    );

    expect(identity).toEqual({
      id: "conv_created",
      carId: "car_123",
      renterId: "owner_123",
      renteeId: "rentee_123",
      createdAt: "2026-03-27T12:00:00.000Z",
      updatedAt: "2026-03-27T12:00:00.000Z",
    });

    const [url, requestInit] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://localhost:4000/api/conversations");
    expect(requestInit?.method).toBe("POST");
    expect(requestInit?.headers).toMatchObject({
      Authorization: "Bearer conversation-token",
    });
    expect(requestInit?.body).toBe(
      JSON.stringify({
        carId: "car_123",
        renterId: "owner_123",
        renteeId: "rentee_123",
      }),
    );
  });

  it("builds a first-message payload for a known participant without a conversation summary", () => {
    const payload = buildSendConversationMessagePayloadForParticipant(
      "  conv_first_message  ",
      renterParticipantContext,
      "  rentee_123  ",
      "  Alex Rentee  ",
      "  Hello there  ",
      {
        bookingId: "  booking_123  ",
        carId: "  car_123  ",
      },
    );

    expect(payload).toEqual({
      conversationId: "conv_first_message",
      content: "Hello there",
      senderRole: "renter",
      senderId: "owner_123",
      senderName: "Farhan Owner",
      receiverId: "rentee_123",
      receiverName: "Alex Rentee",
      bookingId: "booking_123",
      carId: "car_123",
    });
  });

  it("falls back to the legacy send route and normalizes the returned message from the original payload", async () => {
    const payload = buildSendConversationMessagePayloadForConversation(
      {
        id: "conv_123",
        carId: "car_123",
        participants: {
          renterId: "owner_123",
          renterName: "Farhan Owner",
          renteeId: "rentee_123",
          renteeName: "Alex Rentee",
        },
      },
      renterParticipantContext,
      "  Confirmed for 10 AM.  ",
      { bookingId: "booking_123" },
    );

    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "NOT_FOUND",
              message: "Route not found",
            },
          },
          { status: 404 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: "msg_sent",
          createdAt: "2026-03-27T12:10:00.000Z",
          read: false,
        }),
      );

    const sent = await sendConversationMessage(payload);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "http://localhost:4000/api/conversations/conv_123/messages",
    );
    expect(fetchMock.mock.calls[0][1]?.body).toBe(
      JSON.stringify({
        content: "Confirmed for 10 AM.",
        senderRole: "renter",
        senderName: "Farhan Owner",
        receiverName: "Alex Rentee",
        bookingId: "booking_123",
        carId: "car_123",
      }),
    );
    expect(String(fetchMock.mock.calls[1][0])).toBe("http://localhost:4000/api/messages");
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      JSON.stringify({
        conversationId: "conv_123",
        content: "Confirmed for 10 AM.",
        senderRole: "renter",
        senderName: "Farhan Owner",
        receiverName: "Alex Rentee",
        bookingId: "booking_123",
        carId: "car_123",
      }),
    );

    expect(sent).toMatchObject({
      id: "msg_sent",
      conversationId: "conv_123",
      senderId: "owner_123",
      receiverId: "rentee_123",
      content: "Confirmed for 10 AM.",
      bookingId: "booking_123",
      carId: "car_123",
      read: false,
    });
  });

  it("falls back to the legacy mark-read route and applies unread-count updates to summaries", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "NOT_FOUND",
              message: "Route not found",
            },
          },
          { status: 404 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          message: "Messages marked as read",
        }),
      );

    const result = await markConversationRead("  conv_123  ");

    expect(result).toEqual({
      conversationId: "conv_123",
      marked: true,
    });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "http://localhost:4000/api/conversations/conv_123/read",
    );
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      "http://localhost:4000/api/messages/read",
    );
    expect(fetchMock.mock.calls[1][1]?.method).toBe("PATCH");
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      JSON.stringify({ conversationId: "conv_123" }),
    );

    const updated = applyConversationReadToSummaries(
      [
        normalizeConversationListResponse(
          {
            conversations: [
              buildConversationSummaryPayload({
                id: "conv_123",
                unreadCount: 5,
              }),
              buildConversationSummaryPayload({
                id: "conv_456",
                unreadCount: 2,
                updatedAt: "2026-03-27T13:00:00.000Z",
              }),
            ],
          },
          renterParticipantContext,
        )[1],
        normalizeConversationListResponse(
          {
            conversations: [
              buildConversationSummaryPayload({
                id: "conv_456",
                unreadCount: 2,
                updatedAt: "2026-03-27T13:00:00.000Z",
              }),
            ],
          },
          renterParticipantContext,
        )[0],
      ],
      "conv_123",
    );

    expect(updated).toMatchObject([
      { id: "conv_123", unreadCount: 0 },
      { id: "conv_456", unreadCount: 2 },
    ]);
  });

  it("surfaces backend auth and permission failures as MessagingServiceError", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: "FORBIDDEN",
            message: "You are not a participant in this conversation.",
            details: { conversationId: "conv_123" },
          },
        },
        { status: 403 },
      ),
    );

    await expect(
      fetchConversations({
        participantContext: renterParticipantContext,
      }),
    ).rejects.toMatchObject({
      name: "MessagingServiceError",
      status: 403,
      code: "FORBIDDEN",
      message: "You are not a participant in this conversation.",
      details: { conversationId: "conv_123" },
    });
  });

  it("rejects malformed conversation and thread payloads", () => {
    expect(() =>
      normalizeConversationListResponse(
        {
          conversations: {},
        },
        renterParticipantContext,
      ),
    ).toThrow("Invalid conversations payload: expected array");

    expect(() =>
      normalizeConversationMessagesResponse({
        messages: {},
      }),
    ).toThrow("Invalid conversation messages payload: expected array");
  });
});
