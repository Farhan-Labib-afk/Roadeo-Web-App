import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchOwnerListingDetail } from "./listingService";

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

describe("listingService", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    sessionStorage.clear();
  });

  it("requests owner listing detail from the current app origin by default", async () => {
    localStorage.setItem("roadeo_auth_token", "owner-token");

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: "car_owner_123",
        ownerId: "owner_123",
        ownerNameSnapshot: "Owner Detail",
        make: "Honda",
        model: "Civic",
        year: 2024,
        imageUrl: "https://example.com/civic.jpg",
        imageUrls: ["https://example.com/civic.jpg"],
        pricePerDay: "75.00",
        location: "Downtown Calgary",
        city: "Calgary",
        transmission: "automatic",
        fuelType: "hybrid",
        seats: 5,
        driverOption: "both",
        cargoVolumeL: 520,
        trunkDepthCm: 102,
        trunkWidthCm: 118,
        trunkHeightCm: 58,
        seatsFoldFlat: true,
        description: "Owner listing detail payload.",
        available: true,
        features: ["CarPlay"],
        createdAt: "2026-03-20T08:00:00.000Z",
      }),
    );

    const listing = await fetchOwnerListingDetail("car_owner_123");

    expect(listing.id).toBe("car_owner_123");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, requestInit] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${window.location.origin}/api/cars/car_owner_123`);
    expect(requestInit?.method).toBe("GET");
    expect(requestInit?.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer owner-token",
    });
  });
});
