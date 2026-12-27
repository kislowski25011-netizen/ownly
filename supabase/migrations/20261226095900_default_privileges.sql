-- Nothing in "public" can be reached through the API unless a migration grants it.
-- A hosted project hands every new table, function and sequence to the API roles by default, a local one does not
-- (auto_expose_new_tables = false in config.jsonc). This makes both behave the same, so a forgotten grant is an
-- error message and never an open table.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
-- Postgres lets everyone run a new function. That default is global, so it cannot be taken back for one schema only.
alter default privileges for role postgres revoke execute on functions from public;
