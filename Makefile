#
# ~MAKEFILE~
#
# Every routine action is one target, everything runs in the Docker container,
# so the host only needs Docker and Make. `make` alone lists all targets.
#



###( HELP )#############################################################################################################

# lists every target with a `## description`, grouped by the section header above it
.PHONY: help
help: ## shows this help
	@printf '\n%s   _  _      %s\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@printf '%s  (_)(_) __ _ %s\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@printf '%s  | || |/ _` |%s  a grid with a jig\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@printf '%s _/ ||_|\\__, |%s\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@printf '%s|__/    |___/ %s\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@awk 'BEGIN {FS = ":.*## "} \
		/^###\( .* \)/ {section = $$0; gsub(/^###\( | \)#*$$/, "", section); next} \
		/^[a-zA-Z_-]+:.*## / { \
			if( section != "" ){ printf "\n$(YELLOW)$(BOLD)%s$(RESET)\n", section; section = "" } \
			printf "  $(CYAN)make %-16s$(RESET)%s\n", $$1, $$2 \
		}' $(MAKEFILE_LIST)
	@printf '\n$(DIM)Starting, building, documenting and testing install missing dependencies on their own.$(RESET)\n\n'



###( VARIABLES )########################################################################################################

.DEFAULT_GOAL := help
SHELL := /bin/sh

SERVICE := dev

# Compose v2 ships as a Docker plugin, older setups only have the standalone binary, which does not find compose.yml
# on its own
COMPOSE := $(shell \
	if docker compose version >/dev/null 2>&1; then echo 'docker compose'; else echo 'docker-compose --file compose.yml'; fi \
)

# the container runs as the host user (see compose.yml), so generated files belong to whoever called make,
# which matters on Linux hosts; HOME points somewhere writable, since that user has no home in the container
export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)
RUN := $(COMPOSE) run --rm
RUN_AS_HOST_USER := $(RUN) -u "$(HOST_UID):$(HOST_GID)" -e HOME=/tmp

# npm's own record of the installed tree, the marker for "dependencies installed" (see HELPERS)
DEPENDENCIES := node_modules/.package-lock.json

# colours only where the terminal supports them
BOLD := $(shell tput bold 2>/dev/null)
DIM := $(shell tput dim 2>/dev/null)
CYAN := $(shell tput setaf 6 2>/dev/null)
YELLOW := $(shell tput setaf 3 2>/dev/null)
RESET := $(shell tput sgr0 2>/dev/null)



###( ENVIRONMENT )######################################################################################################

# one step after the other through $(MAKE), so the order also holds under `make -j`
.PHONY: setup
setup: ## prepares a dev environment from scratch: image, dependencies, test run
	@$(MAKE) --no-print-directory check-host-tools
	$(MAKE) --no-print-directory enable-hooks
	$(MAKE) --no-print-directory create
	$(MAKE) --no-print-directory install
	$(MAKE) --no-print-directory run-tests
	@if head -c 9 HANDOFF.md 2>/dev/null | grep -q 'GITCRYPT'; then \
		printf '$(YELLOW)HANDOFF.md is locked, unlock it with git-crypt (see "Handoff" in AGENTS.md)$(RESET)\n'; \
	fi
	@printf '$(CYAN)$(BOLD)Ready:$(RESET) `make start` serves the site, `make` lists every target.\n'

.PHONY: teardown
teardown: ## removes the dev environment: container, image and node_modules (make setup restores it)
	$(COMPOSE) down --rmi local --remove-orphans
	rm -rf node_modules

.PHONY: create
create: ## rebuilds the Docker image from scratch
	$(COMPOSE) build --pull --no-cache

.PHONY: install
install: ## installs dependencies exactly as the lock file says
	$(RUN_AS_HOST_USER) $(SERVICE) npm ci
	@touch $(DEPENDENCIES)

# skips releases younger than two days, so a broken or hijacked release has time to be caught and pulled before it
# lands here; applies to transitive packages too
.PHONY: upgrade
upgrade: ## updates dependencies within their ranges to releases at least 48 hours old, refreshes the lock file
	$(RUN_AS_HOST_USER) $(SERVICE) npm update --min-release-age=2

.PHONY: list-outdated
list-outdated: ## lists dependencies with newer versions available
	-$(RUN_AS_HOST_USER) $(SERVICE) npm outdated



###( DEVELOPMENT )######################################################################################################

