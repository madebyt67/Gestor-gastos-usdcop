import {
  formatCop,
  formatUsd,
  formatDualCurrency,
  formatDateShort,
} from './formatters.js';

/**
 * Crea elementos del DOM asignando texto únicamente vía textContent (previene XSS).
 */
function createEl(tag, { className, text, attrs, dataset, children } = {}) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);

  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value !== undefined && value !== null) {
        element.setAttribute(key, String(value));
      }
    }
  }

  if (dataset) {
    for (const [key, value] of Object.entries(dataset)) {
      if (value !== undefined && value !== null) {
        element.dataset[key] = String(value);
      }
    }
  }

  if (children) {
    for (const child of children) {
      if (child) element.append(child);
    }
  }

  return element;
}

export function showInlineAlert(container, message, variant = 'danger') {
  container.className = `alert alert-${variant} py-2 small`;
  container.textContent = message;
  container.classList.remove('d-none');
}

export function clearInlineAlert(container) {
  container.textContent = '';
  container.classList.add('d-none');
}

export function showGlobalAlert(message, variant = 'success') {
  const container = document.querySelector('#global-alert-container');
  container.replaceChildren();

  const alert = createEl('div', {
    className: `alert alert-${variant} alert-dismissible fade show shadow-xs`,
    attrs: { role: 'alert' },
    children: [
      createEl('span', { text: message }),
      createEl('button', {
        className: 'btn-close',
        attrs: {
          type: 'button',
          'data-bs-dismiss': 'alert',
          'aria-label': 'Cerrar alerta',
        },
      }),
    ],
  });

  container.append(alert);

  window.setTimeout(() => {
    if (alert.isConnected) {
      alert.remove();
    }
  }, 5000);
}

export function renderExchangeRateBadge(rateInfo) {
  const rateText = document.querySelector('#exchange-rate-text');
  const rateSource = document.querySelector('#exchange-rate-source');
  const inlineRate = document.querySelector('#summary-rate-inline');

  const formatted = formatCop(rateInfo.rate);
  rateText.textContent = `1 USD = ${formatted}`;
  if (inlineRate) {
    inlineRate.textContent = `1 USD = ${formatted}`;
  }

  const sourceVariantMap = {
    live: 'text-bg-success',
    cache: 'text-bg-info',
    fallback: 'text-bg-warning',
  };
  rateSource.className = `badge ${sourceVariantMap[rateInfo.source] || 'text-bg-secondary'}`;
  rateSource.textContent = rateInfo.source;
}

export function renderCurrencyToggle(displayCurrency) {
  const buttons = document.querySelectorAll('[data-currency-switch]');
  buttons.forEach((btn) => {
    const isActive = btn.dataset.currencySwitch === displayCurrency;
    btn.classList.toggle('active', isActive);
  });
  const activeLabel = document.querySelector('#active-currency-label');
  if (activeLabel) {
    activeLabel.textContent = displayCurrency;
  }
}

export function renderSummary(summary, displayCurrency) {
  const rate = summary.exchangeRate?.rate || 4000;

  const incomeFmt = formatDualCurrency(summary.totalIncomeCop, displayCurrency, rate);
  document.querySelector('#kpi-income-primary').textContent = incomeFmt.primary;
  document.querySelector('#kpi-income-secondary').textContent = incomeFmt.secondary;

  const expenseFmt = formatDualCurrency(summary.totalExpenseCop, displayCurrency, rate);
  document.querySelector('#kpi-expense-primary').textContent = expenseFmt.primary;
  document.querySelector('#kpi-expense-secondary').textContent = expenseFmt.secondary;

  const balanceFmt = formatDualCurrency(summary.balanceCop, displayCurrency, rate);
  const balancePrimaryEl = document.querySelector('#kpi-balance-primary');
  balancePrimaryEl.textContent = balanceFmt.primary;
  balancePrimaryEl.classList.toggle('text-success', summary.balanceCop >= 0);
  balancePrimaryEl.classList.toggle('text-danger', summary.balanceCop < 0);
  document.querySelector('#kpi-balance-secondary').textContent = balanceFmt.secondary;

  const budgetFmt = formatDualCurrency(summary.budgetCop, displayCurrency, rate);
  document.querySelector('#kpi-budget-primary').textContent =
    summary.budgetCop > 0 ? budgetFmt.primary : 'Sin definir';

  const progressBar = document.querySelector('#budget-progress-bar');
  const budgetStatus = document.querySelector('#kpi-budget-status');
  const warningBanner = document.querySelector('#budget-warning-banner');

  if (summary.budgetCop <= 0 || summary.budgetUsedPercent === null) {
    progressBar.style.width = '0%';
    progressBar.setAttribute('aria-valuenow', '0');
    progressBar.className = 'progress-bar bg-secondary';
    budgetStatus.textContent = 'Configura un tope mensual en COP';
    warningBanner.classList.add('d-none');
  } else {
    const pct = summary.budgetUsedPercent;
    const clampedWidth = Math.min(pct, 100);
    progressBar.style.width = `${clampedWidth}%`;
    progressBar.setAttribute('aria-valuenow', String(clampedWidth));

    let barColor = 'bg-success';
    if (pct >= 100) {
      barColor = 'bg-danger';
      warningBanner.className = 'alert alert-danger mb-0';
      warningBanner.textContent = `Alerta de presupuesto: has alcanzado el ${pct}% de tu tope mensual (${budgetFmt.primary}).`;
    } else if (pct >= 80) {
      barColor = 'bg-warning';
      warningBanner.className = 'alert alert-warning mb-0';
      warningBanner.textContent = `Atención: ya ejecutaste el ${pct}% de tu presupuesto mensual (${budgetFmt.primary}).`;
    } else {
      warningBanner.classList.add('d-none');
    }

    progressBar.className = `progress-bar ${barColor}`;
    const remainingFmt = formatDualCurrency(
      Math.max(summary.remainingBudgetCop, 0),
      displayCurrency,
      rate
    );
    budgetStatus.textContent =
      summary.remainingBudgetCop >= 0
        ? `${pct}% usado · Disponible: ${remainingFmt.primary}`
        : `${pct}% usado · Excedido`;
  }

  renderCategoryBreakdown(summary.byCategory || [], summary.totalExpenseCop, displayCurrency, rate);
}

