/* ================================================================
   VENDOR QUOTATION COMPARISON TABLE
   ================================================================
   File: vq-comparison.js
   
   USAGE IN ORACLE APEX:
   ─────────────────────
   1. Upload this file to Shared Components → Static Files
   2. Reference it on your page as a JS file
   3. Create a region with Static ID = "vqTableContainer"
   4. Create an On-Demand process named "GET_VQ_DATA" that returns JSON
   5. Create an On-Demand process named "SAVE_VQ_REMARKS"
   6. Add a button that calls:  fetchAndRenderVQTable()

   ================================================================
   FLAT JSON STRUCTURE expected from Oracle APEX process:
   ================================================================
   {
     "Success": [
       {
         "ITEM_ID":    "I001",
         "ITEM_NAME":    "ETHENOL 96%",
         "UOM":          "Kg",
         "QTY":          10,
         "LAST_PRICE":   15,
         "SUPPLIER_NAME":"Supplier 1",
         "INITIAL_RATE": 18,
         "RATE":         18,
         "AMOUNT":       180,
         "VQ_NO":        "VQ-2026-001",        ← hidden
         "VQ_DATE":      "2026-04-11",          ← hidden
         "REMARKS":      ""                     ← one per item
       },
       ...
     ]
   }

   ================================================================
   ORACLE APEX SQL for the AJAX process (GET_VQ_DATA):
   ================================================================
   SELECT
       d.ITEM_ID,
       d.ITEM_NAME,
       d.UOM,
       d.QTY,
       d.LAST_PRICE,
       d.SUPPLIER_NAME,
       d.INITIAL_RATE,
       d.RATE,
       d.AMOUNT,
       d.VQ_NO,
       d.VQ_DATE,
       d.REMARKS
   FROM  YOUR_VQ_TABLE d
   WHERE d.VQ_NO = :P_VQ_NO           -- or your filter
   ORDER BY d.ITEM_NAME, d.SUPPLIER_NAME

   ================================================================ */


/* ================================================================
   SECTION 1 — CONFIGURATION
   Change these without touching any logic below.
   ================================================================ */
const VQ_CONFIG = {
  // APEX On-Demand process names
  fetchProcess:    'GET_VQ_DATA',
  saveProcess:     'SAVE_VQ_REMARKS',

  // APEX page items to pass when fetching (comma-separated)
  pageItems:       '#P262_SESSION_ID',          // adjust to your page item

  // Container element ID where the table will be rendered
  containerId:     'vqTableContainer',

  // Supplier group header background colors (alternates per supplier)
  supplierColors:  ['#DBEAFE', '#C7F5E3', '#FEF3C7', '#FCE4EC',
                    '#EDE9FE', '#FFE4CC', '#D1FAE5', '#FDE8D8'],

  // Supplier group header text colors (matching above)
  supplierTextColors: ['#1E40AF', '#065F46', '#92400E', '#880E4F',
                       '#4C1D95', '#7C2D12', '#064E3B', '#7C3D12'],

  // Rate highlight colors
  lowestRateColor:  '#16A34A',   // green — best price
  highestRateColor: '#DC2626',   // red   — worst price

  // Remarks column
  remarksPlaceholder: 'Enter remarks…',
  remarksWidth:       '180px',

  // Fixed column definitions (always shown, in this order)
  fixedColumns: [
    { key: 'ITEM_ID',   label: 'Item Code',   align: 'center' },
    { key: 'ITEM_NAME',   label: 'Item Name',   align: 'left'   },
    { key: 'UOM',         label: 'UoM',         align: 'center' },
    { key: 'QTY',         label: 'Qty',         align: 'right'  },
    { key: 'LAST_PRICE',  label: 'Last Price',  align: 'right'  },
  ],

  // Per-supplier sub-columns (shown once per supplier group)
  supplierSubCols: [
    { key: 'INITIAL_RATE', label: 'Initial Rate', align: 'right' },
    { key: 'RATE',         label: 'Rate',         align: 'right' },
    { key: 'AMOUNT',       label: 'Amount',       align: 'right' },
    { key: 'TERMS',        label: 'Terms',        align: 'left' },
  ],

  // Number formatting
  decimalPlaces: 2,

  // Unique key for identifying a row (used for REMARKS save)
  // If your table uses a different unique key, change this
  rowKey: 'ITEM_ID',
};


