import type { AppLanguage, DocumentStatus, DocumentType, DocumentPriority } from '../types/document';

export const TRANSLATIONS = {
  lo: {
    appName: 'LHSE Smart Document AI',
    orgFull: 'ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ (LHSE)',
    orgLocation: 'ນະຄອນຫຼວງວຽງຈັນ, ສປປ ລາວ',
    tagline: 'ລະບົບຮ່າງ ແລະ ຄຸ້ມຄອງເອກະສານທາງການອັດສະລິຍະດ້ວຍ Gemini AI',
    nav: {
      home: 'ໜ້າຫຼັກ',
      documents: 'ເອກະສານ',
      ai: 'AI ຮ່າງເອກະສານ',
      approvals: 'ອະນຸມັດ',
      registry: 'ທະບຽນເລກທີ',
      templates: 'ແບບຟອມ',
      profile: 'ໂປຣໄຟລ໌',
      settings: 'ຕັ້ງຄ່າ',
    },
    actions: {
      newDoc: 'ສ້າງເອກະສານໃໝ່',
      aiDraft: 'ໃຫ້ AI ຊ່ວຍຮ່າງ',
      saveDraft: 'ບັນທຶກສະບັບຮ່າງ',
      submitReview: 'ສົ່ງກວດສອບ',
      forwardApproval: 'ສົ່ງຂໍອະນຸມັດ',
      approveSign: 'ອະນຸມັດ ແລະ ລົງລາຍເຊັນດິຈິຕອນ',
      reject: 'ສົ່ງກັບແກ້ໄຂ',
      registerDoc: 'ລົງທະບຽນເລກທີທາງການ',
      archiveDoc: 'ເກັບມ້ຽນສຳເນົາ',
      exportDocx: 'ສົ່ງອອກ DOCX',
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
    },
    dashboard: {
      welcome: 'ຍິນດີຕ້ອນຮັບສູ່ລະບົບຄຸ້ມຄອງເອກະສານ LHSE',
      totalDocs: 'ເອກະສານທັງໝົດ',
      pendingApproval: 'ລໍຖ້າອະນຸມັດ',
      registeredDocs: 'ລົງທະບຽນແລ້ວ',
      aiDrafted: 'ຮ່າງດ້ວຍ Gemini AI',
      recentDocs: 'ເອກະສານລ່າສຸດ',
      monthlyTrend: 'ສະຖິຕິເອກະສານປະຈຳເດືອນ',
      byType: 'ແຍກຕາມປະເພດເອກະສານ',
      noDocs: 'ຍັງບໍ່ມີເອກະສານໃນລະບົບ',
      noDocsHint: 'ເລີ່ມຕົ້ນສ້າງເອກະສານໃໝ່ດ້ວຍ AI ຫຼື ໂຫຼດແບບຟອມຕົວຢ່າງຂອງ LHSE.',
    },
    docTypes: {
      official_letter: 'ໜັງສືທາງການ',
      proposal: 'ໃບສະເໜີ',
      memo: 'ບົດບັນທຶກ',
      decision: 'ຂໍ້ຕົກລົງ',
      report: 'ບົດລາຍງານ',
      contract: 'ສັນຍາ / ຂໍ້ຜູກພັນ',
    } as Record<DocumentType, string>,
    statuses: {
      draft: 'ສະບັບຮ່າງ',
      pending_review: 'ລໍຖ້າກວດສອບ',
      pending_approval: 'ລໍຖ້າອະນຸມັດ',
      approved: 'ອະນຸມັດແລ້ວ',
      rejected: 'ສົ່ງກັບແກ້ໄຂ',
      registered: 'ລົງທະບຽນແລ້ວ',
      archived: 'ເກັບມ້ຽນຖາວອນ',
    } as Record<DocumentStatus, string>,
    priorities: {
      normal: 'ປົກກະຕິ',
      urgent: 'ດ່ວນ',
      confidential: 'ລັບ',
    } as Record<DocumentPriority, string>,
    aiStudio: {
      title: 'Gemini AI Drafting Studio',
      subtitle: 'ປ້ອນໃຈຄວາມສຳຄັນ ເພື່ອໃຫ້ AI ຮ່າງເອກະສານທາງການຕາມມາດຕະຖານ ສປປ ລາວ',
      subjectLabel: 'ເລື່ອງ / ຫົວຂໍ້ເອກະສານ',
      recipientLabel: 'ຮຽນ (ຜູ້ຮັບ)',
      departmentLabel: 'ພະແນກຮັບຜິດຊອບ',
      keyPointsLabel: 'ເນື້ອໃນສຳຄັນ ແລະ ບ່ອນອີງ',
      toneLabel: 'ລະດັບພາສາ',
      langLabel: 'ພາສາເອກະສານ',
      generateBtn: 'ສ້າງເນື້ອໃນດ້ວຍ AI',
      generating: 'ກຳລັງຮ່າງເອກະສານດ້ວຍ Gemini...',
      polishFormal: 'ປັບສຳນວນທາງການ',
      shorten: 'ຫຍໍ້ໃຫ້ກະທັດຮັດ',
      expand: 'ຂະຫຍາຍລາຍລະອຽດ',
      translateEn: 'ແປເປັນພາສາອັງກິດ',
      translateLo: 'ແປເປັນພາສາລາວ',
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
    tagline: 'Enterprise AI-Powered Official Document Drafting & Management System',
    nav: {
      home: 'Home',
      documents: 'Documents',
      ai: 'AI Studio',
      approvals: 'Approvals',
      registry: 'Registry',
      templates: 'Templates',
      profile: 'Profile',
      settings: 'Settings',
    },
    actions: {
      newDoc: 'New Document',
      aiDraft: 'Draft with AI',
      saveDraft: 'Save Draft',
      submitReview: 'Submit for Review',
      forwardApproval: 'Forward to Executive',
      approveSign: 'Approve & Digital Sign',
      reject: 'Return for Revision',
      registerDoc: 'Assign Registry Number',
      archiveDoc: 'Archive Record',
      exportDocx: 'Export DOCX',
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
    },
    dashboard: {
      welcome: 'Welcome to LHSE Document Workspace',
      totalDocs: 'Total Documents',
      pendingApproval: 'Pending Approval',
      registeredDocs: 'Registered Official',
      aiDrafted: 'Gemini AI Assisted',
      recentDocs: 'Recent Documents',
      monthlyTrend: 'Monthly Document Throughput',
      byType: 'Distribution by Document Type',
      noDocs: 'No documents in workspace yet',
      noDocsHint: 'Create a new document with Gemini AI or load standard LHSE templates to get started.',
    },
    docTypes: {
      official_letter: 'Official Letter',
      proposal: 'Proposal',
      memo: 'Memorandum',
      decision: 'Decision',
      report: 'Report',
      contract: 'Agreement',
    } as Record<DocumentType, string>,
    statuses: {
      draft: 'Draft',
      pending_review: 'Pending Review',
      pending_approval: 'Pending Approval',
      approved: 'Approved',
      rejected: 'Returned',
      registered: 'Registered',
      archived: 'Archived',
    } as Record<DocumentStatus, string>,
    priorities: {
      normal: 'Normal',
      urgent: 'Urgent',
      confidential: 'Confidential',
    } as Record<DocumentPriority, string>,
    aiStudio: {
      title: 'Gemini AI Drafting Studio',
      subtitle: 'Provide key context and let Gemini draft structured Lao PDR official documents',
      subjectLabel: 'Document Subject / Title',
      recipientLabel: 'Recipient (To)',
      departmentLabel: 'Issuing Department',
      keyPointsLabel: 'Key Points & Legal / Policy References',
      toneLabel: 'Protocol Tone',
      langLabel: 'Document Language',
      generateBtn: 'Generate Draft with AI',
      generating: 'Drafting official document...',
      polishFormal: 'Polish Official Tone',
      shorten: 'Condense Brief',
      expand: 'Expand Clauses',
      translateEn: 'Translate to English',
      translateLo: 'Translate to Lao',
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
  if (typeof input === 'object' && input !== null && 'toDate' in input && typeof (input as { toDate: () => Date }).toDate === 'function') {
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
