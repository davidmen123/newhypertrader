import { afterEach, describe, expect, it, vi } from "vitest";
import { readMaterial } from "./materials";
import { coursesRouter } from "../routers/courses";
import { MAX_MATERIAL_BYTES, useStorageBackend } from "./storage";
import type { TrpcContext } from "../_core/context";

const VTT = "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n字幕";
const MD = "# 市场结构\n\n正文段落";

function stubStorageEnv() {
  vi.stubEnv("COURSE_MATERIALS_STORAGE", "storage");
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
}

function context(cookie = "", origin = "https://www.pnlnote.com") {
  return {
    isAdmin: false,
    user: null,
    req: { headers: { cookie, origin } },
    res: { setHeader: vi.fn() },
  } as unknown as TrpcContext;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("storage-backed course materials", () => {
  it("reads VTT and Markdown from the private bucket", async () => {
    stubStorageEnv();
    const bodies = [VTT, MD];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(bodies.shift(), { status: 200 }))
    );
    const vtt = await readMaterial("01", "vtt");
    const md = await readMaterial("01", "md");
    expect(vtt).toEqual({ available: true, content: VTT });
    expect(md).toEqual({ available: true, content: MD });
  });

  it("rejects reading materials without a member session", async () => {
    stubStorageEnv();
    vi.stubEnv("COURSE_AUTH_ENABLED", "true");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      coursesRouter
        .createCaller(context())
        .material({ lessonId: "01", kind: "vtt" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails when Storage rejects the server key", async () => {
    stubStorageEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 401 }))
    );
    await expect(readMaterial("01", "md")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("degrades honestly when the object does not exist", async () => {
    stubStorageEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Object not found", { status: 404 }))
    );
    expect(await readMaterial("01", "md")).toEqual({
      available: false,
      content: "",
    });
  });

  it("never touches Storage for path traversal or unpublished lessons", async () => {
    stubStorageEnv();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(readMaterial("../../.env", "md")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(readMaterial("999999", "vtt")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects objects larger than 1 MiB", async () => {
    stubStorageEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array(MAX_MATERIAL_BYTES + 1), { status: 200 })
      )
    );
    await expect(readMaterial("01", "md")).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
  });

  it("rejects non-WEBVTT subtitle content", async () => {
    stubStorageEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>bad</html>", { status: 200 }))
    );
    await expect(readMaterial("01", "vtt")).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
  });

  it("surfaces Storage download failures as unavailable", async () => {
    stubStorageEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      })
    );
    await expect(readMaterial("01", "md")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });
});

describe("material backend selection", () => {
  it("uses Storage in production and local files otherwise, with overrides", () => {
    expect(useStorageBackend({ NODE_ENV: "production" })).toBe(true);
    expect(useStorageBackend({ NODE_ENV: "development" })).toBe(false);
    expect(
      useStorageBackend({ NODE_ENV: "development", COURSE_MATERIALS_STORAGE: "storage" })
    ).toBe(true);
    expect(
      useStorageBackend({ NODE_ENV: "production", COURSE_MATERIALS_STORAGE: "local" })
    ).toBe(false);
  });
});