/* ================================================================
   SECTION 2 — UTILITY HELPERS
   ================================================================ */

/**
 * fmtNum — Format a number with thousand separators.
 * @param {any} v
 * @returns {string}
 */
function fmtNum(v) {
  const n = parseFloat(v);
  if (isNaN(n)) return '';
  return n.toLocaleString('en-US', {
    minimumFractionDigits: VQ_CONFIG.decimalPlaces,
    maximumFractionDigits: VQ_CONFIG.decimalPlaces,
  });
}

/**
 * esc — Escape HTML special characters to prevent XSS.
 * @param {any} v
 * @returns {string}
 */
function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}


/* ================================================================
   SECTION 3 — DATA PROCESSING
   Transforms flat rows → pivoted structure for the table.
   ================================================================ */

/**
 * processVQData — Transform flat JSON rows into a pivot structure.
 *
 * INPUT: flat array of rows (one row = one item × one supplier)
 *
 * OUTPUT: {
 *   suppliers: ["Supplier 1", "Supplier 2", ...],  ← sorted unique
 *   items: [
 *     {
 *       ITEM_ID:  "I001",
 *       ITEM_NAME:  "Name 1",
 *       UOM:        "Kg",
 *       QTY:        10,
 *       LAST_PRICE: 15,
 *       REMARKS:    "",
 *       suppliers: {
 *         "Supplier 1": { INITIAL_RATE:18, RATE:18, AMOUNT:180, VQ_NO:"...", VQ_DATE:"..." },
 *         "Supplier 2": { INITIAL_RATE:18, RATE:16, AMOUNT:160, ... }
 *       }
 *     },
 *     ...
 *   ]
 * }
 *
 * @param {Object[]} rows   Flat array from APEX JSON
 * @returns {Object}
 */
function processVQData(rows) {
  // ── Step 1: Sort flat rows by Item Name then Supplier Name ──────
  rows.sort((a, b) => {
    const nameA = String(a.ITEM_NAME || '').toLowerCase();
    const nameB = String(b.ITEM_NAME || '').toLowerCase();
    if (nameA < nameB) return -1;
    if (nameA > nameB) return  1;
    const supA = String(a.SUPPLIER_NAME || '').toLowerCase();
    const supB = String(b.SUPPLIER_NAME || '').toLowerCase();
    return supA < supB ? -1 : supA > supB ? 1 : 0;
  });

  // ── Step 2: Collect all unique supplier names (sorted) ──────────
  const supplierSet = new Set();
  rows.forEach(r => supplierSet.add(String(r.SUPPLIER_NAME || '')));
  const suppliers = [...supplierSet].sort();

  // ── Step 3: Group rows by ITEM_ID ─────────────────────────────
  // Using a Map to preserve insertion order (sorted above)
  const itemMap = new Map();

  rows.forEach(row => {
    const key = String(row.ITEM_ID || '');

    if (!itemMap.has(key)) {
      // First time we see this item — initialise its entry
      itemMap.set(key, {
        ITEM_ID:  row.ITEM_ID,
        ITEM_NAME:  row.ITEM_NAME,
        UOM:        row.UOM,
        QTY:        row.QTY,
        LAST_PRICE: row.LAST_PRICE,
        REMARKS:    row.REMARKS || '',
        suppliers:  {},    // keyed by supplier name
      });
    }

    const item = itemMap.get(key);

    // Store this supplier's data under the item
    item.suppliers[String(row.SUPPLIER_NAME || '')] = {
      INITIAL_RATE: row.INITIAL_RATE,
      RATE:         row.RATE,
      AMOUNT:       row.AMOUNT,
      TERMS:        row.TERMS,
      VQ_NO:        row.VQ_NO,    // hidden
      VQ_DATE:      row.VQ_DATE,  // hidden
    };
  });

  return {
    suppliers,
    items: [...itemMap.values()],
  };
}

