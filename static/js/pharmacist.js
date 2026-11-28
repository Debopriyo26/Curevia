/**
 * Curevia E-Pharmacy
 * Pharmacist Batch & Inventory Vigilance Deck (pharmacist.js)
 * Precision Care, Verified Deliveries
 */

let activeTab = 'alerts';
let currentAlertFilter = '';

document.addEventListener('DOMContentLoaded', () => {
    initPharmacist();
});

async function initPharmacist() {
    setupTabSwitching();
    setupBatchForm();
    setupAlertFilters();
    await loadProductsForBatchForm();
    await loadInventoryAlerts();
}

// ============================================================================
// TAB SWITCHING LOGIC
// ============================================================================
function setupTabSwitching() {
    const batchTabBtn = document.getElementById('tab-batch-btn');
    const alertsTabBtn = document.getElementById('tab-alerts-btn');

    const batchContent = document.getElementById('tab-batch-content');
    const alertsContent = document.getElementById('tab-alerts-content');

    const setTab = (tabName) => {
        activeTab = tabName;
        [batchTabBtn, alertsTabBtn].forEach(btn => {
            if (btn) btn.className = 'tab-nav-btn border-b-2 border-transparent py-3 px-1 text-sm font-bold text-gray-500 hover:text-gray-700 hover:border-gray-300 flex items-center space-x-2';
        });
        [batchContent, alertsContent].forEach(c => {
            if (c) c.classList.add('hidden');
        });

        if (tabName === 'batch') {
            if (batchTabBtn) batchTabBtn.className = 'tab-nav-btn active border-b-2 border-[#064E3B] py-3 px-1 text-sm font-bold text-[#064E3B] flex items-center space-x-2';
            if (batchContent) batchContent.classList.remove('hidden');
        } else if (tabName === 'alerts') {
            if (alertsTabBtn) alertsTabBtn.className = 'tab-nav-btn active border-b-2 border-[#064E3B] py-3 px-1 text-sm font-bold text-[#064E3B] flex items-center space-x-2';
            if (alertsContent) alertsContent.classList.remove('hidden');
            loadInventoryAlerts();
        }
    };

    if (batchTabBtn) batchTabBtn.addEventListener('click', () => setTab('batch'));
    if (alertsTabBtn) alertsTabBtn.addEventListener('click', () => setTab('alerts'));
}

// ============================================================================
// TAB 1: LOG INCOMING BATCH FORM
// ============================================================================
async function loadProductsForBatchForm() {
    const select = document.getElementById('batch-product-select');
    if (!select) return;

    try {
        const res = await CureviaAPI.getProducts();
        const products = res.products || [];

        let html = '<option value="">-- Choose Product from Catalog --</option>';
        products.forEach(p => {
            html += `<option value="${p.product_id}">${p.product_name} (${p.dosage_form} - ${p.strength})</option>`;
        });
        select.innerHTML = html;
    } catch (e) {
        console.warn("Could not load products for batch form:", e);
    }
}

function setupBatchForm() {
    const form = document.getElementById('add-batch-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const productId = document.getElementById('batch-product-select').value;
        const batchNumber = document.getElementById('batch-number-input').value.trim();
        const mfgDate = document.getElementById('batch-mfg-input').value;
        const expDate = document.getElementById('batch-exp-input').value;
        const stockQty = document.getElementById('batch-qty-input').value;

        if (expDate <= mfgDate) {
            showToast("Expiry date must be after manufacturing date.", "error");
            return;
        }

        const submitBtn = document.getElementById('btn-submit-batch');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Logging Batch...</span>';

        try {
            const res = await CureviaAPI.addBatch({
                product_id: parseInt(productId),
                batch_number: batchNumber,
                manufacturing_date: mfgDate,
                expiry_date: expDate,
                stock_quantity: parseInt(stockQty)
            });

            showToast(res.message || "Batch registered successfully!", "success");
            form.reset();
            loadInventoryAlerts();

        } catch (err) {
            showToast(err.message || "Failed to register batch", "error");
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-plus-circle"></i> <span>Register Batch in Inventory</span>';
        }
    });
}

