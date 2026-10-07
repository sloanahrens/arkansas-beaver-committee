import { describe, expect, it } from "vitest";

import { GET as apiHealthGET } from "@/app/api/health/route";
import { GET as healthGET } from "@/app/health/route";

const healthRoutes = [
  { name: "/api/health", GET: apiHealthGET },
  { name: "/health", GET: healthGET },
];

describe("health routes", () => {
  it.each(healthRoutes)(
    "$name returns 200 with a healthy JSON body",
    async ({ GET }) => {
      const response = await GET();

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("application/json");

      const body = await response.json();
      expect(body.status).toBe("healthy");
      expect(typeof body.timestamp).toBe("string");
      expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    }
  );
});
