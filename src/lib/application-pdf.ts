import { GState, jsPDF } from "jspdf";
import { isTable, pages, type Field, type TableItem } from "@/components/ev/schema";
import { t } from "@/components/ev/i18n";

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const CONTENT_BOTTOM = PAGE_HEIGHT - 16;
const LOGO_VIEWBOX = /viewBox=["'][-\d.]+\s+[-\d.]+\s+([.\d]+)\s+([.\d]+)["']/i;
const LOGO_WIDTH = 32;
const LOGO_HEIGHT = LOGO_WIDTH / (854 / 731);
const WATERMARK_WIDTH = 128;
const WATERMARK_HEIGHT = WATERMARK_WIDTH / (854 / 731);

async function loadLogoPng() {
  const response = await fetch(`${import.meta.env.BASE_URL}tapowerlogo.svg`, {
    cache: "force-cache",
  });
  if (!response.ok) {
    throw new Error("The Tata Power logo could not be loaded for the application PDF.");
  }

  const svg = await response.text();
  const viewBox = svg.match(LOGO_VIEWBOX);
  if (!viewBox) throw new Error("The Tata Power logo has an invalid SVG viewBox.");

  const width = Number(viewBox[1]);
  const height = Number(viewBox[2]);
  const svgDocument = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (svgDocument.documentElement.localName !== "svg") {
    throw new Error("The Tata Power logo could not be decoded for the application PDF.");
  }
  svgDocument.documentElement.setAttribute("width", `${width}px`);
  svgDocument.documentElement.setAttribute("height", `${height}px`);
  const highResolutionSvg = new XMLSerializer().serializeToString(svgDocument);
  const imageUrl = URL.createObjectURL(new Blob([highResolutionSvg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The application PDF logo canvas is unavailable.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

function printableText(value: string) {
  return value
    .replace(/₹/g, "INR ")
    .replace(/[×]/g, "x")
    .replace(/[–—]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7e]/g, "");
}

function addWatermark(doc: jsPDF, logoPng: string) {
  doc.setGState(new GState({ opacity: 0.25 }));
  doc.addImage(
    logoPng,
    "PNG",
    (PAGE_WIDTH - WATERMARK_WIDTH) / 2,
    (PAGE_HEIGHT - WATERMARK_HEIGHT) / 2,
    WATERMARK_WIDTH,
    WATERMARK_HEIGHT,
    "tapower-logo",
  );
  doc.setGState(new GState({ opacity: 1 }));
}

function addPageHeader(
  doc: jsPDF,
  reference: string,
  receiptReference: string | null,
  logoPng: string,
  firstPage: boolean,
) {
  doc.setTextColor(0, 0, 0);
  if (firstPage) {
    doc.addImage(logoPng, "PNG", MARGIN, 8, LOGO_WIDTH, LOGO_HEIGHT, "tapower-logo");
    const textX = MARGIN + LOGO_WIDTH + 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("EV Charging Station Project & Site Application (EVCI-01)", textX, 15);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("EV Infrastructure | Fill in by hand", textX, 22);
    doc.text(`Application reference: ${reference}`, textX, 29);
    if (receiptReference)
      doc.text(`Payment receipt: ${receiptReference}`, PAGE_WIDTH - MARGIN, 29, { align: "right" });
    doc.setFontSize(7);
    const disclaimer =
      "Independent project-intake form; not a government permit, DISCOM sanction, subsidy approval, franchise offer or guarantee of project approval.";
    doc.text(doc.splitTextToSize(disclaimer, CONTENT_WIDTH), MARGIN, 34);
    doc.setDrawColor(60, 60, 60);
    doc.line(MARGIN, 41, PAGE_WIDTH - MARGIN, 41);
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("EV Charging Station Project & Site Application (EVCI-01)", MARGIN, 11);
    doc.setFont("helvetica", "normal");
    doc.text(`Application reference: ${reference}`, PAGE_WIDTH - MARGIN, 11, { align: "right" });
    doc.setDrawColor(120, 120, 120);
    doc.line(MARGIN, 14, PAGE_WIDTH - MARGIN, 14);
  }
}

export function createApplicationPdf(
  reference: string,
  receiptReference: string | null = null,
  logoPng = "",
) {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  doc.setProperties({
    title: `EVCI-01 Application ${reference}`,
    subject: "Printable EV charging station project and site application",
    creator: "EV Infrastructure Applications",
  });

  let y = 46;
  if (logoPng) addWatermark(doc, logoPng);
  addPageHeader(doc, reference, receiptReference, logoPng, true);

  const ensureSpace = (height: number) => {
    if (y + height <= CONTENT_BOTTOM) return;
    doc.addPage();
    if (logoPng) addWatermark(doc, logoPng);
    addPageHeader(doc, reference, receiptReference, logoPng, false);
    y = 20;
  };

  const addSection = (section: (typeof pages)[number][number]) => {
    ensureSpace(12);
    doc.setFillColor(238, 241, 245);
    doc.rect(MARGIN, y - 4, CONTENT_WIDTH, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);
    doc.text(printableText(`${section.num}. ${t(section.title, "en")}`), MARGIN + 2, y + 1);
    y += 8;

    for (const note of section.notes) {
      const lines = doc.splitTextToSize(printableText(t(note, "en")), CONTENT_WIDTH);
      ensureSpace(lines.length * 3.5 + 2);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7);
      doc.text(lines, MARGIN, y);
      y += lines.length * 3.5 + 2;
    }

    for (const item of section.items) {
      if (isTable(item)) addTable(item);
      else addField(item);
    }
    y += 3;
  };

  const addField = (field: Field) => {
    const label = printableText(`${t(field.label, "en")}${field.required ? " *" : ""}`);
    if (field.type === "checkbox") {
      const lines = doc.splitTextToSize(label, CONTENT_WIDTH - 6);
      ensureSpace(lines.length * 4 + 3);
      doc.setDrawColor(0, 0, 0);
      doc.rect(MARGIN, y - 2.5, 3.5, 3.5);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text(lines, MARGIN + 6, y);
      y += lines.length * 4 + 2;
      return;
    }

    const labelLines = doc.splitTextToSize(label, CONTENT_WIDTH);
    ensureSpace(labelLines.length * 3.8 + 12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(labelLines, MARGIN, y);
    y += labelLines.length * 3.8 + 1;

    if (field.type === "select" && field.options?.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      let x = MARGIN;
      let rowY = y + 2.5;
      for (const option of field.options) {
        const lines = doc.splitTextToSize(printableText(option), CONTENT_WIDTH - 7);
        const optionWidth = Math.min(CONTENT_WIDTH, doc.getTextWidth(lines[0] ?? "") + 8);
        if (x > MARGIN && x + optionWidth > PAGE_WIDTH - MARGIN) {
          x = MARGIN;
          rowY += 5;
        }
        const pageBefore = doc.getNumberOfPages();
        ensureSpace(rowY - y + lines.length * 3.5 + 1);
        if (doc.getNumberOfPages() !== pageBefore) {
          x = MARGIN;
          rowY = y + 2.5;
        }
        doc.setDrawColor(0, 0, 0);
        doc.rect(x, rowY - 2.5, 3, 3);
        doc.text(lines, x + 5, rowY);
        if (lines.length > 1) {
          x = MARGIN;
          rowY += lines.length * 3.5 + 1;
        } else {
          x += optionWidth + 3;
        }
      }
      y = rowY + 3;
      return;
    }

    if (field.type === "textarea") {
      ensureSpace(18);
      doc.setDrawColor(95, 95, 95);
      for (let line = 0; line < 3; line += 1) {
        const lineY = y + 4 + line * 5;
        doc.line(MARGIN, lineY, PAGE_WIDTH - MARGIN, lineY);
      }
      y += 19;
      return;
    }

    doc.setDrawColor(95, 95, 95);
    doc.line(MARGIN, y + 5, PAGE_WIDTH - MARGIN, y + 5);
    y += 12;
  };

  const addTable = (table: TableItem) => {
    const columnCount = Math.max(1, table.headers.length);
    const columnWidth = CONTENT_WIDTH / columnCount;
    const drawRow = (values: string[], header: boolean) => {
      doc.setFont("helvetica", header ? "bold" : "normal");
      doc.setFontSize(header ? 6.5 : 7);
      const cells = values.map((value) =>
        doc.splitTextToSize(printableText(value), columnWidth - 2),
      );
      const rowHeight = Math.max(
        header ? 9 : 11,
        Math.max(...cells.map((lines) => lines.length)) * 3.3 + 3,
      );
      ensureSpace(rowHeight);
      let x = MARGIN;
      for (const lines of cells) {
        doc.setDrawColor(0, 0, 0);
        doc.rect(x, y, columnWidth, rowHeight);
        if (lines.length) doc.text(lines, x + 1, y + 3.5);
        x += columnWidth;
      }
      y += rowHeight;
    };

    drawRow(
      table.headers.map((header) => t(header, "en")),
      true,
    );
    for (const row of table.rows) {
      drawRow([t(row.label, "en"), ...table.headers.slice(1).map(() => "")], false);
    }
  };

  for (const section of pages.flat()) addSection(section);

  ensureSpace(25);
  doc.setDrawColor(0, 0, 0);
  const signatureWidth = (CONTENT_WIDTH - 12) / 2;
  doc.line(MARGIN, y + 8, MARGIN + signatureWidth, y + 8);
  doc.line(MARGIN + signatureWidth + 12, y + 8, PAGE_WIDTH - MARGIN, y + 8);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("Signature of applicant", MARGIN, y + 13);
  doc.text("Date & place", MARGIN + signatureWidth + 12, y + 13);

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(160, 160, 160);
    doc.line(MARGIN, PAGE_HEIGHT - 11, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text("EVCI-01 | EV Infrastructure", MARGIN, PAGE_HEIGHT - 6);
    doc.text(`Page ${page} of ${pageCount}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 6, {
      align: "right",
    });
  }

  return doc;
}

export async function downloadApplicationPdf(
  reference: string,
  receiptReference: string | null = null,
) {
  const filenameReference = reference.replace(/[^A-Z0-9-]/gi, "");
  const logoPng = await loadLogoPng();
  createApplicationPdf(reference, receiptReference, logoPng).save(
    `EVCI-01-application-${filenameReference}.pdf`,
  );
}
