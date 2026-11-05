# Beaver Static Site Implementation Plan

> **For agentic workers:** Each task below is one Gas Town bead. File it in the rig named on the task, shaped as the task's fields say, run `gt spec lint <id>` right after `bd create`, and let the spec dispatcher sling it. Do not run `make gate` as a polecat and do not put it in an acceptance box. Steps use checkbox syntax for tracking.

**Goal:** Serve the Arkansas Beaver Committee site as static files on Firebase Hosting (two sites, staging and prod) through the existing release bot, with Cloud Run torn down after the operator verifies prod.

**Architecture:** A third manifest platform, `static`, beside `cloudrun` and `kubernetes`. Pulumi creates one Hosting site per environment; Go `release static` subcommands publish, promote and verify content over the Hosting REST API. Workflows keep the same jobs and statuses, so the release bot is unchanged.

**Tech Stack:** Go 1.27 (devops: `pkg/manifest`, `pkg/appdeploy`, `internal/gcp`, `internal/release`, `cmd/release`), Pulumi gcp v9.37.1, Next.js 16 static export, vitest, Forgejo workflows.

**Spec:** `docs/plans/2026-10-29-beaver-static-site-design.md` (same directory). Executors read both.

## Global Constraints

- Every bead names only files that exist on `origin/main` of its rig, except files the bead itself creates. Created files are named under "Create".
- No new shell scripts. Logic is Go with unit tests; the Next project uses TypeScript only where Next requires it.
- No new `GT_` environment reads: values arrive as flags, stack config or function arguments.
- Tests: no sleeps (polling takes an injected clock), no network, no cloud credential, no real keychain. HTTP is tested against `httptest`; processes through the `Exec` seam in `internal/release` with its recording fake.
- A guard test is shown red when its guard is removed, and the evidence is a bead comment (`~/.claude/docs/standards/test-engineering.md`).
- Acceptance boxes name a narrow `go test -run` or `vitest run <file>` line. Never `make gate`, never a live-town or live-cloud measurement.
- Polecats never run `make install`, `gt dolt cleanup` or `rm -rf` outside their worktree, never edit guard allowlists, never touch cloud credentials, never raise a timeout to land.
- Sign as the session's own agent name. Branches `polecat/<seat>/<bead>`; mine are `crew/goose/<bead>`.
- **Live-contract rule.** Until the cutover window (design section 8), a bead on main must not change anything the live Cloud Run deploy depends on: the `standalone` build, the `/api/version` and `/api/health` routes, the `Dockerfile`, the Cloud Run `deploy/` program, or the behavior of `make integration` and `make smoke` against a container deployment. Beads that would are window beads and stay held until the operator opens the window.
- Bead sizing: twenty minutes of one polecat, one deliverable.
- Hosting API names, field names and the `sites.releases` call are read from https://firebase.google.com/docs/reference/hosting/rest before use (spec section 11, item 1). A bead that depends on a call it cannot confirm stops and comments on the bead.

## Interfaces shared by the beads

Fixed here so beads that run apart agree. A bead that needs to change one comments on its own bead and tells goose.

```go
// package hosting (devops internal/hosting)
type TokenSource func(ctx context.Context) (string, error)
type Client struct{ /* http.Client, base URL, TokenSource */ }
func New(hc *http.Client, baseURL string, tok TokenSource) *Client

type Version struct{ Name string } // "sites/SITE/versions/ID"
type Populate struct {
    UploadURL string   // where required files are POSTed
    Required  []string // sha256 hashes of gzipped files Hosting lacks
}

func (c *Client) EnsureSite(ctx context.Context, project, siteID string) error
func (c *Client) CreateVersion(ctx context.Context, siteID string, cfg ServeConfig) (Version, error)
func (c *Client) PopulateFiles(ctx context.Context, v Version, files map[string]string) (Populate, error) // path -> hash
func (c *Client) Upload(ctx context.Context, p Populate, hash string, gz []byte) error
func (c *Client) Finalize(ctx context.Context, v Version) error
func (c *Client) Release(ctx context.Context, siteID string, v Version) error
func (c *Client) Clone(ctx context.Context, targetSiteID string, source Version) (Version, error)
func (c *Client) LiveVersion(ctx context.Context, siteID string) (Version, error)
func (c *Client) ListFiles(ctx context.Context, v Version) (map[string]string, error) // path -> hash

// package release (devops internal/release), file static_content.go, defined by D6
type StaticFile struct{ Path string; Gzip []byte; Hash string } // Hash = hex sha256 of Gzip
func BuildFileSet(dir string) ([]StaticFile, error)            // sorted by Path
func DigestOf(files map[string]string) string                  // "sha256:" + hex of sorted "path\0hash\n" lines

// package appdeploy (devops pkg/appdeploy), new file static.go
type StaticSpec struct{ Name, Env, Project, SiteID string }
func (s StaticSpec) Validate() error
func RunStatic(ctx *pulumi.Context, s StaticSpec) (*StaticResult, error)
type StaticResult struct{ URL pulumi.StringOutput }
```

