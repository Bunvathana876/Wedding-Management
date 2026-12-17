BEGIN;
ALTER TABLE categories ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE shops ADD COLUMN location_km text, ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE packages ADD COLUMN published boolean NOT NULL DEFAULT false;
ALTER TABLE package_translations ADD COLUMN description text NOT NULL DEFAULT '';
ALTER TABLE resources ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE package_resources ADD COLUMN active boolean NOT NULL DEFAULT true;
-- Legacy URLs require review before being served.
ALTER TABLE shop_media ADD COLUMN active boolean NOT NULL DEFAULT false,
  ADD COLUMN photo bytea, ADD COLUMN caption_en text NOT NULL DEFAULT '',
  ADD COLUMN caption_km text NOT NULL DEFAULT '';
ALTER TABLE shop_media ADD CHECK (photo IS NULL OR (kind='PHOTO' AND url='' AND octet_length(photo) BETWEEN 1 AND 2097152));
CREATE INDEX catalog_shop_visibility ON shops(published,active,id);
CREATE INDEX catalog_package_prices ON packages(shop_id,advertised_usd) WHERE published AND active;
CREATE INDEX catalog_media_owner ON shop_media(shop_id);
CREATE INDEX catalog_category_members ON shop_categories(category_id,shop_id);

COMMIT;
