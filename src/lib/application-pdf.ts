import { jsPDF } from "jspdf";
import { isTable, pages, type Field, type TableItem } from "@/components/ev/schema";
import { t, type Lang } from "@/components/ev/i18n";

const PDF_COPY = {
  en: {
    title: "EV Charging Station Project & Site Application (EVCI-01)",
    subtitle: "Official Application Form",
    referenceLabel: "Application Reference",
    receiptLabel: "Receipt / UTR",
    blankNote: "Blank offline application form for manual completion.",
    signLabel: "Signature of Applicant / Authorized Signatory",
    datePlaceLabel: "Date & Place",
  },
  bn: {
    title: "ইভি চার্জিং স্টেশন প্রকল্প ও সাইট আবেদনপত্র (EVCI-01)",
    subtitle: "আবেদনপত্রের কপি",
    referenceLabel: "আবেদন রেফারেন্স নম্বর",
    receiptLabel: "রসিদ / UTR নম্বর",
    blankNote: "হাতে পূরণের জন্য সম্পূর্ণ অফলাইন আবেদনপত্র।",
    signLabel: "আবেদনকারী / অনুমোদিত স্বাক্ষরকারীর স্বাক্ষর",
    datePlaceLabel: "তারিখ ও স্থান",
  },
  hi: {
    title: "ईवी चार्जिंग स्टेशन परियोजना एवं स्थल आवेदन पत्र (EVCI-01)",
    subtitle: "आधिकारिक आवेदन पत्र",
    referenceLabel: "आवेदन संदर्भ संख्या",
    receiptLabel: "रसीद / UTR संख्या",
    blankNote: "हस्तलिखित विवरण के लिए पूर्ण ऑफ़लाइन आवेदन पत्र।",
    signLabel: "आवेदक / अधिकृत हस्ताक्षरकर्ता के हस्ताक्षर",
    datePlaceLabel: "दिनांक एवं स्थान",
  },
};

function createPageCanvas(width = 1240, height = 1754) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable for PDF generation");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export async function downloadApplicationPdf(
  reference: string,
  receipt?: string | null,
  lang: Lang = "en",
  values?: Record<string, string | boolean | undefined>,
) {
  const copy = PDF_COPY[lang] || PDF_COPY.en;
  const cleanRef = reference.startsWith("BLANK-") ? "EVTESTREFERENCE123" : reference;
  const W = 1240;
  const H = 1754;
  const M = 64;
  const CW = W - M * 2;

  const canvases: HTMLCanvasElement[] = [];
  let { canvas, ctx } = createPageCanvas(W, H);
  canvases.push(canvas);

  const newPage = () => {
    const next = createPageCanvas(W, H);
    canvas = next.canvas;
    ctx = next.ctx;
    canvases.push(canvas);
    return 72;
  };

  // Header on page 1
  ctx.fillStyle = "#073763";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(copy.title, M, 76);

  ctx.fillStyle = "#334155";
  ctx.font = "600 19px sans-serif";
  ctx.fillText(`${copy.referenceLabel}: ${cleanRef}`, M, 116);
  if (receipt) {
    ctx.fillText(`${copy.receiptLabel}: ${receipt}`, 640, 116);
  }
  if (!values) {
    ctx.fillStyle = "#475569";
    ctx.font = "italic 17px sans-serif";
    ctx.fillText(copy.blankNote, M, 148);
  }

  ctx.strokeStyle = "#073763";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(M, 168);
  ctx.lineTo(W - M, 168);
  ctx.stroke();

  let y = 204;

  for (const sec of pages.flat()) {
    if (y > H - 220) y = newPage();

    // Section Banner
    ctx.fillStyle = "#eef4fb";
    ctx.fillRect(M, y - 24, CW, 38);
    ctx.fillStyle = "#073763";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(`${sec.num}. ${t(sec.title, lang)}`, M + 12, y + 2);
    y += 34;

    for (const note of sec.notes) {
      ctx.fillStyle = "#475569";
      ctx.font = "italic 15px sans-serif";
      for (const ln of wrapText(ctx, t(note, lang), CW - 16)) {
        if (y > H - 100) y = newPage();
        ctx.fillText(ln, M + 8, y);
        y += 22;
      }
      y += 6;
    }

    for (const item of sec.items) {
      if (isTable(item)) {
        const tbl = item as TableItem;
        if (y > H - 240) y = newPage();
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText(tbl.headers.map((h) => t(h, lang)).join("  |  "), M + 8, y);
        y += 24;
        for (const row of tbl.rows) {
          if (y > H - 90) y = newPage();
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 1;
          ctx.strokeRect(M + 8, y - 16, CW - 16, 32);
          ctx.fillStyle = "#1e293b";
          ctx.font = "15px sans-serif";
          ctx.fillText(t(row.label, lang).slice(0, 58), M + 16, y + 5);
          ctx.fillText(`[ ${row.options.join(" / ")} ]`, M + 560, y + 5);
          y += 36;
        }
        y += 10;
      } else {
        const f = item as Field;
        if (y > H - 110) y = newPage();
        const labelText = `${t(f.label, lang)}${f.required ? " *" : ""}`;
        ctx.fillStyle = "#0f172a";
        ctx.font = "600 16px sans-serif";
        for (const ln of wrapText(ctx, labelText, CW - 16)) {
          ctx.fillText(ln, M + 8, y);
          y += 22;
        }

        const raw = values?.[f.name];
        if (f.type === "checkbox") {
          const checked = raw === true ? "✓" : " ";
          ctx.strokeStyle = "#334155";
          ctx.strokeRect(M + 10, y - 14, 18, 18);
          ctx.font = "bold 16px sans-serif";
          ctx.fillText(checked, M + 13, y + 1);
          y += 24;
        } else if (f.type === "select" && f.options) {
          ctx.fillStyle = "#334155";
          ctx.font = "15px sans-serif";
          const optsLine = f.options.map((o) => `( ${raw === o ? "●" : " "} ) ${o}`).join("   ");
          for (const ln of wrapText(ctx, optsLine, CW - 24)) {
            ctx.fillText(ln, M + 14, y);
            y += 22;
          }
          y += 6;
        } else {
          const boxH = f.type === "textarea" ? 56 : 30;
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 1;
          ctx.strokeRect(M + 8, y - 14, CW - 16, boxH);
          if (raw) {
            ctx.fillStyle = "#0f172a";
            ctx.font = "16px sans-serif";
            ctx.fillText(String(raw).slice(0, 95), M + 16, y + 7);
          }
          y += boxH + 10;
        }
      }
    }
    y += 14;
  }

  // Signature block on final page
  if (y > H - 150) y = newPage();
  y += 24;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(M + 8, y + 40);
  ctx.lineTo(M + 460, y + 40);
  ctx.moveTo(W - M - 460, y + 40);
  ctx.lineTo(W - M - 8, y + 40);
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = "600 16px sans-serif";
  ctx.fillText(copy.signLabel, M + 8, y + 66);
  ctx.fillText(copy.datePlaceLabel, W - M - 460, y + 66);

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();

  canvases.forEach((c, idx) => {
    if (idx > 0) pdf.addPage();
    pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pdfW, pdfH);
  });

  pdf.save(`EVCI-01-application-${cleanRef}.pdf`);
}
