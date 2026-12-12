import dns from "node:dns";
import net from "node:net";

// Loaded by the integration and smoke configs before any test file runs. Node
// 20's fetch races IPv6 against IPv4 and gives each attempt 250 ms; a runner
// with no IPv6 route then fails a slow IPv4 connect outright. Preferring IPv4
// and turning autoselection off makes fetch connect to the IPv4 address and
// wait out the operating system's own connect timeout instead.
dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamily(false);
