import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { noAnswerReason } from "@/lib/smoke-target";

/**
 * What the smoke tier does when it is pointed at a service, held against a
 * stand-in rather than a deployment: the tier is run for real, as a run runs
 * it, once per answer a service can give.
 *
 * The stand-in listens on 127.0.0.1 and is reached by literal address, so
 * nothing here resolves a name or leaves this machine -- which is what keeps
 * the gate offline while it still tests the tier end to end.
 */

/** The repository root, where the tier's npm script is. */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

/**
 * The bound each run of the tier is given here, in milliseconds, through
 * SMOKE_REQUEST_TIMEOUT_MS. It is well under a second so that a run which has
 * to wait the bound out waits that long and no longer; every expected reason
 * below is derived from it. A real run leaves the variable unset and waits the
 * 10 s default.
 */
const REQUEST_TIMEOUT_MS = 250;

/**
 * How long one run of the tier may take. It is a nested Vitest run of eight
 * checks against a service on this machine, and its waits are the bound above
 * rather than ten seconds; the allowance leaves room for npm and Vitest to
 * start on a loaded CI host, and is set from the bound rather than raised.
 */
const RUN_TIMEOUT_MS = 8 * REQUEST_TIMEOUT_MS;

/**
 * How a stand-in answers one request: at once (0), after that many
 * milliseconds, or never, which holds the connection open until the service is
 * closed.
 */
type Pace = number | "never";

/** A stand-in service, and the paths it was asked for. */
interface StandIn {
  /** The URL a smoke run is pointed at. */
  url: string;
  /** Every path the service was asked for, in the order it was asked. */
  paths: string[];
  /** Stop listening, and drop any connection still held open. */
  close(): Promise<void>;
}

/**
 * How long the stand-in holds the first request of a run: a little longer than
 * the bound the run is given, as a service that is starting up does, so the
 * first attempt waits the bound out and the second finds the service up.
 */
const COLD_START_MS = REQUEST_TIMEOUT_MS + 200;

/**
 * Start a stand-in service that answers `status(path)` and a health body, at
 * the pace `pace(path, index)` gives, where index counts the requests before
 * this one. It records what it was asked for, so a check here can say what the
 * tier did and not only what it printed.
 */
async function startStandIn(
  status: (path: string) => number,
  {
    healthBody = '{"status":"healthy"}',
    pace = () => 0,
  }: { healthBody?: string; pace?: (path: string, index: number) => Pace } = {},
): Promise<StandIn> {
  const paths: string[] = [];
  const server = createServer((request, response) => {
    const path = request.url ?? "/";
    const index = paths.length;
    paths.push(path);

    const answer = () => {
      if (path === "/api/health") {
        response.writeHead(status(path), { "content-type": "application/json" });
        response.end(healthBody);
        return;
      }

      response.writeHead(status(path), { "content-type": "text/html" });
      response.end("<h1>stand-in</h1>");
    };

    const wait = pace(path, index);
    if (wait === "never") return;
    if (wait === 0) {
      answer();
      return;
    }
    setTimeout(() => {
      if (!response.socket?.destroyed) answer();
    }, wait);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    paths,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** An address on this machine that nothing is listening on. */
async function unusedUrl(): Promise<string> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));

  return `http://127.0.0.1:${port}`;
}

/**
 * Run the tier the way a run runs it, and give back its exit status with what
 * it wrote to each stream. The two are kept apart because a failed check has
 * to leave its reason on stdout, and only the reader of a red run's log can
 * say whether it did.
 *
 * The child is waited for without blocking this process, which is what lets
 * the stand-in above answer it while it runs. Vitest's own variables are
 * dropped: this run is a fresh one, not a worker of the run that is making it.
 */
function smoke(url: string, siteKind?: string): Promise<{
  status: number | null;
  stdout: string;
  stderr: string;
}> {
  // The tier reads PROD_URL -- the name the smoke contract gives the variable,
  // and the one `make smoke` hands it -- so that is the name a run under test
  // is given. SMOKE_REQUEST_TIMEOUT_MS is this file's own: a real run sets
  // nothing and waits the default, while here the bound is short enough to
  // wait out.
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PROD_URL: url,
    SMOKE_REQUEST_TIMEOUT_MS: String(REQUEST_TIMEOUT_MS),
  };
  delete env.SITE_KIND;
  if (siteKind) env.SITE_KIND = siteKind;
  for (const name of Object.keys(env)) {
    if (name.startsWith("VITEST")) delete env[name];
  }

  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "test:smoke"], { cwd: ROOT, env });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

