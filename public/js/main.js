import * as api from './api.js';
import { setupAuth } from './auth.js';
import {
  formatCop,
  formatUsd,
  convertCopToUsd,
  convertUsdToCop,
  getCurrentMonthIso,
  getTodayIso,
} from './formatters.js';
import {
  showInlineAlert,
  clearInlineAlert,
  showGlobalAlert,
  renderExchangeRateBadge,
  renderCurrencyToggle,
  renderSummary,
  renderCategorySelectOptions,
  renderCategoriesList,
  renderTransactionsTable,
} from './dom.js';

const state = {
  user: null,
  categories: [],
  transactions: [],
  summary: null,
  rateInfo: { base: 'USD', target: 'COP', rate: 4000, source: 'fallback' },
  displayCurrency: 'COP',
  filters: {
    month: getCurrentMonthIso(),
    type: '',
    categoryId: '',
    search: '',
  },
  pendingDeleteAction: null,
};

const authSection = document.querySelector('#auth-section');
const dashboardSection = document.querySelector('#dashboard-section');
const navUserControls = document.querySelector('#nav-user-controls');
const navUserName = document.querySelector('#nav-user-name');

const summaryMonthInput = document.querySelector('#summary-month-input');
const filterMonthInput = document.querySelector('#filter-month');
const filterTypeSelect = document.querySelector('#filter-type');
const filterCategorySelect = document.querySelector('#filter-category');
const filterSearchInput = document.querySelector('#filter-search');

const categoryForm = document.querySelector('#category-form');
const categoryEditId = document.querySelector('#category-edit-id');
const categoryNameInput = document.querySelector('#category-name-input');
const categoryTypeInput = document.querySelector('#category-type-input');
const categoryColorInput = document.querySelector('#category-color-input');
const categorySaveBtn = document.querySelector('#category-save-btn');
const categoryCancelEditBtn = document.querySelector('#category-cancel-edit-btn');
const categoryAlert = document.querySelector('#category-alert');

const txForm = document.querySelector('#transaction-form');
const txModalTitle = document.querySelector('#tx-modal-title');
const txModalAlert = document.querySelector('#tx-modal-alert');
const txEditId = document.querySelector('#tx-edit-id');
const txTypeSelect = document.querySelector('#tx-type');
const txCategorySelect = document.querySelector('#tx-category');
const txDescriptionInput = document.querySelector('#tx-description');
const txAmountInput = document.querySelector('#tx-amount');
const txCurrencySelect = document.querySelector('#tx-currency');
const txDateInput = document.querySelector('#tx-date');
const txConversionPreview = document.querySelector('#tx-conversion-preview');

const budgetForm = document.querySelector('#budget-form');
const budgetAmountInput = document.querySelector('#budget-amount-cop');
const budgetCurrencySelect = document.querySelector('#budget-currency');
const budgetModalAlert = document.querySelector('#budget-modal-alert');

const txModal = new bootstrap.Modal(document.querySelector('#transaction-modal'));
const budgetModal = new bootstrap.Modal(document.querySelector('#budget-modal'));
const confirmDeleteModal = new bootstrap.Modal(
  document.querySelector('#confirm-delete-modal')
);

function toggleAuthenticatedView(isAuthenticated) {
  authSection.classList.toggle('d-none', isAuthenticated);
  dashboardSection.classList.toggle('d-none', !isAuthenticated);
  navUserControls.classList.toggle('d-none', !isAuthenticated);
  navUserControls.classList.toggle('d-flex', isAuthenticated);
}

function getVisibleTransactions() {
  const query = state.filters.search.trim().toLowerCase();
  if (!query) return state.transactions;

  return state.transactions.filter(
    (tx) =>
      tx.description.toLowerCase().includes(query) ||
      tx.category_name.toLowerCase().includes(query)
  );
}

function renderFilteredTransactions() {
  renderTransactionsTable(
    getVisibleTransactions(),
    state.displayCurrency,
    state.rateInfo.rate
  );
}

function updateTxCategoryOptions(selectedType, selectedCategoryId = '') {
  const filtered = state.categories.filter((cat) => cat.type === selectedType);
  renderCategorySelectOptions(txCategorySelect, filtered);
  if (
    selectedCategoryId &&
    filtered.some((c) => String(c.id) === String(selectedCategoryId))
  ) {
    txCategorySelect.value = String(selectedCategoryId);
  }
}

