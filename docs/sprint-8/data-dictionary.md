# Data dictionary · វចនានុក្រមទិន្នន័យ

PostgreSQL 17 · 17 December 2026 · migrations 001–008 · 27 application tables · 153 columns · 37 foreign keys. This snapshot was read from the running local database catalog. It contains schema metadata only. The Prisma migration ledger is excluded. Table and column names were compared with the checked-in Prisma schema.

ទិន្នន័យនេះបានមកពីរចនាសម្ព័ន្ធ PostgreSQL មូលដ្ឋាន។ មានតារាងកម្មវិធី ២៧ វាល ១៥៣ និងសោបរទេស ៣៧។ មិនមានកំណត់ត្រាអ្នកប្រើប្រាស់ ឬតារាងប្រវត្តិ Prisma ទេ។ បានផ្ទៀងផ្ទាត់ឈ្មោះតារាង និងវាលជាមួយ Prisma។

SQL definitions below cover column defaults, nullability, constraints, partial indexes and application trigger names. See [schema review](../database.md) and the SQL migrations for expression indexes, trigger bodies and server-side rules. A dash means no declared column default. A field may still be required by a workflow even when the database permits null.

និយមន័យខាងក្រោមបង្ហាញតម្លៃដើម ការអនុញ្ញាតតម្លៃទទេ លក្ខខណ្ឌ សន្ទស្សន៍មានលក្ខខណ្ឌ និងឈ្មោះទ្រីហ្គ័រ។ សញ្ញា — មានន័យថាគ្មានតម្លៃដើម។ វាលដែលអាចទទេក្នុងមូលដ្ឋានទិន្នន័យអាចជាវាលចាំបាច់ក្នុងដំណើរការមួយ។

**Historical data review · ការពិនិត្យទិន្នន័យចាស់**

Five length checks are marked `NOT VALID`. They apply to new and changed rows. Earlier allocation categories, cancellation reasons, expense notes, guest names and task titles require review before full validation. The presence of a constraint in this snapshot does not establish a behavioral test for every rule.

លក្ខខណ្ឌប្រវែងប្រាំដែលមានសម្គាល់ `NOT VALID` អនុវត្តលើទិន្នន័យថ្មី និងដែលបានកែ។ ត្រូវពិនិត្យប្រភេទបែងចែក មូលហេតុលុបចោល កំណត់ចំណាយ ឈ្មោះភ្ញៀវ និងចំណងជើងកិច្ចការចាស់មុនផ្ទៀងផ្ទាត់ពេញលេញ។ បញ្ជីលក្ខខណ្ឌមិនបញ្ជាក់ថាបានសាកល្បងច្បាប់ទាំងអស់ទេ។

## Enumerations · ជម្រើសកំណត់

- `WeddingStatus` &nbsp; `PLANNING`, `COMPLETED`, `ARCHIVED`
- `EventKind` &nbsp; `CEREMONY`, `RECEPTION`, `PHOTO_SESSION`, `OTHER`
- `Role` &nbsp; `CUSTOMER`, `ADMIN`, `MANAGER`

