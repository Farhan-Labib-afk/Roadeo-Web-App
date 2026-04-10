import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveBookingRequest,
  cancelBookingRequest,
  createBookingRequest,
  fetchBooking,
  fetchOwnerBookings,
  fetchRenteeBookings,
  rejectBookingRequest,
  updateBookingStatusRequest,
} from "./bookingService";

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

function buildCarPayload() {
  return {
    id: "car_123",
    ownerId: "owner_123",
    ownerNameSnapshot: "Farhan Owner",
    make: "Toyota",
    model: "RAV4",
    year: 2024,
    imageUrl: "https://example.com/car.jpg",
    imageUrls: ["https://example.com/car.jpg"],
    pricePerDay: "89.00",
    location: "Downtown Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 580,
    trunkDepthCm: 100,
    trunkWidthCm: 120,
    trunkHeightCm: 70,
    seatsFoldFlat: true,
    description: "Spacious SUV for weekend trips.",
    available: true,
    features: ["CarPlay", "Heated seats"],
    createdAt: "2026-03-20T10:00:00.000Z",
  };
}

function buildBookingPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "booking_123",
    carId: "car_123",
    car: buildCarPayload(),
    renteeId: "rentee_123",
    renteeNameSnapshot: "Alex Rentee",
    renteeEmailSnapshot: "alex@example.com",
    ownerId: "owner_123",
    startDate: "2026-04-10T09:00:00.000Z",
    endDate: "2026-04-13T18:00:00.000Z",
    totalPrice: "267.00",
    status: "approved",
    message: "Please confirm pickup at 9:30 AM.",
    createdAt: "2026-03-21T12:00:00.000Z",
    updatedAt: "2026-03-21T14:00:00.000Z",
    ...overrides,
  };
}

