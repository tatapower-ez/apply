import { jsPDF } from "jspdf";
import { isTable, pages, t, type Field, type TableItem } from "@/components/ev/schema";
import type { Lang } from "@/components/ev/i18n";

const PDF_COPY: Record<
  Lang,
  {
    title: string;
    subtitle: string;
    referenceLabel: string;
    receiptLabel: string;
    blankNote: string;
    filePrefix: string;
  }
> = {
  en: {
    title: "EV Charging Infrastructure Application",
    subtitle: "Official Application Copy",
    referenceLabel: "Reference",
    receiptLabel: "Receipt",
    blankNote: "Blank application form for manual completion.",
    filePrefix: "ev-application",
  },
  bn: {
    title: "ইভি চার্জিং পরিকাঠামো আবেদনপত্র",
    subtitle: "আবেদনপত্রের কপি",
    referenceLabel: "রেফারেন্স নম্বর",
    receiptLabel: "রসিদ নম্বর",
    blankNote: "হাতে পূরণের জন্য খালি আবেদনপত্র।",
    filePrefix: "ev-application-bn",
  },
  hi: {
    title: "ईवी चार्जिंग इंफ्रास्ट्रक्चर आवेदन पत्र",
    subtitle: "आवेदन की प्रति",
    referenceLabel: "संदर्भ संख्या",
    receiptLabel: "रसीद संख्या",
    blankNote: "हस्तलिखित विवरण के लिए खाली आवेदन पत्र।",
    filePrefix: "ev-application-hi",
  },
};

function renderPdfCanvas(
  reference: string,
  receipt: string | null | undefined,
  values: Record<string, string | boolean | undefined> | undefined,
  lang: Lang,
): HTMLCanvasElement {
  const copy = PDF_COPY[lang] ?? PDF_COPY.en;
  const rows: Array<{ label: string; value: string }> = [];

  if (!values) {
    rows.push({ label: copy.subtitle, value: copy.blankNote });
  } else {
    for (const page of pages) {
      for (const item of page.items) {
        if (isTable(item)) {
          const tableItem = item as TableItem;
          rows.push({ label: t(tableItem.title, lang), value: "" });
        } else {
          const field = item as Field;
          const raw = values[field.id];
          const formatted =
            typeof raw === "boolean" ? (raw ? "Yes" : "No") : raw ? String(raw) : "";
          rows.push({ label: t(field.label, lang), value: formatted });
        }
      }
    }
  }

  const canvas = document.createElement("canvas");
  const width = 1240;
  const rowHeight = 44;
  const headerHeight = 190;
  const height = Math.max(1754, headerHeight + rows.length * rowHeight + 80);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable for PDF generation");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 30px sans-serif";
  ctx.fillText(copy.title, 60, 72);

  ctx.fillStyle = "#475569";
  ctx.font = "20px sans-serif";
  ctx.fillText(`${copy.referenceLabel}: ${reference}`, 60, 114);
  if (receipt) {
    ctx.fillText(`${copy.receiptLabel}: ${receipt}`, 520, 114);
  }

  let y = 165;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, y);
  ctx.lineTo(width - 60, y);
  ctx.stroke();

  y += 32;
  for (const row of rows) {
    if (y + rowHeight > height - 40) break;
    ctx.fillStyle = "#1e293b";
    ctx.font = "600 18px sans-serif";
    ctx.fillText(row.label.slice(0, 52), 60, y);

    ctx.fillStyle = "#334155";
    ctx.font = "400 18px sans-serif";
    ctx.fillText(row.value.slice(0, 56), 560, y);

    y += rowHeight;
  }

  return canvas;
}

export async function downloadApplicationPdf(
  reference: string,
  receipt?: string | null,
  lang: Lang = "en",
  values?: Record<string, string | boolean | undefined>,
): Promise<void> {
  const copy = PDF_COPY[lang] ?? PDF_COPY.en;
  const canvas = renderPdfCanvas(reference, receipt, values, lang);
  const imgData = canvas.toDataURL("image/jpeg", 0.92);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  const ratio = Math.min(pdfWidth / canvas.width, pdfHeight / canvas.height);
  const renderW = canvas.width * ratio;
  const renderH = canvas.height * ratio;

  pdf.addImage(imgData, "JPEG", 0, 0, renderW, renderH);
  pdf.save(`${copy.filePrefix}-${reference}.pdf`);
}
