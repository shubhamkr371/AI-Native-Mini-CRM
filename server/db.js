// ============================================================
// db.js — SQLite Database Setup
// Creates all tables and provides the db connection
// ============================================================

const Database = require('better-sqlite3');
const path = require('path');

// Store database file in project root
const DB_PATH = path.join(__dirname, '..', 'aurix.db');

// Create or open the database
const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');

// ---- Create Tables ----

db.exec(`
  -- Customers table: stores shopper information
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT,
    city TEXT,
    segment_tags TEXT DEFAULT '[]',
    total_spent REAL DEFAULT 0,
    order_count INTEGER DEFAULT 0,
    last_order_date TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Orders table: purchase history
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    products TEXT NOT NULL,
    order_date TEXT NOT NULL,
    status TEXT DEFAULT 'completed',
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );

  -- Campaigns table: marketing campaigns
  CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    channel TEXT NOT NULL,
    segment_filter TEXT DEFAULT '{}',
    message_template TEXT NOT NULL,
    status TEXT DEFAULT 'draft',
    total_sent INTEGER DEFAULT 0,
    delivered INTEGER DEFAULT 0,
    failed INTEGER DEFAULT 0,
    opened INTEGER DEFAULT 0,
    clicked INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Communications table: individual messages sent
  CREATE TABLE IF NOT EXISTS communications (
    id TEXT PRIMARY KEY,
    campaign_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    channel TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT DEFAULT 'sent',
    sent_at TEXT DEFAULT (datetime('now')),
    delivered_at TEXT,
    opened_at TEXT,
    clicked_at TEXT,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );
`);

module.exports = db;
