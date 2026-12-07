import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMusicAlbumMetaLine,
  KIND_MUSIC_ALBUM,
  readLongFormMeta,
  readMusicAlbumMeta,
} from "../src/articleMeta.ts";

test("readMusicAlbumMeta extracts kind 34139 album metadata and formats subtitle", () => {
  const event = {
    id: "7dd759e5635c6573fccede9ad94b5983b41d22795b83512d2ae089e4bbf0b3ce",
    pubkey: "a6f81a0fe127978250559a6161f83f23d3edc226361381a10b7c60274e7114b8",
    created_at: 1795103251,
    kind: KIND_MUSIC_ALBUM,
    tags: [
      ["d", "2a8c2bdb-ddfa-4390-9e44-23fa1d8c86ec"],
      ["title", "Backseat Driver"],
      ["t", "album"],
      ["alt", "Album: Backseat Driver by Joe Martin"],
      ["artist", "Joe Martin"],
      [
        "a",
        "36787:a6f81a0fe127978250559a6161f83f23d3edc226361381a10b7c60274e7114b8:4d3443ba-4ec9-41a7-bf0a-78dc35896aa4",
        "",
      ],
      ["released", "2026-03-06"],
      [
        "image",
        "https://storage.googleapis.com/wavlake-images/migrated/2a30633564917def.jpg",
      ],
      ["t", "country"],
      ["t", "Country"],
      ["total_tracks", "1"],
      ["release_type", "single"],
      [
        "description",
        "Backseat Driver is a song.\r\n\r\nWritten by Joe Martin",
      ],
    ],
    content: "Ignored when description tag is present",
    sig: "00".repeat(64),
  };

  const meta = readMusicAlbumMeta(event);
  assert.equal(meta.title, "Backseat Driver");
  assert.equal(meta.artist, "Joe Martin");
  assert.equal(meta.releaseType, "Single");
  assert.equal(meta.trackCount, 1);
  assert.equal(meta.released, "2026-03-06");
  assert.equal(
    meta.image,
    "https://storage.googleapis.com/wavlake-images/migrated/2a30633564917def.jpg"
  );
  assert.equal(
    meta.description,
    "Backseat Driver is a song. Written by Joe Martin"
  );
  assert.deepEqual(meta.tags, ["album", "country"]);
  assert.equal(
    formatMusicAlbumMetaLine(meta),
    "Joe Martin · Single · 1 track · 2026-03-06"
  );
});

test("readMusicAlbumMeta counts 36787 track pointers, formats EP, and validates image URLs", () => {
  const event = {
    id: "11".repeat(32),
    pubkey: "22".repeat(32),
    created_at: 1795103251,
    kind: KIND_MUSIC_ALBUM,
    tags: [
      ["d", "ep-1"],
      ["title", "Late Night Sessions"],
      ["artist", "The Band"],
      ["release_type", "ep"],
      ["image", "javascript:alert(1)"],
      ["a", "36787:" + "22".repeat(32) + ":t1"],
      ["a", "36787:" + "22".repeat(32) + ":t2"],
      ["a", "30023:" + "22".repeat(32) + ":not-a-track"],
    ],
    content: "Recorded live\nin Nashville.",
    sig: "00".repeat(64),
  };

  const meta = readMusicAlbumMeta(event);
  assert.equal(meta.image, null);
  assert.equal(meta.releaseType, "EP");
  assert.equal(meta.trackCount, 2);
  assert.equal(meta.description, "Recorded live in Nashville.");
  assert.equal(formatMusicAlbumMetaLine(meta), "The Band · EP · 2 tracks");
});

test("readLongFormMeta still extracts article title, summary, safe image, and unique tags", () => {
  const meta = readLongFormMeta({
    id: "11".repeat(32),
    pubkey: "22".repeat(32),
    created_at: 1795103251,
    kind: 30023,
    tags: [
      ["title", "Hello"],
      ["summary", "World"],
      ["image", "https://example.com/cover.png"],
      ["t", "nostr"],
      ["t", "Nostr"],
    ],
    content: "",
    sig: "00".repeat(64),
  });

  assert.deepEqual(meta, {
    title: "Hello",
    summary: "World",
    image: "https://example.com/cover.png",
    tags: ["nostr"],
  });
});
