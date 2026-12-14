import { jsPDF } from "jspdf";
import { isTable, pages, type Field, type TableItem } from "@/components/ev/schema";
import { t, type Lang } from "@/components/ev/i18n";

const PDF_COPY = {
  en: {
    title: "EV Charging Station Project & Site Application (EVCI-01)",
    subtitle: "EV Infrastructure | Official Application Copy",
    referenceLabel: "Application reference",
    receiptLabel: "Payment receipt",
    blankNote: "Independent project-intake form; fill in by hand or review submitted details.",
    signatureLabel: "Signature of applicant",
    datePlaceLabel: "Date & place",
    filePrefix: "EVCI-01-application",
  },
  bn: {
    title: "ইভি চার্জিং স্টেশন প্রকল্প ও সাইট আবেদনপত্র (EVCI-01)",
    subtitle: "ইভি পরিকাঠামো | আবেদনপত্রের কপি",
    referenceLabel: "আবেদন রেফারেন্স",
    receiptLabel: "পেমেন্ট রসিদ",
    blankNote: "স্বতন্ত্র প্রকল্প আবেদনপত্র; হাতে পূরণ করুন বা জমা দেওয়া তথ্য যাচাই করুন।",
    signatureLabel: "আবেদনকারীর স্বাক্ষর",
    datePlaceLabel: "তারিখ ও স্থান",
    filePrefix: "EVCI-01-application",
  },
  hi: {
    title: "ईवी चार्जिंग स्टेशन परियोजना एवं स्थल आवेदन (EVCI-01)",
    subtitle: "ईवी इन्फ्रास्ट्रक्चर | आधिकारिक आवेदन प्रति",
    referenceLabel: "आवेदन संदर्भ",
    receiptLabel: "भुगतान रसीद",
    blankNote: "स्वतंत्र परियोजना आवेदन पत्र; हाथ से भरें या जमा विवरण देखें।",
    signatureLabel: "आवेदक के हस्ताक्षर",
    datePlaceLabel: "दिनांक एवं स्थान",
    filePrefix: "EVCI-01-application",
  },
};

async function loadBrandLogoImage(): Promise<HTMLImageElement | null> {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
  const candidates = [`${base}/tapowerlogo.svg`, "/tapowerlogo.svg", "/com/tapowerlogo.svg"];

  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: "force-cache" });
      if (!res.ok) continue;
      const svgText = await res.text();
      if (!svgText.includes("<svg")) continue;
      const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.src = objUrl;
        await img.decode();
        return img;
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    } catch {
      // Try next candidate URL
    }
  }
  return null;
}

function drawWatermarkAndHeader(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  logo: HTMLImageElement | null,
  copy: (typeof PDF_COPY)["en"],
  reference: string,
  receipt?: string | null,
) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalAlpha = 0.16;
  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
    const wmW = 640;
    const wmH = wmW * (logo.naturalHeight / logo.naturalWidth);
    ctx.drawImage(logo, (width - wmW) / 2, (height - wmH) / 2, wmW, wmH);
  } else {
    ctx.translate(width / 2, height / 2);
    ctx.rotate((-24 * Math.PI) / 180);
    ctx.fillStyle = "#1e3a8a";
    ctx.font = "bold 72px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TATA POWER · EVCI-01", 0, 0);
  }
  ctx.restore();

  let textStartX = 64;
  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
    const logoW = 148;
    const logoH = logoW * (logo.naturalHeight / logo.naturalWidth);
    ctx.drawImage(logo, 64, 42, logoW, Math.min(logoH, 115));
    textStartX = 232;
  }

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(copy.title, textStartX, 78, width - textStartX - 64);

  ctx.fillStyle = "#334155";
  ctx.font = "19px sans-serif";
  ctx.fillText(copy.subtitle, textStartX, 112);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 19px sans-serif";
  ctx.fillText(`${copy.referenceLabel}: ${reference}`, textStartX, 144);
  if (receipt) {
    ctx.fillText(`${copy.receiptLabel}: ${receipt}`, textStartX + 430, 144);
  }

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(64, 174);
  ctx.lineTo(width - 64, 174);
  ctx.stroke();
}

