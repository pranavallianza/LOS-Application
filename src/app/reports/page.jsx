'use client';

import { useMemo, useState } from 'react';
import {
  Banknote,
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Landmark,
  Printer,
  Search,
  ShieldCheck,
  X
} from 'lucide-react';
import AppShell from '../../components/AppShell';

const sampleCustomers = [
  {
    id: 'CUST100234',
    name: 'Rajesh Kumar Sharma',
    type: 'Individual',
    branch: 'Pune - Camp',
    occupation: 'Senior Manager',
    since: '18 Jun 2019',
    applications: [
      {
        id: 'APP-2026-00451',
        product: 'Home Loan',
        requested: 6500000,
        eligible: 5200000,
        status: 'Disbursement Pending',
        rate: 8.65,
        tenure: 240,
        emi: 45630,
        foir: 32.4,
        cibil: 782,
        ltv: 65,
        collateral: 'Residential property',
        generated: '06 Dec 2026, 11:45 AM'
      },
      {
        id: 'APP-2026-00388',
        product: 'Personal Loan',
        requested: 750000,
        eligible: 750000,
        status: 'Disbursed',
        rate: 12.5,
        tenure: 60,
        emi: 16874,
        foir: 28.1,
        cibil: 782,
        ltv: null,
        collateral: 'Unsecured',
        generated: '05 Dec 2026, 04:20 PM'
      }
    ]
  },
  {
    id: 'CUST100518',
    name: 'Ananya Desai',
    type: 'Individual',
    branch: 'Mumbai - Fort',
    occupation: 'Business Owner',
    since: '03 Feb 2021',
    applications: [
      {
        id: 'APP-2026-00512',
        product: 'Business Loan',
        requested: 2400000,
        eligible: 1800000,
        status: 'Under Review',
        rate: 11.25,
        tenure: 84,
        emi: 30942,
        foir: 39.2,
        cibil: 748,
        ltv: 72,
        collateral: 'Commercial property',
        generated: '06 Dec 2026, 09:10 AM'
      }
    ]
  },
  {
    id: 'CUST100761',
    name: 'Vikram Singh',
    type: 'Individual',
    branch: 'Bengaluru - MG Road',
    occupation: 'Software Architect',
    since: '22 Aug 2022',
    applications: [
      {
        id: 'APP-2026-00537',
        product: 'Vehicle Loan',
        requested: 1400000,
        eligible: 1250000,
        status: 'Sanctioned',
        rate: 9.4,
        tenure: 60,
        emi: 26204,
        foir: 25.8,
        cibil: 811,
        ltv: 82,
        collateral: 'Vehicle',
        generated: '04 Dec 2026, 02:35 PM'
      }
    ]
  }
];

const reportTypes = [
  { id: 'cam', label: 'CAM Report', subtitle: 'Credit appraisal memorandum', Icon: ClipboardList },
  { id: 'approval', label: 'Loan Approval', subtitle: 'Eligibility and approval summary', Icon: BadgeCheck },
  { id: 'sanction', label: 'Loan Sanction', subtitle: 'Sanction terms and conditions', Icon: ShieldCheck },
  { id: 'kyc', label: 'Document & KYC', subtitle: 'Verification checklist', Icon: FileCheck2 },
  { id: 'disbursement', label: 'Disbursement', subtitle: 'Disbursement status summary', Icon: Banknote }
];

const currency = (amount) => `Rs. ${Number(amount || 0).toLocaleString('en-IN')}`;

