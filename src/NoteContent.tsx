import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  classifyUrl,
  hashtagRegex,
  hyperlinkRegex,
  newlineRegex,
  normalizeHttpUrl,
  nostrBuildEmbedUrl,
  parseTweetUrl,
  wavlakeEmbedUrl,
  youtubeEmbedUrl,
} from "./media";
import {
  isUnmodifiedLeftClick,
  mentionLabel,
  njumpHref,
  noteRefLabel,
  nostrUriRegex,
  parseNostrEntity,
} from "./mentions";
import { isSafeHttpUrl, type Kind0Profile } from "./identity";
import { LinkPreview } from "./LinkPreview";
import { TweetEmbed } from "./TweetEmbed";
import { coalesceMedia, type NoteContentToken } from "./noteMedia";
import {
  KIND_HIGHLIGHT,
  KIND_LONG_FORM,
  KIND_MUSIC_ALBUM,
} from "./articleMeta";
import { nostrichHashtagHref, type OpenInKind } from "./nostr-clients";
import { QuotedHighlight } from "./QuotedHighlight";
import { QuotedAddress } from "./QuotedLongForm";
import { isQuoteableNoteKind, QuotedNote } from "./QuotedNote";
import {
  lightningInvoiceRegex,
  parseLightningInvoice,
} from "./lightningInvoice";
import { LightningInvoiceCard } from "./LightningInvoiceCard";

/** NIP-30 shortcodes: `:name:` with alphanumeric, hyphen, or underscore. */
const customEmojiRegex = /(:[A-Za-z0-9_-]+:)/g;
const SHORTCODE = /^[A-Za-z0-9_-]+$/;

function parseEmojiTags(tags: string[][]): Map<string, string> {
  const emojis = new Map<string, string>();
  for (const tag of tags) {
    if (tag[0] !== "emoji") continue;
    const shortcode = tag[1]?.trim();
    const url = tag[2]?.trim();
    if (!shortcode || !SHORTCODE.test(shortcode)) continue;
    if (!url || !isSafeHttpUrl(url)) continue;
    emojis.set(shortcode.toLowerCase(), url);
  }
  return emojis;
}