// ============================================================================
// TAB 2: INVENTORY ALERTS TABLE
// ============================================================================
function setupAlertFilters() {
    const filterBtns = document.querySelectorAll('.alert-pill-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            currentAlertFilter = btn.getAttribute('data-status');
            filterBtns.forEach(b => {
                b.className = 'alert-pill-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-gray-700 border border-gray-200 hover:bg-gray-50';
            });
            btn.className = 'alert-pill-btn active px-3 py-1.5 rounded-lg text-xs font-bold bg-[#064E3B] text-white';
            loadInventoryAlerts();
        });
    });
}

async function loadInventoryAlerts() {
    const tbody = document.getElementById('inventory-alerts-tbody');
    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="7" class="py-8 text-center text-gray-400">
                <i class="fa-solid fa-spinner fa-spin text-xl text-emerald-700 mb-1"></i>
                <p class="text-xs">Scanning batch shelf-life and stock levels...</p>
            </td>
        </tr>
    `;

    try {
        const res = await CureviaAPI.getInventoryAlerts(currentAlertFilter);
        const alerts = res.alerts || [];
        const counts = res.counts || {};

        const expiringBadge = document.getElementById('pharma-expiring-count');
        const totalBatchesBadge = document.getElementById('pharma-total-batches');
        const tabAlertsBadge = document.getElementById('tab-alerts-badge');

        if (expiringBadge) expiringBadge.textContent = counts.expiring_soon || 0;
        if (totalBatchesBadge) totalBatchesBadge.textContent = counts.total_batches || 0;
        if (tabAlertsBadge) tabAlertsBadge.textContent = (counts.expired || 0) + (counts.expiring_soon || 0);

        if (alerts.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="py-8 text-center text-gray-400 text-xs">
                        No batch records matching status "${currentAlertFilter || 'All'}".
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = alerts.map(b => {
            const isExpired = b.alert_status === 'EXPIRED';
            const isSoon = b.alert_status === 'EXPIRING SOON';
            const isLow = b.alert_status === 'LOW STOCK';

            let statusBadge = '';
            if (isExpired) {
                statusBadge = '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800">EXPIRED</span>';
            } else if (isSoon) {
                statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">${b.days_to_expiry}d REMAINING</span>`;
            } else if (isLow) {
                statusBadge = '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-yellow-100 text-yellow-800">LOW STOCK</span>';
            } else {
                statusBadge = '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-[#064E3B]">ADEQUATE</span>';
            }

            return `
                <tr class="hover:bg-gray-50/80 transition-colors">
                    <td class="py-3 px-4 font-mono font-bold text-gray-900">
                        ${b.batch_number}
                        <span class="block text-[10px] text-gray-400 font-normal">#ID: ${b.batch_id}</span>
                    </td>
                    <td class="py-3 px-4">
                        <div class="font-bold text-gray-900">${b.product_name}</div>
                    </td>
                    <td class="py-3 px-4 text-gray-600">
                        ${b.manufacturer_name}
                    </td>
                    <td class="py-3 px-4 font-mono text-[11px] text-gray-600">
                        <div>Mfg: ${b.manufacturing_date}</div>
                        <div class="font-bold text-gray-900">Exp: ${b.expiry_date}</div>
                    </td>
                    <td class="py-3 px-4">
                        ${statusBadge}
                    </td>
                    <td class="py-3 px-4 font-mono font-bold ${b.stock_quantity <= 15 ? 'text-red-600' : 'text-gray-900'}">
                        ${b.stock_quantity} units
                    </td>
                    <td class="py-3 px-4 text-center">
                        ${isExpired ? `
                            <span class="inline-flex items-center text-xs text-red-600 font-bold" title="Dispensing blocked">
                                <i class="fa-solid fa-ban mr-1"></i> Blocked
                            </span>
                        ` : `
                            <span class="inline-flex items-center text-xs text-emerald-700 font-bold" title="Verified for dispensing">
                                <i class="fa-solid fa-circle-check mr-1"></i> Active
                            </span>
                        `}
                    </td>
                </tr>
            `;
        }).join('');

    } catch (e) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="py-6 text-center text-red-600 text-xs font-bold">
                    Unable to load inventory vigilance data.
                </td>
            </tr>
        `;
    }
}
