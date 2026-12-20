import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { QUOTATION_STATUS_LABELS, type QuotationRecord } from "@/types/domain";
import { formatInr } from "./calculations";

// QuotePilot corporate palette (RGB)
const COLOR_NAVY: [number, number, number] = [15, 23, 42]; // #0F172A
const COLOR_SLATE: [number, number, number] = [51, 65, 85]; // #334155
const COLOR_MUTED: [number, number, number] = [100, 116, 139]; // #64748B
const COLOR_BORDER: [number, number, number] = [226, 232, 240]; // #E2E8F0
const COLOR_SURFACE: [number, number, number] = [248, 250, 252]; // #F8FAFC
const COLOR_ACCENT: [number, number, number] = [79, 70, 229]; // #4F46E5
const COLOR_ACCENT_SOFT: [number, number, number] = [238, 242, 255]; // #EEF2FF

function cleanOptional(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "not provided") return null;
  return trimmed;
}

function formatSpecLabel(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return dateStr;
  return `${match[3]} ${months[monthIdx]} ${match[1]}`;
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    if (typeof fetch === "undefined" || typeof FileReader === "undefined") {
      return null;
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function formatTaxModeLabel(taxMode: QuotationRecord["tax_mode"]): string {
  return taxMode === "cgst_sgst"
    ? "Intra-State (CGST + SGST)"
    : "Inter-State (IGST)";
}

/**
 * Builds the redesigned corporate B2B Quotation jsPDF document using saved snapshots.
 * Never recomputes financial totals; always renders persisted values.
 */
export async function buildQuotationPdfDocument(
  quotation: QuotationRecord
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 182mm
  const footerReserve = 18;
  const maxContentY = pageHeight - footerReserve;

  const biz = quotation.business_snapshot;
  const cust = quotation.customer_snapshot;

  // Restrained top brand accent bar
  doc.setFillColor(...COLOR_ACCENT);
  doc.rect(0, 0, pageWidth, 2.5, "F");

  let y = 13;

  // Optional logo
  let logoDrawn = false;
  const logoUrl = cleanOptional(biz.logo_url);
  if (logoUrl) {
    const dataUrl = await loadImageAsDataUrl(logoUrl);
    if (dataUrl) {
      try {
        doc.addImage(dataUrl, "PNG", margin, y - 1, 16, 16, undefined, "FAST");
        logoDrawn = true;
      } catch {
        // Ignore unsupported image formats safely
      }
    }
  }

  // Left: Business identity
  const bizX = logoDrawn ? margin + 20 : margin;
  const bizMaxWidth = logoDrawn ? 88 : 108;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(...COLOR_NAVY);
  const bizName = cleanOptional(biz.name) ?? "Wholesale Supplier";
  const bizNameLines = doc.splitTextToSize(bizName, bizMaxWidth);
  doc.text(bizNameLines, bizX, y + 3);
  let bizY = y + 3 + (bizNameLines.length - 1) * 5.2 + 4.8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_SLATE);

  const bizAddress = cleanOptional(biz.address);
  if (bizAddress) {
    const addrLines = doc.splitTextToSize(bizAddress, bizMaxWidth);
    doc.text(addrLines, bizX, bizY);
    bizY += addrLines.length * 3.8;
  }

  const bizContact = [cleanOptional(biz.phone), cleanOptional(biz.email)]
    .filter(Boolean)
    .join("  |  ");
  if (bizContact) {
    doc.text(bizContact, bizX, bizY);
    bizY += 3.8;
  }

  const bizGstin = cleanOptional(biz.gstin);
  if (bizGstin) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLOR_NAVY);
    doc.text(`GSTIN: ${bizGstin}`, bizX, bizY);
    bizY += 3.8;
  }

  // Right: QUOTATION header & metadata
  const metaRightX = pageWidth - margin;
  const metaLabelX = pageWidth - margin - 62;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...COLOR_ACCENT);
  doc.text("QUOTATION", metaRightX, y + 3, { align: "right" });

  let metaY = y + 9;
  const statusLabel =
    QUOTATION_STATUS_LABELS[quotation.status] ?? quotation.status.toUpperCase();

  const metaRows: [string, string][] = [
    ["Quotation No.", quotation.quotation_number],
    ["Date", formatDisplayDate(quotation.quotation_date)],
    ["Valid Until", formatDisplayDate(quotation.valid_until)],
    ["Status", statusLabel],
  ];

  doc.setFontSize(8);
  metaRows.forEach(([label, value]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLOR_MUTED);
    doc.text(label, metaLabelX, metaY);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLOR_NAVY);
    doc.text(value, metaRightX, metaY, { align: "right" });
    metaY += 4.3;
  });

  y = Math.max(bizY, metaY) + 3;

  // Header divider
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.35);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // BILL TO / SHIP TO balanced cards
  const cardGap = 6;
  const cardWidth = (contentWidth - cardGap) / 2;
  const cardPadX = 4;
  const cardTextWidth = cardWidth - cardPadX * 2;

  const billName = cleanOptional(cust.display_name) ?? "Customer";
  const billAddress = cleanOptional(cust.billing_address);
  const shipAddress = cleanOptional(cust.shipping_address);
  const sameAsBilling =
    Boolean(billAddress && shipAddress) &&
    billAddress!.toLowerCase() === shipAddress!.toLowerCase();

  const billDetailLines: string[] = [];
  const contactPerson = cleanOptional(cust.contact_person);
  if (contactPerson) billDetailLines.push(`Attn: ${contactPerson}`);
  if (billAddress) billDetailLines.push(billAddress);
  const custGstin = cleanOptional(cust.gstin);
  if (custGstin) billDetailLines.push(`GSTIN: ${custGstin}`);
  const custPhone = cleanOptional(cust.phone);
  if (custPhone) billDetailLines.push(`Phone: ${custPhone}`);
  const custEmail = cleanOptional(cust.email);
  if (custEmail) billDetailLines.push(`Email: ${custEmail}`);

  const shipDetailLines: string[] = [];
  if (sameAsBilling) {
    shipDetailLines.push("Same as billing address");
  } else if (shipAddress) {
    shipDetailLines.push(shipAddress);
  }
  const placeOfSupply = cleanOptional(quotation.place_of_supply);
  if (placeOfSupply) {
    shipDetailLines.push(`Place of Supply: ${placeOfSupply}`);
  }
  const paymentTerms = cleanOptional(quotation.payment_terms_snapshot);
  if (paymentTerms) {
    shipDetailLines.push(`Payment Terms: ${paymentTerms}`);
  }
  shipDetailLines.push(`Tax Treatment: ${formatTaxModeLabel(quotation.tax_mode)}`);

  const wrappedBill = doc.splitTextToSize(
    billDetailLines.join("\n"),
    cardTextWidth
  );
  const wrappedShip = doc.splitTextToSize(
    shipDetailLines.join("\n"),
    cardTextWidth
  );

  const cardHeaderHeight = 11.5;
  const maxLines = Math.max(wrappedBill.length, wrappedShip.length, 1);
  const cardHeight = cardHeaderHeight + maxLines * 3.8 + 4.5;

  // Draw cards
  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(margin, y, cardWidth, cardHeight, 1.5, 1.5, "FD");
  doc.roundedRect(
    margin + cardWidth + cardGap,
    y,
    cardWidth,
    cardHeight,
    1.5,
    1.5,
    "FD"
  );

  // Card titles
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_ACCENT);
  doc.text("BILL TO", margin + cardPadX, y + 5.2);
  doc.text("SHIP TO", margin + cardWidth + cardGap + cardPadX, y + 5.2);

  // Card primary names
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.2);
  doc.setTextColor(...COLOR_NAVY);
  doc.text(billName, margin + cardPadX, y + 9.8, { maxWidth: cardTextWidth });
  doc.text(
    sameAsBilling ? billName : billName,
    margin + cardWidth + cardGap + cardPadX,
    y + 9.8,
    { maxWidth: cardTextWidth }
  );

  // Card details
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR_SLATE);
  doc.text(wrappedBill, margin + cardPadX, y + 14);
  doc.text(wrappedShip, margin + cardWidth + cardGap + cardPadX, y + 14);

  y += cardHeight + 7;

  // Product Table
  const items = quotation.items ?? [];
  const tableBody = items.map((item, idx) => {
    const specEntries = Object.entries(item.specifications_snapshot ?? {}).filter(
      ([, v]) => v !== undefined && v !== null && String(v).trim() !== ""
    );
    const specLine = specEntries
      .map(([k, v]) => `${formatSpecLabel(k)}: ${v}`)
      .join("  |  ");

    const titleLine = item.product_name_snapshot || "Product";
    const subLines: string[] = [];
    if (cleanOptional(item.variant_description_snapshot)) {
      subLines.push(item.variant_description_snapshot!.trim());
    }
    if (specLine) {
      subLines.push(specLine);
    }

    const combinedDesc =
      subLines.length > 0 ? `${titleLine}\n${subLines.join("\n")}` : titleLine;

    return [
      String(idx + 1),
      combinedDesc,
      item.sku_snapshot || "-",
      String(item.quantity),
      item.unit_snapshot || "pcs",
      formatInr(Number(item.unit_price)),
      `${Number(item.item_discount_percentage)}%`,
      `${Number(item.gst_rate)}%`,
      formatInr(Number(item.total_amount)),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: footerReserve + 4 },
    showHead: "everyPage",
    rowPageBreak: "avoid",
    head: [
      ["#", "Product & Specifications", "SKU", "Qty", "Unit", "Rate", "Disc", "GST", "Total"],
    ],
    body: tableBody,
    styles: {
      font: "helvetica",
      fontSize: 7.7,
      cellPadding: { top: 2.8, bottom: 2.8, left: 2, right: 2 },
      textColor: COLOR_SLATE,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      valign: "top",
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: COLOR_NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.6,
      halign: "left",
      cellPadding: { top: 3.2, bottom: 3.2, left: 2, right: 2 },
    },
    alternateRowStyles: {
      fillColor: [252, 253, 255],
    },
    columnStyles: {
      0: { cellWidth: 7, halign: "center", textColor: COLOR_MUTED },
      1: { cellWidth: "auto", textColor: COLOR_NAVY },
      2: { cellWidth: 28, fontSize: 6.9, textColor: COLOR_SLATE },
      3: { cellWidth: 10, halign: "right" },
      4: { cellWidth: 11, halign: "left" },
      5: { cellWidth: 21.5, halign: "right" },
      6: { cellWidth: 10.5, halign: "right" },
      7: { cellWidth: 10.5, halign: "right" },
      8: { cellWidth: 24, halign: "right", fontStyle: "bold", textColor: COLOR_NAVY },
    },
    didParseCell(data) {
      if (data.section === "head" && [3, 5, 6, 7, 8].includes(data.column.index)) {
        data.cell.styles.halign = "right";
      }
      if (data.section === "head" && data.column.index === 0) {
        data.cell.styles.halign = "center";
      }
    },
  });

  const docWithTable = doc as jsPDF & { lastAutoTable?: { finalY: number } };
  let afterTableY = (docWithTable.lastAutoTable?.finalY ?? y + 20) + 7;

  // Build Financial Summary rows (strictly from saved snapshot values)
  const summaryRows: [string, string][] = [
    ["Subtotal", formatInr(Number(quotation.subtotal))],
  ];
  if (Number(quotation.item_discount_total) > 0) {
    summaryRows.push([
      "Item Discounts",
      `- ${formatInr(Number(quotation.item_discount_total))}`,
    ]);
  }
  if (Number(quotation.customer_discount_amount) > 0) {
    summaryRows.push([
      `Customer Discount (${quotation.customer_discount_percentage}%)`,
      `- ${formatInr(Number(quotation.customer_discount_amount))}`,
    ]);
  }
  if (Number(quotation.additional_discount) > 0) {
    summaryRows.push([
      "Additional Discount",
      `- ${formatInr(Number(quotation.additional_discount))}`,
    ]);
  }
  summaryRows.push([
    "Taxable Amount",
    formatInr(Number(quotation.taxable_amount)),
  ]);
  if (quotation.tax_mode === "cgst_sgst") {
    summaryRows.push(["CGST", formatInr(Number(quotation.cgst_amount))]);
    summaryRows.push(["SGST", formatInr(Number(quotation.sgst_amount))]);
  } else {
    summaryRows.push(["IGST", formatInr(Number(quotation.igst_amount))]);
  }
  if (Number(quotation.shipping_charges) > 0) {
    summaryRows.push([
      "Shipping Charges",
      formatInr(Number(quotation.shipping_charges)),
    ]);
  }
  if (Number(quotation.adjustment_amount) !== 0) {
    summaryRows.push([
      "Adjustment",
      formatInr(Number(quotation.adjustment_amount)),
    ]);
  }

  const summaryBoxWidth = 82;
  const summaryX = pageWidth - margin - summaryBoxWidth;
  const summaryRowHeight = 5.2;
  const grandTotalHeight = 9.5;
  const summaryTotalHeight = summaryRows.length * summaryRowHeight + grandTotalHeight + 5;

  if (afterTableY + summaryTotalHeight > maxContentY) {
    doc.addPage();
    afterTableY = 18;
  }

  // Optional left bank details block beside summary when available
  const bankName = cleanOptional(biz.bank_name);
  const bankAcc = cleanOptional(biz.bank_account_number);
  const bankIfsc = cleanOptional(biz.bank_ifsc);
  if (bankName || bankAcc || bankIfsc) {
    const bankLines: string[] = [];
    if (bankName) bankLines.push(`Bank: ${bankName}`);
    if (bankAcc) bankLines.push(`Account No.: ${bankAcc}`);
    if (bankIfsc) bankLines.push(`IFSC: ${bankIfsc}`);

    const bankBoxWidth = contentWidth - summaryBoxWidth - 8;
    const bankBoxHeight = 9 + bankLines.length * 4;
    doc.setFillColor(...COLOR_SURFACE);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, afterTableY, bankBoxWidth, bankBoxHeight, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_ACCENT);
    doc.text("BANK DETAILS", margin + 4, afterTableY + 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(...COLOR_SLATE);
    doc.text(bankLines, margin + 4, afterTableY + 9.5);
  }

  // Right-aligned Summary Card
  let sy = afterTableY;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(summaryX, sy, summaryBoxWidth, summaryTotalHeight, 1.5, 1.5, "FD");

  sy += 5.2;
  doc.setFontSize(8);
  summaryRows.forEach(([label, val]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLOR_MUTED);
    doc.text(label, summaryX + 4, sy);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLOR_NAVY);
    doc.text(val, pageWidth - margin - 4, sy, { align: "right" });
    sy += summaryRowHeight;
  });

  // Grand Total Highlight Band
  const gtY = sy - 1;
  doc.setFillColor(...COLOR_ACCENT_SOFT);
  doc.rect(summaryX, gtY, summaryBoxWidth, grandTotalHeight, "F");
  doc.setFillColor(...COLOR_ACCENT);
  doc.rect(summaryX, gtY, 1.8, grandTotalHeight, "F");
  doc.setDrawColor(...COLOR_BORDER);
  doc.line(summaryX, gtY, pageWidth - margin, gtY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_NAVY);
  doc.text("GRAND TOTAL", summaryX + 5, gtY + 6.2);

  doc.setFontSize(10);
  doc.setTextColor(...COLOR_ACCENT);
  doc.text(
    formatInr(Number(quotation.grand_total)),
    pageWidth - margin - 4,
    gtY + 6.2,
    { align: "right" }
  );

  // Notes, Terms & Conditions (left column) + Authorized Signatory (right side)
  const summaryEndPage = doc.getNumberOfPages();
  const summaryBottomY = afterTableY + summaryTotalHeight;
  let sectionY = summaryBottomY + 6;
  const sigColWidth = 58;
  const notesColWidth = contentWidth - sigColWidth - 8;

  const notesText = cleanOptional(quotation.notes);
  if (notesText) {
    const noteLines = doc.splitTextToSize(notesText, notesColWidth);
    const neededHeight = 7 + noteLines.length * 3.8;
    if (sectionY + Math.min(neededHeight, 22) > maxContentY) {
      doc.addPage();
      sectionY = 18;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...COLOR_ACCENT);
    doc.text("NOTES", margin, sectionY);
    sectionY += 4.2;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(...COLOR_SLATE);
    for (const line of noteLines) {
      if (sectionY + 3.8 > maxContentY) {
        doc.addPage();
        sectionY = 18;
      }
      doc.text(line, margin, sectionY);
      sectionY += 3.8;
    }
    sectionY += 4;
  }

  const termsText = cleanOptional(quotation.terms_and_conditions);
  if (termsText) {
    const termLines = doc.splitTextToSize(termsText, notesColWidth);
    const neededHeight = 7 + termLines.length * 3.7;
    if (sectionY + Math.min(neededHeight, 22) > maxContentY) {
      doc.addPage();
      sectionY = 18;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...COLOR_ACCENT);
    doc.text("TERMS & CONDITIONS", margin, sectionY);
    sectionY += 4.2;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...COLOR_SLATE);
    for (const line of termLines) {
      if (sectionY + 3.7 > maxContentY) {
        doc.addPage();
        sectionY = 18;
      }
      doc.text(line, margin, sectionY);
      sectionY += 3.7;
    }
    sectionY += 4;
  }

  // Authorized Signatory block (kept on right column beside Notes/Terms if on same page,
  // or bottom-right of current page after overflow)
  const sigBlockHeight = 20;
  const stayedOnSummaryPage = doc.getNumberOfPages() === summaryEndPage;
  let sigY = stayedOnSummaryPage
    ? Math.max(summaryBottomY + 8, maxContentY - 22)
    : Math.max(sectionY + 4, maxContentY - 22);
  if (sigY + sigBlockHeight > maxContentY) {
    doc.addPage();
    sigY = 20;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(`For ${bizName}`, pageWidth - margin, sigY, { align: "right" });

  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.35);
  doc.line(pageWidth - margin - 54, sigY + 13, pageWidth - margin, sigY + 13);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR_NAVY);
  doc.text("Authorized Signatory", pageWidth - margin, sigY + 17.5, {
    align: "right",
  });

  // Running footer & page numbers on EVERY page
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    const footerLineY = pageHeight - 12;

    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.line(margin, footerLineY, pageWidth - margin, footerLineY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR_MUTED);
    doc.text(
      `${bizName}  |  ${quotation.quotation_number}`,
      margin,
      footerLineY + 4.5
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - margin,
      footerLineY + 4.5,
      { align: "right" }
    );
  }

  return doc;
}

/**
 * Generates and downloads the corporate B2B quotation PDF in the browser.
 */
export async function generateQuotationPdf(
  quotation: QuotationRecord
): Promise<void> {
  const doc = await buildQuotationPdfDocument(quotation);
  doc.save(`${quotation.quotation_number}.pdf`);
}
