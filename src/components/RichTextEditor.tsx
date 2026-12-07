import React, { useEffect } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Redo,
  Sparkles,
  Underline as UnderlineIcon,
  Undo,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { RefineAction } from '../services/aiClient';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  editable?: boolean;
  onAiRefine?: (action: RefineAction) => void;
  aiLoading?: boolean;
}

export function RichTextEditor({
  value,
  onChange,
  editable = true,
  onAiRefine,
  aiLoading = false,
}: RichTextEditorProps) {
  const { language, t } = useTheme();

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({
        placeholder:
          language === 'lo'
            ? 'ພິມເນື້ອໃນເອກະສານທາງການຢູ່ບ່ອນນີ້ ຫຼື ໃຊ້ Gemini AI ຊ່ວຍຮ່າງ...'
            : 'Write official document content here or use Gemini AI to generate a draft...',
      }),
    ],
    content: value,
    editable,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  useEffect(() => {
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [value, editor]);

  useEffect(() => {
    if (editor) {
      editor.setEditable(editable);
    }
  }, [editable, editor]);

  if (!editor) return null;

  const toolbarBtn = (active: boolean, onClick: () => void, title: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={onClick}
      disabled={!editable}
      title={title}
      className={`min-w-[34px] min-h-[34px] p-1.5 rounded-lg flex items-center justify-center transition-colors disabled:opacity-40 ${
        active
          ? 'bg-[var(--accent-light)] text-[var(--accent-primary)] dark:bg-emerald-950/60 dark:text-emerald-300'
          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
      }`}
    >
      {icon}
    </button>
  );

  const aiActions: { action: RefineAction; label: string }[] = [
    { action: 'polish_formal', label: t.aiStudio.polishFormal },
    { action: 'shorten', label: t.aiStudio.shorten },
    { action: 'expand', label: t.aiStudio.expand },
    { action: 'translate_en', label: t.aiStudio.translateEn },
    { action: 'translate_lo', label: t.aiStudio.translateLo },
    { action: 'compliance_check', label: t.aiStudio.complianceCheck },
  ];

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-2xl bg-white dark:bg-[#1F2937] overflow-hidden">
      {/* Formatting Toolbar */}
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-1 bg-gray-50/60 dark:bg-gray-800/40">
        {toolbarBtn(editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), 'Bold', <Bold className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), 'Italic', <Italic className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), 'Underline', <UnderlineIcon className="w-4 h-4" />)}
        {toolbarBtn(
          editor.isActive('heading', { level: 3 }),
          () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
          'Section Heading',
          <Heading3 className="w-4 h-4" />
        )}
        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />
        {toolbarBtn(editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), 'Bullet List', <List className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), 'Ordered List', <ListOrdered className="w-4 h-4" />)}
        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />
        {toolbarBtn(editor.isActive({ textAlign: 'left' }), () => editor.chain().focus().setTextAlign('left').run(), 'Align Left', <AlignLeft className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive({ textAlign: 'center' }), () => editor.chain().focus().setTextAlign('center').run(), 'Align Center', <AlignCenter className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive({ textAlign: 'right' }), () => editor.chain().focus().setTextAlign('right').run(), 'Align Right', <AlignRight className="w-4 h-4" />)}
        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />
        {toolbarBtn(false, () => editor.chain().focus().undo().run(), 'Undo', <Undo className="w-4 h-4" />)}
        {toolbarBtn(false, () => editor.chain().focus().redo().run(), 'Redo', <Redo className="w-4 h-4" />)}
      </div>

      {/* Gemini AI Inline Assistance Strip */}
      {editable && onAiRefine && (
        <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2 overflow-x-auto bg-emerald-50/40 dark:bg-emerald-950/20">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)] dark:text-emerald-400 shrink-0 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5" />
            Gemini AI:
          </span>
          {aiActions.map((item) => (
            <button
              key={item.action}
              type="button"
              disabled={aiLoading}
              onClick={() => onAiRefine(item.action)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Editor Area */}
      <div className="p-4 md:p-6 text-sm md:text-base text-gray-900 dark:text-gray-100 font-official-doc">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
