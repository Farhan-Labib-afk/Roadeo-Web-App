import type { Booking, Car, Conversation, Message, UserRole } from "../types";

const DEFAULT_API_BASE_URL = "http://localhost:4000";
const AUTH_TOKEN_STORAGE_KEYS = ["roadeo_auth_token", "roadeo_token"] as const;

export type MessagingParticipantContext = {
  currentUserId: string;
  currentUserName?: string;
  activeRole: UserRole;
};

export type MessagingRequestOptions = {
  token?: string;
  signal?: AbortSignal;
  participantContext?: MessagingParticipantContext;
};

export type ConversationListRequestOptions = Omit<MessagingRequestOptions, "participantContext"> & {
  participantContext: MessagingParticipantContext;
};

export type ConversationMessagesFilters = {
  limit?: number;
  offset?: number;
};

export type MessagingPagination = {
  total: number;
  limit: number;
  offset: number;
};

export type ConversationMessagesResult = {
  messages: Message[];
  pagination?: MessagingPagination;
};

export type ConversationIdentity = {
  id: string;
  carId?: string;
  renterId: string;
  renteeId: string;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateConversationPayload = {
  carId?: string;
  renterId: string;
  renteeId: string;
};

export type ConversationCarOwnerSeed = Pick<Car, "id" | "ownerId">;
export type ConversationBookingSeed = Pick<Booking, "carId" | "ownerId" | "renteeId">;

export type CreateConversationRequestBody = {
  carId?: string;
  renterId: string;
  renteeId: string;
};

export type SendConversationMessagePayload = {
  conversationId: string;
  content: string;
  senderRole: UserRole;
  senderName: string;
  senderId?: string;
  receiverId?: string;
  receiverName: string;
  bookingId?: string;
  carId?: string;
};

export type ConversationMessageSeed = Pick<Conversation, "id" | "carId" | "participants">;

export type SendConversationMessageRequestBody = {
  content: string;
  senderRole: UserRole;
  senderName: string;
  receiverName: string;
  bookingId?: string;
  carId?: string;
};

export type LegacySendConversationMessageRequestBody =
  SendConversationMessageRequestBody & {
    conversationId: string;
  };

export type MarkConversationReadResult = {
  conversationId?: string;
  marked: boolean;
};

export type MessagingServiceRequestOptions = Omit<MessagingRequestOptions, "participantContext"> & {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
};

type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

type ConversationsEnvelope = {
  conversations?: unknown;
};

type ConversationMessagesEnvelope = {
  messages?: unknown;
  pagination?: unknown;
};

type ConversationIdentityEnvelope = {
  conversation?: unknown;
};

export class MessagingServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "MessagingServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return (envUrl && envUrl.trim() ? envUrl : DEFAULT_API_BASE_URL).replace(/\/$/, "");
}

function readAuthToken(): string | null {
  for (const key of AUTH_TOKEN_STORAGE_KEYS) {
    const fromLocal = localStorage.getItem(key);
    if (fromLocal) return fromLocal;

    const fromSession = sessionStorage.getItem(key);
    if (fromSession) return fromSession;
  }

  return null;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): string {
  const url = new URL(path, getApiBaseUrl());

  if (!query) return url.toString();

  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }

    url.searchParams.set(key, String(value));
  });

  return url.toString();
}

