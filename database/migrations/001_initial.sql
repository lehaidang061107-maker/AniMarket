CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 2 AND 50),
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  phone_verified_at timestamptz,
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE api_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX api_sessions_user ON api_sessions(user_id);
CREATE TABLE uploads (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id),
  storage_key text NOT NULL UNIQUE,
  bytes integer NOT NULL CHECK (bytes > 0 AND bytes <= 5242880),
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX uploads_owner ON uploads(owner_id);
CREATE TABLE listings (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL CHECK (length(name) BETWEEN 5 AND 90),
  anime text NOT NULL CHECK (length(anime) BETWEEN 2 AND 80),
  character text NOT NULL CHECK (length(character) BETWEEN 2 AND 60),
  category text NOT NULL CHECK (category IN ('figure','merch','cosplay')),
  price integer NOT NULL CHECK (price BETWEEN 1000 AND 100000000),
  condition text NOT NULL CHECK (condition IN ('Nguyên seal','Còn mới','Đã sử dụng','Có lỗi / thiếu phụ kiện')),
  location text NOT NULL CHECK (length(location) BETWEEN 2 AND 80),
  contact text NOT NULL CHECK (length(contact) BETWEEN 9 AND 20),
  description text NOT NULL CHECK (length(description) BETWEEN 20 AND 1500),
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  authenticity text NOT NULL DEFAULT 'unknown' CHECK (authenticity IN ('authentic','unofficial','unknown')),
  has_box boolean NOT NULL DEFAULT false,
  defects text NOT NULL DEFAULT '' CHECK (length(defects) <= 500),
  stock integer NOT NULL DEFAULT 1 CHECK (stock BETWEEN 0 AND 10000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','reserved','sold')),
  reserved_until timestamptz,
  is_demo boolean NOT NULL DEFAULT false,
  hidden_at timestamptz,
  search_text text NOT NULL,
  location_search text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'sold' AND stock = 0) OR (status IN ('active','reserved') AND stock > 0)),
  CHECK ((status = 'reserved' AND reserved_until IS NOT NULL) OR (status <> 'reserved' AND reserved_until IS NULL))
);
CREATE INDEX listings_seller ON listings(seller_id);
CREATE INDEX listings_recent ON listings(created_at DESC, id);
CREATE INDEX listings_category_price ON listings(category, price);
CREATE TABLE listing_images (
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  upload_id uuid NOT NULL UNIQUE REFERENCES uploads(id),
  position integer NOT NULL CHECK (position BETWEEN 0 AND 2),
  PRIMARY KEY (listing_id, position)
);
CREATE TABLE favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
CREATE INDEX favorites_listing ON favorites(listing_id);
CREATE TABLE reports (
  id uuid PRIMARY KEY,
  reporter_id uuid NOT NULL REFERENCES users(id),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (length(reason) BETWEEN 10 AND 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, listing_id)
);
CREATE INDEX reports_listing ON reports(listing_id);
