// ============================================================
// analytics.js — Analytics Page Logic
// Loads campaign list and handles campaign drill-down details
// ============================================================

// Poll interval ID for real-time updates when modal is open
let pollInterval;

async function loadCampaigns() {
  const container = document.getElementById('campaigns-table');
  
  try {
    const data = await api.get('/campaigns');
    
    if (!data.campaigns || data.campaigns.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🚀</div>
          <p>No campaigns found. <a href="campaigns.html" class="text-accent">Create a campaign</a> to see analytics.</p>
        </div>
      `;
      return;
    }

    let html = `
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Channel</th>
              <th>Audience</th>
              <th>Sent</th>
              <th>Delivered</th>
              <th>Opened</th>
              <th>Clicked</th>
              <th>Failed</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
    `;

    const channelIcons = { whatsapp: '💬', sms: '📱', email: '📧', rcs: '✨' };

    for (const c of data.campaigns) {
      // Calculate rates for visual indicators
      const deliveryRate = c.total_sent > 0 ? (c.delivered / c.total_sent) * 100 : 0;
      
      html += `
        <tr style="cursor: pointer;" onclick="viewCampaign(${c.id})">
          <td style="font-weight: 600;">${c.name}</td>
          <td>${channelIcons[c.channel] || ''} <span style="text-transform: capitalize;">${c.channel}</span></td>
          <td>
            <div style="font-size: 0.8rem; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              ${JSON.stringify(c.segment_filter).replace(/[{}"\[\]]/g, '').replace(/:/g, ': ') || 'All Customers'}
            </div>
          </td>
          <td class="font-bold">${c.total_sent}</td>
          <td>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span>${c.delivered}</span>
              <div style="width: 40px; height: 4px; background: var(--bg-secondary); border-radius: 2px;">
                <div style="height: 100%; width: ${deliveryRate}%; background: var(--success); border-radius: 2px;"></div>
              </div>
            </div>
          </td>
          <td class="text-accent">${c.opened}</td>
          <td class="text-purple">${c.clicked}</td>
          <td class="${c.failed > 0 ? 'text-danger' : 'text-muted'}">${c.failed}</td>
          <td>${statusBadge(c.status)}</td>
          <td class="text-muted">${timeAgo(c.created_at)}</td>
        </tr>
      `;
    }

    html += '</tbody></table></div>';
    container.innerHTML = html;

  } catch (err) {
    container.innerHTML = '<div class="empty-state"><p class="text-danger">Failed to load campaigns</p></div>';
    showToast('Failed to load campaigns', 'error');
  }
}

async function viewCampaign(id) {
  openModal('campaign-modal');
  const body = document.getElementById('modal-campaign-body');
  body.innerHTML = '<div class="spinner"></div>';
  
  // Start polling for real-time updates (useful if campaign is currently sending)
  clearInterval(pollInterval);
  await fetchAndRenderCampaignDetails(id);
  
  // Poll every 3 seconds to show real-time delivery lifecycle
  pollInterval = setInterval(() => fetchAndRenderCampaignDetails(id), 3000);
}

async function fetchAndRenderCampaignDetails(id) {
  const body = document.getElementById('modal-campaign-body');
  
  // Only render if modal is still open
  if (!document.getElementById('campaign-modal').classList.contains('open')) {
    clearInterval(pollInterval);
    return;
  }
  
  try {
    const data = await api.get(`/campaigns/${id}`);
    const { campaign, communications, funnel } = data;
    
    document.getElementById('modal-campaign-name').textContent = campaign.name;
    document.getElementById('modal-campaign-meta').textContent = 
      `Sent ${formatDate(campaign.created_at)} via ${campaign.channel.toUpperCase()}`;
    
    // Calculate funnel percentages
    const sent = funnel.sent || 0;
    const deliveredPct = sent ? Math.round((funnel.delivered / sent) * 100) : 0;
    const openedPct = funnel.delivered ? Math.round((funnel.opened / funnel.delivered) * 100) : 0;
    const clickedPct = funnel.opened ? Math.round((funnel.clicked / funnel.opened) * 100) : 0;
    const failedPct = sent ? Math.round((funnel.failed / sent) * 100) : 0;
    
    // Render Funnel Visualization
    let funnelHtml = `
      <div class="mb-lg">
        <h4 style="margin-bottom: var(--space-md);">Delivery Funnel</h4>
        <div class="funnel">
          <div class="funnel-step">
            <div class="funnel-value">${sent}</div>
            <div class="funnel-bar sent" style="height: 100%;"></div>
            <div class="funnel-label">Sent</div>
          </div>
          <div class="funnel-step">
            <div class="funnel-value">${funnel.delivered} <span style="font-size:0.8rem; font-weight:normal; color:var(--text-muted)">(${deliveredPct}%)</span></div>
            <div class="funnel-bar delivered" style="height: ${Math.max(10, deliveredPct)}%;"></div>
            <div class="funnel-label">Delivered</div>
          </div>
          <div class="funnel-step">
            <div class="funnel-value">${funnel.opened} <span style="font-size:0.8rem; font-weight:normal; color:var(--text-muted)">(${openedPct}%)</span></div>
            <div class="funnel-bar opened" style="height: ${Math.max(10, (funnel.opened/sent)*100 || 0)}%;"></div>
            <div class="funnel-label">Opened</div>
          </div>
          <div class="funnel-step">
            <div class="funnel-value">${funnel.clicked} <span style="font-size:0.8rem; font-weight:normal; color:var(--text-muted)">(${clickedPct}%)</span></div>
            <div class="funnel-bar clicked" style="height: ${Math.max(10, (funnel.clicked/sent)*100 || 0)}%;"></div>
            <div class="funnel-label">Clicked</div>
          </div>
          <div class="funnel-step">
            <div class="funnel-value" style="color: var(--danger);">${funnel.failed}</div>
            <div class="funnel-bar failed" style="height: ${Math.max(10, failedPct)}%;"></div>
            <div class="funnel-label">Failed</div>
          </div>
        </div>
      </div>
    `;
    
    // Render message template
    let messageHtml = `
      <div class="grid-2 mb-lg">
        <div>
          <h4 style="margin-bottom: var(--space-md);">Message Template</h4>
          <div style="background: var(--bg-secondary); padding: var(--space-md); border-radius: var(--radius-md); border-left: 3px solid var(--accent); white-space: pre-wrap; font-size: 0.9rem;">${campaign.message_template}</div>
        </div>
        <div>
          <h4 style="margin-bottom: var(--space-md);">Audience Filter</h4>
          <pre style="background: var(--bg-card); padding: var(--space-md); border-radius: var(--radius-md); font-size: 0.8rem; overflow-x: auto; color: var(--text-secondary);">${JSON.stringify(campaign.segment_filter, null, 2)}</pre>
        </div>
      </div>
    `;
    
    // Render individual communications (limit to 50 for performance if list is huge)
    let commsHtml = '<h4 style="margin-bottom: var(--space-md);">Individual Communications</h4>';
    
    if (communications.length === 0) {
      commsHtml += '<p class="text-muted">No messages sent yet.</p>';
    } else {
      const displayComms = communications.slice(0, 50);
      
      commsHtml += `
        <div class="table-container" style="max-height: 400px; overflow-y: auto;">
          <table>
            <thead style="position: sticky; top: 0; z-index: 10;">
              <tr>
                <th>Customer</th>
                <th>Status</th>
                <th>Latest Update</th>
                <th>Message View</th>
              </tr>
            </thead>
            <tbody>
              ${displayComms.map(c => {
                let latestTime = c.sent_at;
                if (c.status === 'delivered') latestTime = c.delivered_at;
                if (c.status === 'opened') latestTime = c.opened_at;
                if (c.status === 'clicked') latestTime = c.clicked_at;
                
                return `
                  <tr>
                    <td>
                      <div style="font-weight: 600;">${c.customer_name}</div>
                      <div style="font-size: 0.8rem; color: var(--text-muted);">${c.channel === 'email' ? c.email : c.phone}</div>
                    </td>
                    <td>${statusBadge(c.status)}</td>
                    <td class="text-muted">${timeAgo(latestTime)}</td>
                    <td style="max-width: 250px;">
                      <div style="font-size: 0.8rem; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${c.message}">
                        ${c.message}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
      
      if (communications.length > 50) {
        commsHtml += `<p class="text-center text-muted mt-sm" style="font-size: 0.8rem;">Showing first 50 of ${communications.length} records</p>`;
      }
    }
    
    body.innerHTML = funnelHtml + messageHtml + commsHtml;
    
    // If campaign is fully delivered/failed and all opens/clicks likely processed, stop polling
    // (In reality, we'd keep polling or use WebSockets, but for this demo, stop after a few mins)
    const isSending = communications.some(c => c.status === 'sent' || c.status === 'delivered' || c.status === 'opened');
    if (!isSending) {
      clearInterval(pollInterval);
    }
    
  } catch (err) {
    if (body.innerHTML.includes('spinner')) {
      body.innerHTML = '<p class="text-danger text-center">Failed to load campaign details</p>';
    }
    clearInterval(pollInterval);
  }
}

function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  if (id === 'campaign-modal') {
    clearInterval(pollInterval);
  }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', loadCampaigns);
