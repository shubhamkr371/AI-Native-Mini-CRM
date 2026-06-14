// ============================================================
// customers.js — Customers Page Logic
// Handles fetching, filtering, and displaying customers
// ============================================================

// Debounce helper for search input
let searchTimeout;

async function initCustomersPage() {
  await loadFilterOptions();
  await loadCustomers();
}

async function loadFilterOptions() {
  try {
    // We can extract cities from the analytics overview
    const data = await api.get('/analytics/overview');
    const citySelect = document.getElementById('filter-city');
    
    data.topCities.forEach(c => {
      const option = document.createElement('option');
      option.value = c.city;
      option.textContent = c.city;
      citySelect.appendChild(option);
    });

    // Load segment tags
    const tagData = await api.get('/segments/tags');
    const tagSelect = document.getElementById('filter-tag');
    
    tagData.tags.forEach(t => {
      const option = document.createElement('option');
      option.value = t.tag;
      option.textContent = t.tag;
      tagSelect.appendChild(option);
    });
  } catch (err) {
    console.error('Failed to load filter options', err);
  }
}

async function loadCustomers() {
  // Clear timeout if user is still typing
  clearTimeout(searchTimeout);
  
  // Set a small delay so we don't spam the API while typing
  searchTimeout = setTimeout(async () => {
    const tableContainer = document.getElementById('customers-table');
    tableContainer.innerHTML = '<div class="spinner"></div>';
    
    const search = document.getElementById('filter-search').value;
    const city = document.getElementById('filter-city').value;
    const tag = document.getElementById('filter-tag').value;
    const sort = document.getElementById('filter-sort').value;
    
    let query = `?sort=${sort}&order=desc`;
    if (search) query += `&search=${encodeURIComponent(search)}`;
    if (city) query += `&city=${encodeURIComponent(city)}`;
    if (tag) query += `&tag=${encodeURIComponent(tag)}`;

    try {
      const data = await api.get(`/customers${query}`);
      document.getElementById('customer-count').textContent = `Showing ${data.total} customers`;
      renderCustomersTable(data.customers);
    } catch (err) {
      document.getElementById('customer-count').textContent = 'Error loading customers';
      tableContainer.innerHTML = '<div class="empty-state"><p class="text-danger">Failed to load customers</p></div>';
      showToast('Failed to load customers', 'error');
    }
  }, 300);
}

