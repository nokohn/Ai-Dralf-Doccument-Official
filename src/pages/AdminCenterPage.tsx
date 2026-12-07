import React, { useEffect, useState } from 'react';
import {
  Building2,
  Cpu,
  GitBranch,
  Plus,
  Save,
  Settings2,
  ShieldCheck,
  Stamp,
  Trash2,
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
import { fetchAiConfig, updateAiConfig } from '../services/aiClient';
import {
  DEFAULT_A4_MARGINS,
  LHSE_DEPARTMENTS,
  type DepartmentRecord,
  type DigitalStampRecord,
  type OrgSettings,
  type UserDirectoryEntry,
  type UserRole,
  type WorkflowConfigRecord,
} from '../types/document';
import { showErrorAlert, showSuccessToast } from '../utils/swal';

type AdminTab = 'org' | 'departments' | 'users' | 'workflow' | 'stamps' | 'ai_security';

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
    defaultMargins: DEFAULT_A4_MARGINS,
    updatedBy: profile?.uid || '',
  });

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [newDept, setNewDept] = useState({ code: '', nameLo: '', nameEn: '' });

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
    listUserDirectory().then(setUsers).catch(() => {});
    listStamps().then(setStamps).catch(() => {});
    getWorkflowConfig()
      .then((cfg) => {
        if (cfg) setWorkflowCfg((prev) => ({ ...prev, ...cfg }));
      })
      .catch(() => {});
    fetchAiConfig()
      .then((cfg) => {
        setAiModel(cfg.activeModel);
        setSupportedModels(cfg.supportedModels);
      })
      .catch(() => {});
  }, [profile]);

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
      await showSuccessToast(language === 'lo' ? 'ບັນທຶກການຕັ້ງຄ່າອົງກອນແລ້ວ' : 'Organization settings saved');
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

  const handleRoleUpdate = async (uid: string, role: UserRole, active: boolean) => {
    try {
      await updateUserRoleAdmin(uid, role, active);
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, role, active } : u)));
      await showSuccessToast(language === 'lo' ? 'ອັບເດດສິດພະນັກງານແລ້ວ' : 'User updated');
    } catch (err) {
      await showErrorAlert('Error', err instanceof Error ? err.message : 'Unable to update user.');
    }
  };

  const handleSaveWorkflow = async () => {
    setSaving(true);
    try {
      await saveWorkflowConfig({ ...workflowCfg, updatedBy: profile.uid });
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
    { id: 'users', label: language === 'lo' ? 'ພະນັກງານ & ສິດ' : 'Users & RBAC', icon: Users },
    { id: 'workflow', label: language === 'lo' ? 'ຂັ້ນຕອນອະນຸມັດ' : 'Workflow', icon: GitBranch },
    { id: 'stamps', label: language === 'lo' ? 'ຕາປະທັບດິຈິຕອນ' : 'Digital Stamps', icon: Stamp },
    { id: 'ai_security', label: language === 'lo' ? 'AI & ຄວາມປອດໄພ' : 'AI & Security', icon: Cpu },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.admin}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {language === 'lo'
            ? 'ຄຸ້ມຄອງໂຄງສ້າງອົງກອນ, ພະແນກ, ສິດພະນັກງານ, ຕາປະທັບ ແລະ ການຕັ້ງຄ່າ Gemini AI'
            : 'Manage LHSE organization numbering, departments, RBAC roles, digital stamps, and AI policies'}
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
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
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
                className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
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
                  <span className="font-mono font-bold text-[var(--accent-primary)] mr-2">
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

      {/* 3. Users & RBAC */}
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

      {/* 4. Workflow Configuration */}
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

      {/* 5. Digital Stamps */}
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

      {/* 6. AI & Security */}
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
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono font-medium border transition-colors ${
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

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-xs text-gray-600 dark:text-gray-300">
            <p className="font-semibold text-gray-900 dark:text-white">
              Enterprise Security Controls Active
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Server-side HMAC-SHA256 integrity proofs with fail-closed production secret enforcement</li>
              <li>Cryptographically random QR verification tokens (non-guessable, public read excludes confidential content)</li>
              <li>Confidential documents blocked from Gemini API calls unless explicitly authorized</li>
              <li>Optimistic version concurrency checks & immutable locked state after signing</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
