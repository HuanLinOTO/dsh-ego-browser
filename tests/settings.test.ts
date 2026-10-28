import { describe, it, expect } from "vitest";
import { installEgoBrowserSettings } from "../src/settings.ts";
import { entrySource } from "../src/config.ts";
import type { EgoBrowserEntryConfig, VolatileLike } from "../src/types.ts";

/** Stand-in for a Cordis volatile reference. */
function ref<T>(value: T): VolatileLike<T> {
  return { get: () => value };
}

/** A complete entry config with sane defaults; override individual fields as needed. */
function entryConfig(overrides: Partial<EgoBrowserEntryConfig> = {}): EgoBrowserEntryConfig {
  return {
    isolateSpaces: ref(false),
    idleTimeoutMin: ref(0),
    disableFrameRelay: ref(false),
    chromePath: ref(""),
    captureBackend: ref("auto"),
    streamProfile: ref("balanced"),
    cdpFps: ref(20),
    cdpQuality: ref(55),
    cdpMaxWidth: ref(960),
    cdpBackstopIntervalMs: ref(3000),
    ffmpegFps: ref(20),
    ffmpegMaxWidth: ref(1280),
    ffmpegBitrateKbps: ref(4000),
    ffmpegEncoder: ref("auto"),
    ffmpegPath: ref(""),
    githubMirror: ref(""),
    egoCliArgs: ref(""),
    chromeArgs: ref(""),
    ...overrides,
  };
}

interface Harness {
  bridge: ReturnType<typeof installEgoBrowserSettings>;
  policies: { auto?: boolean }[];
  fire: () => void;
}

/** Build a structural EgoContext that records configure() policy + volatile-update listeners. */
function harness(config: EgoBrowserEntryConfig): Harness {
  const policies: { auto?: boolean }[] = [];
  const listeners = new Set<() => void>();
  const settings = { configure: (presentation: { auto?: boolean }) => { policies.push(presentation); return () => {}; } };
  const ctx: any = {
    fiber: { state: 0 },
    inject: (_names: string[], callback: (sctx: unknown) => unknown) => callback({
      settings,
      effect: (factory: () => unknown) => factory(),
    }),
    on: (_event: string, fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); },
    logger: () => ({ warn: () => {} }),
  };
  const bridge = installEgoBrowserSettings(ctx, config);
  return { bridge, policies, fire: () => { for (const fn of [...listeners]) fn(); } };
}

describe("ego-browser settings bridge (rc.1 profile-owned Config)", () => {
  it("declares auto:false on the injected settings service", () => {
    const { policies } = harness(entryConfig());
    expect(policies).toEqual([{ auto: false }]);
  });

  it("reads the live canonical config from the volatile entry references", () => {
    const config = entryConfig({ captureBackend: ref("ffmpeg"), ffmpegPath: ref("C:\\ffmpeg.exe") });
    const { bridge } = harness(config);
    expect(bridge.source().captureBackend).toBe("ffmpeg");
    expect(bridge.source().ffmpegPath).toBe("C:\\ffmpeg.exe");
  });

  it("relays loader/volatile-update to onChange listeners", () => {
    const { bridge, fire } = harness(entryConfig());
    let hits = 0;
    const off = bridge.onChange(() => { hits += 1; });
    fire();
    expect(hits).toBe(1);
    off();
    fire();
    expect(hits).toBe(1);
  });

  it("entrySource carries legacy read-compatible keys through to resolveConfig", () => {
    const config = entryConfig({ castFpsCap: 60, screencastQuality: 70 });
    const raw = entrySource(config);
    expect(raw.castFpsCap).toBe(60);
    expect(raw.screencastQuality).toBe(70);
  });
});
