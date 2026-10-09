import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import AboutBeaversPage from "@/app/about-beavers/page";
import AboutPage from "@/app/about/page";
import ContactPage from "@/app/contact/page";
import DonatePage from "@/app/donate/page";
import GetHelpPage from "@/app/get-help/page";
import HomePage from "@/app/page";
import ResourcesPage from "@/app/resources/page";

import { headingText } from "./support/html";

// Each entry pairs a page's default export with the text of its main <h1>.
// renderToStaticMarkup throws if a page does not render, so the assertion on
// the heading also proves the page rendered at all.
const pages = [
  {
    name: "home (/)",
    Page: HomePage,
    heading: "Restoring Arkansas Waterways with Nature's Engineers",
  },
  { name: "about (/about)", Page: AboutPage, heading: "About Us" },
  {
    name: "about-beavers (/about-beavers)",
    Page: AboutBeaversPage,
    heading: "About Beavers",
  },
  { name: "contact (/contact)", Page: ContactPage, heading: "Contact Us" },
  { name: "donate (/donate)", Page: DonatePage, heading: "Support Our Work" },
  {
    name: "get-help (/get-help)",
    Page: GetHelpPage,
    heading: "Get Help With Beavers",
  },
  { name: "resources (/resources)", Page: ResourcesPage, heading: "Resources" },
];

describe("pages render", () => {
  it.each(pages)("$name renders its main heading", ({ Page, heading }) => {
    const html = renderToStaticMarkup(<Page />);

    expect(html).toContain("<h1");
    expect(headingText(html, 1)).toContain(heading);
  });
});
