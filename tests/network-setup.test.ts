import dns from "node:dns";
import net from "node:net";

import { describe, expect, it } from "vitest";

import "./support/network-setup";

describe("the network defaults the integration and smoke tiers run with", () => {
  it("turns network family autoselection off", () => {
    expect(net.getDefaultAutoSelectFamily()).toBe(false);
  });

  it("resolves IPv4 addresses before IPv6", () => {
    expect(dns.getDefaultResultOrder()).toBe("ipv4first");
  });
});
