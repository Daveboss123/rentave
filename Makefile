# Adapted from Aevum Starter Kit, PQA Labs (MIT): build, test and Shanghai fork targets.
SHELL := /bin/bash
.DEFAULT_GOAL := check
AEVUM_RPC ?= https://rpc-test.qday.info
FORK_PORT ?= 8555

.PHONY: install build test test-fork check anvil fork deploy-aevum dev

install:
	git submodule update --init --recursive
	pnpm install --frozen-lockfile

build:
	cd contracts && forge build --deny warnings
	node tools/check-shanghai.mjs contracts/out
	node tools/export-abis.mjs --check

test:
	cd contracts && forge test --no-match-path 'test/fork/*' -vv

test-fork:
	cd contracts && forge test --match-path 'test/fork/*' --fork-url "$(AEVUM_RPC)" -vv

check: build test test-fork
	pnpm --filter web test
	pnpm typecheck
	pnpm build

anvil:
	anvil --hardfork shanghai

fork:
	anvil --fork-url "$(AEVUM_RPC)" --hardfork shanghai --chain-id 440050 --port $(FORK_PORT)

deploy-aevum:
	@test -n "$(ACCOUNT)" || { echo 'Set ACCOUNT to a Foundry encrypted keystore name.'; exit 1; }
	@test "$$(cast chain-id --rpc-url "$(AEVUM_RPC)")" = 44005 || { echo 'Aevum Testnet chain ID 44005 required.'; exit 1; }
	cd contracts && forge script script/Deploy.s.sol:Deploy --rpc-url "$(AEVUM_RPC)" --legacy --broadcast --account "$(ACCOUNT)"

dev:
	pnpm dev