function renderCategoryBreakdown(byCategory, totalExpenseCop, displayCurrency, rate) {
  const container = document.querySelector('#category-breakdown-container');
  container.replaceChildren();

  const expensesOnly = byCategory.filter((item) => item.category_type === 'expense');
  if (expensesOnly.length === 0) {
    container.append(
      createEl('p', {
        className: 'text-muted small mb-0',
        text: 'No hay gastos registrados en este mes para desglosar.',
      })
    );
    return;
  }

  const list = createEl('div', { className: 'vstack gap-3' });

  for (const item of expensesOnly) {
    const pct =
      totalExpenseCop > 0
        ? Math.round((Number(item.total_cop) / Number(totalExpenseCop)) * 1000) / 10
        : 0;
    const formatted = formatDualCurrency(item.total_cop, displayCurrency, rate);

    const dot = createEl('span', { className: 'category-dot' });
    dot.style.backgroundColor = item.category_color || '#0d6efd';

    const leftLabel = createEl('div', {
      className: 'd-flex align-items-center gap-2',
      children: [
        dot,
        createEl('span', { className: 'fw-medium small', text: item.category_name }),
        createEl('span', {
          className: 'badge text-bg-light',
          text: `${item.count}`,
        }),
      ],
    });

    const rightAmount = createEl('div', {
      className: 'text-end small',
      children: [
        createEl('span', { className: 'fw-semibold', text: formatted.primary }),
        createEl('span', { className: 'text-muted ms-1', text: `(${pct}%)` }),
      ],
    });

    const headerRow = createEl('div', {
      className: 'd-flex justify-content-between align-items-center mb-1',
      children: [leftLabel, rightAmount],
    });

    const bar = createEl('div', { className: 'progress-bar' });
    bar.style.width = `${Math.min(pct, 100)}%`;
    bar.style.backgroundColor = item.category_color || '#0d6efd';

    const progress = createEl('div', {
      className: 'progress',
      children: [bar],
    });
    progress.style.height = '6px';

    list.append(createEl('div', { children: [headerRow, progress] }));
  }

  container.append(list);
}

export function renderCategorySelectOptions(
  selectEl,
  categories,
  { includeAllOption = false, allLabel = 'Todas las categorías' } = {}
) {
  const previousValue = selectEl.value;
  selectEl.replaceChildren();

  if (includeAllOption) {
    selectEl.append(createEl('option', { text: allLabel, attrs: { value: '' } }));
  }

  for (const cat of categories) {
    selectEl.append(
      createEl('option', {
        text: cat.name,
        attrs: { value: cat.id },
      })
    );
  }

  if (previousValue && categories.some((c) => String(c.id) === String(previousValue))) {
    selectEl.value = previousValue;
  }
}

