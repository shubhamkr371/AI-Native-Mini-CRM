// ============================================================
// ai.js — AI Integration Routes (OpenAI)
// POST /api/ai/suggest-segment — AI suggests audience filters
// POST /api/ai/draft-message   — AI drafts a campaign message
// POST /api/ai/chat            — AI assistant for natural language
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db');

// ---- Initialize OpenAI (only if API key is provided) ----
let openai = null;

function getOpenAI() {
  if (openai) return openai;

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === 'your_openai_api_key_here') {
    return null;
  }

  const OpenAI = require('openai');
  openai = new OpenAI({ apiKey });
  return openai;
}

// ---- Helper: call OpenAI with a system prompt ----
async function askAI(systemPrompt, userMessage) {
  const client = getOpenAI();
  if (!client) return null;

  try {
    const response = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
      ],
      temperature: 0.7,
      max_tokens: 1000
    });

    return response.choices[0].message.content;
  } catch (err) {
    console.error('OpenAI API error:', err.message);
    return null;
  }
}

// ---- Suggest Segment ----
// Input: { goal: "re-engage lapsed customers" }
// Output: { filters: {...}, explanation: "..." }
router.post('/suggest-segment', async (req, res) => {
  const { goal } = req.body;

  if (!goal) {
    return res.status(400).json({ error: 'Please provide a goal' });
  }

  // Get available tags and cities for context
  const tags = db.prepare('SELECT DISTINCT segment_tags FROM customers').all();
  const allTags = new Set();
  for (const t of tags) {
    JSON.parse(t.segment_tags || '[]').forEach(tag => allTags.add(tag));
  }

  const cities = db.prepare('SELECT DISTINCT city FROM customers WHERE city IS NOT NULL').all()
    .map(c => c.city);

  const systemPrompt = `You are a CRM AI assistant for "Aurix Fashion", a fashion brand.
Available segment tags: ${[...allTags].join(', ')}
Available cities: ${cities.join(', ')}

Given a marketing goal, suggest filter criteria. Respond ONLY with valid JSON:
{
  "filters": {
    "tags": ["tag1"],
    "city": "City" or null,
    "minSpent": number or null,
    "maxSpent": number or null,
    "minOrders": number or null,
    "daysSinceLastOrder": number or null
  },
  "explanation": "Brief explanation of why these filters match the goal"
}`;

  const aiResponse = await askAI(systemPrompt, goal);

  if (!aiResponse) {
    // Fallback: suggest predefined segments based on keywords
    const fallback = getFallbackSegment(goal);
    return res.json({ ...fallback, source: 'fallback' });
  }

  try {
    const parsed = JSON.parse(aiResponse);
    res.json({ ...parsed, source: 'ai' });
  } catch {
    res.json({
      filters: {},
      explanation: aiResponse,
      source: 'ai'
    });
  }
});

// ---- Draft Message ----
// Input: { channel, audience_description, campaign_goal, brand_tone }
router.post('/draft-message', async (req, res) => {
  const { channel, audience_description, campaign_goal, brand_tone } = req.body;

  if (!channel || !campaign_goal) {
    return res.status(400).json({ error: 'channel and campaign_goal are required' });
  }

  const channelLimits = {
    sms: '160 characters max',
    whatsapp: '1000 characters, can use emojis and formatting',
    email: 'Subject line + body, can be longer',
    rcs: '500 characters, can use rich formatting'
  };

  const systemPrompt = `You are a copywriter for "Aurix Fashion", a trendy Indian fashion brand.
Write a ${channel} message for a marketing campaign.
Channel constraints: ${channelLimits[channel] || 'standard message'}
Use {{name}} as placeholder for the customer's name.
Brand voice: ${brand_tone || 'friendly, modern, and exciting'}

Respond ONLY with valid JSON:
{
  "message": "The drafted message text",
  "subject": "Email subject line (only for email channel, null otherwise)"
}`;

  const userMsg = `Goal: ${campaign_goal}
Audience: ${audience_description || 'general customers'}`;

  const aiResponse = await askAI(systemPrompt, userMsg);

  if (!aiResponse) {
    // Fallback templates
    const fallback = getFallbackMessage(channel, campaign_goal);
    return res.json({ ...fallback, source: 'fallback' });
  }

  try {
    const parsed = JSON.parse(aiResponse);
    res.json({ ...parsed, source: 'ai' });
  } catch {
    res.json({ message: aiResponse, subject: null, source: 'ai' });
  }
});

