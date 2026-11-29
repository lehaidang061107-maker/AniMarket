ALTER TABLE users ADD COLUMN bio text NOT NULL DEFAULT '' CHECK (length(bio)<=500);
ALTER TABLE users ADD COLUMN location text NOT NULL DEFAULT '' CHECK (length(location)<=80);
CREATE TABLE account_actions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose text NOT NULL CHECK (purpose IN ('verify','reset')), expires_at timestamptz NOT NULL
);
CREATE INDEX account_actions_user ON account_actions(user_id,purpose);
ALTER TABLE reports ADD COLUMN resolved_at timestamptz;
ALTER TABLE reports ADD COLUMN resolved_by uuid REFERENCES users(id);
ALTER TABLE reports ADD COLUMN resolution_note text NOT NULL DEFAULT '' CHECK (length(resolution_note)<=500);
CREATE TABLE moderation_actions (
 id uuid PRIMARY KEY, admin_id uuid NOT NULL REFERENCES users(id), listing_id uuid REFERENCES listings(id) ON DELETE SET NULL,
 action text NOT NULL CHECK (action IN ('hide','restore')), reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cart_items (
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
 quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 20), PRIMARY KEY(user_id,listing_id)
);
CREATE TABLE orders (
 id uuid PRIMARY KEY, checkout_id uuid NOT NULL, buyer_id uuid NOT NULL REFERENCES users(id), seller_id uuid NOT NULL REFERENCES users(id),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','shipped','completed','cancelled')),
 recipient text NOT NULL, phone text NOT NULL, address text NOT NULL, note text NOT NULL DEFAULT '',
 total bigint NOT NULL CHECK (total>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(buyer_id,checkout_id,seller_id), CHECK (buyer_id<>seller_id)
);
CREATE INDEX orders_buyer ON orders(buyer_id,created_at DESC);
CREATE INDEX orders_seller ON orders(seller_id,created_at DESC);
CREATE TABLE order_items (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 listing_id uuid REFERENCES listings(id) ON DELETE SET NULL, name text NOT NULL, unit_price integer NOT NULL,
 quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 20)
);