function buildHeaders(token?: string): HeadersInit {
  const resolvedToken = token ?? readAuthToken();
  return {
    "Content-Type": "application/json",
    ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(value: unknown, field: string): string {
  if (typeof value === "string") return value;
  throw new Error(`Invalid messaging payload: expected string for ${field}`);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function readNumber(value: unknown, field: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  throw new Error(`Invalid messaging payload: expected number for ${field}`);
}

function readOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return undefined;
}

function readBoolean(value: unknown, field: string): boolean {
  if (typeof value === "boolean") return value;
  throw new Error(`Invalid messaging payload: expected boolean for ${field}`);
}

function readOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function normalizeUserRole(value: unknown): UserRole | undefined {
  return value === "renter" || value === "rentee" ? value : undefined;
}

function unwrapDataEnvelope(payload: unknown): unknown {
  const record = asRecord(payload);
  return record?.data !== undefined ? record.data : payload;
}

function normalizeApiError(status: number, payload: unknown): MessagingServiceError {
  const record = asRecord(payload) as ApiErrorEnvelope | null;
  const code = record?.error?.code ?? "REQUEST_FAILED";
  const message = record?.error?.message ?? `Request failed with status ${status}`;
  return new MessagingServiceError(message, status, code, record?.error?.details);
}

async function parseResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function requestJson<T>(
  path: string,
  options: MessagingServiceRequestOptions = {},
): Promise<T> {
  const response = await fetch(buildUrl(path, options.query), {
    method: options.method ?? "GET",
    headers: buildHeaders(options.token),
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });

  const payload = await parseResponse(response);
  if (!response.ok) {
    throw normalizeApiError(response.status, payload);
  }

  return payload as T;
}

function shouldRetryWithLegacyRoute(error: unknown): boolean {
  return error instanceof MessagingServiceError &&
    (error.status === 404 || error.status === 405 || error.status === 501);
}

async function withLegacyRouteFallback<T>(
  primary: () => Promise<T>,
  legacy: () => Promise<T>,
): Promise<T> {
  try {
    return await primary();
  } catch (error) {
    if (!shouldRetryWithLegacyRoute(error)) {
      throw error;
    }

    return legacy();
  }
}

function inferParticipantRole(
  participantId: string,
  renterId: string,
  renteeId: string,
): UserRole {
  if (participantId === renterId) return "renter";
  if (participantId === renteeId) return "rentee";
  return "rentee";
}

function formatConversationCarInfo(value: unknown): string {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  const record = asRecord(value);
  if (!record) {
    return "Vehicle conversation";
  }

  const make = readOptionalString(record.make);
  const model = readOptionalString(record.model);
  const year = readOptionalString(record.year) ?? (
    typeof record.year === "number" && Number.isFinite(record.year)
      ? String(record.year)
      : undefined
  );

  const parts = [year, make, model].filter((item): item is string => Boolean(item && item.trim()));
  return parts.length ? parts.join(" ") : "Vehicle conversation";
}

function toTimestamp(value: string): number {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function sortConversationsByUpdatedAtDesc(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort((left, right) => {
    const updatedAtDiff = toTimestamp(right.updatedAt) - toTimestamp(left.updatedAt);
    if (updatedAtDiff !== 0) return updatedAtDiff;

    const unreadDiff = right.unreadCount - left.unreadCount;
    if (unreadDiff !== 0) return unreadDiff;

    return left.id.localeCompare(right.id);
  });
}

function sortMessagesByCreatedAtAsc(messages: Message[]): Message[] {
  return [...messages].sort((left, right) => {
    const createdAtDiff = toTimestamp(left.createdAt) - toTimestamp(right.createdAt);
    if (createdAtDiff !== 0) return createdAtDiff;

    return left.id.localeCompare(right.id);
  });
}

function resolveParticipantNames(
  record: Record<string, unknown>,
  renterId: string,
  renteeId: string,
  context?: MessagingParticipantContext,
): { renterName: string; renteeName: string } {
  const participants = asRecord(record.participants);
  const otherParticipantName = readOptionalString(record.otherParticipantName);
  const currentUserName = context?.currentUserName?.trim() || "You";

  let renterName =
    readOptionalString(participants?.renterName) ??
    readOptionalString(record.renterName);

  let renteeName =
    readOptionalString(participants?.renteeName) ??
    readOptionalString(record.renteeName);

  const isCurrentUserRenter = context?.currentUserId
    ? renterId === context.currentUserId
    : context?.activeRole === "renter";
  const isCurrentUserRentee = context?.currentUserId
    ? renteeId === context.currentUserId
    : context?.activeRole === "rentee";

  if (!renterName && isCurrentUserRenter) {
    renterName = currentUserName;
  }

  if (!renteeName && isCurrentUserRentee) {
    renteeName = currentUserName;
  }

  if (!renterName && !isCurrentUserRenter && otherParticipantName) {
    renterName = otherParticipantName;
  }

  if (!renteeName && !isCurrentUserRentee && otherParticipantName) {
    renteeName = otherParticipantName;
  }

  return {
    renterName: renterName ?? "Unknown",
    renteeName: renteeName ?? "Unknown",
  };
}

function normalizeConversationSummaryLastMessage(
  value: unknown,
  conversationId: string,
  renterId: string,
  renterName: string,
  renteeId: string,
  renteeName: string,
  carId?: string,
): Message | undefined {
  const record = asRecord(value);
  if (!record) return undefined;

  const content = readOptionalString(record.content);
  const senderId = readOptionalString(record.senderId);
  const createdAt = readOptionalString(record.createdAt);

  if (!content || !senderId || !createdAt) {
    return undefined;
  }

  const senderRole =
    normalizeUserRole(record.senderRole) ??
    inferParticipantRole(senderId, renterId, renteeId);

  const receiverId = senderId === renterId ? renteeId : renterId;
  const senderName = senderId === renterId ? renterName : renteeName;
  const receiverName = receiverId === renterId ? renterName : renteeName;

  return {
    id: readOptionalString(record.id) ?? `${conversationId}_lastMessage`,
    conversationId,
    senderId,
    senderName,
    senderRole,
    receiverId,
    receiverName,
    content,
    bookingId: readOptionalString(record.bookingId),
    carId: readOptionalString(record.carId) ?? carId,
    read: readOptionalBoolean(record.read) ?? false,
    createdAt,
  };
}

export function normalizeConversationSummary(
  value: unknown,
  context?: MessagingParticipantContext,
): Conversation {
  const record = asRecord(value);
  if (!record) {
    throw new Error("Invalid conversation payload: expected object");
  }

  const participants = asRecord(record.participants);
  const renterId =
    readOptionalString(participants?.renterId) ??
    readString(record.renterId, "conversation.renterId");
  const renteeId =
    readOptionalString(participants?.renteeId) ??
    readString(record.renteeId, "conversation.renteeId");
  const { renterName, renteeName } = resolveParticipantNames(record, renterId, renteeId, context);

  const carId =
    readOptionalString(record.carId) ??
    readOptionalString(asRecord(record.car)?.id) ??
    "";
  const lastMessage = normalizeConversationSummaryLastMessage(
    record.lastMessage,
    readString(record.id, "conversation.id"),
    renterId,
    renterName,
    renteeId,
    renteeName,
    carId || undefined,
  );

  return {
    id: readString(record.id, "conversation.id"),
    participants: {
      renterId,
      renterName,
      renteeId,
      renteeName,
    },
    carId,
    carInfo: formatConversationCarInfo(record.carInfo ?? record.car),
    lastMessage,
    unreadCount: readOptionalNumber(record.unreadCount) ?? 0,
    updatedAt:
      readOptionalString(record.updatedAt) ??
      lastMessage?.createdAt ??
      new Date(0).toISOString(),
  };
}

export function normalizeConversationListResponse(
  payload: unknown,
  context: MessagingParticipantContext,
): Conversation[] {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped) as ConversationsEnvelope | null;
  const conversations = record?.conversations ?? unwrapped;

  if (!Array.isArray(conversations)) {
    throw new Error("Invalid conversations payload: expected array");
  }

  const normalized = conversations
    .map((conversation) => {
      try {
        return normalizeConversationSummary(conversation, context);
      } catch {
        return null;
      }
    })
    .filter((conversation): conversation is Conversation => conversation !== null);

  const dedupedById = new Map<string, Conversation>();
  normalized.forEach((conversation) => {
    const existing = dedupedById.get(conversation.id);
    if (!existing || toTimestamp(conversation.updatedAt) >= toTimestamp(existing.updatedAt)) {
      dedupedById.set(conversation.id, conversation);
    }
  });

  return sortConversationsByUpdatedAtDesc([...dedupedById.values()]);
}

export function normalizeConversationIdentityResponse(payload: unknown): ConversationIdentity {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped) as ConversationIdentityEnvelope | null;
  const identity = asRecord(record?.conversation ?? unwrapped);

  if (!identity) {
    throw new Error("Invalid conversation identity payload: expected object");
  }

  return {
    id: readString(identity.id, "conversation.id"),
    carId: readOptionalString(identity.carId),
    renterId: readString(identity.renterId, "conversation.renterId"),
    renteeId: readString(identity.renteeId, "conversation.renteeId"),
    createdAt: readOptionalString(identity.createdAt),
    updatedAt: readOptionalString(identity.updatedAt),
  };
}

export function normalizeConversationMessage(value: unknown): Message {
  const record = asRecord(value);
  if (!record) {
    throw new Error("Invalid message payload: expected object");
  }

  return {
    id: readString(record.id, "message.id"),
    conversationId: readString(record.conversationId, "message.conversationId"),
    senderId: readString(record.senderId, "message.senderId"),
    senderName:
      readOptionalString(record.senderName) ??
      readOptionalString(record.senderNameSnapshot) ??
      "Unknown",
    senderRole:
      normalizeUserRole(record.senderRole) ??
      "rentee",
    receiverId: readString(record.receiverId, "message.receiverId"),
    receiverName:
      readOptionalString(record.receiverName) ??
      readOptionalString(record.receiverNameSnapshot) ??
      "Unknown",
    content: readString(record.content, "message.content"),
    bookingId: readOptionalString(record.bookingId),
    carId: readOptionalString(record.carId),
    read: readBoolean(record.read, "message.read"),
    createdAt: readString(record.createdAt, "message.createdAt"),
  };
}

function normalizePagination(value: unknown): MessagingPagination | undefined {
  const record = asRecord(value);
  if (!record) return undefined;

  try {
    return {
      total: readNumber(record.total, "pagination.total"),
      limit: readNumber(record.limit, "pagination.limit"),
      offset: readNumber(record.offset, "pagination.offset"),
    };
  } catch {
    return undefined;
  }
}

export function normalizeConversationMessagesResponse(payload: unknown): ConversationMessagesResult {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped) as ConversationMessagesEnvelope | null;
  const messages = record?.messages ?? unwrapped;

  if (messages === null || messages === undefined) {
    return {
      messages: [],
      pagination: normalizePagination(record?.pagination),
    };
  }

  if (!Array.isArray(messages)) {
    throw new Error("Invalid conversation messages payload: expected array");
  }

  const normalized = messages
    .map((message) => {
      try {
        return normalizeConversationMessage(message);
      } catch {
        return null;
      }
    })
    .filter((message): message is Message => message !== null);

  const dedupedById = new Map<string, Message>();
  normalized.forEach((message) => {
    const existing = dedupedById.get(message.id);
    if (!existing || toTimestamp(message.createdAt) >= toTimestamp(existing.createdAt)) {
      dedupedById.set(message.id, message);
    }
  });

  return {
    messages: sortMessagesByCreatedAtAsc([...dedupedById.values()]),
    pagination: normalizePagination(record?.pagination),
  };
}

