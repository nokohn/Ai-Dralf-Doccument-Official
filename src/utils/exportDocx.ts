import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { formatDateVientiane } from '../i18n/translations';
import {
  DEFAULT_A4_MARGINS,
  type A4MarginConfig,
  type ImmutableDocumentSnapshot,
  type OfficialDocument,
} from '../types/document';

const MM_TO_TWIPS = 56.692913;
const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;

export function mmToTwips(mm: number): number {
  return Math.round(Math.max(5, Math.min(60, mm)) * MM_TO_TWIPS);
}

interface InlineRunStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  sizeHalfPoints?: number;
  font?: string;
}

function parseStyleAttr(styleStr: string | null): {
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  sizeHalfPoints?: number;
  font?: string;
  indentTwips?: number;
  lineSpacing?: number;
} {
  if (!styleStr) return {};
  const result: {
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    sizeHalfPoints?: number;
    font?: string;
    indentTwips?: number;
    lineSpacing?: number;
  } = {};

  const alignMatch = styleStr.match(/text-align\s*:\s*(left|center|right|justify)/i);
  if (alignMatch) {
    const dir = alignMatch[1].toLowerCase();
    result.align =
      dir === 'center'
        ? AlignmentType.CENTER
        : dir === 'right'
        ? AlignmentType.RIGHT
        : dir === 'justify'
        ? AlignmentType.JUSTIFIED
        : AlignmentType.LEFT;
  }

  const sizeMatch = styleStr.match(/font-size\s*:\s*(\d+(?:\.\d+)?)\s*(px|pt)/i);
  if (sizeMatch) {
    const val = Number(sizeMatch[1]);
    const unit = sizeMatch[2].toLowerCase();
    const pt = unit === 'px' ? val * 0.75 : val;
    if (pt >= 7 && pt <= 48) {
      result.sizeHalfPoints = Math.round(pt * 2);
    }
  }

  const fontMatch = styleStr.match(/font-family\s*:\s*([^;]+)/i);
  if (fontMatch) {
    result.font = fontMatch[1].split(',')[0].replace(/['"]/g, '').trim();
  }

  const marginLeftMatch = styleStr.match(/margin-left\s*:\s*(\d+(?:\.\d+)?)\s*(px|rem|em)/i);
  if (marginLeftMatch) {
    const val = Number(marginLeftMatch[1]);
    const px = marginLeftMatch[2] === 'px' ? val : val * 16;
    result.indentTwips = Math.round(px * 15);
  }

  const lineMatch = styleStr.match(/line-height\s*:\s*(\d+(?:\.\d+)?)/i);
  if (lineMatch) {
    const ratio = Number(lineMatch[1]);
    if (ratio >= 1 && ratio <= 3) {
      result.lineSpacing = Math.round(ratio * 240);
    }
  }

  return result;
}

function collectTextRuns(node: Node, inherited: InlineRunStyle): TextRun[] {
  const runs: TextRun[] = [];
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      const text = child.textContent || '';
      if (text.length > 0) {
        runs.push(
          new TextRun({
            text,
            bold: inherited.bold,
            italics: inherited.italics,
            underline: inherited.underline ? {} : undefined,
            size: inherited.sizeHalfPoints || 22,
            font: inherited.font || 'Phetsarath OT',
          })
        );
      }
      return;
    }

    if (child.nodeType !== 1) return;
    const el = child as Element;
    const tag = el.tagName.toUpperCase();
    if (tag === 'BR') {
      runs.push(new TextRun({ break: 1 }));
      return;
    }

    const styleInfo = parseStyleAttr(el.getAttribute('style'));
    const nextStyle: InlineRunStyle = {
      bold: inherited.bold || tag === 'STRONG' || tag === 'B' || tag === 'TH',
      italics: inherited.italics || tag === 'EM' || tag === 'I',
      underline: inherited.underline || tag === 'U',
      sizeHalfPoints: styleInfo.sizeHalfPoints || inherited.sizeHalfPoints,
      font: styleInfo.font || inherited.font,
    };

    runs.push(...collectTextRuns(el, nextStyle));
  });
  return runs;
}