function updateTxConversionPreview() {
  const amount = Number(txAmountInput.value);
  const currency = txCurrencySelect.value;
  const rate = state.rateInfo.rate;

  if (!Number.isFinite(amount) || amount <= 0) {
    txConversionPreview.textContent = '';
    return;
  }

  if (currency === 'USD') {
    const cop = convertUsdToCop(amount, rate);
    txConversionPreview.textContent = `Equivalente estimado: ${formatCop(cop)} (tasa ${formatCop(rate)})`;
  } else {
    const usd = convertCopToUsd(amount, rate);
    txConversionPreview.textContent = `Equivalente estimado: ${formatUsd(usd)} (tasa ${formatCop(rate)})`;
  }
}

function resetCategoryForm() {
  categoryEditId.value = '';
  categoryForm.reset();
  categoryColorInput.value = '#0d6efd';
  categorySaveBtn.textContent = 'Crear';
  categoryCancelEditBtn.classList.add('d-none');
}

async function loadExchangeRate() {
  try {
    state.rateInfo = await api.getExchangeRate();
    renderExchangeRateBadge(state.rateInfo);
  } catch {
    renderExchangeRateBadge(state.rateInfo);
  }
}

async function refreshSummary() {
  const targetMonth = state.filters.month || getCurrentMonthIso();
  state.summary = await api.getMonthlySummary(targetMonth);
  if (state.summary?.exchangeRate) {
    state.rateInfo = state.summary.exchangeRate;
    renderExchangeRateBadge(state.rateInfo);
  }
  renderSummary(state.summary, state.displayCurrency);
}

async function refreshTransactions() {
  const loadingEl = document.querySelector('#transactions-loading');
  loadingEl.classList.remove('d-none');

  try {
    state.transactions = await api.getTransactions({
      month: state.filters.month,
      type: state.filters.type,
      categoryId: state.filters.categoryId,
    });
    renderFilteredTransactions();
  } finally {
    loadingEl.classList.add('d-none');
  }
}

async function refreshCategories() {
  state.categories = await api.getCategories();
  renderCategoriesList(state.categories);
  renderCategorySelectOptions(filterCategorySelect, state.categories, {
    includeAllOption: true,
  });
}

async function loadDashboardData() {
  await Promise.all([
    refreshCategories(),
    refreshSummary(),
    refreshTransactions(),
  ]);
}

function openCreateTransactionModal() {
  clearInlineAlert(txModalAlert);
  txEditId.value = '';
  txModalTitle.textContent = 'Nueva transacción';
  txForm.reset();
  txTypeSelect.value = 'expense';
  txCurrencySelect.value = state.displayCurrency;
  txDateInput.value = getTodayIso();
  updateTxCategoryOptions('expense');
  txConversionPreview.textContent = '';
  txModal.show();
}

function openEditTransactionModal(tx) {
  clearInlineAlert(txModalAlert);
  txEditId.value = String(tx.id);
  txModalTitle.textContent = 'Editar transacción';
  txTypeSelect.value = tx.type;
  updateTxCategoryOptions(tx.type, tx.category_id);
  txDescriptionInput.value = tx.description;
  txAmountInput.value = String(tx.amount);
  txCurrencySelect.value = tx.currency;
  txDateInput.value = tx.transaction_date;
  updateTxConversionPreview();
  txModal.show();
}

function requestDeleteConfirmation(message, onConfirm) {
  document.querySelector('#confirm-delete-message').textContent = message;
  state.pendingDeleteAction = onConfirm;
  confirmDeleteModal.show();
}

function resetStateOnLogout() {
  state.user = null;
  state.categories = [];
  state.transactions = [];
  state.summary = null;
  state.displayCurrency = 'COP';
  state.filters = {
    month: getCurrentMonthIso(),
    type: '',
    categoryId: '',
    search: '',
  };
  resetCategoryForm();
  clearInlineAlert(categoryAlert);
  toggleAuthenticatedView(false);
}

async function handleAuthenticated(user) {
  state.user = user;
  state.displayCurrency = user.preferred_currency || 'COP';
  navUserName.textContent = user.name;

  summaryMonthInput.value = state.filters.month;
  filterMonthInput.value = state.filters.month;
  renderCurrencyToggle(state.displayCurrency);
  toggleAuthenticatedView(true);

  try {
    await loadDashboardData();
  } catch (err) {
    showGlobalAlert(err.message || 'Error al cargar los datos.', 'danger');
  }
}