export function normalizeSendConversationMessageResponse(
  payload: unknown,
  fallbackInput?: SendConversationMessagePayload,
): Message {
  const unwrapped = unwrapDataEnvelope(payload);
  const record = asRecord(unwrapped);
  const normalizedFallback = fallbackInput
    ? normalizeSendConversationMessagePayload(fallbackInput)
    : undefined;

  if (record) {
    const id = readOptionalString(record.id) ?? `msg_${Date.now()}`;
    const conversationId =
      readOptionalString(record.conversationId) ??
      normalizedFallback?.conversationId;
    const senderId =
      readOptionalString(record.senderId) ??
      normalizedFallback?.senderId;
    const receiverId =
      readOptionalString(record.receiverId) ??
      normalizedFallback?.receiverId;
    const content =
      readOptionalString(record.content) ??
      normalizedFallback?.content;
    const createdAt =
      readOptionalString(record.createdAt) ??
      new Date().toISOString();

    if (conversationId && senderId && receiverId && content) {
      return {
        id,
        conversationId,
        senderId,
        senderName:
          readOptionalString(record.senderName) ??
          readOptionalString(record.senderNameSnapshot) ??
          normalizedFallback?.senderName ??
          "Unknown",
        senderRole:
          normalizeUserRole(record.senderRole) ??
          normalizedFallback?.senderRole ??
          "rentee",
        receiverId,
        receiverName:
          readOptionalString(record.receiverName) ??
          readOptionalString(record.receiverNameSnapshot) ??
          normalizedFallback?.receiverName ??
          "Unknown",
        content,
        bookingId:
          readOptionalString(record.bookingId) ??
          normalizedFallback?.bookingId,
        carId:
          readOptionalString(record.carId) ??
          normalizedFallback?.carId,
        read: readOptionalBoolean(record.read) ?? false,
        createdAt,
      };
    }
  }

  return normalizeConversationMessage(unwrapped);
}

