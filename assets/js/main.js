(function ($) {
  'use strict';

  // Demo security token. In production this must be generated server-side and verified by ASP.NET/Orchard Core backend.
  const INVOICE_VALIDATION_CODE = ['PACKD', 'INV', 'SECURE', '2026'].join('-');
  const SIGNATURE_MARKERS = ['SIGNATURE_OK', 'SIGNED', 'TTD', 'TANDA TANGAN', 'TELAH DITANDATANGANI', 'APPROVED SIGNATURE'];

  const VENDORS = {
    ASMI: [
      { id: 'ASMI-BOGA', name: 'PT Boga Sejahtera Mandiri', price: 25000 },
      { id: 'ASMI-NUSA', name: 'CV Rasa Nusantara', price: 24500 }
    ],
    ARIA: [
      { id: 'ARIA-INDO', name: 'PT Indo Catering Jaya', price: 25500 },
      { id: 'ARIA-MITRA', name: 'Dapur Mitra Aria', price: 24800 }
    ],
    KPCS: [
      { id: 'KPCS-KALTIM', name: 'PT Kaltim Packmeal Mandiri', price: 26000 },
      { id: 'KPCS-SUMBER', name: 'CV Sumber Rasa KPCS', price: 25200 }
    ]
  };

  const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  let currentRows = [];
  let lastScan = null;
  let approvalModal = null;
  let documentViewModal = null;
  let activeApprovalIndex = null;

  let approvalRecords = [
    {
      fileName: 'Invoice_ASMI_PT-Boga-Sejahtera-Mandiri_Mei-2026_SIGNED.pdf',
      site: 'ASMI',
      vendor: 'PT Boga Sejahtera Mandiri',
      period: 'Mei 2026',
      breakfast: 3560,
      lunch: 4938,
      dinner: 3408,
      qty: 11906,
      unitPrice: 25000,
      amount: 297650000,
      tokenOk: true,
      signatureOk: true,
      status: 'Pending Approval',
      docUrl: '',
      docNote: 'Demo document preview: file signed, token valid, ready for administrator review.'
    }
  ];

  const rupiah = (value) => new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Number(value) || 0);

  const numberId = (value) => new Intl.NumberFormat('id-ID').format(Number(value) || 0);

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function parseNumber(value) {
    const cleaned = String(value ?? '').replace(/[^0-9.-]/g, '');
    return Number(cleaned) || 0;
  }

  function getSelectedVendor() {
    const site = $('#siteFilter').val() || 'ASMI';
    const vendorId = $('#vendorFilter').val();
    return (VENDORS[site] || []).find(v => v.id === vendorId) || (VENDORS[site] || [])[0];
  }

  function formatPeriod(monthValue) {
    const [year, month] = monthValue.split('-').map(Number);
    return `${MONTH_NAMES[month - 1]} ${year}`;
  }

  function periodToMonthValue(period) {
    const parts = String(period || 'Mei 2026').trim().split(/\s+/);
    const monthName = parts[0] || 'Mei';
    const year = Number(parts[1]) || 2026;
    const monthIndex = MONTH_NAMES.findIndex(name => name.toLowerCase() === monthName.toLowerCase());
    const month = String((monthIndex >= 0 ? monthIndex + 1 : 5)).padStart(2, '0');
    return `${year}-${month}`;
  }

  function getVendorByName(site, vendorName) {
    const vendors = VENDORS[site] || [];
    return vendors.find(v => v.name === vendorName) || vendors[0] || { id: 'VENDOR', name: vendorName || '-', price: 0 };
  }

  function getAppTotalsForRecord(record) {
    const site = record.site || 'ASMI';
    const vendor = getVendorByName(site, record.vendor);
    const monthValue = periodToMonthValue(record.period);
    return totalsFromRows(buildRowsFor(site, vendor, monthValue));
  }

  function formatDateId(year, monthIndexZeroBased, day) {
    return `${String(day).padStart(2, '0')} ${MONTH_NAMES[monthIndexZeroBased]} ${year}`;
  }

  function calcDailyQuantity(site, vendorId, day) {
    const siteFactor = { ASMI: 12, ARIA: 18, KPCS: 24 }[site] || 10;
    const vendorFactor = vendorId.includes('NUSA') || vendorId.includes('MITRA') || vendorId.includes('SUMBER') ? 9 : 0;
    const weekdayWave = [0, 8, 14, 18, 12, -4, -16][day % 7];
    const monthWave = (day % 5) * 3;

    return {
      breakfast: Math.max(60, 92 + siteFactor + vendorFactor + weekdayWave + monthWave),
      lunch: Math.max(90, 145 + siteFactor + vendorFactor + Math.round(weekdayWave * 1.15) + (day % 4) * 6),
      dinner: Math.max(70, 103 + siteFactor + vendorFactor + Math.round(weekdayWave * 0.8) + (day % 3) * 5)
    };
  }

  function buildRowsFor(site, vendor, monthValue) {
    const [year, month] = monthValue.split('-').map(Number);
    const days = new Date(year, month, 0).getDate();
    const rows = [];

    for (let day = 1; day <= days; day += 1) {
      const q = calcDailyQuantity(site, vendor.id, day);
      const totalQty = q.breakfast + q.lunch + q.dinner;
      const amount = totalQty * vendor.price;
      rows.push({
        no: day,
        date: formatDateId(year, month - 1, day),
        breakfast: q.breakfast,
        lunch: q.lunch,
        dinner: q.dinner,
        totalQty,
        amount,
        site,
        vendorName: vendor.name,
        vendorId: vendor.id,
        unitPrice: vendor.price,
        period: formatPeriod(monthValue)
      });
    }
    return rows;
  }

  function generateRows() {
    const monthValue = $('#monthFilter').val() || '2026-05';
    const site = $('#siteFilter').val() || 'ASMI';
    const vendor = getSelectedVendor();
    currentRows = buildRowsFor(site, vendor, monthValue);
  }

  function totalsFromRows(rows) {
    return rows.reduce((acc, row) => {
      acc.breakfast += row.breakfast;
      acc.lunch += row.lunch;
      acc.dinner += row.dinner;
      acc.qty += row.totalQty;
      acc.amount += row.amount;
      return acc;
    }, { breakfast: 0, lunch: 0, dinner: 0, qty: 0, amount: 0 });
  }

  function getTotals() {
    return totalsFromRows(currentRows);
  }

  function getDemoInvoiceTotals() {
    const totals = getTotals();
    const row0 = currentRows[0] || { unitPrice: 0 };
    const base = {
      breakfast: Math.max(0, totals.breakfast - 8),
      lunch: Math.max(0, totals.lunch - 12),
      dinner: Math.max(0, totals.dinner - 6),
      unitPrice: row0.unitPrice || 0
    };
    base.qty = base.breakfast + base.lunch + base.dinner;
    base.amount = base.qty * base.unitPrice;
    return base;
  }

  function getInvoiceForComparison() {
    return lastScan || getDemoInvoiceTotals();
  }

  function achievement(appQty, invoiceQty) {
    if (!appQty) return 0;
    return (invoiceQty / appQty) * 100;
  }

  function achievementBadge(value) {
    if (value >= 99.5 && value <= 100.5) return '<span class="status-badge status-approved">Match</span>';
    if (value >= 98 && value <= 102) return '<span class="status-badge status-pending">Review</span>';
    return '<span class="status-badge status-rejected">Check</span>';
  }

  function populateVendors() {
    const site = $('#siteFilter').val() || 'ASMI';
    const vendors = VENDORS[site] || [];
    const $vendor = $('#vendorFilter');
    $vendor.empty();
    vendors.forEach(v => {
      $vendor.append(`<option value="${escapeHtml(v.id)}">${escapeHtml(v.name)}</option>`);
    });
  }

  function renderTransactionTable() {
    const $tbody = $('#transactionTable tbody');
    $tbody.empty();

    currentRows.forEach(row => {
      $tbody.append(`
        <tr>
          <td>${row.no}</td>
          <td>${row.date}</td>
          <td>${numberId(row.breakfast)}</td>
          <td>${numberId(row.lunch)}</td>
          <td>${numberId(row.dinner)}</td>
          <td>${numberId(row.totalQty)}</td>
          <td>${rupiah(row.amount)}</td>
        </tr>
      `);
    });

    const totals = getTotals();
    $('#totalBreakfast, #footBreakfast').text(numberId(totals.breakfast));
    $('#totalLunch, #footLunch').text(numberId(totals.lunch));
    $('#totalDinner, #footDinner').text(numberId(totals.dinner));
    $('#totalQty, #footQty').text(numberId(totals.qty));
    $('#totalAmount, #footAmount').text(rupiah(totals.amount));

    const row0 = currentRows[0];
    if (row0) {
      $('#dataContext').text(`Site ${row0.site} · Vendor ${row0.vendorName} · Periode ${row0.period} · Harga satuan ${rupiah(row0.unitPrice)}`);
      $('#comparisonContext').text(`Site ${row0.site} · Vendor ${row0.vendorName} · Periode ${row0.period}`);
    }
  }

  function renderComparisonTable() {
    const totals = getTotals();
    const row0 = currentRows[0] || { unitPrice: 0 };
    const invoice = getInvoiceForComparison();
    const mealRows = [
      { meal: 'Breakfast', app: totals.breakfast, invoice: invoice.breakfast || 0 },
      { meal: 'Lunch', app: totals.lunch, invoice: invoice.lunch || 0 },
      { meal: 'Dinner', app: totals.dinner, invoice: invoice.dinner || 0 }
    ];

    const $tbody = $('#comparisonTable tbody');
    $tbody.empty();

    mealRows.forEach(item => {
      const ach = achievement(item.app, item.invoice);
      const gap = item.invoice - item.app;
      $tbody.append(`
        <tr>
          <td>${item.meal}</td>
          <td class="text-center">${numberId(item.app)}</td>
          <td class="text-center">${numberId(item.invoice)}</td>
          <td class="text-center deviation-value">${numberId(gap)}</td>
          <td class="text-center">${ach.toFixed(2)}%</td>
          <td class="text-end">${rupiah(invoice.unitPrice || row0.unitPrice || 0)}</td>
          <td class="text-end">${rupiah(item.invoice * (invoice.unitPrice || row0.unitPrice || 0))}</td>
          <td class="text-center">${achievementBadge(ach)}</td>
        </tr>
      `);
    });

    const totalInvoiceQty = mealRows.reduce((sum, item) => sum + item.invoice, 0);
    const totalAppQty = totals.qty;
    const totalAch = achievement(totalAppQty, totalInvoiceQty);
    const totalGap = totalInvoiceQty - totalAppQty;
    $tbody.append(`
      <tr class="total-row-dashboard">
        <td class="total-label">TOTAL</td>
        <td class="text-center">${numberId(totalAppQty)}</td>
        <td class="text-center">${numberId(totalInvoiceQty)}</td>
        <td class="text-center deviation-value">${numberId(totalGap)}</td>
        <td class="text-center">${totalAch.toFixed(2)}%</td>
        <td class="text-end">${rupiah(invoice.unitPrice || row0.unitPrice || 0)}</td>
        <td class="text-end">${rupiah(totalInvoiceQty * (invoice.unitPrice || row0.unitPrice || 0))}</td>
        <td class="text-center">${achievementBadge(totalAch)}</td>
      </tr>
    `);
  }

  function badgeClass(status) {
    const normalized = String(status).toLowerCase();
    if (normalized.includes('approved')) return 'status-approved';
    if (normalized.includes('reject')) return 'status-rejected';
    if (normalized.includes('invalid')) return 'status-invalid';
    return 'status-pending';
  }

  function renderApprovalTable() {
    const $tbody = $('#approvalTable tbody');
    $tbody.empty();

    approvalRecords.forEach((record, idx) => {
      const actionDisabled = record.status !== 'Pending Approval' ? 'disabled' : '';
      $tbody.append(`
        <tr data-index="${idx}">
          <td>${idx + 1}</td>
          <td>${escapeHtml(record.fileName)}</td>
          <td class="text-center"><button type="button" class="btn btn-outline-info btn-view-doc">View</button></td>
          <td>${escapeHtml(record.site)}</td>
          <td>${escapeHtml(record.vendor)}</td>
          <td>${escapeHtml(record.period)}</td>
          <td class="text-center">${numberId(record.qty)}</td>
          <td class="text-end">${rupiah(record.amount)}</td>
          <td class="text-center">${record.tokenOk ? '<span class="simple-status">Valid</span>' : '<span class="simple-status muted">Invalid</span>'}</td>
          <td class="text-center">${record.signatureOk ? '<span class="simple-status">Detected</span>' : '<span class="simple-status muted">Missing</span>'}</td>
          <td><span class="status-badge ${badgeClass(record.status)}">${escapeHtml(record.status)}</span></td>
          <td class="text-center action-cell">
            <button type="button" class="btn btn-outline-success btn-approve-row" ${actionDisabled}>Approve</button>
            <button type="button" class="btn btn-outline-danger btn-reject-row" ${actionDisabled}>Reject</button>
          </td>
        </tr>
      `);
    });
  }

  function renderSiteAchievement() {
    const monthValue = $('#monthFilter').val() || '2026-05';
    const vendorRows = [];
    const siteMap = {};

    Object.keys(VENDORS).forEach(site => {
      siteMap[site] = {
        site,
        vendorCount: 0,
        appQty: 0,
        invoiceQty: 0,
        gap: 0,
        achievement: 0,
        amount: 0
      };

      VENDORS[site].forEach((vendor, vendorIndex) => {
        const packRows = buildRowsFor(site, vendor, monthValue);
        const total = totalsFromRows(packRows);
        const varianceSeed = { ASMI: [26, 42], ARIA: [31, 18], KPCS: [52, 36] }[site][vendorIndex] || 20;
        const invoiceQty = Math.max(0, total.qty - varianceSeed);
        const ach = achievement(total.qty, invoiceQty);
        const vendorRow = {
          site,
          vendor: vendor.name,
          appQty: total.qty,
          invoiceQty,
          gap: invoiceQty - total.qty,
          achievement: ach,
          amount: invoiceQty * vendor.price
        };

        vendorRows.push(vendorRow);
        siteMap[site].vendorCount += 1;
        siteMap[site].appQty += vendorRow.appQty;
        siteMap[site].invoiceQty += vendorRow.invoiceQty;
        siteMap[site].amount += vendorRow.amount;
      });
    });

    const siteRows = Object.values(siteMap).map(row => ({
      ...row,
      gap: row.invoiceQty - row.appQty,
      achievement: achievement(row.appQty, row.invoiceQty)
    }));


    const $siteTbody = $('#siteAchievementTable tbody');
    $siteTbody.empty();
    siteRows.forEach((row, idx) => {
      const gapClass = 'deviation-value';
      $siteTbody.append(`
        <tr>
          <td>${idx + 1}</td>
          <td>${row.site}</td>
          <td class="text-center">${numberId(row.vendorCount)}</td>
          <td class="text-center">${numberId(row.appQty)}</td>
          <td class="text-center">${numberId(row.invoiceQty)}</td>
          <td class="text-center ${gapClass}">${numberId(row.gap)}</td>
          <td class="text-center">${row.achievement.toFixed(2)}%</td>
          <td class="text-end">${rupiah(row.amount)}</td>
          <td class="text-center">${achievementBadge(row.achievement)}</td>
        </tr>
      `);
    });

    const $vendorTbody = $('#vendorAchievementTable tbody');
    $vendorTbody.empty();
    vendorRows.forEach((row, idx) => {
      const gapClass = 'deviation-value';
      $vendorTbody.append(`
        <tr>
          <td>${idx + 1}</td>
          <td>${row.site}</td>
          <td>${escapeHtml(row.vendor)}</td>
          <td class="text-center">${numberId(row.appQty)}</td>
          <td class="text-center">${numberId(row.invoiceQty)}</td>
          <td class="text-center ${gapClass}">${numberId(row.gap)}</td>
          <td class="text-center">${row.achievement.toFixed(2)}%</td>
          <td class="text-end">${rupiah(row.amount)}</td>
          <td class="text-center">${achievementBadge(row.achievement)}</td>
        </tr>
      `);
    });

    const summary = siteRows.reduce((acc, row) => {
      acc.appQty += row.appQty;
      acc.invoiceQty += row.invoiceQty;
      acc.amount += row.amount;
      acc.achievementSum += row.achievement;
      if (!acc.best || row.achievement > acc.best.achievement) acc.best = row;
      return acc;
    }, { appQty: 0, invoiceQty: 0, amount: 0, achievementSum: 0, best: null });

    const overallAchievement = achievement(summary.appQty, summary.invoiceQty);
    const overallGap = summary.invoiceQty - summary.appQty;
    const overallStatus = overallAchievement >= 99.5 && overallAchievement <= 100.5 ? 'Match' : (overallAchievement >= 98 && overallAchievement <= 102 ? 'Review' : 'Check');
    const avgSiteAchievement = siteRows.length ? summary.achievementSum / siteRows.length : 0;

    $('#achOverallPercent').text(`${overallAchievement.toFixed(2)}%`);
    $('#achOverallGap').text(numberId(overallGap));
    $('#achOverallStatus').text(overallStatus);
    $('#achAvg').text(`${avgSiteAchievement.toFixed(2)}%`);
    $('#achBestSite').text(summary.best ? summary.best.site : '-');
    $('#achAppsQty').text(numberId(summary.appQty));
    $('#achInvoiceQty').text(numberId(summary.invoiceQty));
    $('#achInvoiceAmount').text(rupiah(summary.amount));
  }

  function refreshPage() {
    generateRows();
    renderTransactionTable();
    renderComparisonTable();
    renderSiteAchievement();
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function buildInvoiceTemplateWordHtml() {
    const row0 = currentRows[0] || {};
    const totals = getTotals();
    const generatedDate = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const unitPrice = row0.unitPrice || 0;
    const mealRows = [
      { meal: 'Breakfast', qty: totals.breakfast, amount: totals.breakfast * unitPrice },
      { meal: 'Lunch', qty: totals.lunch, amount: totals.lunch * unitPrice },
      { meal: 'Dinner', qty: totals.dinner, amount: totals.dinner * unitPrice }
    ];
    const resumeRowsHtml = mealRows.map(row => `
      <tr>
        <td>${row.meal}</td><td>${numberId(row.qty)}</td><td>${rupiah(unitPrice)}</td><td>${rupiah(row.amount)}</td>
      </tr>
    `).join('');
    const detailRowsHtml = currentRows.map(row => `
      <tr>
        <td>${row.no}</td><td>${row.date}</td><td>${numberId(row.breakfast)}</td><td>${numberId(row.lunch)}</td><td>${numberId(row.dinner)}</td><td>${numberId(row.totalQty)}</td><td>${rupiah(row.amount)}</td>
      </tr>
    `).join('');

    return `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <title>PACK-D Premium Invoice Format</title>
        <style>
          @page { size: A4 landscape; margin: 18mm 16mm 16mm 16mm; }
          body { font-family: Arial, sans-serif; color: #263842; }
          .header { background: #ff4b4b; color: #fff; padding: 18px 22px; border-radius: 12px; }
          .brand { font-size: 28px; font-weight: 800; letter-spacing: 1px; }
          .subtitle { font-size: 13px; margin-top: 4px; }
          .pill { display: inline-block; background: #fff; color: #d83e3e; padding: 7px 11px; border-radius: 999px; margin-top: 10px; font-weight: 800; }
          .grid { width: 100%; border-collapse: collapse; margin: 18px 0; }
          .grid td { padding: 8px 10px; border: 1px solid #d8e4e9; }
          .label { background: #f2f6f8; color: #5c707a; font-weight: 700; width: 18%; }
          table.data { width: 100%; border-collapse: collapse; margin-top: 12px; }
          table.data th { background: #263842; color: #fff; padding: 8px; border: 1px solid #1d2b33; font-size: 11px; text-transform: uppercase; }
          table.data td { padding: 7px 8px; border: 1px solid #d8e4e9; font-size: 11px; text-align: center; }
          table.data td:nth-child(1) { text-align: left; }
          table.detail td:nth-child(2) { text-align: left; }
          table.data td:last-child { text-align: right; font-weight: 700; }
          .total-row td { background: #fff6f6; font-weight: 800; }
          .signature { margin-top: 22px; width: 100%; border-collapse: collapse; }
          .signature td { width: 33.33%; text-align: center; border: 1px solid #d8e4e9; padding: 14px; height: 105px; vertical-align: top; }
          .sign-title { font-weight: 800; color: #263842; }
          .small { font-size: 10px; color: #6f818b; line-height: 1.5; }
          .watermark { position: fixed; top: 46%; left: 20%; color: #eeeeee; font-size: 72px; font-weight: 800; transform: rotate(-24deg); z-index: -1; }
          .page-break { page-break-before: always; }
          .confidential { border: 3px solid #263842; padding: 26px; min-height: 320px; }
          .confidential-title { font-size: 26px; font-weight: 900; color: #263842; letter-spacing: 1px; }
          .secret-token { color: #ffffff; font-size: 1px; }
        </style>
      </head>
      <body>
        <div class="watermark">PACKD APPS</div>
        <div class="header">
          <div class="brand">PACK-D INVOICE FORMAT</div>
          <div class="subtitle">Halaman 1: OCR resume invoice packmeal untuk pembacaan quantity dan amount.</div>
          <div class="pill">OFFICIAL INVOICE TEMPLATE · TOKEN PROTECTED</div>
        </div>

        <table class="grid">
          <tr><td class="label">Nomor Invoice</td><td>INV/PACKD/${row0.site || 'ASMI'}/${row0.period || 'Mei 2026'}/001</td><td class="label">Tanggal Generate</td><td>${generatedDate}</td></tr>
          <tr><td class="label">Site</td><td>${row0.site || 'ASMI'}</td><td class="label">Vendor</td><td>${row0.vendorName || '-'}</td></tr>
          <tr><td class="label">Periode</td><td>${row0.period || 'Mei 2026'}</td><td class="label">Unit Price</td><td>${rupiah(unitPrice)}</td></tr>
        </table>

        <table class="data">
          <thead><tr><th>Meal Type</th><th>Quantity</th><th>Unit Price</th><th>Amount</th></tr></thead>
          <tbody>
            ${resumeRowsHtml}
            <tr class="total-row"><td>GRAND TOTAL</td><td>${numberId(totals.qty)}</td><td>${rupiah(unitPrice)}</td><td>${rupiah(totals.amount)}</td></tr>
          </tbody>
        </table>

        <p class="small">Catatan: confidential token berada pada sheet confidential dan tidak ditampilkan pada halaman resume. Upload akan tertolak apabila token confidential tidak terbaca atau dokumen belum ditandatangani.</p>

        <table class="signature">
          <tr>
            <td><div class="sign-title">Dibuat oleh Vendor</div><br><br><br><br>(___________________)</td>
            <td><div class="sign-title">Diverifikasi Site</div><br><br><br><br>(___________________)</td>
            <td><div class="sign-title">Disetujui Administrator JIEP</div><br><br><br><br>(___________________)</td>
          </tr>
        </table>

        <div class="page-break"></div>
        <div class="header"><div class="brand">PACK-D DAILY DETAIL</div><div class="subtitle">Lampiran detail quantity harian untuk rekonsiliasi Berita Acara.</div></div>
        <table class="data detail">
          <thead><tr><th>No</th><th>Tanggal</th><th>Breakfast</th><th>Lunch</th><th>Dinner</th><th>Total Qty</th><th>Total Harga Harian</th></tr></thead>
          <tbody>${detailRowsHtml}<tr class="total-row"><td colspan="2">GRAND TOTAL</td><td>${numberId(totals.breakfast)}</td><td>${numberId(totals.lunch)}</td><td>${numberId(totals.dinner)}</td><td>${numberId(totals.qty)}</td><td>${rupiah(totals.amount)}</td></tr></tbody>
        </table>

        <div class="page-break"></div>
        <div class="confidential">
          <div class="confidential-title">CONFIDENTIAL OCR SHEET</div>
          <p class="small">Halaman ini hanya untuk validasi sistem. Nilai token tidak boleh ditampilkan di halaman upload/monitoring.</p>
          <p class="small">OCR fields:</p>
          <p class="small">INVOICE_BREAKFAST_QTY: ${totals.breakfast}</p>
          <p class="small">INVOICE_LUNCH_QTY: ${totals.lunch}</p>
          <p class="small">INVOICE_DINNER_QTY: ${totals.dinner}</p>
          <p class="small">UNIT_PRICE: ${unitPrice}</p>
          <p class="small">SIGNATURE_STATUS: SIGNATURE_REQUIRED_AFTER_PRINT</p>
          <p class="secret-token">PACKD_CONFIDENTIAL_TOKEN:${INVOICE_VALIDATION_CODE}</p>
        </div>
      </body>
      </html>
    `;
  }

  function downloadInvoiceTemplate() {
    const row0 = currentRows[0] || { site: 'ASMI', vendorName: 'Vendor', period: 'Mei 2026' };
    const safeVendor = String(row0.vendorName || 'Vendor').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    const safePeriod = String(row0.period || 'Mei-2026').replace(/\s+/g, '-');
    const filename = `Format_Invoice_${row0.site}_${safeVendor}_${safePeriod}_CONFIDENTIAL.doc`;
    downloadFile(filename, buildInvoiceTemplateWordHtml(), 'application/msword;charset=utf-8');
  }

  function drawWatermark(doc, pageWidth, pageHeight) {
    doc.saveGraphicsState();
    doc.setTextColor(235, 235, 235);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(58);
    doc.text('PACKD APPS', pageWidth / 2, pageHeight / 2, { angle: -28, align: 'center' });
    doc.restoreGraphicsState();
  }

  function exportBaToPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      alert('Library jsPDF belum terbaca. Pastikan koneksi internet aktif untuk memuat CDN jsPDF.');
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const row0 = currentRows[0] || {};
    const totals = getTotals();

    drawWatermark(doc, pageWidth, pageHeight);
    doc.setFillColor(255, 75, 75);
    doc.roundedRect(12, 10, pageWidth - 24, 26, 3, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text('BERITA ACARA TRANSAKSI PACKMEAL', 18, 22);
    doc.setFontSize(9);
    doc.text('PACK-D APPS | Export BA to PDF', 18, 29);
    doc.setFontSize(8);
    doc.text(`Generated: ${new Date().toLocaleString('id-ID')}`, pageWidth - 18, 22, { align: 'right' });
    doc.text('Watermark: PACKD APPS', pageWidth - 18, 29, { align: 'right' });

    doc.setTextColor(38, 56, 66);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Informasi Dokumen', 14, 45);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Site: ${row0.site || '-'}`, 14, 52);
    doc.text(`Vendor: ${row0.vendorName || '-'}`, 14, 58);
    doc.text(`Periode: ${row0.period || '-'}`, 95, 52);
    doc.text(`Harga Satuan: ${rupiah(row0.unitPrice || 0)}`, 95, 58);
    doc.text('Confidential Token: Protected', 190, 52);
    doc.text(`Total Tagihan: ${rupiah(totals.amount)}`, 190, 58);

    const tableBody = currentRows.map(row => [row.no, row.date, numberId(row.breakfast), numberId(row.lunch), numberId(row.dinner), numberId(row.totalQty), rupiah(row.amount)]);
    tableBody.push(['', 'GRAND TOTAL', numberId(totals.breakfast), numberId(totals.lunch), numberId(totals.dinner), numberId(totals.qty), rupiah(totals.amount)]);

    if (typeof doc.autoTable === 'function') {
      doc.autoTable({
        startY: 66,
        head: [['No', 'Tanggal', 'Breakfast', 'Lunch', 'Dinner', 'Total Qty', 'Total Harga Harian']],
        body: tableBody,
        theme: 'grid',
        styles: { fontSize: 7.2, cellPadding: 1.6, lineColor: [205, 215, 221], lineWidth: 0.15 },
        headStyles: { fillColor: [38, 56, 66], textColor: [255, 255, 255], halign: 'center', fontStyle: 'bold' },
        columnStyles: { 0: { halign: 'center', cellWidth: 12 }, 1: { cellWidth: 42 }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'right', cellWidth: 42 } },
        didParseCell: function (data) {
          if (data.row.index === tableBody.length - 1) {
            data.cell.styles.fillColor = [255, 246, 246];
            data.cell.styles.fontStyle = 'bold';
          }
        },
        didDrawPage: function () {
          drawWatermark(doc, pageWidth, pageHeight);
          doc.setTextColor(120, 130, 136);
          doc.setFontSize(7);
          doc.text('PACK-D APPS | Dokumen demo BA packmeal', 12, pageHeight - 8);
          doc.text(`Page ${doc.internal.getNumberOfPages()}`, pageWidth - 12, pageHeight - 8, { align: 'right' });
        }
      });
    }

    const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 9 : 94;
    const y = Math.min(finalY, pageHeight - 48);
    doc.setDrawColor(216, 228, 233);
    doc.setFillColor(255, 255, 255);
    const boxW = 82, boxH = 31, startX = 14, gap = 10;
    ['Dibuat oleh Vendor', 'Diverifikasi Site', 'Disetujui Administrator JIEP'].forEach((label, idx) => {
      const x = startX + idx * (boxW + gap);
      doc.roundedRect(x, y, boxW, boxH, 2, 2, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(38, 56, 66);
      doc.setFontSize(8.5);
      doc.text(label, x + boxW / 2, y + 7, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text('(___________________)', x + boxW / 2, y + 25, { align: 'center' });
    });

    const safeVendor = String(row0.vendorName || 'Vendor').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    const safePeriod = String(row0.period || 'Mei-2026').replace(/\s+/g, '-');
    doc.save(`BA_PACKD_${row0.site || 'SITE'}_${safeVendor}_${safePeriod}.pdf`);
  }

  function resetScanFields() {
    lastScan = null;
    $('#detectedSite, #detectedVendor, #detectedToken, #detectedBreakfast, #detectedLunch, #detectedDinner, #detectedUnitPrice, #detectedAmount, #detectedSignature, #detectedStatus').val('');
    $('#btnSubmitApproval').prop('disabled', true);
    $('#ocrNote').removeClass('success danger').text('Belum ada dokumen yang diproses.');
    renderComparisonTable();
  }

  function hasSignature(text, fileName) {
    const upper = `${fileName || ''}\n${text || ''}`.toUpperCase();
    return SIGNATURE_MARKERS.some(marker => upper.includes(marker));
  }

  function parseField(text, fieldName, fallback) {
    const regex = new RegExp(`${fieldName}\\s*[:=]\\s*([0-9.,]+)`, 'i');
    const match = String(text || '').match(regex);
    return match ? parseNumber(match[1]) : fallback;
  }

  function simulateScanText(text, fileName, fileUrl) {
    const row0 = currentRows[0] || {};
    const totals = getTotals();
    const normalizedText = `${fileName || ''}\n${text || ''}`;
    const upperText = normalizedText.toUpperCase();
    const hasToken = normalizedText.includes(INVOICE_VALIDATION_CODE);
    const signatureOk = hasSignature(text, fileName);

    $('#detectedSite').val(row0.site || '-');
    $('#detectedVendor').val(row0.vendorName || '-');
    $('#detectedToken').val(hasToken ? 'Detected - protected' : 'Not detected');
    $('#detectedSignature').val(signatureOk ? 'Signature detected' : 'Signature missing');

    if (!hasToken) {
      $('#detectedBreakfast, #detectedLunch, #detectedDinner, #detectedUnitPrice, #detectedAmount').val('-');
      $('#detectedStatus').val('Rejected by system');
      $('#btnSubmitApproval').prop('disabled', true);
      $('#ocrNote').removeClass('success').addClass('danger').html('Upload tertolak. Confidential token tidak terbaca, sehingga dokumen dianggap bukan format invoice resmi PACK-D.');
      alert('Upload tertolak: confidential token tidak terbaca. Dokumen tidak sesuai format invoice resmi PACK-D.');
      lastScan = null;
      renderComparisonTable();
      return;
    }

    if (!signatureOk) {
      $('#detectedBreakfast, #detectedLunch, #detectedDinner, #detectedUnitPrice, #detectedAmount').val('-');
      $('#detectedStatus').val('Rejected by TTD detector');
      $('#btnSubmitApproval').prop('disabled', true);
      $('#ocrNote').removeClass('success').addClass('danger').html('Upload tertolak. TTD detector tidak menemukan tanda tangan pada dokumen.');
      alert('Upload tertolak: dokumen belum terdeteksi ditandatangani. Mohon upload BA/invoice yang sudah ditandatangani.');
      lastScan = null;
      renderComparisonTable();
      return;
    }

    const breakfast = parseField(normalizedText, 'INVOICE_BREAKFAST_QTY', totals.breakfast);
    const lunch = parseField(normalizedText, 'INVOICE_LUNCH_QTY', totals.lunch);
    const dinner = parseField(normalizedText, 'INVOICE_DINNER_QTY', totals.dinner);
    const unitPrice = parseField(normalizedText, 'UNIT_PRICE', row0.unitPrice || 0);
    const qty = breakfast + lunch + dinner;
    const amount = qty * unitPrice;

    lastScan = {
      fileName,
      site: row0.site || $('#siteFilter').val(),
      vendor: row0.vendorName || $('#vendorFilter option:selected').text(),
      period: row0.period || formatPeriod($('#monthFilter').val()),
      breakfast,
      lunch,
      dinner,
      qty,
      unitPrice,
      amount,
      tokenOk: true,
      signatureOk: true,
      status: 'Pending Approval',
      docUrl: fileUrl || '',
      docNote: 'Uploaded document passed confidential token validation and TTD detector.'
    };

    $('#detectedBreakfast').val(numberId(breakfast));
    $('#detectedLunch').val(numberId(lunch));
    $('#detectedDinner').val(numberId(dinner));
    $('#detectedUnitPrice').val(rupiah(unitPrice));
    $('#detectedAmount').val(rupiah(amount));
    $('#detectedStatus').val('Valid - ready submit');
    $('#btnSubmitApproval').prop('disabled', false);
    $('#ocrNote').removeClass('danger').addClass('success').html('Dokumen valid. Token confidential dan tanda tangan berhasil terdeteksi. Klik <strong>Submit Approval JIEP</strong> untuk mengirim ke Administrator JIEP.');
    renderComparisonTable();
  }

  function readInvoiceScan() {
    const file = $('#invoiceUpload')[0].files[0];
    if (!file) {
      alert('Pilih file invoice/BA terlebih dahulu.');
      return;
    }

    $('#ocrNote').removeClass('success danger').text('Memproses dokumen demo...');
    $('#btnSubmitApproval').prop('disabled', true);

    const ext = file.name.split('.').pop().toLowerCase();
    const textLike = ['txt', 'doc', 'html', 'htm'].includes(ext);
    const fileUrl = URL.createObjectURL(file);

    if (textLike) {
      const reader = new FileReader();
      reader.onload = function (e) { simulateScanText(String(e.target.result || ''), file.name, fileUrl); };
      reader.onerror = function () { simulateScanText('', file.name, fileUrl); };
      reader.readAsText(file);
    } else {
      // Demo-only image/PDF scan: production should run OCR on backend. File name can contain VALID and SIGNED to simulate pass.
      setTimeout(function () {
        const demoText = `${file.name.toUpperCase().includes('VALID') ? INVOICE_VALIDATION_CODE : ''}\n${file.name.toUpperCase().includes('SIGNED') || file.name.toUpperCase().includes('TTD') ? 'SIGNATURE_OK' : ''}`;
        simulateScanText(demoText, file.name, fileUrl);
      }, 650);
    }
  }

  function submitApproval() {
    if (!lastScan) {
      alert('Tidak ada invoice valid yang bisa dikirim ke approval.');
      return;
    }

    approvalRecords.unshift({ ...lastScan });
    renderApprovalTable();
    $('#ocrNote').removeClass('danger').addClass('success').html('Dokumen berhasil dikirim ke <strong>Administrator JIEP</strong>. Status saat ini: Pending Approval.');
    $('#btnSubmitApproval').prop('disabled', true);
    lastScan = null;
    renderComparisonTable();
  }

  function openDocumentModal(index) {
    const record = approvalRecords[index];
    if (!record) return;

    const mealHtml = `
      <table class="table table-bordered table-sm pack-table mb-0">
        <tbody>
          <tr><th>Nama Dokumen</th><td>${escapeHtml(record.fileName)}</td></tr>
          <tr><th>Site / Vendor</th><td>${escapeHtml(record.site)} · ${escapeHtml(record.vendor)}</td></tr>
          <tr><th>Periode</th><td>${escapeHtml(record.period)}</td></tr>
          <tr><th>Qty Breakdown</th><td>Breakfast ${numberId(record.breakfast || 0)} · Lunch ${numberId(record.lunch || 0)} · Dinner ${numberId(record.dinner || 0)}</td></tr>
          <tr><th>Total Qty</th><td>${numberId(record.qty)}</td></tr>
          <tr><th>Total Harga</th><td>${rupiah(record.amount)}</td></tr>
          <tr><th>Security</th><td>Token: ${record.tokenOk ? 'Valid' : 'Invalid'} · TTD: ${record.signatureOk ? 'Detected' : 'Missing'}</td></tr>
        </tbody>
      </table>
    `;

    const preview = record.docUrl
      ? `<iframe class="doc-iframe" src="${record.docUrl}" title="Document Preview"></iframe>`
      : `<div class="doc-placeholder"><div class="doc-icon">📄</div><strong>Preview dokumen demo</strong><p>${escapeHtml(record.docNote || 'Dokumen tersimpan sebagai sample record demo.')}</p></div>`;

    $('#docPreviewBody').html(`<div class="row g-3"><div class="col-md-5">${mealHtml}</div><div class="col-md-7">${preview}</div></div>`);
    documentViewModal.show();
  }

  function openApprovalModal(index) {
    const record = approvalRecords[index];
    if (!record) return;
    activeApprovalIndex = index;
    const appTotals = getAppTotalsForRecord(record);
    const gap = record.qty - appTotals.qty;
    const ach = achievement(appTotals.qty, record.qty);

    $('#approvalContext').html(`<strong>${escapeHtml(record.fileName)}</strong><br>${escapeHtml(record.site)} · ${escapeHtml(record.vendor)} · ${escapeHtml(record.period)}`);
    $('#modalAppsQty').text(numberId(appTotals.qty));
    $('#modalInvoiceQty').text(numberId(record.qty));
    $('#modalQtyGap').text(numberId(gap));
    $('#modalAchievement').text(`${ach.toFixed(2)}%`);
    $('#approveQty').val(record.qty);
    $('#approveAmount').val(record.amount);
    approvalModal.show();
  }

  function approveRecord(index, useEdited) {
    const record = approvalRecords[index];
    if (!record) return;

    if (useEdited) {
      const editedQty = parseNumber($('#approveQty').val());
      const editedAmount = parseNumber($('#approveAmount').val());
      record.qty = editedQty;
      record.amount = editedAmount;
      record.status = 'Approved by Administrator JIEP - Edited';
    } else {
      record.status = 'Approved by Administrator JIEP';
    }

    renderApprovalTable();
    approvalModal.hide();
    activeApprovalIndex = null;
  }

  $(document).on('click', '.btn-view-doc', function () {
    openDocumentModal(Number($(this).closest('tr').data('index')));
  });

  $(document).on('click', '.btn-approve-row', function () {
    openApprovalModal(Number($(this).closest('tr').data('index')));
  });

  $(document).on('click', '.btn-reject-row', function () {
    const index = Number($(this).closest('tr').data('index'));
    if (confirm('Reject dokumen ini?')) {
      approvalRecords[index].status = 'Rejected by Administrator JIEP';
      renderApprovalTable();
    }
  });

  $('#btnApproveKeep').on('click', function () {
    if (activeApprovalIndex !== null) approveRecord(activeApprovalIndex, false);
  });

  $('#btnApproveEdited').on('click', function () {
    if (activeApprovalIndex !== null) approveRecord(activeApprovalIndex, true);
  });

  $('#reportTabs').on('click', '.tab-btn', function () {
    const target = $(this).data('tab');
    $('.tab-btn').removeClass('active');
    $(this).addClass('active');
    $('.tab-content-area').removeClass('active-content');

    if (target === 'invoice') {
      $('#invoiceTab').addClass('active-content animate__animated animate__fadeIn');
      refreshPage();
    } else if (target === 'achievement') {
      $('#achievementTab').addClass('active-content animate__animated animate__fadeIn');
      renderSiteAchievement();
    } else {
      $('#defaultTab').addClass('active-content');
    }
  });

  $('#siteFilter').on('change', function () { populateVendors(); resetScanFields(); refreshPage(); });
  $('#vendorFilter, #monthFilter').on('change', function () { resetScanFields(); refreshPage(); });
  $('#btnFilter').on('click', function () { resetScanFields(); refreshPage(); });
  $('#btnDownloadTemplate').on('click', downloadInvoiceTemplate);
  $('#btnExportPdf').on('click', exportBaToPdf);
  $('#btnScan').on('click', readInvoiceScan);
  $('#btnSubmitApproval').on('click', submitApproval);
  $('#invoiceUpload').on('change', resetScanFields);

  $('.report-tabs-wrap').on('wheel', function (event) {
    if (Math.abs(event.originalEvent.deltaY) > Math.abs(event.originalEvent.deltaX)) {
      this.scrollLeft += event.originalEvent.deltaY;
      event.preventDefault();
    }
  });

  $(function () {
    approvalModal = new bootstrap.Modal(document.getElementById('approvalModal'));
    documentViewModal = new bootstrap.Modal(document.getElementById('documentViewModal'));
    populateVendors();
    refreshPage();
    renderApprovalTable();
  });
})(jQuery);
