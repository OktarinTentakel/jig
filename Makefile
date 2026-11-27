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

# Compose v2 ships as a Docker plugin, older setups only have the standalone binary
COMPOSE := $(shell \
	if docker compose version >/dev/null 2>&1; then echo 'docker compose'; else echo 'docker-compose'; fi \
)

# the container runs as the host user (see docker-compose.yml), so generated files belong to whoever called make,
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
	@printf '$(CYAN)$(BOLD)Ready:$(RESET) `make start` serves the demo, `make` lists every target.\n'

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

.PHONY: upgrade
upgrade: ## updates dependencies within their ranges and refreshes the lock file
	$(RUN_AS_HOST_USER) $(SERVICE) npm update

.PHONY: list-outdated
list-outdated: ## lists dependencies with newer versions available
	-$(RUN_AS_HOST_USER) $(SERVICE) npm outdated



###( DEVELOPMENT )######################################################################################################

.PHONY: start
start: $(DEPENDENCIES) ## serves the demo with live rebuilds (PORT=8443 if 443 is taken)
	$(COMPOSE) up

.PHONY: start-detached
start-detached: $(DEPENDENCIES) ## serves the demo in the background (see `make show-logs`, `make stop`)
	$(COMPOSE) up --detach

.PHONY: show-logs
show-logs: ## follows the output of the dev container, e.g. rebuild errors (ctrl+c leaves it running)
	$(COMPOSE) logs --follow

.PHONY: stop
stop: ## stops the dev container
	$(COMPOSE) stop

# keeps the container and its settings, so a changed docker-compose.yml or PORT needs `make stop` and a new start
.PHONY: restart
restart: $(DEPENDENCIES) ## restarts the dev container, e.g. after a dependency update (tasks.js restarts itself)
	$(COMPOSE) restart

.PHONY: build
build: $(DEPENDENCIES) ## compiles all demo stylesheets
	$(RUN_AS_HOST_USER) $(SERVICE) npm run build

.PHONY: build-docs
build-docs: $(DEPENDENCIES) ## renders the jsdoc references for all implementations
	$(RUN_AS_HOST_USER) $(SERVICE) npm run docs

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