export function normalizeMarkConversationReadResponse(payload: unknown): MarkConversationReadResult {
  const record = asRecord(unwrapDataEnvelope(payload));

  if (!record) {
    return { marked: true };
  }

  if (typeof record.marked === "boolean") {
    return {
      conversationId: readOptionalString(record.conversationId),
      marked: record.marked,
    };
  }

  if (typeof record.message === "string") {
    return {
      conversationId: readOptionalString(record.conversationId),
      marked: true,
    };
  }

  return { marked: true };
}

export function applyConversationReadToSummaries(
  conversations: Conversation[],
  conversationId: string,
): Conversation[] {
  return conversations.map((conversation) => {
    if (conversation.id !== conversationId) {
      return conversation;
    }

    return {
      ...conversation,
      unreadCount: 0,
    };
  });
}

export function buildCreateConversationRequestBody(
  input: CreateConversationPayload,
): CreateConversationRequestBody {
  const payload = normalizeCreateConversationPayload(input);

  return {
    ...(payload.carId ? { carId: payload.carId } : {}),
    renterId: payload.renterId,
    renteeId: payload.renteeId,
  };
}

export function normalizeCreateConversationPayload(
  input: CreateConversationPayload,
): CreateConversationPayload {
  const renterId = input.renterId.trim();
  const renteeId = input.renteeId.trim();
  const carId = input.carId?.trim();

  if (!renterId) {
    throw new Error("Invalid conversation payload: missing renterId");
  }

  if (!renteeId) {
    throw new Error("Invalid conversation payload: missing renteeId");
  }

  return {
    ...(carId ? { carId } : {}),
    renterId,
    renteeId,
  };
}

