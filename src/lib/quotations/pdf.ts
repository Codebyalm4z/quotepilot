import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { QuotationRecord } from "@/types/domain";
import { formatInr } from "./calculations";

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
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

/**
 * Generates and downloads a professional B2B quotation PDF using saved snapshots.
 */
export async function generateQuotationPdf(quotation: QuotationRecord): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const biz = quotation.business_snapshot;
  const cust = quotation.customer_snapshot;

  let y = 16;

  // Header: Optional Business Logo + Business Name
  if (biz.logo_url) {
    const dataUrl = await loadImageAsDataUrl(biz.logo_url);
    if (dataUrl) {
      try {
        doc.addImage(dataUrl, "PNG", margin, y - 2, 18, 18);
      } catch {
        // Ignore unsupported image encoding
      }
    }
  }

  const textStartX = biz.logo_url ? margin + 22 : margin;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(biz.name || "Wholesale Supplier", textStartX, y + 3);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const bizLines: string[] = [];
  if (biz.address) bizLines.push(biz.address);
  if (biz.gstin) bizLines.push(`GSTIN: ${biz.gstin}`);
  if (biz.phone || biz.email) {
    bizLines.push([biz.phone, biz.email].filter(Boolean).join(" | "));
  }
  doc.text(bizLines, textStartX, y + 8);

  // Right side: QUOTATION title & metadata
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(67, 56, 202);
  doc.text("QUOTATION", pageWidth - margin, y + 3, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`No: ${quotation.quotation_number}`, pageWidth - margin, y + 9, {
    align: "right",
  });
  doc.text(`Date: ${quotation.quotation_date}`, pageWidth - margin, y + 14, {
    align: "right",
  });
  doc.text(`Valid Until: ${quotation.valid_until}`, pageWidth - margin, y + 19, {
    align: "right",
  });

  y = Math.max(y + 26, y + 8 + bizLines.length * 4.2);

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Customer Billing & Shipping Blocks
  const colWidth = (pageWidth - margin * 2 - 8) / 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text("BILL TO", margin, y);
  doc.text("SHIP TO", margin + colWidth + 8, y);
  y += 4.5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(cust.display_name || "Customer", margin, y);
  doc.text(cust.display_name || "Customer", margin + colWidth + 8, y);
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);

  const billLines = doc.splitTextToSize(
    [
      cust.contact_person ? `Attn: ${cust.contact_person}` : null,
      cust.billing_address,
      cust.gstin ? `GSTIN: ${cust.gstin}` : null,
      `Phone: ${cust.phone}`,
    ]
      .filter(Boolean)
      .join("\n"),
    colWidth
  );
  const shipLines = doc.splitTextToSize(
    [
      cust.shipping_address,
      quotation.place_of_supply
        ? `Place of Supply: ${quotation.place_of_supply}`
        : null,
      quotation.payment_terms_snapshot
        ? `Payment Terms: ${quotation.payment_terms_snapshot}`
        : null,
    ]
      .filter(Boolean)
      .join("\n"),
    colWidth
  );

  doc.text(billLines, margin, y);
  doc.text(shipLines, margin + colWidth + 8, y);

  y += Math.max(billLines.length, shipLines.length) * 4 + 6;

  // Items Table with repeated header on multi-page quotes
  const items = quotation.items ?? [];
  const tableBody = items.map((item, idx) => {
    const specs = Object.entries(item.specifications_snapshot ?? {})
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ");
    const descParts = [
      item.product_name_snapshot,
      item.variant_description_snapshot,
      specs ? `(${specs})` : null,
    ].filter(Boolean);

    return [
      String(idx + 1),
      descParts.join("\n"),
      item.sku_snapshot,
      `${item.quantity} ${item.unit_snapshot}`,
      formatInr(item.unit_price),
      `${item.item_discount_percentage}%`,
      `${item.gst_rate}%`,
      formatInr(item.total_amount),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    showHead: "everyPage",
    head: [["#", "Product & Specifications", "SKU", "Qty", "Rate", "Disc", "GST", "Total"]],
    body: tableBody,
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    columnStyles: {
      0: { cellWidth: 8 },
      2: { cellWidth: 24 },
      3: { cellWidth: 18 },
      4: { cellWidth: 24, halign: "right" },
      5: { cellWidth: 12, halign: "right" },
      6: { cellWidth: 12, halign: "right" },
      7: { cellWidth: 26, halign: "right" },
    },
  });

  const docWithTable = doc as jsPDF & { lastAutoTable?: { finalY: number } };
  let afterTableY = (docWithTable.lastAutoTable?.finalY ?? y + 20) + 8;

  // Ensure summary fits cleanly on current page or add page
  if (afterTableY > 235) {
    doc.addPage();
    afterTableY = 20;
  }

  // Summary Box (Right-aligned)
  const summaryX = pageWidth - margin - 78;
  const summaryRows: [string, string][] = [
    ["Subtotal", formatInr(quotation.subtotal)],
  ];
  if (Number(quotation.item_discount_total) > 0) {
    summaryRows.push([
      "Item Discounts",
      `- ${formatInr(quotation.item_discount_total)}`,
    ]);
  }
  if (Number(quotation.customer_discount_amount) > 0) {
    summaryRows.push([
      `Customer Discount (${quotation.customer_discount_percentage}%)`,
      `- ${formatInr(quotation.customer_discount_amount)}`,
    ]);
  }
  if (Number(quotation.additional_discount) > 0) {
    summaryRows.push([
      "Additional Discount",
      `- ${formatInr(quotation.additional_discount)}`,
    ]);
  }
  summaryRows.push(["Taxable Amount", formatInr(quotation.taxable_amount)]);
  if (quotation.tax_mode === "cgst_sgst") {
    summaryRows.push(["CGST", formatInr(quotation.cgst_amount)]);
    summaryRows.push(["SGST", formatInr(quotation.sgst_amount)]);
  } else {
    summaryRows.push(["IGST", formatInr(quotation.igst_amount)]);
  }
  if (Number(quotation.shipping_charges) > 0) {
    summaryRows.push(["Shipping Charges", formatInr(quotation.shipping_charges)]);
  }
  if (Number(quotation.adjustment_amount) !== 0) {
    summaryRows.push(["Adjustment", formatInr(quotation.adjustment_amount)]);
  }

  doc.setFontSize(8.5);
  summaryRows.forEach(([label, val]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(label, summaryX, afterTableY);
    doc.setTextColor(15, 23, 42);
    doc.text(val, pageWidth - margin, afterTableY, { align: "right" });
    afterTableY += 5;
  });

  // Grand Total Highlight
  doc.setFillColor(241, 245, 249);
  doc.rect(summaryX - 2, afterTableY - 1, 80, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("GRAND TOTAL", summaryX, afterTableY + 4.5);
  doc.text(formatInr(quotation.grand_total), pageWidth - margin, afterTableY + 4.5, {
    align: "right",
  });

  // Terms, Notes & Signatory
  let footerY = afterTableY + 14;
  if (footerY > 255) {
    doc.addPage();
    footerY = 20;
  }

  if (quotation.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text("Notes", margin, footerY);
    footerY += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(quotation.notes, 105);
    doc.text(noteLines, margin, footerY);
    footerY += noteLines.length * 4 + 4;
  }

  if (quotation.terms_and_conditions) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text("Terms & Conditions", margin, footerY);
    footerY += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    const termsLines = doc.splitTextToSize(quotation.terms_and_conditions, 110);
    doc.text(termsLines, margin, footerY);
  }

  // Authorized Signatory
  const sigY = Math.max(footerY + 10, 260);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`For ${biz.name}`, pageWidth - margin, sigY, { align: "right" });
  doc.line(pageWidth - margin - 45, sigY + 12, pageWidth - margin, sigY + 12);
  doc.text("Authorized Signatory", pageWidth - margin, sigY + 16, {
    align: "right",
  });

  doc.save(`${quotation.quotation_number}.pdf`);
}