```go
// ServeConfig is the serving configuration a version is created with. Its JSON
// field names come from the Hosting REST reference's ServingConfig (read in D3).
type ServeConfig struct {
    CleanURLs     bool
    TrailingSlash *bool // nil leaves Hosting's default; the site sets false
    Headers       []HeaderRule
}
type HeaderRule struct {
    Glob    string
    Headers map[string]string
}

// APIError is returned for every non-2xx answer. Error() carries the status and
// the API's message and never the bearer token or an Authorization header.
type APIError struct {
    Status  int
    Message string
}

func (e *APIError) Error() string
```

## Order and dependencies

```
Devops (rig devops, prefix dv-)                     Beaver (rig beaver, prefix bv-)
D1 manifest platform static ──┐                     B1 version.json route            (additive)
D2 static permission list ────┤                     B2 firebase.json + test          (additive)
D3 hosting client: site+version ─ D4 files/upload   B3 static tier variants          (additive, after B1)
D4 ─ D5 release+clone+list
D6 content set + digest                             WINDOW beads, held until deploy/OFF is on main:
D7 StaticSpec + RunStatic  (needs D1)               B8 export switch, remove container routes (after B1, B3)
D8 release static publish  (needs D3-D6)           B5 static deploy program     (needs D7 + O2)
D9 release static promote + verify (D5, D6)         B4 docs: CLAUDE.md and README (after B8, B5)
D10 staging-static workflow template (D8, D9)       B7 post-cutover cleanup      (after O9)
D11 deploy-static workflow template (D8, D9)        B9 add deploy/OFF / B10 remove deploy/OFF (window open / close)
D12 main.go dispatch line (after D8, D9)
D13 patrol: Hosting site kind (needs D7)
D14 workflows README + docs (after D11)
```

Everything left of the window line and B1 to B3 are additive: the live Cloud Run deploy keeps working after each lands. B8, B5, B4, B9, B10 are window beads (design section 8), filed but held by the overseer until the operator says the window opens. B6 (landing the static workflows) is an operator step.

Start order for the dispatcher: D1, D3, D6, B2 (independent), then D2 (the list-authoring bead) as D1 lands. B1 waits until its text matches this plan. The rest as their dependencies land.
---

## Devops beads (rig `devops`)

### D1: Manifest accepts platform `static`

**Files:** Modify `pkg/manifest/manifest.go` (the `Platform` constants near line 170 and the `switch m.Platform` in `Validate`); Test `pkg/manifest/manifest_test.go`.

- **Goal:** `Manifest.Validate` accepts `platform: static` and rejects a static manifest that breaks its rules.
- **Constraints:** Add `PlatformStatic = "static"` and an `IsStatic()` method beside `IsKubernetes`. For `static`: environments exactly `staging`, `prod`; `apis` must contain `firebasehosting.googleapis.com` and `firebase.googleapis.com` and must not contain `run.googleapis.com`; `runtimeRoles` empty; `pulumiProjects` empty. The Cloud Run and kubernetes branches and the existing manifests keep validating unchanged (`manifests/abc.yaml`, `fractals.yaml`, `mango.yaml`, `platform.yaml` stay valid).
- **Out of scope:** Changing `manifests/abc.yaml`; bootstrap; IAM (D2).
- **Gate:** `go test ./pkg/manifest/...`
- **Size:** 20 minutes, one file plus its test.
- **Acceptance:**
  - [ ] `go test ./pkg/manifest/ -run 'TestStatic'` passes, with one case per rule above (wrong environments, missing API, forbidden `run.googleapis.com`, runtime roles present, `pulumiProjects` present).
  - [ ] `go test ./pkg/manifest/ -run 'TestManifests'` still passes (every manifest in `manifests/` validates).
  - [ ] A comment on the bead shows the `run.googleapis.com` rule's test failing when the rule is deleted.

### D2: The static deployer's permission list

**Files:** Modify `internal/gcp/iam.go` (permission slices near `deployerRunPermissions`), `internal/gcp/serviceaccounts.go` (`CreateDeployerRole`, the platform switch); Create `internal/gcp/testdata/deployer_static_ceiling.golden`; Test `internal/gcp/iam_test.go` (create if absent, else extend the file that holds the ceiling tests).

- **Goal:** A static app's deployer role holds a reviewed permission list for Firebase Hosting and nothing of Cloud Run's.
- **Constraints:** Add `deployerStaticPermissions` and `DeployerStaticPermissions()` (a fresh sorted slice, like its siblings) and a golden ceiling file in the format `ParseDeployerCeiling` reads. `CreateDeployerRole` picks it when `m.IsStatic()` (D1). The list contains only the `firebasehosting.*` permissions the Hosting REST calls in D3 to D5 and the Pulumi Hosting site resource need, read from the REST reference and the provider docs; each line is annotated with the call that needs it. It must contain no entry in `ForbiddenDeployerPermissions()`. The Cloud Run and cluster lists do not change.
- **Out of scope:** Applying anything to a project; the approval step. The bead comment carries the full list for the operator's approval (operator step O1).
- **Gate:** `go test ./internal/gcp/...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./internal/gcp/ -run 'TestDeployerStatic'` passes: golden file equals `DeployerStaticPermissions()`, `ForbiddenIn` returns nothing, and the list holds no `run.*` entry.
  - [ ] `go test ./internal/gcp/ -run 'TestCreateDeployerRole'` passes for cloudrun, kubernetes and static manifests, each getting its own list.
  - [ ] The bead comment lists the permissions with the call each one serves.