export function buildCreateConversationPayloadForCarOwner(
  car: ConversationCarOwnerSeed,
  renteeId: string,
): CreateConversationPayload {
  return normalizeCreateConversationPayload({
    carId: car.id,
    renterId: car.ownerId,
    renteeId,
  });
}

export function buildCreateConversationPayloadForBooking(
  booking: ConversationBookingSeed,
): CreateConversationPayload {
  return normalizeCreateConversationPayload({
    carId: booking.carId,
    renterId: booking.ownerId,
    renteeId: booking.renteeId,
  });
}

export function buildSendConversationMessageRequestBody(
  input: SendConversationMessagePayload,
): SendConversationMessageRequestBody {
  const payload = normalizeSendConversationMessagePayload(input);

  return {
    content: payload.content,
    senderRole: payload.senderRole,
    senderName: payload.senderName,
    receiverName: payload.receiverName,
    ...(payload.bookingId ? { bookingId: payload.bookingId } : {}),
    ...(payload.carId ? { carId: payload.carId } : {}),
  };
}

export function buildLegacySendConversationMessageRequestBody(
  input: SendConversationMessagePayload,
): LegacySendConversationMessageRequestBody {
  const payload = normalizeSendConversationMessagePayload(input);

  return {
    conversationId: payload.conversationId,
    ...buildSendConversationMessageRequestBody(payload),
  };
}

export function normalizeSendConversationMessagePayload(
  input: SendConversationMessagePayload,
): SendConversationMessagePayload {
  const conversationId = input.conversationId.trim();
  const content = input.content.trim();
  const senderName = input.senderName.trim();
  const receiverName = input.receiverName.trim();
  const senderId = input.senderId?.trim();
  const receiverId = input.receiverId?.trim();
  const bookingId = input.bookingId?.trim();
  const carId = input.carId?.trim();

  if (!conversationId) {
    throw new Error("Invalid send-message payload: missing conversationId");
  }

  if (!content) {
    throw new Error("Invalid send-message payload: missing content");
  }

  if (!senderName) {
    throw new Error("Invalid send-message payload: missing senderName");
  }

  if (!receiverName) {
    throw new Error("Invalid send-message payload: missing receiverName");
  }

  return {
    conversationId,
    content,
    senderRole: input.senderRole,
    senderName,
    ...(senderId ? { senderId } : {}),
    ...(receiverId ? { receiverId } : {}),
    receiverName,
    ...(bookingId ? { bookingId } : {}),
    ...(carId ? { carId } : {}),
  };
}

