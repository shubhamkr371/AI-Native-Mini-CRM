// ============================================================
// campaigns.js — Campaign Management Routes
// POST /api/campaigns       — create & launch a campaign
// GET  /api/campaigns       — list all campaigns
// GET  /api/campaigns/:id   — campaign detail with communications
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db');
const { v4: uuidv4 } = require('uuid');

// ---- Create & launch a campaign ----
// This sends messages to all customers matching the segment filter
router.post('/', async (req, res) => {
  const { name, channel, segment_filter, message_template } = req.body;

  if (!name || !channel || !message_template) {
    return res.status(400).json({ error: 'name, channel, and message_template are required' });
  }

  // Step 1: Build audience from segment filter
  let audienceQuery = 'SELECT * FROM customers WHERE 1=1';
  const params = [];
  const filter = segment_filter || {};

  if (filter.city) {
    audienceQuery += ' AND city = ?';
    params.push(filter.city);
  }
  if (filter.tags) {
    const tagList = Array.isArray(filter.tags) ? filter.tags : [filter.tags];
    for (const tag of tagList) {
      audienceQuery += ' AND segment_tags LIKE ?';
      params.push(`%"${tag}"%`);
    }
  }
  if (filter.minSpent) {
    audienceQuery += ' AND total_spent >= ?';
    params.push(Number(filter.minSpent));
  }
  if (filter.maxSpent) {
    audienceQuery += ' AND total_spent <= ?';
    params.push(Number(filter.maxSpent));
  }
  if (filter.minOrders) {
    audienceQuery += ' AND order_count >= ?';
    params.push(Number(filter.minOrders));
  }
  if (filter.daysSinceLastOrder) {
    audienceQuery += " AND julianday('now') - julianday(last_order_date) >= ?";
    params.push(Number(filter.daysSinceLastOrder));
  }

  const audience = db.prepare(audienceQuery).all(...params);

  if (audience.length === 0) {
    return res.status(400).json({ error: 'No customers match this segment filter' });
  }

  // Step 2: Create the campaign
  const campaignResult = db.prepare(`
    INSERT INTO campaigns (name, channel, segment_filter, message_template, status, total_sent)
    VALUES (?, ?, ?, ?, 'sending', ?)
  `).run(name, channel, JSON.stringify(filter), message_template, audience.length);

  const campaignId = campaignResult.lastInsertRowid;

  // Step 3: Create individual communications and send to channel service
  const insertComm = db.prepare(`
    INSERT INTO communications (id, campaign_id, customer_id, channel, message, status)
    VALUES (?, ?, ?, ?, ?, 'sent')
  `);

  const channelUrl = process.env.CHANNEL_SERVICE_URL || 'http://localhost:3001';
  let sentCount = 0;

  const createComms = db.transaction(() => {
    for (const customer of audience) {
      const commId = uuidv4();

      // Personalize message: replace {{name}} with customer name
      const personalizedMsg = message_template
        .replace(/\{\{name\}\}/g, customer.name)
        .replace(/\{\{city\}\}/g, customer.city || '')
        .replace(/\{\{total_spent\}\}/g, customer.total_spent || 0);

      insertComm.run(commId, campaignId, customer.id, channel, personalizedMsg);
      sentCount++;

      // Send to channel service (fire and forget — non-blocking)
      fetch(`${channelUrl}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          communicationId: commId,
          recipient: channel === 'email' ? customer.email : customer.phone,
          message: personalizedMsg,
          channel: channel
        })
      }).catch(err => {
        console.error(`Failed to send to channel service for ${commId}:`, err.message);
      });
    }
  });

  createComms();

  // Update campaign status
  db.prepare("UPDATE campaigns SET status = 'sent' WHERE id = ?").run(campaignId);

  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId);

  res.status(201).json({
    campaign,
    audienceSize: audience.length,
    messagesSent: sentCount
  });
});

// ---- List all campaigns ----
router.get('/', (req, res) => {
  const campaigns = db.prepare(`
    SELECT * FROM campaigns ORDER BY created_at DESC
  `).all();

  // Parse segment_filter JSON
  const result = campaigns.map(c => ({
    ...c,
    segment_filter: JSON.parse(c.segment_filter || '{}')
  }));

  res.json({ campaigns: result });
});

// ---- Get campaign detail with its communications ----
router.get('/:id', (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);

  if (!campaign) {
    return res.status(404).json({ error: 'Campaign not found' });
  }

  campaign.segment_filter = JSON.parse(campaign.segment_filter || '{}');

  const communications = db.prepare(`
    SELECT comm.*, c.name as customer_name, c.email, c.phone
    FROM communications comm
    JOIN customers c ON comm.customer_id = c.id
    WHERE comm.campaign_id = ?
    ORDER BY comm.sent_at DESC
  `).all(req.params.id);

  // Compute funnel stats
  const funnel = {
    sent: communications.length,
    delivered: communications.filter(c => ['delivered', 'opened', 'clicked'].includes(c.status)).length,
    opened: communications.filter(c => ['opened', 'clicked'].includes(c.status)).length,
    clicked: communications.filter(c => c.status === 'clicked').length,
    failed: communications.filter(c => c.status === 'failed').length
  };

  res.json({ campaign, communications, funnel });
});

module.exports = router;
