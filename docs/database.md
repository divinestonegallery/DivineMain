# Database design and operations

Divine Stone Gallery uses Django ORM and PostgreSQL. This guide describes the schema in the repository and the procedures for changing, testing, backing up, and restoring it. Django migrations define the schema applied to a database. Models, repositories, and services describe how the application uses it.

## Configuration and conventions

- Set `DATABASE_URL` to the PostgreSQL connection URL for the application environment. Django requires it at startup and enables connection health checks with a 600-second connection lifetime. The Docker Compose file starts consumer and admin API services using `.env.consumer` and `.env.admin` respectively. Provision their PostgreSQL connection separately.
- Tests require a separate local PostgreSQL database through `DIVINE_TEST_DATABASE_URL`. The settings and test runner guard the disposable database and use a `test_`-prefixed database name. The repository's disposable test helper uses PostgreSQL 16 on `127.0.0.1:54330`.
- Application models inherit `created_at` and `updated_at` from the abstract `BaseModel`. Django uses timezone-aware timestamps with UTC configured and defaults to a `BigAutoField` primary key. Public-facing identifiers such as order UIDs, lead UUIDs, and catalog slugs are separate fields.
- The model and table names retain the spelling `Diety` (for example, `products_diety`). This guide uses “deity” in prose.

[Database settings](../backend/divine_main/settings.py) · [Test database guard](../backend/divine_main/test_database.py) · [Docker Compose](../backend/docker-compose.yml) · [Base model](../backend/app/common/models.py)

## Schema map

```mermaid
erDiagram
    USER ||--o| EMPLOYEE : has
    CATEGORY ||--o{ PRODUCT : classifies
    MATERIAL ||--o{ PRODUCT : classifies
    DIETY o|--o{ PRODUCT : classifies
    CATEGORY }o--o{ DIETY : groups
    PRODUCT ||--o{ PRODUCT_VARIANT : offers
    PRODUCT ||--o{ PRODUCT_IMAGE : displays
    IMAGE ||--o{ PRODUCT_IMAGE : referenced_by
    CATEGORY ||--o| CATEGORY_IMAGE : displays
    IMAGE ||--o{ CATEGORY_IMAGE : referenced_by
    DIETY ||--o| DIETY_IMAGE : displays
    IMAGE ||--o{ DIETY_IMAGE : referenced_by
    PRODUCT ||--o{ ORDER : purchased_as
    USER o|--o{ ORDER : places
    ORDER ||--o| PAYMENT : has
    PRODUCT ||--o{ REVIEW : receives
    USER o|--o{ REVIEW : writes
    USER o|--o{ CUSTOMIZE_REQUEST : submits
    USER o|--o{ LEAD : owns
    EMPLOYEE o|--o{ LEAD : assigned_to
    LEAD o|--o{ CONTACT_MESSAGE : linked_to
    LEAD o|--o{ CUSTOMIZE_REQUEST : linked_to
    LEAD ||--o{ GOOGLE_ADS_LEAD_FORM : records
    LEAD ||--o{ LEAD_NOTE : has
    LEAD ||--o{ LEAD_ACTIVITY : has
    LEAD ||--o{ LEAD_NOTIFICATION : has
    EMPLOYEE ||--o{ LEAD_NOTIFICATION : receives
    EMPLOYEE ||--o{ STAFF_GROUP_MEMBERSHIP : joins
    STAFF_SECURITY_GROUP ||--o{ STAFF_GROUP_MEMBERSHIP : includes
    STAFF_SECURITY_GROUP ||--o{ STAFF_GROUP_PERMISSION : grants
```

The diagram shows the main business relationships. The inventory also covers operational tables, secondary actor links, and standalone content.