/**
 * getRateHighlights — For a single item row, determine which
 * supplier has the minimum rate and which has the maximum rate.
 * Used to color the Rate cells green (min) and red (max).
 *
 * Only meaningful when there are 2+ suppliers with data.
 * Returns empty strings if all rates are equal or <2 suppliers.
 *
 * @param {Object}   itemData   Pivoted item (from processVQData)
 * @param {string[]} suppliers  Ordered supplier list
 * @returns {{ minSupplier: string, maxSupplier: string }}
 */
function getRateHighlights(itemData, suppliers) {
  // Collect numeric rates for suppliers that have data for this item
  const rateEntries = suppliers
    .filter(sup => itemData.suppliers[sup] !== undefined)
    .map(sup => ({
      supplier: sup,
      rate:     parseFloat(itemData.suppliers[sup].RATE) || 0,
    }));

  if (rateEntries.length < 2) {
    // Only 1 supplier — no comparison possible
    return { minSupplier: '', maxSupplier: '' };
  }

  const rates    = rateEntries.map(e => e.rate);
  const minRate  = Math.min(...rates);
  const maxRate  = Math.max(...rates);

  if (minRate === maxRate) {
    // All rates equal — no highlighting
    return { minSupplier: '', maxSupplier: '' };
  }

  // There may be ties — highlight ALL suppliers with min/max rate
  const minSuppliers = rateEntries.filter(e => e.rate === minRate).map(e => e.supplier);
  const maxSuppliers = rateEntries.filter(e => e.rate === maxRate).map(e => e.supplier);

  return { minSuppliers, maxSuppliers };
}


/* ================================================================
   SECTION 4 — HTML TABLE BUILDER
   ================================================================ */

/**
 * buildVQTable — Build the complete HTML table string.
 *
 * @param {Object} pivotData   Output of processVQData()
 * @returns {string}           Complete HTML table
 */
