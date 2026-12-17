# System models · គំនូសតាងប្រព័ន្ធ

These Mermaid diagrams accompany Chapter 4. The first shows information exchange. The second follows two competing acceptances. The last includes every foreign key read from the local PostgreSQL 17 application schema on 17 December 2026.

គំនូសតាងទាំងនេះបំពេញបន្ថែមជំពូកទី ៤។ គំនូសទីមួយបង្ហាញលំហូរព័ត៌មាន ទីពីរបង្ហាញការប្រកួតទទួលយកសំណើ និងចុងក្រោយបង្ហាញសោបរទេសទាំងអស់ក្នុងមូលដ្ឋានទិន្នន័យ PostgreSQL 17 មូលដ្ឋាន។

## Level 1 data flow · លំហូរទិន្នន័យកម្រិតទី ១

```mermaid
flowchart TB
  C["Customer · អតិថិជន"]
  A["Administrator · អ្នកគ្រប់គ្រងប្រព័ន្ធ"]
  M["Manager · អ្នកចាត់ការ"]
  G["Guest · ភ្ញៀវ"]
  S["Shop · ហាង"]
  P1(["1. Catalog · បញ្ជីសេវា"])
  P2(["2. Planning · ផែនការ"])
  P3(["3. Booking · ការកក់"])
  P4(["4. RSVP · ការឆ្លើយតប"])
  P5(["5. Reports · របាយការណ៍"])
  D1[("D1 · Shops, packages, resources")]
  D2[("D2 · Weddings, events, tasks, spending")]
  D3[("D3 · Bookings, reservations, history")]
  D4[("D4 · Guests and invitations")]
  A -->|Translations and prices| P1 -->|Publication| D1
  D1 -->|Public services| P1 -->|Search results| C
  C -->|Project and expenses| P2 -->|Private plan| D2
  D2 -->|Schedule and budget| P2 -->|Owner view| C
  C -->|Request or acceptance| P3
  D1 -->|Eligibility| P3
  D2 -->|Event and owner| P3
  A <-->|Offer or decision and queue| P3
  A <-->|Offline verification| S
  C <-->|Direct payment or refund| S
  P3 <-->|Reservation and status| D3
  P3 -->|Offer and outcome| C
  C -->|Invitation settings| P4
  P4 <-->|Current reply and digest| D4
  G <-->|Invitation and reply| P4 -->|Attendance counts| C
  D1 -->|Classifications| P5
  D3 -->|Request outcomes| P5
  P5 -->|Aggregates| M
  P5 -->|Aggregates and queue totals| A
```

Shop contact and settlement occur outside the application. The manager receives aggregates. Personal spending and guest records stay outside the reporting flow.

ការទាក់ទងហាង និងការទូទាត់ធ្វើនៅក្រៅកម្មវិធី។ អ្នកចាត់ការទទួលទិន្នន័យសរុប។ ចំណាយផ្ទាល់ខ្លួន និងព័ត៌មានភ្ញៀវមិនស្ថិតក្នុងលំហូររបាយការណ៍ទេ។

## UML sequence · លំដាប់ប្រតិបត្តិការបញ្ជាក់ការកក់

```mermaid
sequenceDiagram
  actor A as Customer A
  actor B as Customer B
  participant API as NestJS
  participant DB as PostgreSQL
  Note over A,DB: Two valid offers for one team and overlapping intervals
  par Owner A accepts
    A->>API: POST /bookings/A/accept
    API->>DB: A checks ownership, status and eligibility
  and Owner B accepts
    B->>API: POST /bookings/B/accept
    API->>DB: B checks ownership, status and eligibility
  end
  API->>DB: A attempts reservation
  API->>DB: B attempts conflicting reservation
  Note over API,DB: The exclusion constraint arbitrates the shared slot
  alt A is first and still within deadline
    API->>DB: Recheck time and commit A with history
    DB-->>API: A confirmed, B conflicts
    API-->>A: 200 confirmed
    API-->>B: 409 unavailable
  else A expires before commit
    API->>DB: Roll back A and release its tentative slot
    API-->>A: 409 expired
    Note over B,DB: B can succeed if still eligible and on time
  end
```

A and B stand for distinct booking identifiers. Either transaction can arrive first. An already-confirmed request returns its previous result. Read the acceptance command in `apps/api/src/booking/bookings.ts` alongside `tests/booking.test.mjs`.

A និង B តំណាងឱ្យលេខកក់ពីរផ្សេងគ្នា។ ប្រតិបត្តិការណាមួយក៏អាចមកដល់មុន។ ការទទួលយកការកក់ដែលបានបញ្ជាក់រួចផ្តល់លទ្ធផលដដែល។

## Booking lifecycle · វដ្តនៃការកក់