- **Depends on:** D1.

### D3: Hosting client, sites and versions

**Files:** Create `internal/hosting/client.go`, `internal/hosting/client_test.go`.

- **Goal:** `hosting.Client` creates a site if missing, creates a version, and reports API errors with the status and the body's message.
- **Constraints:** The interface block above is the contract: `New`, `EnsureSite`, `CreateVersion`, `ServeConfig`, `Version`, and the error type. Requests carry `Authorization: Bearer <token>` from the `TokenSource`; the token never appears in an error. The base URL is a parameter, so tests use `httptest.NewServer`. `EnsureSite` treats an existing site as success (HTTP 409 or a GET that finds it) and any other status as an error naming the status.
- **Out of scope:** Files, upload, release, clone (D4, D5); any use of the client from `cmd/release`.
- **Gate:** `go test ./internal/hosting/...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./internal/hosting/ -run 'TestEnsureSite|TestCreateVersion'` passes, covering created, already-existing, 403 and 500.
  - [ ] `go test ./internal/hosting/ -run 'TestTokenNotInErrors'` passes: a failing call's error text does not contain the token.
  - [ ] A comment shows `TestTokenNotInErrors` red when the redaction is removed.

### D4: Hosting client, files and upload

**Files:** Modify `internal/hosting/client.go`; Test `internal/hosting/client_test.go` (both created by D3); Create `internal/hosting/files.go`, `internal/hosting/files_test.go`.

- **Goal:** `PopulateFiles`, `Upload`, `Finalize` and `ListFiles` work against a fake Hosting server.
- **Constraints:** Signatures are the interface block's. `Upload` POSTs the gzipped bytes to `<UploadURL>/<hash>` and treats a non-2xx as an error. `PopulateFiles` sends `path -> hash` and returns only the hashes Hosting reports as required. `ListFiles` pages through `versions.files` until no next-page token remains and returns a `path -> hash` map; paths keep their leading `/`.
- **Out of scope:** Release, clone, live version (D5).
- **Gate:** `go test ./internal/hosting/...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./internal/hosting/ -run 'TestPopulateFiles|TestUpload|TestFinalize'` passes.
  - [ ] `go test ./internal/hosting/ -run 'TestListFilesPages'` passes with a fake that serves three pages.
  - [ ] `go test ./internal/hosting/ -run 'TestUploadRefusesNon2xx'` passes.
- **Depends on:** D3.

### D5: Hosting client, release, clone, live version

**Files:** Modify `internal/hosting/client.go`; Test `internal/hosting/client_test.go`.

- **Goal:** `Release`, `Clone` and `LiveVersion` work against a fake Hosting server.
- **Constraints:** `Clone` posts `sourceVersion` in the form `sites/SITE/versions/ID` to the target site's `versions:clone` and returns the new `Version`; it refuses an empty source. `Release` and `LiveVersion` use the `sites.releases` calls as the REST reference defines them; if the reference cannot be fetched, comment on the bead and stop.
- **Out of scope:** The subcommands that use these (D8, D9).
- **Gate:** `go test ./internal/hosting/...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./internal/hosting/ -run 'TestClone|TestRelease|TestLiveVersion'` passes.
  - [ ] `go test ./internal/hosting/ -run 'TestCloneRefusesEmptySource'` passes.
  - [ ] The bead comment cites the REST reference page and call names used.
- **Depends on:** D3.

### D6: Content set and digest

**Files:** Create `internal/release/static_content.go`, `internal/release/static_content_test.go`.