.PHONY: start
start: $(DEPENDENCIES) ## serves the site with live rebuilds (PORT=8443 if 443 is taken)
	$(COMPOSE) up

.PHONY: start-detached
start-detached: $(DEPENDENCIES) ## serves the site in the background (see `make show-logs`, `make stop`)
	$(COMPOSE) up --detach

.PHONY: show-logs
show-logs: ## follows the output of the dev container, e.g. rebuild errors (ctrl+c leaves it running)
	$(COMPOSE) logs --follow

.PHONY: stop
stop: ## stops the dev container
	$(COMPOSE) stop

# keeps the container and its settings, so a changed compose.yml or PORT needs `make stop` and a new start
.PHONY: restart
restart: $(DEPENDENCIES) ## restarts the dev container, e.g. after a dependency update (tasks.js restarts itself)
	$(COMPOSE) restart

.PHONY: build
build: $(DEPENDENCIES) ## compiles the site's stylesheets and renders its pages (intro, examples, reference)
	$(RUN_AS_HOST_USER) $(SERVICE) npm run --silent build

.PHONY: build-docs
build-docs: $(DEPENDENCIES) ## renders the jsdoc references for all implementations
	$(RUN_AS_HOST_USER) $(SERVICE) npm run --silent docs

.PHONY: run-tests
run-tests: $(DEPENDENCIES) ## runs the test suite against all implementations
	$(RUN_AS_HOST_USER) $(SERVICE) npm test

.PHONY: compile
compile: build build-docs run-tests ## builds, documents and tests in one go, before every release



###( SHELLS )###########################################################################################################

.PHONY: open-shell
open-shell: ## opens a shell in a fresh container
	$(RUN) $(SERVICE) bash

.PHONY: attach-shell
attach-shell: ## opens a shell in the running dev container (see `make start`)
	$(COMPOSE) exec $(SERVICE) bash



###( REPOSITORY )#######################################################################################################

# git never activates hooks from a clone on its own; these keep HANDOFF.md from being committed or pushed unencrypted
.PHONY: enable-hooks
enable-hooks: ## activates the repository's git hooks in .githooks (part of make setup)
	git config core.hooksPath .githooks

.PHONY: check-handoff
check-handoff: ## verifies HANDOFF.md is encrypted, staged and in every commit of the current branch
	@git cat-file -e :HANDOFF.md 2>/dev/null \
		|| { printf '$(YELLOW)$(BOLD)HANDOFF.md is not in the index (deleted or unstaged)$(RESET)\n'; exit 1; }
	@.githooks/check-handoff-encryption --staged
	@.githooks/check-handoff-encryption HEAD
	@printf '$(CYAN)HANDOFF.md is encrypted, staged and in every commit of the current branch$(RESET)\n'



###( RELEASE )##########################################################################################################