function decodeBase64DataUrl(src: string): { data: Uint8Array; type: 'png' | 'jpg' } | null {
  const match = src.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const binStr = atob(match[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  const type = match[1].toLowerCase() === 'png' ? 'png' : 'jpg';
  return { data: bytes, type };
}

export type DocxBodyElement = Paragraph | Table;

export function convertHtmlToDocxBlocks(html: string): DocxBodyElement[] {
  if (typeof DOMParser === 'undefined') {
    const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return plain
      ? [new Paragraph({ children: [new TextRun({ text: plain, size: 22, font: 'Phetsarath OT' })] })]
      : [];
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(html || '<p></p>', 'text/html');
  const blocks: DocxBodyElement[] = [];

  const processNode = (node: Element, listMode?: { ordered: boolean; index: number }): void => {
    const tag = node.tagName.toUpperCase();
    const style = parseStyleAttr(node.getAttribute('style'));

    if (tag === 'HR') {
      blocks.push(new Paragraph({ children: [new PageBreak()] }));
      return;
    }

    if (tag === 'IMG') {
      const src = node.getAttribute('src') || '';
      const imgData = decodeBase64DataUrl(src);
      if (imgData) {
        blocks.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 120 },
            children: [
              new ImageRun({
                data: imgData.data,
                type: imgData.type,
                transformation: { width: 420, height: 240 },
              }),
            ],
          })
        );
      }
      return;
    }

    if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4') {
      const headingMap = {
        H1: HeadingLevel.HEADING_1,
        H2: HeadingLevel.HEADING_2,
        H3: HeadingLevel.HEADING_3,
        H4: HeadingLevel.HEADING_4,
      };
      const defaultSize = tag === 'H1' ? 30 : tag === 'H2' ? 26 : 24;
      const runs = collectTextRuns(node, {
        bold: true,
        sizeHalfPoints: style.sizeHalfPoints || defaultSize,
        font: style.font || 'Phetsarath OT',
      });
      if (runs.length > 0) {
        blocks.push(
          new Paragraph({
            heading: headingMap[tag],
            alignment: style.align,
            spacing: { before: 180, after: 120, line: style.lineSpacing || 340 },
            indent: style.indentTwips ? { left: style.indentTwips } : undefined,
            children: runs,
          })
        );
      }
      return;
    }

    if (tag === 'UL' || tag === 'OL') {
      let itemIndex = 1;
      Array.from(node.children).forEach((child) => {
        if (child.tagName.toUpperCase() === 'LI') {
          processNode(child, { ordered: tag === 'OL', index: itemIndex++ });
        }
      });
      return;
    }

    if (tag === 'LI') {
      const prefix = listMode?.ordered ? `${listMode.index}. ` : '• ';
      const runs = collectTextRuns(node, {
        sizeHalfPoints: style.sizeHalfPoints || 22,
        font: style.font || 'Phetsarath OT',
      });
      blocks.push(
        new Paragraph({
          alignment: style.align,
          indent: { left: 480 + (style.indentTwips || 0) },
          spacing: { after: 100, line: style.lineSpacing || 340 },
          children: [
            new TextRun({ text: prefix, bold: true, size: 22, font: 'Phetsarath OT' }),
            ...runs,
          ],
        })
      );
      return;
    }

    if (tag === 'BLOCKQUOTE') {
      const runs = collectTextRuns(node, {
        italics: true,
        sizeHalfPoints: style.sizeHalfPoints || 22,
        font: style.font || 'Phetsarath OT',
      });
      blocks.push(
        new Paragraph({
          indent: { left: 600 },
          spacing: { before: 100, after: 120, line: style.lineSpacing || 340 },
          children: runs,
        })
      );
      return;
    }

    if (tag === 'TABLE') {
      const rowEls = Array.from(node.querySelectorAll('tr'));
      if (rowEls.length > 0) {
        const rows = rowEls.map((tr) => {
          const cellEls = Array.from(tr.children).filter(
            (c) => c.tagName.toUpperCase() === 'TD' || c.tagName.toUpperCase() === 'TH'
          );
          const cells = cellEls.map((cell) => {
            const isHeader = cell.tagName.toUpperCase() === 'TH';
            const runs = collectTextRuns(cell, {
              bold: isHeader,
              sizeHalfPoints: 20,
              font: 'Phetsarath OT',
            });
            return new TableCell({
              shading: isHeader ? { fill: 'F3F4F6' } : undefined,
              children: [
                new Paragraph({
                  spacing: { before: 60, after: 60 },
                  children: runs.length > 0 ? runs : [new TextRun({ text: '', size: 20 })],
                }),
              ],
            });
          });
          return new TableRow({ children: cells });
        });
        blocks.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' },
              left: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' },
              right: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' },
              insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' },
            },
            rows,
          })
        );
      }
      return;
    }

    if (tag === 'P' || tag === 'DIV') {
      const childImg = node.querySelector('img');
      if (childImg && node.textContent?.trim() === '') {
        processNode(childImg);
        return;
      }
      const runs = collectTextRuns(node, {
        sizeHalfPoints: style.sizeHalfPoints || 22,
        font: style.font || 'Phetsarath OT',
      });
      if (runs.length > 0) {
        blocks.push(
          new Paragraph({
            alignment: style.align,
            indent: style.indentTwips ? { left: style.indentTwips } : undefined,
            spacing: { after: 140, line: style.lineSpacing || 340 },
            children: runs,
          })
        );
      }
      return;
    }

    Array.from(node.children).forEach((child) => processNode(child));
  };

  Array.from(parsed.body.children).forEach((child) => processNode(child));

  if (blocks.length === 0) {
    const raw = (parsed.body.textContent || '').trim();
    if (raw) {
      blocks.push(
        new Paragraph({
          children: [new TextRun({ text: raw, size: 22, font: 'Phetsarath OT' })],
        })
      );
    }
  }
  return blocks;
}

