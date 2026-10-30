# Beaver as a static site on Firebase Hosting

Date: 2026-10-29. Author: goose. Handoff bead: gt-goose (gastown). Status: design for review.

Facts below were read from beaver `origin/main` at e2a537d and devops `origin/main` at 8648d88 on 2026-10-29. Statements about Google products were checked against Google's documentation the same day and cite the page.

## 1. Goal

Move the Arkansas Beaver Committee site (rig `beaver`, app `abc`, project `gt-abc-m4xq`) from a Next.js container on Cloud Run to static files on Firebase Hosting. The site has six pages and no server behaviour, so the container, the Cloud Run service and the image registry are machinery it does not need.

The release model stays: a landing deploys staging, the release bot tags a commit whose staging integration job is green, and `deploy.yml` promotes exactly the bytes staging proved to prod. Nobody deploys by hand.

## 2. Decisions already settled (grilling, Sloan approved 2026-10-29)

| | Decision |
|---|---|
| Scope | One plan covers beaver and the devops changes. Devops pieces become devops-rig beads the overseer slings. |
| Framework | Keep Next.js, switch to `output: "export"`. Remove standalone output, the Dockerfile and the API routes. |
| Contact form | Out of scope. The page is unchanged and bv-1j8 stays deferred. |
| Version contract | `version.json` replaces `/api/version`; `GET /` replaces `/api/health`. |
| Release unit | Staging's exact files are promoted to prod. Nothing is rebuilt between them. |
| Cutover | Cloud Run prod runs until Firebase prod is verified, then the Cloud Run service is torn down with the `teardown-v*` flow. The release bot is the only releaser. |
| Credentials | Grants are scoped, listed exactly in section 9, and approved by Sloan in a bead comment before any cloud resource is created. |
| Front door | **Firebase Hosting**, chosen over a GCS bucket plus load balancer. Section 3 gives the reason. |
| Domain | Tabled (dv-bnm0). Not part of this work. |

## 3. Why Firebase Hosting and not a bare bucket

- Cloud Storage applies its index-page and 404 settings only to requests that arrive through a custom domain (CNAME or A record). Through `storage.googleapis.com/<bucket>/` a visitor to `/about` gets a 404. Cloud Storage does not offer end-to-end HTTPS on a custom domain, and its documentation sends that case to a load balancer or to Firebase Hosting. Source: https://cloud.google.com/storage/docs/hosting-static-website
- A bucket served by URL carries the bucket name in the path, so staging and prod would need different asset base paths. Next.js fixes the base path at build time, which would force a separate build per environment and defeat promoting the same bytes.
- A global load balancer costs about $18 a month, and `manifests/abc.yaml` sets `budgetUsd: 5`. A managed HTTPS certificate also needs a domain, which is tabled.
- Firebase Hosting on the free Spark plan gives 10 GB of storage and 360 MB a day of transfer, and a project may hold several sites. It serves HTTPS on `*.web.app` with clean URLs from the root, keeps versions, and can attach a custom domain with a managed certificate later. Source: https://firebase.google.com/docs/hosting/usage-quotas-pricing
- Firebase stopped creating a default Hosting site on 2026-10-15, so the sites are created explicitly.
- `versions:clone` takes a `sourceVersion` of the form `sites/SITE_ID/versions/VERSION_ID`, so a version can be cloned from one site into another. Cloning across sites creates a new release and a new version ID. Sources: https://firebase.google.com/docs/reference/hosting/rest/v1beta1/sites.versions/clone and https://firebase.google.com/docs/hosting/manage-hosting-resources. The release-creation call and its `versionName` field were not in the pages found; the first devops bead must read the `sites.releases` reference before it pins the call (open item 1).

## 4. Architecture

```
beaver repo                          devops repo
-----------                          -----------
next build (output: export)          manifests/abc.yaml  platform: static
  -> out/ + out/version.json         pkg/manifest        platform "static"
firebase.json (clean URLs, cache)    pkg/appdeploy       RunStatic (Hosting sites)
deploy/ (Pulumi, RunStatic caller)   internal/hosting    Hosting REST client
make integration (URL, SHA)          internal/release    static publish | promote | verify
.forgejo/workflows (static set)      workflows/          static deploy + staging templates
                                     pkg/patrol, cloud-check  Hosting site resource kind
```

Pulumi owns infrastructure: one Hosting site per environment. The content release (publish, promote, verify) is data, not infrastructure, and runs as Go subcommands on the deploy runner with the one-hour deployer token that `mint_token` already produces. No Hosting content is a Pulumi resource.

A third platform value sits beside `cloudrun` and `kubernetes` in `pkg/manifest` (the `Platform` field and its `switch` in `Validate`). Nothing about the Cloud Run or Kubernetes paths changes.

## 5. Beaver repository changes

