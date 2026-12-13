import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCoverSvg,
  toCoverDataUrl,
  COVER_URL_MAX_LENGTH,
  COVER_TITLE_MAX_LENGTH,
  type CoverVariant,
} from "../src/components/projects/coverSvg.ts";

const SHAPES: CoverVariant["shape"][] = ["hex", "orbit", "shard", "spark"];
const TITLES = [
  "A",
  "Mining simulator with pets and",
  "W".repeat(COVER_TITLE_MAX_LENGTH),
  "Wwww Wwww Wwww Wwww Wwww Wwww Wwww Wwww",
  'Tom & Jerry\'s "Big" <Tycoon> #1 100%',
];

test("generated cover data URL stays within the backend limit", () => {
  for (const shape of SHAPES) {
    for (const title of TITLES) {
      for (const hue of [0, 145, 330]) {
        const url = toCoverDataUrl(
          buildCoverSvg(title, {
            hue,
            hue2: (hue + 90) % 360,
            shape,
            tagline: "Powered by Roblox AI Studio",
          }),
        );
        assert.ok(
          url.length <= COVER_URL_MAX_LENGTH,
          `${shape}/${title}: ${url.length} chars`,
        );
      }
    }
  }
});

test("cover data URL escapes characters that break data URLs", () => {
  const url = toCoverDataUrl(
    buildCoverSvg("Tom & <Jerry> #1 100%", {
      hue: 10,
      hue2: 80,
      shape: "hex",
      tagline: "x",
    }),
  );
  const body = url.slice(url.indexOf(",") + 1);
  assert.doesNotMatch(body, /[<>#]/);
  assert.doesNotMatch(body, /%(?![0-9A-F]{2})/);
  assert.match(decodeURIComponent(body), /^<svg /);
});
