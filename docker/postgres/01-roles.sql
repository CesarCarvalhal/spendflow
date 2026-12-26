-- Migrations run as the owner; the API runs as the app role, which RLS always filters.
CREATE ROLE spendflow_owner LOGIN PASSWORD 'owner' CREATEDB NOBYPASSRLS;
CREATE ROLE spendflow_app LOGIN PASSWORD 'app' NOBYPASSRLS;
CREATE DATABASE spendflow OWNER spendflow_owner;
CREATE DATABASE spendflow_test OWNER spendflow_owner;
