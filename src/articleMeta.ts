import { nip19, type Event } from "nostr-tools";
import { isSafeHttpUrl } from "./identity.ts";
import { sanitizeRelayHints } from "./mentions.ts";

/** NIP-23 long-form content. */
export const KIND_LONG_FORM = 30023;

/** Music playlist / album / release (Wavlake, etc.). */
export const KIND_MUSIC_ALBUM = 34139;

/** Music track referenced by `a` tags in kind 34139 events. */
export const KIND_MUSIC_TRACK = 36787;

/** NIP-84 text highlight. */
export const KIND_HIGHLIGHT = 9802;

export type AddressPointer = {
  kind: number;
  pubkey: string;
  identifier: string;
  relayHints: string[];
};

export type LongFormMeta = {
  title: string | null;
  summary: string | null;
  image: string | null;
  tags: string[];
};

export type MusicAlbumMeta = {
  title: string | null;
  artist: string | null;
  description: string | null;
  image: string | null;
  releaseType: string | null;
  released: string | null;
  trackCount: number | null;
  alt: string | null;
  tags: string[];
};

export function parseAddressPointer(raw: string): AddressPointer | null {
  const parts = raw.split(":");
  if (parts.length < 3) return null;
  const kind = Number(parts[0]);
  const pubkey = parts[1]?.trim().toLowerCase();
  const identifier = parts.slice(2).join(":").trim();
  if (!Number.isInteger(kind) || kind < 0 || !pubkey || !identifier) return null;
  return { kind, pubkey, identifier, relayHints: [] };
}

export function encodeNaddr(
  kind: number,
  pubkey: string,
  identifier: string,
  relayHints: readonly string[] = []
): string | null {
  try {
    return nip19.naddrEncode({
      kind,
      pubkey,
      identifier,
      relays: sanitizeRelayHints(relayHints).slice(0, 3),
    });
  } catch {
    return null;
  }
}

function pushUniqueTag(tags: string[], seen: Set<string>, raw: string) {
  const normalized = raw.toLowerCase();
  if (seen.has(normalized)) return;
  seen.add(normalized);
  tags.push(raw);
}

export function readLongFormMeta(event: Event): LongFormMeta {
  let title: string | null = null;
  let summary: string | null = null;
  let image: string | null = null;
  const tags: string[] = [];
  const seenTags = new Set<string>();

  for (const tag of event.tags) {
    const key = tag[0];
    const value = tag[1]?.trim();
    if (!value) continue;
    if (key === "title" && !title) title = value;
    else if (key === "summary" && !summary) summary = value;
    else if (key === "image" && !image && isSafeHttpUrl(value)) image = value;
    else if (key === "t") {
      pushUniqueTag(tags, seenTags, value);
    }
  }

  return { title, summary, image, tags };
}

function formatReleaseType(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (normalized === "ep") return "EP";
  if (normalized === "lp") return "LP";
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function readMusicAlbumMeta(event: Event): MusicAlbumMeta {
  let title: string | null = null;
  let artist: string | null = null;
  let description: string | null = null;
  let image: string | null = null;
  let releaseType: string | null = null;
  let released: string | null = null;
  let totalTracks: number | null = null;
  let trackRefs = 0;
  let alt: string | null = null;
  const tags: string[] = [];
  const seenTags = new Set<string>();

  for (const tag of event.tags) {
    const key = tag[0];
    const value = tag[1]?.trim();
    if (!value) continue;
    if (key === "title" && !title) title = value;
    else if (key === "artist" && !artist) artist = value;
    else if ((key === "description" || key === "summary") && !description) {
      description = value.replace(/\s+/g, " ").trim() || null;
    } else if (key === "image" && !image && isSafeHttpUrl(value)) {
      image = value;
    } else if (key === "release_type" && !releaseType) {
      releaseType = formatReleaseType(value);
    } else if (key === "released" && !released) {
      released = value;
    } else if (key === "total_tracks" && totalTracks === null) {
      const parsed = Number.parseInt(value, 10);
      if (Number.isInteger(parsed) && parsed > 0) totalTracks = parsed;
    } else if (key === "a") {
      const pointer = parseAddressPointer(value);
      if (pointer?.kind === KIND_MUSIC_TRACK) trackRefs += 1;
    } else if (key === "alt" && !alt) {
      alt = value;
    } else if (key === "t") {
      pushUniqueTag(tags, seenTags, value);
    }
  }

  if (!description) {
    const contentText = event.content.replace(/\s+/g, " ").trim();
    if (contentText) description = contentText;
  }

  return {
    title,
    artist,
    description,
    image,
    releaseType,
    released,
    trackCount: totalTracks ?? (trackRefs > 0 ? trackRefs : null),
    alt,
    tags,
  };
}

export function formatMusicAlbumMetaLine(meta: MusicAlbumMeta): string | null {
  const parts: string[] = [];
  if (meta.artist) parts.push(meta.artist);
  if (meta.releaseType) parts.push(meta.releaseType);
  if (meta.trackCount !== null) {
    parts.push(`${meta.trackCount} ${meta.trackCount === 1 ? "track" : "tracks"}`);
  }
  if (meta.released) parts.push(meta.released);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Prefer NIP-84 `a` (article), then `r` (URL). */
export function highlightSourceFromTags(tags: string[][]): {
  address?: AddressPointer;
  url?: string;
} {
  let address: AddressPointer | undefined;
  let url: string | undefined;

  for (const tag of tags) {
    if (tag[0] === "a" && !address) {
      const parsed = parseAddressPointer(tag[1] ?? "");
      if (parsed?.kind === KIND_LONG_FORM) {
        address = {
          ...parsed,
          relayHints: sanitizeRelayHints(tag[2] ? [tag[2]] : []),
        };
      }
    } else if (tag[0] === "r" && !url) {
      const candidate = tag[1]?.trim();
      if (candidate && isSafeHttpUrl(candidate)) url = candidate;
    }
  }

  return { address, url };
}
