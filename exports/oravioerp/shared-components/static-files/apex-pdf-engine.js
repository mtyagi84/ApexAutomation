   /**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║   apex-pdf-engine.js  —  Universal Tabular PDF Report Engine    ║
 * ║   Built on jsPDF 2.5.x                                          ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * DEPENDENCY:
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
 *
 * ENTRY POINT:
 *   generateReport('Portrait',  rawData);
 *   generateReport('Landscape', rawData);
 *
 * ═══════════════════════════════════════════════════════════════════
 * SECTIONS IN THIS FILE
 * ═══════════════════════════════════════════════════════════════════
 *   1  — DESIGN TOKENS       All sizes, fonts and spacing in one place
 *   2  — COLOR PALETTE       All RGB colors in one place
 *   3  — UTILITY FUNCTIONS   fmt_num, fmt_date, safe, loadImageAsync …
 *   4  — DOCUMENT HELPERS    createDoc, getPageDims
 *   5  — COLUMN HELPERS      parseColumns, scaleColumns
 *   6  — CELL DRAWING        measureCellHeight, drawCell, drawRowOfCells
 *   7  — PAGE HEADER         drawPageHeader  (every page)
 *   8  — PAGE FOOTER         drawPageFooter  (every page, post-process)
 *   9  — TEXT RENDERER       renderText      (interstitial text blocks)
 *   10 — TABLE RENDERER      renderTable     (data tables with totals)
 *   11 — ORCHESTRATOR        generateReport  (entry point)
 *   12 — JSON REFERENCE      Full annotated JSON sample
 *
 * ═══════════════════════════════════════════════════════════════════
 * COLUMN SPEC FORMAT  (inside columns_details_* arrays)
 * ═══════════════════════════════════════════════════════════════════
 *   "width,align"         → backward compatible, type defaults to 'text'
 *   "width,align,type"    → explicit type
 *
 *   TYPE values:
 *     text    plain string (default)
 *     date    ISO 8601 → DD-MMM-YYYY
 *     number  numeric  → 999,999.00  (eligible for column totals)
 *     serial  auto-increment 1, 2, 3 …
 *
 *   Examples:
 *     "0.777,center,serial"     "1.544,center,date"
 *     "2.331,right,number"      "3.000,left,text"
 *     "2.331,left"              (text assumed)
 *
 * ═══════════════════════════════════════════════════════════════════
 * NEW report_config FIELDS
 * ═══════════════════════════════════════════════════════════════════
 *   total_label      "Total"      — label in first cell of total row
 *   total_columns    { sectionKey: ["Col A","Col B"] }  — cols to sum
 *   field_mappings   { sectionKey: { "Display":"JSON_FIELD" } }
 *   sections_order   mixed array of section keys and text-block objects
 *   hide_col_headers ["sectionKey1","sectionKey2"]  — omit column header
 *                    row for listed tables; all others show headers normally
 *
 * ═══════════════════════════════════════════════════════════════════
 * INTERSTITIAL TEXT BLOCK  (object inside sections_order)
 * ═══════════════════════════════════════════════════════════════════
 *   {
 *     "type":       "text",         required
 *     "content":    "Any text …",   required
 *     "align":      "left",         optional  left|center|right
 *     "font_size":  9,              optional  points
 *     "bold":       false,          optional
 *     "color":      [30,41,59],     optional  RGB array
 *     "gap_before": 0.10,           optional  inches gap before text
 *     "gap_after":  0.15,           optional  inches gap after text
 *     "border":     false           optional  draw a box around text
 *   }
 */


/* ═══════════════════════════════════════════════════════════════════
   SECTION 1 — DESIGN TOKENS
   All sizes and spacing in one place.
   Edit here to restyle the entire engine — nothing else to change.
   ═══════════════════════════════════════════════════════════════════ */
const DESIGN = {
  // Page
  MARGIN:           0.25,   // in — page margin on all four sides

  // Header band
  LOGO_SIZE:        1,   // in — logo is always a square
  LOGO_WIDTH:       2,   // in — logo is always a square
  LOGO_HEIGHT:      .75,   // in — logo is always a square
  LOGO_GAP:         0.10,   // in — gap between logo and company text
  HEADER_PAD_V:     0.12,   // in — top/bottom padding inside the header band
  HEADER_GAP:       0.10,   // in — gap between header bottom and first content

  // Footer band
  FOOTER_H:         0.40,   // in — total height of the footer band
  FOOTER_PAD_V:     0.08,   // in — top padding inside footer band

  // Section / table elements
  SECTION_TITLE_H:  0.28,   // in — section title bar height
  COL_HDR_H:        0.28,   // in — column header row height
  ROW_MIN_H:        0.22,   // in — minimum data row height
  ROW_PAD_H:        0.05,   // in — horizontal text padding inside a cell
  ROW_PAD_V:        0.04,   // in — vertical padding (top+bottom) inside a cell
  TOTAL_ROW_H:      0.28,   // in — total row height
  SECTION_GAP:      0.12,   // in — vertical gap between sections/tables

  // Font sizes (points)
  FONT_COMPANY:     11,     // company name in header
  FONT_ADDRESS:      9,     // address lines in header
  FONT_TITLE:       15,     // report title in header
  FONT_SUBTITLE:    10,     // account name + period in header
  FONT_SECTION:     10,     // section title bar text
  FONT_COL_HDR:      8,     // column header labels
  FONT_DATA:         8,     // data row text
  FONT_TOTAL:        8,     // total row text
  FONT_FOOTER:       7.5,   // footer text
};


/* ═══════════════════════════════════════════════════════════════════
   SECTION 2 — COLOR PALETTE
   All colors in one place as RGB arrays [R, G, B].
   ═══════════════════════════════════════════════════════════════════ */
const CLR = {
  // Header band
  headerBg:      [250, 250, 249],  // deep navy
  headerText:    [31,41,55],   // white

  // Section title bar
  sectionBg:     [250, 250, 249],  // steel blue
  sectionText:   [255,255,255],   // white

  // Column header row
  colHdrBg:      [250, 250, 249],   // soft blue
  colHdrText:    [31,41,55],  // dark blue

  // Data rows
  rowEven:       [255,255,255],   // white
  rowOdd:        [240,247,255],   // very light blue

  // Total row
  totalBg:       [254,249,195],   // soft amber
  totalText:     [92,  64,   0],  // dark amber
  totalBorder:   [180,150,   0],  // amber border

  // Footer band
  footerBg:      [250, 250, 249],   // light slate
  footerText:    [51,  65,  85],  // dark slate
  footerLine:    [37,  99, 171],  // blue accent line

  // Cell borders
  borderCell:    [31,41,55],   // light gray
  borderSection: [31,41,55],  // blue (matches sectionBg)

  // Default body text
  textBody:      [30,  41,  59],  // near-black
};


