import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';

type Column = { header: string; key: string; width?: number };
type ExportOptions = {
  title: string;
  subtitle?: string;
  columns: Column[];
  rows: Record<string, unknown>[];
};

export async function exportReportPdf(options: ExportOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];

    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).font('Helvetica-Bold').text(options.title);
    if (options.subtitle) {
      doc.fontSize(10).font('Helvetica').fillColor('#666').text(options.subtitle);
      doc.fillColor('#000');
    }
    doc.moveDown();

    if (options.rows.length === 0) {
      doc.text('No data for selected filters.');
    } else {
      const headers = options.columns.map((c) => c.header).join(' | ');
      doc.fontSize(9).font('Helvetica-Bold').text(headers);
      doc.font('Helvetica');
      doc.moveDown(0.3);

      for (const row of options.rows.slice(0, 80)) {
        const line = options.columns
          .map((c) => String(row[c.key] ?? ''))
          .join(' | ');
        doc.fontSize(8).text(line);
      }
      if (options.rows.length > 80) {
        doc.moveDown().text(`… and ${options.rows.length - 80} more rows`);
      }
    }

    doc.moveDown();
    doc.fontSize(8).fillColor('#888').text(`Generated ${new Date().toLocaleString()}`, {
      align: 'right',
    });

    doc.end();
  });
}

