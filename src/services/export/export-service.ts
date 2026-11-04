import { Platform, Share } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/**
 * Result of handing a generated PDF to the operating system.
 * - `shared` is true when the system share sheet received the file.
 * - On web we cannot write files, so the browser print dialog is opened instead.
 */
export interface PdfExportResult {
  /** Local file URI of the generated PDF (empty on web). */
  uri: string;
  /** Whether the PDF was handed to the share sheet. */
  shared: boolean;
  /** Whether the browser/OS print dialog was opened instead of sharing. */
  printed: boolean;
}

export interface ExportService {
  /** Generate a PDF from HTML content and return its local file URI. */
  generatePdf(html: string, fileName: string): Promise<string>;
  /** Share a file through the system share sheet. */
  shareFile(filePath: string, mimeType: string, dialogTitle?: string): Promise<void>;
  /** Share text content. */
  shareText(text: string, title?: string): Promise<void>;
  /** Generate a PDF and hand it to the share sheet (or print on web). */
  exportPdf(html: string, fileName: string): Promise<PdfExportResult>;
  /** Send HTML straight to the printer / print dialog. */
  printHtml(html: string): Promise<void>;
  /** Whether the platform can open a share sheet. */
  isSharingAvailable(): Promise<boolean>;
}

/**
 * expo-print + expo-sharing implementation.
 *
 * Native: HTML is rendered to a real PDF file, then offered through the share
 * sheet (Files, Drive, WhatsApp, …) so the user can save or send it.
 * Web: `printToFileAsync` is unavailable on the web target, so we open the
 * browser print dialog where the user can "Save as PDF".
 */
export class ExpoExportService implements ExportService {
  async generatePdf(html: string, fileName: string): Promise<string> {
    if (Platform.OS === 'web') {
      await this.printHtml(html);
      return '';
    }

    const { uri } = await Print.printToFileAsync({
      html: withDocumentTitle(html, fileName),
    });
    return uri;
  }

  async shareFile(filePath: string, mimeType: string, dialogTitle?: string): Promise<void> {
    if (Platform.OS === 'web') return;
    if (!(await this.isSharingAvailable())) return;

    await Sharing.shareAsync(filePath, {
      mimeType,
      dialogTitle,
      UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : undefined,
    });
  }

  async shareText(text: string, title?: string): Promise<void> {
    await Share.share({ message: text, title });
  }

  async exportPdf(html: string, fileName: string): Promise<PdfExportResult> {
    if (Platform.OS === 'web') {
      await this.printHtml(html);
      return { uri: '', shared: false, printed: true };
    }

    const uri = await this.generatePdf(html, fileName);
    const shared = await this.isSharingAvailable();

    if (shared) {
      await this.shareFile(uri, 'application/pdf', fileName);
    }

    return { uri, shared, printed: false };
  }

  async printHtml(html: string): Promise<void> {
    await Print.printAsync({ html });
  }

  async isSharingAvailable(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    try {
      return await Sharing.isAvailableAsync();
    } catch {
      return false;
    }
  }
}

/**
 * expo-print derives the share/print title from the HTML `<title>` tag.
 * Inject ours when the generated document does not define one.
 */
function withDocumentTitle(html: string, fileName: string): string {
  if (/<title[\s>]/i.test(html)) return html;
  const title = fileName.replace(/\.pdf$/i, '');
  return html.replace(/<head([^>]*)>/i, `<head$1><title>${title}</title>`);
}

/** Shared singleton used by the report screens. */
export const exportService: ExportService = new ExpoExportService();
