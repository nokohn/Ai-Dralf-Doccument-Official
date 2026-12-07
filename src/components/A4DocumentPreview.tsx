import DOMPurify from 'dompurify';
import { QRCodeSVG } from 'qrcode.react';
import { VERIFIABLE_STATUSES } from '../config/workflowMatrix';
import { formatDateVientiane } from '../i18n/translations';
import { DEFAULT_A4_MARGINS, type A4MarginConfig, type OfficialDocument } from '../types/document';

interface A4DocumentPreviewProps {
  document: OfficialDocument;
  margins?: A4MarginConfig;
}

export function A4DocumentPreview({ document: docItem, margins }: A4DocumentPreviewProps) {
  const activeMargins = margins || docItem.marginConfig || DEFAULT_A4_MARGINS;
  const cleanHtml = DOMPurify.sanitize(docItem.contentHtml, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'h1', 'h2', 'h3', 'h4',
      'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'blockquote', 'span', 'hr', 'img',
    ],
    ALLOWED_ATTR: ['style', 'data-page-break', 'class', 'src', 'alt'],
    ALLOWED_URI_REGEXP: /^(?:data:image\/(?:png|jpeg|jpg|webp);base64,|https:\/\/)/i,
  });

  const dateDisplay = formatDateVientiane(docItem.createdAt);
  const canVerifyPublicly =
    Boolean(docItem.qrVerifyToken) &&
    (VERIFIABLE_STATUSES as readonly string[]).includes(docItem.status);
  const verifyUrl = canVerifyPublicly
    ? `${window.location.origin}/verify/${encodeURIComponent(docItem.qrVerifyToken)}`
    : '';
  const isDraftWatermark = !(
    ['signed', 'registered', 'issued', 'archived'] as readonly string[]
  ).includes(docItem.status);
  const isRevoked = docItem.status === 'revoked';

  return (
    <div
      id="lhse-a4-print-area"
      style={{
        paddingTop: `${activeMargins.topMm}mm`,
        paddingRight: `${activeMargins.rightMm}mm`,
        paddingBottom: `${activeMargins.bottomMm}mm`,
        paddingLeft: `${activeMargins.leftMm}mm`,
      }}
      className="relative bg-white text-gray-900 border border-gray-200 rounded-2xl shadow-sm mx-auto w-full max-w-[794px] min-h-[1123px] font-official-doc overflow-hidden flex flex-col justify-between"
    >
      {/* Draft / Revoked Watermark */}
      {isRevoked && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center"
        >
          <span className="text-5xl md:text-6xl font-bold tracking-widest text-red-500/15 -rotate-30 uppercase border-4 border-red-500/20 px-8 py-3 rounded-2xl">
            REVOKED / ຖືກຍົກເລີກ
          </span>
        </div>
      )}
      {!isRevoked && isDraftWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center"
        >
          <span className="text-5xl md:text-6xl font-bold tracking-widest text-gray-400/15 -rotate-30 uppercase">
            DRAFT · ສະບັບຮ່າງ
          </span>
        </div>
      )}

      <div className="relative z-10">
        {/* Official Lao PDR Header */}
        <div className="text-center mb-6">
          <p className="text-sm md:text-base font-bold">
            ສາທາລະນະລັດ ປະຊາທິປະໄຕ ປະຊາຊົນລາວ
          </p>
          <p className="text-xs md:text-sm font-semibold mt-0.5">
            ສັນຕິພາບ ເອກະລາດ ປະຊາທິປະໄຕ ເອກະພາບ ວັດທະນາຖາວອນ
          </p>
          <div className="w-28 h-px bg-gray-800 mx-auto mt-2" />
        </div>

        {/* LHSE Letterhead & Document Reference */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 mb-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/lhse_emblem_logo_1796628505667.jpg"
              alt="LHSE Emblem"
              referrerPolicy="no-referrer"
              className="w-14 h-14 object-contain shrink-0"
            />
            <div>
              <p className="text-sm font-bold text-gray-900">
                ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ (LHSE)
              </p>
              <p className="text-xs text-gray-600">
                Lao Holding State Enterprise
              </p>
              <p className="text-xs text-gray-700 mt-0.5">
                {docItem.department}
              </p>
            </div>
          </div>

          <div className="sm:text-right text-xs md:text-sm space-y-1">
            <p className="font-tabular font-semibold">
              ເລກທີ / Ref: {docItem.registryCode || docItem.docNumber}
            </p>
            <p>
              ນະຄອນຫຼວງວຽງຈັນ, ວັນທີ {dateDisplay}
            </p>
            {docItem.priority === 'confidential' && (
              <p className="text-[11px] font-bold text-red-700 uppercase tracking-wider">
                ລັບ / CONFIDENTIAL
              </p>
            )}
          </div>
        </div>

        {/* Document Subject, Recipient & References */}
        <div className="mb-5 space-y-2">
          <h2 className="text-base md:text-lg font-bold text-gray-900 leading-relaxed">
            {docItem.title}
          </h2>
          {docItem.titleEn && docItem.titleEn !== docItem.title && (
            <p className="text-xs md:text-sm text-gray-600">
              {docItem.titleEn}
            </p>
          )}
          {docItem.recipient && (
            <p className="text-sm pt-1">
              <span className="font-bold">ຮຽນ / To:</span> {docItem.recipient}
            </p>
          )}
          {docItem.references && (
            <p className="text-xs text-gray-700">
              <span className="font-bold">ອີງຕາມ / Ref:</span> {docItem.references}
            </p>
          )}
        </div>

        {/* Sanitized Rich HTML Content */}
        <div
          className="prose prose-sm max-w-none text-gray-900 leading-relaxed space-y-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mt-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-gray-300 [&_th]:bg-gray-50 [&_th]:p-2 [&_td]:border [&_td]:border-gray-300 [&_td]:p-2 [&_img]:max-w-full [&_img]:rounded-lg"
          dangerouslySetInnerHTML={{ __html: cleanHtml }}
        />
      </div>

      {/* Official Signature, Stamp & QR Verification Footer */}
      <div className="relative z-10 mt-12 pt-6 border-t border-gray-200 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
          <div className="flex items-center gap-3">
            {canVerifyPublicly ? (
              <div className="p-2 bg-white border border-gray-200 rounded-lg">
                <QRCodeSVG value={verifyUrl} size={78} level="M" />
              </div>
            ) : (
              <div className="w-[94px] h-[94px] rounded-lg border border-dashed border-gray-300 flex items-center justify-center text-[10px] text-gray-400 text-center px-2">
                QR issued after signing
              </div>
            )}
            <div className="text-[11px] text-gray-600 space-y-0.5">
              <p className="font-semibold text-gray-800">
                LHSE Integrity Verification
              </p>
              <p className="font-tabular">
                Token: {canVerifyPublicly ? docItem.qrVerifyToken : 'PENDING-ISSUANCE'}
              </p>
              {docItem.signatureHash && (
                <p className="font-tabular">
                  HMAC Proof: {docItem.signatureHash.slice(0, 26)}...
                </p>
              )}
              {isRevoked && (
                <p className="text-red-600 font-semibold">
                  Revoked: {docItem.revokedAt} ({docItem.revocationReason})
                </p>
              )}
            </div>
          </div>

          <div className="flex items-end gap-4">
            {/* Digital Stamp Placeholder / Seal */}
            {(['signed', 'registered', 'issued', 'archived'] as readonly string[]).includes(docItem.status) && (
              <div className="w-20 h-20 rounded-full border-2 border-[#087C60]/50 flex flex-col items-center justify-center text-center p-1 text-[9px] font-bold text-[#087C60]">
                <span>LHSE SEAL</span>
                <span className="font-tabular text-[8px]">{docItem.registryCode || 'VERIFIED'}</span>
              </div>
            )}

            <div className="sm:text-center min-w-[190px]">
              <p className="text-xs font-bold text-gray-900">
                {docItem.approverName ? 'ຜູ້ອະນຸມັດ / Authorized Signatory' : 'ຜູ້ຮ່າງເອກະສານ / Prepared By'}
              </p>
              <div className="h-12 flex items-center justify-center my-1">
                {docItem.signatureHash ? (
                  <span className="text-[11px] font-semibold text-[#087C60] border border-[#087C60]/40 px-2.5 py-1 rounded-lg">
                    HMAC Proof · {docItem.signedAt}
                  </span>
                ) : (
                  <span className="text-xs text-gray-400 italic">
                    ({docItem.status})
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-gray-900">
                {docItem.signedByName || docItem.approverName || docItem.ownerName}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-gray-400 pt-2 border-t border-gray-100">
          <span>LHSE Smart Document AI V2.0 · {docItem.integrityProofType || 'HMAC-SHA256-INTEGRITY-PROOF'}</span>
          <span className="font-tabular">v{docItem.version || 1} · Page 1</span>
        </div>
      </div>
    </div>
  );
}