export async function exportReportExcel(options: ExportOptions): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Retail ERP';
  const sheet = workbook.addWorksheet('Report');

  sheet.mergeCells(1, 1, 1, options.columns.length);
  sheet.getCell(1, 1).value = options.title;
  sheet.getCell(1, 1).font = { bold: true, size: 14 };

  if (options.subtitle) {
    sheet.mergeCells(2, 1, 2, options.columns.length);
    sheet.getCell(2, 1).value = options.subtitle;
    sheet.getCell(2, 1).font = { size: 10, color: { argb: '666666' } };
  }

  const headerRow = options.subtitle ? 4 : 3;
  sheet.getRow(headerRow).values = options.columns.map((c) => c.header);
  sheet.getRow(headerRow).font = { bold: true };
  sheet.getRow(headerRow).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E3A8A' },
  };
  sheet.getRow(headerRow).font = { bold: true, color: { argb: 'FFFFFFFF' } };

  options.rows.forEach((row, i) => {
    const values = options.columns.map((c) => row[c.key] as string | number | null);
    sheet.getRow(headerRow + 1 + i).values = values;
  });

  options.columns.forEach((col, i) => {
    sheet.getColumn(i + 1).width = col.width ?? 18;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function flattenReportForExport(
  reportType: string,
  data: Record<string, unknown>
): ExportOptions {
  switch (reportType) {
    case 'sales': {
      const summary = [
        { metric: 'Total Sales', value: data.totalSales },
        { metric: 'Transactions', value: data.transactionCount },
        { metric: 'Average Ticket', value: data.averageTicket },
      ];
      const byStore = (data.byStore as Record<string, unknown>[]) ?? [];
      return {
        title: 'Sales Report',
        subtitle: String(data.period ?? ''),
        columns: [
          { header: 'Store', key: 'name', width: 25 },
          { header: 'Code', key: 'code', width: 12 },
          { header: 'Total', key: 'total', width: 14 },
          { header: 'Count', key: 'count', width: 10 },
        ],
        rows: byStore.length ? byStore : summary.map((s) => ({ name: s.metric, code: '', total: s.value, count: '' })),
      };
    }
    case 'profit': {
      const products = (data.byProduct as Record<string, unknown>[]) ?? [];
      return {
        title: 'Profit Report',
        subtitle: `Revenue: ${data.revenue} | Net Profit: ${data.netProfit} | ${data.period}`,
        columns: [
          { header: 'Product', key: 'name', width: 28 },
          { header: 'Qty', key: 'qty', width: 8 },
          { header: 'Revenue', key: 'revenue', width: 12 },
          { header: 'Profit', key: 'profit', width: 12 },
          { header: 'Margin %', key: 'marginPercent', width: 12 },
        ],
        rows: products,
      };
    }
    case 'inventory': {
      const items = (data.items as Record<string, unknown>[]) ?? [];
      const cols =
        data.type === 'low'
          ? [
              { header: 'Product', key: 'productName', width: 28 },
              { header: 'SKU', key: 'sku', width: 16 },
              { header: 'Qty', key: 'quantity', width: 10 },
              { header: 'Reorder', key: 'reorderLevel', width: 10 },
              { header: 'Status', key: 'status', width: 10 },
            ]
          : data.type === 'fast' || data.type === 'slow'
          ? [
              { header: 'Product', key: 'productName', width: 28 },
              { header: 'SKU', key: 'sku', width: 16 },
              { header: 'Store', key: 'storeCode', width: 10 },
              { header: 'Sold', key: 'quantitySold', width: 10 },
              { header: 'Stock', key: 'stockOnHand', width: 10 },
            ]
          : data.type === 'dead'
            ? [
                { header: 'Product', key: 'productName', width: 28 },
                { header: 'SKU', key: 'sku', width: 16 },
                { header: 'Stock', key: 'stockOnHand', width: 10 },
                { header: 'Value', key: 'tiedUpValue', width: 12 },
              ]
            : [
                { header: 'Product', key: 'productName', width: 28 },
                { header: 'SKU', key: 'sku', width: 16 },
                { header: 'Qty', key: 'quantity', width: 10 },
                { header: 'Value', key: 'value', width: 12 },
              ];
      return {
        title: `Inventory Report — ${data.type}`,
        subtitle: data.totalValue != null ? `Total value: ${data.totalValue}` : undefined,
        columns: cols,
        rows: items,
      };
    }
    case 'transfers': {
      const transfers = (data.transfers as Record<string, unknown>[]) ?? [];
      return {
        title: 'Stock Transfer Report',
        subtitle: `Pending: ${data.pendingCount} | Completed: ${data.completedCount}`,
        columns: [
          { header: 'Transfer #', key: 'transferNumber', width: 20 },
          { header: 'From', key: 'from', width: 10 },
          { header: 'To', key: 'to', width: 10 },
          { header: 'Status', key: 'status', width: 12 },
          { header: 'By', key: 'requestedBy', width: 18 },
        ],
        rows: transfers,
      };
    }
    case 'suppliers': {
      const suppliers = (data.suppliers as Record<string, unknown>[]) ?? [];
      return {
        title: 'Supplier Report',
        subtitle: String(data.period ?? ''),
        columns: [
          { header: 'Supplier', key: 'name', width: 28 },
          { header: 'Orders', key: 'orderCount', width: 10 },
          { header: 'Spent', key: 'totalSpent', width: 14 },
          { header: 'Outstanding', key: 'outstanding', width: 14 },
        ],
        rows: suppliers,
      };
    }
    case 'activity': {
      const items = (data.items as Record<string, unknown>[]) ?? [];
      return {
        title: `Activity Report — ${data.type}`,
        columns:
          data.type === 'voids'
            ? [
                { header: 'Receipt', key: 'receiptNumber', width: 18 },
                { header: 'Amount', key: 'amount', width: 12 },
                { header: 'Cashier', key: 'cashier', width: 18 },
                { header: 'Voided By', key: 'voidedBy', width: 18 },
              ]
            : data.type === 'audit'
              ? [
                  { header: 'Action', key: 'action', width: 14 },
                  { header: 'Entity', key: 'entityType', width: 14 },
                  { header: 'User', key: 'user', width: 20 },
                ]
              : [
                  { header: 'Cashier', key: 'name', width: 22 },
                  { header: 'Total', key: 'total', width: 14 },
                  { header: 'Count', key: 'count', width: 10 },
                ],
        rows: items,
      };
    }
    default:
      return { title: 'Report', columns: [{ header: 'Data', key: 'data' }], rows: [] };
  }
}
