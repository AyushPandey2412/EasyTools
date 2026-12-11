-- =============================================================================
-- Easy Tools Database Schema
-- Run this file against your PostgreSQL database using psql:
--   psql -U postgres -d easy_tools -f backend/sql/schema.sql
-- Creates chat state and binary media storage. Safe to run more than once.
-- =============================================================================
CREATE TABLE IF NOT EXISTS chat_state (
  id integer PRIMARY KEY CHECK (id = 1),
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_media (
  id uuid PRIMARY KEY,
  filename text NOT NULL,
  mime_type text NOT NULL,
  content bytea NOT NULL,
  size_bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_media_created_at_idx ON chat_media (created_at);