## 01 · allocations

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `wedding_id` | `uuid` | No / ទេ | — |
| `category` | `text` | No / ទេ | — |
| `amount_usd` | `numeric(12,2)` | No / ទេ | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (length(btrim(category)) >= 1 AND length(btrim(category)) <= 100) NOT VALID`
- `CHECK (amount_usd >= 0::numeric)`
- `FOREIGN KEY (wedding_id) REFERENCES budgets(wedding_id)`
- `PRIMARY KEY (id)`
- `UNIQUE (wedding_id, category)`

## 02 · audit_logs

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `bigint` | No / ទេ | `GENERATED ALWAYS AS IDENTITY` |
| `actor_id` | `uuid` | Yes / បាន | — |
| `action` | `text` | No / ទេ | — |
| `entity_id` | `uuid` | Yes / បាន | — |
| `occurred_at` | `timestamp with time zone` | No / ទេ | `now()` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `FOREIGN KEY (actor_id) REFERENCES users(id)`
- `PRIMARY KEY (id)`

## 03 · booking_history

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `bigint` | No / ទេ | `GENERATED ALWAYS AS IDENTITY` |
| `booking_id` | `uuid` | No / ទេ | — |
| `actor_id` | `uuid` | Yes / បាន | — |
| `from_status` | `text` | Yes / បាន | — |
| `to_status` | `text` | No / ទេ | — |
| `changed_at` | `timestamp with time zone` | No / ទេ | `now()` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `FOREIGN KEY (actor_id) REFERENCES users(id)`
- `FOREIGN KEY (booking_id) REFERENCES bookings(id)`
- `PRIMARY KEY (id)`
- Trigger / ទ្រីហ្គ័រ `booking_audit`
- Trigger / ទ្រីហ្គ័រ `booking_notice`

## 04 · bookings

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `event_id` | `uuid` | No / ទេ | — |
| `package_id` | `uuid` | No / ទេ | — |
| `resource_id` | `uuid` | Yes / បាន | — |
| `starts_at` | `timestamp with time zone` | No / ទេ | — |
| `ends_at` | `timestamp with time zone` | No / ទេ | — |
| `status` | `text` | No / ទេ | `'REQUESTED'::text` |
| `agreed_usd` | `numeric(12,2)` | Yes / បាន | — |
| `offer_expires_at` | `timestamp with time zone` | Yes / បាន | — |
| `created_at` | `timestamp with time zone` | No / ទេ | `now()` |
| `verified_at` | `timestamp with time zone` | Yes / បាន | — |
| `confirmed_at` | `timestamp with time zone` | Yes / បាន | — |
| `rejection_reason` | `text` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (rejection_reason IS NULL OR status = 'REJECTED'::text AND length(btrim(rejection_reason)) >= 1 AND length(btrim(rejection_reason)) <= 500)`
- `CHECK (agreed_usd >= 0::numeric)`
- `CHECK (ends_at > starts_at)`
- `CHECK ((status <> ALL (ARRAY['OFFERED'::text, 'CONFIRMED'::text, 'COMPLETED'::text])) OR resource_id IS NOT NULL AND agreed_usd IS NOT NULL AND offer_expires_at IS NOT NULL)`
- `CHECK (status = ANY (ARRAY['REQUESTED'::text, 'VERIFYING'::text, 'OFFERED'::text, 'CONFIRMED'::text, 'CANCELLED'::text, 'REJECTED'::text, 'EXPIRED'::text, 'COMPLETED'::text]))`
- `FOREIGN KEY (event_id) REFERENCES events(id)`
- `FOREIGN KEY (package_id) REFERENCES packages(id)`
- `FOREIGN KEY (package_id, resource_id) REFERENCES package_resources(package_id, resource_id)`
- `PRIMARY KEY (id)`
- `UNIQUE (id, resource_id, starts_at, ends_at)`
- `CREATE UNIQUE INDEX booking_live_request ON public.bookings USING btree (event_id, package_id, starts_at, ends_at) WHERE (status = ANY (ARRAY['REQUESTED'::text, 'VERIFYING'::text, 'OFFERED'::text, 'CONFIRMED'::text]))`
- `CREATE INDEX booking_offer_deadline ON public.bookings USING btree (offer_expires_at) WHERE (status = 'OFFERED'::text)`
- Trigger / ទ្រីហ្គ័រ `booking_price_snapshot`

## 05 · budgets

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `wedding_id` | `uuid` | No / ទេ | — |
| `total_usd` | `numeric(12,2)` | No / ទេ | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (total_usd >= 0::numeric)`
- `FOREIGN KEY (wedding_id) REFERENCES weddings(id)`
- `PRIMARY KEY (wedding_id)`

## 06 · cancellation_requests

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `booking_id` | `uuid` | No / ទេ | — |
| `reason` | `text` | No / ទេ | — |
| `decision` | `text` | Yes / បាន | — |
| `decided_by` | `uuid` | Yes / បាន | — |
| `requested_by` | `uuid` | Yes / បាន | — |
| `requested_at` | `timestamp with time zone` | Yes / បាន | — |
| `decided_at` | `timestamp with time zone` | Yes / បាន | — |
| `decision_note` | `text` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK ((requested_by IS NULL) = (requested_at IS NULL) AND (decision IS NOT NULL OR decided_at IS NULL AND decision_note IS NULL) AND (decision_note IS NULL OR length(btrim(decision_note)) >= 1 AND length(btrim(decision_note)) <= 500) AND (requested_at IS NULL OR decision IS NULL OR decided_at IS NOT NULL AND decided_at >= requested_at AND (decision <> 'REJECTED'::text OR decision_note IS NOT NULL)))`
- `CHECK (length(btrim(reason)) >= 1 AND length(btrim(reason)) <= 500) NOT VALID`
- `CHECK ((decision IS NULL) = (decided_by IS NULL))`
- `CHECK (decision = ANY (ARRAY['APPROVED'::text, 'REJECTED'::text]))`
- `FOREIGN KEY (booking_id) REFERENCES bookings(id)`
- `FOREIGN KEY (decided_by) REFERENCES users(id)`
- `FOREIGN KEY (requested_by) REFERENCES users(id)`
- `PRIMARY KEY (id)`
- `CREATE UNIQUE INDEX one_pending_cancellation ON public.cancellation_requests USING btree (booking_id) WHERE (decision IS NULL)`
- Trigger / ទ្រីហ្គ័រ `cancellation_notice`

