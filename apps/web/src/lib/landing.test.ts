import { vi } from "vitest";
import { remember } from "./landing";

describe("remember", () => {
  it("loads once for ten minutes", async () => {
    const load = vi.fn(async () => "value");
    const get = remember(load);
    await get(0);
    expect(await get(9 * 60_000)).toBe("value");
    expect(load).toHaveBeenCalledTimes(1);
    await get(11 * 60_000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("tries again after a failure", async () => {
    const load = vi
      .fn<() => Promise<string | null>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue("value");
    const get = remember(load);
    expect(await get(0)).toBeNull();
    expect(await get(1)).toBe("value");
  });
});