export async function buildOfficialDocxDocument(
  rawDocItem: OfficialDocument,
  customMargins?: A4MarginConfig,
  immutableSnapshot?: ImmutableDocumentSnapshot | null
): Promise<Document> {
  const docItem: OfficialDocument =
    immutableSnapshot &&
    (['signed', 'registered', 'issued', 'archived', 'revoked'] as readonly string[]).includes(
      rawDocItem.status
    )
      ? {
          ...rawDocItem,
          title: immutableSnapshot.title || rawDocItem.title,
          titleEn: immutableSnapshot.titleEn || rawDocItem.titleEn,
          department: immutableSnapshot.department || rawDocItem.department,
          recipient: immutableSnapshot.recipient ?? rawDocItem.recipient,
          references: immutableSnapshot.references ?? rawDocItem.references,
          contentHtml: immutableSnapshot.contentHtml || rawDocItem.contentHtml,
          docNumber: immutableSnapshot.docNumber || rawDocItem.docNumber,
          registryCode: immutableSnapshot.registryCode || rawDocItem.registryCode,
          signedAt: immutableSnapshot.signedAt || rawDocItem.signedAt,
          signedByName: immutableSnapshot.signerName || rawDocItem.signedByName,
          signatureHash: immutableSnapshot.signatureHash || rawDocItem.signatureHash,
          qrVerifyToken: immutableSnapshot.qrVerifyToken || rawDocItem.qrVerifyToken,
          signingKeyId: immutableSnapshot.signingKeyId || rawDocItem.signingKeyId,
          version: immutableSnapshot.version || rawDocItem.version,
        }
      : rawDocItem;

  const margins = customMargins || docItem.marginConfig || DEFAULT_A4_MARGINS;
  const dateStr = formatDateVientiane(docItem.createdAt);
  const bodyBlocks = convertHtmlToDocxBlocks(docItem.contentHtml);

  const headerBlocks: DocxBodyElement[] = [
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
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `${docItem.department}   |   ເລກທີ / Ref: ${docItem.registryCode || docItem.docNumber}   |   ວັນທີ: ${dateStr}`,
          size: 22,
          font: 'Phetsarath OT',
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 140 },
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
    headerBlocks.push(
      new Paragraph({
        spacing: { after: 140 },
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

  if (docItem.references) {
    headerBlocks.push(
      new Paragraph({
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: `ອີງຕາມ / Ref: ${docItem.references}`,
            italics: true,
            size: 21,
            font: 'Phetsarath OT',
          }),
        ],
      })
    );
  }

  const footerBlocks: DocxBodyElement[] = [];
  if (docItem.signatureHash) {
    footerBlocks.push(
      new Paragraph({
        spacing: { before: 320 },
        alignment: AlignmentType.RIGHT,
        children: [
          new TextRun({
            text: `Authorized Signatory: ${docItem.signedByName || docItem.approverName || 'LHSE Executive'} (${docItem.signedAt})`,
            bold: true,
            size: 20,
            font: 'Phetsarath OT',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [
          new TextRun({
            text: `HMAC-SHA256 Proof (${docItem.signingKeyId || 'k1'}) | Token: ${docItem.qrVerifyToken} | Digest: ${docItem.signatureHash.slice(0, 34)}...`,
            size: 16,
            font: 'Courier New',
          }),
        ],
      })
    );
  }

  return new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: A4_WIDTH_TWIPS,
              height: A4_HEIGHT_TWIPS,
            },
            margin: {
              top: mmToTwips(margins.topMm),
              right: mmToTwips(margins.rightMm),
              bottom: mmToTwips(margins.bottomMm),
              left: mmToTwips(margins.leftMm),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `LHSE Official Document · ${docItem.registryCode || docItem.docNumber} · Page `,
                    size: 16,
                    font: 'Phetsarath OT',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 16,
                    font: 'Phetsarath OT',
                  }),
                ],
              }),
            ],
          }),
        },
        children: [...headerBlocks, ...bodyBlocks, ...footerBlocks],
      },
    ],
  });
}

export async function exportDocumentToDocx(
  docItem: OfficialDocument,
  customMargins?: A4MarginConfig,
  immutableSnapshot?: ImmutableDocumentSnapshot | null
): Promise<void> {
  const wordDoc = await buildOfficialDocxDocument(docItem, customMargins, immutableSnapshot);
  const blob = await Packer.toBlob(wordDoc);
  const safeFile = (
    immutableSnapshot?.registryCode ||
    docItem.registryCode ||
    immutableSnapshot?.docNumber ||
    docItem.docNumber ||
    docItem.id
  ).replace(/[^a-zA-Z0-9_-]/g, '_');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `LHSE_${safeFile}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
