#
# ~JIG MAKEFILE~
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

SERVICE := jig

# Compose v2 ships as a Docker plugin, older setups only have the standalone binary
COMPOSE := $(shell \
	if docker compose version >/dev/null 2>&1; then echo 'docker compose'; else echo 'docker-compose'; fi \
)

# build-type runs use the host user, so generated files belong to whoever called make (matters on Linux hosts);
# HOME points somewhere writable, since that user has no home in the container
RUN := $(COMPOSE) run --rm
RUN_AS_HOST_USER := $(RUN) -u "$$(id -u):$$(id -g)" -e HOME=/tmp

# colours only where the terminal supports them
BOLD := $(shell tput bold 2>/dev/null)
DIM := $(shell tput dim 2>/dev/null)
CYAN := $(shell tput setaf 6 2>/dev/null)
YELLOW := $(shell tput setaf 3 2>/dev/null)
RESET := $(shell tput sgr0 2>/dev/null)



###( ENVIRONMENT )######################################################################################################

.PHONY: create
create: ## rebuilds the Docker image from scratch
	$(COMPOSE) build --pull --no-cache

.PHONY: install
install: ## installs dependencies from the lock file
	$(RUN_AS_HOST_USER) $(SERVICE) yarn install --frozen-lockfile

.PHONY: upgrade
upgrade: ## updates dependencies within their ranges and refreshes the lock file
	$(RUN_AS_HOST_USER) $(SERVICE) yarn upgrade

.PHONY: list-outdated
list-outdated: ## lists dependencies with newer versions available
	-$(RUN_AS_HOST_USER) $(SERVICE) yarn outdated

.PHONY: clean
clean: ## removes the container, the image and node_modules
	$(COMPOSE) down --rmi local --remove-orphans
	rm -rf node_modules



###( DEVELOPMENT )######################################################################################################

.PHONY: start
start: node_modules/.yarn-integrity ## serves the demo with live rebuilds (PORT=8443 if 443 is taken)
	$(COMPOSE) up

.PHONY: stop
stop: ## stops the dev container
	$(COMPOSE) down

.PHONY: build
build: node_modules/.yarn-integrity ## compiles all demo stylesheets
	$(RUN_AS_HOST_USER) $(SERVICE) yarn run build

.PHONY: build-docs
build-docs: node_modules/.yarn-integrity ## renders the jsdoc references for all implementations
	$(RUN_AS_HOST_USER) $(SERVICE) yarn run docs

.PHONY: run-tests
run-tests: node_modules/.yarn-integrity ## runs the test suite against all implementations
	$(RUN_AS_HOST_USER) $(SERVICE) yarn run test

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

.PHONY: check-handoff
check-handoff: ## verifies HANDOFF.md is encrypted in the repository (needs git-crypt on the host)
	@command -v git-crypt >/dev/null 2>&1 || { echo 'git-crypt is missing, see "Handoff" in AGENTS.md'; exit 1; }
	@git-crypt status HANDOFF.md
	@if git cat-file -e HEAD:HANDOFF.md 2>/dev/null; then \
		if git show HEAD:HANDOFF.md | head -c 9 | grep -q 'GITCRYPT'; then \
			printf '$(CYAN)HANDOFF.md is encrypted in HEAD$(RESET)\n'; \
		else \
			printf '$(YELLOW)$(BOLD)HANDOFF.md is NOT encrypted in HEAD$(RESET)\n'; exit 1; \
		fi; \
	fi



###( HELPERS )##########################################################################################################

# yarn touches this file on every install, so it is older than package.json or yarn.lock exactly when those changed
node_modules/.yarn-integrity: package.json yarn.lock
	$(RUN_AS_HOST_USER) $(SERVICE) yarn install