# releases are tagged on the branch GitHub Pages serves the site from
RELEASE_BRANCH = master
# read on the host, where git runs; check-release confirms it against the lock file in the container
VERSION = $(shell sed -n 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' package.json | head -n 1)
RELEASE_TAG = v$(VERSION)
# no apostrophes: the prompt goes into single quotes in the shell
RELEASE_NOTES_PROMPT = Write short GitHub release notes for jig $(RELEASE_TAG), a mixin library for classic column \
	grids on native CSS grid in SCSS and Stylus, from the commit messages on stdin. Start with one sentence on what \
	the release is about, then at most eight bullets on the changes that matter to users, breaking changes first and \
	marked as breaking, without implementation details. Markdown, no heading, output only the notes.

# the new version comes from the command line; package.json and the readme get it in the container, the lock file
# follows without touching package.json, and the builds regenerate what shows it (intro, references)
.PHONY: set-version
set-version: $(DEPENDENCIES) ## sets a new version (VERSION=…) and regenerates everything showing it
	@[ "$(origin VERSION)" = 'command line' ] \
		|| { printf '$(YELLOW)$(BOLD)name the new version: make set-version VERSION=2.0.0-beta4$(RESET)\n'; exit 1; }
	@$(RUN_AS_HOST_USER) $(SERVICE) npm run --silent set-version -- --to="$(VERSION)"
	@$(RUN_AS_HOST_USER) $(SERVICE) npm install --package-lock-only --silent
	@$(MAKE) --no-print-directory build build-docs
	@printf '\n$(CYAN)$(BOLD)Version $(VERSION) set.$(RESET) Commit it, then make release on $(RELEASE_BRANCH).\n\n'

# checks everything first, so a failed check leaves no tag behind; pushing and the GitHub release stay manual, since
# creating the release runs the publish workflow
.PHONY: release
release: ## checks the version, compiles, tags the release and proposes its notes
	@$(MAKE) --no-print-directory check-release-state
	@$(MAKE) --no-print-directory compile
	@$(MAKE) --no-print-directory check-committed-output
	git tag -a "$(RELEASE_TAG)" -m "$(RELEASE_TAG)"
	@$(MAKE) --no-print-directory propose-release-notes
	@printf '\n$(CYAN)$(BOLD)Tagged $(RELEASE_TAG).$(RESET) Push it with %s, then create a GitHub release for %s %s\n\n' \
		'`git push origin $(RELEASE_BRANCH) $(RELEASE_TAG)`' '$(RELEASE_TAG)' \
		'with the notes above: that runs the publish workflow.'

# on the release branch, nothing uncommitted, every tag of origin known, and the version consistent and new
.PHONY: check-release-state
check-release-state: $(DEPENDENCIES)
	@branch="$$(git rev-parse --abbrev-ref HEAD)"; [ "$$branch" = "$(RELEASE_BRANCH)" ] \
		|| { printf '$(YELLOW)$(BOLD)releases are made on $(RELEASE_BRANCH), this is %s$(RESET)\n' "$$branch"; exit 1; }
	@[ -z "$$(git status --porcelain)" ] \
		|| { printf '$(YELLOW)$(BOLD)commit or stash first, the working tree is not clean$(RESET)\n'; exit 1; }
	@git fetch --quiet --tags origin \
		|| { printf '$(YELLOW)$(BOLD)cannot fetch the tags of origin, which the version check needs$(RESET)\n'; exit 1; }
	@$(RUN_AS_HOST_USER) $(SERVICE) npm run --silent check-release -- --tags="$$(git tag --list | tr '\n' ' ')"

# make compile writes generated files (site, CSS, references), which a release needs committed as they are
.PHONY: check-committed-output
check-committed-output:
	@[ -z "$$(git status --porcelain)" ] \
		|| { printf '$(YELLOW)$(BOLD)make compile changed files: commit them, then make release again$(RESET)\n'; \
			git status --short; exit 1; }

# the commit messages since the previous tag, summarised by the Claude CLI where it is installed, else as they are
.PHONY: propose-release-notes
propose-release-notes:
	@previous="$$(git describe --tags --abbrev=0 '$(RELEASE_TAG)^' 2>/dev/null)"; \
		range="$${previous:+$$previous..}$(RELEASE_TAG)"; \
		printf '\n$(CYAN)$(BOLD)Release notes for $(RELEASE_TAG)$(RESET) $(DIM)(%s)$(RESET)\n\n' "$$range"; \
		if command -v claude >/dev/null 2>&1; then \
			git log --no-merges --format='%B' "$$range" | claude -p '$(RELEASE_NOTES_PROMPT)' \
				|| git log --no-merges --format='%B' "$$range"; \
		else \
			printf '$(DIM)no Claude CLI installed, so the commit messages as they are:$(RESET)\n\n'; \
			git log --no-merges --format='%B' "$$range"; \
		fi



###( HELPERS )##########################################################################################################

# fails early with a hint, instead of a less helpful error from deep inside a Docker build
.PHONY: check-host-tools
check-host-tools:
	@command -v docker >/dev/null 2>&1 \
		|| { echo 'Docker is missing, install Docker Desktop or Docker Engine first'; exit 1; }
	@docker info >/dev/null 2>&1 || { echo 'Docker is installed but not running, start it first'; exit 1; }
	@$(COMPOSE) version >/dev/null 2>&1 || { echo 'Docker Compose is missing, install the Compose plugin first'; exit 1; }

# Marks the dependencies as installed. Targets that need them depend on this file, so Make installs first whenever
# the file is missing or older than package.json or package-lock.json, and skips the install otherwise.
# npm writes the file only when it installs something, so the recipe touches it as well: otherwise a package.json
# change without a dependency change would leave it older for good, and every later run would install again.
$(DEPENDENCIES): package.json package-lock.json
	$(RUN_AS_HOST_USER) $(SERVICE) npm install
	@touch $@
