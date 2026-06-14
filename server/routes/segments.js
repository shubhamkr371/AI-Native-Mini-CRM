// ============================================================
// segments.js — Audience Segmentation Routes
// GET /api/segments/preview  — preview audience by filter criteria
// GET /api/segments/tags     — list all unique segment tags
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db');

// ---- Preview audience based on filters ----
// Filters: city, tags (comma-separated), minSpent, maxSpent,
//          minOrders, maxOrders, daysSinceLastOrder
router.get('/preview', (req, res) => {
  const { city, tags, minSpent, maxSpent, minOrders, maxOrders, daysSinceLastOrder } = req.query;

  let query = 'SELECT * FROM customers WHERE 1=1';
  const params = [];

  // Filter by city
  if (city) {
    query += ' AND city = ?';
    params.push(city);
  }

  // Filter by tags (supports multiple, comma-separated)
  if (tags) {
    const tagList = tags.split(',').map(t => t.trim());
    for (const tag of tagList) {
      query += ' AND segment_tags LIKE ?';
      params.push(`%"${tag}"%`);
    }
  }

  // Spend range
  if (minSpent) {
    query += ' AND total_spent >= ?';
    params.push(Number(minSpent));
  }
  if (maxSpent) {
    query += ' AND total_spent <= ?';
    params.push(Number(maxSpent));
  }

  // Order count range
  if (minOrders) {
    query += ' AND order_count >= ?';
    params.push(Number(minOrders));
  }
  if (maxOrders) {
    query += ' AND order_count <= ?';
    params.push(Number(maxOrders));
  }

  // Days since last order (for at-risk / lapsed detection)
  if (daysSinceLastOrder) {
    query += " AND julianday('now') - julianday(last_order_date) >= ?";
    params.push(Number(daysSinceLastOrder));
  }

  query += ' ORDER BY total_spent DESC';

  const customers = db.prepare(query).all(...params);

  const result = customers.map(c => ({
    ...c,
    segment_tags: JSON.parse(c.segment_tags || '[]')
  }));

  // Compute audience summary stats
  const totalSpent = result.reduce((sum, c) => sum + c.total_spent, 0);
  const avgSpent = result.length > 0 ? Math.round(totalSpent / result.length) : 0;

  res.json({
    audience: result,
    summary: {
      count: result.length,
      totalSpent: Math.round(totalSpent),
      avgSpent,
      cities: [...new Set(result.map(c => c.city))].filter(Boolean)
    }
  });
});

// ---- List all unique segment tags ----
router.get('/tags', (req, res) => {
  const customers = db.prepare('SELECT segment_tags FROM customers').all();

  const tagCounts = {};
  for (const c of customers) {
    const tags = JSON.parse(c.segment_tags || '[]');
    for (const tag of tags) {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
  }

  // Sort by count descending
  const sorted = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([tag, count]) => ({ tag, count }));

  res.json({ tags: sorted });
});

module.exports = router;