## 07 · categories

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `name_en` | `text` | No / ទេ | — |
| `name_km` | `text` | No / ទេ | — |
| `active` | `boolean` | No / ទេ | `true` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `PRIMARY KEY (id)`
- `UNIQUE (name_en)`

## 08 · events

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `wedding_id` | `uuid` | No / ទេ | — |
| `name` | `text` | No / ទេ | — |
| `location` | `text` | Yes / បាន | — |
| `starts_at` | `timestamp with time zone` | No / ទេ | — |
| `ends_at` | `timestamp with time zone` | No / ទេ | — |
| `kind` | `"EventKind"` | No / ទេ | `'OTHER'::"EventKind"` |
| `description` | `text` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (ends_at > starts_at)`
- `CHECK (length(description) <= 4000)`
- `FOREIGN KEY (wedding_id) REFERENCES weddings(id)`
- `PRIMARY KEY (id)`

## 09 · expenses

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `allocation_id` | `uuid` | No / ទេ | — |
| `note` | `text` | No / ទេ | — |
| `amount_usd` | `numeric(12,2)` | No / ទេ | — |
| `spent_on` | `date` | No / ទេ | — |
| `booking_id` | `uuid` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (length(btrim(note)) >= 1 AND length(btrim(note)) <= 500) NOT VALID`
- `CHECK (amount_usd > 0::numeric)`
- `FOREIGN KEY (allocation_id) REFERENCES allocations(id)`
- `FOREIGN KEY (booking_id) REFERENCES bookings(id)`
- `PRIMARY KEY (id)`
- Trigger / ទ្រីហ្គ័រ `expense_wedding`

## 10 · guests

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `wedding_id` | `uuid` | No / ទេ | — |
| `name` | `text` | No / ទេ | — |
| `email` | `text` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (length(btrim(name)) >= 1 AND length(btrim(name)) <= 160) NOT VALID`
- `FOREIGN KEY (wedding_id) REFERENCES weddings(id)`
- `PRIMARY KEY (id)`

## 11 · invitations

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `guest_id` | `uuid` | No / ទេ | — |
| `token_digest` | `text` | Yes / បាន | — |
| `expires_at` | `timestamp with time zone` | Yes / បាន | — |
| `response` | `text` | Yes / បាន | — |
| `responded_at` | `timestamp with time zone` | Yes / បាន | — |
| `revoked_at` | `timestamp with time zone` | Yes / បាន | — |
| `response_source` | `text` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (token_digest IS NOT NULL AND expires_at IS NOT NULL AND revoked_at IS NULL OR token_digest IS NULL AND (expires_at IS NULL) = (revoked_at IS NULL))`
- `CHECK (response IS NOT NULL OR response_source IS NULL)`
- `CHECK ((response IS NULL) = (responded_at IS NULL))`
- `CHECK (response = ANY (ARRAY['ATTENDING'::text, 'DECLINED'::text, 'MAYBE'::text]))`
- `CHECK (response_source = ANY (ARRAY['GUEST'::text, 'OWNER'::text]))`
- `FOREIGN KEY (guest_id) REFERENCES guests(id)`
- `PRIMARY KEY (id)`
- `UNIQUE (guest_id)`
- `UNIQUE (token_digest)`

## 12 · languages

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `code` | `text` | No / ទេ | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (code = ANY (ARRAY['en'::text, 'km'::text]))`
- `PRIMARY KEY (code)`

## 13 · notifications

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `user_id` | `uuid` | No / ទេ | — |
| `message_key` | `text` | No / ទេ | — |
| `created_at` | `timestamp with time zone` | No / ទេ | `now()` |
| `read_at` | `timestamp with time zone` | Yes / បាន | — |
| `task_id` | `uuid` | Yes / បាន | — |
| `guest_id` | `uuid` | Yes / បាន | — |
| `booking_id` | `uuid` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (num_nonnulls(task_id, guest_id, booking_id) <= 1)`
- `FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE`
- `FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE CASCADE`
- `FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE`
- `FOREIGN KEY (user_id) REFERENCES users(id)`
- `PRIMARY KEY (id)`
- `UNIQUE (guest_id)`
- `UNIQUE (task_id)`