function buildVQTable(pivotData) {
  const { suppliers, items } = pivotData;
  const cfg   = VQ_CONFIG;
  const fixed = cfg.fixedColumns;
  const sub   = cfg.supplierSubCols;

  // Total column count (for colspans on empty cells)
  const totalCols = fixed.length
                  + suppliers.length * sub.length
                  + 1; // remarks

  let html = '';

  // ── STYLES (injected once, scoped to .vq-table) ────────────────
  html += `
<style>
  .vq-wrap {
    width: 100%;
    overflow-x: auto;           /* horizontal scroll when narrow */
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 13px;
  }

  .vq-table {
    border-collapse: collapse;
    width: 100%;
    min-width: 700px;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0,0,0,.10);
  }

  /* ── Header rows ── */
  .vq-table thead tr th {
    padding: 7px 10px;
    border: 1px solid #CBD5E1;
    font-weight: 700;
    white-space: nowrap;
    vertical-align: middle;
  }

  /* Fixed column header */
  .vq-th-fixed {
    background: #1E3A5F;
    color: #FFFFFF;
    text-align: center;
  }

  /* Supplier group header — bg set inline per supplier */
  .vq-th-supplier {
    text-align: center;
    font-size: 13px;
  }

  /* Sub-column header (Initial Rate / Rate / Amount) */
  .vq-th-sub {
    text-align: center;
    font-size: 11px;
    font-weight: 600;
  }

  /* Remarks header */
  .vq-th-remarks {
    background: #F1F5F9;
    color: #374151;
    text-align: center;
    min-width: 160px;
  }

  /* ── Data rows ── */
  .vq-table tbody tr {
    transition: background .15s;
  }
  .vq-table tbody tr:hover td {
    filter: brightness(0.96);
  }

  .vq-table tbody td {
    padding: 6px 10px;
    border: 1px solid #CBD5E1;
    vertical-align: middle;
  }

  /* Fixed data cells */
  .vq-td-fixed {
    background: #F8FAFC;
    color: #1E293B;
  }

  /* Supplier data cells — bg set inline */
  .vq-td-sup {
    text-align: right;
  }

  /* Missing supplier — empty cell */
  .vq-td-empty {
    background: #F1F5F9;
    text-align: center;
    color: #94A3B8;
    font-style: italic;
    font-size: 11px;
  }

  /* Rate highlights */
  .vq-rate-low {
    color: #16A34A;
    font-weight: 700;
  }
  .vq-rate-high {
    color: #DC2626;
    font-weight: 700;
  }

  /* Remarks input */
  .vq-remarks-input {
    width: ${cfg.remarksWidth};
    padding: 5px 8px;
    border: 1px solid #CBD5E1;
    border-radius: 4px;
    font-size: 12px;
    color: #374151;
    background: #FAFAFA;
    transition: border-color .2s, box-shadow .2s;
    resize: vertical;
    min-height: 36px;
  }
  .vq-remarks-input:focus {
    outline: none;
    border-color: #3B82F6;
    box-shadow: 0 0 0 2px rgba(59,130,246,.20);
    background: #fff;
  }
  .vq-remarks-input.saving {
    opacity: .6;
    cursor: wait;
  }
  .vq-remarks-input.saved {
    border-color: #16A34A;
  }

  /* Loading / error overlay */
  .vq-status {
    padding: 16px;
    text-align: center;
    font-size: 14px;
    color: #6B7280;
  }
  .vq-status.error { color: #DC2626; }
</style>`;

  // ── TABLE START ─────────────────────────────────────────────────
  html += '<div class="vq-wrap"><table class="vq-table">';

  // ════════════════════════════════════════════════════════════════
  // THEAD — two header rows
  // Row 1: fixed labels (rowspan=2) | Supplier name (colspan=3) | Remarks (rowspan=2)
  // Row 2: sub-column labels per supplier
  // ════════════════════════════════════════════════════════════════
  html += '<thead>';

  // ── HEADER ROW 1 ────────────────────────────────────────────────
  html += '<tr>';

  // Fixed columns — rowspan=2
  fixed.forEach(col => {
    html += `<th class="vq-th-fixed" rowspan="2">${esc(col.label)}</th>`;
  });

  // Supplier group headers — each spans sub.length columns
  suppliers.forEach((sup, idx) => {
    const bgColor   = cfg.supplierColors[idx % cfg.supplierColors.length];
    const textColor = cfg.supplierTextColors[idx % cfg.supplierTextColors.length];
    html += `<th class="vq-th-supplier" colspan="${sub.length}"
                 style="background:${bgColor};color:${textColor};">
               ${esc(sup)}
             </th>`;
  });

  // Remarks — rowspan=2
  html += `<th class="vq-th-remarks vq-th-fixed" rowspan="2">User Remarks</th>`;
  html += '</tr>';

  // ── HEADER ROW 2 — sub-column labels ────────────────────────────
  html += '<tr>';
  suppliers.forEach((sup, idx) => {
    const bgColor = cfg.supplierColors[idx % cfg.supplierColors.length];
    sub.forEach(sc => {
      html += `<th class="vq-th-sub"
                   style="background:${bgColor};opacity:0.75;">
                 ${esc(sc.label)}
               </th>`;
    });
  });
  html += '</tr>';

  html += '</thead>';

  // ════════════════════════════════════════════════════════════════
  // TBODY — one row per item
  // ════════════════════════════════════════════════════════════════
  html += '<tbody>';

  if (items.length === 0) {
    html += `<tr><td colspan="${totalCols}" class="vq-status">
               No data found.
             </td></tr>`;
  }

  items.forEach((item, rowIdx) => {
    // Determine which supplier has min/max rate (for coloring)
    const { minSuppliers = [], maxSuppliers = [] } = getRateHighlights(item, suppliers);

    html += '<tr>';

    // ── Fixed columns ──────────────────────────────────────────────
    fixed.forEach(col => {
      const val  = col.key === 'LAST_PRICE' || col.key === 'QTY'
                   ? fmtNum(item[col.key])
                   : esc(item[col.key]);
      const align = col.align === 'right'  ? 'text-align:right;'
                  : col.align === 'center' ? 'text-align:center;'
                  : '';
      html += `<td class="vq-td-fixed" style="${align}">${val}</td>`;
    });

    // ── Supplier columns ───────────────────────────────────────────
    suppliers.forEach((sup, supIdx) => {
      const bgColor = cfg.supplierColors[supIdx % cfg.supplierColors.length];
      const supData = item.suppliers[sup];

      if (!supData) {
        // This supplier has no quote for this item
        sub.forEach(() => {
          html += `<td class="vq-td-empty" style="background:${bgColor};opacity:0.35;">—</td>`;
        });
        return;
      }
      console.log('sub')
      console.log(sub)
      sub.forEach(sc => {
         let val ;
         if (sc.key != 'TERMS') {
             val      = fmtNum(supData[sc.key]);
         }else{ val      = supData[sc.key];}

        let cssClass = `vq-td-sup`;
        let extra    = '';
        let checkBox    = '';

        // Rate cell — apply green/red coloring
        if (sc.key === 'RATE') {
          if (minSuppliers.includes(sup)) {
            extra = `color:${cfg.lowestRateColor};font-weight:700;`;
          } else if (maxSuppliers.includes(sup)) {
            extra = `color:${cfg.highestRateColor};font-weight:700;`;
          }
          
        }

       

       

        html += `<td class="${cssClass}"
                     style="background:${bgColor};${extra}">
                   ${val}${checkBox}
                 </td>`;
      });
    });

    // ── Remarks column ─────────────────────────────────────────────
    // One textarea per item row.
    // data-item-code is used by the AJAX save handler.
    // data-vq-no stores the voucher number for reference.
    const firstSupData  = Object.values(item.suppliers)[0] || {};
    const vqNo          = esc(firstSupData.VQ_NO   || '');
    const vqDate        = esc(firstSupData.VQ_DATE  || '');
    const remarksVal    = esc(item.REMARKS || '');

    html += `<td style="background:#F8FAFC;padding:6px;">
               <textarea
                 class="vq-remarks-input"
                 data-item-code="${esc(item.ITEM_ID)}"
                 data-vq-no="${vqNo}"
                 data-vq-date="${vqDate}"
                 placeholder="${esc(VQ_CONFIG.remarksPlaceholder)}"
                 title="Voucher: ${vqNo} | Date: ${vqDate}"
               >${remarksVal}</textarea>
             </td>`;

    html += '</tr>';
  });

  html += '</tbody>';

  // ════════════════════════════════════════════════════════════════
  // TFOOT — summary row (total amounts per supplier)
  // ════════════════════════════════════════════════════════════════
  html += '<tfoot>';
  html += '<tr>';

  // "Total" label spanning fixed columns
  html += `<td colspan="${fixed.length}"
               style="text-align:right;font-weight:700;
                      background:#1E3A5F;color:#fff;padding:7px 10px;">
             Total
           </td>`;

  // Sum AMOUNT and RATE per supplier
  suppliers.forEach((sup, supIdx) => {
    const bgColor = cfg.supplierColors[supIdx % cfg.supplierColors.length];

    sub.forEach(sc => {
      let total = 0;
      if (sc.key === 'AMOUNT') {
        items.forEach(item => {
          const sd = item.suppliers[sup];
          if (sd) total += parseFloat(sd.AMOUNT) || 0;
        });
        html += `<td style="background:${bgColor};text-align:right;
                            font-weight:700;padding:7px 10px;border:1px solid #CBD5E1;">
                   ${fmtNum(total)}
                 </td>`;
      } else {
        // Initial Rate and Rate totals don't make semantic sense — show blank
        html += `<td style="background:${bgColor};border:1px solid #CBD5E1;"></td>`;
      }
    });
  });

  // Remarks total cell — blank
  html += `<td style="background:#F8FAFC;border:1px solid #CBD5E1;"></td>`;
  html += '</tr>';
  html += '</tfoot>';

  html += '</table></div>';

  return html;
}


