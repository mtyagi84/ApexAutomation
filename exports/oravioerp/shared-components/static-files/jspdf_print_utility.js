/*
=========================================================
ADVANCED PDF REPORT ENGINE V3  (fixed)
=========================================================
FIXES vs previous version
  FIX-1  \n in text cells now renders as a real line break.
          normText() converts both:
            • literal \n (backslash-n two chars) from old concatenation
            • actual newline chr(10) from apex_json output
          so the engine works with either PL/SQL approach.

  FIX-2  spacingAfter: 0 now really means zero gap.
          Changed  (section.spacingAfter || 0.1)
          to       (section.spacingAfter ?? 0.1)
          because 0 is falsy in JS, so || was silently replacing
          it with the 0.1 default.
=========================================================
*/

async function generatePdfReportV3(reportJson) {

    const { jsPDF } = window.jspdf;

    const doc = new jsPDF({
        orientation: reportJson.page?.orientation || 'portrait',
        unit: reportJson.page?.unit || 'in',
        format: reportJson.page?.size || 'a4'
    });

    /*
    =========================================================
    PAGE CONFIG
    =========================================================
    */

    const pageWidth  = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const margin = reportJson.page?.margin || {
        top: 0.5, bottom: 0.5, left: 0.5, right: 0.5
    };

    let currentPage = 1;

    /*
    =========================================================
    UTILITIES
    =========================================================
    */

    function hexToRgb(hex) {
        if (!hex) return { r: 0, g: 0, b: 0 };
        hex = hex.replace('#', '');
        if (hex.length === 3) hex = hex.split('').map(x => x + x).join('');
        const bigint = parseInt(hex, 16);
        return {
            r: (bigint >> 16) & 255,
            g: (bigint >> 8)  & 255,
            b:  bigint        & 255
        };
    }

    function applyFont(font = {}) {
        doc.setFont(font.family || 'helvetica', font.style || 'normal');
        doc.setFontSize(font.size || 10);
        const c = hexToRgb(font.color || '#000000');
        doc.setTextColor(c.r, c.g, c.b);
    }

    function getPadding(cell) {
        return {
            top:    cell.padding?.top    ?? 0.03,
            bottom: cell.padding?.bottom ?? 0.03,
            left:   cell.padding?.left   ?? 0.03,
            right:  cell.padding?.right  ?? 0.03
        };
    }

    function getLineHeight(fontSize) {
        return (fontSize / 72) * 1.25;
    }

    /*
    =========================================================
    FIX-1 : TEXT NORMALISER
    Converts the literal two-character sequence \n (backslash + n)
    to a real newline so line-break handling is consistent whether
    the JSON came from apex_json (real \n escape) or from the old
    manual-concatenation approach (\\n literal).
    =========================================================
    *
    function normText(t) {
        return (t || '').split('\\n').join('\n');
    }*/
   function normText(t) {
    return String(t ?? '').split('\\n').join('\n');
}
    /*
    =========================================================
    IMAGE LOADER
    =========================================================
    */

    async function loadImageAsBase64(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = function () {
                const canvas = document.createElement('canvas');
                canvas.width  = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);
                resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = reject;
            img.src = url;
        });
    }

    /*
    =========================================================
    CALCULATE ROW HEIGHT
    FIX-1 applied: use normText + split('\n') so multi-line
    cells are measured correctly even for non-wrap cells.
    =========================================================
    */

    function calculateRowHeight(row) {

        let maxHeight = row.height || 0.3;

        for (const cell of row.cells) {

            const pad = getPadding(cell);

            if (cell.type === 'text') {

                applyFont(cell.font);

                const fontSize      = cell.font?.size || 10;
                const lineHeight    = getLineHeight(fontSize);
                const availableWidth = cell.width - pad.left - pad.right;

                // FIX-1: normalise then split properly
                const text = normText(cell.text);
                console.log(
    'cell.text=', cell.text,
    'typeof cell.text=', typeof cell.text,
    'text=', text,
    'typeof text=', typeof text
);
                const lines = cell.wrap
                    ? doc.splitTextToSize(text, availableWidth)  // handles \n + width wrapping
                    : text.split('\n');                           // honour \n even without wrap

                const requiredHeight =
                    (lines.length * lineHeight) + pad.top + pad.bottom + 0.03;

                maxHeight = Math.max(maxHeight, requiredHeight);
            }

            if (cell.type === 'image') {
                const imgHeight = cell.image?.height || row.height || 0.5;
                maxHeight = Math.max(maxHeight, imgHeight);
            }
        }

        return maxHeight;
    }

    /*
    =========================================================
    DRAW CELL BORDERS
    =========================================================
    */

    function drawBorders(x, y, w, h, border) {
        if (!border) return;
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.01);
        if (border.top)    doc.line(x,     y,     x + w, y);
        if (border.right)  doc.line(x + w, y,     x + w, y + h);
        if (border.bottom) doc.line(x,     y + h, x + w, y + h);
        if (border.left)   doc.line(x,     y,     x,     y + h);
    }

    /*
    =========================================================
    RENDER SINGLE ROW
    FIX-1 applied: normText + split('\n') before rendering.
    =========================================================
    */

    async function renderRow(row, startX, startY, rowHeight) {

        let x = startX;

        for (const cell of row.cells) {

            const w = cell.width;
            const h = rowHeight;

            /* Background */
            if (cell.backgroundColor) {
                const bg = hexToRgb(cell.backgroundColor);
                doc.setFillColor(bg.r, bg.g, bg.b);
                doc.rect(x, startY, w, h, 'F');
            }

            /* Borders */
            drawBorders(x, startY, w, h, cell.border);

            /* Text */
            if (cell.type === 'text') {

                applyFont(cell.font);

                const pad            = getPadding(cell);
                const availableWidth = w - pad.left - pad.right;

                // FIX-1: normalise then split properly
                const text  = normText(cell.text);
                const lines = cell.wrap
                    ? doc.splitTextToSize(text, availableWidth)
                    : text.split('\n');

                const lineHeight = getLineHeight(cell.font?.size || 10);

                /* Vertical alignment */
                let textY = startY + pad.top + lineHeight;

                if (cell.valign === 'middle') {
                    const totalHeight = lines.length * lineHeight;
                    textY = startY + ((h - totalHeight) / 2) + lineHeight * 0.8;
                }

                if (cell.valign === 'bottom') {
                    const totalHeight = lines.length * lineHeight;
                    textY = startY + h - totalHeight - pad.bottom + lineHeight * 0.7;
                }

                /* Draw each line */
                for (const line of lines) {

                    let textX = x + pad.left;
                    if (cell.align === 'center') textX = x + (w / 2);
                    if (cell.align === 'right')  textX = x + w - pad.right;

                    doc.text(line, textX, textY, { align: cell.align || 'left' });

                    textY += lineHeight;
                }
            }

            /* Image */
            if (cell.type === 'image' && cell.image?.url) {
                try {
                    const imgData = await loadImageAsBase64(cell.image.url);
                    const pad     = getPadding(cell);
                    doc.addImage(
                        imgData, 'PNG',
                        x + pad.left,
                        startY + pad.top,
                        w - pad.left - pad.right,
                        h - pad.top  - pad.bottom
                    );
                } catch (e) {
                    console.error('Image error', e);
                }
            }

            x += w;
        }
    }

    /*
    =========================================================
    WATERMARK
    =========================================================
    */

    async function renderWatermark() {

        const wm = reportJson.watermark;
        if (!wm || !wm.enabled) return;

        if (wm.type === 'text') {
            doc.saveGraphicsState();
            const c = hexToRgb(wm.color || '#cccccc');
            doc.setTextColor(c.r, c.g, c.b);
            doc.setFont(wm.fontFamily || 'helvetica', wm.fontStyle || 'bold');
            doc.setFontSize(wm.fontSize || 40);
            doc.text(wm.text || '', pageWidth / 2, pageHeight / 2, {
                align: 'center', angle: wm.angle || 45
            });
            doc.restoreGraphicsState();
        }

        if (wm.type === 'image' && wm.image?.url) {
            try {
                const imgData = await loadImageAsBase64(wm.image.url);
                const width   = wm.image.width  || 4;
                const height  = wm.image.height || 4;
                const x       = (pageWidth  - width)  / 2;
                const y       = (pageHeight - height) / 2;
                doc.addImage(imgData, 'PNG', x, y, width, height);
            } catch (e) {
                console.error('Watermark image error', e);
            }
        }
    }

    /*
    =========================================================
    HEADER
    =========================================================
    */

    async function renderHeader() {
        let y = margin.top;
        for (const row of (reportJson.headerRows || [])) {
            const h = calculateRowHeight(row);
            await renderRow(row, margin.left, y, h);
            y += h;
        }
    }

    /*
    =========================================================
    FOOTER
    =========================================================
    */

    async function renderFooter(pageNo, totalPages) {

        let footerHeight = 0;
        for (const row of (reportJson.footerRows || [])) {
            footerHeight += calculateRowHeight(row);
        }

        let y = pageHeight - margin.bottom - footerHeight;

        for (const row of (reportJson.footerRows || [])) {
            const h = calculateRowHeight(row);
            await renderRow(row, margin.left, y, h);
            y += h;
        }

        renderPageNumber(pageNo, totalPages);
    }

    /*
    =========================================================
    PAGE NUMBER
    =========================================================
    */

    function renderPageNumber(pageNo, totalPages) {

        const cfg = reportJson.pageNumber;
        if (!cfg || !cfg.enabled) return;

        let text = (cfg.format || 'Page {current} of {total}')
            .replace('{current}', pageNo)
            .replace('{total}',   totalPages);

        doc.setFontSize(cfg.fontSize || 9);
        const c = hexToRgb(cfg.color || '#666666');
        doc.setTextColor(c.r, c.g, c.b);

        let x = pageWidth - margin.right;
        if (cfg.align === 'center') x = pageWidth / 2;
        if (cfg.align === 'left')   x = margin.left;

        doc.text(text, x, pageHeight - 0.15, { align: cfg.align || 'right' });
    }

    /*
    =========================================================
    ESTIMATE TOTAL PAGES
    =========================================================
    */

    function estimateTotalPages() {

        let usableHeight = pageHeight - margin.top - margin.bottom;

        for (const row of (reportJson.headerRows || [])) usableHeight -= calculateRowHeight(row);
        for (const row of (reportJson.footerRows || [])) usableHeight -= calculateRowHeight(row);

        let totalHeight = 0;

        for (const section of (reportJson.sections || [])) {
            if (section.type === 'table') {
                for (const row of (section.headerRows || [])) totalHeight += calculateRowHeight(row);
                for (const row of (section.bodyRows   || [])) totalHeight += calculateRowHeight(row);
            }
        }

        return Math.max(1, Math.ceil(totalHeight / usableHeight));
    }

    const totalPages = estimateTotalPages();

    /*
    =========================================================
    START FIRST PAGE
    =========================================================
    */

    await renderWatermark();
    await renderHeader();

    let y = margin.top;
    for (const row of (reportJson.headerRows || [])) y += calculateRowHeight(row);

    /* Reserve space for footer */
    let footerReservedHeight = 0;
    for (const row of (reportJson.footerRows || [])) footerReservedHeight += calculateRowHeight(row);

    const bodyEndY = pageHeight - margin.bottom - footerReservedHeight - 0.2;

    /*
    =========================================================
    SECTION LOOP
    =========================================================
    */

    for (const section of (reportJson.sections || [])) {

        if (section.type === 'table') {

            /* Render table header rows (repeated on each page) */
            async function renderTableHeaders() {
                for (const row of (section.headerRows || [])) {
                    const h = calculateRowHeight(row);
                    await renderRow(row, margin.left, y, h);
                    y += h;
                }
            }

            await renderTableHeaders();

            /* Body rows with page-break logic */
            for (const row of (section.bodyRows || [])) {

                const rowHeight = calculateRowHeight(row);

                if ((y + rowHeight) > bodyEndY) {

                    await renderFooter(currentPage, totalPages);
                    doc.addPage();
                    currentPage++;

                    await renderWatermark();
                    await renderHeader();

                    y = margin.top;
                    for (const row of (reportJson.headerRows || [])) y += calculateRowHeight(row);

                    if (section.repeatHeader !== false) {
                        await renderTableHeaders();
                    }
                }

                await renderRow(row, margin.left, y, rowHeight);
                y += rowHeight;
            }

            /*
            FIX-2: use ?? so that spacingAfter: 0 is respected.
            The old  (section.spacingAfter || 0.1)  treated 0 as falsy
            and silently used 0.1 instead.
            */
            y += section.spacingAfter ?? 0.1;
        }
    }

    /* Final footer */
    await renderFooter(currentPage, totalPages);

    /* Save */
    doc.save(reportJson.fileName || 'report.pdf');
}