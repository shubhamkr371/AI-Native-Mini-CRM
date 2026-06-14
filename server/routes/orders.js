// ============================================================
// orders.js — Order Routes
// GET /api/orders     — list all orders
// POST /api/orders    — add an order (and update customer stats)
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db');

// ---- List orders (with optional customer_id filter) ----
router.get('/', (req, res) => {
  const { customer_id } = req.query;

  let query = `
    SELECT o.*, c.name as customer_name
    FROM orders o
    JOIN customers c ON o.customer_id = c.id
  `;
  const params = [];

  if (customer_id) {
    query += ' WHERE o.customer_id = ?';
    params.push(customer_id);
  }

  query += ' ORDER BY o.order_date DESC';

  const orders = db.prepare(query).all(...params);

  const parsed = orders.map(o => ({
    ...o,
    products: JSON.parse(o.products)
  }));

  res.json({ orders: parsed });
});

// ---- Add an order (also updates customer's stats) ----
router.post('/', (req, res) => {
  const { customer_id, amount, products, order_date } = req.body;

  if (!customer_id || !amount || !products) {
    return res.status(400).json({ error: 'customer_id, amount, and products are required' });
  }

  // Verify customer exists
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer_id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const addOrder = db.transaction(() => {
    // Insert the order
    const result = db.prepare(`
      INSERT INTO orders (customer_id, amount, products, order_date)
      VALUES (?, ?, ?, ?)
    `).run(
      customer_id,
      amount,
      JSON.stringify(products),
      order_date || new Date().toISOString().split('T')[0]
    );

    // Update customer stats
    db.prepare(`
      UPDATE customers SET
        total_spent = total_spent + ?,
        order_count = order_count + 1,
        last_order_date = MAX(COALESCE(last_order_date, ''), ?)
      WHERE id = ?
    `).run(amount, order_date || new Date().toISOString().split('T')[0], customer_id);

    return result.lastInsertRowid;
  });

  const orderId = addOrder();
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  order.products = JSON.parse(order.products);

  res.status(201).json({ order });
});

module.exports = router;