function CustomEmoji({
  shortcode,
  src,
}: {
  shortcode: string;
  src: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const token = `:${shortcode}:`;
  if (failed) return token;

  return (
    <img
      className="note-emoji"
      src={src}
      alt={token}
      title={token}
      referrerPolicy="no-referrer"
      decoding="async"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function entityLink(
  index: number,
  kind: OpenInKind,
  code: string,
  label: string,
  className: string | undefined,
  title: string,
  onOpen?: (kind: OpenInKind, code: string) => void
): NoteContentToken {
  return {
    type: "node",
    node: (
      <a
        key={index}
        className={className}
        href={njumpHref(code)}
        target="_blank"
        rel="noreferrer"
        title={title}
        onClick={(event) => {
          if (!onOpen) return;
          if (!isUnmodifiedLeftClick(event)) return;
          event.preventDefault();
          onOpen(kind, code);
        }}
      >
        {label}
      </a>
    ),
  };
}

function classifyPart(
  part: string,
  index: number,
  tags: string[][],
  emojis: Map<string, string>,
  profiles: Record<string, Kind0Profile>,
  onOpen?: (kind: OpenInKind, code: string) => void
): NoteContentToken | null {
  if (part === undefined || part === "") {
    return null;
  }

  if (part.match(newlineRegex)) {
    return { type: "ws", node: <br key={index} /> };
  }

  if (/^\s+$/.test(part)) {
    return { type: "ws", node: <Fragment key={index}>{part}</Fragment> };
  }

  const invoice = parseLightningInvoice(part);
  if (invoice) {
    return {
      type: "node",
      block: true,
      node: <LightningInvoiceCard key={index} invoice={invoice} />,
    };
  }

  const entity = parseNostrEntity(part);
  if (entity) {
    const kind: OpenInKind =
      entity.type === "profile"
        ? "profile"
        : entity.type === "address"
          ? "address"
          : "note";
    const label =
      entity.type === "profile"
        ? mentionLabel(entity.pubkey, profiles[entity.pubkey]?.displayName)
        : entity.type === "address"
          ? entity.code
          : noteRefLabel(entity.code);

    // Embed kind-1 / kind-1111 note/nevent refs as compact quote cards.
    if (entity.type === "note" && isQuoteableNoteKind(entity.kind)) {
      return {
        type: "node",
        block: true,
        node: (
          <QuotedNote
            key={index}
            noteRef={entity}
            profiles={profiles}
            onOpen={onOpen}
          />
        ),
      };
    }

    // NIP-84 highlight quotes (italic + source attribution).
    if (entity.type === "note" && entity.kind === KIND_HIGHLIGHT) {
      return {
        type: "node",
        block: true,
        node: (
          <QuotedHighlight
            key={index}
            noteRef={entity}
            profiles={profiles}
            onOpen={onOpen}
          />
        ),
      };
    }

    // NIP-23 long-form article and kind 34139 music release previews.
    if (
      entity.type === "address" &&
      (entity.kind === KIND_LONG_FORM || entity.kind === KIND_MUSIC_ALBUM)
    ) {
      return {
        type: "node",
        block: true,
        node: (
          <QuotedAddress
            key={index}
            addressRef={entity}
            profiles={profiles}
            onOpen={onOpen}
          />
        ),
      };
    }

    return entityLink(
      index,
      kind,
      entity.code,
      label,
      entity.type === "address" ? undefined : "note-mention",
      part,
      onOpen
    );
  }

  if (/^https?:\/\//i.test(part)) {
    const youtubeEmbed = youtubeEmbedUrl(part);
    if (youtubeEmbed) {
      return {
        type: "node",
        block: true,
        node: (
          <iframe
            key={index}
            className="note-embed"
            src={youtubeEmbed}
            loading="lazy"
            title="YouTube video"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ),
      };
    }

    const wavlakeEmbed = wavlakeEmbedUrl(part);
    if (wavlakeEmbed) {
      return {
        type: "node",
        block: true,
        node: (
          <iframe
            key={index}
            className="note-embed"
            src={wavlakeEmbed}
            loading="lazy"
            title="WavLake Embed"
          />
        ),
      };
    }

    const nostrBuild = nostrBuildEmbedUrl(part);
    if (nostrBuild) {
      return {
        type: "node",
        block: true,
        node: (
          <iframe
            key={index}
            className={
              nostrBuild.variant === "audio"
                ? "note-embed note-embed-audio"
                : "note-embed"
            }
            src={nostrBuild.src}
            loading="lazy"
            title="nostr.build media player"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ),
      };
    }

    const tweet = parseTweetUrl(part);
    if (tweet) {
      return {
        type: "node",
        block: true,
        node: <TweetEmbed key={index} tweet={tweet} label={part} />,
      };
    }
  }

  const emojiMatch = /^:([A-Za-z0-9_-]+):$/.exec(part);
  const emojiUrl = emojiMatch
    ? emojis.get(emojiMatch[1].toLowerCase())
    : undefined;
  if (emojiUrl && emojiMatch) {
    return {
      type: "node",
      node: (
        <CustomEmoji
          key={index}
          shortcode={emojiMatch[1]}
          src={emojiUrl}
        />
      ),
    };
  }

  const hashtagMatch = /^#([a-zA-Z0-9_]+)$/.exec(part);
  if (hashtagMatch) {
    const tag = hashtagMatch[1];
    return {
      type: "node",
      node: (
        <a
          key={index}
          className="note-mention"
          href={nostrichHashtagHref(tag)}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => {
            if (!onOpen) return;
            if (!isUnmodifiedLeftClick(event)) return;
            event.preventDefault();
            onOpen("hashtag", tag);
          }}
        >
          {part}
        </a>
      ),
    };
  }

  if (!/^https?:\/\//i.test(part)) {
    return { type: "node", node: <Fragment key={index}>{part}</Fragment> };
  }

  const url = normalizeHttpUrl(part);
  const media = classifyUrl(url, tags);

  if (media === "image" || media === "video") {
    return {
      type: "media",
      item: { kind: media, url },
      key: index,
    };
  }

  if (part.match(hyperlinkRegex)) {
    return {
      type: "node",
      block: true,
      node: <LinkPreview key={index} url={url} label={part} />,
    };
  }

  return { type: "node", node: <Fragment key={index}>{part}</Fragment> };
}

export const NoteContent = ({
  content,
  tags = [],
  profiles = {},
  onOpen,
}: {
  content: string;
  tags?: string[][];
  profiles?: Record<string, Kind0Profile>;
  onOpen?: (kind: OpenInKind, code: string) => void;
}) => {
  const emojis = parseEmojiTags(tags);
  const parts = content.split(
    new RegExp(
      `(?:${newlineRegex.source}|${nostrUriRegex.source}|${hyperlinkRegex.source}|${lightningInvoiceRegex.source}|${hashtagRegex.source}${
        emojis.size > 0 ? `|${customEmojiRegex.source}` : ""
      })`,
      "gi"
    )
  );

  const tokens: NoteContentToken[] = [];
  for (let index = 0; index < parts.length; index++) {
    const token = classifyPart(
      parts[index],
      index,
      tags,
      emojis,
      profiles,
      onOpen
    );
    if (token) tokens.push(token);
  }

  return <>{coalesceMedia(tokens)}</>;
};