- **Goal:** `BuildFileSet(dir)` and `DigestOf(files)` give a stable, order-independent identity for a built site.
- **Constraints:** Signatures are the interface block's. `BuildFileSet` walks `dir`, gzips each regular file, records the hex sha256 of the gzipped bytes, returns paths with a leading `/`, sorted; it refuses a symlink and an empty directory. Gzip output must be deterministic (zero header time, fixed level). `DigestOf` hashes lines `path\0hash\n` in sorted path order and returns `sha256:<hex>`. Tests use `t.TempDir()`.
- **Out of scope:** Any network call; the `release static` subcommands.
- **Gate:** `go test ./internal/release/ -run 'TestStatic'`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./internal/release/ -run 'TestBuildFileSet'` passes: two builds of the same tree have identical hashes; a changed byte changes one hash.
  - [ ] `go test ./internal/release/ -run 'TestDigestOf'` passes: the digest does not depend on map order and changes when any path or hash changes.
  - [ ] `go test ./internal/release/ -run 'TestBuildFileSetRefuses'` passes for a symlink and an empty directory.

### D7: `StaticSpec` and `RunStatic`

**Files:** Create `pkg/appdeploy/static.go`, `pkg/appdeploy/static_test.go`; Modify `pkg/appdeploy/policy.go` (the allowed-types check) only as far as the policy needs to admit the Hosting site type.

- **Goal:** `RunStatic` creates one Firebase Hosting site through Pulumi and nothing else, with the same labels and policy backstop `Run` gives Cloud Run.
- **Constraints:** `StaticSpec.Validate` applies the same name and env rules as `Spec` (`nameRE`, staging or prod, project prefix `gt-`) and requires `SiteID` to match `^[a-z][a-z0-9-]{4,29}$`. The Pulumi resource type token is read from the pulumi-gcp v9.37.1 package in the module cache; if that version has no Hosting site resource, comment on the bead and stop (spec item 11.4). The existing `Run` and its tests do not change. `StaticResult.URL` is `https://<siteID>.web.app`.
- **Out of scope:** The permission list (D2); the beaver `deploy/` program (B5).
- **Gate:** `go test ./pkg/appdeploy/...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./pkg/appdeploy/ -run 'TestStaticSpec'` passes (valid spec; bad name, env, project, site ID).
  - [ ] `go test ./pkg/appdeploy/ -run 'TestRunStatic'` passes against the Pulumi mock provider and registers exactly one Hosting site.
  - [ ] `go test ./pkg/appdeploy/ -run 'TestPolicyRefusesCloudRunInStatic'` passes: a Cloud Run service registered under a static run is refused.
- **Depends on:** D1.

### D8: `release static publish`

**Files:** Create `cmd/release/static.go`, `cmd/release/static_test.go`.

- **Goal:** `releaseStaticPublish` builds a file set, uploads what Hosting lacks, finalizes and releases a version, and prints `version=`, `digest=` and `url=`.
- **Constraints:** Uses `hosting.Client` (D3 to D5) and `release.BuildFileSet` and `release.DigestOf` (D6). Flags: `--site`, `--project`, `--dir`, `--token-file`, `--base-url` (default the Hosting API; tests pass an `httptest` URL). The token file is read, never put on a command line. Output lines match the other subcommands' `key=value` style. Exit codes are the dispatcher's: 1 for a refusal. It publishes only when `--dir` holds an `index.html`. New files only: `main.go` is D12's.
- **Out of scope:** Editing `main.go`; promotion and verification (D9).
- **Gate:** `go test ./cmd/release/ -run 'TestStaticPublish'`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./cmd/release/ -run 'TestStaticPublishUploadsOnlyRequired'` passes against a fake server that reports one required hash.
  - [ ] `go test ./cmd/release/ -run 'TestStaticPublishPrintsDigest'` passes and the digest equals `DigestOf` of the fake's recorded files.
  - [ ] `go test ./cmd/release/ -run 'TestStaticPublishRefuses'` passes for a missing `index.html`, a missing token file and a 403.
- **Depends on:** D3, D4, D5, D6.

### D9: `release static promote` and `release static verify`

**Files:** Create `cmd/release/static_promote.go`, `cmd/release/static_promote_test.go`.

- **Goal:** `promote` clones staging's live version into prod only when its digest equals the one handed in; `verify` polls `version.json` for the commit.
- **Constraints:** `promote --digest D --from-site S --to-site P --token-file F`: reads `LiveVersion(S)`, `ListFiles`, recomputes `DigestOf`, refuses unless it equals `D` (message names both digests), then `Clone` and `Release` on `P`, prints `url=`. `verify --url U --sha S`: fetches `U/version.json` through an injected `http.Client` and clock, exit 0 on a match, 1 when it reports another commit, 2 when there is no usable answer by the deadline (the `wait_version` codes). `version.json` holds `commit` as a 7 to 40 hex string. No sleeps in tests.
- **Out of scope:** Editing `main.go` (D12).
- **Gate:** `go test ./cmd/release/ -run 'TestStaticPromote|TestStaticVerify'`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./cmd/release/ -run 'TestStaticPromoteRefusesDifferentDigest'` passes and does not call `Clone`.
  - [ ] `go test ./cmd/release/ -run 'TestStaticPromoteClones'` passes.
  - [ ] `go test ./cmd/release/ -run 'TestStaticVerifyExitCodes'` passes for match, other commit, and no answer, using a fake clock.
  - [ ] A comment shows `TestStaticPromoteRefusesDifferentDigest` red when the digest comparison is removed.
- **Depends on:** D5, D6.

### D10: Staging workflow template for static apps

**Files:** Create `workflows/staging-static.yml`; Modify `workflows/inputs_test.go` and `workflows/workflows_test.go` only to register the new file with the checks that cover every template.