export function buildSendConversationMessagePayloadForConversation(
  conversation: ConversationMessageSeed,
  context: MessagingParticipantContext,
  content: string,
  extras: {
    bookingId?: string;
    carId?: string;
  } = {},
): SendConversationMessagePayload {
  const isRenter = context.activeRole === "renter";
  const receiverId = isRenter
    ? conversation.participants.renteeId
    : conversation.participants.renterId;
  const receiverName = isRenter
    ? conversation.participants.renteeName
    : conversation.participants.renterName;

  return normalizeSendConversationMessagePayload({
    conversationId: conversation.id,
    content,
    senderRole: context.activeRole,
    senderId: context.currentUserId,
    senderName: context.currentUserName?.trim() || "You",
    receiverId,
    receiverName,
    bookingId: extras.bookingId,
    carId: extras.carId ?? conversation.carId,
  });
}

export function buildSendConversationMessagePayloadForParticipant(
  conversationId: string,
  context: MessagingParticipantContext,
  otherParticipantId: string,
  otherParticipantName: string,
  content: string,
  extras: {
    bookingId?: string;
    carId?: string;
  } = {},
): SendConversationMessagePayload {
  return normalizeSendConversationMessagePayload({
    conversationId,
    content,
    senderRole: context.activeRole,
    senderId: context.currentUserId,
    senderName: context.currentUserName?.trim() || "You",
    receiverId: otherParticipantId,
    receiverName: otherParticipantName,
    bookingId: extras.bookingId,
    carId: extras.carId,
  });
}

export async function fetchConversations(
  options: ConversationListRequestOptions,
): Promise<Conversation[]> {
  const payload = await requestJson<unknown>("/api/conversations", {
    method: "GET",
    token: options.token,
    signal: options.signal,
  });

  return normalizeConversationListResponse(payload, options.participantContext);
}

export async function fetchConversationMessages(
  conversationId: string,
  filters: ConversationMessagesFilters = {},
  options: MessagingRequestOptions = {},
): Promise<ConversationMessagesResult> {
  const query = {
    limit: filters.limit,
    offset: filters.offset,
  };

  const payload = await withLegacyRouteFallback(
    () =>
      requestJson<unknown>(`/api/conversations/${conversationId}/messages`, {
        method: "GET",
        token: options.token,
        signal: options.signal,
        query,
      }),
    () =>
      requestJson<unknown>(`/api/conversations/${conversationId}`, {
        method: "GET",
        token: options.token,
        signal: options.signal,
        query,
      }),
  );

  return normalizeConversationMessagesResponse(payload);
}

export async function getOrCreateConversation(
  input: CreateConversationPayload,
  options: MessagingRequestOptions = {},
): Promise<ConversationIdentity> {
  const normalizedInput = normalizeCreateConversationPayload(input);
  const body = buildCreateConversationRequestBody(normalizedInput);
  const payload = await requestJson<unknown>("/api/conversations", {
    method: "POST",
    token: options.token,
    signal: options.signal,
    body,
  });

  return normalizeConversationIdentityResponse(payload);
}

export async function sendConversationMessage(
  input: SendConversationMessagePayload,
  options: MessagingRequestOptions = {},
): Promise<Message> {
  const normalizedInput = normalizeSendConversationMessagePayload(input);
  const modernBody = buildSendConversationMessageRequestBody(normalizedInput);
  const legacyBody = buildLegacySendConversationMessageRequestBody(normalizedInput);

  const payload = await withLegacyRouteFallback(
    () =>
      requestJson<unknown>(`/api/conversations/${normalizedInput.conversationId}/messages`, {
        method: "POST",
        token: options.token,
        signal: options.signal,
        body: modernBody,
      }),
    () =>
      requestJson<unknown>("/api/messages", {
        method: "POST",
        token: options.token,
        signal: options.signal,
        body: legacyBody,
      }),
  );

  return normalizeSendConversationMessageResponse(payload, normalizedInput);
}

export async function markConversationRead(
  conversationId: string,
  options: MessagingRequestOptions = {},
): Promise<MarkConversationReadResult> {
  const normalizedConversationId = conversationId.trim();
  const payload = await withLegacyRouteFallback(
    () =>
      requestJson<unknown>(`/api/conversations/${normalizedConversationId}/read`, {
        method: "POST",
        token: options.token,
        signal: options.signal,
      }),
    () =>
      requestJson<unknown>("/api/messages/read", {
        method: "PATCH",
        token: options.token,
        signal: options.signal,
        body: {
          conversationId: normalizedConversationId,
        },
      }),
  );

  const result = normalizeMarkConversationReadResponse(payload);
  return {
    conversationId: result.conversationId ?? normalizedConversationId,
    marked: result.marked,
  };
}
