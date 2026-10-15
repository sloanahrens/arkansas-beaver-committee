.PHONY: install ci-install build start lint typecheck check test presubmit gate deploy-check integration integration-url-check smoke smoke-url-check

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
deploy-check:
	cd deploy && go test ./... && go vet ./...

# The integration tier, against a deployment rather than in the gate:
#   make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]
# STAGING_URL is the deployment to test and EXPECT_SHA the commit it must
# report from /api/version. Both are handed to the test run here, by name, so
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
#     make smoke URL=https://...
#
# URL is the service to check, in the same style as STAGING_URL above and for
# the same reason: what the run is pointed at arrives by name, from the caller.
# What it does is one read-only pass -- GET the health path and every public
# page, and fail, with the reason on stdout, on any answer that is not 2xx or
# 3xx. No credential, nothing written, and a service that is up answers all
# eight paths in seconds.
#
# ci-install is a prerequisite for the reason it is on integration above: the
# caller that arrives without node_modules is the one that runs this target
# from a fresh checkout.
smoke: smoke-url-check ci-install
	URL="$(URL)" npm run test:smoke

# Refuse a run that names no service, before the install above runs. The
# message is the tier's own, byte for byte -- indentation included, which is
# why the first usage line sits further in than the second, exactly as the
# check above has it -- because this check runs before node_modules exists and
# so cannot import it. It is written out here as well for that reason, and
# tests/makefile-targets.test.ts holds the two copies to each other.
smoke-url-check:
	@if [ -z '$(strip $(URL))' ]; then \
		printf '%s\n' \
			'URL is not set, so there is no service to smoke.' \
			'Set it to the URL of the service to check, for example:' \
			'    make smoke URL=https://...' \
			'  URL=https://... npm run test:smoke' >&2; \
		exit 1; \
	fi
