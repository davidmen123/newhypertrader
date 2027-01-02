import { describe, expect, it } from "vitest";
import { decodeSpotImage, MAX_SPOT_IMAGE_BYTES } from "./courses/spot-image";

describe("spot image validation", () => {
  it("accepts PNG, JPEG and WebP signatures", () => {
    expect(decodeSpotImage(Buffer.from([137,80,78,71,13,10,26,10]).toString("base64")).ext).toBe("png");
    expect(decodeSpotImage(Buffer.from([255,216,255,1]).toString("base64")).ext).toBe("jpg");
    expect(decodeSpotImage(Buffer.from("RIFF0000WEBP").toString("base64")).ext).toBe("webp");
  });
  it("rejects other data, malformed base64 and oversized files", () => {
    expect(() => decodeSpotImage(Buffer.from("<svg/>").toString("base64"))).toThrow();
    expect(() => decodeSpotImage("%%%")).toThrow();
    expect(() => decodeSpotImage(Buffer.alloc(MAX_SPOT_IMAGE_BYTES + 1).toString("base64"))).toThrow();
  });
});
