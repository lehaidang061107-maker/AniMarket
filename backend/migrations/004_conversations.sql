CREATE TABLE conversations (
 id uuid PRIMARY KEY, listing_id uuid REFERENCES listings(id) ON DELETE SET NULL,
 buyer_id uuid NOT NULL REFERENCES users(id), seller_id uuid NOT NULL REFERENCES users(id),
 listing_name text NOT NULL, cover_upload_id uuid REFERENCES uploads(id),
 buyer_read_id bigint NOT NULL DEFAULT 0, seller_read_id bigint NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(listing_id,buyer_id), CHECK(buyer_id<>seller_id)
);
CREATE INDEX conversations_buyer ON conversations(buyer_id,updated_at DESC);
CREATE INDEX conversations_seller ON conversations(seller_id,updated_at DESC);
CREATE TABLE messages (
 id bigserial PRIMARY KEY, conversation_id uuid NOT NULL REFERENCES conversations(id), sender_id uuid NOT NULL REFERENCES users(id),
 client_id uuid NOT NULL, content text NOT NULL CHECK(length(content)<=2000), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(conversation_id,sender_id,client_id)
);
CREATE INDEX messages_conversation ON messages(conversation_id,id DESC);
CREATE TABLE message_images (
 message_id bigint NOT NULL REFERENCES messages(id), upload_id uuid NOT NULL UNIQUE REFERENCES uploads(id),
 PRIMARY KEY(message_id,upload_id)
);
CREATE TABLE user_blocks (
 user_id uuid NOT NULL REFERENCES users(id), blocked_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,blocked_id), CHECK(user_id<>blocked_id)
);
CREATE TABLE chat_reports (
 id uuid PRIMARY KEY, conversation_id uuid NOT NULL REFERENCES conversations(id), reporter_id uuid NOT NULL REFERENCES users(id),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 1000), status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed','dismissed')),
 resolution_note text NOT NULL DEFAULT '' CHECK(length(resolution_note)<=500), resolved_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz, UNIQUE(conversation_id,reporter_id)
);
CREATE TABLE trades (
 id uuid PRIMARY KEY, conversation_id uuid NOT NULL REFERENCES conversations(id), listing_id uuid REFERENCES listings(id) ON DELETE SET NULL,
 buyer_id uuid NOT NULL REFERENCES users(id), seller_id uuid NOT NULL REFERENCES users(id),
 client_id uuid NOT NULL, name text NOT NULL, price integer NOT NULL CHECK(price BETWEEN 1000 AND 100000000),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 20), delivery text NOT NULL CHECK(length(delivery) BETWEEN 2 AND 300), note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
 status text NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed','accepted','completed','declined','cancelled','expired','problem')),
 buyer_confirmed boolean NOT NULL DEFAULT false, seller_confirmed boolean NOT NULL DEFAULT false, handover_at timestamptz,
 problem text NOT NULL DEFAULT '' CHECK(length(problem)<=1000), expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(seller_id,client_id), CHECK(buyer_id<>seller_id)
);
CREATE UNIQUE INDEX trades_active_conversation ON trades(conversation_id) WHERE status IN ('proposed','accepted','problem');
CREATE INDEX trades_listing ON trades(listing_id,status);
CREATE INDEX trades_buyer ON trades(buyer_id,created_at DESC);
CREATE INDEX trades_seller ON trades(seller_id,created_at DESC);
CREATE TABLE trade_reviews (
 id uuid PRIMARY KEY, trade_id uuid NOT NULL REFERENCES trades(id), reviewer_id uuid NOT NULL REFERENCES users(id), reviewee_id uuid NOT NULL REFERENCES users(id),
 role text NOT NULL CHECK(role IN ('buyer','seller')), stars integer NOT NULL CHECK(stars BETWEEN 1 AND 5),
 content text NOT NULL CHECK(length(content) BETWEEN 10 AND 1000), hidden_at timestamptz, moderation_note text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(trade_id,reviewer_id), CHECK(reviewer_id<>reviewee_id)
);
CREATE INDEX trade_reviews_reviewee ON trade_reviews(reviewee_id,role);
CREATE TABLE recent_listings (
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
 viewed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,listing_id)
);
CREATE TABLE external_sales (
 id uuid PRIMARY KEY, listing_id uuid REFERENCES listings(id) ON DELETE SET NULL, seller_id uuid NOT NULL REFERENCES users(id),
 name text NOT NULL, price integer NOT NULL CHECK(price BETWEEN 1000 AND 100000000), quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10000),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE listings ADD COLUMN public_phone boolean NOT NULL DEFAULT true;
ALTER TABLE external_sales ADD COLUMN client_id uuid NOT NULL;
CREATE UNIQUE INDEX external_sales_client ON external_sales(seller_id,client_id);
ALTER TABLE messages ADD COLUMN kind text NOT NULL DEFAULT 'text' CHECK(kind IN ('text','system'));