- **Goal:** A `staging-static.yml` template with the same jobs, labels and statuses as `staging.yml`: `off`, `fresh`, `build`, `staging`, `integration`.
- **Constraints:** Copy `staging.yml`'s structure. The build job runs `npm ci` and `npm run build` and no `docker`. The `staging` job runs `release static publish --env staging` then `release static verify`. The `integration` job runs `make integration SITE_KIND=static` on `ci-base` with no cloud credential (the `SITE_KIND` switch comes from the beaver tier bead; the default kind stays the container one). The base key is declared on the jobs that need it and on no others. Every `GT_` variable the file reads already exists in `staging.yml`.
- **Out of scope:** Changing `staging.yml`; landing the file in beaver (B6).
- **Gate:** `go test ./workflows/...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./workflows/ -run 'TestWorkflows'` passes with the new file registered.
  - [ ] `go test ./workflows/ -run 'TestInputs'` passes: no `GT_` name is read that the existing templates do not read.
  - [ ] A test asserts the `integration` job holds no key path and runs on `ci-base`, and a comment shows it red when `runs-on: deploy` is substituted.
- **Depends on:** D8, D9.

### D11: Deploy workflow template for static apps

**Files:** Create `workflows/deploy-static.yml`; Modify `workflows/workflows_test.go` to register it.

