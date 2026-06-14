// ============================================================
// campaigns.js — Campaign Builder Logic
// Handles the 3-step wizard, audience preview, and AI integration
// ============================================================

let currentStep = 1;
let selectedChannel = 'whatsapp';
let currentAudienceSize = 0;
let aiSuggestedFilters = null;
let previewTimeout;

// ---- Initialize ----
document.addEventListener('DOMContentLoaded', async () => {
  // Load city options for filter
  try {
    const data = await api.get('/analytics/overview');
    const citySelect = document.getElementById('filter-city');
    data.topCities.forEach(c => {
      const option = document.createElement('option');
      option.value = c.city;
      option.textContent = c.city;
      citySelect.appendChild(option);
    });
  } catch (err) {
    console.error('Failed to load cities');
  }

  // Initial preview
  previewAudience();
});

// ---- Wizard Navigation ----
function goToStep(step) {
  // Validation before moving forward
  if (step === 2) {
    const name = document.getElementById('campaign-name').value;
    if (!name) {
      showToast('Please enter a campaign name', 'error');
      return;
    }
    if (currentAudienceSize === 0) {
      showToast('Your selected audience is empty', 'error');
      return;
    }
  }

  if (step === 3) {
    const msg = document.getElementById('message-body').value;
    if (!msg) {
      showToast('Please enter a message', 'error');
      return;
    }
    
    // Prepare review screen
    document.getElementById('review-name').textContent = document.getElementById('campaign-name').value;
    document.getElementById('review-channel').textContent = selectedChannel;
    document.getElementById('review-count').textContent = currentAudienceSize;
    document.getElementById('review-message').textContent = msg;
  }

  // Update UI
  document.querySelectorAll('.step-content').forEach(el => el.classList.remove('active'));
  document.getElementById(`step-${step}`).classList.add('active');

  document.querySelectorAll('.wizard-step').forEach((el, index) => {
    el.classList.remove('active', 'completed');
    if (index + 1 < step) el.classList.add('completed');
    if (index + 1 === step) el.classList.add('active');
  });

  currentStep = step;
}

// ---- Step 1: Audience Preview ----
function getFilterValues() {
  const filters = {};
  
  const city = document.getElementById('filter-city').value;
  if (city) filters.city = city;
  
  const tagsStr = document.getElementById('filter-tags').value;
  if (tagsStr) {
    filters.tags = tagsStr.split(',').map(t => t.trim()).filter(Boolean);
  }
  
  const minSpent = document.getElementById('filter-min-spent').value;
  if (minSpent) filters.minSpent = Number(minSpent);
  
  const daysInactive = document.getElementById('filter-days-inactive').value;
  if (daysInactive) filters.daysSinceLastOrder = Number(daysInactive);
  
  return filters;
}

function previewAudience() {
  clearTimeout(previewTimeout);
  
  previewTimeout = setTimeout(async () => {
    document.getElementById('audience-stats').style.display = 'none';
    document.getElementById('audience-loading').style.display = 'block';
    
    const filters = getFilterValues();
    const queryParams = new URLSearchParams();
    
    if (filters.city) queryParams.append('city', filters.city);
    if (filters.tags && filters.tags.length > 0) queryParams.append('tags', filters.tags.join(','));
    if (filters.minSpent) queryParams.append('minSpent', filters.minSpent);
    if (filters.daysSinceLastOrder) queryParams.append('daysSinceLastOrder', filters.daysSinceLastOrder);
    
    try {
      const data = await api.get(`/segments/preview?${queryParams.toString()}`);
      
      currentAudienceSize = data.summary.count;
      
      document.getElementById('preview-count').textContent = data.summary.count;
      document.getElementById('preview-value').textContent = formatCurrency(data.summary.totalSpent);
      document.getElementById('preview-avg').textContent = formatCurrency(data.summary.avgSpent);
      
      const citiesText = data.summary.cities.slice(0, 3).join(', ') + 
                         (data.summary.cities.length > 3 ? '...' : '');
      document.getElementById('preview-cities').textContent = citiesText || '—';
      
      document.getElementById('audience-loading').style.display = 'none';
      document.getElementById('audience-stats').style.display = 'block';
      
    } catch (err) {
      showToast('Failed to preview audience', 'error');
    }
  }, 500);
}

