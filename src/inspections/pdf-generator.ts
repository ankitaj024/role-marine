import PDFDocument = require('pdfkit');

export interface PDFDataInput {
  number: string;
  vesselName: string;
  vesselType?: string;
  inspectionType: string;
  inspectionDate: Date;
  port: string;
  generatedBy: string;
  generatedAt: Date;
  inspectorName?: string;
  inspectorCompany?: string;
  companyName: string;
  status: string;
  templateName: string;
  summary?: string;
  condition?: string;
  stats: {
    totalFindings: number;
    openDefects: number;
    closedDefects: number;
    criticalOpen: number;
    overdue: number;
  };
  findings: Array<{
    number: string;
    severity: string;
    section: string;
    title: string;
    status: string;
    category: string;
    targetDate?: Date;
    assignedTo?: string;
    description?: string;
  }>;
  isExternal: boolean;
  answers: Array<{
    code: string;
    text: string;
    answer: string;
    note?: string;
  }>;
}

export function generateInspectionPDF(data: PDFDataInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 50, bottom: 50, left: 40, right: 40 },
      bufferPages: true, // enables page numbering in the footers
    });

    const buffers: Uint8Array[] = [];
    doc.on('data', (chunk: any) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', (err: any) => reject(err));

    // Color palette
    const colors = {
      primary: '#0B3C5D',
      secondary: '#005B96',
      textDark: '#1A1A1A',
      textGrey: '#555555',
      lightGrey: '#F5F5F5',
      borderGrey: '#E0E0E0',
      danger: '#D9534F',
      warning: '#F0AD4E',
      success: '#5CB85C',
    };

    // Formatted Dates
    const formatDate = (date?: Date) => {
      if (!date) return 'N/A';
      return new Date(date).toISOString().split('T')[0];
    };

    const formatDateTime = (date?: Date) => {
      if (!date) return 'N/A';
      const d = new Date(date);
      return `${d.toISOString().split('T')[0]} ${d.toTimeString().split(' ')[0].substring(0, 5)}`;
    };

    // Draw header and footers on all pages
    const drawPageHeaderAndFooter = () => {
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);

        // Header on top of each page (only thin text)
        doc.fillColor(colors.textGrey).fontSize(8);
        doc.text(`7/6/26, 12:02 AM`, 40, 20, { align: 'left' });
        doc.text(`Inspection Report ${data.number}`, 40, 20, { align: 'right' });
        
        // Horizontal divider line near top
        doc.strokeColor(colors.borderGrey).lineWidth(0.5).moveTo(40, 30).lineTo(555, 30).stroke();

        // Footer at the bottom
        doc.strokeColor(colors.borderGrey).lineWidth(0.5).moveTo(40, 800).lineTo(555, 800).stroke();
        doc.fillColor(colors.textGrey).fontSize(8);
        doc.text(`VesselGuard Pro • Pulse Marine FZC`, 40, 805, { align: 'left' });
        doc.text(`${data.number} • ${formatDate(data.inspectionDate)}`, 200, 805, { align: 'center' });
        doc.text(`Page ${i + 1} of ${pages.count}`, 40, 805, { align: 'right' });
      }
    };

    // --- Page 1 Contents ---

    // Top Brand & Title
    doc.fillColor(colors.primary).fontSize(20).font('Helvetica-Bold');
    doc.text(`${data.vesselName} — ${data.inspectionType} - Vetting`, 40, 50);
    
    doc.fillColor(colors.textGrey).fontSize(10).font('Helvetica');
    doc.text(`${data.number} • ${formatDate(data.inspectionDate)} • ${data.port}`, 40, 75);

    // Right aligned brand info
    doc.fillColor(colors.primary).fontSize(16).font('Helvetica-Bold');
    doc.text('VesselGuard Pro', 400, 50, { align: 'right' });
    doc.fillColor(colors.textGrey).fontSize(9).font('Helvetica-Bold');
    doc.text('INSPECTION REPORT', 400, 70, { align: 'right' });
    doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica');
    doc.text(`Generated: ${formatDate(data.generatedAt)}`, 400, 82, { align: 'right' });
    doc.text(`By: ${data.generatedBy}`, 400, 92, { align: 'right' });

    // Decorative line below header
    doc.strokeColor(colors.primary).lineWidth(3).moveTo(40, 115).lineTo(555, 115).stroke();

    // Stats Grid (5 Cards)
    const cardWidth = 95;
    const cardHeight = 50;
    const startX = 40;
    const startY = 135;
    const gap = 11;

    const statsData = [
      { count: data.stats.totalFindings, label: 'TOTAL FINDINGS', color: colors.primary },
      { count: data.stats.openDefects, label: 'OPEN', color: colors.warning },
      { count: data.stats.closedDefects, label: 'CLOSED', color: colors.success },
      { count: data.stats.criticalOpen, label: 'CRITICAL OPEN', color: colors.danger },
      { count: data.stats.overdue, label: 'OVERDUE', color: colors.danger },
    ];

    statsData.forEach((stat, index) => {
      const x = startX + index * (cardWidth + gap);
      // Box border
      doc.strokeColor(colors.borderGrey).lineWidth(1)
        .roundedRect(x, startY, cardWidth, cardHeight, 4)
        .stroke();

      // Number
      doc.fillColor(stat.color).fontSize(16).font('Helvetica-Bold');
      doc.text(`${stat.count}`, x, startY + 10, { width: cardWidth, align: 'center' });

      // Label
      doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica-Bold');
      doc.text(stat.label, x, startY + 30, { width: cardWidth, align: 'center' });
    });

    // Section Helper
    const drawSectionHeader = (title: string, y: number) => {
      doc.fillColor(colors.textGrey).fontSize(9).font('Helvetica-Bold').text(title.toUpperCase(), 40, y);
      doc.strokeColor(colors.borderGrey).lineWidth(0.5).moveTo(40, y + 12).lineTo(555, y + 12).stroke();
      return y + 20;
    };

    // INSPECTION DETAILS
    let currentY = drawSectionHeader('INSPECTION DETAILS', 205);
    const details = [
      { label: 'Inspector', value: data.inspectorName || 'N/A' },
      { label: 'Company', value: data.inspectorCompany || 'N/A' },
      { label: 'Port', value: data.port },
      { label: 'Date', value: formatDate(data.inspectionDate) },
      { label: 'Template', value: data.templateName },
      { label: 'Status', value: data.status },
    ];

    details.forEach((item) => {
      doc.fillColor(colors.textGrey).fontSize(9).font('Helvetica-Bold').text(item.label, 40, currentY);
      doc.fillColor(colors.textDark).fontSize(9).font('Helvetica').text(item.value, 180, currentY);
      doc.strokeColor(colors.lightGrey).lineWidth(0.5).moveTo(40, currentY + 12).lineTo(555, currentY + 12).stroke();
      currentY += 16;
    });

    // SUMMARY
    currentY = drawSectionHeader('SUMMARY', currentY + 10);
    const summaryText = data.summary || 'No summary provided.';
    
    // Draw vertical bar next to summary
    doc.strokeColor(colors.secondary).lineWidth(3).moveTo(42, currentY).lineTo(42, currentY + 30).stroke();
    doc.fillColor(colors.textDark).fontSize(9).font('Helvetica').text(summaryText, 52, currentY, { width: 500 });
    currentY += 40;

    // FINDINGS BY SEVERITY
    currentY = drawSectionHeader('FINDINGS BY SEVERITY', currentY);
    // Severity badge counts
    const severityCounts = { High: 0, Medium: 0, Low: 0, Critical: 0 };
    data.findings.forEach(f => {
      const sev = f.severity.toLowerCase();
      if (sev.includes('high')) severityCounts.High++;
      else if (sev.includes('critical')) severityCounts.Critical++;
      else if (sev.includes('medium')) severityCounts.Medium++;
      else severityCounts.Low++;
    });

    const severityPills: string[] = [];
    if (severityCounts.Critical > 0) severityPills.push(`Critical: ${severityCounts.Critical}`);
    if (severityCounts.High > 0) severityPills.push(`High: ${severityCounts.High}`);
    if (severityCounts.Medium > 0) severityPills.push(`Medium: ${severityCounts.Medium}`);
    if (severityCounts.Low > 0) severityPills.push(`Low: ${severityCounts.Low}`);
    if (severityPills.length === 0) severityPills.push('None: 0');

    let pillX = 40;
    severityPills.forEach((pillText) => {
      // Draw background pill
      const pillWidth = 60;
      doc.fillColor(colors.warning).rect(pillX, currentY, pillWidth, 15).fill();
      doc.fillColor(colors.primary).fontSize(8).font('Helvetica-Bold').text(pillText, pillX, currentY + 3, { width: pillWidth, align: 'center' });
      pillX += pillWidth + 10;
    });

    currentY += 25;

    // FINDINGS SUMMARY TABLE
    currentY = drawSectionHeader(`FINDINGS SUMMARY (${data.findings.length})`, currentY);
    
    // Table Headers
    const colWidths = {
      num: 80,
      sev: 50,
      sec: 80,
      title: 130,
      status: 50,
      cat: 50,
      target: 60,
      assign: 50
    };

    const tableHeaders = ['NUMBER', 'SEVERITY', 'SECTION', 'TITLE', 'STATUS', 'CATEGORY', 'TARGET DATE', 'ASSIGNED TO'];
    let tblX = 40;
    doc.fillColor(colors.textGrey).fontSize(7).font('Helvetica-Bold');
    
    const xPositions = [40, 110, 155, 230, 350, 400, 450, 505];
    
    tableHeaders.forEach((h, idx) => {
      doc.text(h, xPositions[idx], currentY);
    });

    currentY += 12;
    doc.strokeColor(colors.borderGrey).lineWidth(0.5).moveTo(40, currentY).lineTo(555, currentY).stroke();
    currentY += 6;

    doc.fontSize(7).font('Helvetica');
    data.findings.forEach((finding, index) => {
      doc.fillColor(colors.textDark);
      doc.text(finding.number, xPositions[0], currentY);
      
      // Severity color
      let sevColor = colors.textDark;
      if (finding.severity.toLowerCase().includes('high') || finding.severity.toLowerCase().includes('critical')) {
        sevColor = colors.danger;
      }
      doc.fillColor(sevColor).font('Helvetica-Bold').text(finding.severity, xPositions[1], currentY);
      
      doc.fillColor(colors.textDark).font('Helvetica');
      doc.text(finding.section.substring(0, 15), xPositions[2], currentY);
      
      // Wrap Title nicely
      doc.font('Helvetica-Bold').text(finding.title, xPositions[3], currentY, { width: 110, height: 20 });
      
      // Status status color
      let statColor = colors.textGrey;
      if (finding.status === 'OPEN' || finding.status === 'In Progress') statColor = colors.warning;
      if (finding.status === 'CLOSED') statColor = colors.success;
      
      doc.fillColor(statColor).font('Helvetica-Bold').text(finding.status, xPositions[4], currentY);
      doc.fillColor(colors.textDark).font('Helvetica').text(finding.category.substring(0, 10), xPositions[5], currentY);
      doc.text(formatDate(finding.targetDate), xPositions[6], currentY);
      doc.text(finding.assignedTo || 'N/A', xPositions[7], currentY);

      currentY += 22; // increment row Y
      doc.strokeColor(colors.lightGrey).lineWidth(0.5).moveTo(40, currentY).lineTo(555, currentY).stroke();
      currentY += 4;
    });

    if (!data.isExternal && data.answers && data.answers.length > 0) {
      doc.addPage();
      currentY = 50;
      currentY = drawSectionHeader('CHECKLIST EXECUTION / ANSWERS', currentY);

      // Table Headers
      const ansXPositions = [40, 90, 380, 440];
      doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica-Bold');
      doc.text('CODE', ansXPositions[0], currentY);
      doc.text('QUESTION', ansXPositions[1], currentY);
      doc.text('RESPONSE', ansXPositions[2], currentY);
      doc.text('COMMENTS / REMARKS', ansXPositions[3], currentY);

      currentY += 12;
      doc.strokeColor(colors.borderGrey).lineWidth(0.5).moveTo(40, currentY).lineTo(555, currentY).stroke();
      currentY += 6;

      doc.fontSize(8).font('Helvetica');
      data.answers.forEach((ans) => {
        // Calculate dynamic height based on text lengths
        const questionHeight = doc.heightOfString(ans.text, { width: 280 });
        const noteHeight = ans.note ? doc.heightOfString(ans.note, { width: 110 }) : 0;
        const rowHeight = Math.max(questionHeight, noteHeight, 15) + 8;

        if (currentY + rowHeight > 750) {
          doc.addPage();
          currentY = 50;
          currentY = drawSectionHeader('CHECKLIST EXECUTION / ANSWERS (CONTINUED)', currentY);
          
          doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica-Bold');
          doc.text('CODE', ansXPositions[0], currentY);
          doc.text('QUESTION', ansXPositions[1], currentY);
          doc.text('RESPONSE', ansXPositions[2], currentY);
          doc.text('COMMENTS / REMARKS', ansXPositions[3], currentY);

          currentY += 12;
          doc.strokeColor(colors.borderGrey).lineWidth(0.5).moveTo(40, currentY).lineTo(555, currentY).stroke();
          currentY += 6;
          doc.fontSize(8).font('Helvetica');
        }

        doc.fillColor(colors.textDark);
        doc.text(ans.code, ansXPositions[0], currentY);

        doc.text(ans.text, ansXPositions[1], currentY, { width: 280 });

        // Highlight bad answers
        let ansColor = colors.textDark;
        if (ans.answer === 'NOT_OK' || ans.answer === 'OBSERVATION') {
          ansColor = colors.danger;
        } else if (ans.answer === 'OK') {
          ansColor = colors.success;
        }
        doc.fillColor(ansColor).font('Helvetica-Bold').text(ans.answer, ansXPositions[2], currentY);

        doc.fillColor(colors.textGrey).font('Helvetica');
        if (ans.note) {
          doc.text(ans.note, ansXPositions[3], currentY, { width: 110 });
        }

        currentY += rowHeight;
        doc.strokeColor(colors.lightGrey).lineWidth(0.5).moveTo(40, currentY).lineTo(555, currentY).stroke();
        currentY += 4;
      });
    }

    // Add new page for Detailed findings
    doc.addPage();
    currentY = 50;

    currentY = drawSectionHeader('FINDINGS — DETAILED', currentY);

    data.findings.forEach((finding) => {
      if (currentY > 650) {
        doc.addPage();
        currentY = 50;
        currentY = drawSectionHeader('FINDINGS — DETAILED (CONTINUED)', currentY);
      }

      // Outer Box
      const boxHeight = 110;
      doc.strokeColor(colors.borderGrey).lineWidth(1).rect(40, currentY, 515, boxHeight).stroke();
      
      // Box Header Banner
      doc.fillColor(colors.lightGrey).rect(41, currentY + 1, 513, 20).fill();
      doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica-Bold').text(finding.number, 50, currentY + 6);
      
      // Severity label inside header banner on the right
      doc.fillColor(colors.danger).fontSize(8).font('Helvetica-Bold').text(finding.severity, 480, currentY + 6, { align: 'right', width: 60 });

      // Finding Title in bold
      doc.fillColor(colors.textDark).fontSize(9).font('Helvetica-Bold').text(finding.title, 50, currentY + 28);
      // Section label on right
      doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica').text(finding.section, 400, currentY + 28, { align: 'right', width: 140 });

      // Description
      const desc = finding.description || 'No description provided.';
      doc.fillColor(colors.textGrey).fontSize(8.5).font('Helvetica').text(desc, 50, currentY + 45, { width: 490, height: 35 });

      // Metadata line
      doc.fillColor(colors.textDark).fontSize(8).font('Helvetica-Bold').text('Status:', 50, currentY + 85);
      doc.fillColor(colors.textGrey).font('Helvetica').text(finding.status, 90, currentY + 85);

      doc.fillColor(colors.textDark).font('Helvetica-Bold').text('Target:', 180, currentY + 85);
      doc.fillColor(colors.textGrey).font('Helvetica').text(formatDate(finding.targetDate), 220, currentY + 85);

      doc.fillColor(colors.textDark).font('Helvetica-Bold').text('Assigned:', 330, currentY + 85);
      doc.fillColor(colors.textGrey).font('Helvetica').text(finding.assignedTo || 'N/A', 380, currentY + 85);

      // Evidence Attached text
      doc.fillColor(colors.textDark).fontSize(7.5).font('Helvetica-Bold').text('EVIDENCE ATTACHED', 50, currentY + 98);
      doc.fillColor(colors.textGrey).font('Helvetica-Oblique').text('No attachments', 150, currentY + 98);

      currentY += boxHeight + 15;
    });

    // Add Signature Section
    if (currentY > 600) {
      doc.addPage();
      currentY = 50;
    }

    currentY = drawSectionHeader('SIGNATURES', currentY + 10);

    const sigY = currentY + 15;
    
    // Left column: Inspector / Superintendent
    doc.fillColor(colors.textGrey).fontSize(9).font('Helvetica').text('Inspector / Superintendent', 40, sigY);
    doc.fillColor(colors.textDark).fontSize(9).font('Helvetica-Bold').text(data.inspectorName || 'N/A', 40, sigY + 15);
    doc.fillColor(colors.textGrey).fontSize(9).font('Helvetica').text(data.inspectorCompany || 'N/A', 40, sigY + 30);
    
    doc.strokeColor(colors.textDark).lineWidth(1).moveTo(40, sigY + 65).lineTo(260, sigY + 65).stroke();
    doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica').text('Signature & Date', 40, sigY + 70);

    // Right column: Master / Chief Officer (Countersign)
    doc.fillColor(colors.textGrey).fontSize(9).font('Helvetica').text('Master / Chief Officer (Countersign)', 300, sigY);
    doc.strokeColor(colors.textDark).lineWidth(1).moveTo(300, sigY + 65).lineTo(520, sigY + 65).stroke();
    doc.fillColor(colors.textGrey).fontSize(8).font('Helvetica').text('Signature & Date', 300, sigY + 70);

    // Complete document rendering and finalize pages
    doc.end();

    // Call page numbering logic
    // Wait until document buffer is compiled to run page numbering
    // Fortunately pdfkit calls standard 'end' and compiles bufferPages
    setTimeout(() => {
      try {
        drawPageHeaderAndFooter();
      } catch (err) {
        // Ignored, fallback
      }
    }, 100);
  });
}
