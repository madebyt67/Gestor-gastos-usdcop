export function formatCop(amount) {
  const num = Number(amount || 0);
  return num.toLocaleString('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export function formatUsd(amount) {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `US${formatted}`;
}

function roundTwo(value) {
  return Math.round(Number((Number(value) * 100).toFixed(6))) / 100;
}

export function convertCopToUsd(amountCop, rate) {
  const safeRate = Number(rate) > 0 ? Number(rate) : 4000;
  return roundTwo(Number(amountCop || 0) / safeRate);
}

export function convertUsdToCop(amountUsd, rate) {
  const safeRate = Number(rate) > 0 ? Number(rate) : 4000;
  return roundTwo(Number(amountUsd || 0) * safeRate);
}

/**
 * Retorna el valor principal en la moneda activa y su equivalente secundario.
 */
export function formatDualCurrency(amountCop, displayCurrency, rate) {
  const copText = formatCop(amountCop);
  const usdText = formatUsd(convertCopToUsd(amountCop, rate));

  if (displayCurrency === 'USD') {
    return { primary: usdText, secondary: copText };
  }
  return { primary: copText, secondary: usdText };
}

export function getCurrentMonthIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getTodayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateShort(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}