export function renderCategoriesList(categories) {
  const listEl = document.querySelector('#categories-list');
  const countBadge = document.querySelector('#categories-count-badge');
  listEl.replaceChildren();
  countBadge.textContent = `${categories.length} ${
    categories.length === 1 ? 'categoría' : 'categorías'
  }`;

  if (categories.length === 0) {
    listEl.append(
      createEl('p', {
        className: 'text-muted small mb-0 py-2',
        text: 'Aún no tienes categorías creadas.',
      })
    );
    return;
  }

  for (const cat of categories) {
    const dot = createEl('span', { className: 'category-dot' });
    dot.style.backgroundColor = cat.color || '#0d6efd';

    const typeBadge = createEl('span', {
      className: `badge ${
        cat.type === 'income' ? 'text-bg-success' : 'text-bg-danger'
      } bg-opacity-75`,
      text: cat.type === 'income' ? 'Ingreso' : 'Gasto',
    });

    const info = createEl('div', {
      className: 'd-flex align-items-center gap-2 text-truncate',
      children: [
        dot,
        createEl('span', { className: 'fw-medium small text-truncate', text: cat.name }),
        typeBadge,
      ],
    });

    const editBtn = createEl('button', {
      className: 'btn btn-sm btn-outline-primary py-0 px-2',
      attrs: { type: 'button', title: 'Editar categoría', 'aria-label': `Editar ${cat.name}` },
      dataset: { categoryAction: 'edit', id: cat.id },
      children: [createEl('i', { className: 'bi bi-pencil', attrs: { 'aria-hidden': 'true' } })],
    });

    const deleteBtn = createEl('button', {
      className: 'btn btn-sm btn-outline-danger py-0 px-2',
      attrs: { type: 'button', title: 'Eliminar categoría', 'aria-label': `Eliminar ${cat.name}` },
      dataset: { categoryAction: 'delete', id: cat.id },
      children: [createEl('i', { className: 'bi bi-trash', attrs: { 'aria-hidden': 'true' } })],
    });

    const actions = createEl('div', {
      className: 'd-flex gap-1 flex-shrink-0',
      children: [editBtn, deleteBtn],
    });

    const row = createEl('div', {
      className: 'list-group-item px-0 d-flex justify-content-between align-items-center gap-2',
      children: [info, actions],
    });

    listEl.append(row);
  }
}

export function renderTransactionsTable(transactions, displayCurrency, activeRate) {
  const tbody = document.querySelector('#transactions-tbody');
  const emptyEl = document.querySelector('#transactions-empty');
  const countLabel = document.querySelector('#transactions-count-label');

  tbody.replaceChildren();
  countLabel.textContent = `${transactions.length} ${
    transactions.length === 1 ? 'movimiento' : 'movimientos'
  }`;

  if (transactions.length === 0) {
    emptyEl.classList.remove('d-none');
    return;
  }

  emptyEl.classList.add('d-none');

  for (const tx of transactions) {
    const dot = createEl('span', { className: 'category-dot' });
    dot.style.backgroundColor = tx.category_color || '#0d6efd';

    const categoryCell = createEl('div', {
      className: 'd-inline-flex align-items-center gap-2',
      children: [dot, createEl('span', { className: 'small', text: tx.category_name })],
    });

    const typeBadge = createEl('span', {
      className: `badge ${
        tx.type === 'income' ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'
      }`,
      text: tx.type === 'income' ? 'Ingreso' : 'Gasto',
    });

    const formatted = formatDualCurrency(tx.amount_cop, displayCurrency, activeRate);
    const amountPrimary = createEl('div', {
      className: `fw-semibold ${tx.type === 'income' ? 'text-success' : 'text-danger'}`,
      text: `${tx.type === 'income' ? '+' : '-'}${formatted.primary}`,
    });

    const amountChildren = [amountPrimary];
    if (tx.currency === 'USD') {
      amountChildren.push(
        createEl('div', {
          className: 'text-muted',
          style: undefined,
          text: `Orig: ${formatUsd(tx.amount)} · Tasa ${formatCop(tx.exchange_rate)}`,
        })
      );
      amountChildren[1].style.fontSize = '0.75rem';
    } else {
      amountChildren.push(
        createEl('div', {
          className: 'text-muted',
          text: formatted.secondary,
        })
      );
      amountChildren[1].style.fontSize = '0.75rem';
    }

    const editBtn = createEl('button', {
      className: 'btn btn-sm btn-outline-primary',
      attrs: { type: 'button', title: 'Editar movimiento', 'aria-label': 'Editar movimiento' },
      dataset: { txAction: 'edit', id: tx.id },
      children: [createEl('i', { className: 'bi bi-pencil', attrs: { 'aria-hidden': 'true' } })],
    });

    const deleteBtn = createEl('button', {
      className: 'btn btn-sm btn-outline-danger',
      attrs: { type: 'button', title: 'Eliminar movimiento', 'aria-label': 'Eliminar movimiento' },
      dataset: { txAction: 'delete', id: tx.id },
      children: [createEl('i', { className: 'bi bi-trash', attrs: { 'aria-hidden': 'true' } })],
    });

    const row = createEl('tr', {
      children: [
        createEl('td', {
          className: 'small text-nowrap text-muted',
          text: formatDateShort(tx.transaction_date),
        }),
        createEl('td', { className: 'fw-medium', text: tx.description }),
        createEl('td', { children: [categoryCell] }),
        createEl('td', { children: [typeBadge] }),
        createEl('td', { className: 'text-end text-nowrap', children: amountChildren }),
        createEl('td', {
          className: 'text-end text-nowrap',
          children: [
            createEl('div', {
              className: 'd-inline-flex gap-1',
              children: [editBtn, deleteBtn],
            }),
          ],
        }),
      ],
    });

    tbody.append(row);
  }
}
