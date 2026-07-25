/* -------------------------------------------------------------
   bdt-dynamic.js – Break‑Down Ticket (BDT) dynamic styling
   -------------------------------------------------------------
   PUBLIC API
   =========
   • bdtInit(requiredCsv, optionalCsv)      – Initialise required & optional items
   • bdtApplyItems(itemCsv, isRequired)     – Batch-apply logic dynamically
   • bdtApplyOptional(itemId)               – Apply green-when-filled optional logic to one item
   • bdtApplyOptionalItems(itemsCsvOrArray) – Apply optional logic to multiple items
   • bdtMarkFilled(itemId)                  – Mark a single item as filled (green)
   • bdtMarkFilledItems(itemsCsvOrArray)    – Mark multiple items as filled (green)

   INTERNAL helpers are prefixed with bdt* and stay private.
   ------------------------------------------------------------- */

'use strict';

/* -----------------------------------------------------------------
   2️⃣  PUBLIC API
   ----------------------------------------------------------------- */

/**
 * Initialise lists on page load. Safe from crashes.
 */
function bdtInit(requiredCsv, optionalCsv) {
    try {
        const required = typeof requiredCsv === 'string'
            ? requiredCsv.split(',').map(s => s.trim()).filter(Boolean)
            : (Array.isArray(requiredCsv) ? requiredCsv : []);

        const optional = typeof optionalCsv === 'string'
            ? optionalCsv.split(',').map(s => s.trim()).filter(Boolean)
            : (Array.isArray(optionalCsv) ? optionalCsv : []);

        required.forEach(bdtApplyRequired);
        optional.forEach(bdtApplyOptional);
    } catch (err) {
        console.error("Error running bdtInit:", err);
    }
}

/**
 * Batch‑apply required/optional logic to any CSV list dynamically.
 */
function bdtApplyItems(itemCsv, isRequired) {
    try {
        if (!itemCsv) return;
        const ids = itemCsv.split(',').map(s => s.trim()).filter(Boolean);
        ids.forEach(id => {
            if (isRequired) {
                bdtApplyRequired(id);
            } else {
                bdtApplyOptional(id);
            }
        });
    } catch (err) {
        console.error("Error running bdtApplyItems:", err);
    }
}

/**
 * Attach BDT optional behavior to a single item.
 */
function bdtApplyOptional(itemId) {
    try {
        const el = document.getElementById(itemId);
        if (!el) return;

        const wrapper = el.closest('.t-Form-fieldContainer') || el.parentNode;
        if (!wrapper) return;
        
        wrapper.classList.add('bdt-optional');

        const checkOptional = () => {
            const val = bdtGetValue(itemId);
            if (val && val.trim() !== '') {
                wrapper.classList.add('bdt-settled');
            } else {
                wrapper.classList.remove('bdt-settled');
            }
        };

        const live = () => checkOptional();

        // ✅ Hook programmatic value changes (Set Value DAs, LOVs, etc.)
        bdtHookApexItem(itemId, live);

        // Run initial check
        checkOptional();

        // Listeners for live user input changes
        if (window.apex && apex.jQuery) {
            apex.jQuery(el).on('change input', live);
        } else {
            el.addEventListener('input',  live);
            el.addEventListener('change', live);
        }

        el.addEventListener('blur', live);
        el.addEventListener('focus', () => {
            wrapper.classList.remove('bdt-settled');
        });
    } catch (err) {
        console.warn(`Could not apply BDT optional styling to item: ${itemId}. Detail:`, err);
    }
}

/**
 * Batch-apply BDT optional behavior to multiple items.
 */
function bdtApplyOptionalItems(itemsCsvOrArray) {
    try {
        if (!itemsCsvOrArray) return;
        const ids = typeof itemsCsvOrArray === 'string'
            ? itemsCsvOrArray.split(',').map(s => s.trim()).filter(Boolean)
            : (Array.isArray(itemsCsvOrArray) ? itemsCsvOrArray : []);

        ids.forEach(bdtApplyOptional);
    } catch (err) {
        console.error("Error running bdtApplyOptionalItems:", err);
    }
}

/**
 * Attach the “required” behaviour to a single item.
 */
function bdtApplyRequired(itemId) {
    try {
        const el = document.getElementById(itemId);
        if (!el) return;

        const wrapper = el.closest('.t-Form-fieldContainer') || el.parentNode;
        if (!wrapper) return;

        wrapper.classList.add('bdt-required');
        wrapper.style.position = 'relative';

        bdtInjectPill(wrapper, itemId);
        
        const live = () => bdtCheckRequired(el, wrapper, itemId);

        // ✅ Hook programmatic value changes (Set Value DAs, LOVs, etc.)
        bdtHookApexItem(itemId, live);

        // Run initial check
        live();

        // ---------- focus ----------
        el.addEventListener('focus', () => {
            wrapper.classList.remove('bdt-empty-err', 'bdt-settled');
            bdtUpdatePill(wrapper, 'typing');
        });

        // ---------- live validation ----------
        if (window.apex && apex.jQuery) {
            apex.jQuery(el).on('change input', live);
        } else {
            el.addEventListener('input',  live);
            el.addEventListener('change', live);
        }

        // ---------- blur ----------
        el.addEventListener('blur', () => {
            const val = bdtGetValue(itemId);
            if (!val || val.trim() === '') {
                wrapper.classList.add('bdt-empty-err');
                wrapper.classList.remove('bdt-settled');
                bdtUpdatePill(wrapper, 'required');
            } else {
                wrapper.classList.remove('bdt-empty-err');
                bdtUpdatePill(wrapper, 'filled');
            }
        });
    } catch (err) {
        console.warn(`Could not apply BDT required styling to item: ${itemId}. Detail:`, err);
    }
}

