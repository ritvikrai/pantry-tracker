// DOM Elements
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');
const productResult = document.getElementById('product-result');
const loadingEl = document.getElementById('loading');
const errorEl = document.getElementById('scan-error');
const errorText = document.getElementById('error-text');
const pantryList = document.getElementById('pantry-list');
const expiringList = document.getElementById('expiring-list');
const pantryCount = document.getElementById('pantry-count');

// Product elements
const productImage = document.getElementById('product-image');
const productName = document.getElementById('product-name');
const productBrand = document.getElementById('product-brand');
const productBarcode = document.getElementById('product-barcode');
const expiryDateInput = document.getElementById('expiry-date');

// Current scanned product
let currentProduct = null;
let html5QrCode = null;

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initScanner();
  initButtons();
  loadPantry();
  loadExpiringSoon();
});

// Tab Navigation
function initTabs() {
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const tabId = tab.dataset.tab;
      
      tabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      
      tab.classList.add('active');
      document.getElementById(tabId).classList.add('active');
      
      // Refresh data when switching tabs
      if (tabId === 'pantry') loadPantry();
      if (tabId === 'expiring') loadExpiringSoon();
    });
  });
}

// Barcode Scanner
function initScanner() {
  html5QrCode = new Html5Qrcode("reader");
  
  const config = {
    fps: 10,
    qrbox: { width: 250, height: 150 },
    aspectRatio: 1.5,
    formatsToSupport: [
      Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.EAN_8,
      Html5QrcodeSupportedFormats.UPC_A,
      Html5QrcodeSupportedFormats.UPC_E,
      Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.CODE_39
    ]
  };
  
  html5QrCode.start(
    { facingMode: "environment" },
    config,
    onScanSuccess,
    onScanFailure
  ).catch(err => {
    console.error("Camera error:", err);
    showError("Unable to access camera. Please ensure camera permissions are granted.");
  });
}

function onScanSuccess(decodedText, decodedResult) {
  // Stop scanning temporarily
  html5QrCode.pause();
  
  // Vibrate on success (if supported)
  if (navigator.vibrate) {
    navigator.vibrate(100);
  }
  
  // Look up product
  lookupProduct(decodedText);
}

function onScanFailure(error) {
  // Ignore scan failures (normal when no barcode is in view)
}

