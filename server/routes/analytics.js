// ============================================================
// analytics.js — Analytics & Dashboard Metrics
// GET /api/analytics/overview  — dashboard summary
// GET /api/analytics/campaigns — campaign performance table
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db');

// ---- Dashboard overview metrics ----
router.get('/overview', (req, res) => {
  const totalCustomers = db.prepare('SELECT COUNT(*) as count FROM customers').get().count;
  const totalCampaigns = db.prepare('SELECT COUNT(*) as count FROM campaigns').get().count;

  const messageStats = db.prepare(`
    SELECT
      COUNT(*) as total_sent,
      SUM(CASE WHEN status IN ('delivered','opened','read','clicked') THEN 1 ELSE 0 END) as delivered,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
      SUM(CASE WHEN status IN ('opened','read','clicked') THEN 1 ELSE 0 END) as opened,
      SUM(CASE WHEN status = 'clicked' THEN 1 ELSE 0 END) as clicked
    FROM communications
  `).get();

  const totalRevenue = db.prepare('SELECT SUM(total_spent) as total FROM customers').get().total || 0;
  const avgOrderValue = db.prepare('SELECT AVG(amount) as avg FROM orders').get().avg || 0;

  // Recent campaigns (last 5)
  const recentCampaigns = db.prepare(`
    SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 5
  `).all().map(c => ({
    ...c,
    segment_filter: JSON.parse(c.segment_filter || '{}')
  }));

  // Top cities by customer count
  const topCities = db.prepare(`
    SELECT city, COUNT(*) as count, SUM(total_spent) as revenue
    FROM customers
    WHERE city IS NOT NULL
    GROUP BY city
    ORDER BY count DESC
  `).all();

  // Segment distribution
  const customers = db.prepare('SELECT segment_tags FROM customers').all();
  const segmentDist = {};
  for (const c of customers) {
    const tags = JSON.parse(c.segment_tags || '[]');
    for (const tag of tags) {
      segmentDist[tag] = (segmentDist[tag] || 0) + 1;
    }
  }

  // Calculate rates
  const deliveryRate = messageStats.total_sent > 0
    ? Math.round((messageStats.delivered / messageStats.total_sent) * 100) : 0;
  const openRate = messageStats.delivered > 0
    ? Math.round((messageStats.opened / messageStats.delivered) * 100) : 0;
  const clickRate = messageStats.opened > 0
    ? Math.round((messageStats.clicked / messageStats.opened) * 100) : 0;

  res.json({
    customers: totalCustomers,
    campaigns: totalCampaigns,
    totalRevenue: Math.round(totalRevenue),
    avgOrderValue: Math.round(avgOrderValue),
    messages: {
      sent: messageStats.total_sent || 0,
      delivered: messageStats.delivered || 0,
      failed: messageStats.failed || 0,
      opened: messageStats.opened || 0,
      clicked: messageStats.clicked || 0,
      deliveryRate,
      openRate,
      clickRate
    },
    recentCampaigns,
    topCities,
    segmentDistribution: segmentDist
  });
});

module.exports = router;
