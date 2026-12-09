import PDFDocument from 'pdfkit';
import { formatDateIN, formatDateTimeIN, formatPhoneDisplay } from '@fitledger/shared';

function formatPdfAmount(amount: number, currency = 'INR'): string {
  const prefix = currency === 'INR' ? 'INR ' : `${currency} `;
  return `${prefix}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface ReceiptPdfInput {
  gym: {
    name: string;
    phone: string | null;
    email: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    gstNumber: string | null;
    currency: string;
    timezone: string;
  };
  payment: {
    receiptNumber: string;
    type: 'PAYMENT' | 'REFUND';
    amount: number;
    paymentDate: Date;
    paymentMethod: string;
    transactionReference: string | null;
    status: string;
    notes: string | null;
    recordedByName: string;
  };
  member: {
    memberCode: string;
    fullName: string;
    phone: string;
    email: string | null;
  };
  membership: {
    planName: string;
    startDate: string;
    expiryDate: string;
    finalAmount: number;
    paidAmount: number;
    outstandingBalance: number;
    paymentStatus: string;
  };
}

export async function generatePaymentReceiptPdf(data: ReceiptPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const navy = '#17243A';
    const charcoal = '#111827';
    const muted = '#6B7280';

    // Header
    doc.font('Helvetica-Bold').fontSize(18).fillColor(navy).text(data.gym.name);
    const addrParts = [data.gym.addressLine1, data.gym.city, data.gym.state, data.gym.postalCode]
      .filter(Boolean)
      .join(', ');
    if (addrParts) {
      doc.font('Helvetica').fontSize(9.5).fillColor(muted).text(addrParts);
    }
    const contactLine = [
      data.gym.phone ? `Phone: ${formatPhoneDisplay(data.gym.phone)}` : null,
      data.gym.email ? `Email: ${data.gym.email}` : null,
      data.gym.gstNumber ? `GSTIN: ${data.gym.gstNumber}` : null,
    ]
      .filter(Boolean)
      .join('  |  ');
    if (contactLine) {
      doc.fontSize(9).fillColor(muted).text(contactLine);
    }

    doc.moveDown(1);
    doc
      .strokeColor('#E5E7EB')
      .lineWidth(1)
      .moveTo(48, doc.y)
      .lineTo(547, doc.y)
      .stroke();
    doc.moveDown(1);

    // Receipt title & meta
    const title = data.payment.type === 'REFUND' ? 'REFUND VOUCHER' : 'PAYMENT RECEIPT';
    doc.font('Helvetica-Bold').fontSize(13).fillColor(navy).text(title);
    doc.moveDown(0.5);

    doc.font('Helvetica').fontSize(10).fillColor(charcoal);
    doc.text(`Receipt No: ${data.payment.receiptNumber}`);
    doc.text(`Date: ${formatDateTimeIN(data.payment.paymentDate, data.gym.timezone)}`);
    doc.text(`Status: ${data.payment.status}`);
    doc.text(`Payment Method: ${data.payment.paymentMethod.replaceAll('_', ' ')}`);
    if (data.payment.transactionReference) {
      doc.text(`Reference / UTR: ${data.payment.transactionReference}`);
    }

    doc.moveDown(1);

    // Member box
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(navy).text('Billed To');
    doc.font('Helvetica').fontSize(10).fillColor(charcoal);
    doc.text(`${data.member.fullName} (${data.member.memberCode})`);
    doc.text(`Phone: ${formatPhoneDisplay(data.member.phone)}`);
    if (data.member.email) {
      doc.text(`Email: ${data.member.email}`);
    }

    doc.moveDown(1);

    // Line Item Summary
    const tableTop = doc.y;
    doc.rect(48, tableTop, 499, 24).fill('#EEF2F7');
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(navy)
      .text('Description', 58, tableTop + 7)
      .text('Amount', 420, tableTop + 7, { width: 115, align: 'right' });

    const rowY = tableTop + 32;
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(charcoal)
      .text(`${data.membership.planName} Membership`, 58, rowY);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(muted)
      .text(
        `Validity: ${formatDateIN(data.membership.startDate)} to ${formatDateIN(data.membership.expiryDate)}`,
        58,
        rowY + 14,
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(charcoal)
      .text(
        `${data.payment.type === 'REFUND' ? '-' : ''}${formatPdfAmount(data.payment.amount, data.gym.currency)}`,
        420,
        rowY + 4,
        { width: 115, align: 'right' },
      );

    doc.y = rowY + 40;
    doc
      .strokeColor('#E5E7EB')
      .moveTo(48, doc.y)
      .lineTo(547, doc.y)
      .stroke();
    doc.moveDown(0.8);

    // Balance breakdown
    doc.font('Helvetica').fontSize(9.5).fillColor(muted);
    doc.text(
      `Total Plan Amount: ${formatPdfAmount(data.membership.finalAmount, data.gym.currency)}`,
      { align: 'right' },
    );
    doc.text(
      `Total Paid to Date: ${formatPdfAmount(data.membership.paidAmount, data.gym.currency)}`,
      { align: 'right' },
    );
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(data.membership.outstandingBalance > 0 ? '#B45309' : '#15803D')
      .text(
        `Outstanding Balance: ${formatPdfAmount(data.membership.outstandingBalance, data.gym.currency)} (${data.membership.paymentStatus})`,
        { align: 'right' },
      );

    if (data.payment.notes) {
      doc.moveDown(1);
      doc.font('Helvetica').fontSize(9).fillColor(muted).text(`Notes: ${data.payment.notes}`);
    }

    doc.moveDown(2);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(muted)
      .text(`Recorded by: ${data.payment.recordedByName}  •  Generated by GymPulse`, {
        align: 'center',
      });

    doc.end();
  });
}

export interface ReportPdfInput {
  gymName: string;
  currency: string;
  timezone: string;
  title: string;
  fromIso: string;
  toIso: string;
  summary: {
    totalActiveMembers: number;
    newRegistrations: number;
    expiredMemberships: number;
    expiringSoon: number;
    paymentsCollectedToday: number;
    pendingPaymentsAmount: number;
    pendingPaymentsCount: number;
    totalRevenue: number;
    totalRefunds: number;
  };
  methodBreakdown: Array<{ method: string; amount: number; count: number }>;
  transactions: Array<{
    receiptNumber: string;
    memberName: string;
    memberCode: string;
    planName: string;
    type: string;
    method: string;
    amount: number;
    paymentDate: Date;
  }>;
}

export async function generateReportPdf(data: ReportPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const navy = '#17243A';
    const charcoal = '#111827';
    const muted = '#6B7280';

    doc.font('Helvetica-Bold').fontSize(17).fillColor(navy).text(data.gymName);
    doc.font('Helvetica').fontSize(11).fillColor(charcoal).text(data.title);
    doc
      .fontSize(9.5)
      .fillColor(muted)
      .text(`Period: ${formatDateIN(data.fromIso)} to ${formatDateIN(data.toIso)}  •  Timezone: ${data.timezone}`);
    doc.moveDown(1);

    doc.font('Helvetica-Bold').fontSize(11).fillColor(navy).text('Key Metrics');
    doc.moveDown(0.4);
    const metrics = [
      ['Total Active Members', String(data.summary.totalActiveMembers)],
      ['New Registrations', String(data.summary.newRegistrations)],
      ['Expiring Soon', String(data.summary.expiringSoon)],
      ['Expired Memberships', String(data.summary.expiredMemberships)],
      ['Payments Collected Today', formatPdfAmount(data.summary.paymentsCollectedToday, data.currency)],
      ['Period Net Revenue', formatPdfAmount(data.summary.totalRevenue, data.currency)],
      ['Period Refunds', formatPdfAmount(data.summary.totalRefunds, data.currency)],
      [
        'Pending Dues',
        `${formatPdfAmount(data.summary.pendingPaymentsAmount, data.currency)} (${data.summary.pendingPaymentsCount} accounts)`,
      ],
    ];

    doc.font('Helvetica').fontSize(9.5).fillColor(charcoal);
    for (const [k, v] of metrics) {
      doc.text(`${k}: `, { continued: true }).font('Helvetica-Bold').text(v!).font('Helvetica');
    }

    doc.moveDown(1);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(navy).text('Collection by Payment Method');
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(9.5).fillColor(charcoal);
    if (data.methodBreakdown.length === 0) {
      doc.fillColor(muted).text('No collections recorded in this period.');
    } else {
      for (const item of data.methodBreakdown) {
        doc.text(
          `${item.method.replaceAll('_', ' ')}: ${formatPdfAmount(item.amount, data.currency)} (${item.count} txns)`,
        );
      }
    }

    doc.moveDown(1);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(navy).text('Transactions');
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(8.5).fillColor(charcoal);

    if (data.transactions.length === 0) {
      doc.fillColor(muted).text('No transactions in selected period.');
    } else {
      for (const tx of data.transactions.slice(0, 100)) {
        const sign = tx.type === 'REFUND' ? '-' : '+';
        doc.text(
          `${tx.receiptNumber} | ${formatDateIN(tx.paymentDate)} | ${tx.memberName} (${tx.memberCode}) | ${tx.planName} | ${tx.method} | ${sign}${formatPdfAmount(tx.amount, data.currency)}`,
        );
      }
    }

    doc.end();
  });
}
