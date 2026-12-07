export const DOCUMENT_TYPE_IDS = [
  'official_letter',
  'notification',
  'meeting_invitation',
  'meeting_minutes',
  'proposal',
  'memo',
  'report',
  'decision',
  'official_order',
  'instruction',
  'authorization_letter',
  'confirmation_letter',
  'reply_letter',
  'approval_request',
  'work_plan',
  'summary_report',
  'internal_correspondence',
  'external_correspondence',
  'contract',
  'bilingual_document',
  'custom_document',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPE_IDS)[number];

export type DocumentCategory =
  | 'correspondence'
  | 'governance'
  | 'executive'
  | 'operations'
  | 'legal';

export interface DocumentTypeDefinition {
  id: DocumentType;
  code: string;
  category: DocumentCategory;
  nameLo: string;
  nameEn: string;
  descriptionLo: string;
  descriptionEn: string;
  requiredFields: Array<'title' | 'department' | 'recipient' | 'contentHtml' | 'references'>;
  recommendedTone: 'formal' | 'executive' | 'urgent';
  starterHtmlLo: string;
  starterHtmlEn: string;
}

export const DOCUMENT_TYPES: readonly DocumentTypeDefinition[] = [
  {
    id: 'official_letter',
    code: 'OL',
    category: 'correspondence',
    nameLo: 'ໜັງສືທາງການ',
    nameEn: 'Official Letter',
    descriptionLo: 'ໜັງສືພົວພັນທາງການລະຫວ່າງ LHSE ກັບກະຊວງ ແລະ ຄູ່ຮ່ວມທຸລະກິດ',
    descriptionEn: 'Standard formal outward correspondence with ministries and partners.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ຮຽນ:</strong> ...</p><p><strong>ອີງຕາມ:</strong> ...</p><p>ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ (LHSE) ຂໍຖືເປັນກຽດ...</p>',
    starterHtmlEn: '<p><strong>To:</strong> ...</p><p><strong>Reference:</strong> ...</p><p>Lao Holding State Enterprise (LHSE) has the honor to...</p>',
  },
  {
    id: 'notification',
    code: 'NT',
    category: 'correspondence',
    nameLo: 'ແຈ້ງການ',
    nameEn: 'Notification',
    descriptionLo: 'ແຈ້ງການພາຍໃນ ຫຼື ພາຍນອກກ່ຽວກັບນະໂຍບາຍ ແລະ ກຳນົດການ',
    descriptionEn: 'Official announcement regarding operational policies or schedules.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ເຖິງ:</strong> ບັນດາພະແນກ ແລະ ພາກສ່ວນກ່ຽວຂ້ອງ.</p><p>ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ ຂໍແຈ້ງມາຍັງທຸກພາກສ່ວນຊາບວ່າ...</p>',
    starterHtmlEn: '<p><strong>To:</strong> All Departments and Concerned Units.</p><p>Please be informed that...</p>',
  },
  {
    id: 'meeting_invitation',
    code: 'MI',
    category: 'correspondence',
    nameLo: 'ໜັງສືເຊີນປະຊຸມ',
    nameEn: 'Meeting Invitation',
    descriptionLo: 'ເຊີນເຂົ້າຮ່ວມກອງປະຊຸມຄະນະບໍລິຫານ ຫຼື ກອງປະຊຸມວິຊາການ',
    descriptionEn: 'Formal invitation specifying agenda, date, time, and venue.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ຮຽນ:</strong> ...</p><p>ຂໍເຊີນທ່ານເຂົ້າຮ່ວມກອງປະຊຸມໃນວັນທີ ..., ເວລາ ..., ສະຖານທີ່ ...</p><h3>ວາລະກອງປະຊຸມ</h3><ol><li>...</li></ol>',
    starterHtmlEn: '<p><strong>To:</strong> ...</p><p>You are cordially invited to attend the meeting on Date: ..., Time: ..., Venue: ...</p><h3>Agenda</h3><ol><li>...</li></ol>',
  },
  {
    id: 'meeting_minutes',
    code: 'MM',
    category: 'governance',
    nameLo: 'ບົດບັນທຶກກອງປະຊຸມ',
    nameEn: 'Meeting Minutes',
    descriptionLo: 'ບັນທຶກລາຍລະອຽດກອງປະຊຸມ, ຜູ້ເຂົ້າຮ່ວມ ແລະ ມະຕິຕົກລົງ',
    descriptionEn: 'Official record of proceedings, attendees, resolutions, and action items.',
    requiredFields: ['title', 'department', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ເວລາ ແລະ ສະຖານທີ່:</strong> ...</p><p><strong>ປະທານກອງປະຊຸມ:</strong> ...</p><h3>ເນື້ອໃນ ແລະ ມະຕິກອງປະຊຸມ</h3><ul><li>...</li></ul>',
    starterHtmlEn: '<p><strong>Date, Time & Venue:</strong> ...</p><p><strong>Chair:</strong> ...</p><h3>Resolutions & Action Items</h3><ul><li>...</li></ul>',
  },
  {
    id: 'proposal',
    code: 'PR',
    category: 'operations',
    nameLo: 'ໃບສະເໜີ',
    nameEn: 'Proposal',
    descriptionLo: 'ສະເໜີໂຄງການ, ແຜນການລົງທຶນ, ຫຼື ງົບປະມານ',
    descriptionEn: 'Structured proposal for projects, capital allocation, or initiatives.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<h3>1. ເຫດຜົນ ແລະ ຄວາມຈຳເປັນ</h3><p>...</p><h3>2. ຂໍ້ສະເໜີພິຈາລະນາ</h3><p>...</p>',
    starterHtmlEn: '<h3>1. Background & Rationale</h3><p>...</p><h3>2. Proposed Action</h3><p>...</p>',
  },
  {
    id: 'memo',
    code: 'ME',
    category: 'correspondence',
    nameLo: 'ບົດບັນທຶກ',
    nameEn: 'Internal Memorandum',
    descriptionLo: 'ບົດບັນທຶກລາຍງານພາຍໃນລະຫວ່າງພະແນກ ແລະ ຄະນະບໍລິຫານ',
    descriptionEn: 'Internal brief or operational memorandum across departments.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ເຖິງ:</strong> ...</p><p><strong>ຈາກ:</strong> ...</p><p>ຂໍລາຍງານຄວາມຄືບໜ້າດັ່ງນີ້...</p>',
    starterHtmlEn: '<p><strong>To:</strong> ...</p><p><strong>From:</strong> ...</p><p>Please find the operational update below...</p>',
  },
  {
    id: 'report',
    code: 'RP',
    category: 'operations',
    nameLo: 'ບົດລາຍງານ',
    nameEn: 'Report',
    descriptionLo: 'ບົດລາຍງານຜົນການດຳເນີນງານ, ການເງິນ, ຫຼື ດ້ານເຕັກນິກ',
    descriptionEn: 'Formal analytical, financial, or operational performance report.',
    requiredFields: ['title', 'department', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<h3>1. ສະພາບລວມ</h3><p>...</p><h3>2. ຜົນການຈັດຕັ້ງປະຕິບັດ</h3><p>...</p><h3>3. ຂໍ້ສະເໜີແນະ</h3><p>...</p>',
    starterHtmlEn: '<h3>1. Executive Overview</h3><p>...</p><h3>2. Key Findings</h3><p>...</p><h3>3. Recommendations</h3><p>...</p>',
  },
  {
    id: 'decision',
    code: 'DC',
    category: 'executive',
    nameLo: 'ຂໍ້ຕົກລົງ',
    nameEn: 'Executive Decision',
    descriptionLo: 'ຂໍ້ຕົກລົງອະນຸມັດໂດຍຜູ້ອຳນວຍການໃຫຍ່ ຫຼື ຄະນະບໍລິຫານ',
    descriptionEn: 'Binding executive decision issued by authorized leadership.',
    requiredFields: ['title', 'department', 'contentHtml', 'references'],
    recommendedTone: 'executive',
    starterHtmlLo: '<p><strong>ອີງຕາມ:</strong> ...</p><h3>ຕົກລົງ:</h3><p><strong>ມາດຕາ 1:</strong> ...</p><p><strong>ມາດຕາ 2:</strong> ...</p>',
    starterHtmlEn: '<p><strong>Pursuant to:</strong> ...</p><h3>It is hereby decided:</h3><p><strong>Article 1:</strong> ...</p>',
  },
  {
    id: 'official_order',
    code: 'OR',
    category: 'executive',
    nameLo: 'ຄຳສັ່ງ',
    nameEn: 'Official Order',
    descriptionLo: 'ຄຳສັ່ງບັງຄັບໃຊ້ພາຍໃນອົງກອນ ແລະ ການມອບໝາຍໜ້າທີ່',
    descriptionEn: 'Formal directive requiring mandatory compliance.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml', 'references'],
    recommendedTone: 'executive',
    starterHtmlLo: '<p><strong>ອີງຕາມ:</strong> ...</p><h3>ສັ່ງການ:</h3><ol><li>...</li></ol>',
    starterHtmlEn: '<p><strong>Pursuant to:</strong> ...</p><h3>Directive:</h3><ol><li>...</li></ol>',
  },
  {
    id: 'instruction',
    code: 'IN',
    category: 'governance',
    nameLo: 'ຄຳແນະນຳ',
    nameEn: 'Instruction',
    descriptionLo: 'ຄຳແນະນຳດ້ານລະບຽບການ ແລະ ຂັ້ນຕອນການຈັດຕັ້ງປະຕິບັດ',
    descriptionEn: 'Procedural guidance explaining how rules or policies are executed.',
    requiredFields: ['title', 'department', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<h3>ຈຸດປະສົງ</h3><p>...</p><h3>ຂັ້ນຕອນການຈັດຕັ້ງປະຕິບັດ</h3><ol><li>...</li></ol>',
    starterHtmlEn: '<h3>Purpose</h3><p>...</p><h3>Implementation Guidelines</h3><ol><li>...</li></ol>',
  },
  {
    id: 'authorization_letter',
    code: 'AU',
    category: 'legal',
    nameLo: 'ໃບມອບສິດ',
    nameEn: 'Authorization Letter',
    descriptionLo: 'ມອບສິດອຳນາດໃຫ້ຕົວແທນປະຕິບັດໜ້າທີ່ ຫຼື ລົງນາມແທນ',
    descriptionEn: 'Formal delegation of authority for a named representative.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'executive',
    starterHtmlLo: '<p>ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ ຂໍມອບສິດໃຫ້ທ່ານ ... ຕຳແໜ່ງ ... ປະຕິບັດໜ້າທີ່...</p>',
    starterHtmlEn: '<p>Lao Holding State Enterprise hereby authorizes ... to act on its behalf for...</p>',
  },
  {
    id: 'confirmation_letter',
    code: 'CF',
    category: 'correspondence',
    nameLo: 'ໃບຢັ້ງຢືນ',
    nameEn: 'Confirmation Letter',
    descriptionLo: 'ໜັງສືຢັ້ງຢືນຂໍ້ມູນ, ສະຖານະພະນັກງານ, ຫຼື ຜົນການດຳເນີນງານ',
    descriptionEn: 'Official attestation verifying status, facts, or employment.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p>ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ ຂໍຢັ້ງຢືນວ່າ...</p>',
    starterHtmlEn: '<p>Lao Holding State Enterprise hereby certifies and confirms that...</p>',
  },
  {
    id: 'reply_letter',
    code: 'RL',
    category: 'correspondence',
    nameLo: 'ໜັງສືຕອບຮັບ',
    nameEn: 'Reply Letter',
    descriptionLo: 'ໜັງສືຕອບກັບໜັງສືເຊີນ ຫຼື ຂໍ້ສະເໜີຈາກພາກສ່ວນພາຍນອກ',
    descriptionEn: 'Formal response referencing an incoming official letter.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml', 'references'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ຮຽນ:</strong> ...</p><p><strong>ອີງຕາມ:</strong> ໜັງສືສະບັບເລກທີ ... ລົງວັນທີ ...</p><p>ບໍລິສັດ ຂໍຕອບຮັບ...</p>',
    starterHtmlEn: '<p><strong>To:</strong> ...</p><p><strong>Reference:</strong> Letter No. ... dated ...</p><p>In response to your correspondence...</p>',
  },
  {
    id: 'approval_request',
    code: 'AR',
    category: 'operations',
    nameLo: 'ໃບຂໍອະນຸມັດ',
    nameEn: 'Approval Request',
    descriptionLo: 'ເອກະສານຂໍຄວາມເຫັນຊອບ ແລະ ອະນຸມັດຈາກຜູ້ບໍລິຫານ',
    descriptionEn: 'Formal request seeking executive sign-off on operations or spending.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ຮຽນ:</strong> ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່</p><p>ຂໍອະນຸມັດ...</p>',
    starterHtmlEn: '<p><strong>To:</strong> Managing Director</p><p>Approval is respectfully requested for...</p>',
  },
  {
    id: 'work_plan',
    code: 'WP',
    category: 'operations',
    nameLo: 'ແຜນການດຳເນີນງານ',
    nameEn: 'Work Plan',
    descriptionLo: 'ແຜນການປະຈຳໄຕມາດ, ປະຈຳປີ, ແລະ ຕາຕະລາງການຈັດຕັ້ງປະຕິບັດ',
    descriptionEn: 'Structured operational work plan with milestones and owners.',
    requiredFields: ['title', 'department', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<h3>1. ເປົ້າໝາຍຫຼັກ</h3><p>...</p><h3>2. ແຜນກິດຈະກຳ ແລະ ກຳນົດເວລາ</h3><p>...</p>',
    starterHtmlEn: '<h3>1. Objectives</h3><p>...</p><h3>2. Action Schedule</h3><p>...</p>',
  },
  {
    id: 'summary_report',
    code: 'SR',
    category: 'operations',
    nameLo: 'ບົດສະຫຼຸບ',
    nameEn: 'Summary Report',
    descriptionLo: 'ບົດສະຫຼຸບຜົນສຳເລັດປະຈຳເດືອນ, ໄຕມາດ, ຫຼື ປະຈຳປີ',
    descriptionEn: 'Periodic summary highlighting KPIs, achievements, and challenges.',
    requiredFields: ['title', 'department', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<h3>1. ຜົນສຳເລັດທີ່ພົ້ນເດັ່ນ</h3><p>...</p><h3>2. ຂໍ້ຄົງຄ້າງ ແລະ ແຜນຕໍ່ໜ້າ</h3><p>...</p>',
    starterHtmlEn: '<h3>1. Key Achievements</h3><p>...</p><h3>2. Challenges & Next Steps</h3><p>...</p>',
  },
  {
    id: 'internal_correspondence',
    code: 'IC',
    category: 'correspondence',
    nameLo: 'ໜັງສືພາຍໃນ',
    nameEn: 'Internal Correspondence',
    descriptionLo: 'ໜັງສືແລກປ່ຽນຂໍ້ມູນລະຫວ່າງພະແນກພາຍໃນ LHSE',
    descriptionEn: 'Formal inter-departmental communication inside LHSE.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ເຖິງ:</strong> ...</p><p><strong>ຈາກ:</strong> ...</p><p>...</p>',
    starterHtmlEn: '<p><strong>To:</strong> ...</p><p><strong>From:</strong> ...</p><p>...</p>',
  },
  {
    id: 'external_correspondence',
    code: 'EC',
    category: 'correspondence',
    nameLo: 'ໜັງສືພາຍນອກ',
    nameEn: 'External Correspondence',
    descriptionLo: 'ໜັງສືຕິດຕໍ່ກັບພາກສ່ວນພາຍນອກ, ສະຖາບັນການເງິນ, ຫຼື ຄູ່ຮ່ວມທຸລະກິດ',
    descriptionEn: 'Formal outward communication with external organizations.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p><strong>ຮຽນ:</strong> ...</p><p>ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ ຂໍຖືເປັນກຽດແຈ້ງ...</p>',
    starterHtmlEn: '<p><strong>To:</strong> ...</p><p>Lao Holding State Enterprise respectfully writes to...</p>',
  },
  {
    id: 'contract',
    code: 'CT',
    category: 'legal',
    nameLo: 'ສັນຍາ / ຂໍ້ຜູກພັນ',
    nameEn: 'Contract / Agreement',
    descriptionLo: 'ສັນຍາຮ່ວມມື, ສັນຍາຈັດຊື້-ຈັດຈ້າງ, ຫຼື ຂໍ້ຕົກລົງທາງກົດໝາຍ',
    descriptionEn: 'Legal agreement defining obligations, deliverables, and terms.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'executive',
    starterHtmlLo: '<h3>ຄູ່ສັນຍາ</h3><p>...</p><h3>ມາດຕາ 1: ຂອບເຂດສັນຍາ</h3><p>...</p>',
    starterHtmlEn: '<h3>Contracting Parties</h3><p>...</p><h3>Article 1: Scope of Agreement</h3><p>...</p>',
  },
  {
    id: 'bilingual_document',
    code: 'BL',
    category: 'correspondence',
    nameLo: 'ເອກະສານສອງພາສາ',
    nameEn: 'Bilingual Document',
    descriptionLo: 'ເອກະສານທາງການສະບັບຄູ່ຂະໜານ ພາສາລາວ ແລະ ພາສາອັງກິດ',
    descriptionEn: 'Side-by-side or sequential Lao and English official document.',
    requiredFields: ['title', 'department', 'recipient', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<h3>ພາກພາສາລາວ</h3><p>...</p><h3>English Section</h3><p>...</p>',
    starterHtmlEn: '<h3>Lao Section</h3><p>...</p><h3>English Section</h3><p>...</p>',
  },
  {
    id: 'custom_document',
    code: 'CS',
    category: 'operations',
    nameLo: 'ເອກະສານກຳນົດເອງ',
    nameEn: 'Custom Document',
    descriptionLo: 'ໂຄງສ້າງເອກະສານແບບຍືດຫຍຸ່ນຕາມຄວາມຕ້ອງການສະເພາະ',
    descriptionEn: 'Flexible document format tailored for special enterprise needs.',
    requiredFields: ['title', 'department', 'contentHtml'],
    recommendedTone: 'formal',
    starterHtmlLo: '<p>...</p>',
    starterHtmlEn: '<p>...</p>',
  },
];

export const DOCUMENT_TYPE_MAP: Record<DocumentType, DocumentTypeDefinition> = DOCUMENT_TYPES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DocumentType, DocumentTypeDefinition>
);

export function getDocumentTypeDefinition(docType: string): DocumentTypeDefinition {
  return DOCUMENT_TYPE_MAP[docType as DocumentType] || DOCUMENT_TYPE_MAP.official_letter;
}

export function isSupportedDocumentType(docType: string): docType is DocumentType {
  return (DOCUMENT_TYPE_IDS as readonly string[]).includes(docType);
}

export function validateDocumentRequiredFields(input: {
  docType: DocumentType;
  title?: string;
  department?: string;
  recipient?: string;
  contentHtml?: string;
  references?: string;
}): string[] {
  const def = getDocumentTypeDefinition(input.docType);
  const missing: string[] = [];
  for (const field of def.requiredFields) {
    const val = (input[field] || '').replace(/<[^>]+>/g, '').trim();
    if (!val) {
      missing.push(field);
    }
  }
  return missing;
}
