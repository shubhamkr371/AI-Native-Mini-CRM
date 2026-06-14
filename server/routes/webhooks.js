// ============================================================
// webhooks.js — Channel Callback Receipt API
// POST /api/webhooks/status — receive delivery status updates
//   from the Channel Service
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db');

// ---- Receive status callback from Channel Service ----
// Expected body: { communicationId, status, timestamp }
// Valid statuses: delivered, failed, opened, read, clicked
router.post('/status', (req, res) => {
  const { communicationId, status, timestamp } = req.body;

  if (!communicationId || !status) {
    return res.status(400).json({ error: 'communicationId and status are required' });
  }

  // Find the communication
  const comm = db.prepare('SELECT * FROM communications WHERE id = ?').get(communicationId);

  if (!comm) {
    return res.status(404).json({ error: 'Communication not found' });
  }

  // Define the valid status progression
  // A message can only move forward in the lifecycle
  const statusOrder = ['sent', 'delivered', 'opened', 'read', 'clicked', 'failed'];
  const currentIndex = statusOrder.indexOf(comm.status);
  const newIndex = statusOrder.indexOf(status);

  // Skip if the status is invalid or going backwards (except failed can happen anytime)
  if (status !== 'failed' && newIndex <= currentIndex) {
    return res.json({ message: 'Status already progressed past this point', current: comm.status });
  }

  const ts = timestamp || new Date().toISOString();

  // Update the communication record
  const updateComm = db.transaction(() => {
    // Update communication status and timestamp
    if (status === 'delivered') {
      db.prepare('UPDATE communications SET status = ?, delivered_at = ? WHERE id = ?')
        .run(status, ts, communicationId);
    } else if (status === 'opened' || status === 'read') {
      db.prepare('UPDATE communications SET status = ?, opened_at = ? WHERE id = ?')
        .run('opened', ts, communicationId);
    } else if (status === 'clicked') {
      db.prepare('UPDATE communications SET status = ?, clicked_at = ? WHERE id = ?')
        .run(status, ts, communicationId);
    } else if (status === 'failed') {
      db.prepare('UPDATE communications SET status = ? WHERE id = ?')
        .run(status, communicationId);
    }

    // Update campaign aggregate counters
    // We recalculate from communications to avoid race conditions
    const campaignId = comm.campaign_id;
    const stats = db.prepare(`
      SELECT
        COUNT(*) as total_sent,
        SUM(CASE WHEN status IN ('delivered','opened','read','clicked') THEN 1 ELSE 0 END) as delivered,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
        SUM(CASE WHEN status IN ('opened','read','clicked') THEN 1 ELSE 0 END) as opened,
        SUM(CASE WHEN status = 'clicked' THEN 1 ELSE 0 END) as clicked
      FROM communications
      WHERE campaign_id = ?
    `).get(campaignId);

    db.prepare(`
      UPDATE campaigns SET
        total_sent = ?, delivered = ?, failed = ?, opened = ?, clicked = ?
      WHERE id = ?
    `).run(stats.total_sent, stats.delivered, stats.failed, stats.opened, stats.clicked, campaignId);
  });

  updateComm();

  res.json({ message: 'Status updated', communicationId, status });
});

module.exports = router;
