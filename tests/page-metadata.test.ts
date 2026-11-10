import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";

// The root layout calls next/font/google at import time, and that loader throws
// outside the Next build. The fonts do not affect the metadata asserted here,
// so the loader is stubbed and no font is fetched.
vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "" }),
  Geist_Mono: () => ({ variable: "" }),
}));

import { metadata as aboutMetadata } from "@/app/about/page";
import { metadata as aboutBeaversMetadata } from "@/app/about-beavers/page";
import { metadata as contactMetadata } from "@/app/contact/layout";
import { metadata as donateMetadata } from "@/app/donate/page";
import { metadata as getHelpMetadata } from "@/app/get-help/page";
import { metadata as resourcesMetadata } from "@/app/resources/page";
import { metadata as rootMetadata } from "@/app/layout";

// Every route that carries its own title and description. The home page (/)
// inherits the root layout's metadata and is pinned separately below.
const ownPages: { name: string; metadata: Metadata }[] = [
  { name: "about (/about)", metadata: aboutMetadata },
  { name: "about-beavers (/about-beavers)", metadata: aboutBeaversMetadata },
  { name: "contact (/contact)", metadata: contactMetadata },
  { name: "donate (/donate)", metadata: donateMetadata },
  { name: "get-help (/get-help)", metadata: getHelpMetadata },
  { name: "resources (/resources)", metadata: resourcesMetadata },
];

const SITE_NAME = "Arkansas Beaver Committee";

describe("page metadata", () => {
  it.each(ownPages)(
    "$name has a title ending in the site name",
    ({ metadata }) => {
      expect(typeof metadata.title).toBe("string");
      expect(metadata.title).not.toBe("");
      expect(metadata.title).toMatch(new RegExp(`\\| ${SITE_NAME}$`));
    }
  );

  it.each(ownPages)("$name has a description of at least 40 characters", ({
    metadata,
  }) => {
    expect(typeof metadata.description).toBe("string");
    expect((metadata.description ?? "").length).toBeGreaterThanOrEqual(40);
  });

  it("gives every route a distinct title", () => {
    const titles = ownPages.map(({ metadata }) => metadata.title);

    expect(new Set(titles).size).toBe(ownPages.length);
  });

  it("gives the home page's root layout a title", () => {
    expect(typeof rootMetadata.title).toBe("string");
    expect(rootMetadata.title).not.toBe("");
  });
});
