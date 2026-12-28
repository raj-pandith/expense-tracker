import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { LedgerEntryView } from '../../domain/store';
import { CategoryBalance, MonthlySummary, YearMonth } from '../../domain/types';
import { buildMonthlyReportHtml } from './reportHtml';

export { buildMonthlyReportHtml };

export async function exportMonthlyPdfReport(input: {
  month: YearMonth;
  summary: MonthlySummary;
  categories: CategoryBalance[];
  entries: LedgerEntryView[];
}): Promise<{ uri?: string }> {
  const html = buildMonthlyReportHtml(input);

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return {};
  }

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Expense Report ${input.month}`,
    });
  }
  return { uri };
}
