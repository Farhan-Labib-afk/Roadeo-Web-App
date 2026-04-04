import type { Review } from "../types";
import { readAuthToken } from "./authStorage";

const DEFAULT_API_BASE_URL = "http://localhost:4000";

function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return (envUrl && envUrl.trim() ? envUrl : DEFAULT_API_BASE_URL).replace(
    /\/$/,
    ""
  );
}

function buildUrl(path: string): string {
  return new URL(path, getApiBaseUrl()).toString();
}

function buildHeaders(token?: string): HeadersInit {
  const resolvedToken = token ?? readAuthToken();
  return {
    "Content-Type": "application/json",
    ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
  };
}

export class ReviewServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ReviewServiceError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  token?: string
): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: { ...buildHeaders(token), ...(init.headers ?? {}) },
  });

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const code = payload?.error?.code ?? "REQUEST_FAILED";
    const message =
      payload?.error?.message ?? `Request failed with status ${response.status}`;
    throw new ReviewServiceError(message, response.status, code);
  }

  return payload as T;
}

export type CarReviewsResponse = {
  reviews: Review[];
  ratingAvg: number;
  ratingCount: number;
};

export type UserReviewsResponse = {
  reviews: (Review & { carTitle?: string })[];
  ratingAvg: number;
  ratingCount: number;
};

export type ReviewStatusResponse = {
  reviewed: boolean;
  reviewId?: string;
  rating?: number;
};

export async function fetchCarReviews(
  carId: string
): Promise<CarReviewsResponse> {
  return request<CarReviewsResponse>(`/api/cars/${carId}/reviews`);
}

export async function fetchUserReviews(
  userId: string
): Promise<UserReviewsResponse> {
  return request<UserReviewsResponse>(`/api/users/${userId}/reviews`);
}

export async function fetchBookingReviewStatus(
  bookingId: string
): Promise<ReviewStatusResponse> {
  return request<ReviewStatusResponse>(
    `/api/bookings/${bookingId}/review/status`
  );
}

export async function submitReview(
  bookingId: string,
  rating: number,
  comment: string
): Promise<Review> {
  return request<Review>(`/api/bookings/${bookingId}/review`, {
    method: "POST",
    body: JSON.stringify({ rating, comment }),
  });
}
