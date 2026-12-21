-- The director, "Giám đốc" (FR-A09, ADR 0019). On its own: Postgres cannot use a
-- new enum value in the transaction that adds it.
alter type public.user_role add value if not exists 'director';
