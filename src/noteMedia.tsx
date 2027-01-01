import type { ReactNode } from "react";
import { MediaGrid, type NoteMediaItem } from "./MediaGrid";
import { groupNoteTokens, type NoteToken } from "./noteTokens";

export type NoteContentToken = NoteToken<ReactNode, NoteMediaItem>;

export function renderStandaloneMedia(
  item: NoteMediaItem,
  key: number
): ReactNode {
  if (item.kind === "image") {
    return (
      <img
        key={key}
        className="note-image"
        src={item.url}
        alt=""
        loading="lazy"
      />
    );
  }

  return (
    <video key={key} className="note-video" src={item.url} controls>
      {item.url}
    </video>
  );
}

/**
 * Consecutive image/video URLs separated only by whitespace or newlines become
 * one media grid. Embeds, link previews, and text keep media groups apart.
 * Whitespace/newline runs directly adjacent to block-capable tokens are wrapped
 * with directional classes so CSS hides them only when the neighbor renders as
 * a block card (preserving breaks next to inline fallback links).
 */
export function coalesceMedia(tokens: NoteContentToken[]): ReactNode[] {
  const nodes: ReactNode[] = [];

  for (const group of groupNoteTokens(tokens)) {
    if (group.type === "media") {
      // Grids open the lightbox; use them for multi-media and for a lone image.
      // A lone video stays standalone so native controls remain inline.
      if (group.items.length >= 2 || group.items[0]?.kind === "image") {
        nodes.push(
          <MediaGrid key={`media-grid-${group.keys[0]}`} items={group.items} />
        );
      } else {
        nodes.push(renderStandaloneMedia(group.items[0], group.keys[0]));
      }
      continue;
    }

    if (group.type === "break") {
      if (!group.beforeBlock && !group.afterBlock) {
        nodes.push(...group.nodes);
        continue;
      }
      const className = [
        group.beforeBlock && "note-break-before",
        group.afterBlock && "note-break-after",
      ]
        .filter(Boolean)
        .join(" ");
      nodes.push(
        <span key={`note-break-${group.key}`} className={className}>
          {group.nodes}
        </span>
      );
      continue;
    }

    nodes.push(group.node);
  }

  return nodes;
}
