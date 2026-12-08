import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  Building2,
  Cpu,
  FileSpreadsheet,
  GitBranch,
  KeyRound,
  Layers,
  Plus,
  Save,
  Settings2,
  ShieldCheck,
  Stamp,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  deleteDepartment,
  deleteStamp,
  getOrgSettings,
  getWorkflowConfig,
  listDepartments,
  listStamps,
  listUserDirectory,
  saveDepartment,
  saveOrgSettings,
  saveStamp,
  saveWorkflowConfig,
  updateUserRoleAdmin,
} from '../repositories/DocumentRepository';
import {
  deleteDivisionApi,
  deletePositionApi,
  fetchAiConfig,
  importEmployeesApi,
  listAdminAuditLogsApi,
  listDivisionsApi,
  listEmployeesApi,
  listPositionsApi,
  saveDivisionApi,
  savePositionApi,
  updateAiConfig,
} from '../services/aiClient';
import {
  DEFAULT_A4_MARGINS,
  LHSE_DEPARTMENTS,
  type DepartmentRecord,
  type DigitalStampRecord,
  type DivisionRecord,
  type EmployeeDirectoryRecord,
  type OrgSettings,
  type PositionRecord,
  type UserDirectoryEntry,
  type UserRole,
  type WorkflowConfigRecord,
} from '../types/document';
import { showErrorAlert, showSuccessToast } from '../utils/swal';

type AdminTab =
  | 'org'
  | 'departments'
  | 'divisions'
  | 'positions'
  | 'employees'
  | 'users'
  | 'workflow'
  | 'stamps'
  | 'ai_security'
  | 'audit_logs'
  | 'retention';

interface ParsedCsvEmployee {
  employeeCode: string;
  fullNameLo: string;
  fullNameEn: string;
  email: string;
  departmentCode: string;
  divisionCode?: string;
  positionTitle: string;
  defaultRole: UserRole;
  active: boolean;
  valid: boolean;
  error?: string;
}

function parseEmployeesCsv(csvText: string): ParsedCsvEmployee[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstLower = lines[0].toLowerCase();
  const hasHeader =
    firstLower.includes('employeecode') ||
    firstLower.includes('email') ||
    firstLower.includes('fullname');
  const dataLines = hasHeader ? lines.slice(1) : lines;
  const seenCodes = new Set<string>();

  return dataLines.map((line) => {
    const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const employeeCode = (cols[0] || '').toUpperCase();
    const fullNameLo = cols[1] || '';
    const fullNameEn = cols[2] || fullNameLo;
    const email = (cols[3] || '').toLowerCase();
    const departmentCode = (cols[4] || 'GEN').toUpperCase();
    const divisionCode = cols[5] ? cols[5].toUpperCase() : undefined;
    const positionTitle = cols[6] || 'Officer';
    const rawRole = (cols[7] || 'staff').toLowerCase();
    const defaultRole: UserRole =
      rawRole === 'admin' || rawRole === 'executive' || rawRole === 'reviewer'
        ? rawRole
        : 'staff';
    const active = cols[8] ? cols[8].toLowerCase() !== 'false' : true;

    let error: string | undefined;
    if (!employeeCode) error = 'Missing employeeCode';
    else if (!fullNameLo) error = 'Missing fullNameLo';
    else if (!email || !email.includes('@')) error = 'Invalid email';
    else if (seenCodes.has(employeeCode)) error = 'Duplicate employeeCode in CSV';
    seenCodes.add(employeeCode);

    return {
      employeeCode,
      fullNameLo,
      fullNameEn,
      email,
      departmentCode,
      divisionCode,
      positionTitle,
      defaultRole,
      active,
      valid: !error,
      error,
    };
  });
}

