-- Domain tables are SQL-owned until their features enter the Prisma client.
CREATE TABLE languages (code text PRIMARY KEY CHECK (code IN ('en','km')));
CREATE TABLE categories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name_en text NOT NULL UNIQUE, name_km text NOT NULL);
CREATE TABLE shops (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), published boolean NOT NULL DEFAULT false, location text, phone text);
CREATE TABLE shop_categories (shop_id uuid REFERENCES shops, category_id uuid REFERENCES categories, PRIMARY KEY(shop_id, category_id));
CREATE TABLE shop_translations (shop_id uuid REFERENCES shops, locale text REFERENCES languages, name text NOT NULL, description text NOT NULL, PRIMARY KEY(shop_id,locale));
CREATE TABLE shop_media (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), shop_id uuid NOT NULL REFERENCES shops, kind text NOT NULL CHECK(kind IN ('PHOTO','VIDEO')), url text NOT NULL);
CREATE TABLE packages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), shop_id uuid NOT NULL REFERENCES shops, active boolean NOT NULL DEFAULT false, advertised_usd numeric(12,2) NOT NULL CHECK(advertised_usd>=0), UNIQUE(id,shop_id));
CREATE TABLE package_translations (package_id uuid REFERENCES packages, locale text REFERENCES languages, name text NOT NULL, inclusions text NOT NULL, PRIMARY KEY(package_id,locale));
CREATE TABLE resources (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), shop_id uuid NOT NULL REFERENCES shops, name text NOT NULL, UNIQUE(id,shop_id));
CREATE TABLE package_resources (
  package_id uuid, resource_id uuid, shop_id uuid NOT NULL,
  PRIMARY KEY(package_id,resource_id),
  FOREIGN KEY(package_id,shop_id) REFERENCES packages(id,shop_id),
  FOREIGN KEY(resource_id,shop_id) REFERENCES resources(id,shop_id)
);
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wedding_id uuid NOT NULL REFERENCES weddings,
  name text NOT NULL, location text, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at)
);
CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES events,
  package_id uuid NOT NULL REFERENCES packages, resource_id uuid,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
  status text NOT NULL DEFAULT 'REQUESTED' CHECK(status IN ('REQUESTED','VERIFYING','OFFERED','CONFIRMED','CANCELLED','REJECTED','EXPIRED','COMPLETED')),
  agreed_usd numeric(12,2) CHECK(agreed_usd>=0), offer_expires_at timestamptz,
  FOREIGN KEY(package_id,resource_id) REFERENCES package_resources,
  CHECK(status NOT IN ('OFFERED','CONFIRMED','COMPLETED') OR (resource_id IS NOT NULL AND agreed_usd IS NOT NULL AND offer_expires_at IS NOT NULL)),
  UNIQUE(id,resource_id,starts_at,ends_at)
);
CREATE TABLE booking_history (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id uuid NOT NULL REFERENCES bookings, actor_id uuid REFERENCES users, from_status text, to_status text NOT NULL, changed_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE cancellation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid NOT NULL REFERENCES bookings, reason text NOT NULL,
  decision text CHECK(decision IN ('APPROVED','REJECTED')), decided_by uuid REFERENCES users,
  CHECK((decision IS NULL) = (decided_by IS NULL))
);
CREATE UNIQUE INDEX one_pending_cancellation ON cancellation_requests(booking_id) WHERE decision IS NULL;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE resource_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), resource_id uuid NOT NULL REFERENCES resources,
  booking_id uuid UNIQUE, block_reason text,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
  CHECK((booking_id IS NULL) <> (block_reason IS NULL)),
  FOREIGN KEY(booking_id,resource_id,starts_at,ends_at) REFERENCES bookings(id,resource_id,starts_at,ends_at),
  EXCLUDE USING gist (resource_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&)
);
CREATE TABLE budgets (wedding_id uuid PRIMARY KEY REFERENCES weddings, total_usd numeric(12,2) NOT NULL CHECK(total_usd>=0));
CREATE TABLE allocations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wedding_id uuid NOT NULL REFERENCES budgets, category text NOT NULL, amount_usd numeric(12,2) NOT NULL CHECK(amount_usd>=0), UNIQUE(wedding_id,category));
CREATE TABLE expenses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), allocation_id uuid NOT NULL REFERENCES allocations, note text NOT NULL, amount_usd numeric(12,2) NOT NULL CHECK(amount_usd>0), spent_on date NOT NULL);
CREATE TABLE tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wedding_id uuid NOT NULL REFERENCES weddings, title text NOT NULL, due_on date, completed_at timestamptz);
CREATE TABLE guests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wedding_id uuid NOT NULL REFERENCES weddings, name text NOT NULL, email text);
CREATE TABLE invitations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), guest_id uuid NOT NULL UNIQUE REFERENCES guests, token_digest text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, response text CHECK(response IN ('ATTENDING','DECLINED','MAYBE')), responded_at timestamptz, CHECK((response IS NULL)=(responded_at IS NULL)));
CREATE TABLE notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users, message_key text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz);
CREATE TABLE audit_logs (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES users, action text NOT NULL, entity_id uuid, occurred_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE password_reset_tokens (digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL);
