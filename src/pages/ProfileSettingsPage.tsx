import { useEffect, useState } from 'react';
import { Cpu, LogOut, Moon, Palette, Save, Shield, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { listUserDirectory, updateUserRoleAdmin } from '../repositories/DocumentRepository';
import { fetchAiConfig, updateAiConfig } from '../services/aiClient';
import {
  ACCENT_PRESETS,
  LHSE_DEPARTMENTS,
  type UserDirectoryEntry,
  type UserRole,
} from '../types/document';
import { showErrorAlert, showSuccessToast } from '../utils/swal';

export function ProfileSettingsPage() {
  const { profile, updateProfilePrefs, signOut } = useAuth();
  const { language, setLanguage, themeMode, setThemeMode, accentColor, setAccentColor, t } = useTheme();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [department, setDepartment] = useState(profile?.department || '');
  const [position, setPosition] = useState(profile?.position || '');
  const [saving, setSaving] = useState(false);

  const [aiModel, setAiModel] = useState('gemini-4-hydrogen');
  const [supportedModels, setSupportedModels] = useState<string[]>(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
  const [directory, setDirectory] = useState<UserDirectoryEntry[]>([]);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setDepartment(profile.department);
    setPosition(profile.position);

    fetchAiConfig()
      .then((cfg) => {
        setAiModel(cfg.activeModel);
        setSupportedModels(cfg.supportedModels);
      })
      .catch(() => {});

    if (profile.role === 'admin') {
      listUserDirectory().then(setDirectory).catch(() => {});
    }
  }, [profile]);

  const handleSaveProfile = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      await updateProfilePrefs({
        displayName: displayName.trim() || profile.displayName,
        department,
        position: position.trim() || profile.position,
        preferredLanguage: language,
        themeMode,
        accentColor,
      });
      await showSuccessToast(language === 'lo' ? 'ບັນທຶກການຕັ້ງຄ່າແລ້ວ' : 'Preferences saved');
    } catch (error) {
      await showErrorAlert('Error', error instanceof Error ? error.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleModelChange = async (model: string) => {
    try {
      const updated = await updateAiConfig(model);
      setAiModel(updated.activeModel);
      await showSuccessToast(`Gemini model updated: ${updated.activeModel}`);
    } catch (error) {
      await showErrorAlert('Admin Config Error', error instanceof Error ? error.message : 'Failed to change AI model.');
    }
  };

  const handleRoleUpdate = async (uid: string, role: UserRole) => {
    try {
      await updateUserRoleAdmin(uid, role);
      setDirectory((prev) => prev.map((u) => (u.uid === uid ? { ...u, role } : u)));
      await showSuccessToast('User role updated');
    } catch (error) {
      await showErrorAlert('Role Update Error', error instanceof Error ? error.message : 'Unable to update role.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={profile?.photoUrl || '/src/assets/images/avatar_executive_1796628507296.jpg'}
            alt={profile?.displayName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
          />
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">{profile?.displayName}</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">{profile?.email}</p>
            <p className="text-xs font-semibold text-[var(--accent-primary)] dark:text-emerald-400 mt-1 capitalize">
              {t.profile.role}: {profile?.role}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-red-600 border border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/30 self-start sm:self-center"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.actions.signOut}</span>
        </button>
      </div>

      {/* Profile & Appearance Preferences */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-5">
        <h3 className="text-base font-bold text-gray-900 dark:text-white">{t.profile.title}</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
              {t.profile.position}
            </label>
            <input
              type="text"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
            {t.profile.department}
          </label>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl text-sm bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          >
            {LHSE_DEPARTMENTS.map((d) => (
              <option key={d.id} value={language === 'lo' ? d.lo : d.en}>
                {language === 'lo' ? d.lo : d.en}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-gray-100 dark:border-gray-800">
          {/* Light / Dark Mode */}
          <div>
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2">
              {t.profile.appearance} & Language
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border ${
                  themeMode === 'light'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-light)] text-[var(--accent-primary)]'
                    : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>{t.profile.light}</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border ${
                  themeMode === 'dark'
                    ? 'border-[var(--accent-primary)] bg-emerald-950/60 text-emerald-300'
                    : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>{t.profile.dark}</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage(language === 'lo' ? 'en' : 'lo')}
                className="px-3 py-2 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-700"
              >
                {language === 'lo' ? 'ພາສາລາວ' : 'English'}
              </button>
            </div>
          </div>

          {/* Customizable Accent Color */}
          <div>
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5" />
              <span>{t.profile.themeColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setAccentColor(preset.primary)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border ${
                    accentColor.toLowerCase() === preset.primary.toLowerCase()
                      ? 'border-gray-900 dark:border-white'
                      : 'border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: preset.primary }} />
                  <span>{language === 'lo' ? preset.nameLo : preset.nameEn}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveProfile}
            style={{ backgroundColor: 'var(--accent-primary)' }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white hover:opacity-95"
          >
            <Save className="w-4 h-4" />
            <span>{t.actions.save}</span>
          </button>
        </div>
      </div>

      {/* Admin Controls: Server-side Gemini Model Config & RBAC Directory */}
      {profile?.role === 'admin' && (
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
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

          {directory.length > 0 && (
            <div className="pt-4 border-t border-gray-100 dark:border-gray-800">
              <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2 mb-3">
                <Shield className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>{language === 'lo' ? 'ຈັດການສິດພະນັກງານ (RBAC)' : 'Enterprise Role Management'}</span>
              </h4>
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {directory.map((member) => (
                  <div key={member.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-white">{member.displayName}</p>
                      <p className="text-gray-500 dark:text-gray-400">{member.department}</p>
                    </div>
                    <select
                      value={member.role}
                      onChange={(e) => handleRoleUpdate(member.uid, e.target.value as UserRole)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#F4F7F5] dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      <option value="staff">Staff</option>
                      <option value="reviewer">Reviewer</option>
                      <option value="executive">Executive</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