// OpenFoodFacts API Lookup
async function lookupProduct(barcode) {
  showLoading();
  hideError();
  hideProductResult();
  
  try {
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`);
    const data = await response.json();
    
    if (data.status === 1 && data.product) {
      const product = data.product;
      currentProduct = {
        barcode: barcode,
        name: product.product_name || product.product_name_en || 'Unknown Product',
        brand: product.brands || '',
        image_url: product.image_front_small_url || product.image_url || ''
      };
      
      displayProduct(currentProduct);
    } else {
      // Product not found - allow manual entry
      currentProduct = {
        barcode: barcode,
        name: 'Unknown Product',
        brand: '',
        image_url: ''
      };
      displayProduct(currentProduct);
      showToast('Product not in database. You can still add it.');
    }
  } catch (error) {
    console.error('API Error:', error);
    showError('Failed to look up product. Check your connection.');
  }
  
  hideLoading();
}

function displayProduct(product) {
  productImage.src = product.image_url || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect fill="%23f0f0f0" width="100" height="100"/><text x="50" y="55" text-anchor="middle" fill="%23999" font-size="12">No Image</text></svg>';
  productName.textContent = product.name;
  productBrand.textContent = product.brand || 'Unknown brand';
  productBarcode.textContent = `Barcode: ${product.barcode}`;
  
  // Set default expiry date to +2 weeks
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + 14);
  expiryDateInput.value = expiryDate.toISOString().split('T')[0];
  
  showProductResult();
}

// Button handlers
function initButtons() {
  document.getElementById('add-to-pantry').addEventListener('click', addToPantry);
  document.getElementById('scan-again').addEventListener('click', resetScanner);
  document.getElementById('retry-scan').addEventListener('click', resetScanner);
}

async function addToPantry() {
  if (!currentProduct) return;
  
  const item = {
    ...currentProduct,
    expiry_date: expiryDateInput.value,
    quantity: 1
  };
  
  try {
    const response = await fetch('/api/pantry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item)
    });
    
    const result = await response.json();
    
    if (result.success) {
      showToast('✓ Added to pantry!');
      resetScanner();
      loadPantry();
      loadExpiringSoon();
    } else {
      showToast('Failed to add item');
    }
  } catch (error) {
    console.error('Error adding to pantry:', error);
    showToast('Error adding item');
  }
}

function resetScanner() {
  currentProduct = null;
  hideProductResult();
  hideError();
  html5QrCode.resume();
}

// Load Pantry Items
async function loadPantry() {
  try {
    const response = await fetch('/api/pantry');
    const items = await response.json();
    
    renderPantryList(items, pantryList);
    pantryCount.textContent = `${items.length} item${items.length !== 1 ? 's' : ''}`;
  } catch (error) {
    console.error('Error loading pantry:', error);
  }
}

// Load Expiring Soon Items
async function loadExpiringSoon() {
  try {
    const response = await fetch('/api/pantry/expiring-soon');
    const items = await response.json();
    
    renderPantryList(items, expiringList, true);
  } catch (error) {
    console.error('Error loading expiring items:', error);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderPantryList(items, container, isExpiringView = false) {
  if (items.length === 0) {
    container.innerHTML = `<p class="empty-state">${
      isExpiringView 
        ? 'No items expiring soon. Great job!' 
        : 'Your pantry is empty. Scan some items!'
    }</p>`;
    return;
  }
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  container.innerHTML = items.map(item => {
    const expiryDate = new Date(item.expiry_date);
    const daysUntilExpiry = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));
    
    let expiryClass = '';
    let expiryText = '';
    
    if (daysUntilExpiry < 0) {
      expiryClass = 'expired';
      expiryText = `<span class="expiry-danger">Expired ${Math.abs(daysUntilExpiry)} day${Math.abs(daysUntilExpiry) !== 1 ? 's' : ''} ago</span>`;
    } else if (daysUntilExpiry === 0) {
      expiryClass = 'expiring-soon';
      expiryText = `<span class="expiry-danger">Expires today!</span>`;
    } else if (daysUntilExpiry <= 3) {
      expiryClass = 'expiring-soon';
      expiryText = `<span class="expiry-danger">Expires in ${daysUntilExpiry} day${daysUntilExpiry !== 1 ? 's' : ''}</span>`;
    } else if (daysUntilExpiry <= 7) {
      expiryClass = 'expiring-soon';
      expiryText = `<span class="expiry-warning">Expires in ${daysUntilExpiry} days</span>`;
    } else {
      expiryText = `Expires: ${formatDate(item.expiry_date)}`;
    }
    
    const imageUrl = item.image_url || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect fill="%23f0f0f0" width="100" height="100"/><text x="50" y="55" text-anchor="middle" fill="%23999" font-size="10">No Img</text></svg>';
    
    return `
      <div class="pantry-item ${expiryClass}" data-id="${item.id}">
        <img src="${imageUrl}" alt="${escapeHtml(item.name)}" class="pantry-item-image" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><rect fill=%22%23f0f0f0%22 width=%22100%22 height=%22100%22/></svg>'">
        <div class="pantry-item-info">
          <div class="pantry-item-name">${escapeHtml(item.name)}</div>
          <div class="pantry-item-brand">${item.brand ? escapeHtml(item.brand) : 'Unknown brand'}</div>
          <div class="pantry-item-expiry">${expiryText}</div>
        </div>
        <div class="pantry-item-actions">
          <button class="btn-icon delete" onclick="deleteItem(${item.id})" title="Remove">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
}

async function deleteItem(id) {
  if (!confirm('Remove this item from your pantry?')) return;
  
  try {
    const response = await fetch(`/api/pantry/${id}`, {
      method: 'DELETE'
    });
    
    const result = await response.json();
    
    if (result.success) {
      showToast('Item removed');
      loadPantry();
      loadExpiringSoon();
    }
  } catch (error) {
    console.error('Error deleting item:', error);
    showToast('Error removing item');
  }
}

// Utility functions
function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function showLoading() {
  loadingEl.classList.remove('hidden');
}

function hideLoading() {
  loadingEl.classList.add('hidden');
}

function showError(message) {
  errorText.textContent = message;
  errorEl.classList.remove('hidden');
}

function hideError() {
  errorEl.classList.add('hidden');
}

function showProductResult() {
  productResult.classList.remove('hidden');
}

function hideProductResult() {
  productResult.classList.add('hidden');
}

function showToast(message) {
  // Remove existing toast
  const existingToast = document.querySelector('.toast');
  if (existingToast) existingToast.remove();
  
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  
  setTimeout(() => toast.remove(), 3000);
}
