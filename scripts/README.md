# scripts

## scripts/release

`scripts/release/` is not written here. It is a verbatim copy of the devops
repository's `scripts/release/` at commit
`aa96066286ec8c41ac8cf0ebfbe8005ec8a49456`. The deploy system has no runner that
clones the devops repository (its `docs/design.md`, section 5), so each app
repository carries the release scripts it runs, and the copy and the
`gt.local/devops` library the app compiles against are one revision. The pin is
per repository: this one moved to `aa96066` from the
`732cc7712ae1cf102dbc6b5ea51d45cc76c5c29d` that `fractals-nextjs` carried when
this copy was taken, which is an ancestor of it.

Nothing in the copy is edited, so every file matches the source byte for byte
and keeps the source's file mode — every script is `100755`, and so is every
fake the source ships executable. Its `README.md` and script comments cite the
devops repository's own paths (`docs/design.md`, `workflows/README.md`,
`manifests/`, `cmd/patrol`); they describe the system the scripts are part of,
not files that were meant to exist in this repository. Re-copy and re-check
together when the pin moves:

```sh
git clone http://forgejo:3000/sloan/devops.git /tmp/devops-src
git -C /tmp/devops-src checkout aa96066286ec8c41ac8cf0ebfbe8005ec8a49456
diff -r scripts/release /tmp/devops-src/scripts/release
```

### What a release supplies

The scripts are generic. Every one of them reads its app, environment, project
and region from `GT_*` variables or flags, never from a bare `APP` or `PROJECT`
in the environment (`lib.sh`, `release_target`), so a stray variable in a
runner cannot change what a release deploys. This site's values are `abc` (the
app, `deploy/Pulumi.yaml`) and `gt-abc-m4xq` (the GCP project); the workflow
that runs a release supplies them.

The fixture names inside the vendored suite (`fractals-nextjs`,
`gt-fractals-m4xq`) are the devops suite's own. They exercise the scripts'
handling of a name, and are never used against this site.

The Pulumi steps read the stack files from `GT_STACK_DIR`, so a release run
sets `GT_STACK_DIR=deploy`. A stack file must carry the `secretsprovider` line
`init_stack.sh` writes when it creates the stack; until that one-time,
per-environment run has happened and its `settings-begin`/`settings-end` block
is committed, `preview.sh`, `up.sh` and `promote.sh` refuse the stack, which is
what they are for.

### Why `make gate` does not run it

The gate is Node-only (`ci-install check build test`). The devops repository
keeps the same separation for the same reason: bats is a test-only tool that is
not installed on every machine, so its `make scripts-test` — shellcheck and the
bats suite — is a target of its own, and the suite also runs under `go test
./...` whenever bats is on `PATH`.

That second path is why `release_test.go` is in the copy. It is the devops Go
module's `release` package: it imports `gt.local/devops/...` and loads that
repository's manifest, so it compiles inside the devops module and nowhere
else. In this repository it is inert — there is no `go.mod` above
`scripts/release/` — and `make gate` is unaffected by it either way.

No credential is in the copy. The base key is read at release time from a path
in the environment and never from the repository; the ADC file `lib.sh` builds
is mode 600 inside a private `mktemp` directory and removed on exit
(`adc_credentials`); the tokens and keys in the tests are tripwire markers and
random strings. The suite runs with no network and a fake cloud.
