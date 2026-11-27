/** In a browser, a CSV export is a normal file download. */
export async function deliverCsv(fileName: string, csv: string): Promise<void> {
  // The BOM makes spreadsheet apps read the file as UTF-8, so ৳ and names survive.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