// ---- AI Chat Assistant ----
// Input: { message: "natural language query" }
router.post('/chat', async (req, res) => {
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  // Gather context about current data
  const customerCount = db.prepare('SELECT COUNT(*) as count FROM customers').get().count;
  const campaignCount = db.prepare('SELECT COUNT(*) as count FROM campaigns').get().count;
  const topCities = db.prepare(`
    SELECT city, COUNT(*) as count FROM customers
    WHERE city IS NOT NULL
    GROUP BY city ORDER BY count DESC LIMIT 5
  `).all();

  const tags = db.prepare('SELECT DISTINCT segment_tags FROM customers').all();
  const allTags = new Set();
  for (const t of tags) {
    JSON.parse(t.segment_tags || '[]').forEach(tag => allTags.add(tag));
  }

  const systemPrompt = `You are an AI assistant for "Aurix Fashion" CRM.
Current data: ${customerCount} customers, ${campaignCount} campaigns.
Available segment tags: ${[...allTags].join(', ')}
Top cities: ${topCities.map(c => `${c.city} (${c.count})`).join(', ')}

You help marketers with:
1. Suggesting customer segments based on goals
2. Drafting campaign messages
3. Analyzing campaign performance
4. Answering questions about their customer data

If the user wants to create a segment, respond with JSON containing "action": "segment" and "filters".
If the user wants to draft a message, respond with JSON containing "action": "draft" and "message".
Otherwise, respond with helpful text.

Always be concise, actionable, and specific to the fashion industry.
Format your response as JSON: { "action": "chat|segment|draft", "response": "text", "data": {} }`;

  const aiResponse = await askAI(systemPrompt, message);

  if (!aiResponse) {
    // Fallback: simple pattern matching
    const fallback = getFallbackChat(message);
    return res.json({ ...fallback, source: 'fallback' });
  }

  try {
    const parsed = JSON.parse(aiResponse);
    res.json({ ...parsed, source: 'ai' });
  } catch {
    res.json({ action: 'chat', response: aiResponse, source: 'ai' });
  }
});

// ---- Check if AI is available ----
router.get('/status', (req, res) => {
  const client = getOpenAI();
  res.json({
    available: client !== null,
    model: 'gpt-4o-mini'
  });
});

// ============================================================
// Fallback Functions (when no OpenAI key is configured)
// ============================================================

function getFallbackSegment(goal) {
  const lower = goal.toLowerCase();

  if (lower.includes('lapsed') || lower.includes('inactive') || lower.includes('re-engage')) {
    return {
      filters: { tags: ['at-risk'], daysSinceLastOrder: 60 },
      explanation: 'Customers tagged as at-risk who haven\'t ordered in 60+ days'
    };
  }
  if (lower.includes('high') || lower.includes('vip') || lower.includes('premium')) {
    return {
      filters: { tags: ['high-spender'], minSpent: 15000 },
      explanation: 'High-spending VIP customers with ₹15,000+ lifetime spend'
    };
  }
  if (lower.includes('new') || lower.includes('welcome') || lower.includes('first')) {
    return {
      filters: { tags: ['new'], maxOrders: 1 },
      explanation: 'New customers with only 1 order — perfect for a welcome series'
    };
  }
  if (lower.includes('loyal') || lower.includes('frequent') || lower.includes('repeat')) {
    return {
      filters: { tags: ['loyal', 'frequent-buyer'], minOrders: 3 },
      explanation: 'Loyal, frequent buyers with 3+ orders'
    };
  }

  return {
    filters: {},
    explanation: 'Showing all customers. Try describing your goal more specifically (e.g., "re-engage lapsed customers" or "target high spenders")'
  };
}

function getFallbackMessage(channel, goal) {
  const templates = {
    whatsapp: `Hey {{name}}! 🎉 We have something special for you at Aurix Fashion. ${goal}. Check it out now! 👉 [link]`,
    sms: `Hi {{name}}, Aurix Fashion: ${goal}. Shop now: [link]`,
    email: `Hi {{name}},\n\nWe hope you're doing well! ${goal}.\n\nExplore our latest collection and find something you'll love.\n\nWarm regards,\nTeam Aurix Fashion`,
    rcs: `Hey {{name}}! ✨ ${goal} at Aurix Fashion. Tap to explore our latest styles! 🛍️`
  };

  return {
    message: templates[channel] || templates.whatsapp,
    subject: channel === 'email' ? `{{name}}, something special from Aurix Fashion` : null
  };
}

function getFallbackChat(message) {
  const lower = message.toLowerCase();

  if (lower.includes('segment') || lower.includes('audience') || lower.includes('target')) {
    return {
      action: 'chat',
      response: 'I can help you create segments! Try going to the Campaign Builder and use filters like city, spend range, or tags (high-spender, at-risk, loyal, new). You can also describe your goal and I\'ll suggest filters.'
    };
  }
  if (lower.includes('campaign') || lower.includes('message') || lower.includes('send')) {
    return {
      action: 'chat',
      response: 'To create a campaign, go to the Campaign Builder page. Choose your audience, pick a channel (WhatsApp, SMS, Email, RCS), write your message, and hit send! I can draft messages for you too.'
    };
  }
  if (lower.includes('analytics') || lower.includes('performance') || lower.includes('stats')) {
    return {
      action: 'chat',
      response: 'Check the Analytics page to see campaign performance — delivery rates, open rates, and click-through rates. Each campaign shows a funnel from sent → delivered → opened → clicked.'
    };
  }

  return {
    action: 'chat',
    response: 'I\'m your Aurix CRM assistant! I can help you:\n• **Create segments** — describe your target audience\n• **Draft messages** — tell me the campaign goal and channel\n• **Analyze campaigns** — check performance and insights\n\nWhat would you like to do?'
  };
}

module.exports = router;
