import DOMPurify from 'dompurify';
import { QRCodeSVG } from 'qrcode.react';
import { formatDateVientiane } from '../i18n/translations';
import type { OfficialDocument } from '../types/document';

interface A4DocumentPreviewProps {
  document: OfficialDocument;
}

export function A4DocumentPreview({ document: docItem }: A4DocumentPreviewProps) {
  const cleanHtml = DOMPurify.sanitize(docItem.contentHtml, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote'],
    ALLOWED_ATTR: ['style'],
  });

  const dateDisplay = formatDateVientiane(docItem.createdAt);
  const verifyUrl = `${window.location.origin}/registry?verify=${encodeURIComponent(docItem.qrVerifyToken || docItem.docNumber)}`;

  return (
    <div
      id="lhse-a4-print-area"
      className="bg-white text-gray-900 border border-gray-200 rounded-2xl shadow-sm mx-auto w-full max-w-[794px] p-6 md:p-12 font-official-doc"
    >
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
        </div>
      </div>

      {/* Document Subject */}
      <div className="mb-5">
        <h2 className="text-base md:text-lg font-bold text-gray-900 leading-relaxed">
          {docItem.title}
        </h2>
        {docItem.titleEn && docItem.titleEn !== docItem.title && (
          <p className="text-xs md:text-sm text-gray-600 mt-0.5">
            {docItem.titleEn}
          </p>
        )}
        {docItem.recipient && (
          <p className="text-sm mt-3">
            <span className="font-bold">ຮຽນ / To:</span> {docItem.recipient}
          </p>
        )}
      </div>

      {/* Sanitized Rich HTML Content */}
      <div
        className="prose prose-sm max-w-none text-gray-900 leading-relaxed space-y-3 [&_h3]:text-base [&_h3]:font-bold [&_h3]:mt-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-gray-300 [&_th]:p-2 [&_td]:border [&_td]:border-gray-300 [&_td]:p-2"
        dangerouslySetInnerHTML={{ __html: cleanHtml }}
      />

      {/* Official Signature & QR Verification Footer */}
      <div className="mt-12 pt-6 border-t border-gray-200 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white border border-gray-200 rounded-lg">
            <QRCodeSVG value={verifyUrl} size={76} level="M" />
          </div>
          <div className="text-[11px] text-gray-600 space-y-0.5">
            <p className="font-semibold text-gray-800">LHSE Digital Verification</p>
            <p className="font-tabular">
              Token: {docItem.qrVerifyToken || 'PENDING-APPROVAL'}
            </p>
            {docItem.signatureHash && (
              <p className="font-tabular">
                Digest: {docItem.signatureHash.slice(0, 26)}...
              </p>
            )}
          </div>
        </div>

        <div className="sm:text-center min-w-[200px]">
          <p className="text-xs font-bold text-gray-900">
            {docItem.approverName ? 'ຜູ້ອະນຸມັດ / Authorized Signatory' : 'ຜູ້ຮ່າງເອກະສານ / Prepared By'}
          </p>
          <div className="h-12 flex items-center justify-center my-1">
            {docItem.signatureHash ? (
              <span className="text-xs font-semibold text-[#087C60] border border-[#087C60]/40 px-3 py-1 rounded-lg">
                Digitally Signed · {docItem.signedAt}
              </span>
            ) : (
              <span className="text-xs text-gray-400 italic">
                ({docItem.status})
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-gray-900">
            {docItem.approverName || docItem.ownerName}
          </p>
        </div>
      </div>
    </div>
  );
}
