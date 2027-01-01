import assert from "node:assert/strict";
import test from "node:test";
import { groupNoteTokens } from "../src/noteTokens.ts";

const text = (node) => ({ type: "node", node });
const block = (node) => ({ type: "node", node, block: true });
const ws = (node) => ({ type: "ws", node });
const media = (item, key) => ({ type: "media", item, key });

test("marks break before block and break sandwiched between block and media", () => {
  const tokens = [
    text("gm"),
    ws("\n"),
    ws("\n"),
    block("preview"),
    ws("\n"),
    ws("\n"),
    media("img1", 6),
  ];

  assert.deepEqual(groupNoteTokens(tokens), [
    { type: "node", node: "gm", block: undefined },
    {
      type: "break",
      nodes: ["\n", "\n"],
      key: 1,
      beforeBlock: true,
      afterBlock: false,
    },
    { type: "node", node: "preview", block: true },
    {
      type: "break",
      nodes: ["\n", "\n"],
      key: 4,
      beforeBlock: true,
      afterBlock: true,
    },
    { type: "media", items: ["img1"], keys: [6] },
  ]);
});

test("coalesces consecutive media separated by newlines without emitting a break", () => {
  const tokens = [
    media("img1", 0),
    ws("\n"),
    ws("\n"),
    media("img2", 3),
  ];

  assert.deepEqual(groupNoteTokens(tokens), [
    { type: "media", items: ["img1", "img2"], keys: [0, 3] },
  ]);
});

test("leaves pure prose break unflagged for block adjacency", () => {
  const tokens = [text("hello"), ws("\n"), ws("\n"), text("world")];

  assert.deepEqual(groupNoteTokens(tokens), [
    { type: "node", node: "hello", block: undefined },
    {
      type: "break",
      nodes: ["\n", "\n"],
      key: 1,
      beforeBlock: false,
      afterBlock: false,
    },
    { type: "node", node: "world", block: undefined },
  ]);
});

test("only sets beforeBlock when preceding token is non-block text", () => {
  const tokens = [block("b1"), text("caption"), ws("\n"), ws("\n"), block("b2")];

  assert.deepEqual(groupNoteTokens(tokens), [
    { type: "node", node: "b1", block: true },
    { type: "node", node: "caption", block: undefined },
    {
      type: "break",
      nodes: ["\n", "\n"],
      key: 2,
      beforeBlock: true,
      afterBlock: false,
    },
    { type: "node", node: "b2", block: true },
  ]);
});

test("only sets afterBlock when following token is non-block text", () => {
  const tokens = [block("b1"), ws("\n"), ws("\n"), text("caption"), block("b2")];

  assert.deepEqual(groupNoteTokens(tokens), [
    { type: "node", node: "b1", block: true },
    {
      type: "break",
      nodes: ["\n", "\n"],
      key: 1,
      beforeBlock: false,
      afterBlock: true,
    },
    { type: "node", node: "caption", block: undefined },
    { type: "node", node: "b2", block: true },
  ]);
});

test("flags leading and trailing whitespace runs around media", () => {
  const tokens = [ws("\n"), media("img1", 1), ws("\n")];

  assert.deepEqual(groupNoteTokens(tokens), [
    {
      type: "break",
      nodes: ["\n"],
      key: 0,
      beforeBlock: true,
      afterBlock: false,
    },
    { type: "media", items: ["img1"], keys: [1] },
    {
      type: "break",
      nodes: ["\n"],
      key: 2,
      beforeBlock: false,
      afterBlock: true,
    },
  ]);
});

test("collapses mixed spaces and newlines between blocks into one break preserving all nodes", () => {
  const tokens = [
    block("b1"),
    ws("\n"),
    ws(" "),
    ws("\n"),
    block("b2"),
  ];

  assert.deepEqual(groupNoteTokens(tokens), [
    { type: "node", node: "b1", block: true },
    {
      type: "break",
      nodes: ["\n", " ", "\n"],
      key: 1,
      beforeBlock: true,
      afterBlock: true,
    },
    { type: "node", node: "b2", block: true },
  ]);
});
