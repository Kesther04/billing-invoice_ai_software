import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

/* ──────────────────────────────────────────────────────────────────
   Renders a DOM node (the invoice document card) to a clean,
   paginated A4 PDF and triggers a browser download.

   Rendering straight from the same DOM the user is previewing means
   the PDF always matches whatever template/brand color/logo is
   currently applied — there's no separate PDF layout to keep in sync.

   Requires: npm install jspdf html2canvas
───────────────────────────────────────────────────────────────── */
export async function generateInvoicePdf(node: HTMLElement | null, filename: string): Promise<void> {
  if (!node) {
    throw new Error("Nothing to export — the invoice document wasn't found on the page.");
  }

  const canvas = await html2canvas(node, {
    scale: 2,            // sharper output than the default 1x
    useCORS: true,       // allow data-URL / same-origin logos to render
    backgroundColor: "#ffffff",
  });

  const imgData = canvas.toDataURL("image/png");

  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  // paginate if the invoice is taller than a single A4 page
  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}