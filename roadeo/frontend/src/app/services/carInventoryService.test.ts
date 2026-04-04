import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchInventoryCarDetail,
  getFallbackImage,
  normalizeInventoryDetailResponse,
} from "./carInventoryService";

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

function buildInventoryDetailPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "car_detail_123",
    ownerId: "owner_123",
    ownerNameSnapshot: "Farhan Owner",
    make: "Honda",
    model: "CR-V",
    year: 2024,
    imageUrl: "https://example.com/detail.jpg",
    imageUrls: [
      "https://example.com/detail.jpg",
      "https://example.com/detail-2.jpg",
    ],
    pricePerDay: "82.50",
    location: "Kensington, Calgary",
    city: "Calgary",
    transmission: "automatic",
    fuelType: "hybrid",
    seats: 5,
    driverOption: "both",
    cargoVolumeL: 590,
    trunkDepthCm: 104,
    trunkWidthCm: 118,
    trunkHeightCm: 72,
    seatsFoldFlat: true,
    description: "Comfortable SUV with flexible cargo space.",
    available: true,
    features: ["Adaptive cruise", "CarPlay"],
    createdAt: "2026-03-20T08:00:00.000Z",
    owner: {
      id: "owner_123",
      name: "Farhan Owner",
      location: "Calgary, AB",
      ratingAvg: "4.80",
      ratingCount: 12,
      memberSince: "2024-01-10T00:00:00.000Z",
    },
    bookedDateRanges: [
      {
        startDate: "2026-04-10T09:00:00.000Z",
        endDate: "2026-04-13T18:00:00.000Z",
      },
      {
        startDate: "2026-05-01T09:00:00.000Z",
        endDate: "2026-05-05T18:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

describe("carInventoryService inventory detail", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("normalizes a full inventory detail payload with owner summary and booked dates", () => {
    const detail = normalizeInventoryDetailResponse(buildInventoryDetailPayload());

    expect(detail.car).toMatchObject({
      id: "car_detail_123",
      ownerId: "owner_123",
      ownerName: "Farhan Owner",
      make: "Honda",
      model: "CR-V",
      year: 2024,
      pricePerDay: 82.5,
      seatsFoldFlat: true,
    });
    expect(detail.owner).toMatchObject({
      id: "owner_123",
      name: "Farhan Owner",
      location: "Calgary, AB",
      ratingAvg: 4.8,
      ratingCount: 12,
    });
    expect(detail.bookedDateRanges).toHaveLength(2);
    expect(detail.bookedDateRanges[0]).toEqual({
      startDate: "2026-04-10T09:00:00.000Z",
      endDate: "2026-04-13T18:00:00.000Z",
    });
    expect(detail.cargoPresets.length).toBeGreaterThan(0);
    expect(detail.traits.badges.length).toBeGreaterThan(0);
  });

  it("unwraps a data envelope and requests the public inventory detail endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: buildInventoryDetailPayload({
          id: "car_detail_wrapped",
        }),
      }),
    );

    const detail = await fetchInventoryCarDetail("car_detail_wrapped");

    expect(detail.car.id).toBe("car_detail_wrapped");
    expect(detail.owner.name).toBe("Farhan Owner");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, requestInit] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${window.location.origin}/api/inventory/car_detail_wrapped`);
    expect(requestInit?.method).toBe("GET");
    expect(requestInit?.headers).toMatchObject({
      "Content-Type": "application/json",
    });
  });

  it("falls back to a generated image and owner summary defaults when optional fields are missing", () => {
    const detail = normalizeInventoryDetailResponse(
      buildInventoryDetailPayload({
        imageUrl: "",
        imageUrls: [],
        owner: {
          name: "Fallback Owner",
        },
      }),
    );

    expect(detail.car.imageUrl).toBe(getFallbackImage(0));
    expect(detail.owner).toMatchObject({
      id: "owner_123",
      name: "Fallback Owner",
    });
    expect(detail.bookedDateRanges).toHaveLength(2);
  });

  it("ignores malformed booked date rows instead of failing the whole normalization", () => {
    const detail = normalizeInventoryDetailResponse(
      buildInventoryDetailPayload({
        bookedDateRanges: [
          {
            startDate: "2026-04-10T09:00:00.000Z",
            endDate: "2026-04-13T18:00:00.000Z",
          },
          {
            startDate: 42,
            endDate: "2026-05-05T18:00:00.000Z",
          },
          null,
        ],
      }),
    );

    expect(detail.bookedDateRanges).toEqual([
      {
        startDate: "2026-04-10T09:00:00.000Z",
        endDate: "2026-04-13T18:00:00.000Z",
      },
    ]);
  });

  it("throws for invalid car payloads that are missing required fields", () => {
    expect(() =>
      normalizeInventoryDetailResponse(
        buildInventoryDetailPayload({
          ownerNameSnapshot: undefined,
          owner: undefined,
        }),
      ),
    ).toThrow("Invalid inventory detail payload: missing owner name");
  });

  it("throws on non-ok detail responses so callers can surface page errors", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: "NOT_FOUND",
            message: "Car listing not found",
          },
        },
        { status: 404 },
      ),
    );

    await expect(fetchInventoryCarDetail("missing_car")).rejects.toThrow(
      "Inventory detail request failed with status 404",
    );
  });
});