| Area | Models and purpose |
| --- | --- |
| [Accounts](../backend/app/accounts/models.py) | `User` stores the customer profile and consumer Clerk subject. `Employee` extends a user with an admin Clerk subject, role, and active flag. Each user can have one employee record. |
| [Catalog](../backend/app/products/models.py) | `Product` requires a category and material and can have a deity. Deities can belong to several categories. `ProductVariant` stores SKU, stock, price before GST, GST rate, sculpture and packing dimensions in inches, and weights in kilograms. Product-level pricing fields coexist with variant fields. Product keywords use a PostgreSQL array. |
| [Catalog media](../backend/app/products/models.py) | `Image` stores metadata and an R2 object key when available. `ProductImage` stores gallery order and cover selection. `CategoryImage` and `DietyImage` allow one link per category or deity. Multiple links can reference one image record. |
| [Orders and payments](../backend/app/orders/models.py) | Each `Order` records a product, optional customer, quantity, shipping address, and snapshots of the sales mode, unit price, GST rate, and total. The foreign key targets the product. The optional one-to-one `Payment` stores Razorpay references, amount, currency, and status. |
| [Reviews](../backend/app/reviews/models.py) and [FAQ](../backend/app/faq/models.py) | `Review` links a product and an optional user to a rating, comment, and moderation state. `FAQ` is standalone content. |
| [Website intake](../backend/app/contactus/models.py) | `ContactMessage` and `CustomizeRequest` each preserve the original submission and may point to a sales lead. Customization requests can also link to a user and store a reference image URL and object key directly. |
| [Sales leads](../backend/app/leads/models.py) | `Lead` stores contact information, source and attribution, assignment, status, and follow-up state. `LeadNote` and `LeadActivity` store notes and change history. `LeadNotification` records notifications for employees. `LeadFailureAlert` tracks intake failures and alert delivery. |
| [Staff access](../backend/app/leads/models.py) | `StaffSecurityGroup`, `StaffGroupMembership`, and `StaffGroupPermission` map employees to groups and grants. |
| [Google Ads intake](../backend/app/integrations/google_ads/models.py) | `GoogleAdsLeadForm` stores one attribution row per accepted provider event. A lead can have several events. The unique event ID here is the authoritative identifier for replay detection. |
| [Operational data](../backend/app/common/models.py) | `UploadSession` tracks staged R2 uploads. `ProcessedWebhook` records provider events. `StaffAuditLog` and `APIErrorLog` capture request and optional employee attribution. `RateLimitBucket` stores shared request counters keyed by scope and identity hash. |

## Integrity, indexes, and deletion

| Domain | Database rules and query support |
| --- | --- |
| Catalog | Category, material, and deity names are unique case-insensitively. Variant SKU is unique case-insensitively across products and variant name is unique case-insensitively within a product. Variant checks enforce nonnegative price, GST from 0 to 100, positive dimensions and weights when supplied, and maximum weight at least minimum weight when both are present. Product status and display-order fields are indexed. |
| Images | Non-null image object keys are unique. Product image position must be nonnegative, and a partial unique constraint allows at most one cover image per product. Upload session keys are unique and expiry is indexed. |
| Leads and intake | Leads require usable contact content in email or phone and have checks for source, status, and touchpoint. A non-null external ID is unique within a source. Each intake table has its own unique nullable submission key. Lead status, source, follow-up time, email, and phone are indexed. Notifications have a composite index on recipient and read time. |
| Reviews and FAQ | A partial unique constraint allows one review per product per linked user. Anonymous rows are outside that constraint. The review rating range of 1–5 is expressed through Django validators. FAQ questions are unique case-insensitively. |
| Operations | Webhook events are unique per provider and event ID. Rate-limit buckets are unique per scope and identity hash, with a composite scope and window-start index. Staff audit and API error logs index request IDs. |

These deletion behaviors describe Django ORM operations.

- `PROTECT` blocks deletion of catalog classifications referenced by products, products or customers referenced by orders, and images referenced by catalog links.
- `CASCADE` removes dependent rows such as a product's variants, gallery links, and reviews. Deleting an order removes its payment. Deleting a lead removes notes, activities, notifications, and Google Ads event rows. Deleting a user can remove their employee record, reviews, and customization requests.
- `SET_NULL` preserves contact and customization submissions when a lead is deleted. It also preserves leads and historical actor records when their nullable user or employee references are removed.
- R2 objects have an independent lifecycle. Use the application services for changes that attach or remove media. Direct SQL bypasses Django deletion handling, validators, timestamp updates, and service logic. Database constraints still apply.

