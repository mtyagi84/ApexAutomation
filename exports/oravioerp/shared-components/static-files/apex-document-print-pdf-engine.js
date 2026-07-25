/**
 * ============================================================
 *  APEX PDF ENGINE  v1.1.0
 *  Flexible jsPDF Report Generator for Oracle APEX
 * ============================================================
 *  Author   : RM SOFTNET
 *  Deps     : jsPDF 2.x  +  jsPDF-AutoTable 3.5.13+
 *
 *  HEADER IMAGE SIZE GUIDE (A4 Portrait @ 210mm wide):
 *    Screen (96 dpi) : 794 × 100 px   (banner ~26mm tall)
 *    Print  (150dpi) : 1240 × 154 px
 *    Print  (300dpi) : 2480 × 308 px  ← recommended for crisp print
 *
 *  USAGE (Oracle APEX Dynamic Action – Execute JavaScript):
 *    apex.server.process('GET_PO_JSON', { x01: :P_PO_ID }, {
 *      success: function(data) {
 *        apexPdfEngine.generate(data);           // downloads PDF
 *        // OR:
 *        apexPdfEngine.preview(data, 'iframeId'); // renders in iframe
 *      }
 *    });
 *
 *  NOTE: Load jsPDF and autoTable as Static Application Files
 *  before this file. Add via APEX > Shared Components > Static Files:
 *    jspdf.umd.min.js
 *    jspdf.plugin.autotable.min.js   (v3.5.13 or higher)
 *    apex-pdf-engine.js
 *
 *  CHANGELOG v1.1.0  (only JS changed; JSON/PL-SQL untouched):
 *  ─────────────────────────────────────────────────────────────
 *  FIX #1 – Row heights reduced (ROW constant: 6.5 → 5.2 mm).
 *            Affects deliveryBilling, vendor, references, and
 *            termsAndConditions sections.  poInfo.rowHeight and
 *            totalsRowHeight come from JSON (currently 6.5); to
 *            squeeze further, change those numbers to 5.2 in the
 *            PL/SQL apex_json.write calls – no JS change needed.
 *
 *  FIX #2 – Item table columns now scale proportionally so the
 *            table always fills the full 190 mm usable width.
 *
 *  FIX #3 – Company header (logo + text + address bar) is now
 *            reprinted on every continuation page, both via
 *            ensureSpace() and via autoTable's willDrawPage hook
 *            (requires jspdf-autotable ≥ 3.5.13).
 *            autoTable margin.top is set dynamically to match the
 *            header footprint so table rows start below the header.
 *
 *  FIX #4 – A thin coloured rule is drawn above the page-number
 *            area on every page to separate content from footer.
 *
 *  FIX #5 – Added cellRect() helper: white / near-white fills are
 *            omitted (border-only draw) so the page watermark remains
 *            visible through cell backgrounds.  Coloured fills (green
 *            bars, #e8e8e8 header row) are unaffected.
 * ============================================================
 */