function bindDashboardEvents() {
  // Cambio rápido de moneda COP / USD en navbar
  navUserControls.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-currency-switch]');
    if (!btn) return;

    const nextCurrency = btn.dataset.currencySwitch;
    if (nextCurrency === state.displayCurrency) return;

    state.displayCurrency = nextCurrency;
    renderCurrencyToggle(nextCurrency);
    if (state.summary) renderSummary(state.summary, nextCurrency);
    renderFilteredTransactions();

    try {
      const { user } = await api.updateBudget({ preferredCurrency: nextCurrency });
      state.user = user;
    } catch (err) {
      showGlobalAlert(err.message, 'danger');
    }
  });

  summaryMonthInput.addEventListener('change', async () => {
    const nextMonth = summaryMonthInput.value || getCurrentMonthIso();
    state.filters.month = nextMonth;
    filterMonthInput.value = nextMonth;
    await Promise.all([refreshSummary(), refreshTransactions()]);
  });

  filterMonthInput.addEventListener('change', async () => {
    state.filters.month = filterMonthInput.value;
    if (filterMonthInput.value) {
      summaryMonthInput.value = filterMonthInput.value;
      await refreshSummary();
    }
    await refreshTransactions();
  });

  filterTypeSelect.addEventListener('change', async () => {
    state.filters.type = filterTypeSelect.value;
    await refreshTransactions();
  });

  filterCategorySelect.addEventListener('change', async () => {
    state.filters.categoryId = filterCategorySelect.value;
    await refreshTransactions();
  });

  filterSearchInput.addEventListener('input', () => {
    state.filters.search = filterSearchInput.value;
    renderFilteredTransactions();
  });

  document.querySelector('#clear-filters-btn').addEventListener('click', async () => {
    const currentMonth = getCurrentMonthIso();
    state.filters = {
      month: currentMonth,
      type: '',
      categoryId: '',
      search: '',
    };
    summaryMonthInput.value = currentMonth;
    filterMonthInput.value = currentMonth;
    filterTypeSelect.value = '';
    filterCategorySelect.value = '';
    filterSearchInput.value = '';
    await Promise.all([refreshSummary(), refreshTransactions()]);
  });

  // Modal Transacciones
  document
    .querySelector('#open-tx-modal-btn')
    .addEventListener('click', openCreateTransactionModal);

  txTypeSelect.addEventListener('change', () => {
    updateTxCategoryOptions(txTypeSelect.value);
  });

  txAmountInput.addEventListener('input', updateTxConversionPreview);
  txCurrencySelect.addEventListener('change', updateTxConversionPreview);

  txForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearInlineAlert(txModalAlert);

    const submitBtn = document.querySelector('#tx-submit-btn');
    submitBtn.disabled = true;

    const payload = {
      categoryId: Number(txCategorySelect.value),
      type: txTypeSelect.value,
      description: txDescriptionInput.value.trim(),
      amount: Number(txAmountInput.value),
      currency: txCurrencySelect.value,
      transactionDate: txDateInput.value,
    };

    try {
      const editId = txEditId.value;
      if (editId) {
        await api.updateTransaction(editId, payload);
        showGlobalAlert('Transacción actualizada correctamente.');
      } else {
        await api.createTransaction(payload);
        showGlobalAlert('Transacción registrada correctamente.');
      }
      txModal.hide();
      await Promise.all([refreshSummary(), refreshTransactions()]);
    } catch (err) {
      showInlineAlert(txModalAlert, err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Delegación de eventos en tabla de transacciones
  document
    .querySelector('#transactions-tbody')
    .addEventListener('click', (event) => {
      const btn = event.target.closest('[data-tx-action]');
      if (!btn) return;

      const id = Number(btn.dataset.id);
      const tx = state.transactions.find((item) => item.id === id);
      if (!tx) return;

      if (btn.dataset.txAction === 'edit') {
        openEditTransactionModal(tx);
        return;
      }

      if (btn.dataset.txAction === 'delete') {
        requestDeleteConfirmation(
          `¿Deseas eliminar "${tx.description}"? Esta acción no se puede deshacer.`,
          async () => {
            await api.deleteTransaction(id);
            showGlobalAlert('Transacción eliminada.');
            await Promise.all([refreshSummary(), refreshTransactions()]);
          }
        );
      }
    });

  // CRUD Categorías
  categoryForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearInlineAlert(categoryAlert);
    categorySaveBtn.disabled = true;

    const payload = {
      name: categoryNameInput.value.trim(),
      type: categoryTypeInput.value,
      color: categoryColorInput.value,
    };

    try {
      const editId = categoryEditId.value;
      if (editId) {
        await api.updateCategory(editId, payload);
        showGlobalAlert('Categoría actualizada.');
      } else {
        await api.createCategory(payload);
        showGlobalAlert('Categoría creada.');
      }
      resetCategoryForm();
      await Promise.all([
        refreshCategories(),
        refreshSummary(),
        refreshTransactions(),
      ]);
    } catch (err) {
      showInlineAlert(categoryAlert, err.message);
    } finally {
      categorySaveBtn.disabled = false;
    }
  });

  categoryCancelEditBtn.addEventListener('click', () => {
    clearInlineAlert(categoryAlert);
    resetCategoryForm();
  });

  // Delegación de eventos en lista de categorías
  document
    .querySelector('#categories-list')
    .addEventListener('click', (event) => {
      const btn = event.target.closest('[data-category-action]');
      if (!btn) return;

      clearInlineAlert(categoryAlert);
      const id = Number(btn.dataset.id);
      const cat = state.categories.find((item) => item.id === id);
      if (!cat) return;

      if (btn.dataset.categoryAction === 'edit') {
        categoryEditId.value = String(cat.id);
        categoryNameInput.value = cat.name;
        categoryTypeInput.value = cat.type;
        categoryColorInput.value = cat.color || '#0d6efd';
        categorySaveBtn.textContent = 'Guardar';
        categoryCancelEditBtn.classList.remove('d-none');
        categoryNameInput.focus();
        return;
      }

      if (btn.dataset.categoryAction === 'delete') {
        requestDeleteConfirmation(
          `¿Deseas eliminar la categoría "${cat.name}"?`,
          async () => {
            try {
              await api.deleteCategory(id);
              if (categoryEditId.value === String(id)) {
                resetCategoryForm();
              }
              showGlobalAlert('Categoría eliminada.');
              await refreshCategories();
            } catch (err) {
              showInlineAlert(categoryAlert, err.message);
            }
          }
        );
      }
    });

  // Modal Editar Presupuesto
  document.querySelector('#open-budget-modal-btn').addEventListener('click', () => {
    clearInlineAlert(budgetModalAlert);
    budgetAmountInput.value = String(state.user?.monthly_budget_cop || 0);
    budgetCurrencySelect.value = state.displayCurrency;
    budgetModal.show();
  });

  budgetForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearInlineAlert(budgetModalAlert);

    const submitBtn = document.querySelector('#budget-submit-btn');
    submitBtn.disabled = true;

    try {
      const payload = {
        monthlyBudgetCop: Number(budgetAmountInput.value),
        preferredCurrency: budgetCurrencySelect.value,
      };
      const { user } = await api.updateBudget(payload);
      state.user = user;
      state.displayCurrency = user.preferred_currency;
      renderCurrencyToggle(state.displayCurrency);
      budgetModal.hide();
      await refreshSummary();
      renderFilteredTransactions();
      showGlobalAlert('Presupuesto actualizado correctamente.');
    } catch (err) {
      showInlineAlert(budgetModalAlert, err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Confirmar eliminación en modal
  document
    .querySelector('#confirm-delete-btn')
    .addEventListener('click', async () => {
      if (!state.pendingDeleteAction) return;
      const btn = document.querySelector('#confirm-delete-btn');
      btn.disabled = true;

      try {
        await state.pendingDeleteAction();
      } catch (err) {
        showGlobalAlert(err.message, 'danger');
      } finally {
        state.pendingDeleteAction = null;
        btn.disabled = false;
        confirmDeleteModal.hide();
      }
    });
}

async function initApp() {
  const auth = setupAuth({
    onAuthenticated: handleAuthenticated,
    onLogout: resetStateOnLogout,
  });

  api.setUnauthorizedHandler(() => {
    api.clearToken();
    resetStateOnLogout();
    auth.showAuthMessage('Tu sesión expiró. Inicia sesión nuevamente.');
  });

  bindDashboardEvents();
  await loadExchangeRate();

  const restoredUser = await auth.restoreSession();
  if (restoredUser) {
    await handleAuthenticated(restoredUser);
  } else {
    toggleAuthenticatedView(false);
  }
}

initApp();