1. `next.config.ts`: `output: "export"`, drop `standalone`. Keep `NEXT_PUBLIC_BUILD_TIME`. Images stay unoptimised (`images.unoptimized`) because the export has no image server.
2. Remove `src/app/api/health`, `src/app/api/version` and `src/app/health`. Keep `src/lib/version.ts` and its parsing rules.
3. A build step writes `out/version.json` with `commit` (from `GIT_SHA`, the same 7 to 40 hex rule as today), `builtAt`, and no other field. The commit is read at build time, since the static site has no environment at run time. `deployedAt` is dropped: Hosting records release time itself.
4. `firebase.json`: `public: "out"`, `cleanUrls: true`, `trailingSlash: false`, long-lived cache for `/_next/static/**`, `no-cache` for `/version.json` and HTML.
5. `make integration` keeps its contract (`STAGING_URL`, `EXPECT_SHA`): it fetches `/`, each page, and `/version.json`, and fails unless the commit matches. `make smoke` for the hourly health check reads `/` and `/version.json`.
6. After the cutover only: delete `Dockerfile`, the Cloud Run `deploy/` program and `Pulumi.<env>.yaml` that name a Cloud Run service, and rewrite the static `deploy/` program. This is a separate bead that lands after Firebase prod is verified.
7. `CLAUDE.md` and `README.md` say the site is static and ships through the release bot. (bv-um9 already covers the release bot; the stack and directory sections are stale.)

## 6. Devops changes