/* ═══════════════════════════════════════════════════════════════════
   SECTION 3 — UTILITY FUNCTIONS
   Pure helpers with no side-effects.
   ═══════════════════════════════════════════════════════════════════ */

/**
 * fmt_num — Format any value as a thousand-separated decimal string.
 * null / undefined / NaN → "0.00"
 * @param {any} value
 * @returns {string}  e.g.  1234567.8 → "1,234,567.80"
 */
function fmt_num(value) {
  const n = parseFloat(value);
  if (isNaN(n)) return '0.00';
  const [intPart, decPart] = n.toFixed(2).split('.');
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + decPart;
}

/**
 * fmt_date — Convert an ISO 8601 string to DD-MMM-YYYY.
 * Unparseable strings are returned as-is.
 * @param {string} isoStr   e.g. "2026-01-31T00:00:00Z"
 * @returns {string}        e.g. "31-Jan-2026"
 */
function fmt_date(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun',
                  'Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${String(d.getDate()).padStart(2,'0')}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

/**
 * fmt_getCurrentDateTime — Return current date+time as DD-MMM-YYYY HH:MM:SS.
 * Used in the footer "Printed By" line.
 * @returns {string}
 */
function fmt_getCurrentDateTime() {
  const now = new Date();
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun',
                  'Jul','Aug','Sep','Oct','Nov','Dec'];
  const dd  = String(now.getDate()).padStart(2, '0');
  const hh  = String(now.getHours()).padStart(2, '0');
  const mm  = String(now.getMinutes()).padStart(2, '0');
  const ss  = String(now.getSeconds()).padStart(2, '0');
  return `${dd}-${MONTHS[now.getMonth()]}-${now.getFullYear()} ${hh}:${mm}:${ss}`;
}

/**
 * safe — Coerce any value to a non-null trimmed string.
 * Prevents doc.text() from crashing on null / undefined fields.
 * @param {any} v
 * @returns {string}
 */
function safe(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/**
 * loadImageAsync — Load a URL into an HTMLImageElement.
 * Resolves with null if the URL is blank, unreachable, or times out
 * after 5 seconds. The PDF always generates even without a logo.
 * Must be called BEFORE creating the jsPDF doc.
 * @param {string} src
 * @returns {Promise<HTMLImageElement|null>}
 */
function loadImageAsync(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const img   = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      console.warn('PDF Engine: logo load timed out —', src);
      resolve(null);
    }, 5000);
    img.onload  = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); console.warn('PDF Engine: logo failed —', src); resolve(null); };
    img.src = src;
  });
}

/** setFill — Apply an RGB array as the jsPDF fill colour. */
function setFill(doc, rgb) { doc.setFillColor(rgb[0], rgb[1], rgb[2]); }

/** setDraw — Apply an RGB array as the jsPDF stroke colour. */
function setDraw(doc, rgb) { doc.setDrawColor(rgb[0], rgb[1], rgb[2]); }

/** setTxt — Apply an RGB array as the jsPDF text colour. */
function setTxt(doc, rgb)  { doc.setTextColor(rgb[0], rgb[1], rgb[2]); }


/* ═══════════════════════════════════════════════════════════════════
   SECTION 4 — DOCUMENT & DIMENSION HELPERS
   ═══════════════════════════════════════════════════════════════════ */

/**
 * createDoc — Initialise a jsPDF document.
 * Always A4, always inches, always portrait or landscape.
 * @param {string} orientation  'Portrait' | 'Landscape'
 * @returns {jsPDF}
 */
function createDoc(orientation) {
  const { jsPDF } = window.jspdf;
  const isLand = orientation.toLowerCase() === 'landscape';
  return new jsPDF({
    orientation:      isLand ? 'l' : 'p',
    unit:             'in',
    format:           'a4',
    putOnlyUsedFonts: true,
    floatPrecision:   16,
  });
}

/**
 * getPageDims — Return all key page measurements for the given orientation.
 *
 * A4 Portrait  = 8.27 × 11.69 inches
 * A4 Landscape = 11.69 × 8.27 inches
 *
 * @param {string} orientation
 * @returns {{ pageW, pageH, margin, usableW, footerStartY }}
 */
