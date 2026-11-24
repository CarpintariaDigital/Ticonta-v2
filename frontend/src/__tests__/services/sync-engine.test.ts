import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { syncEngine, HEALTH_CHECK_ENDPOINT } from "@/services/sync-engine";
import { useSyncStore } from "@/store/sync.store";
import { apiClient } from "@/services/auth";

describe("Sync Engine Infrastructure", () => {
  const originalEnv = process.env.NEXT_PUBLIC_SYNC_ENABLED;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SYNC_ENABLED = originalEnv;
  });

  it("initializes sync engine singleton instance", () => {
    expect(syncEngine).toBeDefined();
    expect(typeof syncEngine.sync).toBe("function");
    expect(typeof syncEngine.queueOperation).toBe("function");
    expect(typeof syncEngine.checkConnectivity).toBe("function");
    expect(HEALTH_CHECK_ENDPOINT).toBe("/api/v1/health");
  });

  it("can inspect and update sync store state", () => {
    useSyncStore.getState().setIsOnline(true);
    useSyncStore.getState().setPendingCount(3);

    const state = useSyncStore.getState();
    expect(state.isOnline).toBe(true);
    expect(state.pendingCount).toBe(3);
  });

  describe("SYNC_ENABLED controls network requests", () => {
    it("when NEXT_PUBLIC_SYNC_ENABLED is false (or default): makes no network calls during sync or health check", async () => {
      process.env.NEXT_PUBLIC_SYNC_ENABLED = "false";

      const getSpy = vi.spyOn(apiClient, "get");
      const postSpy = vi.spyOn(apiClient, "post");

      const connected = await syncEngine.checkConnectivity();
      expect(connected).toBe(false);
      expect(getSpy).not.toHaveBeenCalled();

      const syncResult = await syncEngine.sync();
      expect(syncResult.success).toBe(true);
      expect(syncResult.processed).toBe(0);
      expect(postSpy).not.toHaveBeenCalled();
    });

    it("when NEXT_PUBLIC_SYNC_ENABLED is true: calls /api/v1/health and sets online on 200", async () => {
      process.env.NEXT_PUBLIC_SYNC_ENABLED = "true";

      const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
        data: { status: "healthy", version: "2.4.0" },
      });

      const connected = await syncEngine.checkConnectivity();
      expect(getSpy).toHaveBeenCalledTimes(1);
      expect(getSpy).toHaveBeenCalledWith(HEALTH_CHECK_ENDPOINT);
      expect(connected).toBe(true);
      expect(useSyncStore.getState().isOnline).toBe(true);
    });

    it("when NEXT_PUBLIC_SYNC_ENABLED is true: sets offline on network error", async () => {
      process.env.NEXT_PUBLIC_SYNC_ENABLED = "true";

      const getSpy = vi.spyOn(apiClient, "get").mockRejectedValue(new Error("Network Error"));

      const connected = await syncEngine.checkConnectivity();
      expect(getSpy).toHaveBeenCalledTimes(1);
      expect(getSpy).toHaveBeenCalledWith(HEALTH_CHECK_ENDPOINT);
      expect(connected).toBe(false);
      expect(useSyncStore.getState().isOnline).toBe(false);
    });
  });
});