/* ================================================================
   SECTION 5 — REMARKS SAVE (AJAX)
   ================================================================ */

/**
 * saveRemarks — Save the remarks for one item via APEX AJAX.
 * Called on every change event of a .vq-remarks-input textarea.
 *
 * The APEX On-Demand process "SAVE_VQ_REMARKS" receives:
 *   apex_application.g_x01 → ITEM_ID
 *   apex_application.g_x02 → REMARKS text
 *   apex_application.g_x03 → VQ_NO  (for reference / WHERE clause)
 *
 * @param {HTMLTextAreaElement} inputEl   The changed textarea element
 */
function saveRemarks(inputEl) {
  const $el      = $(inputEl);
  const itemCode = $el.data('item-code');
  const vqNo     = $el.data('vq-no');
  const remarks  = $el.val();

  // Visual feedback: show saving state
  $el.addClass('saving').removeClass('saved');

  apex.server.process(
    VQ_CONFIG.saveProcess,
    {
      x01: itemCode,
      x02: remarks,
      x03: vqNo,
    },
    {
      dataType: 'text',

      success: function () {
        // Green border flash to confirm save
        $el.removeClass('saving').addClass('saved');
        setTimeout(() => $el.removeClass('saved'), 2000);
      },

      error: function (jqXHR, textStatus, errorThrown) {
        $el.removeClass('saving');
        console.error('VQ Remarks save failed:', errorThrown);
        apex.message.showErrors([{
          type:     'error',
          location: 'page',
          message:  'Failed to save remarks: ' + errorThrown,
        }]);
      },
    }
  );
}


