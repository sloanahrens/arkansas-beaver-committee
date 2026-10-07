.PHONY: install ci-install build start lint typecheck check test presubmit gate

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

# Placeholder until the first test bead lands; it must exit 0.
test:
	@echo "no tests yet"

presubmit: check

# Gas Town landing gate: no cloud access, no secrets.
gate: ci-install check build test