describe("bookingService", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    sessionStorage.clear();
  });

  it("fetches owner bookings with mapped filters and bearer auth", async () => {
    localStorage.setItem("roadeo_auth_token", "owner-token");

    const futureApproved = buildBookingPayload({
      id: "booking_future_owner",
      status: "approved",
      endDate: "2099-04-13T18:00:00.000Z",
    });
    const pendingBooking = buildBookingPayload({
      id: "booking_pending_owner",
      status: "pending",
      endDate: "2099-04-08T18:00:00.000Z",
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ bookings: [futureApproved, pendingBooking] }),
    );

    const bookings = await fetchOwnerBookings({
      carId: "car_123",
      page: 2,
      limit: 10,
      upcomingOnly: true,
    });

    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      id: "booking_future_owner",
      status: "approved",
      startDate: "2026-04-10",
      endDate: "2099-04-13",
      totalPrice: 267,
      carId: "car_123",
    });
    expect(bookings[0].car?.make).toBe("Toyota");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, requestInit] = fetchMock.mock.calls[0];
    const parsedUrl = new URL(String(url));

    expect(parsedUrl.origin).toBe("http://localhost:4000");
    expect(parsedUrl.pathname).toBe("/api/bookings");
    expect(parsedUrl.searchParams.get("role")).toBe("as_owner");
    expect(parsedUrl.searchParams.get("carId")).toBe("car_123");
    expect(parsedUrl.searchParams.get("page")).toBe("2");
    expect(parsedUrl.searchParams.get("limit")).toBe("10");
    expect(parsedUrl.searchParams.get("upcomingOnly")).toBe("true");

    expect(requestInit?.method).toBe("GET");
    expect(requestInit?.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer owner-token",
    });
  });

  it("accepts the current backend booking list route shape even when nested car data is partial", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        bookings: [
          {
            id: "booking_backend_list_shape",
            carId: "car_123",
            car: {
              make: "Toyota",
              model: "RAV4",
              year: 2024,
              imageUrl: "https://example.com/car.jpg",
              city: "Calgary",
            },
            renteeId: "rentee_123",
            renteeNameSnapshot: "Alex Rentee",
            renteeEmailSnapshot: "alex@example.com",
            ownerId: "owner_123",
            ownerName: "Farhan Owner",
            renteeName: "Alex Rentee",
            startDate: "2026-04-10T09:00:00.000Z",
            endDate: "2026-04-13T18:00:00.000Z",
            totalPrice: "267.00",
            status: "pending",
            message: "Please confirm pickup at 9:30 AM.",
            createdAt: "2026-03-21T12:00:00.000Z",
            updatedAt: "2026-03-21T14:00:00.000Z",
          },
        ],
      }),
    );

    const bookings = await fetchOwnerBookings();

    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      id: "booking_backend_list_shape",
      status: "pending",
      renteeName: "Alex Rentee",
      renteeEmail: "alex@example.com",
      totalPrice: 267,
    });
    expect(bookings[0].car).toBeUndefined();
  });

  it("fetches rentee bookings and preserves the rentee role filter", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: {
          bookings: [
            buildBookingPayload({
              id: "booking_rentee_pending",
              status: "pending",
            }),
          ],
        },
      }),
    );

    const bookings = await fetchRenteeBookings({ status: "pending" });

    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      id: "booking_rentee_pending",
      status: "pending",
      renteeName: "Alex Rentee",
      renteeEmail: "alex@example.com",
    });

    const [url] = fetchMock.mock.calls[0];
    const parsedUrl = new URL(String(url));
    expect(parsedUrl.searchParams.get("role")).toBe("as_rentee");
    expect(parsedUrl.searchParams.get("status")).toBe("pending");
  });

  it("fetches a single booking detail and unwraps data envelopes", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: {
          booking: buildBookingPayload({
            id: "booking_detail",
            message: "Late evening pickup works best.",
          }),
        },
      }),
    );

    const booking = await fetchBooking("booking_detail");

    expect(booking).toMatchObject({
      id: "booking_detail",
      carId: "car_123",
      message: "Late evening pickup works best.",
      totalPrice: 267,
    });
    expect(booking.car?.ownerName).toBe("Farhan Owner");

    const [url, requestInit] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/api/bookings/booking_detail");
    expect(requestInit?.method).toBe("GET");
  });

  it("normalizes the current backend detail create and status route shapes without requiring envelopes", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          ...buildBookingPayload({
            id: "booking_detail_route_shape",
          }),
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            ...buildBookingPayload({
              id: "booking_create_route_shape",
              status: "pending",
              car: undefined,
            }),
          },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          ...buildBookingPayload({
            id: "booking_status_route_shape",
            status: "approved",
            car: undefined,
          }),
        }),
      );

    const detail = await fetchBooking("booking_detail_route_shape");
    const created = await createBookingRequest({
      carId: "car_123",
      startDate: "2026-04-10",
      endDate: "2026-04-13",
      message: "Please confirm pickup.",
    });
    const updated = await updateBookingStatusRequest("booking_status_route_shape", {
      status: "approved",
    });

    expect(detail.car?.make).toBe("Toyota");
    expect(created).toMatchObject({
      id: "booking_create_route_shape",
      status: "pending",
      renteeName: "Alex Rentee",
    });
    expect(created.car).toBeUndefined();
    expect(updated).toMatchObject({
      id: "booking_status_route_shape",
      status: "approved",
    });
    expect(updated.car).toBeUndefined();
  });

  it("creates a booking request with only the allowed POST body fields", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: buildBookingPayload({
          id: "booking_created",
          status: "pending",
        }),
      }, { status: 201 }),
    );

    const booking = await createBookingRequest({
      carId: "  car_123  ",
      startDate: " 2026-04-10 ",
      endDate: " 2026-04-13 ",
      message: "  Please confirm pickup.  ",
    });

    expect(booking).toMatchObject({
      id: "booking_created",
      status: "pending",
    });

    const [, requestInit] = fetchMock.mock.calls[0];
    expect(requestInit?.method).toBe("POST");
    expect(requestInit?.body).toBe(
      JSON.stringify({
        carId: "car_123",
        startDate: "2026-04-10",
        endDate: "2026-04-13",
        message: "Please confirm pickup.",
      }),
    );
  });

  it("rejects timestamp strings before sending create booking requests", async () => {
    await expect(
      createBookingRequest({
        carId: "car_123",
        startDate: "2026-04-10T09:00:00.000Z",
        endDate: "2026-04-13",
      }),
    ).rejects.toThrow("Booking dates must use YYYY-MM-DD format");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends status mutations only through the status route and supports approve reject and cancel wrappers", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(buildBookingPayload({ id: "booking_approve", status: "approved" })),
      )
      .mockResolvedValueOnce(
        jsonResponse(buildBookingPayload({ id: "booking_reject", status: "rejected", message: "Need different dates" })),
      )
      .mockResolvedValueOnce(
        jsonResponse(buildBookingPayload({ id: "booking_cancel", status: "cancelled", message: "Plans changed" })),
      )
      .mockResolvedValueOnce(
        jsonResponse(buildBookingPayload({ id: "booking_manual_update", status: "cancelled", message: "Owner approved cancellation" })),
      );

    await approveBookingRequest("booking_approve");
    await rejectBookingRequest("booking_reject", "  Need different dates  ");
    await cancelBookingRequest("booking_cancel", "  Plans changed  ");
    const cancelled = await updateBookingStatusRequest("booking_manual_update", {
      status: "cancelled",
      message: "  Owner approved cancellation  ",
    });

    expect(cancelled.status).toBe("cancelled");

    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:4000/api/bookings/booking_approve/status");
    expect(fetchMock.mock.calls[1][0]).toBe("http://localhost:4000/api/bookings/booking_reject/status");
    expect(fetchMock.mock.calls[2][0]).toBe("http://localhost:4000/api/bookings/booking_cancel/status");
    expect(fetchMock.mock.calls[3][0]).toBe("http://localhost:4000/api/bookings/booking_manual_update/status");

    expect(fetchMock.mock.calls[0][1]?.method).toBe("PATCH");
    expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ status: "approved" }));
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      JSON.stringify({ status: "rejected", message: "Need different dates" }),
    );
    expect(fetchMock.mock.calls[2][1]?.body).toBe(
      JSON.stringify({ status: "cancelled", message: "Plans changed" }),
    );
    expect(fetchMock.mock.calls[3][1]?.body).toBe(
      JSON.stringify({ status: "cancelled", message: "Owner approved cancellation" }),
    );
  });

  it("surfaces backend errors as BookingServiceError with status code and details", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: "DATE_CONFLICT",
            message: "The selected dates overlap an approved booking.",
            details: { carId: "car_123" },
          },
        },
        { status: 409 },
      ),
    );

    await expect(
      createBookingRequest({
        carId: "car_123",
        startDate: "2026-04-10",
        endDate: "2026-04-13",
      }),
    ).rejects.toMatchObject({
      name: "BookingServiceError",
      status: 409,
      code: "DATE_CONFLICT",
      message: "The selected dates overlap an approved booking.",
      details: { carId: "car_123" },
    });
  });
});
