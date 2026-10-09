.PHONY: install ci-install build start lint typecheck check test presubmit gate integration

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

# The integration tier, against a deployment rather than in the gate:
#   make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]
# STAGING_URL is the deployment to test and EXPECT_SHA the commit it must
# report from /api/version. Both are handed to the test run here, by name, so
# what the tier reads is one list in one place. A run that names no
# STAGING_URL fails with a message saying so.
integration:
	STAGING_URL="$(STAGING_URL)" EXPECT_SHA="$(EXPECT_SHA)" npm run test:integration
