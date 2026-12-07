# Adapted from Aevum Starter Kit, PQA Labs (MIT): build, test and Shanghai fork targets.
SHELL := /bin/bash
.DEFAULT_GOAL := check
AEVUM_RPC ?= https://rpc-test.qday.info
FORK_PORT ?= 8555

.PHONY: install build test test-fork check anvil fork dev

install:
	git submodule update --init --recursive
	pnpm install --frozen-lockfile

build:
	cd contracts && forge build --deny warnings
	node tools/check-shanghai.mjs contracts/out

test:
	cd contracts && forge test --no-match-path 'test/fork/*' -vv

test-fork:
	cd contracts && forge test --match-path 'test/fork/*' --fork-url "$(AEVUM_RPC)" -vv

check: build test test-fork
	pnpm typecheck
	pnpm build

anvil:
	anvil --hardfork shanghai

fork:
	anvil --fork-url "$(AEVUM_RPC)" --hardfork shanghai --chain-id 440050 --port $(FORK_PORT)

dev:
	pnpm dev
