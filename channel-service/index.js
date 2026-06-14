// ============================================================
// Channel Service — Stub Message Delivery Service
// Accepts messages from CRM, simulates delivery, sends callbacks
// This is a SEPARATE service from the CRM (runs on port 3001)
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const { simulateDelivery } = require('./simulator');

const app = express();
const PORT = process.env.CHANNEL_PORT || 3001;
const CRM_CALLBACK_URL = process.env.CRM_CALLBACK_URL || 'http://localhost:3000/api/webhooks/status';

app.use(cors());
app.use(express.json());

// Track active simulations for monitoring
let activeSimulations = 0;
let totalProcessed = 0;

// ---- Accept a message for delivery ----
// Called by CRM when a campaign sends messages
app.post('/send', (req, res) => {
  const { communicationId, recipient, message, channel } = req.body;

  if (!communicationId || !recipient || !message || !channel) {
    return res.status(400).json({ error: 'communicationId, recipient, message, and channel are required' });
  }

  // Accept the message immediately (async processing)
  res.json({ accepted: true, communicationId });

  // Simulate delivery in the background (non-blocking)
  activeSimulations++;
  console.log(`📨 Accepted: ${communicationId.slice(0, 8)}... → ${channel} → ${recipient}`);

  simulateDelivery(communicationId, channel, CRM_CALLBACK_URL)
    .catch(err => console.error(`Simulation error: ${err.message}`))
    .finally(() => {
      activeSimulations--;
      totalProcessed++;
    });
});

// ---- Health check ----
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'aurix-channel-service',
    activeSimulations,
    totalProcessed,
    timestamp: new Date().toISOString()
  });
});

// ---- Start Server ----
app.listen(PORT, () => {
  console.log(`\n📡 Channel Service running on http://localhost:${PORT}`);
  console.log(`🔗 CRM Callback URL: ${CRM_CALLBACK_URL}`);
  console.log('');
});