/* ================================================================
   SECTION 6 — FETCH & RENDER ORCHESTRATOR
   ================================================================ */

/**
 * fetchAndRenderVQTable — Main entry point.
 * Fetches data from the APEX process and renders the table.
 * Call this from a button Dynamic Action or page load.
 *
 * @param {string} [containerId]  Override VQ_CONFIG.containerId
 */
function fetchAndRenderVQTable(containerId) {
  const targetId  = containerId || VQ_CONFIG.containerId;
  const $container = $('#' + targetId);

  if ($container.length === 0) {
    console.error('VQ Table: container #' + targetId + ' not found.');
    return;
  }

  // Show loading state
  $container.html('<div class="vq-status">Loading data…</div>');
  apex.util.showSpinner($container);

  apex.server.process(
    VQ_CONFIG.fetchProcess,
    { pageItems: VQ_CONFIG.pageItems },
    {
      //dataType: 'text',

      success: function (rawText) {
        //apex.util.hideSpinner($container);
        console.log(rawText)
        let parsed;
        try {
          parsed = rawText//JSON.parse(rawText);
        } catch (e) {
          $container.html('<div class="vq-status error">Invalid JSON from server.</div>');
          console.error('VQ Table: JSON parse error', e);
          return;
        }

        const rows = parsed.Success || parsed.success || [];
        if (rows.length === 0) {
          $container.html('<div class="vq-status">No quotation data found.</div>');
          return;
        }

        // Transform and render
        const pivotData = processVQData(rows);
        const tableHtml = buildVQTable(pivotData);
        $container.html(tableHtml);

        // ── Attach remarks change handler ──────────────────────────
        // Delegate binding so it works even if the table is re-rendered.
        $container.off('change', '.vq-remarks-input')
                  .on('change', '.vq-remarks-input', function () {
                    saveRemarks(this);
                  });
      },

      error: function (jqXHR, textStatus, errorThrown) {
        apex.util.hideSpinner($container);
        $container.html('<div class="vq-status error">Error loading data: ' + errorThrown + '</div>');
        console.error('VQ Table fetch error:', errorThrown);
      },
    }
  );
}


/* ================================================================
   SECTION 7 — PUBLIC API
   Expose functions globally for APEX Dynamic Actions.
   ================================================================ */