describe("the smoke tier, against a stand-in service", () => {
  it(
    "passes, and asks the health path and every public page",
    async () => {
      const service = await startStandIn(() => 200);
      try {
        const { status } = await smoke(service.url);

        expect(status).toBe(0);
        for (const path of [
          "/api/health",
          "/",
          "/about",
          "/about-beavers",
          "/contact",
          "/donate",
          "/get-help",
          "/resources",
        ]) {
          expect(service.paths).toContain(path);
        }
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "fails, with the reason on stdout, when a page answers 500",
    async () => {
      const service = await startStandIn((path) => (path === "/donate" ? 500 : 200));
      try {
        const { status, stdout } = await smoke(service.url);

        expect(status).not.toBe(0);
        // The broken page is named, and the pages that answered are not: a
        // reason that said "something failed" would leave the reader of a red
        // run with the whole site to check by hand.
        expect(stdout).toContain(`smoke=fail url=${service.url}/donate status=500`);
        expect(stdout).not.toContain(`url=${service.url}/about`);
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "fails, with the reason on stdout, when nothing is listening at the URL",
    async () => {
      const url = await unusedUrl();

      const { status, stdout } = await smoke(url);

      expect(status).not.toBe(0);
      expect(stdout).toContain(
        `smoke=fail url=${url}/ reason=${noAnswerReason(REQUEST_TIMEOUT_MS, 2)}`,
      );
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "fails when the health path answers but does not report a healthy status",
    async () => {
      const service = await startStandIn(() => 200, {
        healthBody: '{"status":"degraded"}',
      });
      try {
        const { status, stdout } = await smoke(service.url);

        expect(status).not.toBe(0);
        expect(stdout).toContain(service.url);
        expect(stdout).toContain("did not report a healthy status");
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "passes a static deployment, which has /version.json and no health path",
    async () => {
      const service = await startStandIn((path) => (path === "/api/health" ? 404 : 200));
      try {
        const { status, stdout } = await smoke(service.url, "static");

        expect(status, stdout).toBe(0);
        expect(service.paths).toContain("/version.json");
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "fails a static deployment when neither the health path nor /version.json answers",
    async () => {
      const service = await startStandIn((path) =>
        path === "/api/health" || path === "/version.json" ? 404 : 200,
      );
      try {
        const { status, stdout } = await smoke(service.url, "static");

        expect(status).not.toBe(0);
        expect(stdout).toContain(
          "neither health signal answered: /api/health 404, /version.json 404",
        );
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "fails a container whose health path answers 500 although /version.json answers",
    async () => {
      const service = await startStandIn((path) => (path === "/api/health" ? 500 : 200));
      try {
        const { status, stdout } = await smoke(service.url);

        expect(status).not.toBe(0);
        expect(stdout).toContain("the health path answered 500, not 200");
        expect(service.paths).not.toContain("/version.json");
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "passes when the first request is a cold start that outlasts the request bound, in two attempts",
    async () => {
      // Only the first request to arrive waits out the bound; the second finds
      // the service up. The check asks the first path twice and passes.
      const service = await startStandIn(() => 200, {
        pace: (_path, index) => (index === 0 ? COLD_START_MS : 0),
      });
      try {
        const { status, stdout } = await smoke(service.url);

        expect(status, stdout).toBe(0);
        expect(service.paths.filter((path) => path === "/")).toHaveLength(2);
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "fails, with the reason on stdout, when the first request never gets an answer in two attempts",
    async () => {
      // A service that holds the connection open never answers either attempt
      // at the first page, so the check gives up after both and says so.
      const service = await startStandIn(() => 200, {
        pace: (path) => (path === "/" ? "never" : 0),
      });
      try {
        const { status, stdout } = await smoke(service.url);

        expect(status).not.toBe(0);
        expect(stdout).toContain(
          `smoke=fail url=${service.url}/ reason=${noAnswerReason(REQUEST_TIMEOUT_MS, 2)}`,
        );
        expect(service.paths.filter((path) => path === "/")).toHaveLength(2);
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );

  it(
    "keeps the request bound on a request after the first, which gets one attempt",
    async () => {
      // The same stall that the first request rides out fails a later one at
      // the bound, and the later one is not asked again.
      const service = await startStandIn(() => 200, {
        pace: (path) => (path === "/about" ? COLD_START_MS : 0),
      });
      try {
        const { status, stdout } = await smoke(service.url);

        expect(status).not.toBe(0);
        expect(stdout).toContain(
          `smoke=fail url=${service.url}/about reason=${noAnswerReason(REQUEST_TIMEOUT_MS, 1)}`,
        );
        expect(service.paths.filter((path) => path === "/about")).toHaveLength(1);
      } finally {
        await service.close();
      }
    },
    RUN_TIMEOUT_MS,
  );
});
