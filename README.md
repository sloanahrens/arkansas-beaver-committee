# Arkansas Beaver Committee

The public website of the Arkansas Beaver Committee, which promotes beaver
conservation and helps Arkansas landowners coexist with beavers. It is a static
Next.js site: `npm run build` writes the pages to `out/` for Firebase Hosting.
How the parts fit together is in [docs/architecture.md](docs/architecture.md).

## Part of Gas Town

This repository is one part of Gas Town, a workspace where agents do the work.

- [the whole system](https://github.com/sloanahrens/gastown/blob/main/docs/overview.md): start here.
- [gastown](https://github.com/sloanahrens/gastown): the orchestrator that runs the work and lands it.
- devops (private), no link: the deploy system this site is released through.

## Running it

```bash
npm install
npm run dev
```

The development server answers at [http://localhost:3000](http://localhost:3000).

## Checking and building it

```bash
make check   # lint and typecheck
make test    # unit tests
make build   # static export to out/
```

The same checks are available as `npm run lint` and `npm test`, and the build as
`npm run build`. `make gate` runs all of them (install, lint, typecheck, build,
test) with no network access, and is the gate the landing runs.

## Checking a deployment

`make gate` is Node-only and runs with no network. Two tiers check a running
site instead. Both install their dependencies themselves (`npm ci`), because the
workflows that call them check the repository out with nothing installed, and
both refuse a run with no URL before that install, so a mistyped command fails
in a second.

```bash
make integration STAGING_URL=https://... EXPECT_SHA=<commit>
make smoke PROD_URL=https://...
```

| Variable | Meaning |
| --- | --- |
| `STAGING_URL` | The deployed site `make integration` checks. Required. `http` as well as `https`, so it can point at a local server. |
| `EXPECT_SHA` | The commit the deployment must report from `/version.json`. Optional; a short sha or the full object name both match. |
| `PROD_URL` | The site `make smoke` checks. Required, and named for the environment because the deploy system's smoke contract gives it that name: the hourly prod check runs `make smoke PROD_URL="$GT_PROD_URL"`. |

`make integration` asks "is this the commit the deploy built?": `/version.json`
answers 200 (and reports the expected commit when one is named), every public
page answers 2xx, `/` carries the home heading and the site title, and
`/contact` carries its heading. `make smoke` asks "is the site still serving?":
`/version.json` and every public page answer 2xx or 3xx, and the first request
gets a second attempt so a cold start is not a failure. Every request is a
read-only GET with a timeout. `npm run test:integration` and `npm run
test:smoke` run the same projects directly, and `docs/architecture.md`, "Test
tiers", says where each is defined and tested.

## Deployment

Deployment is done only through the devops system (see the `devops` rig's
`docs/design.md`); agents never deploy. There is no credential in this
repository. It carries the parts the deploy runner reads: `firebase.json`, the
workflows in `.forgejo/workflows/`, the two release helpers in `scripts/release/`
(`scripts/README.md`) and `deploy/`, the Pulumi program that creates the two
Hosting sites. `docs/architecture.md`, "Workflows", says what each workflow does.

The Pulumi program is a Go module of its own, outside the Node gate, so
`make deploy-check` (its `go test` and `go vet`, no credentials) is run by hand.
