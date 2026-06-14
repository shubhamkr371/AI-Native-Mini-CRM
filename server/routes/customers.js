// ============================================================
// customers.js — Customer CRUD Routes
// GET /api/customers       — list all (with optional filters)
// GET /api/customers/:id   — single customer with orders
// POST /api/customers      — add a customer
// POST /api/customers/import — bulk import (JSON array)
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db');

// ---- List customers with optional filters ----
router.get('/', (req, res) => {
  const { city, tag, minSpent, maxSpent, search, sort, order } = req.query;

  let query = 'SELECT * FROM customers WHERE 1=1';
  const params = [];

  // Filter by city
  if (city) {
    query += ' AND city = ?';
    params.push(city);
  }

  // Filter by segment tag (checks if tag exists in JSON array)
  if (tag) {
    query += ' AND segment_tags LIKE ?';
    params.push(`%"${tag}"%`);
  }

  // Filter by spend range
  if (minSpent) {
    query += ' AND total_spent >= ?';
    params.push(Number(minSpent));
  }
  if (maxSpent) {
    query += ' AND total_spent <= ?';
    params.push(Number(maxSpent));
  }

  // Search by name or email
  if (search) {
    query += ' AND (name LIKE ? OR email LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  // Sorting
  const allowedSorts = ['name', 'total_spent', 'order_count', 'last_order_date', 'created_at'];
  const sortField = allowedSorts.includes(sort) ? sort : 'created_at';
  const sortOrder = order === 'asc' ? 'ASC' : 'DESC';
  query += ` ORDER BY ${sortField} ${sortOrder}`;

  const customers = db.prepare(query).all(...params);

  // Parse segment_tags from JSON string to array for each customer
  const result = customers.map(c => ({
    ...c,
    segment_tags: JSON.parse(c.segment_tags || '[]')
  }));

  res.json({ customers: result, total: result.length });
});

// ---- Get single customer with their orders ----
router.get('/:id', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);

  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  customer.segment_tags = JSON.parse(customer.segment_tags || '[]');

  const orders = db.prepare(
    'SELECT * FROM orders WHERE customer_id = ? ORDER BY order_date DESC'
  ).all(req.params.id);

  // Parse products JSON for each order
  const parsedOrders = orders.map(o => ({
    ...o,
    products: JSON.parse(o.products)
  }));

  // Get their communication history
  const communications = db.prepare(`
    SELECT c.*, cam.name as campaign_name
    FROM communications c
    LEFT JOIN campaigns cam ON c.campaign_id = cam.id
    WHERE c.customer_id = ?
    ORDER BY c.sent_at DESC
  `).all(req.params.id);

  res.json({ customer, orders: parsedOrders, communications });
});

// ---- Add a single customer ----
router.post('/', (req, res) => {
  const { name, email, phone, city } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: 'Name and email are required' });
  }

  try {
    const result = db.prepare(`
      INSERT INTO customers (name, email, phone, city, segment_tags)
      VALUES (?, ?, ?, ?, '["new"]')
    `).run(name, email, phone || null, city || null);

    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid);
    customer.segment_tags = JSON.parse(customer.segment_tags);

    res.status(201).json({ customer });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(409).json({ error: 'A customer with this email already exists' });
    }
    throw err;
  }
});

// ---- Bulk import customers ----
router.post('/import', (req, res) => {
  const { customers } = req.body;

  if (!Array.isArray(customers) || customers.length === 0) {
    return res.status(400).json({ error: 'Provide an array of customers' });
  }

  const insert = db.prepare(`
    INSERT OR IGNORE INTO customers (name, email, phone, city, segment_tags)
    VALUES (?, ?, ?, ?, '["new"]')
  `);

  let imported = 0;
  const importAll = db.transaction(() => {
    for (const c of customers) {
      if (c.name && c.email) {
        const result = insert.run(c.name, c.email, c.phone || null, c.city || null);
        if (result.changes > 0) imported++;
      }
    }
  });

  importAll();

  res.json({ imported, total: customers.length });
});

module.exports = router;
