CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS admins (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
 name TEXT NOT NULL DEFAULT 'Shop Admin', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS customers (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 phone TEXT NOT NULL, password_hash TEXT NOT NULL, email_marketing_consent BOOLEAN NOT NULL DEFAULT FALSE, active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS products (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, category TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '', price NUMERIC(12,2), compare_at_price NUMERIC(12,2), stock INTEGER NOT NULL DEFAULT 0,
 sizes TEXT[] NOT NULL DEFAULT '{}', colors TEXT[] NOT NULL DEFAULT '{}',
 image_url TEXT NOT NULL DEFAULT '', badge TEXT NOT NULL DEFAULT '', featured BOOLEAN NOT NULL DEFAULT FALSE, active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS products_active_category_idx ON products(active, category);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS email_marketing_consent BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE products ADD COLUMN IF NOT EXISTS colors TEXT[] NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS subscribers (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE, phone TEXT UNIQUE, email_consent BOOLEAN NOT NULL DEFAULT FALSE,
 sms_consent BOOLEAN NOT NULL DEFAULT FALSE, source TEXT NOT NULL DEFAULT 'website', active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CHECK(email IS NOT NULL OR phone IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS orders (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), customer_id UUID REFERENCES customers(id) ON DELETE SET NULL, customer_name TEXT NOT NULL, email TEXT, phone TEXT NOT NULL,
 delivery_address TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new',
 total NUMERIC(12,2), payment_method TEXT NOT NULL DEFAULT 'mpesa', payment_status TEXT NOT NULL DEFAULT 'unpaid',
 checkout_request_id TEXT UNIQUE, merchant_request_id TEXT, mpesa_receipt TEXT, payment_phone TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE products ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'mpesa';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS checkout_request_id TEXT UNIQUE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS merchant_request_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS mpesa_receipt TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_phone TEXT;
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at DESC);
CREATE TABLE IF NOT EXISTS order_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 product_id UUID REFERENCES products(id) ON DELETE SET NULL, product_name TEXT NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity > 0), unit_price NUMERIC(12,2), selected_size TEXT, selected_color TEXT
);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS selected_size TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS selected_color TEXT;
CREATE INDEX IF NOT EXISTS order_items_order_id_idx ON order_items(order_id);
CREATE INDEX IF NOT EXISTS subscribers_marketing_idx ON subscribers(active, email_consent, sms_consent);
CREATE TABLE IF NOT EXISTS campaigns (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT NOT NULL, message TEXT NOT NULL, channel TEXT NOT NULL,
 recipient_count INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'sent', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notifications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT NOT NULL, message TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'general',
 active BOOLEAN NOT NULL DEFAULT TRUE, starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ends_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
