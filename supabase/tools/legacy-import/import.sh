#!/usr/bin/env bash
# Step 2: loads the CSV files of export.sh into the Supabase database (the schema migrations must be applied first).
# Usage: supabase/tools/legacy-import/import.sh <Supabase database URL> <folder written by export.sh>
# The database URL is the direct "postgres" connection string from Supabase -> Project settings -> Database.
# Everything runs in one transaction: on any error nothing is imported.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$2"
PGCLIENTENCODING=UTF8 psql -q -v ON_ERROR_STOP=1 -f "$HERE/import.sql" -d "$1"
