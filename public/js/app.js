// ============================================================
// app.js — Shared Utilities & Navigation
// Loaded on every page. Handles API calls, toasts, nav state.
// ============================================================

const API_BASE = window.location.origin + '/api';

// ---- API Helper ----
// Makes fetch calls to our backend, returns parsed JSON
async function api(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const config = {
    headers: { 'Content-Type': 'application/json' },
    ...options
  };

  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }

  try {
    const response = await fetch(url, config);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Something went wrong');
    }

    return data;
  } catch (err) {
    console.error(`API Error [${endpoint}]:`, err);
    throw err;
  }
}

// Shorthand methods
api.get = (endpoint) => api(endpoint);
api.post = (endpoint, body) => api(endpoint, { method: 'POST', body });

// ---- Toast Notifications ----
function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  // Auto-remove after 4 seconds
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100px)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ---- Format Currency (INR) ----
function formatCurrency(amount) {
  return '₹' + Number(amount).toLocaleString('en-IN');
}

// ---- Format Date ----
function formatDate(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---- Format Relative Time ----
function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const seconds = Math.floor((Date.now() - new Date(dateStr)) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

// ---- Generate Tag Badge HTML ----
function tagBadge(tag) {
  const colors = {
    'high-spender': 'amber',
    'frequent-buyer': 'green',
    'at-risk': 'red',
    'loyal': 'green',
    'new': 'blue',
    'one-time': 'purple',
    'low-spender': 'red',
    'recent': 'blue'
  };
  const color = colors[tag] || 'blue';
  return `<span class="tag tag-${color}">${tag}</span>`;
}

// ---- Status Badge ----
function statusBadge(status) {
  const icons = {
    sent: '📤', delivered: '✅', opened: '👁️',
    clicked: '🖱️', failed: '❌', draft: '📝', sending: '⏳'
  };
  return `<span class="status-${status}">${icons[status] || ''} ${status}</span>`;
}

// ---- Set Active Navigation ----
function setActiveNav() {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(link => {
    const href = link.getAttribute('href');
    if (href === currentPage || (currentPage === '' && href === 'index.html')) {
      link.classList.add('active');
    }
  });
}

// ---- Generate Sidebar HTML ----
function renderSidebar() {
  return `
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-brand">
        <h1>Aurix</h1>
        <span>AI-Powered CRM</span>
      </div>
      <ul class="nav-links">
        <li><a href="index.html"><span class="nav-icon">📊</span><span>Dashboard</span></a></li>
        <li><a href="customers.html"><span class="nav-icon">👥</span><span>Customers</span></a></li>
        <li><a href="campaigns.html"><span class="nav-icon">🚀</span><span>Campaigns</span></a></li>
        <li><a href="analytics.html"><span class="nav-icon">📈</span><span>Analytics</span></a></li>
      </ul>
    </aside>
  `;
}

// ---- Generate AI Chat Panel HTML ----
function renderAIPanel() {
  return `
    <div class="ai-panel" id="ai-panel">
      <button class="ai-toggle" id="ai-toggle" title="AI Assistant">🤖</button>
      <div class="ai-chat-box" id="ai-chat-box">
        <div class="ai-chat-header">
          <div class="ai-dot"></div>
          <h3>Aurix AI Assistant</h3>
        </div>
        <div class="ai-messages" id="ai-messages">
          <div class="ai-message bot">
            👋 Hi! I'm your AI assistant. I can help you:
            <br>• <b>Create segments</b> — "find high spenders in Mumbai"
            <br>• <b>Draft messages</b> — "write a WhatsApp promo"
            <br>• <b>Analyze data</b> — "how are campaigns doing?"
          </div>
        </div>
        <div class="ai-chat-input">
          <input type="text" id="ai-input" placeholder="Ask me anything..." />
          <button id="ai-send">→</button>
        </div>
      </div>
    </div>
  `;
}

// ---- Initialize AI Chat ----
function initAIChat() {
  const toggle = document.getElementById('ai-toggle');
  const chatBox = document.getElementById('ai-chat-box');
  const input = document.getElementById('ai-input');
  const sendBtn = document.getElementById('ai-send');

  if (!toggle) return;

  toggle.addEventListener('click', () => {
    chatBox.classList.toggle('open');
    if (chatBox.classList.contains('open')) {
      input.focus();
    }
  });

  const sendMessage = async () => {
    const message = input.value.trim();
    if (!message) return;

    // Add user message
    addAIMessage(message, 'user');
    input.value = '';

    // Show typing indicator
    const typingId = addAIMessage('Thinking...', 'bot');

    try {
      const response = await api.post('/ai/chat', { message });
      // Remove typing indicator
      document.getElementById(typingId)?.remove();

      const text = response.response || response.message || JSON.stringify(response);
      addAIMessage(text, 'bot');
    } catch (err) {
      document.getElementById(typingId)?.remove();
      addAIMessage('Sorry, I encountered an error. Please try again.', 'bot');
    }
  };

  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
  });
}

function addAIMessage(text, type) {
  const container = document.getElementById('ai-messages');
  const msg = document.createElement('div');
  const id = 'msg-' + Date.now();
  msg.id = id;
  msg.className = `ai-message ${type}`;
  // Support markdown-like bold
  msg.innerHTML = text.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  container.appendChild(msg);
  container.scrollTop = container.scrollHeight;
  return id;
}

// ---- Page initialization ----
document.addEventListener('DOMContentLoaded', () => {
  setActiveNav();
  initAIChat();
});
