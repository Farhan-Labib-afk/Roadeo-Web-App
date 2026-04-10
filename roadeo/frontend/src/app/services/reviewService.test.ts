import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchCarReviews,
  fetchUserReviews,
  fetchBookingReviewStatus,
  submitReview,
  ReviewServiceError,
} from "./reviewService";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

function buildReviewPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "review_123",
    bookingId: "booking_123",
    reviewerId: "user_456",
    reviewerName: "Alex Rentee",
    reviewedUserId: "user_789",
    carId: "car_123",
    rating: 5,
    comment: "Great car, very clean!",
    createdAt: "2026-04-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("reviewService", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    sessionStorage.clear();
  });

  describe("fetchCarReviews", () => {
    it("fetches reviews for a car and returns the response payload", async () => {
      const review = buildReviewPayload();
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ reviews: [review], ratingAvg: 5, ratingCount: 1 }),
      );

      const result = await fetchCarReviews("car_123");

      expect(result).toEqual({
        reviews: [review],
        ratingAvg: 5,
        ratingCount: 1,
      });
      const [url, requestInit] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("http://localhost:4000/api/cars/car_123/reviews");
      expect(requestInit?.method).toBeUndefined();
    });

    it("includes bearer token from localStorage in the request", async () => {
      localStorage.setItem("roadeo_auth_token", "test-token");
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ reviews: [], ratingAvg: 0, ratingCount: 0 }),
      );

      await fetchCarReviews("car_123");

      const [, requestInit] = fetchMock.mock.calls[0];
      expect(requestInit?.headers).toMatchObject({
        "Content-Type": "application/json",
        Authorization: "Bearer test-token",
      });
    });

    it("omits Authorization header when no token is stored", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ reviews: [], ratingAvg: 0, ratingCount: 0 }),
      );

      await fetchCarReviews("car_123");

      const [, requestInit] = fetchMock.mock.calls[0];
      expect(requestInit?.headers).not.toHaveProperty("Authorization");
    });

    it("returns multiple reviews with correct aggregates", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          reviews: [
            buildReviewPayload({ id: "review_1", rating: 5 }),
            buildReviewPayload({ id: "review_2", rating: 3 }),
          ],
          ratingAvg: 4,
          ratingCount: 2,
        }),
      );

      const result = await fetchCarReviews("car_123");

      expect(result.reviews).toHaveLength(2);
      expect(result.ratingAvg).toBe(4);
      expect(result.ratingCount).toBe(2);
    });
  });

  describe("fetchUserReviews", () => {
    it("fetches reviews for a user and returns the response payload", async () => {
      const review = buildReviewPayload({ carTitle: "Toyota RAV4 2024" });
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ reviews: [review], ratingAvg: 5, ratingCount: 1 }),
      );

      const result = await fetchUserReviews("user_456");

      expect(result).toEqual({
        reviews: [review],
        ratingAvg: 5,
        ratingCount: 1,
      });
      const [url] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("http://localhost:4000/api/users/user_456/reviews");
    });

    it("includes carTitle on reviews when provided", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          reviews: [buildReviewPayload({ carTitle: "Honda Civic 2023" })],
          ratingAvg: 4,
          ratingCount: 1,
        }),
      );

      const result = await fetchUserReviews("user_456");

      expect(result.reviews[0].carTitle).toBe("Honda Civic 2023");
    });

    it("handles reviews without carTitle gracefully", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          reviews: [buildReviewPayload()],
          ratingAvg: 5,
          ratingCount: 1,
        }),
      );

      const result = await fetchUserReviews("user_456");

      expect(result.reviews[0].carTitle).toBeUndefined();
    });
  });

  describe("fetchBookingReviewStatus", () => {
    it("returns reviewed=true with reviewId and rating when review exists", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ reviewed: true, reviewId: "review_123", rating: 4 }),
      );

      const result = await fetchBookingReviewStatus("booking_123");

      expect(result).toEqual({ reviewed: true, reviewId: "review_123", rating: 4 });
      const [url] = fetchMock.mock.calls[0];
      expect(String(url)).toBe(
        "http://localhost:4000/api/bookings/booking_123/review/status",
      );
    });

    it("returns reviewed=false with no reviewId or rating when not yet reviewed", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ reviewed: false }));

      const result = await fetchBookingReviewStatus("booking_123");

      expect(result.reviewed).toBe(false);
      expect(result.reviewId).toBeUndefined();
      expect(result.rating).toBeUndefined();
    });
  });

  describe("submitReview", () => {
    it("POSTs rating and comment to the booking review endpoint", async () => {
      const review = buildReviewPayload({ rating: 4, comment: "Good experience." });
      fetchMock.mockResolvedValueOnce(jsonResponse(review, { status: 201 }));

      const result = await submitReview("booking_123", 4, "Good experience.");

      expect(result).toMatchObject({ id: "review_123", rating: 4 });

      const [url, requestInit] = fetchMock.mock.calls[0];
      expect(String(url)).toBe(
        "http://localhost:4000/api/bookings/booking_123/review",
      );
      expect(requestInit?.method).toBe("POST");
      expect(requestInit?.body).toBe(
        JSON.stringify({ rating: 4, comment: "Good experience." }),
      );
    });

    it("sends bearer token in the Authorization header when token exists", async () => {
      localStorage.setItem("roadeo_auth_token", "submit-token");
      fetchMock.mockResolvedValueOnce(jsonResponse(buildReviewPayload()));

      await submitReview("booking_123", 5, "Excellent!");

      const [, requestInit] = fetchMock.mock.calls[0];
      expect(requestInit?.headers).toMatchObject({
        Authorization: "Bearer submit-token",
      });
    });

    it("sends an empty comment string without omitting the field", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(buildReviewPayload({ comment: "" })));

      await submitReview("booking_123", 3, "");

      const [, requestInit] = fetchMock.mock.calls[0];
      expect(requestInit?.body).toBe(JSON.stringify({ rating: 3, comment: "" }));
    });
  });

  describe("ReviewServiceError", () => {
    it("throws ReviewServiceError on a 4xx response with structured error payload", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "NOT_FOUND", message: "Review not found." } },
          { status: 404 },
        ),
      );

      await expect(fetchBookingReviewStatus("booking_missing")).rejects.toMatchObject({
        name: "ReviewServiceError",
        status: 404,
        code: "NOT_FOUND",
        message: "Review not found.",
      });
    });

    it("throws ReviewServiceError on a 403 with FORBIDDEN code", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "FORBIDDEN", message: "Not authorized to submit review." } },
          { status: 403 },
        ),
      );

      await expect(submitReview("booking_123", 5, "Great!")).rejects.toMatchObject({
        name: "ReviewServiceError",
        status: 403,
        code: "FORBIDDEN",
      });
    });

    it("falls back to REQUEST_FAILED code and generic message when error payload is absent", async () => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

      await expect(fetchCarReviews("car_123")).rejects.toMatchObject({
        name: "ReviewServiceError",
        status: 500,
        code: "REQUEST_FAILED",
        message: "Request failed with status 500",
      });
    });

    it("is an instance of both ReviewServiceError and Error", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: { code: "SERVER_ERROR", message: "Oops." } }, { status: 500 }),
      );

      let caught: unknown;
      try {
        await fetchCarReviews("car_123");
      } catch (e) {
        caught = e;
      }

      expect(caught).toBeInstanceOf(ReviewServiceError);
      expect(caught).toBeInstanceOf(Error);
    });
  });

  describe("VITE_API_URL environment variable", () => {
    it("uses the custom API base URL when VITE_API_URL is set", async () => {
      vi.stubEnv("VITE_API_URL", "https://api.example.com");
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ reviews: [], ratingAvg: 0, ratingCount: 0 }),
      );

      await fetchCarReviews("car_abc");

      const [url] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("https://api.example.com/api/cars/car_abc/reviews");
      vi.unstubAllEnvs();
    });

    it("strips trailing slash from VITE_API_URL before building the path", async () => {
      vi.stubEnv("VITE_API_URL", "https://api.example.com/");
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ reviews: [], ratingAvg: 0, ratingCount: 0 }),
      );

      await fetchCarReviews("car_abc");

      const [url] = fetchMock.mock.calls[0];
      expect(String(url)).not.toContain("//api/");
      expect(String(url)).toContain("/api/cars/car_abc/reviews");
      vi.unstubAllEnvs();
    });
  });
});
