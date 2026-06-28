(function () {
    'use strict';

    const LEAGUE_STORAGE_KEY = 'poe-craft-tracker-league';
    const ATTEMPT_STORAGE_KEY = 'poe-craft-tracker-last-attempt';

    let currentProjectId = null;
    let currentAttemptId = null;
    let currentProjectAttempts = [];
    let isDirty = false;
    let suppressCraftSelectChange = false;
    let suppressAttemptSelectChange = false;
    let priceOverview = null;
    let priceIndex = new Map();
    let currencyList = [];
    let leagues = [];
    let comparisonMode = false;
    let dragSourceRow = null;
    let loadedDisplayCurrency = null;
    let suppressDisplayCurrencyChange = false;

    const elements = {
        itemName: document.getElementById('itemName'),
        itemNotes: document.getElementById('itemNotes'),
        displayCurrency: document.getElementById('displayCurrency'),
        craftStatus: document.getElementById('craftStatus'),
        leagueSelect: document.getElementById('leagueSelect'),
        priceStatus: document.getElementById('priceStatus'),
        refreshPricesBtn: document.getElementById('refreshPricesBtn'),
        expenseTable: document.getElementById('expenseTable'),
        expenseTableWrap: document.querySelector('.expense-table-wrap'),
        expenseBody: document.getElementById('expenseBody'),
        emptyState: document.getElementById('emptyState'),
        grandTotal: document.getElementById('grandTotal'),
        updatedCostBox: document.getElementById('updatedCostBox'),
        updatedTotal: document.getElementById('updatedTotal'),
        updatedDelta: document.getElementById('updatedDelta'),
        summaryBreakdown: document.getElementById('summaryBreakdown'),
        addRowBtn: document.getElementById('addRowBtn'),
        resetBtn: document.getElementById('resetBtn'),
        rowTemplate: document.getElementById('expenseRowTemplate'),
        craftSelect: document.getElementById('craftSelect'),
        attemptSelectGroup: document.getElementById('attemptSelectGroup'),
        attemptSelect: document.getElementById('attemptSelect'),
        craftStatusText: document.getElementById('craftStatusText'),
        newCraftBtn: document.getElementById('newCraftBtn'),
        saveCraftBtn: document.getElementById('saveCraftBtn'),
        deleteCraftBtn: document.getElementById('deleteCraftBtn'),
        duplicateCraftBtn: document.getElementById('duplicateCraftBtn'),
        newAttemptBtn: document.getElementById('newAttemptBtn'),
        markFailedBtn: document.getElementById('markFailedBtn'),
        toggleCompareBtn: document.getElementById('toggleCompareBtn'),
        applyCurrentPricesBtn: document.getElementById('applyCurrentPricesBtn'),
        toastHost: document.getElementById('toastHost'),
    };

    const currencySymbols = {
        chaos: 'c',
        divine: 'Div',
        exalted: 'Ex',
    };

    const currencyLabels = {
        chaos: 'Chaos Orbs',
        divine: 'Divine Orbs',
        exalted: 'Exalted Orbs',
    };

    function getPriceDecimalPlaces(value) {
        const abs = Math.abs(value);
        if (abs === 0) return 2;
        if (abs < 0.000001) return 10;
        if (abs < 0.0001) return 8;
        if (abs < 0.01) return 6;
        if (abs < 1) return 4;
        return 2;
    }

    function formatPrice(value, displayCurrency = elements.displayCurrency.value) {
        const decimals = getPriceDecimalPlaces(value);
        return value.toLocaleString(undefined, {
            minimumFractionDigits: 0,
            maximumFractionDigits: decimals,
        });
    }

    function formatPriceForInput(value, displayCurrency = elements.displayCurrency.value) {
        if (!Number.isFinite(value)) return '0';
        const fixed = value.toFixed(getPriceDecimalPlaces(value));
        return fixed.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    }

    function formatNumber(value) {
        return formatPrice(value);
    }

    function formatDate(iso) {
        return new Date(iso).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    }

    function formatShortDate(iso) {
        return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium' });
    }

    function normalizeName(name) {
        return (name || '').trim().toLowerCase();
    }

    function getSymbol(currencyKey) {
        return currencySymbols[currencyKey] || currencyKey;
    }

    function getExchangeRates() {
        const rates = priceOverview?.rates;
        if (!rates) return null;
        const chaos = Number(rates.chaos);
        const exalted = Number(rates.exalted);
        if (!Number.isFinite(chaos) || chaos <= 0 || !Number.isFinite(exalted) || exalted <= 0) {
            return null;
        }
        return { chaos, exalted };
    }

    function toDivine(price, currency, rates) {
        switch (currency) {
            case 'divine': return price;
            case 'chaos': return price / rates.chaos;
            case 'exalted': return price / rates.exalted;
            default: return price;
        }
    }

    function fromDivine(divine, currency, rates) {
        switch (currency) {
            case 'divine': return divine;
            case 'chaos': return divine * rates.chaos;
            case 'exalted': return divine * rates.exalted;
            default: return divine;
        }
    }

    function convertUnitPrice(price, fromCurrency, toCurrency, rates) {
        if (fromCurrency === toCurrency) return price;
        const divine = toDivine(price, fromCurrency, rates);
        return fromDivine(divine, toCurrency, rates);
    }

    function convertManualPrices(fromCurrency, toCurrency) {
        const rates = getExchangeRates();
        if (!rates) return false;

        elements.expenseBody.querySelectorAll('.expense-row').forEach(row => {
            if (row.dataset.priceSource === 'auto') return;

            const priceInput = row.querySelector('.price-input');
            const current = parseFloat(priceInput.value) || 0;
            const converted = convertUnitPrice(current, fromCurrency, toCurrency, rates);
            priceInput.value = formatPriceForInput(converted, toCurrency);
        });

        return true;
    }

    function refreshAutoPricedRows() {
        elements.expenseBody.querySelectorAll('.expense-row').forEach(row => {
            if (row.dataset.priceSource === 'auto') {
                applyAutoPrice(row, true);
                updateRowSubtotal(row);
            }
        });
    }

    function showToast(message, type = 'success') {
        if (!elements.toastHost) return;
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        elements.toastHost.appendChild(toast);
        setTimeout(() => toast.remove(), 3500);
    }

    function getAttemptStorageKey(projectId) {
        return `${ATTEMPT_STORAGE_KEY}-${projectId}`;
    }

    function rememberAttempt(projectId, attemptId) {
        if (projectId && attemptId) {
            sessionStorage.setItem(getAttemptStorageKey(projectId), attemptId.toString());
        }
    }

    function getRememberedAttempt(projectId) {
        const stored = sessionStorage.getItem(getAttemptStorageKey(projectId));
        return stored ? parseInt(stored, 10) : null;
    }

    function buildPriceIndex(overview) {
        priceIndex = new Map();
        if (!overview?.items) return;

        overview.items.forEach(item => {
            priceIndex.set(normalizeName(item.name), item);
        });
    }

    function buildCurrencyList(overview) {
        currencyList = [];
        if (!overview?.items?.length) return;

        overview.items.forEach(item => {
            currencyList.push({
                name: item.name,
                category: item.category,
                label: `${item.category} · ${item.name}`,
                searchText: normalizeName(`${item.category} ${item.name}`),
            });
        });

        currencyList.sort((a, b) => a.label.localeCompare(b.label));
    }

    function getPriceForName(name) {
        return priceIndex.get(normalizeName(name)) ?? null;
    }

    function getUnitPriceForItem(item, displayCurrency) {
        if (!item) return null;
        switch (displayCurrency) {
            case 'divine': return item.divine;
            case 'exalted': return item.exalted;
            default: return item.chaos;
        }
    }

    function isCustomRow(row) {
        return row.dataset.isCustom === 'true';
    }

    function getRowItemName(row) {
        if (isCustomRow(row)) {
            return row.querySelector('.custom-currency').value.trim() || null;
        }
        return row.querySelector('.currency-input').value.trim() || null;
    }

    function getCurrentUnitPriceForRow(row) {
        const name = getRowItemName(row);
        if (!name) return null;
        const item = getPriceForName(name);
        return getUnitPriceForItem(item, elements.displayCurrency.value);
    }

    function pricesAvailable() {
        return priceOverview?.items?.length > 0;
    }

    function updatePriceSourceBadge(row) {
        const badge = row.querySelector('.price-source-badge');
        if (!badge) return;

        const source = row.dataset.priceSource === 'auto' ? 'live' : 'manual';
        badge.textContent = source;
        badge.classList.toggle('live', source === 'live');
        badge.classList.toggle('manual', source === 'manual');
    }

    function updateSavedCraftActionsVisibility() {
        const isSavedAttempt = currentAttemptId !== null;
        elements.toggleCompareBtn.classList.toggle('hidden', !isSavedAttempt);
        elements.applyCurrentPricesBtn.classList.toggle('hidden', !isSavedAttempt);
        elements.newAttemptBtn.classList.toggle('hidden', currentProjectId === null);
        elements.markFailedBtn.classList.toggle('hidden', currentAttemptId === null);
        elements.deleteCraftBtn.classList.toggle('hidden', currentProjectId === null);
        elements.duplicateCraftBtn.classList.toggle('hidden', currentProjectId === null);

        const disabled = !pricesAvailable();
        elements.toggleCompareBtn.disabled = disabled;
        elements.applyCurrentPricesBtn.disabled = disabled;
    }

    function updateComparisonColumn(row) {
        const cell = row.querySelector('.current-price-cell');
        if (!cell) return;

        const price = getCurrentUnitPriceForRow(row);
        cell.textContent = price === null ? '—' : formatPrice(price);
    }

    function getSavedGrandTotal() {
        const rows = elements.expenseBody.querySelectorAll('.expense-row');
        let total = 0;
        rows.forEach(row => {
            total += getSubtotal(row);
        });
        return total;
    }

    function updateUpdatedCost() {
        const rows = elements.expenseBody.querySelectorAll('.expense-row');
        let updatedTotal = 0;
        let pricedCount = 0;
        const totalRows = rows.length;

        rows.forEach(row => {
            const { quantity } = getRowData(row);
            const currentPrice = getCurrentUnitPriceForRow(row);
            if (currentPrice !== null) {
                pricedCount++;
                updatedTotal += quantity * currentPrice;
            }
        });

        const symbol = getSymbol(elements.displayCurrency.value);
        elements.updatedTotal.textContent = `${formatNumber(updatedTotal)} ${symbol}`.trim();

        const savedTotal = getSavedGrandTotal();
        const delta = updatedTotal - savedTotal;
        elements.updatedDelta.classList.remove('positive', 'negative', 'neutral');

        if (pricedCount === 0) {
            elements.updatedDelta.textContent = 'No current prices for listed items';
            elements.updatedDelta.classList.add('neutral');
        } else {
            let deltaText;
            if (Math.abs(delta) < 0.005) {
                deltaText = 'No change vs saved total';
                elements.updatedDelta.classList.add('neutral');
            } else if (delta > 0) {
                deltaText = `+${formatNumber(delta)} ${symbol} vs saved total`;
                elements.updatedDelta.classList.add('positive');
            } else {
                deltaText = `${formatNumber(delta)} ${symbol} vs saved total`;
                elements.updatedDelta.classList.add('negative');
            }

            if (pricedCount < totalRows) {
                deltaText += ` — based on ${pricedCount} of ${totalRows} items`;
            }

            elements.updatedDelta.textContent = deltaText;
        }
    }

    function refreshComparisonUI() {
        if (!comparisonMode) return;
        elements.expenseBody.querySelectorAll('.expense-row').forEach(updateComparisonColumn);
        updateUpdatedCost();
    }

    function setComparisonMode(enabled) {
        comparisonMode = enabled;
        elements.expenseTable.classList.toggle('comparison-mode', enabled);
        elements.updatedCostBox.classList.toggle('hidden', !enabled);
        elements.toggleCompareBtn.textContent = enabled
            ? 'Hide comparison'
            : 'Compare prices';

        if (enabled) {
            refreshComparisonUI();
        }
    }

    function resetComparisonMode() {
        setComparisonMode(false);
        updateSavedCraftActionsVisibility();
    }

    function updatePriceStatus(overview, errorMessage) {
        elements.priceStatus.classList.remove('stale', 'error');

        if (errorMessage) {
            elements.priceStatus.textContent = errorMessage;
            elements.priceStatus.classList.add('error');
            updateSavedCraftActionsVisibility();
            return;
        }

        if (!overview) {
            elements.priceStatus.textContent = 'Prices unavailable';
            elements.priceStatus.classList.add('error');
            updateSavedCraftActionsVisibility();
            return;
        }

        const when = formatDate(overview.fetchedAt);
        const count = overview.items?.length ?? 0;
        elements.priceStatus.textContent = overview.stale
            ? `Cached prices from ${when} (${count} items) — live fetch failed`
            : `Prices from ${when} (${count} items)`;

        if (overview.stale) {
            elements.priceStatus.classList.add('stale');
        }

        updateSavedCraftActionsVisibility();
    }

    function filterCurrencySuggestions(query) {
        const q = normalizeName(query);
        if (!q) return currencyList.slice(0, 50);

        return currencyList
            .filter(item => item.searchText.includes(q))
            .slice(0, 50);
    }

    function closeAllSuggestionLists() {
        document.querySelectorAll('.currency-suggestions').forEach(list => {
            list.classList.add('hidden');
            list.innerHTML = '';
        });
        document.querySelectorAll('.currency-input').forEach(input => {
            input.setAttribute('aria-expanded', 'false');
        });
    }

    function renderSuggestions(row, query) {
        const list = row.querySelector('.currency-suggestions');
        const input = row.querySelector('.currency-input');
        const matches = filterCurrencySuggestions(query);

        list.innerHTML = '';
        matches.forEach((item, index) => {
            const li = document.createElement('li');
            li.textContent = item.label;
            li.dataset.name = item.name;
            li.dataset.index = index.toString();
            li.setAttribute('role', 'option');
            list.appendChild(li);
        });

        const customLi = document.createElement('li');
        customLi.className = 'suggestion-custom';
        customLi.textContent = 'Custom…';
        customLi.dataset.custom = 'true';
        list.appendChild(customLi);

        const show = matches.length > 0 || query.length > 0;
        list.classList.toggle('hidden', !show);
        input.setAttribute('aria-expanded', show ? 'true' : 'false');
    }

    function selectCurrencyItem(row, name, options = {}) {
        const { isCustom = false, skipAutoPrice = false } = options;
        const input = row.querySelector('.currency-input');
        const customInput = row.querySelector('.custom-currency');

        closeAllSuggestionLists();

        if (isCustom) {
            row.dataset.isCustom = 'true';
            input.value = '';
            customInput.classList.remove('hidden');
            customInput.focus();
            row.dataset.priceSource = 'manual';
        } else {
            row.dataset.isCustom = 'false';
            input.value = name;
            customInput.classList.add('hidden');
            customInput.value = '';
            if (!skipAutoPrice) {
                applyAutoPrice(row, true);
            }
        }

        updatePriceSourceBadge(row);
    }

    function applyAutoPrice(row, force = false) {
        const priceInput = row.querySelector('.price-input');
        const source = row.dataset.priceSource;

        if (isCustomRow(row)) return;
        if (!force && source === 'manual') return;

        const name = getRowItemName(row);
        const item = getPriceForName(name);
        const price = getUnitPriceForItem(item, elements.displayCurrency.value);
        if (price === null) return;

        priceInput.value = formatPriceForInput(price);
        row.dataset.priceSource = 'auto';
        updatePriceSourceBadge(row);
    }

    function getRowData(row) {
        const custom = isCustomRow(row);
        const customInput = row.querySelector('.custom-currency');
        const currencyInput = row.querySelector('.currency-input');
        const currency = custom
            ? customInput.value.trim() || 'Custom'
            : currencyInput.value.trim();

        return {
            currency: custom ? 'custom' : currency,
            customCurrency: custom ? customInput.value : '',
            displayCurrency: currency,
            quantity: parseFloat(row.querySelector('.qty-input').value) || 0,
            unitPrice: parseFloat(row.querySelector('.price-input').value) || 0,
            priceSource: row.dataset.priceSource === 'auto' ? 'Auto' : 'Manual',
        };
    }

    function getSubtotal(row) {
        const { quantity, unitPrice } = getRowData(row);
        return quantity * unitPrice;
    }

    function updateRowSubtotal(row) {
        row.querySelector('.subtotal-cell').textContent = formatNumber(getSubtotal(row));
    }

    function updateEmptyState() {
        const rowCount = elements.expenseBody.children.length;
        const hasRows = rowCount > 0;
        elements.emptyState.classList.toggle('hidden', hasRows);
        elements.expenseTableWrap?.classList.toggle('expense-table-scroll', rowCount > 8);
    }

    function updateSummary() {
        const rows = elements.expenseBody.querySelectorAll('.expense-row');
        let grandTotal = 0;
        const byCurrency = {};

        rows.forEach(row => {
            const { displayCurrency, quantity, unitPrice } = getRowData(row);
            const subtotal = quantity * unitPrice;
            grandTotal += subtotal;

            if (subtotal > 0) {
                byCurrency[displayCurrency] = (byCurrency[displayCurrency] || 0) + subtotal;
            }
        });

        const symbol = getSymbol(elements.displayCurrency.value);
        elements.grandTotal.textContent = `${formatNumber(grandTotal)} ${symbol}`.trim();

        elements.summaryBreakdown.innerHTML = Object.entries(byCurrency)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([currency, total]) =>
                `<div class="breakdown-row"><span>${currency}</span><span>${formatNumber(total)}</span></div>`
            )
            .join('');
    }

    function markDirty() {
        isDirty = true;
        updateStatusText();
    }

    function statusLabel(status) {
        switch (status) {
            case 'Completed': return 'Completed';
            case 'Failed': return 'Failed';
            default: return 'In progress';
        }
    }

    function updateStatusText(extra) {
        elements.craftStatusText.classList.remove('dirty', 'saved');

        if (extra) {
            elements.craftStatusText.textContent = extra;
            return;
        }

        if (currentProjectId === null) {
            elements.craftStatusText.textContent = isDirty ? 'Unsaved craft (unsaved changes)' : 'Unsaved craft';
            if (isDirty) elements.craftStatusText.classList.add('dirty');
            return;
        }

        const label = elements.itemName.value.trim() || 'Untitled Craft';
        const attemptNum = currentProjectAttempts.find(a => a.id === currentAttemptId)?.attemptNumber;
        const attemptSuffix = attemptNum ? ` — Attempt ${attemptNum}` : '';
        const status = statusLabel(elements.craftStatus.value);
        elements.craftStatusText.textContent = isDirty
            ? `${label}${attemptSuffix} — ${status} (unsaved changes)`
            : `${label}${attemptSuffix} — ${status}`;
        elements.craftStatusText.classList.add(isDirty ? 'dirty' : 'saved');
    }

    function getFormPayload() {
        const rows = [...elements.expenseBody.querySelectorAll('.expense-row')].map(row => {
            const data = getRowData(row);
            return {
                currency: data.currency,
                customCurrency: data.customCurrency || null,
                quantity: data.quantity,
                unitPrice: data.unitPrice,
                priceSource: data.priceSource,
            };
        });

        return {
            itemName: elements.itemName.value.trim() || 'Untitled Craft',
            notes: elements.itemNotes.value,
            displayCurrency: elements.displayCurrency.value,
            status: elements.craftStatus.value,
            expenses: rows,
        };
    }

    function resolveRowSelection(row, data) {
        const priceSource = data.priceSource === 'Auto' ? 'auto' : 'manual';
        row.dataset.priceSource = priceSource;

        if (data.currency === 'custom' || data.customCurrency) {
            selectCurrencyItem(row, '', { isCustom: true, skipAutoPrice: true });
            row.querySelector('.custom-currency').value = data.customCurrency || '';
            row.dataset.priceSource = priceSource;
            updatePriceSourceBadge(row);
            return;
        }

        const name = data.currency;
        if (name && getPriceForName(name)) {
            selectCurrencyItem(row, name, { skipAutoPrice: true });
        } else if (name) {
            selectCurrencyItem(row, '', { isCustom: true, skipAutoPrice: true });
            row.querySelector('.custom-currency').value = name;
        } else {
            selectCurrencyItem(row, '', { isCustom: false, skipAutoPrice: true });
        }

        row.dataset.priceSource = priceSource;
        updatePriceSourceBadge(row);
    }

    function bindDragEvents(row) {
        row.addEventListener('dragstart', (e) => {
            dragSourceRow = row;
            row.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', '');
        });

        row.addEventListener('dragend', () => {
            row.classList.remove('dragging');
            elements.expenseBody.querySelectorAll('.expense-row').forEach(r => {
                r.classList.remove('drag-over');
            });
            dragSourceRow = null;
        });

        row.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (!dragSourceRow || dragSourceRow === row) return;
            row.classList.add('drag-over');
        });

        row.addEventListener('dragleave', () => {
            row.classList.remove('drag-over');
        });

        row.addEventListener('drop', (e) => {
            e.preventDefault();
            row.classList.remove('drag-over');
            if (!dragSourceRow || dragSourceRow === row) return;

            const rows = [...elements.expenseBody.querySelectorAll('.expense-row')];
            const sourceIndex = rows.indexOf(dragSourceRow);
            const targetIndex = rows.indexOf(row);

            if (sourceIndex < targetIndex) {
                row.after(dragSourceRow);
            } else {
                row.before(dragSourceRow);
            }

            markDirty();
        });
    }

    function bindComboboxEvents(row) {
        const input = row.querySelector('.currency-input');
        const list = row.querySelector('.currency-suggestions');
        let activeIndex = -1;

        const selectActive = () => {
            const items = [...list.querySelectorAll('li')];
            const active = items[activeIndex];
            if (!active) return;

            if (active.dataset.custom === 'true') {
                selectCurrencyItem(row, '', { isCustom: true });
            } else {
                selectCurrencyItem(row, active.dataset.name, { skipAutoPrice: false });
            }

            updateRowSubtotal(row);
            updateSummary();
            if (comparisonMode) {
                updateComparisonColumn(row);
                updateUpdatedCost();
            }
            markDirty();
        };

        input.addEventListener('focus', () => {
            renderSuggestions(row, input.value);
        });

        input.addEventListener('input', () => {
            row.dataset.isCustom = 'false';
            row.dataset.priceSource = 'manual';
            updatePriceSourceBadge(row);
            renderSuggestions(row, input.value);
            activeIndex = -1;
            updateRowSubtotal(row);
            updateSummary();
            if (comparisonMode) {
                updateComparisonColumn(row);
                updateUpdatedCost();
            }
            markDirty();
        });

        input.addEventListener('keydown', (e) => {
            const items = list.querySelectorAll('li:not(.hidden)');
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                activeIndex = Math.min(activeIndex + 1, items.length - 1);
                items.forEach((li, i) => li.classList.toggle('active', i === activeIndex));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                activeIndex = Math.max(activeIndex - 1, 0);
                items.forEach((li, i) => li.classList.toggle('active', i === activeIndex));
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (activeIndex >= 0) {
                    selectActive();
                } else if (input.value.trim()) {
                    const exact = currencyList.find(c => normalizeName(c.name) === normalizeName(input.value));
                    if (exact) {
                        selectCurrencyItem(row, exact.name);
                    } else {
                        selectCurrencyItem(row, '', { isCustom: true });
                        row.querySelector('.custom-currency').value = input.value.trim();
                    }
                    updateRowSubtotal(row);
                    updateSummary();
                    markDirty();
                }
            } else if (e.key === 'Escape') {
                closeAllSuggestionLists();
            }
        });

        list.addEventListener('mousedown', (e) => {
            const li = e.target.closest('li');
            if (!li) return;
            e.preventDefault();

            if (li.dataset.custom === 'true') {
                selectCurrencyItem(row, '', { isCustom: true });
            } else {
                selectCurrencyItem(row, li.dataset.name);
            }

            updateRowSubtotal(row);
            updateSummary();
            if (comparisonMode) {
                updateComparisonColumn(row);
                updateUpdatedCost();
            }
            markDirty();
        });

        document.addEventListener('click', (e) => {
            if (!row.contains(e.target)) {
                list.classList.add('hidden');
                input.setAttribute('aria-expanded', 'false');
            }
        });
    }

    function bindRowEvents(row) {
        const customInput = row.querySelector('.custom-currency');
        const priceInput = row.querySelector('.price-input');

        const onChange = () => {
            updateRowSubtotal(row);
            updateSummary();
            if (comparisonMode) {
                updateComparisonColumn(row);
                updateUpdatedCost();
            }
            markDirty();
        };

        bindComboboxEvents(row);
        bindDragEvents(row);

        const qtyInput = row.querySelector('.qty-input');
        qtyInput.addEventListener('input', onChange);

        const stepQty = (delta) => {
            const min = parseFloat(qtyInput.min) || 0;
            const step = parseFloat(qtyInput.step) || 1;
            const current = parseFloat(qtyInput.value) || 0;
            qtyInput.value = Math.max(min, current + delta * step);
            onChange();
        };

        row.querySelector('.qty-step-down').addEventListener('click', () => stepQty(-1));
        row.querySelector('.qty-step-up').addEventListener('click', () => stepQty(1));
        priceInput.addEventListener('input', () => {
            row.dataset.priceSource = 'manual';
            updatePriceSourceBadge(row);
            onChange();
        });
        customInput.addEventListener('input', () => {
            row.dataset.priceSource = 'manual';
            updatePriceSourceBadge(row);
            onChange();
        });

        row.querySelector('.remove-row').addEventListener('click', () => {
            row.remove();
            updateEmptyState();
            updateSummary();
            if (comparisonMode) updateUpdatedCost();
            markDirty();
        });
    }

    function addRow(data = {}, options = {}) {
        const { skipDirty = false, skipAutoPrice = false } = options;
        const fragment = elements.rowTemplate.content.cloneNode(true);
        const row = fragment.querySelector('.expense-row');

        row.dataset.priceSource = 'manual';
        row.dataset.isCustom = 'false';
        resolveRowSelection(row, data);

        row.querySelector('.qty-input').value = data.quantity ?? 1;
        row.querySelector('.price-input').value = data.unitPrice ?? 0;

        if (data.priceSource === 'Auto') {
            row.dataset.priceSource = 'auto';
        } else if (data.unitPrice !== undefined) {
            row.dataset.priceSource = data.priceSource === 'Auto' ? 'auto' : 'manual';
        }

        if (!skipAutoPrice && data.unitPrice === undefined && !isCustomRow(row)) {
            applyAutoPrice(row, true);
        }

        updatePriceSourceBadge(row);
        bindRowEvents(row);
        elements.expenseBody.appendChild(row);
        updateRowSubtotal(row);
        updateEmptyState();
        updateSummary();

        if (comparisonMode) {
            updateComparisonColumn(row);
            updateUpdatedCost();
        }

        if (!skipDirty) markDirty();
    }

    function applyCurrentPricesToForm() {
        if (!pricesAvailable()) return 0;

        let updatedCount = 0;
        elements.expenseBody.querySelectorAll('.expense-row').forEach(row => {
            const price = getCurrentUnitPriceForRow(row);
            if (price === null) return;

            row.querySelector('.price-input').value = formatPriceForInput(price);
            row.dataset.priceSource = 'auto';
            updatePriceSourceBadge(row);
            updateRowSubtotal(row);
            updatedCount++;
        });

        updateSummary();
        if (comparisonMode) refreshComparisonUI();
        markDirty();

        return updatedCount;
    }

    function populateAttemptSelect(attempts, selectedId) {
        const show = attempts.length > 1;
        elements.attemptSelectGroup.classList.toggle('hidden', !show);

        elements.attemptSelect.innerHTML = '';
        attempts.forEach(attempt => {
            const option = document.createElement('option');
            option.value = attempt.id;
            const status = attempt.status === 'Completed' ? 'Done'
                : attempt.status === 'Failed' ? 'Failed'
                    : 'WIP';
            const symbol = getSymbol(elements.displayCurrency.value);
            option.textContent = `Attempt ${attempt.attemptNumber} — ${status} — ${formatPrice(attempt.totalSpent, elements.displayCurrency.value)} ${symbol} — ${formatShortDate(attempt.updatedAt)}`;
            if (attempt.status === 'Failed') {
                option.className = 'attempt-option-failed';
            }
            elements.attemptSelect.appendChild(option);
        });

        suppressAttemptSelectChange = true;
        elements.attemptSelect.value = selectedId?.toString() ?? attempts[attempts.length - 1]?.id?.toString() ?? '';
        suppressAttemptSelectChange = false;
    }

    function clearForm(options = {}) {
        const { skipDirty = false } = options;

        currentProjectId = null;
        currentAttemptId = null;
        currentProjectAttempts = [];
        loadedDisplayCurrency = null;
        elements.itemName.value = '';
        elements.itemNotes.value = '';
        elements.displayCurrency.value = 'chaos';
        elements.craftStatus.value = 'InProgress';
        elements.expenseBody.innerHTML = '';
        elements.deleteCraftBtn.classList.add('hidden');
        elements.attemptSelectGroup.classList.add('hidden');
        elements.attemptSelect.innerHTML = '';

        suppressCraftSelectChange = true;
        elements.craftSelect.value = '';
        suppressCraftSelectChange = false;

        addRow({}, { skipDirty: true, skipAutoPrice: false });

        if (!skipDirty) {
            isDirty = false;
        }

        resetComparisonMode();
        updateSavedCraftActionsVisibility();
        updateStatusText();
    }

    function populateFormFromAttempt(attempt, attempts) {
        currentProjectId = attempt.craftId;
        currentAttemptId = attempt.id;
        currentProjectAttempts = attempts;
        elements.itemName.value = attempt.itemName === 'Untitled Craft' ? '' : attempt.itemName;
        elements.itemNotes.value = attempt.notes || '';
        elements.displayCurrency.value = attempt.displayCurrency || 'chaos';
        loadedDisplayCurrency = attempt.displayCurrency || 'chaos';
        elements.craftStatus.value = attempt.status;
        elements.expenseBody.innerHTML = '';
        elements.deleteCraftBtn.classList.remove('hidden');

        populateAttemptSelect(attempts, attempt.id);

        if (attempt.expenses?.length) {
            attempt.expenses.forEach(expense => addRow(expense, { skipDirty: true, skipAutoPrice: true }));
        } else {
            addRow({}, { skipDirty: true, skipAutoPrice: false });
        }

        rememberAttempt(currentProjectId, currentAttemptId);
        isDirty = false;
        resetComparisonMode();
        updateSavedCraftActionsVisibility();
        updateStatusText();
    }

    async function fetchCraftList(selectId) {
        const response = await fetch('/api/crafts');
        if (!response.ok) throw new Error('Failed to load crafts');

        const crafts = await response.json();
        const previous = elements.craftSelect.value;

        elements.craftSelect.innerHTML = '<option value="">— Select a saved craft —</option>';
        crafts.forEach(craft => {
            const option = document.createElement('option');
            option.value = craft.id;
            const name = craft.itemName || 'Untitled Craft';
            const status = craft.latestStatus === 'Completed' ? 'Done'
                : craft.latestStatus === 'Failed' ? 'Failed'
                    : 'WIP';
            const symbol = getSymbol(craft.displayCurrency);
            const attemptNote = craft.attemptCount > 1 ? ` · ${craft.attemptCount} attempts` : '';
            option.textContent = `${name} (${status}${attemptNote}) — ${formatPrice(craft.totalSpentAllAttempts, craft.displayCurrency)} ${symbol} — ${formatDate(craft.updatedAt)}`;
            elements.craftSelect.appendChild(option);
        });

        suppressCraftSelectChange = true;
        elements.craftSelect.value = selectId ?? previous ?? (currentProjectId?.toString() ?? '');
        suppressCraftSelectChange = false;
    }

    async function loadProject(projectId, attemptId = null) {
        const response = await fetch(`/api/crafts/${projectId}`);
        if (!response.ok) throw new Error('Failed to load craft');

        const project = await response.json();
        const attempts = project.attempts || [];
        const targetAttemptId = attemptId
            ?? getRememberedAttempt(projectId)
            ?? attempts[attempts.length - 1]?.id;

        if (!targetAttemptId) {
            throw new Error('No attempts found for project');
        }

        await loadAttempt(projectId, targetAttemptId, attempts);
    }

    async function loadAttempt(projectId, attemptId, knownAttempts = null) {
        const response = await fetch(`/api/crafts/${projectId}/attempts/${attemptId}`);
        if (!response.ok) throw new Error('Failed to load attempt');

        const attempt = await response.json();
        let attempts = knownAttempts;

        if (!attempts) {
            const projectResponse = await fetch(`/api/crafts/${projectId}`);
            if (!projectResponse.ok) throw new Error('Failed to load project');
            const project = await projectResponse.json();
            attempts = project.attempts || [];
        }

        populateFormFromAttempt(attempt, attempts);

        suppressCraftSelectChange = true;
        elements.craftSelect.value = projectId.toString();
        suppressCraftSelectChange = false;
    }

    async function saveCraft() {
        const payload = getFormPayload();

        let url;
        let method;

        if (currentProjectId && currentAttemptId) {
            url = `/api/crafts/${currentProjectId}/attempts/${currentAttemptId}`;
            method = 'PUT';
        } else {
            url = '/api/crafts';
            method = 'POST';
        }

        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });

        if (!response.ok) throw new Error('Failed to save craft');

        const attempt = await response.json();
        currentProjectId = attempt.craftId;
        currentAttemptId = attempt.id;
        isDirty = false;
        elements.deleteCraftBtn.classList.remove('hidden');

        const projectResponse = await fetch(`/api/crafts/${currentProjectId}`);
        const project = await projectResponse.json();
        currentProjectAttempts = project.attempts || [];
        populateAttemptSelect(currentProjectAttempts, currentAttemptId);
        rememberAttempt(currentProjectId, currentAttemptId);

        loadedDisplayCurrency = elements.displayCurrency.value;
        await fetchCraftList(currentProjectId.toString());
        updateSavedCraftActionsVisibility();
        updateStatusText(`Saved ${formatDate(attempt.updatedAt)}`);
        showToast('Craft saved successfully');
    }

    async function createNewAttempt() {
        if (!currentProjectId) return;

        if (isDirty && !confirm('Start a new attempt? Unsaved changes will be lost.')) return;

        const response = await fetch(`/api/crafts/${currentProjectId}/attempts`, { method: 'POST' });
        if (!response.ok) throw new Error('Failed to create attempt');

        const attempt = await response.json();
        const projectResponse = await fetch(`/api/crafts/${currentProjectId}`);
        const project = await projectResponse.json();
        const attempts = project.attempts || [];

        populateFormFromAttempt(attempt, attempts);
        await fetchCraftList(currentProjectId.toString());
        showToast(`Attempt ${attempt.attemptNumber} created`);
    }

    async function markAttemptFailed() {
        if (!currentProjectId || !currentAttemptId) return;

        const attemptNum = currentProjectAttempts.find(a => a.id === currentAttemptId)?.attemptNumber ?? '';
        if (!confirm(`Mark attempt ${attemptNum} as failed?`)) return;

        elements.craftStatus.value = 'Failed';
        await saveCraft();
        showToast('Attempt marked as failed', 'warning');
    }

    async function deleteCraft() {
        if (!currentProjectId) return;

        const name = elements.itemName.value.trim() || 'Untitled Craft';
        if (!confirm(`Delete "${name}" and all attempts? This cannot be undone.`)) return;

        const response = await fetch(`/api/crafts/${currentProjectId}`, { method: 'DELETE' });
        if (!response.ok) throw new Error('Failed to delete craft');

        await fetchCraftList();
        clearForm();
        showToast('Craft deleted', 'warning');
    }

    async function duplicateCraft() {
        if (!currentProjectId) return;

        const name = elements.itemName.value.trim() || 'Untitled Craft';
        if (!confirm(`Duplicate "${name}" as a new craft?`)) return;

        const response = await fetch(`/api/crafts/${currentProjectId}/duplicate`, { method: 'POST' });
        if (!response.ok) throw new Error('Failed to duplicate craft');

        const project = await response.json();
        await fetchCraftList(project.id.toString());
        await loadProject(project.id);
        showToast('Craft duplicated');
    }

    function resetForm() {
        if (isDirty && !confirm('Clear the form? Unsaved changes will be lost.')) return;
        clearForm();
    }

    function populateLeagueSelect() {
        elements.leagueSelect.innerHTML = '';
        leagues.forEach(league => {
            const option = document.createElement('option');
            option.value = league.name;
            const suffix = league.isCurrent ? ' (active)' : league.hardcore ? ' (HC)' : '';
            option.textContent = `${league.displayName}${suffix}`;
            elements.leagueSelect.appendChild(option);
        });

        const saved = localStorage.getItem(LEAGUE_STORAGE_KEY);
        const defaultLeague = saved
            || leagues.find(l => l.isCurrent)?.name
            || leagues[0]?.name
            || '';

        if (defaultLeague && leagues.some(l => l.name === defaultLeague)) {
            elements.leagueSelect.value = defaultLeague;
        }
    }

    async function loadLeagues() {
        const response = await fetch('/api/leagues');
        if (!response.ok) throw new Error('Failed to load leagues');
        leagues = await response.json();
        populateLeagueSelect();
    }

    async function loadPrices(forceRefresh = false) {
        const league = elements.leagueSelect.value;
        if (!league) return;

        elements.priceStatus.textContent = forceRefresh ? 'Refreshing prices…' : 'Loading prices…';
        elements.priceStatus.classList.remove('stale', 'error');

        const url = forceRefresh
            ? `/api/prices/refresh?league=${encodeURIComponent(league)}`
            : `/api/prices?league=${encodeURIComponent(league)}`;

        const response = await fetch(url, forceRefresh ? { method: 'POST' } : undefined);
        if (!response.ok) {
            updatePriceStatus(null, 'Could not load prices from poe.ninja');
            return;
        }

        priceOverview = await response.json();
        buildPriceIndex(priceOverview);
        buildCurrencyList(priceOverview);
        updatePriceStatus(priceOverview);

        if (forceRefresh) {
            elements.expenseBody.querySelectorAll('.expense-row').forEach(row => {
                if (row.dataset.priceSource === 'auto') {
                    applyAutoPrice(row, true);
                    updateRowSubtotal(row);
                }
            });
            updateSummary();
        }

        if (comparisonMode) {
            refreshComparisonUI();
        }

        updateSavedCraftActionsVisibility();
    }

    async function init() {
        try {
            await Promise.all([fetchCraftList(), loadLeagues()]);
        } catch {
            updateStatusText('Could not load saved crafts or leagues');
        }

        try {
            await loadPrices(false);
        } catch {
            updatePriceStatus(null, 'Could not load prices');
        }

        clearForm({ skipDirty: true });
        updateSavedCraftActionsVisibility();
    }

    elements.addRowBtn.addEventListener('click', () => addRow());
    elements.resetBtn.addEventListener('click', resetForm);
    elements.newCraftBtn.addEventListener('click', () => {
        if (isDirty && !confirm('Start a new craft? Unsaved changes will be lost.')) return;
        clearForm();
    });
    elements.saveCraftBtn.addEventListener('click', () => {
        saveCraft().catch(() => {
            updateStatusText('Failed to save craft');
            showToast('Failed to save craft', 'warning');
        });
    });
    elements.deleteCraftBtn.addEventListener('click', () => {
        deleteCraft().catch(() => {
            updateStatusText('Failed to delete craft');
            showToast('Failed to delete craft', 'warning');
        });
    });
    elements.duplicateCraftBtn.addEventListener('click', () => {
        duplicateCraft().catch(() => showToast('Failed to duplicate craft', 'warning'));
    });
    elements.newAttemptBtn.addEventListener('click', () => {
        createNewAttempt().catch(() => showToast('Failed to create attempt', 'warning'));
    });
    elements.markFailedBtn.addEventListener('click', () => {
        markAttemptFailed().catch(() => showToast('Failed to mark attempt', 'warning'));
    });
    elements.toggleCompareBtn.addEventListener('click', () => {
        setComparisonMode(!comparisonMode);
    });
    elements.applyCurrentPricesBtn.addEventListener('click', () => {
        if (!pricesAvailable()) return;
        const count = elements.expenseBody.querySelectorAll('.expense-row').length;
        if (!confirm(`Apply current poe.ninja prices to matching items? (${count} row(s) — custom/unknown items are skipped)`)) return;
        const updated = applyCurrentPricesToForm();
        if (updated === 0) {
            showToast('No rows had a matching current price', 'warning');
        } else {
            showToast(`Updated ${updated} row(s) with current prices`);
        }
    });
    elements.refreshPricesBtn.addEventListener('click', () => {
        loadPrices(true).catch(() => updatePriceStatus(null, 'Failed to refresh prices'));
    });

    elements.leagueSelect.addEventListener('change', () => {
        localStorage.setItem(LEAGUE_STORAGE_KEY, elements.leagueSelect.value);
        loadPrices(false).catch(() => updatePriceStatus(null, 'Failed to load prices for league'));
    });

    elements.craftSelect.addEventListener('change', () => {
        if (suppressCraftSelectChange) return;

        const id = elements.craftSelect.value;
        if (!id) {
            if (isDirty && !confirm('Switch away? Unsaved changes will be lost.')) {
                suppressCraftSelectChange = true;
                elements.craftSelect.value = currentProjectId?.toString() ?? '';
                suppressCraftSelectChange = false;
                return;
            }
            clearForm();
            return;
        }

        if (isDirty && !confirm('Load this craft? Unsaved changes will be lost.')) {
            suppressCraftSelectChange = true;
            elements.craftSelect.value = currentProjectId?.toString() ?? '';
            suppressCraftSelectChange = false;
            return;
        }

        loadProject(id).catch(() => updateStatusText('Failed to load craft'));
    });

    elements.attemptSelect.addEventListener('change', () => {
        if (suppressAttemptSelectChange) return;

        const attemptId = parseInt(elements.attemptSelect.value, 10);
        if (!attemptId || !currentProjectId) return;

        if (isDirty && !confirm('Switch attempt? Unsaved changes will be lost.')) {
            suppressAttemptSelectChange = true;
            elements.attemptSelect.value = currentAttemptId?.toString() ?? '';
            suppressAttemptSelectChange = false;
            return;
        }

        loadAttempt(currentProjectId, attemptId, currentProjectAttempts)
            .catch(() => updateStatusText('Failed to load attempt'));
    });

    elements.displayCurrency.addEventListener('change', () => {
        if (suppressDisplayCurrencyChange) return;

        const newCurrency = elements.displayCurrency.value;
        const fromCurrency = loadedDisplayCurrency ?? newCurrency;

        if (currentAttemptId !== null && newCurrency !== fromCurrency) {
            const rates = getExchangeRates();
            if (!rates) {
                showToast('Exchange rates unavailable — refresh prices first', 'warning');
                suppressDisplayCurrencyChange = true;
                elements.displayCurrency.value = fromCurrency;
                suppressDisplayCurrencyChange = false;
                return;
            }

            const fromLabel = currencyLabels[fromCurrency] || fromCurrency;
            const toLabel = currencyLabels[newCurrency] || newCurrency;
            if (!confirm(`Convert saved unit prices from ${fromLabel} to ${toLabel} using current exchange rates?`)) {
                suppressDisplayCurrencyChange = true;
                elements.displayCurrency.value = fromCurrency;
                suppressDisplayCurrencyChange = false;
                return;
            }

            if (!convertManualPrices(fromCurrency, newCurrency)) {
                showToast('Could not convert prices', 'warning');
                suppressDisplayCurrencyChange = true;
                elements.displayCurrency.value = fromCurrency;
                suppressDisplayCurrencyChange = false;
                return;
            }

            loadedDisplayCurrency = newCurrency;
        }

        refreshAutoPricedRows();
        updateSummary();
        if (currentProjectAttempts.length > 1) {
            populateAttemptSelect(currentProjectAttempts, currentAttemptId);
        }
        if (comparisonMode) {
            refreshComparisonUI();
        }
        markDirty();
    });

    elements.craftStatus.addEventListener('change', markDirty);
    elements.itemName.addEventListener('input', markDirty);
    elements.itemNotes.addEventListener('input', markDirty);

    init();
})();
