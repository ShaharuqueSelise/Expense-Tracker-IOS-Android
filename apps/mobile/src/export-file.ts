import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Hand a CSV to the user on a phone: write it to the app's cache folder, then
 * open the system share sheet so they choose where it goes. Nothing is sent
 * anywhere by the app itself. The web build uses export-file.web.ts.
 */
export async function deliverCsv(fileName: string, csv: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(csv);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Export LifePocket records',
  });
}