function getReportSections(type, customer, application) {
  const common = [
    {
      title: 'Customer profile',
      rows: [
        ['Customer ID', customer.id],
        ['Customer name', customer.name],
        ['Customer type', customer.type],
        ['Branch', customer.branch],
        ['Occupation', customer.occupation],
        ['Customer since', customer.since]
      ]
    },
    {
      title: 'Application details',
      rows: [
        ['Application ID', application.id],
        ['Loan product', application.product],
        ['Application status', application.status],
        ['Requested amount', currency(application.requested)],
        ['Generated on', application.generated]
      ]
    }
  ];

  if (type === 'cam') {
    return [
      ...common,
      {
        title: 'Credit assessment',
        rows: [
          ['Indicative eligible amount', currency(application.eligible)],
          ['Interest rate', `${application.rate}% p.a.`],
          ['Repayment tenure', `${application.tenure} months`],
          ['Indicative monthly EMI', currency(application.emi)],
          ['FOIR', `${application.foir}%`],
          ['CIBIL score', String(application.cibil)],
          ['LTV', application.ltv == null ? 'Not applicable' : `${application.ltv}%`]
        ]
      },
      {
        title: 'Collateral & recommendation',
        rows: [
          ['Security offered', application.collateral],
          ['Risk review', 'Subject to standard verification'],
          ['Recommendation', 'Proceed as per applicable credit policy']
        ]
      }
    ];
  }

  if (type === 'approval') {
    return [
      ...common,
      {
        title: 'Indicative approval terms',
        rows: [
          ['Requested amount', currency(application.requested)],
          ['Indicative eligible amount', currency(application.eligible)],
          ['Interest rate', `${application.rate}% p.a.`],
          ['Repayment tenure', `${application.tenure} months`],
          ['Indicative monthly EMI', currency(application.emi)],
          ['Approval status', application.status]
        ]
      },
      {
        title: 'Conditions',
        rows: [
          ['Verification', 'Subject to satisfactory KYC, income and credit verification'],
          ['Property / security', `Subject to legal and technical assessment of ${application.collateral.toLowerCase()}`],
          ['Important', 'This sample is indicative and is not a formal sanction or commitment to lend']
        ]
      }
    ];
  }

  if (type === 'sanction') {
    return [
      ...common,
      {
        title: 'Sanction terms',
        rows: [
          ['Sanctioned / indicative amount', currency(application.eligible)],
          ['Interest rate', `${application.rate}% p.a.`],
          ['Repayment tenure', `${application.tenure} months`],
          ['Indicative EMI', currency(application.emi)],
          ['Security', application.collateral],
          ['Current application status', application.status]
        ]
      },
      {
        title: 'Pre-disbursement requirements',
        rows: [
          ['Documentation', 'Execute applicable loan and security documents'],
          ['Verification', 'Complete all outstanding legal, technical and KYC checks'],
          ['Note', 'Sample report only. Refer to the executed sanction letter for binding terms']
        ]
      }
    ];
  }

  if (type === 'kyc') {
    return [
      ...common,
      {
        title: 'KYC & document checklist',
        rows: [
          ['Identity proof', 'Verified - sample record'],
          ['Address proof', 'Verified - sample record'],
          ['PAN / tax identifier', 'Verified - sample record'],
          ['Income documents', 'Received - sample record'],
          ['Bank statements', 'Received - sample record'],
          ['Property / security documents', application.collateral === 'Unsecured' ? 'Not applicable' : 'Under review']
        ]
      },
      {
        title: 'Review note',
        rows: [['Checklist status', 'For demonstration only; confirm against the live document repository']]
      }
    ];
  }

  return [
    ...common,
    {
      title: 'Disbursement details',
      rows: [
        ['Approved / indicative amount', currency(application.eligible)],
        ['Disbursement status', application.status],
        ['Beneficiary verification', 'Pending final operational checks'],
        ['Payment instruction', 'Not generated in sample mode'],
        ['Disbursement date', 'To be confirmed']
      ]
    },
    {
      title: 'Pre-disbursement checks',
      rows: [
        ['Executed documents', 'Confirm all required documents are complete'],
        ['Conditions precedent', 'Confirm completion before release of funds'],
        ['Important', 'Sample report only; no payment or disbursement is initiated']
      ]
    }
  ];
}

function createReport(customer, application, type) {
  const definition = reportTypes.find((item) => item.id === type) || reportTypes[0];
  return {
    id: `RPT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type,
    name: definition.label,
    customer,
    application,
    generatedAt: new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }),
    reference: `LOS-${type.toUpperCase()}-${application.id}`,
    sections: getReportSections(type, customer, application)
  };
}

function safeFileName(value) {
  return String(value || 'LOS-report').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '');
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function reportRows(report) {
  return [
    ['LOS SAMPLE REPORT', report.name],
    ['Report reference', report.reference],
    ['Generated on', report.generatedAt],
    ['Sample data', 'Demonstration only - not a live customer record'],
    ...report.sections.flatMap((section) => [
      [section.title, ''],
      ...section.rows
    ])
  ];
}

function downloadCsv(report) {
  const csv = reportRows(report)
    .map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  downloadBlob(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }), `${safeFileName(report.name)}-${report.application.id}.csv`);
}

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function zipFiles(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const centralDirectory = [];
  let localOffset = 0;
  const write16 = (view, offset, value) => view.setUint16(offset, value, true);
  const write32 = (view, offset, value) => view.setUint32(offset, value >>> 0, true);
  const crc32 = (bytes) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  const join = (parts) => {
    const length = parts.reduce((total, part) => total + part.length, 0);
    const output = new Uint8Array(length);
    let offset = 0;
    parts.forEach((part) => {
      output.set(part, offset);
      offset += part.length;
    });
    return output;
  };

  files.forEach(([path, content]) => {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    const checksum = crc32(data);
    const localHeader = new Uint8Array(30 + name.length);
    const localView = new DataView(localHeader.buffer);
    write32(localView, 0, 0x04034b50);
    write16(localView, 4, 20);
    write16(localView, 6, 0x0800);
    write16(localView, 8, 0);
    write32(localView, 14, checksum);
    write32(localView, 18, data.length);
    write32(localView, 22, data.length);
    write16(localView, 26, name.length);
    localHeader.set(name, 30);
    chunks.push(localHeader, data);

    const directoryHeader = new Uint8Array(46 + name.length);
    const directoryView = new DataView(directoryHeader.buffer);
    write32(directoryView, 0, 0x02014b50);
    write16(directoryView, 4, 20);
    write16(directoryView, 6, 20);
    write16(directoryView, 8, 0x0800);
    write16(directoryView, 10, 0);
    write32(directoryView, 16, checksum);
    write32(directoryView, 20, data.length);
    write32(directoryView, 24, data.length);
    write16(directoryView, 28, name.length);
    write32(directoryView, 42, localOffset);
    directoryHeader.set(name, 46);
    centralDirectory.push(directoryHeader);
    localOffset += localHeader.length + data.length;
  });

  const central = join(centralDirectory);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50);
  write16(endView, 8, files.length);
  write16(endView, 10, files.length);
  write32(endView, 12, central.length);
  write32(endView, 16, localOffset);
  return join([...chunks, central, end]);
}

function downloadExcel(report) {
  const rows = reportRows(report);
  const sheetRows = rows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const cell = `${String.fromCharCode(65 + columnIndex)}${rowIndex + 1}`;
      return `<c r="${cell}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
    }).join('');
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join('');
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="LOS Report" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`]
  ];
  downloadBlob(
    new Blob([zipFiles(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${safeFileName(report.name)}-${report.application.id}.xlsx`
  );
}

