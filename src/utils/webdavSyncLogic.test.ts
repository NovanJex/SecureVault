import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { decideWebDavSyncAction } from "./webdavSyncLogic.ts";

describe("decideWebDavSyncAction", () => {
  it("uploads when server file does not exist", () => {
    assert.equal(
      decideWebDavSyncAction({
        serverExists: false,
        serverKey: "",
        localHash: "h1",
        snapshot: null,
      }),
      "upload"
    );
  });

  it("returns noop when neither server nor local changed", () => {
    assert.equal(
      decideWebDavSyncAction({
        serverExists: true,
        serverKey: "etag-1",
        localHash: "h1",
        snapshot: { serverKey: "etag-1", localHash: "h1" },
      }),
      "noop"
    );
  });

  it("uploads when only local changed and serverKey matches", () => {
    assert.equal(
      decideWebDavSyncAction({
        serverExists: true,
        serverKey: "etag-1",
        localHash: "h2",
        snapshot: { serverKey: "etag-1", localHash: "h1" },
      }),
      "upload"
    );
  });

  it("downloads when only server changed", () => {
    assert.equal(
      decideWebDavSyncAction({
        serverExists: true,
        serverKey: "etag-2",
        localHash: "h1",
        snapshot: { serverKey: "etag-1", localHash: "h1" },
      }),
      "download"
    );
  });

  it("detects conflict when both server and local changed", () => {
    assert.equal(
      decideWebDavSyncAction({
        serverExists: true,
        serverKey: "etag-2",
        localHash: "h2",
        snapshot: { serverKey: "etag-1", localHash: "h1" },
      }),
      "conflict"
    );
  });

  it("treats empty serverKey as potentially changed to prevent silent overwrite", () => {
    assert.equal(
      decideWebDavSyncAction({
        serverExists: true,
        serverKey: "",
        localHash: "h2",
        snapshot: { serverKey: "", localHash: "h1" },
      }),
      "conflict"
    );
    assert.equal(
      decideWebDavSyncAction({
        serverExists: true,
        serverKey: "",
        localHash: "h1",
        snapshot: { serverKey: "", localHash: "h1" },
      }),
      "download"
    );
  });

  it("detects conflict on first sync when server file already exists", () => {
    assert.equal(
      decideWebDavSyncAction({
        serverExists: true,
        serverKey: "etag-1",
        localHash: "h1",
        snapshot: null,
      }),
      "conflict"
    );
  });
});