function renderPdfPages(
  reference: string,
  receipt: string | null | undefined,
  values: Record<string, string | boolean | undefined> | undefined,
  lang: Lang,
  logo: HTMLImageElement | null,
): HTMLCanvasElement[] {
  const copy = PDF_COPY[lang] || PDF_COPY.en;
  const width = 1240;
  const height = 1754;
  const marginX = 64;
  const topY = 212;
  const bottomLimit = height - 110;

  const entries: Array<{ kind: "section" | "row"; label: string; value: string }> = [];
  const allSections = Array.isArray(pages) ? pages.flat() : [];
  for (const section of allSections) {
    if (!section || typeof section !== "object") continue;
    entries.push({
      kind: "section",
      label: `${section.num ?? ""}. ${t(section.title, lang)}`,
      value: "",
    });
    const rawItems =
      (section as { items?: unknown; fields?: unknown }).items ??
      (section as { fields?: unknown }).fields;
    const sectionItems = Array.isArray(rawItems) ? (rawItems as Array<Field | TableItem>) : [];
    for (const item of sectionItems) {
      if (!item || typeof item !== "object") continue;
      if (isTable(item)) {
        const tableItem = item as TableItem;
        const tableRows = Array.isArray(tableItem.rows) ? tableItem.rows : [];
        for (const r of tableRows) {
          const st = values?.[r.status];
          const rf = r.ref ? values?.[r.ref] : "";
          entries.push({
            kind: "row",
            label: t(r.label, lang),
            value: [st, rf].filter(Boolean).join(" · "),
          });
        }
      } else {
        const field = item as Field;
        const raw = values?.[field.name];
        const formatted =
          typeof raw === "boolean" ? (raw ? "Yes" : "No") : raw ? String(raw) : "";
        entries.push({
          kind: "row",
          label: `${t(field.label, lang)}${field.required ? " *" : ""}`,
          value: formatted,
        });
      }
    }
  }

  const canvases: HTMLCanvasElement[] = [];
  const createPage = () => {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable for PDF generation");
    drawWatermarkAndHeader(ctx, width, height, logo, copy, reference, receipt);
    canvases.push(c);
    return ctx;
  };

  let ctx = createPage();
  let y = topY;

  if (!values) {
    ctx.fillStyle = "#475569";
    ctx.font = "italic 18px sans-serif";
    ctx.fillText(copy.blankNote, marginX, y);
    y += 34;
  }

  for (const entry of entries) {
    const needed = entry.kind === "section" ? 48 : 42;
    if (y + needed > bottomLimit) {
      ctx = createPage();
      y = topY;
    }

    if (entry.kind === "section") {
      ctx.fillStyle = "rgba(238, 241, 245, 0.88)";
      ctx.fillRect(marginX, y - 24, width - marginX * 2, 34);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(entry.label, marginX + 12, y);
      y += 42;
    } else {
      ctx.fillStyle = "#1e293b";
      ctx.font = "600 17px sans-serif";
      ctx.fillText(entry.label.slice(0, 56), marginX, y);

      if (entry.value) {
        ctx.fillStyle = "#0f172a";
        ctx.font = "400 17px sans-serif";
        ctx.fillText(entry.value.slice(0, 52), 620, y);
      } else {
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(620, y + 4);
        ctx.lineTo(width - marginX, y + 4);
        ctx.stroke();
      }
      y += 38;
    }
  }

  if (y + 90 > bottomLimit) {
    ctx = createPage();
    y = topY;
  }
  y += 36;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX, y);
  ctx.lineTo(540, y);
  ctx.moveTo(660, y);
  ctx.lineTo(width - marginX, y);
  ctx.stroke();

  ctx.fillStyle = "#334155";
  ctx.font = "17px sans-serif";
  ctx.fillText(copy.signatureLabel, marginX, y + 26);
  ctx.fillText(copy.datePlaceLabel, 660, y + 26);

  canvases.forEach((c, idx) => {
    const pCtx = c.getContext("2d")!;
    pCtx.strokeStyle = "#cbd5e1";
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(marginX, height - 58);
    pCtx.lineTo(width - marginX, height - 58);
    pCtx.stroke();
    pCtx.fillStyle = "#475569";
    pCtx.font = "16px sans-serif";
    pCtx.fillText("EVCI-01 | EV Infrastructure", marginX, height - 32);
    pCtx.textAlign = "right";
    pCtx.fillText(`Page ${idx + 1} of ${canvases.length}`, width - marginX, height - 32);
    pCtx.textAlign = "left";
  });

  return canvases;
}

export async function downloadApplicationPdf(
  reference: string,
  receipt?: string | null,
  lang: Lang = "en",
  values?: Record<string, string | boolean | undefined>,
) {
  const copy = PDF_COPY[lang] || PDF_COPY.en;
  const logo = await loadBrandLogoImage();
  const pageCanvases = renderPdfPages(reference, receipt, values, lang, logo);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();

  pageCanvases.forEach((canvas, index) => {
    if (index > 0) pdf.addPage();
    const imgData = canvas.toDataURL("image/jpeg", 0.92);
    pdf.addImage(imgData, "JPEG", 0, 0, pdfWidth, pdfHeight);
  });

  const cleanRef = reference.replace(/[^A-Z0-9-]/gi, "");
  pdf.save(`${copy.filePrefix}-${cleanRef}.pdf`);
}
