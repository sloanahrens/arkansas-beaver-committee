# Beaver as a static site on Firebase Hosting

Date: 2026-10-29. Status: built. This is the decision record for the move from
a Next.js container on Cloud Run to static files on Firebase Hosting;
[architecture.md](../architecture.md) describes what the code does now, and the
devops rig holds the release commands and the Hosting client.

## 1. Goal

The site has six pages and no server behaviour, so the container, the Cloud Run
service and the image registry were machinery it did not need. The release model
stays: a landing deploys staging, the release bot tags a commit whose staging
integration job is green, and `deploy.yml` promotes exactly the bytes staging
proved to prod. Nobody deploys by hand.

## 2. Decisions (the operator approved 2026-10-29)

| | Decision |
|---|---|
| Framework | Keep Next.js, switch to `output: "export"`; no standalone output, Dockerfile or API routes. |
| Version contract | `version.json` replaces `/api/version`; `GET /` replaces `/api/health`. |
| Release unit | Staging's exact files are promoted to prod. Nothing is rebuilt between them. |
| Front door | Firebase Hosting, chosen over a GCS bucket plus load balancer (section 3). |
| Credentials | Grants are scoped to a custom role whose permission list the operator approves. |
| Contact form | Out of scope; the page is unchanged. |
| Domain | Tabled. |

## 3. Why Firebase Hosting and not a bare bucket

- Cloud Storage applies its index-page and 404 settings only to requests that arrive through a custom domain (CNAME or A record). Through `storage.googleapis.com/<bucket>/` a visitor to `/about` gets a 404. Cloud Storage does not offer end-to-end HTTPS on a custom domain, and its documentation sends that case to a load balancer or to Firebase Hosting. Source: https://cloud.google.com/storage/docs/hosting-static-website
- A bucket served by URL carries the bucket name in the path, so staging and prod would need different asset base paths. Next.js fixes the base path at build time, which would force a separate build per environment and defeat promoting the same bytes.
- A global load balancer costs about $18 a month (an estimate from memory of the forwarding-rule charge; not re-read on 2026-10-29, check https://cloud.google.com/vpc/network-pricing before relying on it), and `manifests/abc.yaml` sets `budgetUsd: 5`. A managed HTTPS certificate also needs a domain, which is tabled.
- Firebase Hosting on the free Spark plan gives 10 GB of storage and 360 MB a day of transfer, and a project may hold several sites. It serves HTTPS on `*.web.app` with clean URLs from the root, keeps versions, and can attach a custom domain with a managed certificate later. Source: https://firebase.google.com/docs/hosting/usage-quotas-pricing
- Firebase stops creating a default Hosting site on 2026-10-15, so the sites are created explicitly. Source: a search summary of https://firebase.google.com/docs/hosting/default-site on 2026-10-29, not read in full; bead dv-t0e1 confirms it against the REST reference. Several sites per project: https://firebase.google.com/docs/hosting/multisites (read via search 2026-10-29).
- `versions:clone` takes a `sourceVersion` of the form `sites/SITE_ID/versions/VERSION_ID`, so a version can be cloned from one site into another. Cloning across sites creates a new release and a new version ID. Sources: https://firebase.google.com/docs/reference/hosting/rest/v1beta1/sites.versions/clone and https://firebase.google.com/docs/hosting/manage-hosting-resources.

## 4. Release flow

Landing on main (`staging.yml`): `off` -> `fresh` -> build (`npm ci`, `next build`, which emits `version.json` through a route handler) -> `release static publish --env staging` -> `release static verify` -> `integration` (`make integration` against the staging URL, `EXPECT_SHA` set). The release bot's rule is unchanged: newest commit with a green `integration` job.

Release tag (`deploy.yml`): build at the tag -> publish to staging -> verify -> `release static promote --digest <digest from the tag's staging publish>` -> verify prod -> `prod-integration`. The promote step enforces "prod gets the files staging proved" by comparing digests.

## 5. Open items that remain

1. **Contact form: launch blocker.** The page still says "submitted" and sends
   nothing (bv-1j8, deferred, needs the committee's real contact details). The
   site must not be announced, and a domain must not be pointed at it, until it
   is settled.
2. **Domain.** A custom domain on Firebase Hosting needs DNS records and
   ownership verification (dv-bnm0).
3. **Spark limits.** 360 MB a day is plenty for six pages; exceeding it falls
   back to Blaze billing only if the project is upgraded, and the patrol's
   budget alert stays at $5.
