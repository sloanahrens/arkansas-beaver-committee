# scripts

## scripts/release

Two files remain in `scripts/release/`: `mint_token.sh` and `lib.sh`. They are
verbatim copies of the devops repository's `scripts/release/` files at tag
`v0.1.7`, kept byte for byte with the source's file mode. That is the version
`deploy/go.mod` requires, so a pin bump there refreshes both the scripts and
this note. `deploy.yml` and `staging.yml` call `mint_token.sh`, which sources
`lib.sh`.

The site is static files on Hosting, so the container build, push, preview,
promote and health scripts and the two container workflows that ran them were
removed.

Both scripts read the app, environment, project and region from `GT_*` variables
or flags, never from a bare `APP` or `PROJECT` in the environment, so a stray
variable in a runner cannot change what a release deploys. No credential is in
either file: the base key is read at release time from a path in the environment.
