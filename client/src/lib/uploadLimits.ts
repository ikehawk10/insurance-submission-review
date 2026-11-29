/** Max PDFs the UI accepts in one multi-select upload action. */
export const MAX_BULK_PDF_UPLOADS = 5;

export function isPdfFile(file: File): boolean {
  const mimeOk =
    file.type === "application/pdf" || file.type === "application/x-pdf";
  const nameOk = file.name.toLowerCase().endsWith(".pdf");
  return mimeOk || nameOk;
}
