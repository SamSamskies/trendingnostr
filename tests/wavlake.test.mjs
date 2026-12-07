import assert from "node:assert/strict";
import test from "node:test";
import { wavlakeEmbedUrl } from "../src/media.ts";

test("wavlakeEmbedUrl returns null for relaunched naddr and multi-segment links", () => {
  assert.equal(
    wavlakeEmbedUrl(
      "https://wavlake.com/album/naddr1qvzqqqy9tvpzpfhcrg87zfuhsfg9txnpv8ur7g7nahpzvdsnsxssklrqya88z99cqythwumn8ghj7un9d3shjtnhv9mxccttv5hxxmmdqqjrycfcvvexyerz94jxgenp956rxwfs95uk2dp595erxenpx9jrscecxejkxf7syfu"
    ),
    null
  );
  assert.equal(
    wavlakeEmbedUrl(
      "https://wavlake.com/track/naddr1qvzqqqy0kvpzpfhcrg87zfuhsfg9txnpv8ur7g7nahpzvdsnsxssklrqya88z99cqqjrgepnxs6rxcnp956x2cee956rzcfh943xvvrp95mnserrxv6nswfkv9sngacl5l8"
    ),
    null
  );
  assert.equal(
    wavlakeEmbedUrl("https://wavlake.com/playlist/naddr1example"),
    null
  );
  assert.equal(
    wavlakeEmbedUrl("https://wavlake.com/artist/naddr1example"),
    null
  );
  assert.equal(wavlakeEmbedUrl("https://wavlake.com/song/some-id"), null);
  assert.equal(wavlakeEmbedUrl("https://wavlake.com/release/some-id"), null);
  assert.equal(wavlakeEmbedUrl("https://wavlake.com/channel/some-id"), null);
  assert.equal(wavlakeEmbedUrl("https://wavlake.com/joe-martin/extra"), null);
});

test("wavlakeEmbedUrl converts legacy UUID track and album links", () => {
  assert.equal(
    wavlakeEmbedUrl(
      "https://wavlake.com/album/2a8c2bdb-ddfa-4390-9e44-23fa1d8c86ec"
    ),
    "https://embed.wavlake.com/album/2a8c2bdb-ddfa-4390-9e44-23fa1d8c86ec"
  );
  assert.equal(
    wavlakeEmbedUrl(
      "https://www.wavlake.com/track/4D3443BA-4EC9-41A7-BF0A-78DC35896AA4"
    ),
    "https://embed.wavlake.com/track/4d3443ba-4ec9-41a7-bf0a-78dc35896aa4"
  );
  assert.equal(
    wavlakeEmbedUrl(
      "https://player.wavlake.com/track/4d3443ba-4ec9-41a7-bf0a-78dc35896aa4"
    ),
    "https://embed.wavlake.com/track/4d3443ba-4ec9-41a7-bf0a-78dc35896aa4"
  );
  assert.equal(
    wavlakeEmbedUrl(
      "https://embed.wavlake.com/album/2a8c2bdb-ddfa-4390-9e44-23fa1d8c86ec"
    ),
    "https://embed.wavlake.com/album/2a8c2bdb-ddfa-4390-9e44-23fa1d8c86ec"
  );
});

test("wavlakeEmbedUrl preserves single-segment artist slugs and excludes reserved routes", () => {
  assert.equal(
    wavlakeEmbedUrl("https://wavlake.com/joe-martin"),
    "https://embed.wavlake.com/joe-martin"
  );
  assert.equal(
    wavlakeEmbedUrl("https://wavlake.com/joe-martin/"),
    "https://embed.wavlake.com/joe-martin"
  );
  assert.equal(
    wavlakeEmbedUrl("https://wavlake.com/joe-martin)."),
    "https://embed.wavlake.com/joe-martin"
  );

  for (const reserved of [
    "",
    "top",
    "new",
    "artists",
    "album",
    "track",
    "playlist",
    "library",
    "search",
    "about",
  ]) {
    assert.equal(wavlakeEmbedUrl(`https://wavlake.com/${reserved}`), null);
  }

  assert.equal(wavlakeEmbedUrl("https://notwavlake.com/joe-martin"), null);
});
