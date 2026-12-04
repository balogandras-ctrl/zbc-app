#!/usr/bin/env bash
# Loads the schema into a scratch database on a plain local PostgreSQL and runs the smoke test.
# Usage: PGPASSWORD=... supabase/tests/run-local.sh [psql connection options]   (needs a role that may create databases and roles)
set -euo pipefail
cd "$(dirname "$0")/.."
export PGCLIENTENCODING=UTF8
psql "$@" -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists zbc_supa_test" -c "create database zbc_supa_test"
psql "$@" -q -v ON_ERROR_STOP=1 -d zbc_supa_test -f tests/local_stub.sql
# pgcrypto is stubbed by local_stub.sql, so the extension line is skipped here
grep -v "^create extension" migrations/20261204000001_zbc_schema.sql | psql "$@" -q -v ON_ERROR_STOP=1 -d zbc_supa_test
psql "$@" -q -v ON_ERROR_STOP=1 -d zbc_supa_test -f tests/smoke.sql