```mermaid
stateDiagram-v2
  [*] --> REQUESTED
  REQUESTED --> VERIFYING : admin begins review
  REQUESTED --> REJECTED : reason recorded
  VERIFYING --> OFFERED : verified price and team
  VERIFYING --> REJECTED : reason recorded
  REQUESTED --> CANCELLED : owner withdraws
  VERIFYING --> CANCELLED : owner withdraws
  OFFERED --> CANCELLED : owner withdraws
  REQUESTED --> EXPIRED : service starts
  VERIFYING --> EXPIRED : service starts
  OFFERED --> EXPIRED : deadline reached
  OFFERED --> CONFIRMED : owner accepts and slot acquired
  CONFIRMED --> CONFIRMED : cancellation pending or rejected
  CONFIRMED --> CANCELLED : admin approves and releases slot
  CONFIRMED --> COMPLETED : admin after service ends
```

Cancellation review has a separate record. A pending request prevents fulfillment and retains the reservation. The offer deadline is the earlier of the service start and 48 hours after issuance under the provisional configuration.

ការពិនិត្យសំណើលុបចោលមានកំណត់ត្រាដាច់ដោយឡែក។ សំណើដែលរង់ចាំរារាំងការបញ្ចប់សេវា និងរក្សាពេលកក់។ សំណើតម្លៃផុតកំណត់នៅពេលចាប់ផ្តើមសេវា ឬក្រោយពេលចេញ ៤៨ ម៉ោង យកពេលណាដែលមកដល់មុន តាមការកំណត់បណ្តោះអាសន្ន។

## Physical ER diagram · ទំនាក់ទំនងតារាងទិន្នន័យ

All 27 application tables and 37 foreign keys are represented. Each label names columns in the child table. A circle denotes optional participation. A fork means multiple rows. A bar denotes one. Business rules may further restrict a relationship. For example, a booking may have several cancellation attempts, with only one pending at a time.

គំនូសនេះបង្ហាញតារាងកម្មវិធី ២៧ និងសោបរទេស ៣៧។ ស្លាកបង្ហាញវាលក្នុងតារាងកូន។ រង្វង់បង្ហាញថាអាចគ្មាន សញ្ញាបែកសាខាសម្គាល់ច្រើន និងបន្ទាត់បញ្ឈរសម្គាល់មួយ។ ការកក់មួយអាចមានសំណើលុបចោលច្រើន ប៉ុន្តែមានតែមួយអាចរង់ចាំក្នុងពេលតែមួយ។

```mermaid
erDiagram
  budgets ||--o{ allocations : "wedding_id"
  users |o--o{ audit_logs : "actor_id"
  users |o--o{ booking_history : "actor_id"
  bookings ||--o{ booking_history : "booking_id"
  events ||--o{ bookings : "event_id"
  packages ||--o{ bookings : "package_id"
  package_resources |o--o{ bookings : "package_id, resource_id"
  weddings ||--o| budgets : "wedding_id"
  bookings ||--o{ cancellation_requests : "booking_id"
  users |o--o{ cancellation_requests : "decided_by"
  users |o--o{ cancellation_requests : "requested_by"
  weddings ||--o{ events : "wedding_id"
  allocations ||--o{ expenses : "allocation_id"
  bookings |o--o{ expenses : "booking_id"
  weddings ||--o{ guests : "wedding_id"
  guests ||--o| invitations : "guest_id"
  bookings |o--o{ notifications : "booking_id"
  guests |o--o| notifications : "guest_id"
  tasks |o--o| notifications : "task_id"
  users ||--o{ notifications : "user_id"
  packages ||--o{ package_resources : "package_id, shop_id"
  resources ||--o{ package_resources : "resource_id, shop_id"
  languages ||--o{ package_translations : "locale"
  packages ||--o{ package_translations : "package_id"
  shops ||--o{ packages : "shop_id"
  users ||--o{ password_reset_tokens : "user_id"
  bookings |o--o| resource_reservations : "booking_id, resource_id, starts_at, ends_at"
  resources ||--o{ resource_reservations : "resource_id"
  shops ||--o{ resources : "shop_id"
  users ||--o{ sessions : "user_id"
  categories ||--o{ shop_categories : "category_id"
  shops ||--o{ shop_categories : "shop_id"
  shops ||--o{ shop_media : "shop_id"
  languages ||--o{ shop_translations : "locale"
  shops ||--o{ shop_translations : "shop_id"
  weddings ||--o{ tasks : "wedding_id"
  users ||--o{ weddings : "owner_id"
```

See the [data dictionary](data-dictionary.md) for SQL details, including five constraints marked `NOT VALID`. / សូមមើលវចនានុក្រមទិន្នន័យសម្រាប់លក្ខខណ្ឌ SQL។
