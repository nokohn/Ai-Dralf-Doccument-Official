import { Globe, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { showErrorAlert } from '../utils/swal';

export function AuthGateView() {
  const { signInWithGoogle, signingIn } = useAuth();
  const { language, setLanguage, themeMode, toggleThemeMode, t } = useTheme();

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      await showErrorAlert(
        language === 'lo' ? 'ເຂົ້າສູ່ລະບົບບໍ່ສຳເລັດ' : 'Sign-In Failed',
        error instanceof Error ? error.message : 'Unable to complete Google sign-in.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] dark:bg-[#111827] flex flex-col">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/lhse_emblem_logo_1796628505667.jpg"
            alt="LHSE Crest"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl object-cover border border-gray-200 dark:border-gray-700 bg-white"
          />
          <span className="text-base font-bold tracking-tight text-gray-900 dark:text-white whitespace-nowrap">
            {t.appName}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLanguage(language === 'lo' ? 'en' : 'lo')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{language === 'lo' ? 'ພາສາລາວ / EN' : 'English / ລາວ'}</span>
          </button>
          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label="Toggle theme"
            className="p-2 rounded-xl bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden shadow-sm">
          {/* Left Hero Visual */}
          <div className="relative min-h-[260px] lg:min-h-[480px] bg-emerald-950">
            <img
              src="/src/assets/images/hero_vientiane_hq_1796628506769.jpg"
              alt="LHSE Headquarters in Vientiane"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-6 md:p-8 text-white">
              <p className="text-xs font-medium text-emerald-300 mb-1">
                {t.orgLocation}
              </p>
              <h2 className="text-xl md:text-2xl font-bold leading-snug text-balance">
                {t.orgFull}
              </h2>
              <p className="text-sm text-gray-200 mt-2 leading-relaxed">
                {t.tagline}
              </p>
            </div>
          </div>

          {/* Right Auth Form */}
          <div className="p-6 md:p-10 flex flex-col justify-center">
            <div className="mb-6">
              <p className="text-xs font-semibold text-[var(--accent-primary)] dark:text-emerald-400 mb-2">
                LHSE Enterprise Workspace
              </p>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white tracking-tight text-balance">
                {language === 'lo'
                  ? 'ເຂົ້າສູ່ລະບົບຈັດການເອກະສານອັດສະລິຍະ'
                  : 'Sign in to LHSE Document AI'}
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-2 leading-relaxed">
                {language === 'lo'
                  ? 'ນຳໃຊ້ບັນຊີ Google ຂອງອົງກອນ ເພື່ອຮ່າງເອກະສານດ້ວຍ Gemini AI, ກວດສອບ, ລົງລາຍເຊັນດິຈິຕອນ ແລະ ອອກເລກທີທາງການ.'
                  : 'Sign in with your verified Google workspace account to draft official documents with Gemini AI, route approvals, sign digitally, and register official numbers.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-3 hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <ShieldCheck className="w-5 h-5" />
              <span>{signingIn ? (language === 'lo' ? 'ກຳລັງເຂົ້າສູ່ລະບົບ...' : 'Signing in...') : t.actions.signInGoogle}</span>
            </button>

            <div className="mt-8 pt-6 border-t border-gray-100 dark:border-gray-800 space-y-3 text-xs text-gray-500 dark:text-gray-400">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                <span>
                  {language === 'lo'
                    ? 'ຮອງຮັບການຮ່າງ ແລະ ແປພາສາລາວ-ອັງກິດ ຕາມມາດຕະຖານເອກະສານ ສປປ ລາວ (Phetsarath OT / A4).'
                    : 'Bilingual Lao & English official drafting with A4 Phetsarath OT preview, DOCX export, and QR verification.'}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                <span>
                  {language === 'lo'
                    ? 'ຄວບຄຸມສິດຕາມບົດບາດ (Staff, Reviewer, Executive, Admin) ພ້ອມບັນທຶກປະຫວັດກວດສອບ.'
                    : 'Role-based approval workflow (Staff, Reviewer, Executive, Admin) with immutable audit logs.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