function getPageDims(orientation) {
  const M      = DESIGN.MARGIN;
  const isLand = orientation.toLowerCase() === 'landscape';
  const pageW  = isLand ? 11.69 : 8.27;
  const pageH  = isLand ? 8.27  : 11.69;
  return {
    pageW,
    pageH,
    margin:       M,
    usableW:      pageW - M * 2,
    footerStartY: pageH - M - DESIGN.FOOTER_H,
  };
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 5 — COLUMN HELPERS
   ═══════════════════════════════════════════════════════════════════ */

/**
 * parseColumns — Parse a columns_details_* array into structured objects.
 *
 * INPUT  (array with one object, key-order preserved):
 *   [{ "Serial No": "0.777,center,serial",
 *      "Date":      "1.544,center,date",
 *      "Amount":    "2.331,right,number",
 *      "Narration": "3.000,left" }]
 *
 * OUTPUT:
 *   [{ name:"Serial No", width:0.777, align:"center", type:"serial" },
 *    { name:"Date",      width:1.544, align:"center", type:"date"   },
 *    { name:"Amount",    width:2.331, align:"right",  type:"number" },
 *    { name:"Narration", width:3.000, align:"left",   type:"text"   }]
 *
 * TYPE is optional in the spec — missing type defaults to 'text'.
 * This keeps the format backward compatible with the old "width,align" format.
 *
 * @param {Object[]} colDefArray
 * @returns {{ name:string, width:number, align:string, type:string }[]}
 */
function parseColumns(colDefArray) {
  if (!colDefArray || colDefArray.length === 0) return [];
  const colDef = colDefArray[0]; // Only the first element is used
  return Object.entries(colDef).map(([name, spec]) => {
    const parts = String(spec).split(',');
    const width = parseFloat(parts[0]) || 1;
    const align = (parts[1] || 'left').trim().toLowerCase();
    const type  = (parts[2] || 'text').trim().toLowerCase(); // NEW — text|date|number|serial
    return { name, width, align, type };
  });
}

/**
 * scaleColumns — Scale all column widths proportionally to fill targetW exactly.
 * This makes tables span the full page width in both portrait and landscape.
 *
 * @param {{ name, width, align, type }[]} columns
 * @param {number} targetW  Total width to fill in inches
 * @returns {{ name, width, align, type }[]}  New array with scaled widths
 */
function scaleColumns(columns, targetW) {
  const totalRaw = columns.reduce((sum, c) => sum + c.width, 0);
  if (totalRaw === 0) return columns;
  const scale = targetW / totalRaw;
  return columns.map(c => ({ ...c, width: +(c.width * scale).toFixed(6) }));
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 6 — CELL MEASUREMENT & DRAWING
   ═══════════════════════════════════════════════════════════════════ */

/**
 * measureCellHeight — How tall does a cell need to be to hold 'text'
 * at the given font size within the given cell width?
 * Accounts for text wrapping and vertical padding.
 *
 * @param {jsPDF}  doc
 * @param {string} text
 * @param {number} cellW     Cell width in inches
 * @param {number} fontSize  Font size in points
 * @returns {number}  Required cell height in inches
 */
function measureCellHeight(doc, text, cellW, fontSize) {
  const maxW  = cellW - DESIGN.ROW_PAD_H * 2;
  doc.setFontSize(fontSize);
  const lines = doc.splitTextToSize(safe(text), maxW);
  const lineH = (fontSize / 72) * 1.35; // 1.35 = line-height multiplier
  return Math.max(DESIGN.ROW_MIN_H, lines.length * lineH + DESIGN.ROW_PAD_V * 2);
}

/**
 * measureRowHeight — Find the tallest required cell height across all columns.
 * This single height value is used for the entire row.
 *
 * @param {jsPDF}    doc
 * @param {Object}   cellValues  { colName: displayValue, ... }
 * @param {Object[]} columns     Parsed & scaled column definitions
 * @param {number}   fontSize
 * @returns {number}  Row height in inches
 */
function measureRowHeight(doc, cellValues, columns, fontSize) {
  let maxH = DESIGN.ROW_MIN_H;
  columns.forEach(col => {
    const h = measureCellHeight(doc, cellValues[col.name] || '', col.width, fontSize);
    if (h > maxH) maxH = h;
  });
  return maxH;
}

/**
 * drawCell — Draw one table cell: filled background + border + wrapped text.
 *
 * @param {jsPDF}    doc
 * @param {string}   text         Content to display
 * @param {number}   x, y         Top-left corner of the cell (inches)
 * @param {number}   w, h         Cell width and height (inches)
 * @param {string}   align        'left' | 'center' | 'right'
 * @param {number}   fontSize     Points
 * @param {number[]} textColor    RGB
 * @param {number[]} bgColor      RGB  (pass null to skip background fill)
 * @param {number[]} borderColor  RGB
 */
function drawCell(doc, text, x, y, w, h, align, fontSize, textColor, bgColor, borderColor) {
  // Background
  if (bgColor) {
    setFill(doc, bgColor);
    doc.rect(x, y, w, h, 'F');
  }

  // Border
  setDraw(doc, borderColor || CLR.borderCell);
  doc.setLineWidth(0.004);
  doc.rect(x, y, w, h, 'S');

  // Text — wrapped and vertically centred
  setTxt(doc, textColor || CLR.textBody);
  doc.setFontSize(fontSize);
  const maxW       = w - DESIGN.ROW_PAD_H * 2;
  const lines      = doc.splitTextToSize(safe(text), maxW);
  const lineH      = (fontSize / 72) * 1.35;
  const textBlockH = lines.length * lineH;
  let   textY      = y + (h - textBlockH) / 2 + lineH * 0.78; // vertically centred

  lines.forEach(line => {
    const textX = align === 'right'  ? x + w - DESIGN.ROW_PAD_H
                : align === 'center' ? x + w / 2
                :                      x + DESIGN.ROW_PAD_H;
    doc.text(line, textX, textY, { align });
    textY += lineH;
  });
}

/**
 * drawRowOfCells — Draw a complete row by calling drawCell for each column.
 *
 * @param {jsPDF}    doc
 * @param {Object}   cellValues   { colDisplayName: displayValue }
 * @param {Object[]} columns      Parsed & scaled column definitions
 * @param {number}   y            Row top Y in inches
 * @param {number}   rowH         Row height in inches
 * @param {number}   startX       Left edge (= page margin)
 * @param {number}   fontSize
 * @param {number[]} textColor
 * @param {number[]} bgColor
 * @param {number[]} borderColor
 */
function drawRowOfCells(doc, cellValues, columns, y, rowH, startX,
                        fontSize, textColor, bgColor, borderColor) {
  let x = startX;
  columns.forEach(col => {
    drawCell(doc, cellValues[col.name] || '', x, y, col.width, rowH,
             col.align, fontSize, textColor, bgColor, borderColor);
    x += col.width;
  });
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 7 — PAGE HEADER
   Drawn at the top of EVERY page — before any content.
   Returns the Y position where body content should begin.
   ═══════════════════════════════════════════════════════════════════ */

/**
 * drawPageHeader — Render the header band on the current page.
 *
 * LAYOUT:
 *   ┌────────────────────────────────────────────────────────────────┐
 *   │ [LOGO]  Company Name (bold)          Report Title (large bold) │
 *   │         Address Line 1               Account Name              │
 *   │         Address Line 2               Period From … To …        │
 *   └────────────────────────────────────────────────────────────────┘
 *   ← navy background, white text, accent line at bottom →
 *
 * Header height is dynamic — it grows to fit whichever column
 * (left or right) needs more vertical space.
 *
 * @param {jsPDF}              doc
 * @param {Object}             info          rawData.Success[0]
 * @param {HTMLImageElement}   logoImg       Pre-loaded image (may be null)
 * @param {Object}             dims          From getPageDims()
 * @param {Object}             reportConfig  rawData.report_config
 * @returns {number}  Y coordinate where body content starts
 */
function drawPageHeader(doc, info, logoImg, dims, reportConfig) {
  const { margin, usableW } = dims;
  const startY = margin;

  const LEFT_W  = usableW * 0.55;
  const RIGHT_W = usableW * 0.45;

  // ── Measure LEFT column ──
  const logoSpace   = logoImg ? DESIGN.LOGO_HEIGHT + DESIGN.LOGO_GAP : 0;
  const textColW    = LEFT_W - logoSpace - 0.05;
  const companyText = safe(info.COMPANY_NAME).replace(/\r?\n/g, ' ');
  const addressText = safe(info.ADDRESS).replace(/\r?\n/g, '\n');

  doc.setFontSize(DESIGN.FONT_COMPANY);
  const nameLines = doc.splitTextToSize(companyText, textColW);
  doc.setFontSize(DESIGN.FONT_ADDRESS);
  const addrLines = doc.splitTextToSize(addressText, textColW);

  const leftTextH = nameLines.length * (DESIGN.FONT_COMPANY / 72 * 1.35)
                  + addrLines.length * (DESIGN.FONT_ADDRESS  / 72 * 1.35);
  const leftH     = Math.max(logoImg ? DESIGN.LOGO_HEIGHT : 0, leftTextH);

  // ── Measure RIGHT column ──
  const periodText =
    `${safe(reportConfig.period_from_label)} ${fmt_date(info.REPORT_FROM_DATE)}`
    + `  ${safe(reportConfig.period_to_label)} ${fmt_date(info.REPORT_TO_DATE)}`;

  doc.setFontSize(DESIGN.FONT_TITLE);
  const titleLines  = doc.splitTextToSize(safe(reportConfig.report_title), RIGHT_W - 0.05);
  doc.setFontSize(DESIGN.FONT_SUBTITLE);
  const acctLines   = doc.splitTextToSize(safe(info.REPORT_SUB_TITLE), RIGHT_W - 0.05);
  const periodLines = doc.splitTextToSize(periodText, RIGHT_W - 0.05);

  const rightH = titleLines.length  * (DESIGN.FONT_TITLE    / 72 * 1.35)
               + acctLines.length   * (DESIGN.FONT_SUBTITLE / 72 * 1.35)
               + periodLines.length * (DESIGN.FONT_SUBTITLE / 72 * 1.35)
               + 0.04;

  // ── Header band height = taller column + vertical padding ──
  const contentH = Math.max(leftH, rightH) + DESIGN.HEADER_PAD_V * 2;

  // ── Draw navy background ──
  setFill(doc, CLR.headerBg);
  doc.rect(margin, startY, usableW, contentH, 'F');

  // ── Accent line at bottom of header ──
  setDraw(doc, [100, 160, 220]);
  doc.setLineWidth(0.012);
  doc.line(margin, startY + contentH, margin + usableW, startY + contentH);

  // ── Logo ──
  let textStartX = margin + 0.08;
  if (logoImg) {
    const logoY = startY + (contentH - DESIGN.LOGO_HEIGHT) / 2;
    doc.addImage(logoImg, 'JPEG', margin + 0.08, logoY, DESIGN.LOGO_WIDTH, DESIGN.LOGO_HEIGHT);
    textStartX = margin + 0.08 + DESIGN.LOGO_WIDTH + DESIGN.LOGO_GAP;
  }

  // ── Company name ──
  let leftY = startY + DESIGN.HEADER_PAD_V + (DESIGN.FONT_COMPANY / 72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(DESIGN.FONT_COMPANY);
  setTxt(doc, CLR.headerText);
  nameLines.forEach(line => {
    doc.text(line, textStartX, leftY);
    leftY += DESIGN.FONT_COMPANY / 72 * 1.35;
  });

  // ── Address ──
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(DESIGN.FONT_ADDRESS);
  addrLines.forEach(line => {
    doc.text(line, textStartX, leftY);
    leftY += DESIGN.FONT_ADDRESS / 72 * 1.35;
  });

  // ── Report title (right, large bold) ──
  const rightEdge = margin + usableW - 0.04;
  let rightY = startY + DESIGN.HEADER_PAD_V + (DESIGN.FONT_TITLE / 72 * 0.9);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(DESIGN.FONT_TITLE);
  setTxt(doc, CLR.headerText);
  titleLines.forEach(line => {
    doc.text(line, rightEdge, rightY, { align: 'right' });
    rightY += DESIGN.FONT_TITLE / 72 * 1.35;
  });
  rightY += 0.04;

  // ── Account name ──
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(DESIGN.FONT_SUBTITLE);
  acctLines.forEach(line => {
    doc.text(line, rightEdge, rightY, { align: 'right' });
    rightY += DESIGN.FONT_SUBTITLE / 72 * 1.35;
  });

  // ── Period line ──
  periodLines.forEach(line => {
    doc.text(line, rightEdge, rightY, { align: 'right' });
    rightY += DESIGN.FONT_SUBTITLE / 72 * 1.35;
  });

  // Return Y where body starts
  return startY + contentH + DESIGN.HEADER_GAP;
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 8 — PAGE FOOTER
   Stamped on ALL pages in a post-processing pass AFTER the full
   document is built so that "Page X of Y" is accurate.
   ═══════════════════════════════════════════════════════════════════ */

/**
 * drawPageFooter — Render the footer band on the current page.
 *
 * LAYOUT:
 *   ┌─────────────────────────────────────────────────────────────┐
 *   │ Printed By: Admin at 01-Jan-2026 14:30:00     Page 1 of 3  │
 *   └─────────────────────────────────────────────────────────────┘
 *   ← light-slate background, accent line at top →
 *
 * @param {jsPDF}   doc
 * @param {Object}  info          rawData.Success[0]
 * @param {Object}  dims          From getPageDims()
 * @param {number}  pageNum       Current page number (1-based)
 * @param {number}  totalPages    Total page count
 * @param {Object}  reportConfig  rawData.report_config
 */
function drawPageFooter(doc, info, dims, pageNum, totalPages, reportConfig) {
  const { margin, usableW, footerStartY } = dims;

  // Background
  setFill(doc, CLR.footerBg);
  doc.rect(margin, footerStartY, usableW, DESIGN.FOOTER_H, 'F');

  // Top accent line
  setDraw(doc, CLR.footerLine);
  doc.setLineWidth(0.010);
  doc.line(margin, footerStartY, margin + usableW, footerStartY);

  const lineY = footerStartY + DESIGN.FOOTER_PAD_V + (DESIGN.FONT_FOOTER / 72);

  doc.setFontSize(DESIGN.FONT_FOOTER);
  setTxt(doc, CLR.footerText);

  // Left: Printed By + timestamp
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${safe(reportConfig.printed_by_label)}: ${safe(info.USERNAME)} at ${fmt_getCurrentDateTime()}`,
    margin + 0.06, lineY
  );

  // Right: Page X of Y
  doc.setFont('helvetica', 'bold');
  doc.text(
    `${safe(reportConfig.page_label)} ${pageNum} ${safe(reportConfig.of_label)} ${totalPages}`,
    margin + usableW - 0.06, lineY, { align: 'right' }
  );
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 9 — TEXT RENDERER
   ═══════════════════════════════════════════════════════════════════

   Renders a free-form text block between tables.
   Called when sections_order contains an object with type = "text".

   TEXT BLOCK OBJECT FIELDS:
     type        "text"         required
     content     "..."          required — the text to display
     align       "left"         optional — left | center | right
     font_size   9              optional — points (default = DESIGN.FONT_DATA)
     bold        false          optional
     color       [30,41,59]     optional — RGB
     gap_before  0.10           optional — inches before the text
     gap_after   0.15           optional — inches after the text
     border      false          optional — draw a box around the text block

   DESIGN TIP:
     Use gap_before / gap_after to create breathing room between tables.
     You can also add a divider line by setting border:true with no content.

   ═══════════════════════════════════════════════════════════════════ */

/**
 * renderText — Draw a text block at the current Y position.
 *
 * Handles pagination: if the block doesn't fit, a new page is added
 * automatically (with the full page header redrawn).
 *
 * After this call, state.y is positioned below the text block,
 * ready for the next element (table or another text block).
 *
 * @param {jsPDF}            doc
 * @param {Object}           textDef      The text block definition object
 * @param {Object}           dims         From getPageDims()
 * @param {Object}           state        Mutable { y, pageNum }
 * @param {Object}           info         rawData.Success[0]
 * @param {HTMLImageElement} logoImg      Pre-loaded logo (may be null)
 * @param {Object}           reportConfig rawData.report_config
 */
function renderText(doc, textDef, dims, state, info, logoImg, reportConfig) {
  const { margin, usableW, footerStartY } = dims;

  // ── Safe value parsers ────────────────────────────────────────────
  // Oracle APEX apex_json always emits JSON values as strings when the
  // source is a VARCHAR2.  These helpers convert them to the right type
  // so the engine never crashes regardless of whether the caller passes
  // "9", 9, ".05", 0.05, "true", true, "false", false, etc.

  /** Parse a numeric field safely — handles "0.05", ".05", 0.05, null */
  function numVal(v, fallback) {
    const n = parseFloat(v);
    return isNaN(n) ? fallback : n;
  }

  /** Parse a boolean field safely — handles "true","false",true,false,1,0 */
  function boolVal(v, fallback) {
    if (v === null || v === undefined) return fallback;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number')  return v !== 0;
    // String: "true"/"1"/"yes" → true; anything else → false
    return String(v).trim().toLowerCase() === 'true' ||
           String(v).trim() === '1' ||
           String(v).trim().toLowerCase() === 'yes';
  }

  // Read properties — all safely coerced to the correct JS type
  const content   = safe(textDef.content);
  const align     = (textDef.align || 'left').toLowerCase();
  const fontSize  = numVal(textDef.font_size,  DESIGN.FONT_DATA);
  const bold      = boolVal(textDef.bold,       false);
  const color     = Array.isArray(textDef.color) ? textDef.color : CLR.textBody;
  const gapBefore = numVal(textDef.gap_before,  0);
  const gapAfter  = numVal(textDef.gap_after,   DESIGN.SECTION_GAP);
  const border    = boolVal(textDef.border,      false);

  // ── Measure how tall the text block will be ──
  doc.setFontSize(fontSize);
  const maxW   = usableW - 0.12;
  const lines  = content ? doc.splitTextToSize(content, maxW) : [];
  const lineH  = (fontSize / 72) * 1.35;
  const blockH = lines.length > 0
    ? lines.length * lineH + DESIGN.ROW_PAD_V * 2
    : 0;

  const totalH = gapBefore + blockH + gapAfter;

  // ── Page break check ──
  if (state.y + totalH > footerStartY - 0.04) {
    doc.addPage();
    state.pageNum++;
    state.y = drawPageHeader(doc, info, logoImg, dims, reportConfig);
  }

  // ── Gap before ──
  state.y += gapBefore;

  if (blockH > 0) {
    // ── Optional border box ──
    if (border) {
      setDraw(doc, CLR.borderSection);
      doc.setLineWidth(0.004);
      doc.rect(margin, state.y, usableW, blockH, 'S');
    }

    // ── Draw lines ──
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    setTxt(doc, color);

    const textX  = align === 'right'  ? margin + usableW - 0.06
                 : align === 'center' ? margin + usableW / 2
                 :                      margin + 0.06;
    let textY    = state.y + DESIGN.ROW_PAD_V + lineH * 0.78;

    lines.forEach(line => {
      doc.text(line, textX, textY, { align });
      textY += lineH;
    });

    state.y += blockH;
  }

  // ── Gap after ──
  state.y += gapAfter;

  // Reset font state so subsequent drawing isn't affected
  doc.setFont('helvetica', 'normal');
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 10 — TABLE RENDERER
   ═══════════════════════════════════════════════════════════════════

   Renders one complete data table including:
   - Section title bar  (optional — omit by leaving label empty)
   - Column header row  (optional — omit by listing key in
                         report_config.hide_col_headers array)
   - Data rows (paginated, with "(Continued)" title on new pages)
   - Total row  (optional — driven by tableConfig.totalColumns)

   After this call, state.y is positioned below the table
   with a SECTION_GAP already applied.

   TABLE CONFIG OBJECT (tableConfig):
     sectionLabel   string     Title shown in the blue bar. Empty = no bar.
     fieldMapping   object     { "Display Name": "JSON_FIELD_KEY" }
                               Use "_serial" to auto-number rows.
     totalColumns   string[]   Display names of columns to sum.
                               Empty array → no total row.
     totalLabel     string     Text shown in first cell of total row.

   ═══════════════════════════════════════════════════════════════════ */

/**
 * renderTable — Draw one data table on the PDF document.
 *
 * @param {jsPDF}            doc
 * @param {string}           tableKey       Section key (e.g. "invoices")
 * @param {Object[]}         tableData      Array of row data objects
 * @param {Object[]}         colDefRaw      Raw columns_details_* array
 * @param {Object}           dims           From getPageDims()
 * @param {Object}           state          Mutable { y, pageNum }
 * @param {Object}           info           rawData.Success[0]
 * @param {HTMLImageElement} logoImg        Pre-loaded logo (may be null)
 * @param {Object}           reportConfig   rawData.report_config
 * @param {Object}           tableConfig    Per-table settings (see above)
 */
function renderTable(doc, tableKey, tableData, colDefRaw,
                     dims, state, info, logoImg, reportConfig, tableConfig) {

  const { margin, usableW, footerStartY } = dims;

  // ── Parse and scale columns ──────────────────────────────────
  const rawCols = parseColumns(colDefRaw);
  const columns = scaleColumns(rawCols, usableW);

  // ── Config with defaults ──────────────────────────────────────
  const sectionLabel  = safe(tableConfig.sectionLabel);
  const fieldMapping  = tableConfig.fieldMapping  || {};
  const totalColumns  = tableConfig.totalColumns  || [];  // display names to sum
  const totalLabel    = tableConfig.totalLabel    || 'Total';

  // ── Hide column header row when tableKey is listed ────────────
  // report_config.hide_col_headers: ["key1","key2"]
  // Missing or empty array → all tables show column headers (default).
  const hideColHeaders = Array.isArray(reportConfig.hide_col_headers)
    && reportConfig.hide_col_headers.includes(tableKey);

  // "(Continued)" title used when a table spans multiple pages
  const contLabel = sectionLabel
    ? `${sectionLabel} (${safe(reportConfig.continued_label)})`
    : '';

  // ── Running totals accumulator (keyed by display column name) ──
  // Only columns listed in totalColumns are accumulated.
  const colTotals = {};
  totalColumns.forEach(colName => { colTotals[colName] = 0; });

  // ── Page management helpers (closures over shared state) ───────

  /** Add a page, redraw the header, update state.y */
  function addNewPage() {
    doc.addPage();
    state.pageNum++;
    state.y = drawPageHeader(doc, info, logoImg, dims, reportConfig);
  }

  /** True if 'neededH' inches of content fits before the footer zone */
  function fitsOnPage(neededH) {
    return state.y + neededH <= footerStartY - 0.04;
  }

  // ── Draw section title bar ────────────────────────────────────
  function drawSectionTitle(label) {
    if (!label) return; // no title bar when label is empty
    setFill(doc, CLR.sectionBg);
    doc.rect(margin, state.y, usableW, DESIGN.SECTION_TITLE_H, 'F');
    setDraw(doc, CLR.borderSection);
    doc.setLineWidth(0.006);
    doc.rect(margin, state.y, usableW, DESIGN.SECTION_TITLE_H, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(DESIGN.FONT_SECTION);
    setTxt(doc, CLR.sectionText);
    doc.text(label, margin + 0.10, state.y + DESIGN.SECTION_TITLE_H * 0.65);
    state.y += DESIGN.SECTION_TITLE_H;
  }

  // ── Draw column header row ────────────────────────────────────
  function drawColHeaders() {
    const headerValues = {};
    columns.forEach(c => { headerValues[c.name] = c.name; });
    drawRowOfCells(doc, headerValues, columns, state.y, DESIGN.COL_HDR_H,
                   margin, DESIGN.FONT_COL_HDR, CLR.colHdrText, CLR.colHdrBg,
                   CLR.borderSection);
    state.y += DESIGN.COL_HDR_H;
  }

  // ── Initial fit check — start on new page if not enough room ──
  // Column header height is excluded from the minimum when headers are hidden.
  const minBlockH = (sectionLabel ? DESIGN.SECTION_TITLE_H : 0)
                  + (hideColHeaders ? 0 : DESIGN.COL_HDR_H)
                  + DESIGN.ROW_MIN_H;
  if (!fitsOnPage(minBlockH)) addNewPage();

  drawSectionTitle(sectionLabel);
  if (!hideColHeaders) drawColHeaders();

  // ── Data rows ─────────────────────────────────────────────────
  let serial = 0;

  for (let i = 0; i < tableData.length; i++) {
    const row = tableData[i];
    serial++;

    // ── Build cell display values for this row ──
    // Uses column.type to decide how to format the raw JSON value.
    //
    //   serial  → auto-increment counter (1, 2, 3 …)
    //   date    → fmt_date()  ISO → DD-MMM-YYYY
    //   number  → fmt_num()   numeric → 999,999.00
    //   text    → safe()      plain string (default)
    //
    const cellValues = {};
    columns.forEach(col => {
      const jsonField = fieldMapping[col.name] || col.name;

      switch (col.type) {
        case 'serial':
          cellValues[col.name] = String(serial);
          break;

        case 'date':
          cellValues[col.name] = fmt_date(row[jsonField]);
          break;

        case 'number': {
          const numVal = parseFloat(row[jsonField]) || 0;
          cellValues[col.name] = fmt_num(numVal);
          // Accumulate total if this column is in totalColumns list
          if (Object.prototype.hasOwnProperty.call(colTotals, col.name)) {
            colTotals[col.name] += numVal;
          }
          break;
        }

        default:  // 'text' or anything else
          cellValues[col.name] = safe(row[jsonField]);
          break;
      }
    });

    // ── Page break: does this row fit? ───────────────────────────
    const rowH = measureRowHeight(doc, cellValues, columns, DESIGN.FONT_DATA);

    if (!fitsOnPage(rowH)) {
      addNewPage();
      // Redraw "(Continued)" title and column headers on new page.
      // Column header height excluded from minimum when headers are hidden.
      const minAfterBreak = (contLabel ? DESIGN.SECTION_TITLE_H : 0)
                          + (hideColHeaders ? 0 : DESIGN.COL_HDR_H)
                          + DESIGN.ROW_MIN_H;
      if (!fitsOnPage(minAfterBreak)) addNewPage(); // extreme edge case
      drawSectionTitle(contLabel);
      if (!hideColHeaders) drawColHeaders();
    }

    // ── Draw the row (alternating background) ────────────────────
    const bgColor = i % 2 === 0 ? CLR.rowEven : CLR.rowOdd;
    drawRowOfCells(doc, cellValues, columns, state.y, rowH,
                   margin, DESIGN.FONT_DATA, CLR.textBody, bgColor, CLR.borderCell);
    state.y += rowH;
  }

  // ── Total row (only when totalColumns is non-empty) ───────────
  if (totalColumns.length > 0) {
    if (!fitsOnPage(DESIGN.TOTAL_ROW_H)) addNewPage();

    // Build total row cell values:
    //   - totalLabel   in the first column
    //   - fmt_num sum  in every column that's in totalColumns
    //   - empty string in all other columns
    const totalCellValues = {};
    let   isFirstCol      = true;

    columns.forEach(col => {
      if (isFirstCol) {
        totalCellValues[col.name] = totalLabel;
        isFirstCol = false;
      } else if (Object.prototype.hasOwnProperty.call(colTotals, col.name)) {
        totalCellValues[col.name] = fmt_num(colTotals[col.name]);
      } else {
        totalCellValues[col.name] = '';
      }
    });

    // Draw amber total row
    setFill(doc, CLR.totalBg);
    doc.rect(margin, state.y, usableW, DESIGN.TOTAL_ROW_H, 'F');
    setDraw(doc, CLR.totalBorder);
    doc.setLineWidth(0.006);
    doc.rect(margin, state.y, usableW, DESIGN.TOTAL_ROW_H, 'S');

    // Draw each cell of the total row
    let cellX = margin;
    columns.forEach(col => {
      const val    = totalCellValues[col.name] || '';
      const isTotalCol = Object.prototype.hasOwnProperty.call(colTotals, col.name);

      // Use the column's own alignment — amounts stay right-aligned
      // First column (label) is always left
      const cellAlign = isFirstCol ? 'left' : col.align;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(DESIGN.FONT_TOTAL);
      setTxt(doc, CLR.totalText);

      const textX = cellAlign === 'right'  ? cellX + col.width - DESIGN.ROW_PAD_H
                  : cellAlign === 'center' ? cellX + col.width / 2
                  :                          cellX + DESIGN.ROW_PAD_H;
      doc.text(val, textX, state.y + DESIGN.TOTAL_ROW_H * 0.65, { align: cellAlign });
      cellX += col.width;
    });

    state.y += DESIGN.TOTAL_ROW_H;
  }

  // ── Gap after the table ───────────────────────────────────────
  state.y += DESIGN.SECTION_GAP;
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 11 — ORCHESTRATOR
   The only function you call from outside.
   ═══════════════════════════════════════════════════════════════════ */

/**
 * generateReport — Generate and download a multi-page PDF report.
 *
 * CALL FROM ORACLE APEX:
 *   generateReport('Portrait',  myRawData);
 *   generateReport('Landscape', myRawData);
 *
 * sections_order controls what gets printed and in what order.
 * Each element is either:
 *
 *   "tableKey"          → renders a data table
 *   { type:"text", … }  → renders an interstitial text block
 *
 * This lets you freely mix tables and notes/labels without
 * touching any JavaScript — just change the JSON.
 *
 * @param {string} orientation   'Portrait' | 'Landscape'
 * @param {Object} rawData       Full JSON object from server
 */
async function generateReport(orientation, rawData) {

  // ── Validation ────────────────────────────────────────────────
  if (!rawData || !rawData.Success || rawData.Success.length === 0) {
    console.error('generateReport: rawData.Success is missing or empty.');
    return;
  }
  if (!rawData.report_config) {
    console.error('generateReport: rawData.report_config is missing.');
    return;
  }

  const info         = rawData.Success[0];
  const reportConfig = rawData.report_config;
  const dims         = getPageDims(orientation);

  // ── Extract report_config sub-objects with safe defaults ──────
  const sectionsOrder   = reportConfig.sections_order         || [];
  const sectionLabels   = reportConfig.section_labels         || {};
  const colKeyMap       = reportConfig.columns_details_keys   || {};
  const fieldMappings   = reportConfig.field_mappings         || {};  // per-section
  const globalFieldMap  = rawData.field_mapping               || {};  // global fallback
  const totalColumnsMap = reportConfig.total_columns          || {};  // per-section
  const totalLabel      = reportConfig.total_label            || 'Total';

  // ── Step 1: Load logo before creating the document ───────────
  const logoImg = await loadImageAsync(safe(info.LOGO_URL));

  // ── Step 2: Create document ───────────────────────────────────
  const doc = createDoc(orientation);

  // ── Step 3: Draw page 1 header ───────────────────────────────
  const headerEndY = drawPageHeader(doc, info, logoImg, dims, reportConfig);

  // State is a plain mutable object shared by renderTable and renderText.
  // Both functions advance state.y and may increment state.pageNum.
  const state = {
    y:       headerEndY,  // current Y cursor in inches
    pageNum: 1,           // current page number (1-based)
  };

  // ── Step 4: Process sections_order ───────────────────────────
  //
  // Each element is either:
  //   a string  → a table key  (renders a data table)
  //   an object → a text block (renders interstitial text / notes)
  //
  for (const item of sectionsOrder) {

    // ── TEXT BLOCK ──────────────────────────────────────────────
    if (item && typeof item === 'object' && item.type === 'text') {
      renderText(doc, item, dims, state, info, logoImg, reportConfig);
      continue;
    }

    // ── TABLE ───────────────────────────────────────────────────
    if (typeof item === 'string') {
      const tableKey  = item;
      const tableData = rawData[tableKey];
      const colDefKey = colKeyMap[tableKey];
      const colDef    = colDefKey ? rawData[colDefKey] : null;

      // Skip silently if data is absent or empty
      if (!tableData || tableData.length === 0) continue;

      // Warn and skip if column definition is missing
      if (!colDef || colDef.length === 0) {
        console.warn(`generateReport: no column definition for "${tableKey}" — skipped.`);
        continue;
      }

      // Build per-table config
      // field_mapping resolution order:
      //   1. report_config.field_mappings[tableKey]  (per-section, most specific)
      //   2. rawData.field_mapping                   (global fallback)
      const tableConfig = {
        sectionLabel: sectionLabels[tableKey] || '',
        fieldMapping: fieldMappings[tableKey] || globalFieldMap,
        totalColumns: totalColumnsMap[tableKey] || [],
        totalLabel,
      };

      renderTable(doc, tableKey, tableData, colDef,
                  dims, state, info, logoImg, reportConfig, tableConfig);
      continue;
    }

    // Unknown item type — log and skip
    console.warn('generateReport: unrecognised item in sections_order —', item);
  }

  // ── Step 5: Stamp footer on every page ───────────────────────
  // Done LAST so "Page X of Y" reflects the true total page count.
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawPageFooter(doc, info, dims, p, totalPages, reportConfig);
  }

  // ── Step 6: Save the file ────────────────────────────────────
  // File name derived from report_title (safe chars only).
  const titleSlug = safe(reportConfig.report_title)
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40);
  const fileName = `${titleSlug || 'Report'}_${new Date().toISOString().slice(0,10)}.pdf`;
  doc.save(fileName);
  console.log(`✅ PDF saved: ${fileName} (${totalPages} page${totalPages > 1 ? 's' : ''})`);
}


/* ═══════════════════════════════════════════════════════════════════
   SECTION 12 — COMPLETE JSON REFERENCE
   ═══════════════════════════════════════════════════════════════════

{
  // ── Header info — shown in the navy page header band ──────────
  "Success": [{
    "COMPANY_NAME":   "Topgro Feeds Limited",
    "ADDRESS":       "10993 Mungwi Road\nHeavy Industrial Area\nLusaka",
    "REPORT_SUB_TITLE":   "INDO ZAMBIA BANK - ZMW",
    "USERNAME":      "Admin",
    "LOGO_URL":         "",
    "REPORT_FROM_DATE": "2026-01-01T00:00:00Z",
    "REPORT_TO_DATE":   "2026-01-31T00:00:00Z",
    "SYSTEMBALANCE":    564949.07,
    "STATEMENTBALANCE": 564000
  }],

  // ── Report configuration ──────────────────────────────────────
  "report_config": {

    // Header labels
    "report_title":       "Sales Invoice Report",
    "period_from_label":  "Period From",
    "period_to_label":    "To",

    // Footer labels
    "printed_by_label":   "Printed By",
    "page_label":         "Page",
    "of_label":           "of",

    // Shared table labels
    "continued_label":    "Continued",
    "total_label":        "Total",

    // ── hide_col_headers: list section keys that should NOT show
    //    a column header row. Omit this key (or leave as []) to
    //    show headers on all tables — existing behaviour unchanged.
    "hide_col_headers": ["header_table", "created_by_section"],

    // ── sections_order: controls what prints and in which order ──
    //    String  → renders a table  (key must match a data array)
    //    Object  → renders a text block  (type must be "text")
    "sections_order": [
      "invoices",

      {
        "type":       "text",
        "content":    "Note: All amounts are in AED (UAE Dirham).",
        "align":      "left",
        "font_size":  9,
        "bold":       false,
        "gap_before": 0.05,
        "gap_after":  0.10,
        "border":     false
      },

      "payments",

      {
        "type":       "text",
        "content":    "End of Report — Confidential",
        "align":      "center",
        "font_size":  8,
        "bold":       true,
        "color":      [153, 27, 27],
        "gap_before": 0.15,
        "gap_after":  0.05,
        "border":     true
      }
    ],

    // ── Human-readable section title bar labels ───────────────────
    "section_labels": {
      "invoices": "Invoice Transactions",
      "payments": "Payment Transactions"
    },

    // ── Which rawData key holds each section's column definitions ─
    "columns_details_keys": {
      "invoices": "columns_details_invoices",
      "payments": "columns_details_payments"
    },

    // ── Per-section field mapping: display column name → JSON key ─
    //    Use "_serial" for auto-numbered rows.
    //    Falls back to global rawData.field_mapping if not specified.
    "field_mappings": {
      "invoices": {
        "Sr":         "_serial",
        "Invoice No": "VF_INVOICE_NO",
        "Date":       "DF_INVOICE_DATE",
        "Customer":   "VF_CUSTOMER",
        "Amount":     "NF_AMOUNT",
        "VAT":        "NF_VAT_AMOUNT"
      },
      "payments": {
        "Sr":         "_serial",
        "Voucher No": "VF_VOUCHER_NO",
        "Date":       "DF_PAY_DATE",
        "Narration":  "VF_NARRATION",
        "Amount":     "NF_AMOUNT"
      }
    },

    // ── Which columns to SUM in the total row ─────────────────────
    //    Use display column names (must match column header labels).
    //    Empty array or missing key → no total row for that section.
    "total_columns": {
      "invoices": ["Amount", "VAT"],
      "payments": ["Amount"]
    }
  },

  // ── Column definitions ─────────────────────────────────────────
  //    Format per column: "width_in_inches,alignment,type"
  //    TYPE: text | date | number | serial   (omit → defaults to text)
  "columns_details_invoices": [{
    "Sr":         "0.50,center,serial",
    "Invoice No": "1.50,left,text",
    "Date":       "1.20,center,date",
    "Customer":   "2.00,left,text",
    "Amount":     "1.50,right,number",
    "VAT":        "1.07,right,number"
  }],

  "columns_details_payments": [{
    "Sr":         "0.50,center,serial",
    "Voucher No": "1.80,left,text",
    "Date":       "1.20,center,date",
    "Narration":  "3.00,left,text",
    "Amount":     "1.27,right,number"
  }],

  // ── Data arrays ───────────────────────────────────────────────
  "invoices": [
    { "VF_INVOICE_NO":"INV-001","DF_INVOICE_DATE":"2026-01-05T00:00:00Z","VF_CUSTOMER":"ACME Ltd","NF_AMOUNT":10000,"NF_VAT_AMOUNT":500 },
    { "VF_INVOICE_NO":"INV-002","DF_INVOICE_DATE":"2026-01-12T00:00:00Z","VF_CUSTOMER":"Beta Corp","NF_AMOUNT":25000,"NF_VAT_AMOUNT":1250 }
  ],

  "payments": [
    { "VF_VOUCHER_NO":"PAY-001","DF_PAY_DATE":"2026-01-10T00:00:00Z","VF_NARRATION":"Supplier payment — ACME","NF_AMOUNT":8000 },
    { "VF_VOUCHER_NO":"PAY-002","DF_PAY_DATE":"2026-01-20T00:00:00Z","VF_NARRATION":"Supplier payment — Beta","NF_AMOUNT":20000 }
  ],

  // ── Optional global field_mapping (used when field_mappings per ──
  //    section is not specified for a particular section)
  "field_mapping": {}
}

   ═══════════════════════════════════════════════════════════════════ */