function renderCustomersTable(customers) {
  const container = document.getElementById('customers-table');
  
  if (!customers || customers.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">👥</div>
        <p>No customers found matching your criteria.</p>
      </div>
    `;
    return;
  }

  let html = `
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Contact</th>
          <th>City</th>
          <th>Segments</th>
          <th>Total Spent</th>
          <th>Orders</th>
          <th>Last Order</th>
        </tr>
      </thead>
      <tbody>
  `;

  for (const c of customers) {
    const segmentsHtml = c.segment_tags.map(tag => tagBadge(tag)).join(' ');
    
    // Add clickable row
    html += `
      <tr style="cursor: pointer;" onclick="viewCustomer(${c.id})">
        <td style="font-weight: 600;">${c.name}</td>
        <td>
          <div style="font-size: 0.8rem;">${c.email}</div>
          <div style="font-size: 0.8rem; color: var(--text-muted);">${c.phone || '—'}</div>
        </td>
        <td>${c.city || '—'}</td>
        <td><div style="display: flex; gap: 4px; flex-wrap: wrap;">${segmentsHtml || '—'}</div></td>
        <td class="font-bold">${formatCurrency(c.total_spent)}</td>
        <td>${c.order_count}</td>
        <td class="text-muted">${formatDate(c.last_order_date)}</td>
      </tr>
    `;
  }

  html += '</tbody></table>';
  container.innerHTML = html;
}

async function viewCustomer(id) {
  openModal('detail-modal');
  const body = document.getElementById('detail-body');
  body.innerHTML = '<div class="spinner"></div>';
  
  try {
    const data = await api.get(`/customers/${id}`);
    const { customer, orders, communications } = data;
    
    document.getElementById('detail-name').textContent = customer.name;
    
    const segmentsHtml = customer.segment_tags.map(tag => tagBadge(tag)).join(' ');
    
    // Generate Orders HTML
    let ordersHtml = '<p class="text-muted">No orders yet</p>';
    if (orders.length > 0) {
      ordersHtml = `
        <table style="font-size: 0.8rem;">
          <thead>
            <tr>
              <th>Date</th>
              <th>Amount</th>
              <th>Products</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${orders.map(o => `
              <tr>
                <td>${formatDate(o.order_date)}</td>
                <td class="font-bold">${formatCurrency(o.amount)}</td>
                <td>${o.products.join(', ')}</td>
                <td>${o.status}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
    
    // Generate Communications HTML
    let commsHtml = '<p class="text-muted">No communications yet</p>';
    if (communications.length > 0) {
      commsHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${communications.map(c => `
            <div style="background: var(--bg-card-hover); padding: 12px; border-radius: var(--radius-md); border: 1px solid var(--border);">
              <div class="flex-between mb-sm">
                <span style="font-weight: 600; font-size: 0.85rem;">${c.campaign_name || 'Direct Message'} (${c.channel})</span>
                <span style="font-size: 0.8rem; color: var(--text-muted);">${formatDate(c.sent_at)}</span>
              </div>
              <div style="font-size: 0.85rem; margin-bottom: 8px; color: var(--text-secondary);">"${c.message}"</div>
              <div>${statusBadge(c.status)}</div>
            </div>
          `).join('')}
        </div>
      `;
    }
    
    body.innerHTML = `
      <div class="grid-2 mb-lg">
        <div>
          <h4 style="color: var(--text-muted); font-size: 0.75rem; text-transform: uppercase; margin-bottom: 8px;">Contact Info</h4>
          <p><strong>Email:</strong> ${customer.email}</p>
          <p><strong>Phone:</strong> ${customer.phone || '—'}</p>
          <p><strong>City:</strong> ${customer.city || '—'}</p>
          <div class="mt-sm" style="display: flex; gap: 4px;">${segmentsHtml}</div>
        </div>
        <div>
          <h4 style="color: var(--text-muted); font-size: 0.75rem; text-transform: uppercase; margin-bottom: 8px;">Value</h4>
          <p><strong>Total Spent:</strong> <span class="text-accent font-bold">${formatCurrency(customer.total_spent)}</span></p>
          <p><strong>Total Orders:</strong> ${customer.order_count}</p>
          <p><strong>Joined:</strong> ${formatDate(customer.created_at)}</p>
        </div>
      </div>
      
      <div class="mb-lg">
        <h4 style="border-bottom: 1px solid var(--border); padding-bottom: 8px; margin-bottom: 12px;">Order History</h4>
        ${ordersHtml}
      </div>
      
      <div>
        <h4 style="border-bottom: 1px solid var(--border); padding-bottom: 8px; margin-bottom: 12px;">Communication History</h4>
        ${commsHtml}
      </div>
    `;
    
  } catch (err) {
    body.innerHTML = '<p class="text-danger text-center">Failed to load customer details</p>';
  }
}

// ---- Modals ----
function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  
  // Clear inputs if adding
  if (id === 'add-modal') {
    document.getElementById('add-name').value = '';
    document.getElementById('add-email').value = '';
    document.getElementById('add-phone').value = '';
    document.getElementById('add-city').value = '';
  }
  if (id === 'import-modal') {
    document.getElementById('import-data').value = '';
  }
}

async function saveCustomer() {
  const btn = document.getElementById('btn-save-customer');
  const name = document.getElementById('add-name').value;
  const email = document.getElementById('add-email').value;
  const phone = document.getElementById('add-phone').value;
  const city = document.getElementById('add-city').value;
  
  if (!name || !email) {
    showToast('Name and email are required', 'error');
    return;
  }
  
  btn.textContent = 'Saving...';
  btn.disabled = true;
  
  try {
    await api.post('/customers', { name, email, phone, city });
    showToast('Customer added successfully', 'success');
    closeModal('add-modal');
    loadCustomers(); // Reload table
  } catch (err) {
    showToast(err.message || 'Failed to add customer', 'error');
  } finally {
    btn.textContent = 'Save Customer';
    btn.disabled = false;
  }
}

async function importCustomers() {
  const dataStr = document.getElementById('import-data').value;
  
  try {
    const customers = JSON.parse(dataStr);
    
    if (!Array.isArray(customers)) {
      throw new Error('Data must be a JSON array');
    }
    
    const response = await api.post('/customers/import', { customers });
    showToast(`Successfully imported ${response.imported} of ${response.total} customers`, 'success');
    closeModal('import-modal');
    loadCustomers();
    
  } catch (err) {
    showToast(err.message || 'Invalid JSON data', 'error');
  }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', initCustomersPage);