- **Goal:** `deploy-static.yml`, keeping `deploy.yml`'s job names and ordering: build, staging, prod, prod-integration.
- **Constraints:** The `prod` job runs `release static promote --digest <staging publish digest>` and `verify`. The release-tag rules, the protected-tag trigger and the `GT_APP` and `GT_PROJECT` placeholders match `deploy.yml`. The `prod-integration` job runs `make integration-prod` on `ci-base` exactly as `deploy.yml` does.
- **Out of scope:** Changing `deploy.yml`; teardown (the existing `teardown.yml` is used unchanged until cutover).
- **Gate:** `go test ./workflows/...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `go test ./workflows/ -run 'TestWorkflows'` passes with the new file registered.
  - [ ] A test asserts `prod` needs `staging` and that the promote step passes the digest from the staging job's output.
  - [ ] `go test ./workflows/ -run 'TestInputs'` passes.
- **Depends on:** D8, D9.

### D12: Dispatch `release static`

**Files:** Modify `cmd/release/main.go` (the subcommand `switch` and the usage text); Test `cmd/release/main_test.go`.

- **Goal:** `release static publish|promote|verify` runs the D8 and D9 functions.
- **Constraints:** One `case "static":` branch and one usage line, nothing else in `main.go`. Before starting, run `bd search` and `git log origin/main -- cmd/release/main.go` and comment if another open bead edits the file.
- **Out of scope:** Any behavior change in the existing subcommands.
- **Gate:** `go test ./cmd/release/...`
- **Size:** 10 minutes.
- **Acceptance:**
  - [ ] `go test ./cmd/release/ -run 'TestMainStatic'` passes: each of the three sub-subcommands dispatches, an unknown one exits 2.
  - [ ] `go test ./cmd/release/` passes in full.
- **Depends on:** D8, D9.

### D13: Patrol knows Hosting sites

**Files:** Modify `pkg/patrol/types.go` (the resource `Type…` constants), `pkg/patrol/checks.go` (the known-type lists), `pkg/patrol/inventory.go`; Test `pkg/patrol/checks_test.go` (create if the checks tests live elsewhere: use the file that tests `unknown_resource`).

- **Goal:** A Hosting site in a static app's stack is a known resource and not an `unknown resource` finding.
- **Constraints:** Add `TypeHostingSite` with the type token D7 registered (read it from D7's landed code). Treat it as free of cost risk. The inventory lists Hosting sites by ID when the lister returns them; an app whose manifest platform is `static` is expected to have no Cloud Run service, and one is a finding. Existing Cloud Run apps' checks do not change.
- **Out of scope:** The live lister's API calls; cloud-check URLs (operator step O9).
- **Gate:** `go test ./pkg/patrol/...`
- **Size:** 20 minutes. If the change needs more than two check functions, split it and comment before building.
- **Acceptance:**
  - [ ] `go test ./pkg/patrol/ -run 'TestHostingSiteKnown'` passes.
  - [ ] `go test ./pkg/patrol/ -run 'TestStaticAppWithCloudRunServiceIsFinding'` passes.
  - [ ] `go test ./pkg/patrol/` passes in full.
- **Depends on:** D7.

### D14: Document the static flow

**Files:** Modify `workflows/README.md` (the "What an app repo needs" list and a new "Static apps" section), `scripts/release/README.md` (a pointer to `release static`).

- **Goal:** The READMEs describe the static platform: what a static app repo carries and which templates it copies.
- **Constraints:** State the contract in D8 to D11 exactly: `version.json`, `make integration`, `make smoke`, the two templates, the digest rule. No claim about a deployed system.
- **Out of scope:** Code or workflow changes.
- **Gate:** `go test ./workflows/...`
- **Size:** 15 minutes.
- **Acceptance:**
  - [ ] `workflows/README.md` has a "Static apps" section naming `staging-static.yml`, `deploy-static.yml` and `release static`.
  - [ ] `go test ./workflows/ -run 'TestInputs'` still passes.
- **Depends on:** D11.

---

## Beaver beads (rig `beaver`)

### B1: The `version.json` route (additive)

**Files:** Create `src/app/version.json/route.ts`; Test `tests/version.test.ts` (extend); `src/lib/version.ts` is read, not changed.

- **Goal:** `next build` emits `version.json` with the commit and build time, from a static route handler, with no other behavior change.
- **Constraints:** Route handler with `export const dynamic = "force-static"` returning `{ commit, builtAt }` built by `readVersionInfo` from `process.env.GIT_SHA` and `NEXT_PUBLIC_BUILD_TIME` (null when unset or malformed). Do not touch `next.config.ts`, `src/app/api/*`, `src/app/health`, the Dockerfile or any test of those routes: the live Cloud Run deploy depends on them. The existing `/api/version` keeps working.
- **Out of scope:** The export switch (B8); `firebase.json` (B2); the tiers (B3).
- **Gate:** `npx vitest run tests/version.test.ts`
- **Size:** 15 minutes.
- **Acceptance:**
  - [ ] `npx vitest run tests/version.test.ts` passes, with a test that the handler returns `commit: null` for an unset `GIT_SHA` and the 40-hex value for a set one.
  - [ ] `GIT_SHA=0123456789abcdef0123456789abcdef01234567 npm run build` exits 0 and the build output lists a `/version.json` route (the polecat records the output lines in the bead).
  - [ ] `git diff --stat origin/main` shows no change under `src/app/api` or `src/app/health`.
- **Depends on:** none.

### B2: `firebase.json` and its test (additive)

**Files:** Create `firebase.json`, `tests/firebase-config.test.ts`.

- **Goal:** A committed Hosting configuration serving `out/` with clean URLs and sensible caching.
- **Constraints:** `public: "out"`, `cleanUrls: true`, `trailingSlash: false`; `Cache-Control: public, max-age=31536000, immutable` for `/_next/static/**`; `no-cache` for `/version.json` and `**/*.html`. The test parses the file and asserts these values, so the cache rule for `version.json` cannot be dropped silently. No credential, project ID or site ID in the file.
- **Out of scope:** Redirects, rewrites, a custom 404 page.
- **Gate:** `npx vitest run tests/firebase-config.test.ts`
- **Size:** 15 minutes.
- **Acceptance:**
  - [ ] `npx vitest run tests/firebase-config.test.ts` passes.
  - [ ] A comment shows the test red when the `version.json` `no-cache` rule is removed.
- **Depends on:** none.

### B3: Static variants of the integration and smoke tiers (additive)

**Files:** Modify `tests/integration/deployed-site.test.ts`, `src/lib/integration-target.ts`, `src/lib/smoke-target.ts`, `Makefile`, `tests/integration-target.test.ts`, `tests/makefile-targets.test.ts`, `tests/smoke-target.test.ts`, `tests/smoke-tier.test.ts` and the file(s) under `tests/smoke/`.

- **Goal:** `make integration SITE_KIND=static` tests a static deployment through `/` and `/version.json`; `make smoke` accepts either health signal; nothing changes for a container deployment.
- **Constraints:** `SITE_KIND` defaults to the container kind, in which `make integration` behaves byte for byte as today (it still reads `/api/version`), so the live `staging.yml` is unchanged. In the static kind, `/version.json` replaces `/api/version`, `/` replaces `/api/health`, and every public page is still fetched; a non-2xx page fails with its URL. `make smoke` passes when `/api/health` or `/version.json` answers 2xx and every public page answers 2xx or 3xx; its `PROD_URL` contract does not change. No change to any route under `src/app`. Tests run against the module's own fake `fetch`.
- **Out of scope:** Removing the container variants (B7); the Makefile target names or variables other than the new `SITE_KIND`.
- **Gate:** `npx vitest run tests/integration-target.test.ts tests/makefile-targets.test.ts tests/smoke-target.test.ts tests/smoke-tier.test.ts`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `npx vitest run tests/integration-target.test.ts tests/makefile-targets.test.ts tests/smoke-target.test.ts tests/smoke-tier.test.ts` passes.
  - [ ] A unit test over the static checks passes for: matching commit, other commit, missing `version.json`, a 404 page.
  - [ ] A test passes showing the default (container) kind still requires `/api/version` to report the commit, and fails when it does not.
  - [ ] A test passes showing smoke accepts a deployment with only `/api/health`, and one with only `/version.json`, and fails with neither.
- **Depends on:** B1.

### B8: Static export switch and removal of the container routes (window)

**Files:** Modify `next.config.ts`, `tests/pages.test.tsx`; Delete `src/app/api/health/route.ts`, `src/app/api/version/route.ts`, `src/app/health/route.ts`, `tests/health.test.ts`, and the parts of `tests/version.test.ts` that import the deleted routes.

- **Goal:** `npm run build` emits a static `out/` with every page and `out/version.json`.
- **Constraints:** `output: "export"`, `images: { unoptimized: true }`, drop `standalone`; keep `NEXT_PUBLIC_BUILD_TIME`. Page content and the contact form are unchanged. The Dockerfile is not touched (B7). **Held until `deploy/OFF` is on main** (design section 8): this bead breaks the live Cloud Run build on purpose.
- **Out of scope:** The tiers; docs; the Dockerfile.
- **Gate:** `npx vitest run tests/pages.test.tsx tests/version.test.ts`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `npx vitest run tests/pages.test.tsx tests/version.test.ts` passes.
  - [ ] `GIT_SHA=0123456789abcdef0123456789abcdef01234567 npm run build` exits 0, `out/version.json` contains that commit and `out/about.html` exists (output recorded in the bead).
  - [ ] No file under `src/app/api` remains.
- **Depends on:** B1, B3, and the window (B9).

### B9 and B10: Open and close the window (window)

**Files:** Create `deploy/OFF` (B9); Delete `deploy/OFF` (B10).

- **Goal:** B9 lands the plain file that makes `staging.yml`'s `off` job skip the Cloud Run staging deploy; B10 removes it.
- **Constraints:** One file each; contents a single line saying why ("static-site cutover window, see gt-goose"). The overseer releases B9 and B10; neither is dispatched earlier.
- **Out of scope:** Any workflow edit.
- **Gate:** `git diff --stat origin/main` shows only that file.
- **Size:** 5 minutes each.
- **Acceptance:**
  - [ ] B9: `deploy/OFF` exists on the branch and nothing else changed. B10: `deploy/OFF` is gone and nothing else changed.
- **Depends on:** B9 after the additive beads and devops D10, D11; B10 after B8, B5 and the operator's workflow landing (O6).

### B5: Static `deploy/` program (window)

**Files:** Modify `deploy/main.go`, `deploy/main_test.go`, `deploy/Pulumi.staging.yaml`, `deploy/Pulumi.prod.yaml`, `deploy/go.mod`, `deploy/go.sum`.

- **Goal:** The Pulumi program calls `appdeploy.RunStatic` with a `StaticSpec` read from stack config and exports the site URL.
- **Constraints:** Config keys: `abc:name`, `abc:env`, `abc:project`, `abc:siteId`; no `imageDigest`, `port` or `healthPath`. `deploy/go.mod` pins an exact `gt.local/devops` version that carries `RunStatic`. The project name in `Pulumi.yaml` stays `abc`. The mock test follows the existing one in `main_test.go`. Encrypted-key lines in the stack files are copied unchanged. **Do not file until operator step O2 is done** (a published library version), and held until the window is open.
- **Out of scope:** Removing anything else.
- **Gate:** `cd deploy && go test ./...`
- **Size:** 20 minutes.
- **Acceptance:**
  - [ ] `cd deploy && go test ./...` passes, with the mock test asserting one Hosting site and an exported `url`.
  - [ ] `cd deploy && go vet ./...` is clean.
- **Depends on:** D7, O2, B9.

### B4: Say the site is static (window)

**Files:** Modify `CLAUDE.md`, `README.md`.

- **Goal:** The two files describe the static site: export build, `out/`, `version.json`, release bot, no container.
- **Constraints:** Remove the Docker, standalone and `/api/health` sections. Keep the Gas Town rules section, including the contact-form rule, unchanged. State only what the repo can back: the text must match the workflows and code on main when it lands, which is why this bead waits for B8 and B5 (an earlier docs change was rejected for claiming more than the repo backed).
- **Out of scope:** Code changes.
- **Gate:** the polecat reads the diff against `Makefile`, `firebase.json` and `.forgejo/workflows`.
- **Size:** 10 minutes.
- **Acceptance:**
  - [ ] `grep -n "standalone\|Dockerfile\|api/health" CLAUDE.md README.md` finds nothing.
  - [ ] `CLAUDE.md` still holds the Gas Town rules section verbatim.
- **Depends on:** B8, B5.

### B6: Land the static workflow set (operator step)

**Files:** `.forgejo/workflows/staging.yml`, `.forgejo/workflows/deploy.yml`.

- The two files are the `staging-static.yml` and `deploy-static.yml` templates with `GT_APP` and `GT_PROJECT` set. They are hook-protected and land by the operator's `update-app-workflows` path inside the window. Not a polecat bead.
- **Depends on:** D10, D11, O2, O4, B9.

### B7: Post-cutover cleanup (after cutover)

**Files:** Delete `Dockerfile`; Modify `Makefile` and the tier sources only to remove the container variants and make `SITE_KIND=static` the default.

- **Goal:** No Cloud Run or container leftovers remain in beaver.
- **Constraints:** Filed only after operator step O9 (the Cloud Run teardown). Deleting a file means editing every caller: grep `Makefile`, `.forgejo/workflows`, `tests/` for each deleted name first. The hourly health check must keep passing, so the smoke tier keeps accepting `/version.json`.
- **Out of scope:** The Artifact Registry repository (O10).
- **Gate:** `npx vitest run tests/makefile-targets.test.ts`
- **Size:** 15 minutes.
- **Acceptance:**
  - [ ] `git ls-files Dockerfile` prints nothing.
  - [ ] `npx vitest run tests/makefile-targets.test.ts` passes.
- **Depends on:** O9.
---

## Operator steps (not beads for polecats)

These need your credentials, a human gesture or a grant window. Nobody but the operator runs them, and the overseer tells goose when each is done. The operator approves O1 by a comment on the migration's handoff bead (`gt-goose`) before anything below it.

| # | Step | Exact content | Gate |
|---|---|---|---|
| O1 | Approve the grants | The list that the D2 bead writes as a bead comment (full `DeployerStaticPermissions()`; D2 has not landed, so that comment does not exist yet, and this row is blocked until it does), the two APIs `firebasehosting.googleapis.com` and `firebase.googleapis.com`, nothing else. One rule for every API beyond the two: an API is acceptable only if the operator's approval comment on `gt-goose` lists it, or the patrol's dependency-API allowlist lists it. That allowlist lives in the devops rig, which this rig cannot read and which does not exist in this repo, so the operator names its path on `gt-goose` before O3 runs. Any other API is an extra and is settled under O3. | The operator's comment on `gt-goose` |
| O2 | Publish the devops library | `publish-module.sh` (human, token per run) so beaver's `deploy/go.mod` can pin a version carrying D7. | D7 landed |
| O3 | Add Firebase to `gt-abc-m4xq` | One time, by API: the Firebase Management API `projects.addFirebase` (v1beta1) on the project, not the console. Known: the 2026-10-30 console add-Firebase step enabled 28 APIs and created `firebase-adminsdk-fbsvc` with `roles/iam.serviceAccountTokenCreator`. Not known: whether the API call makes the same changes. The listings below find out, and no step assumes the API call avoids them. Precondition, before the call, and unverified: the Firebase Terms of Service acceptance is not sourced. The primary docs (the `projects.addFirebase` reference and the add-Firebase guide) could not be read from the polecat session on 2026-10-30 (network egress refused), so this row does not state that a Terms step exists or what it covers. Before the call the operator reads those pages and records on `gt-goose` the page URL and the sentence that says what the call requires, or that the page names no Terms step. If a step is required, the operator accepts it for the Google account that makes the call and records where and by whom. O3 does not run until that comment exists. Before and after the call, read-only listings, names only, pasted in a comment on `gt-goose`: `gcloud services list --enabled --project=gt-abc-m4xq`; `gcloud iam service-accounts list --project=gt-abc-m4xq`; `gcloud projects get-iam-policy gt-abc-m4xq` as role and member names. Run the patrol after the call. An extra (a `firebase-adminsdk-*` account, or an API that O1's rule does not accept) is disabled in groups by a reviewed bead, never forced, each group run on the operator's go at that moment. A service account is deleted only by that bead, on the operator's go. The undelete window is not sourced here either (the GCP service-account docs could not be read on 2026-10-30), so the bead cites that page's window on `gt-goose` before it runs; until a window is cited, deletion is treated as irreversible. That bead lands before O4. | O1 |
| O4 | Apply the reviewed manifest | A second reviewed manifest entry (or the flip, per spec item 11.2) with `platform: static` and the two APIs; run the bootstrap wizard so the custom role and APIs change. | O1, D1, D2 |
| O5 | Init the static stacks | `app-init-stacks.sh abc` for staging and prod with the KMS secrets provider. | O4 |
| O6 | Land the workflows | `update-app-workflows.sh` for beaver with the static templates (B6), inside the window. | D10, D11, O2, B9 |
| O7 | First release | Close the window (B10). The next landing runs the static staging; the release bot, not a hand tag, releases. Confirm staging, then prod, then `/version.json` on both `*.web.app` URLs. | O5, O6, B5, B8, B10 |
| O8 | The operator verifies prod | The operator opens the prod URL, reads every page, and says go. | O7 |
| O9 | Cutover | Flip `manifests/abc.yaml` to `platform: static`, update `apps/abc.yaml` URLs and `ops/cloud-check.apps`, run `teardown-v*` for the Cloud Run services. | O8 |
| O10 | Registry cleanup | Remove the Artifact Registry repository after one more release. | O9 |

## Self-review

- **Live contract:** every bead on main before the window is additive (D1 to D14, B1 to B3); the beads that change what Cloud Run depends on (B8, B5, B4, B9, B10) are held until the window opens (design section 8).
- **Spec coverage:** Sections 5 (B1 to B5, B7 to B10), 6.1 (D1, D2), 6.2 (D3 to D5), 6.3 (D7), 6.4 (D6, D8, D9, D12), 6.5 (D10, D11, D14), 6.6 (release bot unchanged; confirmed because `pkg/releasebot/decide.go` has no image or digest references), 6.7 (D13, O9), 7 (D8 to D11), 8 (O7 to O10, B7), 9 (O1 to O5), 10 (every bead's Acceptance). The contact form is untouched, as the spec says.
- **Placeholders:** none; the three items that depend on external facts (the `sites.releases` call in D5, the Pulumi Hosting resource in D7, the permission list in D2) are explicit stop-and-comment conditions, not blanks.
- **Type consistency:** `Client`, `Version`, `Populate`, `StaticFile`, `BuildFileSet`, `DigestOf`, `StaticSpec` and `RunStatic` are defined once in the interface block and used with those names everywhere.