/**
 * Mark a single item as **filled** (settled) programmatically.
 */
function bdtMarkFilled(itemId) {
    try {
        const run = () => {
            const el = document.getElementById(itemId);
            if (!el) return;

            const wrapper = el.closest('.t-Form-fieldContainer') || el.parentNode;
            if (!wrapper) return;
            
            if (wrapper.classList.contains('bdt-required')) {
                bdtInjectPill(wrapper, itemId);
            }
            
            wrapper.classList.add('bdt-settled');
            wrapper.classList.remove('bdt-empty-err');
            bdtUpdatePill(wrapper, 'filled');
        };

        setTimeout(run, 50);
    } catch (err) {
        console.error(`Error running bdtMarkFilled for ${itemId}:`, err);
    }
}

/**
 * Mark multiple items as **filled** (settled) programmatically.
 */
function bdtMarkFilledItems(itemsCsvOrArray) {
    try {
        if (!itemsCsvOrArray) return;
        
        const ids = typeof itemsCsvOrArray === 'string'
            ? itemsCsvOrArray.split(',').map(s => s.trim()).filter(Boolean)
            : (Array.isArray(itemsCsvOrArray) ? itemsCsvOrArray : []);

        ids.forEach(bdtMarkFilled);
    } catch (err) {
        console.error("Error running bdtMarkFilledItems:", err);
    }
}

/* -------------------------------------------------------------
   3️⃣  INTERNAL HELPERS (private to this file)
   ------------------------------------------------------------- */

/**
 * Intercept APEX setValue calls so we catch programmatic autofills (Dynamic Actions, LOVs, etc.)
 */
function bdtHookApexItem(itemId, callback) {
    if (window.apex && typeof apex.item === 'function') {
        try {
            const item = apex.item(itemId);
            if (item && typeof item.setValue === 'function') {
                if (!item._bdtHooked) {
                    const originalSetValue = item.setValue;
                    item.setValue = function(pValue, pDisplayValue, pSuppressChangeEvent) {
                        originalSetValue.call(item, pValue, pDisplayValue, pSuppressChangeEvent);
                        // Defer slightly to let cascading actions and APEX rendering finish
                        setTimeout(callback, 10);
                    };
                    item._bdtHooked = true;
                }
            }
        } catch (e) {
            console.warn(`Could not hook APEX setValue for ${itemId}:`, e);
        }
    }
}

function bdtCheckRequired(el, wrapper, itemId) {
    const val = bdtGetValue(itemId);
    if (val && val.trim() !== '') {
        wrapper.classList.add('bdt-settled');
        wrapper.classList.remove('bdt-empty-err');
        bdtUpdatePill(wrapper, 'filled');
    } else {
        wrapper.classList.remove('bdt-settled', 'bdt-empty-err');
        bdtUpdatePill(wrapper, 'empty');
    }
}

function bdtGetValue(itemId) {
    if (window.apex && typeof apex.item === 'function') {
        try {
            const v = apex.item(itemId).getValue();
            if (v !== undefined && v !== null) return v.toString();
        } catch (e) { /* fall back */ }
    }
    const el = document.getElementById(itemId);
    if (!el) return '';
    
    if (el.tagName === 'SPAN' || el.tagName === 'DIV') {
        return (el.textContent || el.innerText || '').trim();
    }
    return (el.value || '').toString();
}

function bdtInjectPill(wrapper, itemId) {
    if (wrapper.querySelector('.bdt-state-pill')) return;
    const pill = document.createElement('span');
    pill.className = 'bdt-state-pill bdt-pill-empty';
    pill.id = `pill_${itemId}`;
    pill.textContent = 'Required';
    wrapper.appendChild(pill);
}

function bdtUpdatePill(wrapper, state) {
    const pill = wrapper.querySelector('.bdt-state-pill');
    if (!pill) return;

    pill.className = 'bdt-state-pill';
    switch (state) {
        case 'filled':
            pill.classList.add('bdt-pill-filled');
            pill.textContent = '✓ Filled';
            pill.style.display = '';
            break;
        case 'required':
            pill.classList.add('bdt-pill-required');
            pill.textContent = '✕ Required';
            pill.style.display = '';
            break;
        case 'typing':
            pill.style.display = 'none';
            break;
        default:
            pill.classList.add('bdt-pill-empty');
            pill.textContent = 'Required';
            pill.style.display = '';
    }
}