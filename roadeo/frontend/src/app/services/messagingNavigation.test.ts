import { describe, expect, it } from "vitest";
import {
  buildInboxPath,
  readLegacyInboxConversationId,
  readInboxCarId,
} from "./messagingNavigation";

describe("buildInboxPath", () => {
  describe("base path", () => {
    it("returns the rentee inbox path when no threadId or carId", () => {
      expect(buildInboxPath("rentee")).toBe("/rentee/messages");
    });

    it("returns the renter inbox path when no threadId or carId", () => {
      expect(buildInboxPath("renter")).toBe("/renter/messages");
    });
  });

  describe("with threadId", () => {
    it("appends the threadId as a path segment", () => {
      expect(buildInboxPath("rentee", "thread_abc")).toBe("/rentee/messages/thread_abc");
    });

    it("URL-encodes special characters in threadId", () => {
      expect(buildInboxPath("rentee", "thread a/b")).toBe("/rentee/messages/thread%20a%2Fb");
    });

    it("trims whitespace from threadId", () => {
      expect(buildInboxPath("rentee", "  thread_abc  ")).toBe("/rentee/messages/thread_abc");
    });

    it("ignores threadId when it is an empty string", () => {
      expect(buildInboxPath("rentee", "")).toBe("/rentee/messages");
    });

    it("ignores threadId when it is whitespace only", () => {
      expect(buildInboxPath("rentee", "   ")).toBe("/rentee/messages");
    });

    it("ignores threadId when it is null", () => {
      expect(buildInboxPath("rentee", null)).toBe("/rentee/messages");
    });

    it("ignores threadId when it is undefined", () => {
      expect(buildInboxPath("rentee", undefined)).toBe("/rentee/messages");
    });
  });

  describe("with carId", () => {
    it("appends carId as a query parameter when no threadId", () => {
      expect(buildInboxPath("rentee", null, { carId: "car_123" })).toBe(
        "/rentee/messages?carId=car_123",
      );
    });

    it("appends carId as a query parameter alongside a threadId path segment", () => {
      expect(buildInboxPath("rentee", "thread_abc", { carId: "car_123" })).toBe(
        "/rentee/messages/thread_abc?carId=car_123",
      );
    });

    it("URL-encodes special characters in carId", () => {
      expect(buildInboxPath("rentee", null, { carId: "car 1&2" })).toBe(
        "/rentee/messages?carId=car+1%262",
      );
    });

    it("trims whitespace from carId", () => {
      expect(buildInboxPath("rentee", null, { carId: "  car_123  " })).toBe(
        "/rentee/messages?carId=car_123",
      );
    });

    it("omits query string when carId is an empty string", () => {
      expect(buildInboxPath("rentee", null, { carId: "" })).toBe("/rentee/messages");
    });

    it("omits query string when carId is whitespace only", () => {
      expect(buildInboxPath("rentee", null, { carId: "   " })).toBe("/rentee/messages");
    });

    it("omits query string when carId is null", () => {
      expect(buildInboxPath("rentee", null, { carId: null })).toBe("/rentee/messages");
    });

    it("omits query string when options object is omitted", () => {
      expect(buildInboxPath("renter", "thread_abc")).toBe("/renter/messages/thread_abc");
    });
  });
});

describe("readLegacyInboxConversationId", () => {
  it("returns the conversation id from the search string", () => {
    expect(readLegacyInboxConversationId("?conversation=thread_xyz")).toBe("thread_xyz");
  });

  it("returns null when conversation param is absent", () => {
    expect(readLegacyInboxConversationId("?carId=car_123")).toBeNull();
  });

  it("returns null for an empty search string", () => {
    expect(readLegacyInboxConversationId("")).toBeNull();
  });

  it("returns null when conversation param is an empty string", () => {
    expect(readLegacyInboxConversationId("?conversation=")).toBeNull();
  });

  it("returns null when conversation param is whitespace only", () => {
    expect(readLegacyInboxConversationId("?conversation=   ")).toBeNull();
  });

  it("trims whitespace from the conversation value", () => {
    expect(readLegacyInboxConversationId("?conversation=+thread_xyz+")).toBe("thread_xyz");
  });

  it("reads the first param when multiple params are present", () => {
    expect(readLegacyInboxConversationId("?conversation=thread_xyz&carId=car_123")).toBe("thread_xyz");
  });
});

describe("readInboxCarId", () => {
  it("returns the carId from the search string", () => {
    expect(readInboxCarId("?carId=car_123")).toBe("car_123");
  });

  it("returns null when carId param is absent", () => {
    expect(readInboxCarId("?conversation=thread_xyz")).toBeNull();
  });

  it("returns null for an empty search string", () => {
    expect(readInboxCarId("")).toBeNull();
  });

  it("returns null when carId param is an empty string", () => {
    expect(readInboxCarId("?carId=")).toBeNull();
  });

  it("returns null when carId param is whitespace only", () => {
    expect(readInboxCarId("?carId=   ")).toBeNull();
  });

  it("reads carId alongside other params", () => {
    expect(readInboxCarId("?conversation=thread_xyz&carId=car_456")).toBe("car_456");
  });
});
