import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { saveAs } from 'file-saver';
import { formatDateVientiane } from '../i18n/translations';
import type { OfficialDocument } from '../types/document';

function extractLinesFromHtml(html: string): string[] {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const blocks = parsed.body.querySelectorAll('p, h1, h2, h3, h4, li, tr');
  const lines: string[] = [];

  if (blocks.length === 0) {
    const raw = (parsed.body.textContent || '').trim();
    if (raw) lines.push(raw);
    return lines;
  }

  blocks.forEach((node) => {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) {
      lines.push(node.tagName === 'LI' ? `• ${text}` : text);
    }
  });
  return lines;
}

export async function exportDocumentToDocx(docItem: OfficialDocument): Promise<void> {
  const bodyLines = extractLinesFromHtml(docItem.contentHtml);
  const dateStr = formatDateVientiane(docItem.createdAt);

  const paragraphs: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: 'ສາທາລະນະລັດ ປະຊາທິປະໄຕ ປະຊາຊົນລາວ',
          bold: true,
          size: 26,
          font: 'Phetsarath OT',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: 'ສັນຕິພາບ ເອກະລາດ ປະຊາທິປະໄຕ ເອກະພາບ ວັດທະນາຖາວອນ',
          bold: true,
          size: 24,
          font: 'Phetsarath OT',
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: 'ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ (LHSE)',
          bold: true,
          size: 24,
          font: 'Phetsarath OT',
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${docItem.department}  |  Ref: ${docItem.registryCode || docItem.docNumber}  |  Date: ${dateStr}`,
          size: 22,
          font: 'Phetsarath OT',
        }),
      ],
      spacing: { after: 240 },
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 160 },
      children: [
        new TextRun({
          text: docItem.title,
          bold: true,
          size: 26,
          font: 'Phetsarath OT',
        }),
      ],
    }),
  ];

  if (docItem.recipient) {
    paragraphs.push(
      new Paragraph({
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: `ຮຽນ / To: ${docItem.recipient}`,
            bold: true,
            size: 22,
            font: 'Phetsarath OT',
          }),
        ],
      })
    );
  }

  for (const line of bodyLines) {
    paragraphs.push(
      new Paragraph({
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: line,
            size: 22,
            font: 'Phetsarath OT',
          }),
        ],
      })
    );
  }

  if (docItem.signatureHash) {
    paragraphs.push(
      new Paragraph({
        spacing: { before: 320 },
        children: [
          new TextRun({
            text: `Signed by: ${docItem.approverName || 'Executive Approver'} (${docItem.signedAt})`,
            bold: true,
            size: 20,
            font: 'Phetsarath OT',
          }),
        ],
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `Verification Token: ${docItem.qrVerifyToken} | Digest: ${docItem.signatureHash.slice(0, 32)}...`,
            size: 18,
            font: 'Courier New',
          }),
        ],
      })
    );
  }

  const wordDoc = new Document({
    sections: [{ children: paragraphs }],
  });

  const blob = await Packer.toBlob(wordDoc);
  const safeFile = (docItem.registryCode || docItem.docNumber || docItem.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  saveAs(blob, `LHSE_${safeFile}.docx`);
}