window.apexPdfEngine = (function () {
  'use strict';

  // ─────────────────────────────────────────────────────────────
  //  PAGE CONSTANTS  (A4 Portrait, all in mm)
  // ─────────────────────────────────────────────────────────────
  var PW  = 210;            // page width
  var PH  = 297;            // page height
  var ML  = 10;             // margin left
  var MR  = 10;             // margin right
  var MT  = 10;             // margin top
  var MB  = 18;             // margin bottom
  var UW  = PW - ML - MR;  // usable width = 190 mm

  // FIX #1: Reduced from 6.5 to 5.2 mm — more content fits per page.
  var ROW = 5.2;

  // ─────────────────────────────────────────────────────────────
  //  COLOUR & FONT HELPERS  (unchanged)
  // ─────────────────────────────────────────────────────────────
  function hex2rgb(hex) {
    hex = (hex || '#000000').replace('#', '');
    if (hex.length === 3) { hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2]; }
    return [
      parseInt(hex.substring(0, 2), 16),
      parseInt(hex.substring(2, 4), 16),
      parseInt(hex.substring(4, 6), 16)
    ];
  }
  function setFill(doc, hex) { var c = hex2rgb(hex); doc.setFillColor(c[0],c[1],c[2]); }
  function setDraw(doc, hex) { var c = hex2rgb(hex); doc.setDrawColor(c[0],c[1],c[2]); }
  function setTxt (doc, hex) { var c = hex2rgb(hex); doc.setTextColor(c[0],c[1],c[2]); }

  function fmt(val, decimals) {
    if (val === null || val === undefined || val === '') return '';
    var d = decimals !== undefined ? decimals : 2;
    return Number(val).toLocaleString('en-US', {
      minimumFractionDigits: d, maximumFractionDigits: d
    });
  }

  // ─────────────────────────────────────────────────────────────
  //  FIX #5 – cellRect()
  //  Draws a rectangle, but skips filling when the colour is
  //  white / near-white (all RGB channels > 240).  This lets the
  //  watermark layer remain visible through cell backgrounds.
  //  Coloured fills (green bars, grey header rows) keep their fill.
  // ─────────────────────────────────────────────────────────────
  function cellRect(doc, x, y, w, h, fillHex) {
    var rgb        = hex2rgb(fillHex || '#ffffff');
    var isNearWhite = (rgb[0] > 240 && rgb[1] > 240 && rgb[2] > 240);
    setDraw(doc, '#aaaaaa');
    doc.setLineWidth(0.2);
    if (isNearWhite) {
      doc.rect(x, y, w, h, 'D');    // FIX #5: border only – watermark shows through
    } else {
      setFill(doc, fillHex);
      doc.rect(x, y, w, h, 'FD');   // coloured cells keep their fill
    }
  }

  // ─────────────────────────────────────────────────────────────
  //  STATE OBJECT  (unchanged)
  // ─────────────────────────────────────────────────────────────
  function createState(doc, json) {
    var rpt = json.report || {};
    return {
      doc      : doc,
      json     : json,
      y        : MT,
      page     : 1,
      primary  : rpt.primaryColor   || '#1a7a4a',
      secondary: rpt.secondaryColor || '#333333',
      font     : rpt.font           || 'helvetica',
      fontSize : rpt.fontSize       || 9
    };
  }

  // ─────────────────────────────────────────────────────────────
  //  FIX #3 – _getHeaderH()
  //  Returns the vertical space (mm from page top) consumed by the
  //  company header + address bar.  Used as autoTable margin.top so
  //  table rows on continuation pages start below the reprinted header.
  // ─────────────────────────────────────────────────────────────
  function _getHeaderH(json) {
    var h  = json.header     || {};
    var ab = json.addressBar;
    var hh = MT;
    if (json.header) {
      hh += (h.bannerImageUrl
               ? (h.bannerHeight  || 26)
               : (h.headerHeight  || 26)) + 1;   // +1 gap after header box
    }
    if (ab && ab.text) { hh += (ab.height || 7); }
    return hh + 3;                                // +3 breathing gap
  }

  // ─────────────────────────────────────────────────────────────
  //  PAGE BREAK GUARD  (uses full header on new pages – FIX #3)
  // ─────────────────────────────────────────────────────────────
  function ensureSpace(s, needed) {
    if (s.y + needed > PH - MB) {
      s.doc.addPage();
      s.page++;
      _drawWatermark(s.doc, s.json);
      s.y = MT;
      // FIX #3: draw full company header instead of the old green bar
      _drawContinuationHeader(s);
    }
  }

  // ─────────────────────────────────────────────────────────────
  //  WATERMARK  (unchanged)
  // ─────────────────────────────────────────────────────────────
  function _drawWatermark(doc, json) {
    var wm = json.report && json.report.watermark;
    if (!wm || !wm.url) return;
    var w  = wm.width  || 80;
    var h  = wm.height || 80;
    var op = wm.opacity !== undefined ? wm.opacity : 0.08;
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity: op }));
    try { doc.addImage(wm.url, wm.format || 'PNG', (PW-w)/2, (PH-h)/2, w, h); }
    catch (e) { /* skip if image unavailable */ }
    doc.restoreGraphicsState();
  }

  // ─────────────────────────────────────────────────────────────
  //  FIX #3 – _drawContinuationHeader()
  //  Replaced the old compact green title bar with a full redraw
  //  of the company header + address bar on every continuation page.
  //  This function is called by ensureSpace(); the autoTable variant
  //  uses a temporary state inside willDrawPage (see drawItemsTable).
  // ─────────────────────────────────────────────────────────────
  function _drawContinuationHeader(s) {
    drawHeader(s);      // updates s.y
    drawAddressBar(s);  // updates s.y
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: HEADER  (company logo + name + details)  [unchanged]
  // ─────────────────────────────────────────────────────────────
  function drawHeader(s) {
    var h = s.json.header;
    if (!h) return;
    var doc = s.doc;
    var y   = s.y;

    if (h.bannerImageUrl) {
      var bh = h.bannerHeight || 26;
      try { doc.addImage(h.bannerImageUrl, h.bannerFormat || 'PNG', ML, y, UW, bh); } catch (e) {}
      s.y = y + bh + 1;
      return;
    }

    var boxH = h.headerHeight || 26;
    setDraw(doc, '#aaaaaa');
    doc.setLineWidth(0.3);
    doc.rect(ML, y, UW, boxH);   // no fill – FIX #5 side-effect: header box transparent

    if (h.logoUrl) {
      try { doc.addImage(h.logoUrl, h.logoFormat || 'PNG', ML+2, y+3, h.logoWidth||40, h.logoHeight||18); }
      catch (e) {}
    }

    var tx = ML + (h.logoUrl ? ((h.logoWidth || 40) + 5) : 3);

    setTxt(doc, h.companyNameColor || '#000080');
    doc.setFont(h.font || 'helvetica', 'bold');
    doc.setFontSize(h.companyNameSize || 15);
    doc.text(h.companyName || '', tx, y + 9);

    if (h.companyTagline) {
      setTxt(doc, h.taglineColor || '#555555');
      doc.setFont(h.font || 'helvetica', 'bold');
      doc.setFontSize(h.taglineSize || 7);
      doc.text(h.companyTagline, tx, y + 14);
    }

    if (h.companyAddress) {
      setTxt(doc, h.addressColor || '#333333');
      doc.setFont(h.font || 'helvetica', 'normal');
      doc.setFontSize(h.addressSize || 8.5);
      var addrLines = doc.splitTextToSize(h.companyAddress, UW - tx - 15);
      doc.text(addrLines, tx, y + 13);
    }

    if (h.topRightImageUrl) {
      try {
        doc.addImage(h.topRightImageUrl, h.topRightFormat||'PNG',
          PW - MR - (h.topRightWidth||12), y + 1,
          h.topRightWidth||12, h.topRightHeight||12);
      } catch (e) {}
    }

    s.y = y + boxH + 1;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: ADDRESS BAR  (unchanged)
  // ─────────────────────────────────────────────────────────────
  function drawAddressBar(s) {
    var cfg = s.json.addressBar;
    if (!cfg || !cfg.text) return;
    var doc = s.doc;
    var bh  = cfg.height || 7;
    setFill(doc, cfg.bgColor || s.primary);
    setDraw(doc, cfg.bgColor || s.primary);
    doc.rect(ML, s.y, UW, bh, 'F');
    setTxt(doc, cfg.textColor || '#ffffff');
    doc.setFont(cfg.font || 'helvetica', cfg.bold !== false ? 'bold' : 'normal');
    doc.setFontSize(cfg.fontSize || 9);
    doc.text(cfg.text, PW / 2, s.y + (bh * 0.7), { align: 'center' });
    s.y += bh;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: DOCUMENT TITLE
  // ─────────────────────────────────────────────────────────────
  function drawTitle(s) {
    var rpt = s.json.report;
    var cfg = s.json.title || {};
    if (!rpt || !rpt.title) return;
    var doc = s.doc;
    setTxt(doc, cfg.color || '#000000');
    doc.setFont(cfg.font || 'helvetica', cfg.bold !== false ? 'bold' : 'normal');
    doc.setFontSize(cfg.fontSize || 13);
    doc.text(rpt.title, PW / 2, s.y + 7, { align: 'center' });
    s.y += 8;   // FIX #1: reduced from 10 to 8
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: PO INFO GRID
  // ─────────────────────────────────────────────────────────────
  function drawPoInfo(s) {
    var info = s.json.poInfo;
    if (!info) return;
    var doc  = s.doc;
    var y    = s.y;
    var rh   = info.rowHeight || ROW;   // FIX #1: fallback is now 5.2
    var half = UW / 2;
    var lw   = 35;
    var vw   = half - lw;

    setDraw(doc, '#aaaaaa');
    doc.setLineWidth(0.2);

    var LEFT = [
      { label: 'PO NO:',       value: info.poNo      || '' },
      { label: '',             value: ''                    },
      { label: 'PI NO/Dated',  value: info.piNoDated  || '' },
      { label: '',             value: ''                    },
      { label: '',             value: ''                    }
    ];
    /*
    var RIGHT = [
      { label: 'PO Date',        value: info.poDate       || '' },
      { label: 'TPIN NO',       value: info.tpinNo      || '' },
      { label: 'Division',       value: info.division     || '' },
      { label: 'PI Prepared By', value: info.piPreparedBy || '' },
      { label: 'PI Approved By', value: info.piApprovedBy || '' }
    ];*/

    var RIGHT = [
  { label: 'PO Date',        value: info.poDate       || '' },

  ...(info.tpinNo != null && info.tpinNo !== ''
      ? [{ label: 'TPIN NO', value: info.tpinNo }]
      : []),

  { label: 'Division',       value: info.division     || '' },
  { label: 'PI Prepared By', value: info.piPreparedBy || '' },
  { label: 'PI Approved By', value: info.piApprovedBy || '' }
];

    if (info.leftRows)  LEFT  = info.leftRows;
    if (info.rightRows) RIGHT = info.rightRows;

    var rows = Math.max(LEFT.length, RIGHT.length);

    function drawCell(x, cy, label, value, cellLW, cellVW) {
      cellRect(doc, x,          cy, cellLW, rh, '#f5f5f5');  // FIX #5
      setTxt(doc, '#444444');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      if (label) doc.text(label, x + 1.5, cy + rh * 0.7);

      cellRect(doc, x + cellLW, cy, cellVW, rh, '#ffffff');  // FIX #5
      setTxt(doc, '#000000');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      var vtxt = doc.splitTextToSize(String(value || ''), cellVW - 3);
      if (vtxt.length) doc.text(vtxt, x + cellLW + 2, cy + rh * 0.7);
    }

    for (var i = 0; i < rows; i++) {
      var cy = y + i * rh;
      var lr = LEFT[i]  || { label: '', value: '' };
      var rr = RIGHT[i] || { label: '', value: '' };
      drawCell(ML,        cy, lr.label, lr.value, lw, vw);
      drawCell(ML + half, cy, rr.label, rr.value, lw, vw);
    }

    s.y = y + rows * rh + 2;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: DELIVERY & BILLING
  // ─────────────────────────────────────────────────────────────
  function drawDeliveryBilling(s) {
    var sec = s.json.deliveryBilling;
    if (!sec) return;
    var doc  = s.doc;
    var half = UW / 2;
    var rh   = ROW;   // FIX #1: 5.2 mm
    var lw   = 32;

    setDraw(doc, '#aaaaaa');
    doc.setLineWidth(0.2);

    // Header row: #e8e8e8 = rgb(232,232,232) ≤ 240 → keeps fill (not near-white)
    setFill(doc, '#e8e8e8');
    doc.rect(ML, s.y, half, rh, 'FD');
    doc.rect(ML + half, s.y, half, rh, 'FD');
    setTxt(doc, '#000000');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Delivery Address', ML + 2,        s.y + rh * 0.7);
    doc.text('Billing Address',  ML + half + 2, s.y + rh * 0.7);
    s.y += rh;

    var del = sec.delivery || {};
    var bil = sec.billing  || {};

    var delAddrLines = doc.splitTextToSize(del.address || '', half - lw - 3);
    var bilAddrLines = doc.splitTextToSize(bil.address || '', half - lw - 3);
    var addrH = Math.max(delAddrLines.length, bilAddrLines.length) * 4 + 3;
    if (addrH < rh) addrH = rh;

    // FIX #5: white cells → border only
    cellRect(doc, ML,        s.y, half, addrH, '#ffffff');
    cellRect(doc, ML + half, s.y, half, addrH, '#ffffff');
    doc.setFont('helvetica', 'bold');   doc.setFontSize(8); setTxt(doc, '#444444');
    doc.text('Address:', ML + 1.5,        s.y + 4);
    doc.text('Address:', ML + half + 1.5, s.y + 4);
    doc.setFont('helvetica', 'normal'); setTxt(doc, '#000000');
    if (delAddrLines.length) doc.text(delAddrLines, ML        + lw, s.y + 4);
    if (bilAddrLines.length) doc.text(bilAddrLines, ML + half + lw, s.y + 4);
    s.y += addrH;

    var subRows = [
      { label: 'Contact Name:', dVal: del.contactName || '', bVal: bil.contactName || '' },
      { label: 'Contact No:',   dVal: del.contactNo   || '', bVal: bil.contactNo   || '' }
      //,{ label: 'GST No:',       dVal: del.gstNo       || '', bVal: bil.gstNo       || '' }
    ];
    subRows.forEach(function (r) {
      // FIX #5: white cells → border only
      cellRect(doc, ML,        s.y, half, rh, '#ffffff');
      cellRect(doc, ML + half, s.y, half, rh, '#ffffff');
      doc.setFont('helvetica', 'bold');   doc.setFontSize(8); setTxt(doc, '#444444');
      doc.text(r.label, ML + 1.5,        s.y + rh * 0.7);
      doc.text(r.label, ML + half + 1.5, s.y + rh * 0.7);
      doc.setFont('helvetica', 'normal'); setTxt(doc, '#000000');
      doc.text(r.dVal, ML        + lw, s.y + rh * 0.7);
      doc.text(r.bVal, ML + half + lw, s.y + rh * 0.7);
      s.y += rh;
    });
    s.y += 2;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: VENDOR / "TO" BLOCK
  // ─────────────────────────────────────────────────────────────
  function drawVendor(s) {
    var v = s.json.vendor;
    if (!v) return;
    var doc = s.doc;
    // Read rowHeight from JSON (vendor.rowHeight); fall back to ROW constant.
    // NOTE: cellH uses rh * lineCount so rh directly controls single-line row height.
    var rh  = v.rowHeight || ROW;
    var lw  = 45;

    setDraw(doc, '#aaaaaa');
    doc.setLineWidth(0.2);
    /*
    var fields = v.fields || [
      { label: 'To:',                   value: v.name          || '' },
      { label: 'Address:',              value: v.address       || '' },
      { label: 'Contact Person Name:',  value: v.contactPerson || '' },
      { label: 'Mobile No:',            value: v.mobile        || '' },
      { label: 'GST No:',               value: v.gstNo         || '' },
      { label: 'Email Address:',        value: v.email         || '' }
    ];
    */
    var fields = v.fields || [
  { label: 'To:',                   value: v.name          || '' },
  { label: 'Address:',              value: v.address       || '' },
  { label: 'Contact Person Name:',  value: v.contactPerson || '' },
  { label: 'Mobile No:',            value: v.mobile        || '' },

  ...(v.gstNo != null && v.gstNo !== ''
      ? [{ label: 'GST No:', value: v.gstNo }]
      : []),

  { label: 'Email Address:',        value: v.email         || '' }
  
];

    fields.forEach(function (f) {
      if (!f.value && v.hideEmpty) return;
      var valLines = doc.splitTextToSize(String(f.value || ''), UW - lw - 3);
      // FIX: use rh as the base unit per line so reducing rh actually shrinks the cell.
      // Old formula (4.5 * lines + 2) always produced 6.5 mm minimum regardless of rh.
      var cellH    = Math.max(valLines.length * rh, rh);

      ensureSpace(s, cellH);
      cellRect(doc, ML, s.y, UW, cellH, '#ffffff');   // FIX #5

      doc.setFont('helvetica', 'bold');   doc.setFontSize(8.5); setTxt(doc, '#444444');
      doc.text(f.label, ML + 2, s.y + 4.5);

      doc.setFont('helvetica', 'normal'); setTxt(doc, '#000000');
      if (valLines.length) doc.text(valLines, ML + lw, s.y + 4.5);

      s.y += cellH;
    });
    s.y += 2;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: REFERENCES
  // ─────────────────────────────────────────────────────────────
  function drawReferences(s) {
    
   
    var ref = s.json.references;
    if (!ref) return;
    var doc = s.doc;
    // Read rowHeight from JSON (references.rowHeight); fall back to ROW constant.
    var rh  = ref.rowHeight || ROW;
    var lw  = 35;

    setDraw(doc, '#aaaaaa');
    doc.setLineWidth(0.2);

    var fields = ref.fields || [
      { label: 'Subject:',      value: ref.subject      || '' },
      { label: 'Ref No:',       value: ref.refNo        || '' },
      { label: 'negotiatedBy.', value: ref.negotiatedBy || '' }
      //, { label: 'Approved By',   value: ref.approvedBy   || '' }
    ];

    fields.forEach(function (f) {
      if (!f.value && ref.hideEmpty) return;
      var valLines = doc.splitTextToSize(String(f.value || ''), UW - lw - 3);
      // FIX: same formula fix as vendor — rh-based so JSON value is respected.
      var cellH    = Math.max(valLines.length * rh, rh);

      ensureSpace(s, cellH);
      cellRect(doc, ML, s.y, UW, cellH, '#ffffff');   // FIX #5

      doc.setFont('helvetica', 'bold');   doc.setFontSize(8.5); setTxt(doc, '#444444');
      doc.text(f.label, ML + 2, s.y + 4.5);

      doc.setFont('helvetica', 'normal'); setTxt(doc, '#000000');
      if (valLines.length) doc.text(valLines, ML + lw, s.y + 4.5);

      s.y += cellH;
    });

    if (ref.bodyText) {
      var lines = doc.splitTextToSize(ref.bodyText, UW - 4);
      var paraH = lines.length * 4.5 + 4;
      ensureSpace(s, paraH);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      setTxt(doc, '#000000');
      doc.text(lines, ML + 2, s.y + 4.5);
      s.y += paraH;
    }

    s.y += 1;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: ITEMS TABLE
  // ─────────────────────────────────────────────────────────────
  function drawItemsTable(s) {
    var items = s.json.items;
    var cols  = s.json.columns;
    if (!items || !cols || items.length === 0) return;
    var doc = s.doc;

    var head = [cols.map(function (c) { return c.header; })];

    var body = items.map(function (row) {
      return cols.map(function (c) {
        var val = row[c.field];
        if (val === undefined || val === null) return '';
        if (typeof val === 'number' && c.format === 'number') return fmt(val, c.decimals);
        return String(val);
      });
    });

    // FIX #2 – Scale each column width proportionally so the table
    // always fills UW (190 mm) exactly, whatever widths JSON defines.
    var totalDefinedW = cols.reduce(function (sum, c) {
      return sum + (typeof c.width === 'number' ? c.width : 20);
    }, 0);
    var scale = (totalDefinedW > 0) ? (UW / totalDefinedW) : 1;

    var colStyles = {};
    cols.forEach(function (c, i) {
      colStyles[i] = {
        cellWidth: typeof c.width === 'number'
                     ? Math.round(c.width * scale * 10) / 10   // FIX #2: scaled
                     : 'auto',
        halign   : c.align    || 'left',
        fontSize : c.fontSize || s.fontSize || 8,
        fontStyle: c.bold ? 'bold' : 'normal'
      };
    });

    var pc = hex2rgb(s.primary);

    // FIX #3: margin.top = header footprint so rows on page 2+ start
    // below the reprinted company header.
    var hdrH = _getHeaderH(s.json);

    doc.autoTable({
      head      : head,
      body      : body,
      startY    : s.y,
      margin    : { top: hdrH, left: ML, right: MR, bottom: MB },  // FIX #2 + FIX #3
      tableWidth: UW,   // FIX #2: always full usable width
      styles    : {
        font       : s.font     || 'helvetica',
        fontSize   : s.fontSize || 8,
        cellPadding: 1.5,
        lineColor  : [180, 180, 180],
        lineWidth  : 0.2,
        valign     : 'middle',
        overflow   : 'linebreak',
        fillColor  : false        // FIX #5: transparent rows so watermark shows through
      },
      headStyles: {
        fillColor: pc,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign   : 'center',
        fontSize : s.fontSize || 8
      },
      // FIX #5: alternate rows use a very light tint (not pure white)
      alternateRowStyles: { fillColor: [245, 245, 245] },
      columnStyles: colStyles,

      // FIX #3: willDrawPage fires BEFORE table content is rendered on
      // each new page.  We draw the watermark + full company header here
      // so they appear behind the table rows on continuation pages.
      // Requires jspdf-autotable ≥ 3.5.13.
      willDrawPage: function (data) {
        if (data.pageNumber > 1) {
          _drawWatermark(doc, s.json);
          // Use a fresh temporary state so s.y is not modified
          var tmp = {
            doc: doc, json: s.json, y: MT, page: s.page,
            primary: s.primary, secondary: s.secondary,
            font: s.font, fontSize: s.fontSize
          };
          drawHeader(tmp);
          drawAddressBar(tmp);
          // tmp.y now equals hdrH; autoTable places rows below via margin.top
        }
      },

      // Keep s.page in sync for ensureSpace calls after the table
      didDrawPage: function (data) {
        if (data.pageNumber > s.page) { s.page = data.pageNumber; }
      }
    });

    s.y = doc.lastAutoTable.finalY + 2;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: TOTALS
  // ─────────────────────────────────────────────────────────────
  function drawTotals(s) {
    var totals = s.json.totals;
    if (!totals || totals.length === 0) return;
    var doc   = s.doc;
    var rh    = s.json.totalsRowHeight || ROW;   // FIX #1: fallback 5.2
    var tblLW = s.json.totalsLabelWidth || 40;
    var tblVW = s.json.totalsValueWidth || 28;
    var tblX  = ML + UW - tblLW - tblVW;
    var aiwX  = ML;
    var aiwW  = tblX - aiwX;

    setDraw(doc, '#aaaaaa');
    doc.setLineWidth(0.2);

    totals.forEach(function (t, idx) {
      ensureSpace(s, rh);
      var isLast = (idx === totals.length - 1);

      if (t.bold || t.highlight) {
        setFill(doc, t.bgColor || s.primary);
        doc.rect(tblX, s.y, tblLW + tblVW, rh, 'FD');
        setTxt(doc, t.textColor || '#ffffff');
      } else {
        // FIX #5: label (#f5f5f5) and value (#ffffff) cells via cellRect
        cellRect(doc, tblX,          s.y, tblLW, rh, '#f5f5f5');
        cellRect(doc, tblX + tblLW,  s.y, tblVW, rh, '#ffffff');
        setTxt(doc, '#333333');
      }
      doc.setFont('helvetica', t.bold ? 'bold' : 'normal');
      doc.setFontSize(8.5);
      doc.text(t.label || '', tblX + 2, s.y + rh * 0.7);
      doc.text(fmt(t.value, t.decimals), tblX + tblLW + tblVW - 1.5, s.y + rh * 0.7, { align: 'right' });

      if (isLast && s.json.amountInWords) {
        cellRect(doc, aiwX, s.y, aiwW, rh, '#ffffff');  // FIX #5
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        setTxt(doc, '#333333');
        var aiwTxt = doc.splitTextToSize(
          (s.json.amountInWordsLabel || 'RUPEES: ') + s.json.amountInWords, aiwW - 3);
        doc.text(aiwTxt, aiwX + 2, s.y + rh * 0.7);
      }

      s.y += rh;
    });
    s.y += 2;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: TERMS & CONDITIONS
  //  Total height is pre-calculated.  If the full section does
  //  not fit on the current page it is pushed to a new page so
  //  it never splits halfway -- looks more professional.
  // ─────────────────────────────────────────────────────────────
  function drawTerms(s) {
    var terms = s.json.termsAndConditions;
    if (!terms) return;
    var doc = s.doc;
    var rh  = terms.rowHeight || ROW;
    var lw  = terms.labelWidth || 42;

    // Pre-calculate total height: header bar (7mm) + gap (1mm) + all item rows + bottom gap (3mm)
    var totalH = 8 + 3;
    (terms.items || []).forEach(function (item) {
      if (!item.label && !item.value) return;
      var valLines = doc.splitTextToSize(String(item.value || ''), UW - lw - 3);
      totalH += Math.max(valLines.length * rh, rh);
    });

    // If the whole section does not fit on the remaining page, push to a new page
    if (s.y + totalH > PH - MB) {
      s.doc.addPage();
      s.page++;
      _drawWatermark(s.doc, s.json);
      s.y = MT;
      _drawContinuationHeader(s);   // reprint company header on the new page
    }

    // Green header bar (not near-white → keeps fill)
    setFill(doc, terms.headerBgColor || s.primary);
    doc.rect(ML, s.y, UW, 7, 'F');
    setTxt(doc, terms.headerTextColor || '#ffffff');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(terms.title || 'General Terms & Conditions:', ML + 3, s.y + 5);
    s.y += 8;

    setDraw(doc, '#cccccc');
    doc.setLineWidth(0.2);

    (terms.items || []).forEach(function (item) {
      if (!item.label && !item.value) return;
      var valLines = doc.splitTextToSize(String(item.value || ''), UW - lw - 3);
      // FIX: rh-based formula so terms.rowHeight from JSON is fully respected.
      var cellH    = Math.max(valLines.length * rh, rh);

      ensureSpace(s, cellH);
      // FIX #5: #fafafa and #ffffff → border only (near-white)
      cellRect(doc, ML,      s.y, lw,      cellH, '#fafafa');
      cellRect(doc, ML + lw, s.y, UW - lw, cellH, '#ffffff');

      doc.setFont('helvetica', 'bold');   doc.setFontSize(8.5); setTxt(doc, '#444444');
      doc.text(item.label || '', ML + 2, s.y + 4.5);

      doc.setFont('helvetica', 'normal'); setTxt(doc, '#000000');
      if (valLines.length) doc.text(valLines, ML + lw + 2, s.y + 4.5);

      s.y += cellH;
    });
    s.y += 3;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: FOOTER  (unchanged)
  // ─────────────────────────────────────────────────────────────
  function drawFooter(s) {
    var footer = s.json.footer;
    if (!footer) return;
    var doc  = s.doc;
    var half = UW / 2;
    var fh   = footer.height || 42;

    ensureSpace(s, fh);
    var y0 = s.y;

    var fl = footer.left;
    if (fl) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); setTxt(doc, '#333333');
      doc.text(fl.label || "Your's Faithfully", ML + 2, y0 + 5);

      if (fl.stampUrl) {
        try { doc.addImage(fl.stampUrl, fl.stampFormat||'PNG', ML+3, y0+8, fl.stampWidth||28, fl.stampHeight||25); }
        catch (e) {}
      }

      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); setTxt(doc, '#000000');
      doc.text(fl.signatoryLabel || 'Authorised Signatory', ML + 2, y0 + fh - 2);
    }

    var fr = footer.right;
    if (fr) {
      var rx = ML + half;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); setTxt(doc, '#333333');
      doc.text(fr.label || 'Approved By', rx + 2, y0 + 5);

      if (fr.signatureUrl) {
        try { doc.addImage(fr.signatureUrl, fr.signatureFormat||'PNG', rx+3, y0+8, fr.signatureWidth||40, fr.signatureHeight||20); }
        catch (e) {}
      } else {
        setDraw(doc, '#cccccc'); doc.setLineWidth(0.3);
        doc.line(rx + 3, y0 + 28, rx + half - 6, y0 + 28);
        doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); setTxt(doc, '#888888');
        doc.text(fr.signatureLabel || 'Digital Signature', rx + 4, y0 + 31);
      }

      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); setTxt(doc, '#000000');
      doc.text(fr.signatoryName || '', rx + 2, y0 + fh - 2);
    }

    s.y = y0 + fh;
  }

  // ─────────────────────────────────────────────────────────────
  //  SECTION: CUSTOM FREE-TEXT BLOCKS  (unchanged)
  // ─────────────────────────────────────────────────────────────
  function drawCustomBlocks(s) {
    var blocks = s.json.customBlocks;
    if (!blocks || !blocks.length) return;
    var doc = s.doc;
    blocks.forEach(function (blk) {
      if (!blk || !blk.text) return;
      var lines  = doc.splitTextToSize(blk.text, UW - 4);
      var blockH = lines.length * 4.5 + 5;
      ensureSpace(s, blockH);
      if (blk.bgColor) { setFill(doc, blk.bgColor); doc.rect(ML, s.y, UW, blockH, 'F'); }
      setTxt(doc, blk.color || '#000000');
      doc.setFont(blk.font || 'helvetica', blk.bold ? 'bold' : 'normal');
      doc.setFontSize(blk.fontSize || 8.5);
      doc.text(lines, ML + 2, s.y + 4.5);
      s.y += blockH + 1;
    });
  }

  function getFormattedDateTime() {
    const now = new Date();

    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const rrrr = now.getFullYear();

    const hh24 = String(now.getHours()).padStart(2, '0');
    const mi = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');

    return `${dd}-${mm}-${rrrr} ${hh24}:${mi}:${ss}`;
}

  // ─────────────────────────────────────────────────────────────
  //  PAGE NUMBERS  +  FIX #4: decorative separator line
  // ─────────────────────────────────────────────────────────────
  function addPageNumbers(doc, json, totalPages) {
    if (!json.report || json.report.pageNumbers === false) return;
    var pfmt    = json.report.pageNumberFormat || 'Page {n} of {t}';
    // FIX #4: extract primary colour to use for the separator line
    var primary = (json.report && json.report.primaryColor) || '#1a7a4a';
    var pc      = hex2rgb(primary);

    for (var i = 1; i <= totalPages; i++) {
      doc.setPage(i);

      // FIX #4: thin coloured rule across the full page width, 13 mm from
      // the bottom — visually separates content from the page-number footer.
      doc.setDrawColor(pc[0], pc[1], pc[2]);
      doc.setLineWidth(0.5);
      doc.line(ML, PH - 13, PW - MR, PH - 13);

      // Page number text (unchanged)
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(150, 150, 150);
      var label = pfmt.replace('{n}', i).replace('{t}', totalPages);
      doc.text(label, PW - MR, PH - 8, { align: 'right' });
      doc.text('Printed on '+getFormattedDateTime(), ML, PH - 8, { align: 'left' });
    }
  }

  // ─────────────────────────────────────────────────────────────
  //  CORE GENERATOR  (unchanged)
  // ─────────────────────────────────────────────────────────────
  function generate(json) {
    if (typeof json === 'string') {
      try { json = JSON.parse(json); } catch(e) { throw new Error('apexPdfEngine: invalid JSON'); }
    }
    var JSPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!JSPDF) throw new Error('apexPdfEngine: jsPDF not loaded');

    var doc = new JSPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

    // Page 1: watermark is drawn first so it sits behind all content
    _drawWatermark(doc, json);

    var s = createState(doc, json);

    drawHeader(s);
    drawAddressBar(s);
    drawTitle(s);
    drawPoInfo(s);
    drawDeliveryBilling(s);
    drawVendor(s);
    drawReferences(s);
    drawCustomBlocks(s);
    drawItemsTable(s);
    drawTotals(s);
    drawTerms(s);
    drawFooter(s);

    addPageNumbers(doc, json, doc.getNumberOfPages());

    return doc;
  }

  // ─────────────────────────────────────────────────────────────
  //  PUBLIC API  (unchanged)
  // ─────────────────────────────────────────────────────────────
  return {
    /** Download the PDF. */
    generate: function (json, filename) {
      var doc  = generate(json);
      var name = filename || (json && json.report && json.report.filename) || 'document.pdf';
      doc.save(name);
    },
    /** Render PDF into an <iframe>. */
    preview: function (json, elementId) {
      var doc  = generate(json);
      var blob = doc.output('blob');
      var url  = URL.createObjectURL(blob);
      if (elementId) { var el = document.getElementById(elementId); if (el) el.src = url; }
      return url;
    },
    /** Return base64 data URI for server-side save. */
    toBase64: function (json) {
      return generate(json).output('datauristring');
    }
  };

})();