export type NoteToken<TNode, TMedia> =
  | { type: "media"; item: TMedia; key: number }
  /** Newlines or whitespace-only text — dropped between media, wrapped next to blocks. */
  | { type: "ws"; node: TNode }
  | { type: "node"; node: TNode; block?: boolean };

export type GroupedNoteToken<TNode, TMedia> =
  | { type: "media"; items: TMedia[]; keys: number[] }
  | {
      type: "break";
      nodes: TNode[];
      key: number;
      beforeBlock: boolean;
      afterBlock: boolean;
    }
  | { type: "node"; node: TNode; block?: boolean };

function isBlockToken<TNode, TMedia>(
  token: NoteToken<TNode, TMedia> | undefined
): boolean {
  return (
    token?.type === "media" ||
    (token?.type === "node" && Boolean(token.block))
  );
}

function peekNonWs<TNode, TMedia>(
  tokens: NoteToken<TNode, TMedia>[],
  from: number
): NoteToken<TNode, TMedia> | undefined {
  for (let i = from; i < tokens.length; i++) {
    if (tokens[i].type !== "ws") return tokens[i];
  }
  return undefined;
}

/**
 * Coalesce consecutive media items (dropping interstitial whitespace/newlines)
 * and group contiguous whitespace runs with directional block-adjacency flags
 * so CSS can hide breaks only when adjacent elements actually render as blocks.
 */
export function groupNoteTokens<TNode, TMedia>(
  tokens: NoteToken<TNode, TMedia>[]
): GroupedNoteToken<TNode, TMedia>[] {
  const groups: GroupedNoteToken<TNode, TMedia>[] = [];
  let index = 0;

  while (index < tokens.length) {
    const token = tokens[index];

    if (token.type === "media") {
      const items: TMedia[] = [];
      const keys: number[] = [];

      while (index < tokens.length) {
        const current = tokens[index];
        if (current.type === "media") {
          items.push(current.item);
          keys.push(current.key);
          index++;
          continue;
        }
        if (
          current.type === "ws" &&
          peekNonWs(tokens, index + 1)?.type === "media"
        ) {
          // Drop interstitial whitespace/newlines between media.
          index++;
          continue;
        }
        break;
      }

      groups.push({ type: "media", items, keys });
      continue;
    }

    if (token.type === "ws") {
      const startIndex = index;
      const nodes: TNode[] = [];

      while (index < tokens.length) {
        const current = tokens[index];
        if (current.type !== "ws") break;
        nodes.push(current.node);
        index++;
      }

      groups.push({
        type: "break",
        nodes,
        key: startIndex,
        beforeBlock: isBlockToken(tokens[index]),
        afterBlock: isBlockToken(tokens[startIndex - 1]),
      });
      continue;
    }

    groups.push({ type: "node", node: token.node, block: token.block });
    index++;
  }

  return groups;
}
