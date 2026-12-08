import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileCheck2,
  Globe,
  Lock,
  Moon,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { getDocumentTypeDefinition } from '../config/documentTypes';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateVientiane } from '../i18n/translations';
import { requestVerifyToken, type PublicVerifyResponse } from '../services/aiClient';

export function VerifyTokenPage() {
  const { token: paramToken } = useParams<{ token?: string }>();
  const navigate = useNavigate();
  const { language, setLanguage, themeMode, toggleThemeMode } = useTheme();

  const [inputToken, setInputToken] = useState(paramToken || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicVerifyResponse | null>(null);

  useEffect(() => {
    const t = (paramToken || '').trim();
    setInputToken(t);
    if (!t) {
      setResult(null);
      return;
    }
    let active = true;
    setLoading(true);
    requestVerifyToken(t)
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) {
          setResult({
            valid: false,
            verificationStatus: 'not_found',
            error: err instanceof Error ? err.message : 'Verification failed',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paramToken]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputToken.trim();
    if (!cleaned) return;
    navigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  const docTypeLabel = result?.docType
    ? language === 'lo'
      ? getDocumentTypeDefinition(result.docType).nameLo
      : getDocumentTypeDefinition(result.docType).nameEn
    : '—';

  return (
    <div className="min-h-screen bg-[#F4F7F5] dark:bg-[#111827] text-[#1F2937] dark:text-slate-100 flex flex-col">
      {/* Compact Public Verification Header */}
      <header
        style={{ backgroundColor: 'var(--accent-primary)' }}
        className="text-white px-4 sm:px-8 h-16 flex items-center justify-between shadow-sm"
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/src/assets/images/lhse_emblem_logo_1796628505667.jpg"
            alt="LHSE"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-xl object-cover bg-white shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold truncate">
              {language === 'lo' ? 'ລະບົບກວດສອບຄວາມຖືກຕ້ອງ LHSE' : 'LHSE Official Document Verification'}
            </p>
            <p className="text-[11px] text-white/80 truncate">
              Lao Holding State Enterprise · Lao PDR
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage(language === 'lo' ? 'en' : 'lo')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{language === 'lo' ? 'EN' : 'ລາວ'}</span>
          </button>
          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label="Toggle theme"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25"
          >
            {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-[var(--accent-primary)]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{language === 'lo' ? 'ກັບຄືນສູ່ລະບົບ LHSE' : 'Open LHSE Workspace'}</span>
          </Link>
        </div>

        {/* Manual Token Input Card */}
        <form
          onSubmit={handleLookupSubmit}
          className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 space-y-3 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[var(--accent-primary)]" />
            <h1 className="text-base font-bold text-gray-900 dark:text-white">
              {language === 'lo'
                ? 'ກວດສອບລະຫັດ QR ຫຼື ລະຫັດຢັ້ງຢືນເອກະສານ'
                : 'Verify Official Document Token'}
            </h1>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {language === 'lo'
              ? 'ປ້ອນລະຫັດ Token ທີ່ປະກົດຢູ່ລຸ່ມ QR Code ຂອງເອກະສານທາງການ LHSE (ຕົວຢ່າງ: LHSE_...)'
              : 'Enter the verification token printed below the QR code on an official LHSE document.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={inputToken}
                onChange={(e) => setInputToken(e.target.value)}
                placeholder="LHSE_..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm font-mono bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <button
              type="submit"
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap"
            >
              {language === 'lo' ? 'ກວດສອບດຽວນີ້' : 'Verify Token'}
            </button>
          </div>
        </form>

        {/* Verification Result */}
        {loading ? (
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-10 text-center space-y-3">
            <div className="w-9 h-9 mx-auto rounded-full border-4 border-[var(--accent-primary)] border-t-transparent animate-spin" />
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {language === 'lo' ? 'ກຳລັງກວດສອບກັບຖານຂໍ້ມູນທະບຽນ LHSE...' : 'Checking official LHSE registry...'}
            </p>
          </div>
        ) : result ? (
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-5 shadow-sm">
            {/* Status Header */}
            {result.verificationStatus === 'valid' ? (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-emerald-900 dark:text-emerald-200">
                    {language === 'lo'
                      ? 'ເອກະສານທາງການຖືກຕ້ອງ ແລະ ຍັງມີຜົນບັງຄັບໃຊ້'
                      : 'Verified Official LHSE Record (Active)'}
                  </h2>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                    {language === 'lo'
                      ? 'ຢັ້ງຢືນດ້ວຍລະຫັດກວດສອບຄວາມສົມບູນ HMAC-SHA256 ຈາກເຊີບເວີ LHSE'
                      : 'Authenticated via server-side constant-time HMAC-SHA256 cryptographic integrity proof.'}
                  </p>
                </div>
              </div>
            ) : result.verificationStatus === 'revoked' ? (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900">
                <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-red-900 dark:text-red-200">
                    {language === 'lo' ? 'ເອກະສານສະບັບນີ້ຖືກຍົກເລີກແລ້ວ (REVOKED)' : 'Document Revoked'}
                  </h2>
                  <p className="text-xs text-red-800 dark:text-red-300 mt-1">
                    {result.revocationReason ||
                      (language === 'lo' ? 'ຖືກຍົກເລີກໂດຍຄະນະບໍລິຫານ LHSE' : 'Revoked by authorized LHSE leadership.')}
                  </p>
                  {result.revokedAt && (
                    <p className="text-[11px] text-red-700 dark:text-red-400 mt-1 font-mono">
                      Revoked: {formatDateVientiane(result.revokedAt)}
                    </p>
                  )}
                </div>
              </div>
            ) : result.verificationStatus === 'superseded' ? (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
                <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <h2 className="text-base font-bold text-amber-900 dark:text-amber-200">
                    {language === 'lo' ? 'ລະຫັດ Token ນີ້ຖືກແທນທີ່ດ້ວຍສະບັບໃໝ່ (SUPERSEDED)' : 'Verification Token Superseded'}
                  </h2>
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    {language === 'lo'
                      ? 'ມີການອອກລະຫັດຢັ້ງຢືນສະບັບໃໝ່ແທນທີ່ສະບັບນີ້ແລ້ວ.'
                      : 'A newer official issuance replaced this verification token.'}
                  </p>
                  {result.supersededByToken && (
                    <Link
                      to={`/verify/${encodeURIComponent(result.supersededByToken)}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 underline"
                    >
                      {language === 'lo' ? 'ກວດສອບສະບັບຫຼ້າສຸດ' : 'Inspect Latest Replacement Token'} →
                    </Link>
                  )}
                </div>
              </div>
            ) : result.verificationStatus === 'not_officially_issued' || result.verificationStatus === 'pending' ? (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900">
                <AlertTriangle className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-blue-900 dark:text-blue-200">
                    {language === 'lo' ? 'ຍັງບໍ່ທັນອອກເລກທະບຽນທາງການ (Pending Issuance)' : 'Not Officially Issued Yet'}
                  </h2>
                  <p className="text-xs text-blue-800 dark:text-blue-300 mt-0.5">
                    {language === 'lo'
                      ? 'ເອກະສານນີ້ຍັງຢູ່ໃນຂັ້ນຕອນພາຍໃນ ຍັງບໍ່ໄດ້ຮັບການອອກເອກະສານທາງການ.'
                      : 'This document is in internal signing/registry workflow and has not been officially issued.'}
                  </p>
                </div>
              </div>
            ) : result.verificationStatus === 'integrity_check_failed' ? (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900">
                <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-red-900 dark:text-red-200">
                    {language === 'lo' ? 'ການກວດສອບຫຼັກຖານຄວາມສົມບູນບໍ່ຜ່ານ (INTEGRITY CHECK FAILED)' : 'Cryptographic Integrity Check Failed'}
                  </h2>
                  <p className="text-xs text-red-800 dark:text-red-300 mt-0.5">
                    {result.error ||
                      (language === 'lo'
                        ? 'ຫຼັກຖານ HMAC-SHA256 ບໍ່ກົງກັບຂໍ້ມູນທີ່ເຊີບເວີບັນທຶກໄວ້.'
                        : 'Stored HMAC-SHA256 proof failed server verification.')}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
                <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-amber-900 dark:text-amber-200">
                    {language === 'lo' ? 'ບໍ່ພົບຂໍ້ມູນການຢັ້ງຢືນໃນລະບົບ' : 'Verification Record Not Found'}
                  </h2>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                    {result.error ||
                      (language === 'lo'
                        ? 'ກະລຸນາກວດສອບລະຫັດ Token ຄືນໃໝ່ ຫຼື ຕິດຕໍ່ຫ້ອງການບໍລິຫານ LHSE.'
                        : 'Invalid or unregistered verification token.')}
                  </p>
                </div>
              </div>
            )}

            {/* Confidential Redaction Banner */}
            {result.isConfidential && (
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-100 dark:bg-gray-800 text-xs text-gray-700 dark:text-gray-200">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {language === 'lo'
                    ? 'ເອກະສານຊັ້ນຄວາມລັບ — ລະບົບສະແດງສະເພາະສະຖານະການຢັ້ງຢືນເທົ່ານັ້ນ (ປົກປິດຫົວຂໍ້ ແລະ ເນື້ອໃນ).'
                    : 'Confidential Classification — Document title and body content are strictly withheld from public view.'}
                </span>
              </div>
            )}

            {/* Verification Metadata Table */}
            {(result.verificationStatus === 'valid' ||
              result.verificationStatus === 'revoked' ||
              result.verificationStatus === 'superseded' ||
              result.verificationStatus === 'not_officially_issued') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-gray-100 dark:border-gray-800">
                <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70">
                  <p className="text-gray-500 dark:text-gray-400">
                    {language === 'lo' ? 'ອົງກອນຜູ້ອອກເອກະສານ' : 'Issuing Organization'}
                  </p>
                  <p className="font-semibold text-gray-900 dark:text-white mt-0.5">
                    {result.issuingOrg || 'Lao Holding State Enterprise (LHSE)'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70">
                  <p className="text-gray-500 dark:text-gray-400">
                    {language === 'lo' ? 'ເລກທະບຽນ / ເລກທີເອກະສານ' : 'Registry / Document No.'}
                  </p>
                  <p className="font-semibold font-tabular text-gray-900 dark:text-white mt-0.5">
                    {result.registryCode || result.docNumber || '—'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70">
                  <p className="text-gray-500 dark:text-gray-400">
                    {language === 'lo' ? 'ປະເພດເອກະສານ' : 'Document Type'}
                  </p>
                  <p className="font-semibold text-gray-900 dark:text-white mt-0.5">{docTypeLabel}</p>
                </div>

                <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70">
                  <p className="text-gray-500 dark:text-gray-400">
                    {language === 'lo' ? 'ພະແນກຮັບຜິດຊອບ' : 'Issuing Department'}
                  </p>
                  <p className="font-semibold text-gray-900 dark:text-white mt-0.5">
                    {result.department || '—'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70">
                  <p className="text-gray-500 dark:text-gray-400">
                    {language === 'lo' ? 'ວັນທີອອກ / ວັນທີລົງນາມ' : 'Issue / Signing Date'}
                  </p>
                  <p className="font-semibold font-tabular text-gray-900 dark:text-white mt-0.5">
                    {formatDateVientiane(result.issueDate || result.signedAt)}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70">
                  <p className="text-gray-500 dark:text-gray-400">
                    {language === 'lo' ? 'ປະເພດຫຼັກຖານຄວາມສົມບູນ' : 'Integrity Proof & Key'}
                  </p>
                  <p className="font-mono font-semibold text-gray-900 dark:text-white mt-0.5 inline-flex items-center gap-1 flex-wrap">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    <span>{result.integrityProofType || 'HMAC-SHA256-INTEGRITY-PROOF'}</span>
                    {result.signingKeyId && (
                      <span className="text-[10px] text-gray-500">({result.signingKeyId})</span>
                    )}
                  </p>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-gray-100 dark:border-gray-800 text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 shrink-0" />
              <span>
                {language === 'lo'
                  ? 'ໝາຍເຫດ: ຫຼັກຖານນີ້ແມ່ນການຢັ້ງຢືນຄວາມສົມບູນພາຍໃນອົງກອນ (HMAC-SHA256) ບໍ່ແມ່ນໃບຢັ້ງຢືນ PKI X.509 ສາທາລະນະ.'
                  : 'Notice: Proof represents enterprise HMAC-SHA256 integrity attestation rather than a third-party X.509 PKI certificate.'}
              </span>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
