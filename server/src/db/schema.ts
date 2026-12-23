export const DDL_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER',
  avatar_url TEXT,
  verified_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS external_identities (
  provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (provider, subject), UNIQUE (provider, user_id)
);
CREATE TABLE IF NOT EXISTS phone_challenges (
  id TEXT PRIMARY KEY, phone TEXT NOT NULL, user_id TEXT, sid TEXT, sent_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0, consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_phone_sent ON phone_challenges(phone, sent_at);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  user_agent TEXT,
  ip_address TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  description TEXT NOT NULL,
  image TEXT NOT NULL,
  attributes_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category_slug TEXT NOT NULL,
  category_name TEXT NOT NULL,
  price REAL NOT NULL,
  formatted_price TEXT NOT NULL,
  price_period TEXT,
  address TEXT NOT NULL,
  locality TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  verified_coords INTEGER NOT NULL DEFAULT 0,
  attributes_json TEXT NOT NULL DEFAULT '{}',
  seller_id TEXT NOT NULL,
  seller_name TEXT NOT NULL,
  seller_phone TEXT NOT NULL,
  seller_email TEXT NOT NULL,
  seller_type TEXT NOT NULL DEFAULT 'OWNER',
  seller_avatar TEXT,
  seller_rating REAL NOT NULL DEFAULT 5.0,
  seller_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  version INTEGER NOT NULL DEFAULT 1,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_boosted INTEGER NOT NULL DEFAULT 0,
  views_count INTEGER NOT NULL DEFAULT 0,
  saves_count INTEGER NOT NULL DEFAULT 0,
  leads_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  published_at TEXT,
  expires_at TEXT,
  FOREIGN KEY (category_slug) REFERENCES categories (slug)
);

CREATE TABLE IF NOT EXISTS listing_images (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS verification_documents (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  uploader_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  file_path TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  review_notes TEXT,
  uploaded_at TEXT NOT NULL,
  verified_at TEXT,
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS trust_scores (
  id TEXT PRIMARY KEY,
  listing_id TEXT UNIQUE NOT NULL,
  overall_score INTEGER NOT NULL,
  tier TEXT NOT NULL,
  badge_label TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  dimensions_json TEXT NOT NULL,
  calculated_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fraud_signals (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  type TEXT NOT NULL,
  severity TEXT NOT NULL,
  description TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  listing_title TEXT NOT NULL,
  buyer_id TEXT,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  message TEXT NOT NULL,
  channel TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NEW',
  created_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS enquiry_outbox (
  lead_id TEXT PRIMARY KEY REFERENCES leads(id) ON DELETE CASCADE,
  destination TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_enqueue ON enquiry_outbox(state, next_try);
CREATE TABLE IF NOT EXISTS contact_reveals (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE,
  FOREIGN KEY (buyer_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_contact_reveals_buyer_date ON contact_reveals (buyer_id, created_at);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  listing_title TEXT NOT NULL,
  listing_image TEXT NOT NULL,
  listing_price TEXT NOT NULL,
  buyer_id TEXT NOT NULL,
  seller_id TEXT NOT NULL,
  last_message TEXT NOT NULL,
  last_message_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_avatar TEXT,
  text TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL,
  listing_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, listing_id),
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_resource TEXT NOT NULL,
  details TEXT NOT NULL,
  timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vendor_organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  gst_number TEXT NOT NULL,
  business_type TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'PENDING',
  subscription_plan TEXT NOT NULL DEFAULT 'PRO',
  active_listings_count INTEGER NOT NULL DEFAULT 0,
  monthly_leads_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vendor_members (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'AGENT',
  avatar TEXT,
  assigned_leads INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  FOREIGN KEY (organization_id) REFERENCES vendor_organizations (id) ON DELETE CASCADE
);

-- Indexes for high-throughput searches and queries
CREATE INDEX IF NOT EXISTS idx_listings_category ON listings (category_slug);
CREATE INDEX IF NOT EXISTS idx_listings_city ON listings (city);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings (status);
CREATE INDEX IF NOT EXISTS idx_listings_price ON listings (price);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON listings (seller_id);
CREATE INDEX IF NOT EXISTS idx_leads_listing ON leads (listing_id);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages (conversation_id);
CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites (user_id);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs (timestamp);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  amount_inr INTEGER NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT,
  reveals_limit INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  activated_at TEXT,
  expires_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions (user_id, status, expires_at);

CREATE TABLE IF NOT EXISTS razorpay_receipts (
  payment_id TEXT PRIMARY KEY, order_id TEXT UNIQUE NOT NULL,
  subscription_id TEXT UNIQUE NOT NULL REFERENCES subscriptions(id), paid_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_featured_owner ON listings(seller_id,status,published_at);
CREATE VIEW IF NOT EXISTS paid_features AS
WITH capacity AS (
  SELECT user_id, MAX(CASE plan_id WHEN 'SELLER_FEATURED' THEN 1 WHEN 'SELLER_PREMIUM' THEN 3 WHEN 'SELLER_BUILDER' THEN 10 ELSE 0 END) slots
  FROM subscriptions WHERE status='ACTIVE' AND plan_id LIKE 'SELLER_%' AND amount_inr>0 AND julianday(expires_at)>julianday('now') GROUP BY user_id
), ranked AS (
  SELECT l.id,c.slots,ROW_NUMBER() OVER (PARTITION BY l.seller_id ORDER BY l.published_at DESC,l.id) AS position
  FROM listings l JOIN capacity c ON c.user_id=l.seller_id WHERE l.status='PUBLISHED'
)
SELECT id FROM ranked WHERE position<=slots;
CREATE TABLE IF NOT EXISTS listing_badges (
  listing_id TEXT NOT NULL,
  badge TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'APPROVED',
  evidence_note TEXT NOT NULL,
  reviewer_id TEXT NOT NULL,
  reviewer_name TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  PRIMARY KEY (listing_id, badge),
  FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS saved_searches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  filters_json TEXT NOT NULL,
  email_alerts INTEGER NOT NULL DEFAULT 1,
  last_alert_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_saved_searches_user ON saved_searches (user_id);

CREATE TABLE IF NOT EXISTS content_pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