// ---- Step 2: Message Creation ----
function selectChannel(channel) {
  selectedChannel = channel;
  
  // Update UI
  document.querySelectorAll('.channel-option').forEach(el => el.classList.remove('selected'));
  event.currentTarget.classList.add('selected');
  
  // Show/hide email subject
  const subjectGroup = document.getElementById('email-subject-group');
  if (channel === 'email') {
    subjectGroup.style.display = 'block';
  } else {
    subjectGroup.style.display = 'none';
  }
}

function insertVar(variable) {
  const textarea = document.getElementById('message-body');
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  
  textarea.value = text.substring(0, start) + variable + text.substring(end);
  textarea.focus();
  textarea.selectionEnd = start + variable.length;
}

// ---- AI Integrations ----
function openAIAudienceModal() {
  document.getElementById('ai-audience-result').style.display = 'none';
  document.getElementById('btn-ai-apply').style.display = 'none';
  openModal('ai-audience-modal');
}

async function suggestSegment() {
  const goal = document.getElementById('ai-goal-input').value;
  if (!goal) return showToast('Please enter a goal', 'error');
  
  const btn = document.getElementById('btn-ai-suggest');
  btn.textContent = 'Thinking...';
  btn.disabled = true;
  
  try {
    const data = await api.post('/ai/suggest-segment', { goal });
    
    aiSuggestedFilters = data.filters;
    
    document.getElementById('ai-audience-explanation').textContent = data.explanation;
    document.getElementById('ai-audience-filters').textContent = JSON.stringify(data.filters, null, 2);
    
    document.getElementById('ai-audience-result').style.display = 'block';
    document.getElementById('btn-ai-apply').style.display = 'inline-flex';
    
    if (data.source === 'fallback') {
      showToast('AI keys not configured. Using smart fallback.', 'info');
    }
  } catch (err) {
    showToast('Failed to get AI suggestion', 'error');
  } finally {
    btn.textContent = 'Ask AI';
    btn.disabled = false;
  }
}

function applyAISegment() {
  if (!aiSuggestedFilters) return;
  
  const f = aiSuggestedFilters;
  
  document.getElementById('filter-city').value = f.city || '';
  document.getElementById('filter-tags').value = (f.tags || []).join(', ');
  document.getElementById('filter-min-spent').value = f.minSpent || '';
  document.getElementById('filter-days-inactive').value = f.daysSinceLastOrder || '';
  
  closeModal('ai-audience-modal');
  previewAudience();
  showToast('Filters applied successfully', 'success');
}

function openAIMessageModal() {
  openModal('ai-message-modal');
}

async function draftMessage() {
  const goal = document.getElementById('ai-msg-goal').value;
  const tone = document.getElementById('ai-msg-tone').value;
  
  if (!goal) return showToast('Please enter a campaign goal', 'error');
  
  const btn = document.getElementById('btn-ai-draft');
  btn.textContent = 'Drafting...';
  btn.disabled = true;
  
  // Get current audience text description
  const count = document.getElementById('preview-count').textContent;
  
  try {
    const data = await api.post('/ai/draft-message', { 
      channel: selectedChannel,
      audience_description: `${count} selected customers`,
      campaign_goal: goal,
      brand_tone: tone
    });
    
    document.getElementById('message-body').value = data.message;
    if (selectedChannel === 'email' && data.subject) {
      document.getElementById('message-subject').value = data.subject;
    }
    
    closeModal('ai-message-modal');
    showToast('Message drafted successfully', 'success');
    
    if (data.source === 'fallback') {
      showToast('AI keys not configured. Using smart fallback.', 'info');
    }
  } catch (err) {
    showToast('Failed to draft message', 'error');
  } finally {
    btn.textContent = 'Draft Message';
    btn.disabled = false;
  }
}

// ---- Launch Campaign ----
async function launchCampaign() {
  const btn = document.getElementById('btn-launch');
  btn.textContent = 'Launching...';
  btn.disabled = true;
  
  const payload = {
    name: document.getElementById('campaign-name').value,
    channel: selectedChannel,
    segment_filter: getFilterValues(),
    message_template: document.getElementById('message-body').value
  };
  
  try {
    const data = await api.post('/campaigns', payload);
    
    showToast(`Campaign launched! Sending ${data.messagesSent} messages.`, 'success');
    
    // Redirect to analytics or back to campaigns list after a short delay
    setTimeout(() => {
      window.location.href = 'analytics.html';
    }, 1500);
    
  } catch (err) {
    showToast(err.message || 'Failed to launch campaign', 'error');
    btn.textContent = 'Launch Campaign';
    btn.disabled = false;
  }
}

// ---- Modals Helper ----
function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}
