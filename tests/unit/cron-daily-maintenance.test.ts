import { afterEach, describe, expect, it, vi } from "vitest";

const mockHeartbeat = vi.fn();
const mockSweep = vi.fn();

vi.mock("@/modules/notifications/sweep", () => ({
  runDatabaseHeartbeat: () => mockHeartbeat(),
  runDailyExpirySweep: () => mockSweep(),
}));

import { POST } from "@/app/api/cron/daily-maintenance/route";

describe("POST /api/cron/daily-maintenance", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  it("returns 503 when CRON_SECRET is missing or too short", async () => {
    delete process.env.CRON_SECRET;
    const res1 = await POST(
      new Request("https://www.trydeedly.xyz/api/cron/daily-maintenance", {
        method: "POST",
      }),
    );
    expect(res1.status).toBe(503);
    expect(res1.headers.get("cache-control")).toBe("no-store");

    process.env.CRON_SECRET = "short";
    const res2 = await POST(
      new Request("https://www.trydeedly.xyz/api/cron/daily-maintenance", {
        method: "POST",
        headers: { Authorization: "Bearer short" },
      }),
    );
    expect(res2.status).toBe(503);
    expect(mockHeartbeat).not.toHaveBeenCalled();
  });

  it("returns 401 when Authorization header is missing or invalid", async () => {
    process.env.CRON_SECRET = "0123456789abcdef0123456789abcdef";

    const resMissing = await POST(
      new Request("https://www.trydeedly.xyz/api/cron/daily-maintenance", {
        method: "POST",
      }),
    );
    expect(resMissing.status).toBe(401);

    const resWrong = await POST(
      new Request("https://www.trydeedly.xyz/api/cron/daily-maintenance", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-secret-value-00000000000" },
      }),
    );
    expect(resWrong.status).toBe(401);
    expect(resWrong.headers.get("cache-control")).toBe("no-store");
    expect(mockHeartbeat).not.toHaveBeenCalled();
  });

  it("executes heartbeat + sweep and returns 200 with no-store when authenticated", async () => {
    process.env.CRON_SECRET = "0123456789abcdef0123456789abcdef";
    mockHeartbeat.mockResolvedValue({
      ok: true,
      dbTime: "2026-12-10 05:00:00+00",
    });
    mockSweep.mockResolvedValue({
      chambersProcessed: 3,
      alertsEvaluated: 2,
      alertsSent: 1,
      alertsDeduplicated: 1,
    });

    const res = await POST(
      new Request("https://www.trydeedly.xyz/api/cron/daily-maintenance", {
        method: "POST",
        headers: {
          Authorization: "Bearer 0123456789abcdef0123456789abcdef",
        },
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      ok: true,
      job: "daily-maintenance",
      heartbeatOk: true,
      dbTime: "2026-12-10 05:00:00+00",
      chambersProcessed: 3,
      alertsEvaluated: 2,
      alertsSent: 1,
      alertsDeduplicated: 1,
    });
    expect(mockHeartbeat).toHaveBeenCalledTimes(1);
    expect(mockSweep).toHaveBeenCalledTimes(1);
  });
});
