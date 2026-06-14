# Aurix AI-Native CRM

A stunning, intelligent Mini CRM designed for modern brands to segment shoppers, craft personalized messages with AI, and track campaign performance.

## Features

- **Dynamic Dashboard**: Track high-level metrics, revenue, and campaign performance funnels.
- **Audience Segmentation**: Filter shoppers by city, spending habits, order counts, and tags.
- **AI-Powered Workflow**:
  - **Ask AI**: Describe a marketing goal and AI automatically sets the right audience filters.
  - **Draft with AI**: Automatically write channel-specific messages based on brand tone and campaign goals.
  - **AI Assistant**: A floating chat widget available on all pages to answer questions about your data and help you navigate the CRM.
- **Callback-driven Delivery Loop**: Realistically simulates message delivery across different channels (WhatsApp, SMS, Email, RCS) with a separate channel-service mimicking real webhook-based architectures.

## Architecture

1. **CRM Server (Port 3000)**: Serves the Express API, SQLite database, and static frontend.
2. **Channel Service (Port 3001)**: A standalone stub service that accepts outgoing messages and simulates asynchronous callbacks (delivered, opened, clicked) back to the CRM webhooks.

## Getting Started

### Prerequisites
- Node.js (v18+)

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Configuration
Copy the template to create your `.env` file:
```bash
cp .env.example .env
```
*(Optional)* Add your `OPENAI_API_KEY` to enable true AI features. Without a key, the system seamlessly uses intelligent rule-based fallbacks.

### 3. Seed Database
Generate realistic mock shoppers and order histories:
```bash
npm run seed
```

### 4. Start Services
Run both the CRM server and Channel Service simultaneously:
```bash
npm run dev
```

### 5. Access the App
Open your browser and navigate to: [http://localhost:3000](http://localhost:3000)

## Tech Stack
- **Frontend**: Pure HTML, Vanilla CSS (Custom Design System), Vanilla JS (No build tools needed)
- **Backend**: Node.js, Express.js
- **Database**: SQLite3 (`better-sqlite3`)
- **AI Integration**: OpenAI API (GPT-4o-mini)
