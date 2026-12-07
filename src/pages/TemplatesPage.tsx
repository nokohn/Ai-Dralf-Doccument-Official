import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookTemplate, FilePlus2 } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { listTemplates } from '../repositories/DocumentRepository';
import type { DocumentTemplate } from '../types/document';

export function TemplatesPage() {
  const { language, t } = useTheme();
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listTemplates()
      .then((res) => {
        if (active) setTemplates(res);
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const builtInPresets: Omit<DocumentTemplate, 'id' | 'createdBy'>[] = [
    {
      nameLo: 'ໜັງສືສະເໜີທາງການ (LHSE)',
      nameEn: 'Official Enterprise Letter',
      docType: 'official_letter',
      department: 'ຫ້ອງການບໍລິຫານ ແລະ ການເງິນ',
      defaultRecipient: 'ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ LHSE',
      descriptionLo: 'ແບບຟອມມາດຕະຖານ ສປປ ລາວ ສຳລັບໜັງສືພາຍໃນ ແລະ ພາຍນອກ',
      descriptionEn: 'Standard Lao PDR correspondence layout for external & internal letters',
      structureHtml:
        '<p><strong>ຮຽນ:</strong> ທ່ານ ຜູ້ອຳນວຍການໃຫຍ່ ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ.</p><p><strong>ອີງຕາມ:</strong> ...</p><p>ບໍລິສັດ ລັດວິສາຫະກິດ ຖືຮຸ້ນລາວ ຂໍຖືເປັນກຽດສະເໜີ...</p>',
    },
    {
      nameLo: 'ຂໍ້ຕົກລົງອະນຸມັດ',
      nameEn: 'Executive Decision',
      docType: 'decision',
      department: 'ພະແນກກົດໝາຍ ແລະ ການກຳກັບດູແລ',
      defaultRecipient: 'ບັນດາພະແນກ ແລະ ໜ່ວຍງານກ່ຽວຂ້ອງ',
      descriptionLo: 'ຂໍ້ຕົກລົງແຕ່ງຕັ້ງ, ອະນຸມັດງົບປະມານ ຫຼື ລະບຽບການພາຍໃນ',
      descriptionEn: 'Official executive resolution and policy adoption format',
      structureHtml:
        '<h3>ມາດຕາ 1: ຂອບເຂດການອະນຸມັດ</h3><p>ຕົກລົງເຫັນດີຮັບຮອງ...</p><h3>ມາດຕາ 2: ການຈັດຕັ້ງປະຕິບັດ</h3><p>ມອບໃຫ້ພາກສ່ວນກ່ຽວຂ້ອງປະຕິບັດຕາມຂໍ້ຕົກລົງສະບັບນີ້ຢ່າງເຂັ້ມງວດ.</p>',
    },
  ];

  const displayList = templates.length > 0 ? templates : builtInPresets.map((p, idx) => ({ ...p, id: `preset_${idx}`, createdBy: 'system' }));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t.nav.templates}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {language === 'lo'
            ? 'ເລືອກແບບຟອມມາດຕະຖານຂອງ LHSE ເພື່ອເລີ່ມຮ່າງເອກະສານທັນທີ'
            : 'Start drafting from standardized LHSE Lao & English official templates'}
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white dark:bg-[#1F2937] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayList.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-2">
                  <span>{t.docTypes[tpl.docType]}</span>
                  <BookTemplate className="w-4 h-4 text-[var(--accent-primary)]" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  {language === 'lo' ? tpl.nameLo : tpl.nameEn}
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 mt-1.5 leading-relaxed">
                  {language === 'lo' ? tpl.descriptionLo : tpl.descriptionEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/documents/new', { state: { template: tpl } })}
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 hover:opacity-95"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>{language === 'lo' ? 'ໃຊ້ແບບຟອມນີ້' : 'Use Template'}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
