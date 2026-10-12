.PHONY: install ci-install build start lint typecheck check test presubmit gate deploy-check integration integration-url-check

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