## 14 · package_resources

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `package_id` | `uuid` | No / ទេ | — |
| `resource_id` | `uuid` | No / ទេ | — |
| `shop_id` | `uuid` | No / ទេ | — |
| `active` | `boolean` | No / ទេ | `true` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `FOREIGN KEY (package_id, shop_id) REFERENCES packages(id, shop_id)`
- `FOREIGN KEY (resource_id, shop_id) REFERENCES resources(id, shop_id)`
- `PRIMARY KEY (package_id, resource_id)`

## 15 · package_translations

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `package_id` | `uuid` | No / ទេ | — |
| `locale` | `text` | No / ទេ | — |
| `name` | `text` | No / ទេ | — |
| `inclusions` | `text` | No / ទេ | — |
| `description` | `text` | No / ទេ | `''::text` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `FOREIGN KEY (locale) REFERENCES languages(code)`
- `FOREIGN KEY (package_id) REFERENCES packages(id)`
- `PRIMARY KEY (package_id, locale)`

## 16 · packages

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `shop_id` | `uuid` | No / ទេ | — |
| `active` | `boolean` | No / ទេ | `false` |
| `advertised_usd` | `numeric(12,2)` | No / ទេ | — |
| `published` | `boolean` | No / ទេ | `false` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (advertised_usd >= 0::numeric)`
- `FOREIGN KEY (shop_id) REFERENCES shops(id)`
- `PRIMARY KEY (id)`
- `UNIQUE (id, shop_id)`
- `CREATE INDEX catalog_package_prices ON public.packages USING btree (shop_id, advertised_usd) WHERE (published AND active)`

## 17 · password_reset_tokens

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `digest` | `text` | No / ទេ | — |
| `user_id` | `uuid` | No / ទេ | — |
| `expires_at` | `timestamp with time zone` | No / ទេ | — |
| `issued_at` | `timestamp with time zone` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (issued_at IS NULL OR digest ~ '^[0-9a-f]{64}$'::text AND expires_at > issued_at AND expires_at <= (issued_at + '00:30:00'::interval))`
- `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- `PRIMARY KEY (digest)`
- `CREATE UNIQUE INDEX recovery_current ON public.password_reset_tokens USING btree (user_id) WHERE (issued_at IS NOT NULL)`

## 18 · resource_reservations

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `resource_id` | `uuid` | No / ទេ | — |
| `booking_id` | `uuid` | Yes / បាន | — |
| `block_reason` | `text` | Yes / បាន | — |
| `starts_at` | `timestamp with time zone` | No / ទេ | — |
| `ends_at` | `timestamp with time zone` | No / ទេ | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (ends_at > starts_at)`
- `CHECK ((booking_id IS NULL) <> (block_reason IS NULL))`
- `FOREIGN KEY (booking_id, resource_id, starts_at, ends_at) REFERENCES bookings(id, resource_id, starts_at, ends_at)`
- `FOREIGN KEY (resource_id) REFERENCES resources(id)`
- `PRIMARY KEY (id)`
- `UNIQUE (booking_id)`
- `EXCLUDE USING gist (resource_id WITH =, tstzrange(starts_at, ends_at, '[)'::text) WITH &&)`

## 19 · resources

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `shop_id` | `uuid` | No / ទេ | — |
| `name` | `text` | No / ទេ | — |
| `active` | `boolean` | No / ទេ | `true` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `FOREIGN KEY (shop_id) REFERENCES shops(id)`
- `PRIMARY KEY (id)`
- `UNIQUE (id, shop_id)`

## 20 · sessions

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `digest` | `text` | No / ទេ | — |
| `user_id` | `uuid` | No / ទេ | — |
| `expires_at` | `timestamp with time zone` | No / ទេ | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (digest ~ '^[a-f0-9]{64}$'::text)`
- `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- `PRIMARY KEY (digest)`

## 21 · shop_categories

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `shop_id` | `uuid` | No / ទេ | — |
| `category_id` | `uuid` | No / ទេ | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `FOREIGN KEY (category_id) REFERENCES categories(id)`
- `FOREIGN KEY (shop_id) REFERENCES shops(id)`
- `PRIMARY KEY (shop_id, category_id)`

