# scripts

## scripts/release

No file is left under `scripts/release/`: the copies of the devops
`scripts/release/` helpers (`lib.sh` and `mint_token.sh`) were removed.
`deploy.yml` and `staging.yml` call `release` from the runner image.

The site is static files on Hosting, so the container build, push, preview,
promote and health scripts and the two container workflows that ran them were
removed.
