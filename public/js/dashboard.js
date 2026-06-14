// ============================================================
// dashboard.js — Dashboard Page Logic
// Fetches analytics data and renders the dashboard
// ============================================================

async function loadDashboard() {
  try {
    const data = await api.get('/analytics/overview');

    // Update metric cards
    document.getElementById('metric-customers').textContent = data.customers;
    document.getElementById('metric-campaigns').textContent = data.campaigns;
    document.getElementById('metric-messages').textContent = data.messages.sent;
    document.getElementById('metric-revenue').textContent = formatCurrency(data.totalRevenue);

    // Render delivery performance rates
    renderPerformance(data.messages);

    // Render segment distribution
    renderSegments(data.segmentDistribution);

    // Render recent campaigns
    renderRecentCampaigns(data.recentCampaigns);

    // Render top cities
    renderCities(data.topCities);

  } catch (err) {
    showToast('Failed to load dashboard data', 'error');
    console.error(err);
  }
}

function renderPerformance(messages) {
  const container = document.getElementById('performance-rates');

  if (messages.sent === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="text-muted">Send your first campaign to see delivery performance</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div style="display: flex; gap: 16px; flex-wrap: wrap;">
      <div style="flex: 1; text-align: center; padding: 16px; background: var(--bg-secondary); border-radius: var(--radius-md);">
        <div style="font-size: 2rem; font-weight: 800; color: var(--success);">${messages.deliveryRate}%</div>
        <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 1px;">Delivery Rate</div>
      </div>
      <div style="flex: 1; text-align: center; padding: 16px; background: var(--bg-secondary); border-radius: var(--radius-md);">
        <div style="font-size: 2rem; font-weight: 800; color: var(--accent);">${messages.openRate}%</div>
        <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 1px;">Open Rate</div>
      </div>
      <div style="flex: 1; text-align: center; padding: 16px; background: var(--bg-secondary); border-radius: var(--radius-md);">
        <div style="font-size: 2rem; font-weight: 800; color: var(--purple);">${messages.clickRate}%</div>
        <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 1px;">Click Rate</div>
      </div>
    </div>
    <div style="margin-top: 16px; display: flex; gap: 12px; font-size: 0.8rem; color: var(--text-secondary);">
      <span>📤 ${messages.sent} sent</span>
      <span>✅ ${messages.delivered} delivered</span>
      <span>👁️ ${messages.opened} opened</span>
      <span>🖱️ ${messages.clicked} clicked</span>
      <span>❌ ${messages.failed} failed</span>
    </div>
  `;
}

function renderSegments(distribution) {
  const container = document.getElementById('segment-dist');

  if (!distribution || Object.keys(distribution).length === 0) {
    container.innerHTML = '<p class="text-muted text-center">No segments found</p>';
    return;
  }

  // Sort by count
  const sorted = Object.entries(distribution).sort((a, b) => b[1] - a[1]);
  const maxCount = sorted[0][1];

  let html = '<div style="display: flex; flex-direction: column; gap: 12px;">';

  for (const [tag, count] of sorted) {
    const width = Math.round((count / maxCount) * 100);
    const colors = {
      'high-spender': 'var(--accent)',
      'frequent-buyer': 'var(--success)',
      'at-risk': 'var(--danger)',
      'loyal': 'var(--success)',
      'new': 'var(--info)',
      'one-time': 'var(--purple)',
      'low-spender': 'var(--danger)',
      'recent': 'var(--info)'
    };
    const color = colors[tag] || 'var(--text-secondary)';

    html += `
      <div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span style="font-size: 0.8rem; font-weight: 600; color: ${color};">${tag}</span>
          <span style="font-size: 0.8rem; color: var(--text-muted);">${count}</span>
        </div>
        <div style="height: 6px; background: var(--bg-secondary); border-radius: 3px; overflow: hidden;">
          <div style="height: 100%; width: ${width}%; background: ${color}; border-radius: 3px; transition: width 1s ease;"></div>
        </div>
      </div>
    `;
  }

  html += '</div>';
  container.innerHTML = html;
}

function renderRecentCampaigns(campaigns) {
  const container = document.getElementById('recent-campaigns');

  if (!campaigns || campaigns.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🚀</div>
        <p>No campaigns yet. <a href="campaigns.html" class="text-accent">Create your first campaign</a></p>
      </div>
    `;
    return;
  }

  let html = `
    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>Campaign</th>
            <th>Channel</th>
            <th>Sent</th>
            <th>Delivered</th>
            <th>Opened</th>
            <th>Status</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
  `;

  for (const c of campaigns) {
    const channelIcons = { whatsapp: '💬', sms: '📱', email: '📧', rcs: '✨' };
    html += `
      <tr>
        <td style="font-weight: 600;">${c.name}</td>
        <td>${channelIcons[c.channel] || ''} ${c.channel}</td>
        <td>${c.total_sent}</td>
        <td class="text-success">${c.delivered}</td>
        <td class="text-accent">${c.opened}</td>
        <td>${statusBadge(c.status)}</td>
        <td class="text-muted">${formatDate(c.created_at)}</td>
      </tr>
    `;
  }

  html += '</tbody></table></div>';
  container.innerHTML = html;
}

function renderCities(cities) {
  const container = document.getElementById('top-cities');

  if (!cities || cities.length === 0) {
    container.innerHTML = '<p class="text-muted text-center">No city data</p>';
    return;
  }

  const maxCount = cities[0].count;

  let html = '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px;">';

  for (const city of cities) {
    const width = Math.round((city.count / maxCount) * 100);
    html += `
      <div style="background: var(--bg-secondary); padding: 16px; border-radius: var(--radius-md); border: 1px solid var(--border);">
        <div style="font-weight: 700; margin-bottom: 4px;">🏙️ ${city.city}</div>
        <div style="font-size: 0.8rem; color: var(--text-muted);">${city.count} customers • ${formatCurrency(city.revenue)} revenue</div>
        <div style="height: 4px; background: var(--bg-card); border-radius: 2px; margin-top: 8px; overflow: hidden;">
          <div style="height: 100%; width: ${width}%; background: var(--accent); border-radius: 2px;"></div>
        </div>
      </div>
    `;
  }

  html += '</div>';
  container.innerHTML = html;
}

// Load dashboard when page loads
document.addEventListener('DOMContentLoaded', loadDashboard);