window.VQ = {
  fetch:       fetchAndRenderVQTable,
  buildTable:  buildVQTable,
  processData: processVQData,
  saveRemarks: saveRemarks,
};


/* ================================================================
   SECTION 8 — ORACLE APEX SQL SCRIPTS
   ================================================================

   ── GET_VQ_DATA Process (PL/SQL On-Demand) ──────────────────────

   DECLARE
     v_vq_no VARCHAR2(50) := apex_application.g_x01;
   BEGIN
     apex_json.open_object;
     apex_json.open_array('Success');

     FOR r IN (
       SELECT
           d.ITEM_ID,
           d.ITEM_NAME,
           d.UOM,
           d.QTY,
           d.LAST_PRICE,
           d.SUPPLIER_NAME,
           d.INITIAL_RATE,
           d.RATE,
           d.AMOUNT,
           d.VQ_NO,
           TO_CHAR(d.VQ_DATE, 'DD-MON-YYYY') AS VQ_DATE,
           d.REMARKS
       FROM  YOUR_VQ_TABLE d
       WHERE d.VQ_NO = v_vq_no        -- or remove for all
       ORDER BY d.ITEM_NAME, d.SUPPLIER_NAME
     ) LOOP
       apex_json.open_object;
         apex_json.write('ITEM_ID',    r.ITEM_ID);
         apex_json.write('ITEM_NAME',    r.ITEM_NAME);
         apex_json.write('UOM',          r.UOM);
         apex_json.write('QTY',          r.QTY);
         apex_json.write('LAST_PRICE',   r.LAST_PRICE);
         apex_json.write('SUPPLIER_NAME',r.SUPPLIER_NAME);
         apex_json.write('INITIAL_RATE', r.INITIAL_RATE);
         apex_json.write('RATE',         r.RATE);
         apex_json.write('AMOUNT',       r.AMOUNT);
         apex_json.write('VQ_NO',        r.VQ_NO);
         apex_json.write('VQ_DATE',      r.VQ_DATE);
         apex_json.write('REMARKS',      NVL(r.REMARKS, ''));
       apex_json.close_object;
     END LOOP;

     apex_json.close_array;
     apex_json.close_object;
     HTP.p(apex_json.get_clob_output);
     apex_json.free_output;
   END;


   ── SAVE_VQ_REMARKS Process (PL/SQL On-Demand) ──────────────────

   DECLARE
     v_item_code  VARCHAR2(100) := apex_application.g_x01;
     v_remarks    VARCHAR2(4000):= apex_application.g_x02;
     v_vq_no      VARCHAR2(50)  := apex_application.g_x03;
   BEGIN
     UPDATE YOUR_VQ_TABLE
     SET    REMARKS      = v_remarks,
            MODIFIED_BY  = V('APP_USER'),
            MODIFIED_DATE= SYSDATE
     WHERE  ITEM_ID    = v_item_code
     AND    VQ_NO        = v_vq_no;

     COMMIT;

     apex_json.open_object;
       apex_json.write('status', 'OK');
       apex_json.write('rows',   SQL%ROWCOUNT);
     apex_json.close_object;
     HTP.p(apex_json.get_clob_output);
     apex_json.free_output;
   EXCEPTION
     WHEN OTHERS THEN
       ROLLBACK;
       apex_json.open_object;
         apex_json.write('status', 'ERROR');
         apex_json.write('message', SQLERRM);
       apex_json.close_object;
       HTP.p(apex_json.get_clob_output);
       apex_json.free_output;
   END;


   ── APEX PAGE SETUP ──────────────────────────────────────────────
   1. Add a Static HTML region, set Static ID = "vqTableContainer"
   2. Upload vq-comparison.js to Shared Components → Static Files
   3. Reference it on the page: [Your App Files]/vq-comparison.js
   4. Add a button with Dynamic Action:
        Event:  Click
        Action: Execute JavaScript Code
        Code:   VQ.fetch();
   5. Or auto-load on page load:
        Dynamic Action on Page Load → Execute JavaScript:
        VQ.fetch();

   ================================================================ */