1. **Manifest and roles.** `Platform` accepts `static`; `CreateDeployerRole` picks the static permission list for it, as it already does for kubernetes. For `static`: environments are `staging` and `prod`; the API list must contain `firebasehosting.googleapis.com` and must not contain `run.googleapis.com`; `runtimeRoles` is empty. `manifests/abc.yaml` gets `platform: static` only when the cutover bead lands, so Cloud Run keeps working during the parallel run (open item 2).
2. **`internal/hosting`.** A small Go client for the Hosting REST API: create site, create version, populate files, upload the missing files, finalize, release, clone a version into another site, read a site's live version. It takes an `http.Client` and a token source, so tests run against `httptest` with no network.
3. **`pkg/appdeploy.RunStatic`.** Validates a `StaticSpec` (name, env, project, site ID) and creates one Hosting site. The policy transform refuses every other resource type, as it does for Cloud Run.
4. **`internal/release` static subcommands** (Go, in the style of epic dv-fec7's `cmd/release`):
   - `release static publish --env staging|prod --dir out`: creates a version, uploads only the files Hosting does not already hold, finalizes and releases it, prints `version=` and `digest=` (a sha256 of the sorted path-and-hash list).
   - `release static promote --digest D`: reads staging's live version, refuses unless its digest equals `D`, clones it into the prod site, releases it, prints `url=`.
   - `release static verify --url U --sha S`: polls `U/version.json` until it reports `S`; exit 0, 1 (other commit), 2 (no usable answer), the codes `wait_version` uses now.
   - Process execution goes through the existing `Exec` interface in `internal/release` (the shared seam, with its recording fake and name/digest rules); HTTP through `internal/hosting`. No new shell script.
   - File layout (dunlin, 2026-10-29): `cmd/release` is one file per subcommand plus `main.go`, the dispatcher. The static subcommands go in new files `cmd/release/static.go` and `static_test.go`, with new `internal/release` files only if a seam is needed. `main.go` is the one shared file; it gets one `case "static":` line and one usage line, in a separate tiny bead sequenced after the static bead.
5. **Workflows.** Static variants of `staging.yml` and `deploy.yml` with the same job names, the same `runs-on` labels and the same job-status semantics (a superseded run's jobs are skipped, not success), because the release bot and the dashboard read statuses. `fresh`, `off` and `integration` jobs are unchanged apart from the commands they call. The build job runs `npm ci && npm run build` and publishes `out/`; there is no image build. The hook-protected workflow files land by crew branch, as today.
6. **Release bot.** `pkg/releasebot` reads run and job statuses and the ledger, not images. Expected change: none. The first devops bead confirms this by reading `decide.go` and records the result (open item 3).
7. **Patrol and cloud-check.** `pkg/patrol` inventories Cloud Run services, registries and buckets and treats unknown resource kinds as findings. A Hosting site kind (and its URL in `apps/abc.yaml`) must be added so the patrol neither flags nor ignores the new sites. `ops/cloud-check.apps` lines change from run.app URLs to web.app URLs at cutover.

## 7. Release flow, static

Landing on main (`staging.yml`): `off` -> `fresh` -> build (`npm ci`, `next build`, write `version.json`) -> `release static publish --env staging` -> `release static verify` -> `integration` (`make integration` against the staging URL, `EXPECT_SHA` set). The release bot's rule is unchanged: newest commit with a green `integration` job.

Release tag (`deploy.yml`): build at the tag -> publish to staging -> verify -> `release static promote --digest <digest from the tag's staging publish>` -> verify prod -> `prod-integration`. The promote step enforces "prod gets the files staging proved" by comparing digests, the check `promote.sh` makes with image digests today.

## 8. Cutover and teardown

1. Land the devops changes and the beaver static build while the manifest still says Cloud Run. Staging for the static site is a second site, so both can exist.
2. The operator runs the bootstrap and stack steps in section 9. The static site gets its first release by the release bot.
3. Sloan checks the Firebase prod URL. Only then does a bead flip `manifests/abc.yaml` and the app's workflows to the static set and run `teardown-v*` for the Cloud Run services. The Artifact Registry repository is removed by a separate bead after one more release.
4. If the static site fails verification at any point before step 3, nothing about Cloud Run has changed.

## 9. Credentials and grants (operator-owned)

Nothing here is run by a polecat or by goose. The plan lists these for Sloan to approve in a bead comment before any cloud resource exists:

1. Add Firebase to `gt-abc-m4xq` (a one-time operator step with a Firebase Management API call or the console).
2. Manifest APIs: add `firebasehosting.googleapis.com` and `firebase.googleapis.com`. This is a reviewed security decision, as the manifest header says.
3. IAM: no predefined role. `deployer-abc` holds the custom role `gtDeployerRun`, whose permissions are a reviewed ceiling (`internal/gcp/iam.go`, with a golden ceiling file and a forbidden-permissions list); a kubernetes app already gets its own list. A static app gets a third, `DeployerStaticPermissions()`, holding only the `firebasehosting.sites.*`, `versions.*` and `releases.*` permissions the Pulumi site resource and the release subcommands call, and nothing of Cloud Run's. The bead that writes the list puts it in a bead comment, and Sloan approves that exact list before bootstrap applies it.
4. Two Hosting sites with explicit IDs, created by the Pulumi stack, not by hand. IDs are globally unique; the suffix is chosen at plan time.
5. Stacks initialised for the `static` project (`init_stack`, which is operator-run) and the deploy runner's repo allowlist unchanged.

## 10. Testing

- Every unit is tested without the cloud: `internal/hosting` against `httptest` (including a refusal path for each error status), `RunStatic` against the Pulumi mock provider (as `main_test.go` does for Cloud Run), the manifest `Validate` rules as table tests, and the `release static` subcommands against a fake `Exec` and a fake Hosting server.
- Each guard test is shown red when the guard is removed, as the test standard requires, and the evidence goes on the bead.
- No acceptance box measures a live system. The staging job's `make integration` is the only live check, and it is a workflow result, not a polecat box.
- No new GT_ environment reads: values arrive as flags or in stack config.
- No sleeps in tests: polling takes an injected clock.

## 11. Risks and open items

1. **`sites.releases` was not read.** The release call and `versionName` need confirming from https://firebase.google.com/docs/reference/hosting/rest before bead D2 pins them.
2. **Manifest flip timing.** `manifests/abc.yaml` cannot say both `cloudrun` and `static`. The parallel run needs either a second manifest entry for the static sites or the flip to happen at cutover with the Cloud Run teardown in the same step. The first devops bead settles it with the overseer.
3. **Release bot and statuses.** Believed unchanged; to be confirmed by reading `pkg/releasebot/decide.go`.
4. **Exact permission list.** The static deployer role is a custom-role permission list (section 9, item 3). Which permissions the Pulumi Hosting site resource and the Hosting REST calls need is read from the provider and the REST reference in the bead that writes the list, and stated in full for Sloan's approval. The provider is pulumi-gcp v9.37.1 (devops `go.mod`); whether it exposes a Hosting site resource is checked in that bead.
5. **Dunlin's port: resolved.** All dv-fec7 release subcommand beads are closed and none is open on those files (dunlin, 2026-10-29). The static subcommands land in new files; only the one-line `main.go` edit is shared, and it is its own bead (section 6, item 4). Re-check for an open bead on `main.go` when that bead is filed.
6. **Spark limits.** 360 MB a day is plenty for six pages, and exceeding it falls back to Blaze billing only if the project is upgraded. The patrol's budget alert stays at $5.
7. **Contact form.** The page still says "submitted" and sends nothing. This blocks a real launch, not this migration (bv-1j8).
8. **Domain.** A custom domain on Firebase Hosting needs DNS records and ownership verification; that work belongs to dv-bnm0 after this one.

## 12. Out of scope

- The custom domain and its registration.
- The contact form.
- A load balancer, CDN or authentication layer (devops `docs/design/platform-edge.md` covers those for the Cloud Run apps and does not apply here).
- Changes to fractals or mango.
- Any change to how the release bot decides when to release.
