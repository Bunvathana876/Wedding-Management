CREATE TYPE "Role" AS ENUM ('CUSTOMER', 'ADMIN', 'MANAGER');
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND length(email) BETWEEN 3 AND 254),
  password_hash text NOT NULL, role "Role" NOT NULL DEFAULT 'CUSTOMER', active boolean NOT NULL DEFAULT true
);
CREATE TABLE sessions (
  digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions(user_id);
CREATE TABLE weddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120)
);
CREATE INDEX weddings_owner_id_idx ON weddings(owner_id);