function pdfSafe(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function downloadPdf(report) {
  const lines = reportRows(report).flatMap(([label, value]) => (
    value ? [`${label}: ${value}`] : ['', label.toUpperCase()]
  )).slice(0, 43);
  let y = 750;
  const commands = [
    'BT /F1 17 Tf 48 770 Td (NEXLOS - LOAN OPERATIONS) Tj ET',
    `BT /F1 13 Tf 48 744 Td (${pdfSafe(report.name)}) Tj ET`
  ];
  lines.forEach((line) => {
    if (y < 42) return;
    commands.push(`BT /F1 9 Tf 48 ${y} Td (${pdfSafe(line)}) Tj ET`);
    y -= 16;
  });
  const stream = commands.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  downloadBlob(new Blob([pdf], { type: 'application/pdf' }), `${safeFileName(report.name)}-${report.application.id}.pdf`);
}

function ReportDocument({ report }) {
  return (
    <article className="los-report-document">
      <header className="los-report-document-head">
        <div>
          <span className="los-report-eyebrow">NEXLOS · LOAN OPERATIONS</span>
          <h2>{report.name}</h2>
          <p>Credit and loan processing report</p>
        </div>
        <span className="los-report-sample-stamp">SAMPLE</span>
      </header>
      <div className="los-report-meta">
        <span><b>Reference</b>{report.reference}</span>
        <span><b>Generated on</b>{report.generatedAt}</span>
        <span><b>Application</b>{report.application.id}</span>
      </div>
      <div className="los-report-disclaimer" role="note">
        Demonstration report with sample data. This is not a live customer record or a lending decision.
      </div>
      {report.sections.map((section) => (
        <section className="los-report-section" key={section.title}>
          <h3>{section.title}</h3>
          <dl>
            {section.rows.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </section>
      ))}
      <footer className="los-report-document-foot">
        <span>Confidential · Internal demonstration only</span>
        <span>{report.reference}</span>
      </footer>
    </article>
  );
}

const styles = `
.reports-page{--r-ink:#18374b;--r-muted:#65798c;--r-line:#e1e9f0;--r-blue:#2458c6;max-width:1480px;margin:0 auto;padding:18px 26px 34px;color:#24374a;font-family:inherit}
.reports-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin:0 0 16px}
.reports-heading h1{margin:0;color:var(--r-ink);font-size:25px;font-weight:750;letter-spacing:-.03em}
.reports-heading p{margin:5px 0 0;color:var(--r-muted);font-size:12px}
.reports-sample-label{display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid #f1dfaa;border-radius:999px;background:#fff9e9;color:#875f13;font-size:10px;font-weight:750;white-space:nowrap}
.reports-search-panel{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:10px;margin-bottom:12px;padding:13px 15px;border:1px solid var(--r-line);border-radius:12px;background:#fff;box-shadow:0 4px 16px #18374808}
.reports-search-label{grid-column:1/-1;color:#40566c;font-size:11px;font-weight:700}
.reports-search-control{display:flex;align-items:center;gap:9px;height:40px;padding:0 11px;border:1px solid #d2deea;border-radius:8px;color:#8291a3}
.reports-search-control:focus-within{border-color:#7193c9;box-shadow:0 0 0 3px #2458c615}
.reports-search-control input{width:100%;height:100%;border:0;outline:0;background:transparent;color:#253b52;font-family:inherit;font-size:13px}
.reports-customer-results{position:absolute;top:calc(100% - 4px);left:15px;z-index:10;display:grid;max-height:260px;overflow:auto;width:min(560px,calc(100% - 30px));border:1px solid #dfe7ef;border-radius:10px;background:#fff;box-shadow:0 14px 34px #18374821}
.reports-customer-results button{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:0;border-bottom:1px solid #edf1f5;background:#fff;color:#40566c;text-align:left;cursor:pointer}
.reports-customer-results button:hover,.reports-customer-results button[aria-selected=true]{background:#f3f7ff}
.reports-customer-results button span{display:grid;gap:3px}
.reports-customer-results button strong{color:#2d4963;font-size:11px}
.reports-customer-results button small,.reports-customer-results>p{margin:0;color:#7a8a9b;font-size:9px}
.reports-customer-results>p{padding:14px}
.reports-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:0 13px;border:1px solid #d5e0eb;border-radius:8px;background:#fff;color:#40566c;font-size:11px;font-weight:700;cursor:pointer;transition:background .15s,border-color .15s,transform .15s}
.reports-button:hover{border-color:#a9bdd1;background:#f6f9fc}
.reports-button:active{transform:translateY(1px)}
.reports-button.primary{border-color:var(--r-blue);background:var(--r-blue);color:#fff}
.reports-button.primary:hover{border-color:#1d49a8;background:#1d49a8}
.reports-button:disabled{cursor:not-allowed;opacity:.5}
.reports-customer{display:grid;grid-template-columns:minmax(220px,1.08fr) minmax(0,1.92fr);gap:12px;margin-bottom:14px}
.reports-profile,.reports-applications{min-width:0;padding:14px;border:1px solid var(--r-line);border-radius:12px;background:#fff;box-shadow:0 4px 16px #18374808}
.reports-card-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;color:#304c63;font-size:12px;font-weight:750}
.reports-card-title span{display:inline-flex;align-items:center;gap:7px}
.reports-count-pill{padding:4px 7px;border-radius:999px;background:#edf3ff;color:#315fc0;font-size:9px;font-weight:750}
.reports-verified{display:inline-flex;align-items:center;gap:5px;color:#168257;font-size:10px;font-weight:750}
.reports-profile-details{display:grid;grid-template-columns:52px minmax(0,1fr);align-items:center;gap:10px}
.reports-avatar{display:grid;width:48px;height:48px;place-items:center;border-radius:15px;background:#eaf1ff;color:#356bd2;font-size:17px;font-weight:800}
.reports-profile-details h2{margin:0;color:#233e56;font-size:14px}
.reports-profile-details p{margin:4px 0 0;color:#74869a;font-size:10px}
.reports-profile-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:13px 0 0;padding-top:11px;border-top:1px solid #edf1f5}
.reports-profile-meta span{display:grid;gap:4px;min-width:0;color:#73859a;font-size:9px}
.reports-profile-meta b{overflow:hidden;color:#354d64;font-size:10px;font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.reports-application-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.reports-application-card{display:grid;grid-template-columns:14px minmax(0,1fr);gap:8px;min-width:0;padding:10px;border:1px solid #e0e7ef;border-radius:9px;background:#fff;text-align:left;cursor:pointer}
.reports-application-card:hover{border-color:#b6c8df;background:#f9fbfe}
.reports-application-card.selected{border-color:#7ba0ed;background:#f2f6ff;box-shadow:inset 0 0 0 1px #7ba0ed}
.reports-radio{width:11px;height:11px;margin-top:3px;border:1.5px solid #9aabba;border-radius:50%}
.reports-application-card.selected .reports-radio{border:3px solid #3166d2}
.reports-app-content{display:grid;gap:5px;min-width:0}
.reports-app-top,.reports-app-bottom{display:flex;align-items:center;justify-content:space-between;gap:8px}
.reports-app-top strong{overflow:hidden;color:#324b62;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.reports-app-product{color:#74869a;font-size:9px}
.reports-app-bottom b{color:#263e56;font-size:11px}
.reports-app-status{padding:4px 7px;border-radius:999px;background:#fff4db;color:#8b6116;font-size:8px;font-weight:750;white-space:nowrap}
.reports-app-status.disbursed{background:#e5f7ef;color:#137a52}
.reports-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:12px}
.reports-tab{display:flex;align-items:center;justify-content:flex-start;gap:9px;min-width:0;min-height:47px;padding:8px 11px;border:1px solid #dce5ef;border-radius:9px;background:#fff;color:#526a80;text-align:left;cursor:pointer}
.reports-tab:hover{border-color:#b8c9dc;background:#fafcff}
.reports-tab.active{border-color:#3766cb;background:#2859c6;color:#fff;box-shadow:0 4px 12px #2458c626}
.reports-tab-icon{display:grid;flex:0 0 27px;width:27px;height:27px;place-items:center;border-radius:7px;background:#edf3ff;color:#386cd1}
.reports-tab.active .reports-tab-icon{background:#ffffff24;color:#fff}
.reports-tab-copy{display:grid;gap:3px;min-width:0}
.reports-tab-copy strong{overflow:hidden;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.reports-tab-copy small{overflow:hidden;color:#7a8a9b;font-size:8px;text-overflow:ellipsis;white-space:nowrap}
.reports-tab.active .reports-tab-copy small{color:#dbe6ff}
.reports-workspace{display:grid;grid-template-columns:minmax(0,1fr) 270px;align-items:start;gap:12px}
.reports-main-card,.reports-summary-card,.reports-history{min-width:0;border:1px solid var(--r-line);border-radius:12px;background:#fff;box-shadow:0 4px 16px #18374808}
.reports-main-card{padding:16px}
.reports-main-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:12px;border-bottom:1px solid #edf1f5}
.reports-main-heading h2{margin:0;color:#233e56;font-size:14px}
.reports-main-heading p{margin:4px 0 0;color:#718398;font-size:10px}
.reports-ready{display:inline-flex;align-items:center;gap:5px;padding:5px 8px;border:1px solid #b8e4d0;border-radius:999px;background:#effaf4;color:#138252;font-size:9px;font-weight:750;white-space:nowrap}
.reports-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}
.reports-metric{display:flex;align-items:center;gap:9px;min-width:0;padding:9px;border-radius:9px;background:#edf3ff;color:#2c61ca}
.reports-metric:nth-child(2){background:#eaf8f2;color:#13815b}
.reports-metric:nth-child(3){background:#f3efff;color:#7555cc}
.reports-metric-icon{display:grid;flex:0 0 28px;width:28px;height:28px;place-items:center;border-radius:8px;background:#ffffffa8}
.reports-metric span{display:grid;gap:3px;min-width:0;color:#60758d;font-size:9px}
.reports-metric strong{overflow:hidden;color:#243e58;font-size:14px;text-overflow:ellipsis;white-space:nowrap}
.reports-section-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 14px;padding:11px 0 13px;border-top:1px solid #edf1f5}
.reports-section-list h3{grid-column:1/-1;margin:0 0 1px;color:#40566c;font-size:10px}
.reports-section-list span{display:flex;align-items:center;gap:6px;color:#53697e;font-size:9px}
.reports-section-list svg{flex:none;color:#169568}
.reports-actions{display:flex;flex-wrap:wrap;gap:7px}
.reports-actions .reports-button{min-height:34px;padding:0 10px;font-size:10px}
.reports-summary-card{padding:14px}
.reports-summary-card h2{display:flex;align-items:center;gap:7px;margin:0 0 10px;color:#2c465c;font-size:12px}
.reports-summary-lines{display:grid;gap:0}
.reports-summary-lines div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:8px;padding:8px 0;border-bottom:1px solid #f0f3f6;font-size:9px}
.reports-summary-lines div:last-child{border-bottom:0}
.reports-summary-lines span{color:#75869a}
.reports-summary-lines strong{color:#344d64;font-weight:650;overflow-wrap:anywhere}
.reports-confidential{display:flex;align-items:flex-start;gap:7px;margin-top:10px;padding:9px;border-radius:8px;background:#edf4ff;color:#365b9e;font-size:9px;line-height:1.45}
.reports-preview{margin-top:12px}
.reports-preview-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
.reports-preview-actions{display:flex;flex-wrap:wrap;gap:6px}
.reports-preview-bar h2{margin:0;color:#243e56;font-size:14px}
.reports-preview-bar span{color:#77889a;font-size:10px}
.los-report-document{max-width:920px;margin:0 auto;padding:28px 34px;border:1px solid #e2e8ef;border-radius:10px;background:#fff;color:#28394a;box-shadow:0 6px 24px #193a620d}
.los-report-document-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-bottom:15px;border-bottom:3px solid #2458c6}
.los-report-eyebrow{color:#426c9a;font-size:8px;font-weight:800;letter-spacing:.14em}
.los-report-document-head h2{margin:5px 0 3px;color:#203e5a;font-size:19px}
.los-report-document-head p{margin:0;color:#718195;font-size:10px}
.los-report-sample-stamp{padding:6px 10px;border:1px solid #e8c86d;border-radius:5px;color:#8a6719;font-size:9px;font-weight:800;letter-spacing:.1em}
.los-report-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:13px 0;border-bottom:1px solid #e7edf3}
.los-report-meta span{display:grid;gap:4px;color:#304a62;font-size:9px;overflow-wrap:anywhere}
.los-report-meta b{color:#7a8998;font-size:8px;text-transform:uppercase;letter-spacing:.06em}
.los-report-disclaimer{margin:12px 0;padding:9px 11px;border-left:3px solid #d2a735;background:#fff9e9;color:#795d1c;font-size:9px;line-height:1.45}
.los-report-section{margin-top:15px;break-inside:avoid}
.los-report-section h3{margin:0 0 6px;padding-bottom:6px;border-bottom:1px solid #e8edf2;color:#2d5a91;font-size:11px}
.los-report-section dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 18px;margin:0}
.los-report-section dl>div{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:8px;padding:7px 3px;border-bottom:1px solid #f0f3f6}
.los-report-section dt{color:#758397;font-size:9px}
.los-report-section dd{margin:0;color:#31465a;font-size:9px;font-weight:650;overflow-wrap:anywhere}
.los-report-document-foot{display:flex;justify-content:space-between;gap:12px;margin-top:17px;padding-top:9px;border-top:1px solid #e5ebf1;color:#7b8998;font-size:8px}
.reports-history{margin-top:12px;overflow:hidden}
.reports-history-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 15px;border-bottom:1px solid #eaf0f5}
.reports-history-head h2{margin:0;color:#2a435b;font-size:12px}
.reports-history-head a{color:#2c60c8;font-size:9px;font-weight:700;text-decoration:none}
.reports-history-wrap{overflow:auto}
.reports-history table{width:100%;min-width:720px;border-collapse:collapse}
.reports-history th,.reports-history td{padding:9px 12px;border-bottom:1px solid #edf1f5;text-align:left;color:#53677c;font-size:9px}
.reports-history th{background:#f5f8fb;color:#728196;font-size:8px;text-transform:uppercase;letter-spacing:.04em}
.reports-history tbody tr:last-child td{border-bottom:0}
.reports-history-name{color:#304b66!important;font-weight:700}
.reports-history-status{display:inline-flex;padding:4px 7px;border:1px solid #b8e4d0;border-radius:999px;background:#effaf4;color:#138252;font-size:8px;font-weight:750}
.reports-history-status.downloaded{border-color:#c5d6fb;background:#eff4ff;color:#315fc0}
.reports-history-actions{display:flex;gap:5px}
.reports-history-actions button{display:grid;width:27px;height:27px;place-items:center;border:1px solid #e0e7ef;border-radius:6px;background:#fff;color:#526b83;cursor:pointer}
.reports-history-actions button:hover{border-color:#bacbe0;background:#f5f8fc}
.reports-history-empty{padding:22px!important;text-align:center!important;color:#8290a1!important}
.reports-no-customer{display:grid;justify-items:center;gap:9px;padding:54px 18px;border:1px solid var(--r-line);border-radius:12px;background:#fff;color:#6b7f93;text-align:center}
.reports-no-customer>svg{color:#5278c6}
.reports-no-customer h2{margin:0;color:#2d4963;font-size:15px}
.reports-no-customer p{max-width:420px;margin:0 0 5px;font-size:11px;line-height:1.5}
@media(max-width:1020px){.reports-customer{grid-template-columns:1fr}.reports-profile-details{grid-template-columns:48px minmax(0,1fr)}.reports-workspace{grid-template-columns:minmax(0,1fr) 240px}.reports-tabs{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:760px){.reports-page{padding:14px 18px 26px}.reports-workspace{grid-template-columns:1fr}.reports-summary-card{order:-1}.reports-summary-lines{grid-template-columns:repeat(3,minmax(0,1fr));gap:0 12px}.reports-summary-lines div{grid-template-columns:1fr}.reports-applications{padding:12px}}
@media(max-width:560px){.reports-page{padding:12px 12px 22px}.reports-heading h1{font-size:22px}.reports-sample-label{font-size:8px}.reports-search-panel{grid-template-columns:minmax(0,1fr) auto;padding:11px}.reports-search-panel>.reports-button{padding:0 9px}.reports-application-grid{grid-template-columns:1fr}.reports-tabs{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.reports-tab{min-height:44px;padding:7px}.reports-tab-copy small{display:none}.reports-tab-copy strong{font-size:9px}.reports-main-card{padding:12px}.reports-metrics{gap:5px}.reports-metric{gap:6px;padding:7px}.reports-metric-icon{width:24px;height:24px;flex-basis:24px}.reports-metric strong{font-size:11px}.reports-section-list{gap:8px}.reports-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.reports-actions .reports-button{padding:0 6px}.reports-summary-lines{grid-template-columns:repeat(2,minmax(0,1fr))}.reports-preview-bar{align-items:flex-start;flex-direction:column}.los-report-document{padding:20px 16px}.los-report-meta{grid-template-columns:1fr;gap:8px}.los-report-section dl{grid-template-columns:1fr}.los-report-document-foot{flex-direction:column}.reports-history-head{padding:11px 12px}}
@media print{body *{visibility:hidden!important}#report-preview,#report-preview *{visibility:visible!important}#report-preview{position:absolute!important;inset:0 auto auto 0!important;width:100%!important;margin:0!important;padding:0!important;background:#fff!important}#report-preview .reports-preview-bar{display:none!important}.los-report-document{max-width:none!important;margin:0!important;padding:8mm!important;border:0!important;border-radius:0!important;box-shadow:none!important}.los-report-document-head,.los-report-section,.los-report-meta{break-inside:avoid}.reports-page{max-width:none!important;padding:0!important}}
@media(prefers-reduced-motion:reduce){.reports-button{transition:none}}
`;

export default function ReportsPage() {
  const [customerQuery, setCustomerQuery] = useState('');
  const [showCustomerResults, setShowCustomerResults] = useState(false);
  const [customer, setCustomer] = useState(sampleCustomers[0]);
  const [application, setApplication] = useState(sampleCustomers[0].applications[0]);
  const [activeType, setActiveType] = useState('cam');
  const [report, setReport] = useState(null);
  const [history, setHistory] = useState([]);
  const activeDefinition = reportTypes.find((item) => item.id === activeType) || reportTypes[0];
  const matchingCustomers = useMemo(() => {
    const query = customerQuery.trim().toLowerCase();
    return query
      ? sampleCustomers.filter((item) => `${item.id} ${item.name}`.toLowerCase().includes(query))
      : sampleCustomers;
  }, [customerQuery]);

  function chooseCustomer(nextCustomer) {
    setCustomer(nextCustomer);
    setApplication(nextCustomer.applications[0]);
    setCustomerQuery(nextCustomer.id);
    setShowCustomerResults(false);
    setReport(null);
  }

  function clearSearch() {
    setCustomerQuery('');
    setCustomer(null);
    setApplication(null);
    setReport(null);
    setShowCustomerResults(false);
  }

  function generateReport() {
    if (!customer || !application) return;
    const nextReport = createReport(customer, application, activeType);
    setReport(nextReport);
    setHistory((current) => [{ report: nextReport, status: 'Generated' }, ...current]);
    window.setTimeout(() => document.getElementById('report-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }

  function openReport(nextReport) {
    setReport(nextReport);
    setActiveType(nextReport.type);
    setCustomer(nextReport.customer);
    setApplication(nextReport.application);
    window.setTimeout(() => document.getElementById('report-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }

  function markDownloaded(reportId) {
    setHistory((current) => current.map((item) => item.report.id === reportId
      ? { ...item, status: 'Downloaded' }
      : item));
  }

  function exportReport(targetReport, format) {
    if (format === 'pdf') downloadPdf(targetReport);
    else if (format === 'xlsx') downloadExcel(targetReport);
    else downloadCsv(targetReport);
    markDownloaded(targetReport.id);
  }

  function printReport(targetReport = report) {
    if (!targetReport) return;
    if (targetReport.id !== report?.id) setReport(targetReport);
    window.setTimeout(() => window.print(), 50);
  }

  const metrics = application ? [
    { label: 'FOIR', value: `${application.foir}%`, Icon: ClipboardList },
    { label: 'CIBIL score', value: application.cibil, Icon: BadgeCheck },
    { label: 'LTV', value: application.ltv == null ? 'N/A' : `${application.ltv}%`, Icon: Landmark }
  ] : [];
  const includedSections = activeType === 'cam'
    ? ['Applicant profile', 'Loan proposal', 'Income & obligations', 'Risk analysis', 'Collateral', 'Recommendation']
    : activeType === 'kyc'
      ? ['Applicant profile', 'Identity documents', 'Address verification', 'Income documents', 'Review status']
      : ['Applicant profile', 'Application terms', 'Status summary', 'Verification conditions'];

  return (
    <AppShell title="Reports">
      <style>{styles}</style>
      <main className="reports-page">
        <header className="reports-heading">
          <div>
            <h1>LOS Report Master</h1>
            <p>Generate, preview, export, and print loan operations reports.</p>
          </div>
          <span className="reports-sample-label"><CircleCheck size={13} /> SAMPLE DATA MODE</span>
        </header>

        <section className="reports-search-panel" aria-label="Customer search">
          <label className="reports-search-label" htmlFor="reports-customer-search">Customer search</label>
          <div className="reports-search-control">
            <Search size={16} aria-hidden="true" />
            <input
              id="reports-customer-search"
              type="search"
              value={customerQuery}
              onChange={(event) => {
                setCustomerQuery(event.target.value);
                setShowCustomerResults(true);
              }}
              onFocus={() => setShowCustomerResults(true)}
              placeholder="Enter customer ID or name..."
              autoComplete="off"
            />
          </div>
          <button type="button" className="reports-button primary" onClick={() => setShowCustomerResults(true)}>
            <Search size={14} /> Search
          </button>
          <button type="button" className="reports-button" onClick={clearSearch}>
            <X size={14} /> Clear Search Report
          </button>
          {showCustomerResults && (
            <div className="reports-customer-results" role="listbox" aria-label="Sample customers">
              {matchingCustomers.length ? matchingCustomers.map((item) => (
                <button type="button" key={item.id} role="option" aria-selected={customer?.id === item.id} onClick={() => chooseCustomer(item)}>
                  <span><strong>{item.name}</strong><small>{item.id} · {item.branch}</small></span>
                  <ChevronRight size={15} />
                </button>
              )) : <p>No sample customers match that search.</p>}
            </div>
          )}
        </section>

        {customer && application ? (
          <>
            <section className="reports-customer" aria-label="Selected customer and applications">
              <article className="reports-profile">
                <div className="reports-card-title">
                  <span><FolderOpen size={15} /> Customer profile</span>
                  <span className="reports-verified"><BadgeCheck size={13} /> Verified · Sample</span>
                </div>
                <div className="reports-profile-details">
                  <div className="reports-avatar" aria-hidden="true">{customer.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div>
                  <div><h2>{customer.name}</h2><p>{customer.id} · {customer.type}</p></div>
                </div>
                <div className="reports-profile-meta">
                  <span>Branch<b>{customer.branch}</b></span>
                  <span>Occupation<b>{customer.occupation}</b></span>
                  <span>Customer since<b>{customer.since}</b></span>
                </div>
              </article>

              <article className="reports-applications">
                <div className="reports-card-title">
                  <span><Landmark size={15} /> Loan applications</span>
                  <span className="reports-count-pill">{customer.applications.length} {customer.applications.length === 1 ? 'Application' : 'Applications'}</span>
                </div>
                <div className="reports-application-grid">
                  {customer.applications.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className={`reports-application-card${application.id === item.id ? ' selected' : ''}`}
                      onClick={() => {
                        setApplication(item);
                        setReport(null);
                      }}
                      aria-pressed={application.id === item.id}
                    >
                      <span className="reports-radio" aria-hidden="true" />
                      <span className="reports-app-content">
                        <span className="reports-app-top"><strong>{item.id}</strong><span className={`reports-app-status${item.status === 'Disbursed' ? ' disbursed' : ''}`}>{item.status}</span></span>
                        <span className="reports-app-product">{item.product}</span>
                        <span className="reports-app-bottom"><b>{currency(item.requested)}</b><span>Requested</span></span>
                      </span>
                    </button>
                  ))}
                </div>
              </article>
            </section>

            <nav className="reports-tabs" aria-label="Report type">
              {reportTypes.map(({ id, label, subtitle, Icon }) => (
                <button type="button" key={id} className={`reports-tab${activeType === id ? ' active' : ''}`} onClick={() => { setActiveType(id); setReport(null); }} aria-pressed={activeType === id}>
                  <span className="reports-tab-icon"><Icon size={15} /></span>
                  <span className="reports-tab-copy"><strong>{label}</strong><small>{subtitle}</small></span>
                </button>
              ))}
            </nav>

            <section className="reports-workspace" aria-label={`${activeDefinition.label} generator`}>
              <article className="reports-main-card">
                <div className="reports-main-heading">
                  <div><h2>{activeDefinition.label}</h2><p>{activeDefinition.subtitle}</p></div>
                  <span className="reports-ready"><Check size={12} /> Ready to generate</span>
                </div>
                <div className="reports-metrics">
                  {metrics.map(({ label, value, Icon }) => (
                    <div className="reports-metric" key={label}>
                      <span className="reports-metric-icon"><Icon size={15} /></span>
                      <span>{label}<strong>{value}</strong></span>
                    </div>
                  ))}
                </div>
                <div className="reports-section-list">
                  <h3>Included sections</h3>
                  {includedSections.map((section) => <span key={section}><Check size={12} /> {section}</span>)}
                </div>
                <div className="reports-actions">
                  <button type="button" className="reports-button primary" onClick={generateReport}><FileText size={14} /> Generate sample report</button>
                  <button type="button" className="reports-button" onClick={() => report && openReport(report)} disabled={!report}><Eye size={14} /> Preview</button>
                  <button type="button" className="reports-button" onClick={() => printReport()} disabled={!report}><Printer size={14} /> Print</button>
                  <button type="button" className="reports-button" onClick={() => report && exportReport(report, 'pdf')} disabled={!report}><Download size={14} /> PDF</button>
                  <button type="button" className="reports-button" onClick={() => report && exportReport(report, 'xlsx')} disabled={!report}><FileSpreadsheet size={14} /> Excel</button>
                </div>
              </article>

              <aside className="reports-summary-card">
                <h2><FileText size={14} /> Report summary</h2>
                <div className="reports-summary-lines">
                  <div><span>Customer ID</span><strong>{customer.id}</strong></div>
                  <div><span>Application ID</span><strong>{application.id}</strong></div>
                  <div><span>Loan product</span><strong>{application.product}</strong></div>
                  <div><span>Requested amount</span><strong>{currency(application.requested)}</strong></div>
                  <div><span>Report reference</span><strong>{report?.reference || 'Generated on request'}</strong></div>
                  <div><span>Generated by</span><strong>LOS Sample User</strong></div>
                </div>
                <div className="reports-confidential"><ShieldCheck size={14} /> Sample content for internal demonstration only.</div>
              </aside>
            </section>

            {report && (
              <section className="reports-preview" id="report-preview" aria-labelledby="report-preview-title">
                <div className="reports-preview-bar">
                  <div><h2 id="report-preview-title">Report preview</h2><span>{report.name} · {report.reference}</span></div>
                  <div className="reports-preview-actions">
                    <button type="button" className="reports-button" onClick={() => printReport(report)}><Printer size={13} /> Print</button>
                    <button type="button" className="reports-button" onClick={() => exportReport(report, 'pdf')}><Download size={13} /> Download PDF</button>
                    <button type="button" className="reports-button" onClick={() => exportReport(report, 'xlsx')}><FileSpreadsheet size={13} /> Download Excel</button>
                  </div>
                </div>
                <div id="report-preview-document"><ReportDocument report={report} /></div>
              </section>
            )}

            <section className="reports-history" id="reports-history" aria-labelledby="reports-history-title">
              <div className="reports-history-head">
                <h2 id="reports-history-title"><CalendarDays size={14} /> Generated & downloaded reports</h2>
                <a href="#reports-history">View all <ChevronRight size={12} /></a>
              </div>
              <div className="reports-history-wrap">
                <table>
                  <thead><tr><th>Report name</th><th>Customer ID</th><th>Application ID</th><th>Generated on</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {history.length ? history.map(({ report: historyReport, status }) => (
                      <tr key={historyReport.id}>
                        <td className="reports-history-name">{historyReport.name}</td>
                        <td>{historyReport.customer.id}</td>
                        <td>{historyReport.application.id}</td>
                        <td>{historyReport.generatedAt}</td>
                        <td><span className={`reports-history-status${status === 'Downloaded' ? ' downloaded' : ''}`}>{status}</span></td>
                        <td><div className="reports-history-actions">
                          <button type="button" title="Preview report" aria-label={`Preview ${historyReport.name}`} onClick={() => openReport(historyReport)}><Eye size={13} /></button>
                          <button type="button" title="Download Excel" aria-label={`Download Excel for ${historyReport.name}`} onClick={() => exportReport(historyReport, 'xlsx')}><FileSpreadsheet size={13} /></button>
                          <button type="button" title="Print report" aria-label={`Print ${historyReport.name}`} onClick={() => printReport(historyReport)}><Printer size={13} /></button>
                        </div></td>
                      </tr>
                    )) : (
                      <tr><td className="reports-history-empty" colSpan="6">Generated reports will appear here. Generate a sample report to get started.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : (
          <section className="reports-no-customer">
            <Search size={24} />
            <h2>Search for a customer</h2>
            <p>Choose a customer from the sample records to review applications and generate a report.</p>
            <button type="button" className="reports-button primary" onClick={() => setShowCustomerResults(true)}>Browse sample customers</button>
          </section>
        )}
      </main>
    </AppShell>
  );
}
