import { DOCUMENT_TYPES } from '../config/documentTypes';
import type { AppLanguage, DocumentPriority, DocumentStatus, DocumentType } from '../types/document';

const DOC_TYPES_LO = DOCUMENT_TYPES.reduce((acc, item) => {
  acc[item.id] = item.nameLo;
  return acc;
}, {} as Record<DocumentType, string>);

const DOC_TYPES_EN = DOCUMENT_TYPES.reduce((acc, item) => {
  acc[item.id] = item.nameEn;
  return acc;
}, {} as Record<DocumentType, string>);

export const TRANSLATIONS = {
  lo: {
    appName: 'LHSE Smart Document AI',
    orgFull: 'ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ (LHSE)',
    orgLocation: 'ນະຄອນຫຼວງວຽງຈັນ, ສປປ ລາວ',
    tagline: 'ລະບົບຮ່າງ ແລະ ຄຸ້ມຄອງເອກະສານທາງການອັດສະລິຍະດ້ວຍ Gemini AI V2.0',
    nav: {
      home: 'ໜ້າຫຼັກ',
      documents: 'ເອກະສານ',
      ai: 'AI ຮ່າງເອກະສານ',
      approvals: 'ອະນຸມັດ',
      registry: 'ທະບຽນເລກທີ',
      templates: 'ແບບຟອມ',
      archive: 'ຄັງເກັບມ້ຽນ',
      reports: 'ລາຍງານ & ສະຖິຕິ',
      notifications: 'ການແຈ້ງເຕືອນ',
      admin: 'ບໍລິຫານລະບົບ',
      profile: 'ໂປຣໄຟລ໌',
      settings: 'ຕັ້ງຄ່າ',
    },
    actions: {
      newDoc: 'ສ້າງເອກະສານໃໝ່',
      aiDraft: 'ໃຫ້ AI ຊ່ວຍຮ່າງ',
      saveDraft: 'ບັນທຶກສະບັບຮ່າງ',
      submitReview: 'ສົ່ງກວດສອບ',
      forwardApproval: 'ສົ່ງຂໍອະນຸມັດ',
      approveSign: 'ຢັ້ງຢືນ & ລົງລາຍເຊັນ HMAC',
      reject: 'ສົ່ງກັບແກ້ໄຂ',
      registerDoc: 'ລົງທະບຽນເລກທີທາງການ',
      issueDoc: 'ອອກເອກະສານ & ເປີດໃຊ້ QR',
      archiveDoc: 'ເກັບມ້ຽນສຳເນົາ',
      revokeDoc: 'ຍົກເລີກເອກະສານ',
      exportDocx: 'ສົ່ງອອກ DOCX',
      exportCsv: 'ສົ່ງອອກ CSV',
      printPdf: 'ພິມ / PDF (A4)',
      deleteDraft: 'ລຶບສະບັບຮ່າງ',
      signInGoogle: 'ເຂົ້າສູ່ລະບົບດ້ວຍ Google (ອົງກອນ)',
      signOut: 'ອອກຈາກລະບົບ',
      seedDemo: 'ໂຫຼດຂໍ້ມູນຕົວຢ່າງ LHSE',
      searchPlaceholder: 'ຄົ້ນຫາເລກທີ, ຫົວຂໍ້, ພະແນກ...',
      all: 'ທັງໝົດ',
      cancel: 'ຍົກເລີກ',
      save: 'ບັນທຶກ',
      previewA4: 'ເບິ່ງຕົວຢ່າງ A4',
      editMode: 'ໂໝດແກ້ໄຂ',
      markAllRead: 'ໝາຍວ່າອ່ານແລ້ວທັງໝົດ',
    },
    dashboard: {
      welcome: 'ຍິນດີຕ້ອນຮັບສູ່ລະບົບຄຸ້ມຄອງເອກະສານ LHSE V2.0',
      totalDocs: 'ເອກະສານທັງໝົດ',
      pendingApproval: 'ລໍຖ້າດຳເນີນການ',
      registeredDocs: 'ລົງທະບຽນ / ອອກແລ້ວ',
      aiDrafted: 'ຮ່າງດ້ວຍ Gemini AI',
      recentDocs: 'ເອກະສານລ່າສຸດ',
      monthlyTrend: 'ສະຖິຕິເອກະສານປະຈຳເດືອນ',
      byType: 'ແຍກຕາມປະເພດເອກະສານ',
      noDocs: 'ຍັງບໍ່ມີເອກະສານໃນລະບົບ',
      noDocsHint: 'ເລີ່ມຕົ້ນສ້າງເອກະສານໃໝ່ດ້ວຍ AI ຫຼື ໂຫຼດແບບຟອມຕົວຢ່າງຂອງ LHSE.',
    },
    docTypes: DOC_TYPES_LO,
    statuses: {
      draft: 'ສະບັບຮ່າງ',
      submitted: 'ຍື່ນສະເໜີແລ້ວ',
      pending_review: 'ລໍຖ້າກວດສອບ',
      pending_approval: 'ລໍຖ້າອະນຸມັດ',
      returned_for_revision: 'ສົ່ງກັບແກ້ໄຂ',
      rejected: 'ຖືກປະຕິເສດ',
      approved: 'ອະນຸມັດແລ້ວ',
      pending_signature: 'ລໍຖ້າລົງນາມ',
      signed: 'ລົງນາມຢັ້ງຢືນ HMAC ແລ້ວ',
      registered: 'ລົງທະບຽນເລກທີແລ້ວ',
      issued: 'ອອກເອກະສານທາງການແລ້ວ',
      archived: 'ເກັບມ້ຽນຖາວອນ',
      revoked: 'ຖືກຍົກເລີກແລ້ວ',
    } as Record<DocumentStatus, string>,
    priorities: {
      normal: 'ປົກກະຕິ',
      urgent: 'ດ່ວນ',
      confidential: 'ລັບ',
    } as Record<DocumentPriority, string>,
    aiStudio: {
      title: 'Gemini AI Drafting Studio V2',
      subtitle: 'ປ້ອນໃຈຄວາມສຳຄັນ ເພື່ອໃຫ້ AI ຮ່າງເອກະສານທາງການ 21 ປະເພດ ຕາມມາດຕະຖານ ສປປ ລາວ',
      subjectLabel: 'ເລື່ອງ / ຫົວຂໍ້ເອກະສານ',
      recipientLabel: 'ຮຽນ (ຜູ້ຮັບ)',
      departmentLabel: 'ພະແນກຮັບຜິດຊອບ',
      keyPointsLabel: 'ເນື້ອໃນສຳຄັນ ແລະ ຂໍ້ມູນອ້າງອີງ',
      referencesLabel: 'ເອກະສານອ້າງອີງ / ກົດໝາຍ (ຖ້າມີ)',
      toneLabel: 'ລະດັບພາສາ',
      langLabel: 'ພາສາເອກະສານ',
      generateBtn: 'ສ້າງເນື້ອໃນດ້ວຍ AI',
      generating: 'ກຳລັງຮ່າງເອກະສານດ້ວຍ Gemini...',
      polishFormal: 'ປັບສຳນວນທາງການ',
      fixSpellingLao: 'ກວດຕົວສະກົດລາວ',
      shorten: 'ຫຍໍ້ໃຫ້ກະທັດຮັດ',
      expand: 'ຂະຫຍາຍລາຍລະອຽດ',
      translateEn: 'ແປເປັນພາສາອັງກິດ',
      translateLo: 'ແປເປັນພາສາລາວ',
      bilingualParallel: 'ສ້າງສະບັບ 2 ພາສາ',
      summarize: 'ສະຫຼຸບສັງລວມ',
      complianceCheck: 'ກວດສອບຄວາມຄົບຖ້ວນ',
    },
    profile: {
      title: 'ໂປຣໄຟລ໌ ແລະ ການຕັ້ງຄ່າສ່ວນຕົວ',
      role: 'ບົດບາດໃນລະບົບ',
      department: 'ພະແນກ',
      position: 'ຕຳແໜ່ງ',
      themeColor: 'ສີຫຼັກຂອງລະບົບ',
      appearance: 'ຮູບແບບໜ້າຈໍ',
      light: 'ໂໝດສະຫວ່າງ',
      dark: 'ໂໝດມືດ',
      aiModelConfig: 'ການຕັ້ງຄ່າ Gemini AI Model (ສຳລັບຜູ້ດູແລລະບົບ)',
    },
  },
  en: {
    appName: 'LHSE Smart Document AI',
    orgFull: 'Lao Holding State Enterprise (LHSE)',
    orgLocation: 'Vientiane Capital, Lao PDR',
    tagline: 'Enterprise AI-Powered Official Document Drafting & Management System V2.0',
    nav: {
      home: 'Home',
      documents: 'Documents',
      ai: 'AI Studio',
      approvals: 'Approvals',
      registry: 'Registry',
      templates: 'Templates',
      archive: 'Archive',
      reports: 'Reports',
      notifications: 'Notifications',
      admin: 'Administration',
      profile: 'Profile',
      settings: 'Settings',
    },
    actions: {
      newDoc: 'New Document',
      aiDraft: 'Draft with AI',
      saveDraft: 'Save Draft',
      submitReview: 'Submit for Review',
      forwardApproval: 'Forward to Executive',
      approveSign: 'Sign Integrity Proof',
      reject: 'Return for Revision',
      registerDoc: 'Assign Registry Number',
      issueDoc: 'Issue & Activate QR',
      archiveDoc: 'Archive Record',
      revokeDoc: 'Revoke Document',
      exportDocx: 'Export DOCX',
      exportCsv: 'Export CSV',
      printPdf: 'Print / PDF (A4)',
      deleteDraft: 'Delete Draft',
      signInGoogle: 'Sign in with Google (Enterprise)',
      signOut: 'Sign Out',
      seedDemo: 'Load Sample LHSE Documents',
      searchPlaceholder: 'Search doc no., title, department...',
      all: 'All',
      cancel: 'Cancel',
      save: 'Save',
      previewA4: 'A4 Preview',
      editMode: 'Editor Mode',
      markAllRead: 'Mark All Read',
    },
    dashboard: {
      welcome: 'Welcome to LHSE Document Workspace V2.0',
      totalDocs: 'Total Documents',
      pendingApproval: 'In Workflow',
      registeredDocs: 'Registered / Issued',
      aiDrafted: 'Gemini AI Assisted',
      recentDocs: 'Recent Documents',
      monthlyTrend: 'Monthly Document Throughput',
      byType: 'Distribution by Document Type',
      noDocs: 'No documents in workspace yet',
      noDocsHint: 'Create a new document with Gemini AI or load standard LHSE templates to get started.',
    },
    docTypes: DOC_TYPES_EN,
    statuses: {
      draft: 'Draft',
      submitted: 'Submitted',
      pending_review: 'Pending Review',
      pending_approval: 'Pending Approval',
      returned_for_revision: 'Returned for Revision',
      rejected: 'Rejected',
      approved: 'Approved',
      pending_signature: 'Pending Signature',
      signed: 'Signed (HMAC Proof)',
      registered: 'Registered',
      issued: 'Issued',
      archived: 'Archived',
      revoked: 'Revoked',
    } as Record<DocumentStatus, string>,
    priorities: {
      normal: 'Normal',
      urgent: 'Urgent',
      confidential: 'Confidential',
    } as Record<DocumentPriority, string>,
    aiStudio: {
      title: 'Gemini AI Drafting Studio V2',
      subtitle: 'Draft across 21 official Lao PDR document types with anti-fabrication guardrails',
      subjectLabel: 'Document Subject / Title',
      recipientLabel: 'Recipient (To)',
      departmentLabel: 'Issuing Department',
      keyPointsLabel: 'Key Points & Core Details',
      referencesLabel: 'Legal / Policy References (Optional)',
      toneLabel: 'Protocol Tone',
      langLabel: 'Document Language',
      generateBtn: 'Generate Draft with AI',
      generating: 'Drafting official document...',
      polishFormal: 'Polish Official Tone',
      fixSpellingLao: 'Fix Lao Spelling',
      shorten: 'Condense Brief',
      expand: 'Expand Clauses',
      translateEn: 'Translate to English',
      translateLo: 'Translate to Lao',
      bilingualParallel: 'Generate Bilingual',
      summarize: 'Executive Summary',
      complianceCheck: 'Compliance Check',
    },
    profile: {
      title: 'Profile & Workspace Preferences',
      role: 'System Role',
      department: 'Department',
      position: 'Position',
      themeColor: 'Accent Color Theme',
      appearance: 'Display Mode',
      light: 'Light Mode',
      dark: 'Dark Mode',
      aiModelConfig: 'Server-Side Gemini Model Configuration (Admin)',
    },
  },
} as const;

export function getTranslations(lang: AppLanguage) {
  return TRANSLATIONS[lang];
}

export function formatDateVientiane(input?: unknown): string {
  if (!input) {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Vientiane',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date());
  }

  let dateObj: Date;
  if (
    typeof input === 'object' &&
    input !== null &&
    'toDate' in input &&
    typeof (input as { toDate: () => Date }).toDate === 'function'
  ) {
    dateObj = (input as { toDate: () => Date }).toDate();
  } else if (input instanceof Date) {
    dateObj = input;
  } else if (typeof input === 'string' || typeof input === 'number') {
    dateObj = new Date(input);
  } else {
    dateObj = new Date();
  }

  if (Number.isNaN(dateObj.getTime())) {
    return '--/--/----';
  }

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Vientiane',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dateObj);
}
