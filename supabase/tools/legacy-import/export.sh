#!/usr/bin/env bash
# Step 1 of the data migration: copies the tables of the OLD ZBC database (the Fastify API's PostgreSQL) into CSV files.
# Usage: supabase/tools/legacy-import/export.sh <old database URL> <output folder>
# The output holds personal data and password hashes: keep the folder OUTSIDE this repository and delete it afterwards.
set -euo pipefail
SRC="$1"; OUT="$2"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"; cd "$OUT"
PGCLIENTENCODING=UTF8 psql -q -v ON_ERROR_STOP=1 -f "$HERE/export.sql" -d "$SRC"
wc -l ./*.csv