export function AdminCenterPage() {
  const { profile } = useAuth();
  const { language, t } = useTheme();
  const [tab, setTab] = useState<AdminTab>('org');

  // Org settings state
  const [orgSettings, setOrgSettings] = useState<Omit<OrgSettings, 'updatedAt'>>({
    id: 'default',
    orgNameLo: 'ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ (LHSE)',
    orgNameEn: 'Lao Holding State Enterprise (LHSE)',
    orgShortCode: 'LHSE',
    defaultAiModel: 'gemini-4-hydrogen',
    defaultLanguage: 'lo',
    docNumberPrefix: 'LHSE',
    docNumberFormat: '{PREFIX}-{DEPT}-{YEAR}-{SEQ}',
    fiscalYear: String(new Date().getFullYear()),
    allowConfidentialAi: false,
    defaultRetentionYears: 10,
    backupScheduleNotes:
      'Daily Firestore automated exports to GCS + weekly immutable snapshot verification.',
    defaultMargins: DEFAULT_A4_MARGINS,
    updatedBy: profile?.uid || '',
  });

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [newDept, setNewDept] = useState({ code: '', nameLo: '', nameEn: '' });

  const [divisions, setDivisions] = useState<DivisionRecord[]>([]);
  const [newDivision, setNewDivision] = useState({
    code: '',
    departmentId: 'EXEC',
    nameLo: '',
    nameEn: '',
  });

  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [newPosition, setNewPosition] = useState<{
    code: string;
    titleLo: string;
    titleEn: string;
    level: PositionRecord['level'];
  }>({ code: '', titleLo: '', titleEn: '', level: 'staff' });

  const [employees, setEmployees] = useState<EmployeeDirectoryRecord[]>([]);
  const [csvPreview, setCsvPreview] = useState<ParsedCsvEmployee[]>([]);
  const [importingCsv, setImportingCsv] = useState(false);

  const [users, setUsers] = useState<UserDirectoryEntry[]>([]);
  const [stamps, setStamps] = useState<DigitalStampRecord[]>([]);
  const [newStamp, setNewStamp] = useState({
    nameLo: '',
    nameEn: '',
    departmentId: 'EXEC',
    stampTextLo: 'ອະນຸມັດ / APPROVED',
    stampTextEn: 'APPROVED — LHSE',
    colorHex: '#087C60',
  });

  const [workflowCfg, setWorkflowCfg] = useState<Omit<WorkflowConfigRecord, 'updatedAt'>>({
    id: 'default',
    nameLo: 'ຂັ້ນຕອນອະນຸມັດມາດຕະຖານ LHSE',
    nameEn: 'Standard LHSE Enterprise Approval Flow',
    requireReviewerBeforeExecutive: true,
    requireExecutiveConsentForProof: true,
    autoAssignRegistryOnIssue: true,
    allowSelfReview: false,
    updatedBy: profile?.uid || '',
  });

  const [aiModel, setAiModel] = useState('gemini-4-hydrogen');
  const [supportedModels, setSupportedModels] = useState<string[]>([
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);
  const [aiUsage, setAiUsage] = useState<{
    totalRequests: number;
    totalPromptTokens: number;
    totalCandidateTokens: number;
    totalTokens: number;
    lastUpdatedAt: string;
  } | null>(null);
  const [healthSecurity, setHealthSecurity] = useState<{
    activeSigningKeyId: string;
    signingSecretConfigured: boolean;
    version: string;
  } | null>(null);

  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: string;
      action: string;
      targetPath: string;
      actorUid: string;
      actorName: string;
      summary: string;
      createdAt?: string;
    }>
  >([]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile || profile.role !== 'admin') return;
    getOrgSettings()
      .then((res) => {
        if (res) {
          setOrgSettings((prev) => ({
            ...prev,
            ...res,
            defaultMargins: res.defaultMargins || DEFAULT_A4_MARGINS,
          }));
        }
      })
      .catch(() => {});
    listDepartments().then(setDepartments).catch(() => {});
    listDivisionsApi().then(setDivisions).catch(() => {});
    listPositionsApi().then(setPositions).catch(() => {});
    listEmployeesApi().then(setEmployees).catch(() => {});
    listUserDirectory().then(setUsers).catch(() => {});
    listStamps().then(setStamps).catch(() => {});
    listAdminAuditLogsApi().then(setAuditLogs).catch(() => {});
    getWorkflowConfig()
      .then((cfg) => {
        if (cfg) setWorkflowCfg((prev) => ({ ...prev, ...cfg }));
      })
      .catch(() => {});
    fetchAiConfig()
      .then((cfg) => {
        setAiModel(cfg.activeModel);
        setSupportedModels(cfg.supportedModels);
        if (cfg.usage) setAiUsage(cfg.usage);
      })
      .catch(() => {});
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) =>
        setHealthSecurity({
          activeSigningKeyId: data.activeSigningKeyId || 'k1',
          signingSecretConfigured: Boolean(data.signingSecretConfigured),
          version: data.version || '3.0.0',
        })
      )
      .catch(() => {});
  }, [profile]);

  const numberingPreview = useMemo(() => {
    const fmt = orgSettings.docNumberFormat || '{PREFIX}-{DEPT}-{YEAR}-{SEQ}';
    return fmt
      .replace(/\{PREFIX\}/g, orgSettings.docNumberPrefix || 'LHSE')
      .replace(/\{DEPT\}/g, 'EXEC')
      .replace(/\{YEAR\}/g, orgSettings.fiscalYear || String(new Date().getFullYear()))
      .replace(/\{SEQ\}/g, '0001');
  }, [orgSettings.docNumberFormat, orgSettings.docNumberPrefix, orgSettings.fiscalYear]);

  if (!profile || profile.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-8 text-center">
        <ShieldCheck className="w-8 h-8 text-amber-500 mx-auto mb-2" />
        <h2 className="text-base font-bold text-gray-900 dark:text-white">
          {language === 'lo' ? 'ສະເພາະຜູ້ດູແລລະບົບ (Admin Only)' : 'Administrator Access Required'}
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {language === 'lo'
            ? 'ກະລຸນາຕິດຕໍ່ພະແນກໄອທີ ເພື່ອຂໍສິດບໍລິຫານລະບົບ.'
            : 'Contact an LHSE administrator if you require governance console access.'}
        </p>
      </div>
    );
  }

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveOrgSettings({ ...orgSettings, updatedBy: profile.uid });
      await showSuccessToast(
        language === 'lo' ? 'ບັນທຶກການຕັ້ງຄ່າອົງກອນແລ້ວ' : 'Organization settings saved'
      );
      listAdminAuditLogsApi().then(setAuditLogs).catch(() => {});
    } catch (err) {
      await showErrorAlert('Save Failed', err instanceof Error ? err.message : 'Unable to save org settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDept.code.trim() || !newDept.nameLo.trim()) return;
    try {
      const code = newDept.code.trim().toUpperCase();
      await saveDepartment({
        id: `dept_${code.toLowerCase()}_${Date.now().toString(36)}`,
        code,
        nameLo: newDept.nameLo.trim(),
        nameEn: newDept.nameEn.trim() || newDept.nameLo.trim(),
        active: true,
      });
      setNewDept({ code: '', nameLo: '', nameEn: '' });
      setDepartments(await listDepartments());
      await showSuccessToast(language === 'lo' ? 'ເພີ່ມພະແນກສຳເລັດ' : 'Department saved');
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Unable to save department.');
    }
  };

  const handleAddDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDivision.code.trim() || !newDivision.nameLo.trim()) return;
    try {
      const code = newDivision.code.trim().toUpperCase();
      await saveDivisionApi({
        id: `div_${code.toLowerCase()}_${Date.now().toString(36)}`,
        code,
        departmentId: newDivision.departmentId,
        nameLo: newDivision.nameLo.trim(),
        nameEn: newDivision.nameEn.trim() || newDivision.nameLo.trim(),
        active: true,
      });
      setNewDivision({ code: '', departmentId: newDivision.departmentId, nameLo: '', nameEn: '' });
      setDivisions(await listDivisionsApi());
      await showSuccessToast(language === 'lo' ? 'ບັນທຶກຂະແໜງການແລ້ວ' : 'Division saved');
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Unable to save division.');
    }
  };

  const handleAddPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPosition.code.trim() || !newPosition.titleLo.trim()) return;
    try {
      const code = newPosition.code.trim().toUpperCase();
      await savePositionApi({
        id: `pos_${code.toLowerCase()}_${Date.now().toString(36)}`,
        code,
        titleLo: newPosition.titleLo.trim(),
        titleEn: newPosition.titleEn.trim() || newPosition.titleLo.trim(),
        level: newPosition.level,
        active: true,
      });
      setNewPosition({ code: '', titleLo: '', titleEn: '', level: 'staff' });
      setPositions(await listPositionsApi());
      await showSuccessToast(language === 'lo' ? 'ບັນທຶກຕຳແໜ່ງແລ້ວ' : 'Position saved');
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Unable to save position.');
    }
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseEmployeesCsv(text);
    setCsvPreview(parsed);
  };

  const handleCommitCsvImport = async () => {
    const validRows = csvPreview.filter((row) => row.valid);
    if (validRows.length === 0) return;
    setImportingCsv(true);
    try {
      const res = await importEmployeesApi(
        validRows.map((r) => ({
          employeeCode: r.employeeCode,
          fullNameLo: r.fullNameLo,
          fullNameEn: r.fullNameEn,
          email: r.email,
          departmentCode: r.departmentCode,
          divisionCode: r.divisionCode,
          positionTitle: r.positionTitle,
          defaultRole: r.defaultRole,
          active: r.active,
        }))
      );
      setCsvPreview([]);
      setEmployees(await listEmployeesApi());
      listAdminAuditLogsApi().then(setAuditLogs).catch(() => {});
      await showSuccessToast(
        language === 'lo'
          ? `ນຳເຂົ້າຂໍ້ມູນພະນັກງານ ${res.importedCount} ຄົນສຳເລັດ`
          : `Imported ${res.importedCount} employee records`
      );
    } catch (err) {
      await showErrorAlert('CSV Import Failed', err instanceof Error ? err.message : 'Unable to import.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleRoleUpdate = async (uid: string, role: UserRole, active: boolean) => {
    try {
      await updateUserRoleAdmin(uid, role, active);
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, role, active } : u)));
      listAdminAuditLogsApi().then(setAuditLogs).catch(() => {});
      await showSuccessToast(language === 'lo' ? 'ອັບເດດສິດພະນັກງານແລ້ວ' : 'User updated');
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Unable to update user.');
    }
  };

  const handleSaveWorkflow = async () => {
    setSaving(true);
    try {
      await saveWorkflowConfig({ ...workflowCfg, updatedBy: profile.uid });
      listAdminAuditLogsApi().then(setAuditLogs).catch(() => {});
      await showSuccessToast(language === 'lo' ? 'ບັນທຶກການຕັ້ງຄ່າຂັ້ນຕອນແລ້ວ' : 'Workflow config saved');
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Unable to save workflow config.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStamp.nameLo.trim() || !newStamp.stampTextLo.trim()) return;
    try {
      await saveStamp({
        id: `stamp_${Date.now().toString(36)}`,
        nameLo: newStamp.nameLo.trim(),
        nameEn: newStamp.nameEn.trim() || newStamp.nameLo.trim(),
        departmentId: newStamp.departmentId,
        stampTextLo: newStamp.stampTextLo.trim(),
        stampTextEn: newStamp.stampTextEn.trim() || newStamp.stampTextLo.trim(),
        colorHex: newStamp.colorHex,
        active: true,
        updatedBy: profile.uid,
      });
      setNewStamp({
        nameLo: '',
        nameEn: '',
        departmentId: 'EXEC',
        stampTextLo: 'ອະນຸມັດ / APPROVED',
        stampTextEn: 'APPROVED — LHSE',
        colorHex: '#087C60',
      });
      setStamps(await listStamps());
      await showSuccessToast(language === 'lo' ? 'ບັນທຶກຕາປະທັບດິຈິຕອນແລ້ວ' : 'Digital stamp created');
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Unable to create stamp.');
    }
  };

  const handleModelChange = async (model: string) => {
    try {
      const updated = await updateAiConfig(model);
      setAiModel(updated.activeModel);
      await showSuccessToast(`Gemini model updated: ${updated.activeModel}`);
    } catch (err) {
      await showErrorAlert('AI Config Error', err instanceof Error ? err.message : 'Unable to update model.');
    }
  };

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'org', label: language === 'lo' ? 'ອົງກອນ & ເລກທີ' : 'Organization', icon: Settings2 },
    { id: 'departments', label: language === 'lo' ? 'ພະແນກ' : 'Departments', icon: Building2 },
    { id: 'divisions', label: language === 'lo' ? 'ຂະແໜງການ' : 'Divisions', icon: Layers },
    { id: 'positions', label: language === 'lo' ? 'ຕຳແໜ່ງ' : 'Positions', icon: UserCheck },
    { id: 'employees', label: language === 'lo' ? 'ນຳເຂົ້າ CSV' : 'Employees CSV', icon: FileSpreadsheet },
    { id: 'users', label: language === 'lo' ? 'ບັນຊີ & RBAC' : 'Users & RBAC', icon: Users },
    { id: 'workflow', label: language === 'lo' ? 'ຂັ້ນຕອນອະນຸມັດ' : 'Workflow', icon: GitBranch },
    { id: 'stamps', label: language === 'lo' ? 'ຕາປະທັບ' : 'Stamps', icon: Stamp },
    { id: 'ai_security', label: language === 'lo' ? 'AI & ຄວາມປອດໄພ' : 'AI & Keys', icon: Cpu },
    { id: 'audit_logs', label: language === 'lo' ? 'ບັນທຶກຜູ້ດູແລ' : 'Audit Logs', icon: Activity },
    { id: 'retention', label: language === 'lo' ? 'ເກັບມ້ຽນ & ສຳຮອງ' : 'Retention', icon: Archive },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.admin} V3.0</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {language === 'lo'
            ? 'ຄຸ້ມຄອງໂຄງສ້າງອົງກອນ, ພະແນກ, ຂະແໜງ, ຕຳແໜ່ງ, ນຳເຂົ້າ CSV, ສິດ RBAC, ຄີ HMAC ແລະ ບັນທຶກຜູ້ດູແລລະບົບ'
            : 'Enterprise governance console: org numbering, departments, divisions, positions, CSV directory import, RBAC, HMAC keys & audit logs'}
        </p>
      </div>

      {/* Tab Strip */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-2 flex items-center gap-1.5 overflow-x-auto">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === item.id
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Organization & Numbering */}
      {tab === 'org' && (
        <form
          onSubmit={handleSaveOrg}
          className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">ຊື່ອົງກອນ (ລາວ)</label>
              <input
                type="text"
                value={orgSettings.orgNameLo || ''}
                onChange={(e) => setOrgSettings((p) => ({ ...p, orgNameLo: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Organization Name (English)</label>
              <input
                type="text"
                value={orgSettings.orgNameEn || ''}
                onChange={(e) => setOrgSettings((p) => ({ ...p, orgNameEn: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Doc Number Prefix</label>
              <input
                type="text"
                value={orgSettings.docNumberPrefix}
                onChange={(e) => setOrgSettings((p) => ({ ...p, docNumberPrefix: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Registry Format Pattern</label>
              <input
                type="text"
                value={orgSettings.docNumberFormat || ''}
                onChange={(e) => setOrgSettings((p) => ({ ...p, docNumberFormat: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs font-tabular bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              <p className="text-[11px] text-gray-500 mt-1 font-tabular">
                Preview: {numberingPreview}
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Fiscal Year</label>
              <input
                type="text"
                value={orgSettings.fiscalYear}
                onChange={(e) => setOrgSettings((p) => ({ ...p, fiscalYear: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={Boolean(orgSettings.allowConfidentialAi)}
                  onChange={(e) =>
                    setOrgSettings((p) => ({ ...p, allowConfidentialAi: e.target.checked }))
                  }
                  className="rounded border-gray-300 text-[var(--accent-primary)]"
                />
                <span>
                  {language === 'lo'
                    ? 'ອະນຸຍາດໃຫ້ໃຊ້ AI ກັບເອກະສານລັບ (ຕ້ອງມີການຢືນຢັນທຸກຄັ້ງ)'
                    : 'Allow AI with Confidential Docs (requires per-doc approval)'}
                </span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white"
            >
              <Save className="w-4 h-4" />
              <span>{t.actions.save}</span>
            </button>
          </div>
        </form>
      )}

      {/* 2. Departments */}
      {tab === 'departments' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddDepartment}
            className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Code</label>
              <input
                type="text"
                required
                placeholder="FIN"
                value={newDept.code}
                onChange={(e) => setNewDept((p) => ({ ...p, code: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs uppercase bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold mb-1">ຊື່ພະແນກ (ລາວ)</label>
              <input
                type="text"
                required
                value={newDept.nameLo}
                onChange={(e) => setNewDept((p) => ({ ...p, nameLo: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold mb-1">Department Name (EN)</label>
              <input
                type="text"
                value={newDept.nameEn}
                onChange={(e) => setNewDept((p) => ({ ...p, nameEn: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 divide-y divide-gray-100 dark:divide-gray-800">
            {(departments.length > 0
              ? departments
              : LHSE_DEPARTMENTS.map((d) => ({
                  id: d.id,
                  code: d.id,
                  nameLo: d.lo,
                  nameEn: d.en,
                  active: true,
                }))
            ).map((dept) => (
              <div key={dept.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-tabular font-bold text-[var(--accent-primary)] mr-2">
                    [{dept.code}]
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-white">{dept.nameLo}</span>
                  <p className="text-gray-500 dark:text-gray-400 mt-0.5">{dept.nameEn}</p>
                </div>
                {departments.some((d) => d.id === dept.id) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDepartment(dept.id);
                      setDepartments(await listDepartments());
                    }}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Divisions */}
      {tab === 'divisions' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddDivision}
            className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Code</label>
              <input
                type="text"
                required
                placeholder="ACC"
                value={newDivision.code}
                onChange={(e) => setNewDivision((p) => ({ ...p, code: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs uppercase bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Dept</label>
              <select
                value={newDivision.departmentId}
                onChange={(e) => setNewDivision((p) => ({ ...p, departmentId: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                {LHSE_DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">ຊື່ຂະແໜງ (ລາວ)</label>
              <input
                type="text"
                required
                value={newDivision.nameLo}
                onChange={(e) => setNewDivision((p) => ({ ...p, nameLo: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">Division Name (EN)</label>
              <input
                type="text"
                value={newDivision.nameEn}
                onChange={(e) => setNewDivision((p) => ({ ...p, nameEn: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 divide-y divide-gray-100 dark:divide-gray-800">
            {divisions.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-4">
                {language === 'lo' ? 'ຍັງບໍ່ມີຂະແໜງການທີ່ສ້າງຂຶ້ນ' : 'No divisions configured yet.'}
              </p>
            ) : (
              divisions.map((div) => (
                <div key={div.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-tabular font-bold text-[var(--accent-primary)] mr-2">
                      [{div.departmentId} / {div.code}]
                    </span>
                    <span className="font-semibold text-gray-900 dark:text-white">{div.nameLo}</span>
                    <p className="text-gray-500 dark:text-gray-400 mt-0.5">{div.nameEn}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDivisionApi(div.id);
                      setDivisions(await listDivisionsApi());
                    }}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 4. Positions */}
      {tab === 'positions' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddPosition}
            className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Code</label>
              <input
                type="text"
                required
                placeholder="DIR"
                value={newPosition.code}
                onChange={(e) => setNewPosition((p) => ({ ...p, code: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs uppercase bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">ຕຳແໜ່ງ (ລາວ)</label>
              <input
                type="text"
                required
                value={newPosition.titleLo}
                onChange={(e) => setNewPosition((p) => ({ ...p, titleLo: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">Position Title (EN)</label>
              <input
                type="text"
                value={newPosition.titleEn}
                onChange={(e) => setNewPosition((p) => ({ ...p, titleEn: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Level</label>
              <select
                value={newPosition.level}
                onChange={(e) =>
                  setNewPosition((p) => ({
                    ...p,
                    level: e.target.value as PositionRecord['level'],
                  }))
                }
                className="w-full px-2.5 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                <option value="staff">Staff</option>
                <option value="supervisor">Supervisor</option>
                <option value="manager">Manager</option>
                <option value="executive">Executive</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 divide-y divide-gray-100 dark:divide-gray-800">
            {positions.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-4">
                {language === 'lo' ? 'ຍັງບໍ່ມີຕຳແໜ່ງງານ' : 'No positions configured yet.'}
              </p>
            ) : (
              positions.map((pos) => (
                <div key={pos.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-tabular font-bold text-[var(--accent-primary)] mr-2">
                      [{pos.code} · {pos.level}]
                    </span>
                    <span className="font-semibold text-gray-900 dark:text-white">{pos.titleLo}</span>
                    <p className="text-gray-500 dark:text-gray-400 mt-0.5">{pos.titleEn}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deletePositionApi(pos.id);
                      setPositions(await listPositionsApi());
                    }}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 5. Employee Directory + CSV Master Import */}
      {tab === 'employees' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                  {language === 'lo' ? 'ນຳເຂົ້າທະບຽນພະນັກງານ (CSV Master Import)' : 'Employee Directory CSV Import'}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 font-tabular">
                  Columns: employeeCode, fullNameLo, fullNameEn, email, departmentCode, divisionCode, positionTitle, defaultRole, active
                </p>
              </div>
              <label
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>{language === 'lo' ? 'ເລືອກໄຟລ໌ CSV' : 'Select CSV File'}</span>
                <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFileChange} />
              </label>
            </div>

            {csvPreview.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold font-tabular">
                    Valid: {csvPreview.filter((r) => r.valid).length} / {csvPreview.length} rows
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCsvPreview([])}
                      className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700"
                    >
                      {t.actions.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={importingCsv || csvPreview.every((r) => !r.valid)}
                      onClick={handleCommitCsvImport}
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                      className="px-4 py-1.5 rounded-lg font-semibold text-white disabled:opacity-50"
                    >
                      {importingCsv ? '...' : language === 'lo' ? 'ຢືນຢັນນຳເຂົ້າ' : 'Commit Valid Rows'}
                    </button>
                  </div>
                </div>
                <div className="max-h-56 overflow-auto border border-gray-200 dark:border-gray-700 rounded-xl text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-gray-50 dark:bg-gray-800">
                      <tr>
                        <th className="p-2">Code</th>
                        <th className="p-2">Name</th>
                        <th className="p-2">Email</th>
                        <th className="p-2">Dept</th>
                        <th className="p-2">Role</th>
                        <th className="p-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {csvPreview.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-2 font-tabular">{row.employeeCode || '—'}</td>
                          <td className="p-2">{row.fullNameLo}</td>
                          <td className="p-2">{row.email}</td>
                          <td className="p-2">{row.departmentCode}</td>
                          <td className="p-2">{row.defaultRole}</td>
                          <td className="p-2">
                            {row.valid ? (
                              <span className="text-emerald-600 font-semibold">OK</span>
                            ) : (
                              <span className="text-red-600 font-semibold">{row.error}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5">
            <h4 className="text-xs font-bold uppercase text-gray-500 mb-3 font-tabular">
              Employee Master Directory ({employees.length})
            </h4>
            {employees.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-4">No imported employee records yet.</p>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                {employees.map((emp) => (
                  <div key={emp.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-tabular font-bold text-[var(--accent-primary)] mr-2">
                        {emp.employeeCode}
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white">{emp.fullNameLo}</span>
                      <p className="text-gray-500 dark:text-gray-400">
                        {emp.email} · {emp.departmentCode} · {emp.positionTitle}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 font-semibold capitalize">
                      {emp.defaultRole}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. Users & RBAC */}
      {tab === 'users' && (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5">
          {users.length === 0 ? (
            <p className="text-xs text-gray-500 py-4 text-center">No users found in directory.</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-white">{u.displayName}</p>
                    <p className="text-gray-500 dark:text-gray-400">
                      {u.department} · {u.position}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={u.role}
                      onChange={(e) =>
                        handleRoleUpdate(u.uid, e.target.value as UserRole, u.active ?? true)
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      <option value="staff">Staff</option>
                      <option value="reviewer">Reviewer</option>
                      <option value="executive">Executive</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRoleUpdate(u.uid, u.role, !(u.active ?? true))}
                      className={`px-2.5 py-1.5 rounded-lg font-semibold ${
                        u.active === false
                          ? 'bg-red-50 text-red-600 dark:bg-red-950/40'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      }`}
                    >
                      {u.active === false ? 'Suspended' : 'Active'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 7. Workflow Configuration */}
      {tab === 'workflow' && (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70 cursor-pointer">
              <span className="font-medium">
                {language === 'lo'
                  ? 'ຕ້ອງຜ່ານການກວດສອບຈາກ Reviewer ກ່ອນສົ່ງຜູ້ບໍລິຫານ'
                  : 'Require Reviewer Stage Before Executive Approval'}
              </span>
              <input
                type="checkbox"
                checked={workflowCfg.requireReviewerBeforeExecutive}
                onChange={(e) =>
                  setWorkflowCfg((p) => ({
                    ...p,
                    requireReviewerBeforeExecutive: e.target.checked,
                  }))
                }
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70 cursor-pointer">
              <span className="font-medium">
                {language === 'lo'
                  ? 'ບັງຄັບຢືນຢັນຄວາມຍິນຍອມກ່ອນລົງນາມ HMAC Integrity Proof'
                  : 'Require Explicit Signer Consent Before HMAC Integrity Proof'}
              </span>
              <input
                type="checkbox"
                checked={workflowCfg.requireExecutiveConsentForProof}
                onChange={(e) =>
                  setWorkflowCfg((p) => ({
                    ...p,
                    requireExecutiveConsentForProof: e.target.checked,
                  }))
                }
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70 cursor-pointer">
              <span className="font-medium">
                {language === 'lo'
                  ? 'ອອກເລກທະບຽນ ແລະ Token QR ອັດຕະໂນມັດເມື່ອອອກເອກະສານ'
                  : 'Auto-Assign Sequential Registry Code & QR Token on Issue'}
              </span>
              <input
                type="checkbox"
                checked={workflowCfg.autoAssignRegistryOnIssue}
                onChange={(e) =>
                  setWorkflowCfg((p) => ({ ...p, autoAssignRegistryOnIssue: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800/70 cursor-pointer">
              <span className="font-medium">
                {language === 'lo'
                  ? 'ອະນຸຍາດໃຫ້ຜູ້ຮ່າງກວດສອບເອກະສານຂອງຕົນເອງ (ປິດໄວ້ເພື່ອຄວາມປອດໄພ)'
                  : 'Allow Self-Review (keep disabled for separation of duties)'}
              </span>
              <input
                type="checkbox"
                checked={workflowCfg.allowSelfReview}
                onChange={(e) =>
                  setWorkflowCfg((p) => ({ ...p, allowSelfReview: e.target.checked }))
                }
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveWorkflow}
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white"
            >
              <Save className="w-4 h-4" />
              <span>{t.actions.save}</span>
            </button>
          </div>
        </div>
      )}

      {/* 8. Digital Stamps */}
      {tab === 'stamps' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddStamp}
            className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">ຊື່ຕາປະທັບ</label>
              <input
                type="text"
                required
                placeholder="ຕາປະທັບອຳນວຍການໃຫຍ່"
                value={newStamp.nameLo}
                onChange={(e) => setNewStamp((p) => ({ ...p, nameLo: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold mb-1">ຂໍ້ຄວາມໃນຕາປະທັບ</label>
              <input
                type="text"
                required
                value={newStamp.stampTextLo}
                onChange={(e) => setNewStamp((p) => ({ ...p, stampTextLo: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">ສີ</label>
              <input
                type="color"
                value={newStamp.colorHex}
                onChange={(e) => setNewStamp((p) => ({ ...p, colorHex: e.target.value }))}
                className="w-full h-9 rounded-xl border border-gray-200 dark:border-gray-700 cursor-pointer"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'lo' ? 'ສ້າງຕາປະທັບ' : 'Add Stamp'}</span>
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {stamps.map((st) => (
              <div
                key={st.id}
                className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-900 dark:text-white">{st.nameLo}</p>
                  <div
                    className="inline-block px-3 py-1.5 rounded-lg border-2 text-[11px] font-bold tracking-wide uppercase"
                    style={{ borderColor: st.colorHex, color: st.colorHex }}
                  >
                    {st.stampTextLo}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteStamp(st.id);
                    setStamps(await listStamps());
                  }}
                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 9. AI & Security + Key Rotation */}
      {tab === 'ai_security' && (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{t.profile.aiModelConfig}</span>
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {supportedModels.map((modelId) => (
                <button
                  key={modelId}
                  type="button"
                  onClick={() => handleModelChange(modelId)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-tabular font-medium border transition-colors ${
                    aiModel === modelId
                      ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                      : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200'
                  }`}
                >
                  {modelId}
                </button>
              ))}
            </div>
          </div>

          {aiUsage && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-gray-100 dark:border-gray-800 text-xs">
              <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800">
                <p className="text-gray-500">AI Requests</p>
                <p className="text-lg font-bold font-tabular mt-1">{aiUsage.totalRequests}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800">
                <p className="text-gray-500">Prompt Tokens</p>
                <p className="text-lg font-bold font-tabular mt-1">{aiUsage.totalPromptTokens}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800">
                <p className="text-gray-500">Output Tokens</p>
                <p className="text-lg font-bold font-bold font-tabular mt-1">{aiUsage.totalCandidateTokens}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-gray-800">
                <p className="text-gray-500">Total Tokens</p>
                <p className="text-lg font-bold font-tabular mt-1">{aiUsage.totalTokens}</p>
              </div>
            </div>
          )}

          {healthSecurity && (
            <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-[var(--accent-primary)] dark:text-emerald-300">
                <KeyRound className="w-4 h-4" />
                <span>HMAC Integrity Key Rotation Status</span>
              </div>
              <p className="font-tabular">
                Active Key ID: <strong>{healthSecurity.activeSigningKeyId}</strong> · Persistent Secret Configured:{' '}
                <strong>{healthSecurity.signingSecretConfigured ? 'YES' : 'EPHEMERAL DEV'}</strong>
              </p>
            </div>
          )}
        </div>
      )}

      {/* 10. Admin Audit Logs */}
      {tab === 'audit_logs' && (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">
            {language === 'lo' ? 'ບັນທຶກການປ່ຽນແປງຂອງຜູ້ດູແລລະບົບ' : 'Immutable Admin Audit Trail'}
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-gray-500 text-center py-6">No admin audit events recorded yet.</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-tabular font-bold text-[var(--accent-primary)] mr-2">
                      {log.action}
                    </span>
                    <span className="font-semibold text-gray-900 dark:text-white">{log.summary}</span>
                    <p className="text-gray-500 dark:text-gray-400 mt-0.5 font-tabular">
                      {log.targetPath} · By {log.actorName || log.actorUid}
                    </p>
                  </div>
                  <span className="font-tabular text-gray-400 shrink-0">{log.createdAt || ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 11. Retention & Backup Policies */}
      {tab === 'retention' && (
        <form
          onSubmit={handleSaveOrg}
          className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">
                {language === 'lo' ? 'ອາຍຸເກັບມ້ຽນມາດຕະຖານ (ປີ)' : 'Default Retention Period (Years)'}
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={orgSettings.defaultRetentionYears || 10}
                onChange={(e) =>
                  setOrgSettings((p) => ({
                    ...p,
                    defaultRetentionYears: Number(e.target.value) || 10,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl font-tabular bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                {language === 'lo' ? 'ນະໂຍບາຍສຳຮອງຂໍ້ມູນ' : 'Backup & Export Policy Notes'}
              </label>
              <input
                type="text"
                value={orgSettings.backupScheduleNotes || ''}
                onChange={(e) =>
                  setOrgSettings((p) => ({ ...p, backupScheduleNotes: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white"
            >
              <Save className="w-4 h-4" />
              <span>{t.actions.save}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