## 22 · shop_media

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `shop_id` | `uuid` | No / ទេ | — |
| `kind` | `text` | No / ទេ | — |
| `url` | `text` | No / ទេ | — |
| `active` | `boolean` | No / ទេ | `false` |
| `photo` | `bytea` | Yes / បាន | — |
| `caption_en` | `text` | No / ទេ | `''::text` |
| `caption_km` | `text` | No / ទេ | `''::text` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (photo IS NULL OR kind = 'PHOTO'::text AND url = ''::text AND octet_length(photo) >= 1 AND octet_length(photo) <= 2097152)`
- `CHECK (kind = ANY (ARRAY['PHOTO'::text, 'VIDEO'::text]))`
- `FOREIGN KEY (shop_id) REFERENCES shops(id)`
- `PRIMARY KEY (id)`

## 23 · shop_translations

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `shop_id` | `uuid` | No / ទេ | — |
| `locale` | `text` | No / ទេ | — |
| `name` | `text` | No / ទេ | — |
| `description` | `text` | No / ទេ | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `FOREIGN KEY (locale) REFERENCES languages(code)`
- `FOREIGN KEY (shop_id) REFERENCES shops(id)`
- `PRIMARY KEY (shop_id, locale)`

## 24 · shops

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `published` | `boolean` | No / ទេ | `false` |
| `location` | `text` | Yes / បាន | — |
| `phone` | `text` | Yes / បាន | — |
| `location_km` | `text` | Yes / បាន | — |
| `active` | `boolean` | No / ទេ | `true` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `PRIMARY KEY (id)`

## 25 · tasks

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `wedding_id` | `uuid` | No / ទេ | — |
| `title` | `text` | No / ទេ | — |
| `due_on` | `date` | Yes / បាន | — |
| `completed_at` | `timestamp with time zone` | Yes / បាន | — |
| `priority` | `text` | No / ទេ | `'MEDIUM'::text` |
| `remind_days` | `integer` | Yes / បាន | `7` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (length(btrim(title)) >= 1 AND length(btrim(title)) <= 180) NOT VALID`
- `CHECK (priority = ANY (ARRAY['HIGH'::text, 'MEDIUM'::text, 'LOW'::text]))`
- `CHECK (remind_days = ANY (ARRAY[0, 1, 3, 7, 14]))`
- `FOREIGN KEY (wedding_id) REFERENCES weddings(id)`
- `PRIMARY KEY (id)`

## 26 · users

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `email` | `text` | No / ទេ | — |
| `password_hash` | `text` | No / ទេ | — |
| `role` | `"Role"` | No / ទេ | `'CUSTOMER'::"Role"` |
| `active` | `boolean` | No / ទេ | `true` |
| `display_name` | `text` | Yes / បាន | — |
| `preferred_locale` | `text` | Yes / បាន | — |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (length(btrim(display_name)) >= 1 AND length(btrim(display_name)) <= 100)`
- `CHECK (email = lower(TRIM(BOTH FROM email)) AND length(email) >= 3 AND length(email) <= 254)`
- `CHECK (preferred_locale = ANY (ARRAY['km'::text, 'en'::text]))`
- `PRIMARY KEY (id)`
- `UNIQUE (email)`

## 27 · weddings

| Column / វាល | PostgreSQL | Allows null / អាចទទេ | Default / តម្លៃដើម |
|---|---|---|---|
| `id` | `uuid` | No / ទេ | `gen_random_uuid()` |
| `owner_id` | `uuid` | No / ទេ | — |
| `name` | `text` | No / ទេ | — |
| `partner_one` | `text` | Yes / បាន | — |
| `partner_two` | `text` | Yes / បាន | — |
| `wedding_date` | `date` | Yes / បាន | — |
| `location` | `text` | Yes / បាន | — |
| `notes` | `text` | Yes / បាន | — |
| `status` | `"WeddingStatus"` | No / ទេ | `'PLANNING'::"WeddingStatus"` |
| `revision` | `integer` | No / ទេ | `0` |

**Constraints and selected indexes · លក្ខខណ្ឌ និងសន្ទស្សន៍**

- `CHECK (length(TRIM(BOTH FROM location)) >= 1 AND length(TRIM(BOTH FROM location)) <= 240)`
- `CHECK (length(TRIM(BOTH FROM name)) >= 1 AND length(TRIM(BOTH FROM name)) <= 120)`
- `CHECK (length(notes) <= 4000)`
- `CHECK (length(TRIM(BOTH FROM partner_one)) >= 1 AND length(TRIM(BOTH FROM partner_one)) <= 120)`
- `CHECK (length(TRIM(BOTH FROM partner_two)) >= 1 AND length(TRIM(BOTH FROM partner_two)) <= 120)`
- `CHECK (revision >= 0)`
- `FOREIGN KEY (owner_id) REFERENCES users(id)`
- `PRIMARY KEY (id)`
