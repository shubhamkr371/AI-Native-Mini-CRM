// ============================================================
// simulator.js — Message Delivery Simulator
// Simulates realistic delivery lifecycle with random delays
// and failure rates for different channels
// ============================================================

// Channel-specific delivery characteristics
const CHANNEL_CONFIG = {
  whatsapp: { deliveryRate: 0.92, openRate: 0.75, clickRate: 0.30, minDelay: 500, maxDelay: 3000 },
  sms:      { deliveryRate: 0.95, openRate: 0.90, clickRate: 0.15, minDelay: 300, maxDelay: 2000 },
  email:    { deliveryRate: 0.88, openRate: 0.45, clickRate: 0.20, minDelay: 1000, maxDelay: 5000 },
  rcs:      { deliveryRate: 0.85, openRate: 0.65, clickRate: 0.25, minDelay: 500, maxDelay: 4000 }
};

// Random delay between min and max milliseconds
function randomDelay(min, max) {
  return Math.floor(Math.random() * (max - min)) + min;
}

// Simulate the full lifecycle of a message delivery
async function simulateDelivery(communicationId, channel, callbackUrl) {
  const config = CHANNEL_CONFIG[channel] || CHANNEL_CONFIG.whatsapp;

  // ---- Step 1: Delivery (or failure) ----
  await sleep(randomDelay(config.minDelay, config.maxDelay));

  const isDelivered = Math.random() < config.deliveryRate;

  if (!isDelivered) {
    // Message failed to deliver
    await sendCallback(callbackUrl, communicationId, 'failed');
    console.log(`  ❌ ${communicationId.slice(0, 8)}... → FAILED`);
    return;
  }

  await sendCallback(callbackUrl, communicationId, 'delivered');
  console.log(`  ✅ ${communicationId.slice(0, 8)}... → delivered`);

  // ---- Step 2: Open (after a delay) ----
  const isOpened = Math.random() < config.openRate;

  if (isOpened) {
    await sleep(randomDelay(2000, 15000));  // 2-15 seconds to open
    await sendCallback(callbackUrl, communicationId, 'opened');
    console.log(`  👁️ ${communicationId.slice(0, 8)}... → opened`);

    // ---- Step 3: Click (after another delay) ----
    const isClicked = Math.random() < config.clickRate;

    if (isClicked) {
      await sleep(randomDelay(3000, 20000));  // 3-20 seconds to click
      await sendCallback(callbackUrl, communicationId, 'clicked');
      console.log(`  🖱️ ${communicationId.slice(0, 8)}... → clicked`);
    }
  }
}

// Send a status callback to the CRM
async function sendCallback(callbackUrl, communicationId, status) {
  try {
    const response = await fetch(callbackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        communicationId,
        status,
        timestamp: new Date().toISOString()
      })
    });

    if (!response.ok) {
      console.error(`  ⚠️ Callback failed for ${communicationId}: HTTP ${response.status}`);
    }
  } catch (err) {
    console.error(`  ⚠️ Callback error for ${communicationId}: ${err.message}`);
  }
}

// Simple sleep helper
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { simulateDelivery };
