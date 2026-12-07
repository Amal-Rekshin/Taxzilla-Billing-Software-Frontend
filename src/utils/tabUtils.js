/**
 * Utility functions for generating strictly unique tab numbers
 * and ensuring zero duplicate tab labels across POS, Sales, Purchases,
 * Orders, Estimates, Challans, Credit Notes, and Expenses.
 */

/**
 * Extracts a numeric tab index/number from a tab object or tab title string.
 * Supports "#1", "Sale #2", "Purchase #3", "Estimate #EST-004", "Expense #5", etc.
 *
 * @param {Object|string|number} tab
 * @returns {number|null}
 */
export function extractTabNumber(tab) {
  if (tab === null || tab === undefined) return null;
  if (typeof tab === 'number' && !isNaN(tab) && tab > 0) return tab;

  const candidates = [
    typeof tab === 'string' ? tab : null,
    tab?.tabNumber,
    tab?.name,
    tab?.title,
    tab?.expenseNo,
    tab?.refNo,
    tab?.docNo,
    tab?.invoiceNo,
    tab?.orderNo,
    tab?.challanNo,
  ].filter(Boolean);

  for (const item of candidates) {
    const s = String(item).trim();

    // 1. Direct positive integer e.g. "3"
    if (/^\d+$/.test(s)) {
      const val = parseInt(s, 10);
      if (!isNaN(val) && val > 0) return val;
    }

    // 2. Pattern with '#' e.g. "#3", "Sale #3", "Estimate #EST-003", "#EST-002"
    const hashMatch = s.match(/#\s*(?:[A-Za-z]+-)?\s*(\d+)/i);
    if (hashMatch && hashMatch[1]) {
      const val = parseInt(hashMatch[1], 10);
      if (!isNaN(val) && val > 0) return val;
    }

    // 3. Pattern with prefix e.g. "EST-003", "INV-0004", "SO-002", "DC-001"
    const codeMatch = s.match(/[A-Za-z]+-(\d+)/i);
    if (codeMatch && codeMatch[1]) {
      const val = parseInt(codeMatch[1], 10);
      if (!isNaN(val) && val > 0) return val;
    }

    // 4. Any trailing digits e.g. "Tab 3"
    const trailingMatch = s.match(/(\d+)\s*$/);
    if (trailingMatch && trailingMatch[1]) {
      const val = parseInt(trailingMatch[1], 10);
      if (!isNaN(val) && val > 0) return val;
    }
  }

  return null;
}

/**
 * Calculates the next strictly unique tab number for an array of tabs.
 * Uses max(existingNumbers) + 1 and verifies against all existing numbers
 * to ensure that closing an earlier tab (e.g. closing #1 while #2 and #3 exist)
 * will NEVER result in a duplicate #3 tab.
 *
 * @param {Array} tabs
 * @returns {number}
 */
export function getNextUniqueTabNumber(tabs) {
  if (!Array.isArray(tabs) || tabs.length === 0) {
    return 1;
  }

  const usedNumbers = new Set();
  let max = 0;

  for (const tab of tabs) {
    const num = extractTabNumber(tab);
    if (num !== null && !isNaN(num) && num > 0) {
      usedNumbers.add(num);
      if (num > max) {
        max = num;
      }
    }
  }

  // Next candidate is higher than the max existing number
  let candidate = max > 0 ? max + 1 : tabs.length + 1;

  // Guarantee that candidate is not already present
  while (usedNumbers.has(candidate)) {
    candidate++;
  }

  return candidate;
}

/**
 * Updates a tab object to use a new unique number.
 *
 * @param {Object} tab
 * @param {number} newNumber
 * @param {string} [defaultPrefix='#']
 * @returns {Object}
 */
export function renameTabNumber(tab, newNumber, defaultPrefix = '#') {
  if (!tab || typeof tab !== 'object') return tab;

  const updated = { ...tab };
  const replaceInString = (str) => {
    if (!str || typeof str !== 'string') return str;
    const match = str.match(/^(.*?#\s*)([A-Za-z]+-)?(\d+)(.*)$/);
    if (match) {
      const prefixPart = match[1];
      const codePart = match[2] || '';
      const oldDigits = match[3];
      const suffix = match[4] || '';
      const pad = oldDigits.length > 1 ? oldDigits.length : 1;
      const numStr = codePart ? String(newNumber).padStart(pad, '0') : String(newNumber);
      return `${prefixPart}${codePart}${numStr}${suffix}`;
    }
    // If it's pure number string e.g. "3"
    if (/^\d+$/.test(str.trim())) {
      return String(newNumber);
    }
    return str;
  };

  if (updated.name) {
    updated.name = replaceInString(updated.name);
  } else if (!updated.title) {
    updated.name = `${defaultPrefix}${newNumber}`;
  }

  if (updated.title) {
    updated.title = replaceInString(updated.title);
  }

  if (updated.tabNumber !== undefined) {
    updated.tabNumber = newNumber;
  }

  if (updated.expenseNo && /^\d+$/.test(String(updated.expenseNo).trim())) {
    updated.expenseNo = String(newNumber);
  }

  return updated;
}

/**
 * Normalizes an array of tabs (e.g. loaded from storage or drafts)
 * to ensure that all tabs have strictly unique tab numbers with zero duplicates.
 * If duplicate numbers are found (e.g. [#2, #3, #3]), later duplicates
 * are cleanly renumbered to the next available unique integers (e.g. [#2, #3, #4]).
 *
 * @param {Array} tabs
 * @param {string} [defaultPrefix='#']
 * @returns {Array}
 */
export function ensureUniqueTabNumbers(tabs, defaultPrefix = '#') {
  if (!Array.isArray(tabs) || tabs.length <= 1) {
    return Array.isArray(tabs) ? tabs : [];
  }

  const seenNumbers = new Set();
  let maxNumber = 0;

  // First pass: identify all valid numbers and the maximum
  for (const tab of tabs) {
    // Preserve edit tabs (e.g. "Edit INV-001") without renaming
    if (tab?.isEditing || tab?.isConversion) continue;
    const tabName = String(tab?.name || tab?.title || '');
    if (tabName.startsWith('Edit ')) continue;

    const num = extractTabNumber(tab);
    if (num !== null && !isNaN(num) && num > 0) {
      if (num > maxNumber) {
        maxNumber = num;
      }
    }
  }

  // Helper to find the next available unique positive number
  const getNextAvailable = () => {
    let candidate = maxNumber + 1;
    while (seenNumbers.has(candidate)) {
      candidate++;
    }
    seenNumbers.add(candidate);
    if (candidate > maxNumber) maxNumber = candidate;
    return candidate;
  };

  // Second pass: deduplicate
  return tabs.map((tab) => {
    if (!tab || typeof tab !== 'object') return tab;

    // Do not alter edit tabs
    if (tab.isEditing || tab.isConversion) return tab;
    const tabName = String(tab.name || tab.title || '');
    if (tabName.startsWith('Edit ')) return tab;

    const num = extractTabNumber(tab);

    if (num === null || isNaN(num) || num <= 0) {
      const assigned = getNextAvailable();
      return renameTabNumber(tab, assigned, defaultPrefix);
    }

    if (seenNumbers.has(num)) {
      // Duplicate detected! Assign next available unique number
      const assigned = getNextAvailable();
      return renameTabNumber(tab, assigned, defaultPrefix);
    }

    // First time seeing this number
    seenNumbers.add(num);
    return tab;
  });
}