## Schema changes and verification

Run Django commands from `backend/` with the project environment active and `DATABASE_URL` pointing to the intended local or staging database.

```sh
python manage.py showmigrations --plan
python manage.py makemigrations --check --dry-run
python manage.py migrate --plan
python manage.py sqlmigrate <app_label> <migration_name>
python manage.py migrate
```

1. Change the models and generate a migration with `python manage.py makemigrations <app_label>`. Commit the migration with the associated code. Review dependencies between apps, the migration plan, and generated SQL. Read any `RunPython` logic separately.
2. Check that existing data meets new constraints. For changes to populated columns, plan the backfill and review locking and deployment order across both API services. Test an upgrade from the preceding migration state as well as a clean database.
3. Confirm the target database and recovery path before applying production changes. A migration can be reversible at the schema level while its data operation has a no-op reverse. Examples include the [legacy account cleanup](../backend/app/accounts/migrations/0004_discard_legacy_accounts.py) and the [image normalization backfill](../backend/app/products/migrations/0010_normalized_image_architecture.py).
4. After applying migrations, confirm the migration state and exercise the affected write and read paths.

Run the backend suite from the repository root using Docker and the project virtual environment at `backend/venv`.

```sh
backend/scripts/disposable_postgres.sh test
```

[Disposable PostgreSQL helper](../backend/scripts/disposable_postgres.sh) · [Backend guidelines](backend_guidelines.md)

## Backups and restore

Run these commands from `backend/` with the intended source environment configured and a compatible `pg_dump` client installed.

```sh
python manage.py backup_database
python manage.py backup_database --skip-r2 --local-output /path/to/private/backup-directory
```

The command creates a UTC-timestamped PostgreSQL custom-format dump. By default it uploads to `BACKUP_R2_BUCKET_NAME` under `BACKUP_R2_PREFIX` (default `database-backups`). The command rejects the public media bucket and prunes remote dumps older than `BACKUP_RETENTION_DAYS` (default 30) after a successful upload. A dump contains database records, including customer data. Media bytes are stored separately in R2. Recovery also depends on the corresponding objects and on service configuration such as Clerk and Razorpay.

To rehearse recovery, obtain the dump through the private backup store and provision a fresh, isolated PostgreSQL database. Set `RESTORE_DATABASE_URL` to that empty database, confirm the destination, then run the following with a compatible `pg_restore` client and the local dump path in `BACKUP_FILE`.

```sh
pg_restore --list "$BACKUP_FILE"
pg_restore --single-transaction --exit-on-error --no-owner --no-acl \
  --dbname="$RESTORE_DATABASE_URL" "$BACKUP_FILE"
```

Validate the restored DB using the application revision that produced the dump, then test any migrations needed for the target revision. Check representative product and image links, orders and payments, lead submissions, and staff access in the isolated environment. Keep outbound jobs and provider webhooks isolated during the drill. Confirm referenced objects are available separately and provision the destination database permissions as part of recovery.

[Backup command](../backend/app/common/management/commands/backup_database.py) · [Backup settings](../backend/divine_main/settings.py)

## Retention and ownership

- `python manage.py cleanup_operational_data` applies configured retention windows to staff audit logs (365 days by default), API error logs (90), processed webhook events (30), eligible upload sessions (30), and eligible lead failure alerts (defaults to the error log retention). Review the repository filters before changing a window, particularly the period during which webhook events remain available for replay detection.
- `python manage.py cleanup_uploads` removes expired unattached objects from R2 and marks their upload sessions deleted. It complements cleanup of retained database rows.
- Restrict access to connection URLs, private backups, and restored data. Users, leads, submissions, and orders contain personal contact or shipping details, and operational logs can contain IP addresses. Use sanitized fixtures for shared development and testing.
- Confirm the production PostgreSQL version and host, backup and cleanup schedules, recovery objectives, restore drill history, and retention policy for business records with the deployment owner. The values in this guide are repository defaults and procedures.

[Operational cleanup command](../backend/app/common/management/commands/cleanup_operational_data.py) · [Upload cleanup command](../backend/app/common/management/commands/cleanup_uploads.py)
