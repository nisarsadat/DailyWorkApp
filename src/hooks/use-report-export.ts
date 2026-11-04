import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { exportService } from '@/services/export';
import type { ReportDocument } from '@/services/report';

/**
 * Turns a generated report document into a PDF on the device.
 *
 * Native builds get a real PDF file handed to the share sheet (save to Files,
 * send it on, print it). On web the browser print dialog opens, where the same
 * filtered report can be saved as a PDF.
 */
export function useReportExport() {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);

  const exportReport = useCallback(
    async (document: ReportDocument) => {
      setExporting(true);
      try {
        const result = await exportService.exportPdf(document.html, document.fileName);

        if (result.printed) {
          Alert.alert(t('reports.pdfTitle'), t('reports.printReady'));
        } else if (!result.shared) {
          Alert.alert(t('reports.pdfTitle'), t('reports.shareUnavailable'));
        }
      } catch (err) {
        Alert.alert(
          t('common.error'),
          err instanceof Error ? err.message : t('reports.exportError'),
        );
      } finally {
        setExporting(false);
      }
    },
    [t],
  );

  return { exporting, exportReport };
}
