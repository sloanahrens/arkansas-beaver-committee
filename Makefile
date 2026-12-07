.PHONY: install ci-install build start lint typecheck check test presubmit gate deploy-check check-registry-url integration integration-url-check integration-prod integration-prod-url-check smoke smoke-url-check

install:
	npm install

ci-install:
	npm ci

build:
	npm run build

start:
	npm start

lint:
	npm run lint

typecheck:
	npx tsc --noEmit

check: lint typecheck

test:
	npm test

presubmit: check

# Gas Town landing gate: no cloud access, no secrets.
gate: ci-install check build test

# The deploy program is its own Go module, deliberately outside the Node gate
# (deploy/go.mod's header says why), so its checks are asked for by name:
#
#     make deploy-check
#
# The recipe is that header's own command, and it is what a bead gated on
# `make deploy-check` is verified with by hand. It is not a prerequisite of
# `gate`, which must not need the Go toolchain, and no workflow runs it.
#
# The pinned gt.local/devops library is on no public proxy: the registry is the
# organisation's Forgejo, whose address is the params file's goModuleRegistryUrl
# key. Every go command below runs with that proxy and with the checksum
# database skipping gt.local, so an empty module cache still fetches the library.
PARAMS_FILE ?= deploy/params.json
REGISTRY_URL = $(shell sed -nE 's/.*"goModuleRegistryUrl"[[:space:]]*:[[:space:]]*"([^"]*)".*/\1/p' '$(PARAMS_FILE)' 2>/dev/null)
GOPROXY ?= $(REGISTRY_URL),https://proxy.golang.org,direct

deploy-check: check-registry-url
	cd deploy && GOPROXY='$(GOPROXY)' GOPRIVATE=gt.local GONOPROXY=none GONOSUMDB=gt.local go test ./... && GOPROXY='$(GOPROXY)' GOPRIVATE=gt.local GONOPROXY=none GONOSUMDB=gt.local go vet ./...
	cd deploy/k8s && GOPROXY='$(GOPROXY)' GOPRIVATE=gt.local GONOPROXY=none GONOSUMDB=gt.local go test ./... && GOPROXY='$(GOPROXY)' GOPRIVATE=gt.local GONOPROXY=none GONOSUMDB=gt.local go vet ./...

# Refuse a run whose params file names no registry URL and whose caller set no
# GOPROXY, before any go command runs: without a proxy for the pinned gt.local
# library the checks pass only where it is already cached. The message names
# the file and the key to set.
check-registry-url:
	@if [ -z '$(strip $(REGISTRY_URL))' ] && [ -z '$(filter environment command,$(origin GOPROXY))' ]; then \
		printf '%s\n' \
			'$(PARAMS_FILE) names no goModuleRegistryUrl, and GOPROXY is not set.' \
			'Set goModuleRegistryUrl in $(PARAMS_FILE), or pass GOPROXY=<registry URL>.' >&2; \
		exit 1; \
	fi

# The integration tier, against a deployment rather than in the gate:
#   make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]
# STAGING_URL is the deployment to test and EXPECT_SHA the commit it must
# report from /version.json. Both are handed to the test run here, by name, so
# what the tier reads is one list in one place. A run that names no
# STAGING_URL fails with a message saying so.
#
# ci-install is a prerequisite because the staging workflow is the one caller
# that arrives without node_modules: it checks the repository out on a runner
# and runs this target, where `make gate` installs for itself first. The URL
# check is the earlier prerequisite -- make builds prerequisites in the order
# they are listed -- so a mistyped command fails on that message in a second
# rather than after npm ci.
integration: integration-url-check ci-install
	STAGING_URL="$(STAGING_URL)" EXPECT_SHA="$(EXPECT_SHA)" npm run test:integration

# Refuse a run that names no deployment, before the install above runs. The
# message is the tier's own, byte for byte -- indentation included, which is
# why the first usage line sits further in than the second -- because the run
# otherwise reaches src/lib/integration-target.ts and is given the same one.
# It is written out here as well because this check runs before node_modules
# exists and so cannot import it; tests/makefile-targets.test.ts holds the two
# copies to each other.
integration-url-check:
	@if [ -z '$(strip $(STAGING_URL))' ]; then \
		printf '%s\n' \
			'STAGING_URL is not set, so there is no deployment to test.' \
			'Set it to the URL the deploy just published, for example:' \
			'    make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]' \
			'  STAGING_URL=https://... npm run test:integration' >&2; \
		exit 1; \
	fi

# The smoke tier, against a running service rather than a deployment of a known
# commit:
#
#     make smoke PROD_URL=https://...
#
# PROD_URL is the service to check. It is named the way the deploy system's
# smoke contract names it -- for the environment the URL points at, as
# STAGING_URL above names the deployment the integration tier tests -- because
# the hourly prod check is handed exactly that name and runs this target with
# it: `make smoke PROD_URL="$GT_PROD_URL"`. A target reading a bare URL is
# handed an empty one there and fails its check every hour. What it does is one
# read-only pass -- GET the health path and every public page, and fail, with
# the reason on stdout, on any answer that is not 2xx or 3xx. No credential,
# nothing written, and a service that is up answers all eight paths in seconds.
#
# ci-install is a prerequisite for the reason it is on integration above: the
# caller that arrives without node_modules is the one that runs this target
# from a fresh checkout.
smoke: smoke-url-check ci-install
	PROD_URL="$(PROD_URL)" npm run test:smoke

# Refuse a run that names no service, before the install above runs. The
# message is the tier's own, byte for byte -- indentation included, which is
# why the first usage line sits further in than the second, exactly as the
# check above has it -- because this check runs before node_modules exists and
# so cannot import it. It is written out here as well for that reason, and
# tests/makefile-targets.test.ts holds the two copies to each other.
smoke-url-check:
	@if [ -z '$(strip $(PROD_URL))' ]; then \
		printf '%s\n' \
			'PROD_URL is not set, so there is no service to smoke.' \
			'Set it to the URL of the service to check, for example:' \
			'    make smoke PROD_URL=https://...' \
			'  PROD_URL=https://... npm run test:smoke' >&2; \
		exit 1; \
	fi

# The prod check the release workflow runs after a release:
#
#     make integration-prod PROD_URL=https://... [EXPECT_SHA=<commit>]
#
# It is the integration tier's read-only pass against prod. The tier reads
# STAGING_URL, so PROD_URL -- the name the deploy system's release workflow
# hands the URL, as the smoke tier's contract names it -- is passed to it as
# that variable here. EXPECT_SHA goes through unchanged.
#
# ci-install is a prerequisite for the reason it is on integration and smoke:
# the caller that arrives without node_modules is the one that runs this target
# from a fresh checkout.
integration-prod: integration-prod-url-check ci-install
	STAGING_URL="$(PROD_URL)" EXPECT_SHA="$(EXPECT_SHA)" npm run test:integration

# Refuse a run that names no deployment, before the install above runs. The
# message names PROD_URL, the variable this target's caller sets, rather than
# the STAGING_URL the tier reads, because a red release job's reader has the
# workflow's command in front of them and not this file. The check runs before
# node_modules exists and so cannot ask the tier for a message.
integration-prod-url-check:
	@if [ -z '$(strip $(PROD_URL))' ]; then \
		printf '%s\n' \
			'PROD_URL is not set, so there is no deployment to test.' \
			'Set it to the URL the release published, for example:' \
			'    make integration-prod PROD_URL=https://... [EXPECT_SHA=<commit>]' \
			'  PROD_URL=https://... EXPECT_SHA=<commit> npm run test:integration' >&2; \
		exit 1; \
	fi
