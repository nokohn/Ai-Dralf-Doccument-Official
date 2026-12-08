import React, { useEffect, useState } from 'react';
import { Extension, Node as TiptapNode } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import { TextStyle } from '@tiptap/extension-text-style';
import FontFamily from '@tiptap/extension-font-family';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import ImageExtension from '@tiptap/extension-image';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Indent,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Outdent,
  Redo,
  Replace,
  Search,
  SeparatorHorizontal,
  Sparkles,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { RefineAction } from '../services/aiClient';

const FontSizeAndLineHeight = Extension.create({
  name: 'fontSizeAndLineHeight',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize || null,
            renderHTML: (attributes) =>
              attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {},
          },
        },
      },
      {
        types: ['paragraph', 'heading'],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (element) => element.style.lineHeight || null,
            renderHTML: (attributes) =>
              attributes.lineHeight ? { style: `line-height: ${attributes.lineHeight}` } : {},
          },
          marginLeft: {
            default: null,
            parseHTML: (element) => element.style.marginLeft || null,
            renderHTML: (attributes) =>
              attributes.marginLeft ? { style: `margin-left: ${attributes.marginLeft}` } : {},
          },
        },
      },
    ];
  },
});

const PageBreakNode = TiptapNode.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'hr[data-page-break="true"]' }];
  },
  renderHTML() {
    return ['hr', { 'data-page-break': 'true', class: 'lhse-page-break' }];
  },
});

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  editable?: boolean;
  onAiRefine?: (action: RefineAction, selectedText?: string, customInstruction?: string) => void;
  aiLoading?: boolean;
  autosaveLabel?: string;
}

export function RichTextEditor({
  value,
  onChange,
  editable = true,
  onAiRefine,
  aiLoading = false,
  autosaveLabel,
}: RichTextEditorProps) {
  const { language, t } = useTheme();
  const [fullscreen, setFullscreen] = useState(false);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findTerm, setFindTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [selectedText, setSelectedText] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      FontFamily,
      FontSizeAndLineHeight,
      PageBreakNode,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      ImageExtension.configure({ inline: false, allowBase64: true }),
      Placeholder.configure({
        placeholder:
          language === 'lo'
            ? 'ພິມເນື້ອໃນເອກະສານທາງການຢູ່ບ່ອນນີ້ ຫຼື ໃຊ້ Gemini AI ຊ່ວຍຮ່າງ...'
            : 'Write official document content here or use Gemini AI to draft...',
      }),
    ],
    content: value,
    editable,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to } = ed.state.selection;
      if (to > from) {
        setSelectedText(ed.state.doc.textBetween(from, to, ' ').trim());
      } else {
        setSelectedText('');
      }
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

  const adjustIndent = (deltaPx: number) => {
    const attrs = editor.getAttributes('paragraph');
    const current = Number(String(attrs.marginLeft || '0').replace('px', '')) || 0;
    const next = Math.max(0, Math.min(160, current + deltaPx));
    editor.chain().focus().updateAttributes('paragraph', { marginLeft: next > 0 ? `${next}px` : null }).run();
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editable) return;
    if (file.size > 450 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        editor.chain().focus().setImage({ src: reader.result }).run();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleReplaceAll = () => {
    if (!findTerm || !editable) return;
    const html = editor.getHTML();
    const escaped = findTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const updated = html.replace(new RegExp(escaped, 'g'), replaceTerm);
    editor.commands.setContent(updated, { emitUpdate: true });
    onChange(updated);
  };

  const toolbarBtn = (
    active: boolean,
    onClick: () => void,
    title: string,
    icon: React.ReactNode
  ) => (
    <button
      type="button"
      onClick={onClick}
      disabled={!editable}
      title={title}
      className={`min-w-[32px] min-h-[32px] p-1.5 rounded-lg flex items-center justify-center transition-colors disabled:opacity-40 ${
        active
          ? 'bg-[var(--accent-light)] text-[var(--accent-primary)] dark:bg-emerald-950/60 dark:text-emerald-300'
          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
      }`}
    >
      {icon}
    </button>
  );

  const aiActions: { action: RefineAction; label: string; requiresSelection?: boolean }[] = [
    { action: 'polish_formal', label: t.aiStudio.polishFormal },
    { action: 'fix_spelling_lao', label: t.aiStudio.fixSpellingLao },
    {
      action: 'rewrite_selection',
      label: language === 'lo' ? 'ຂຽນຂໍ້ຄວາມທີ່ເລືອກໃໝ່' : 'Rewrite Selection',
      requiresSelection: true,
    },
    { action: 'shorten', label: t.aiStudio.shorten },
    { action: 'expand', label: t.aiStudio.expand },
    { action: 'translate_en', label: t.aiStudio.translateEn },
    { action: 'translate_lo', label: t.aiStudio.translateLo },
    { action: 'bilingual_parallel', label: t.aiStudio.bilingualParallel },
    { action: 'compliance_check', label: t.aiStudio.complianceCheck },
  ];

  return (
    <div
      className={`border border-gray-200 dark:border-gray-700 rounded-2xl bg-white dark:bg-[#1F2937] overflow-hidden flex flex-col ${
        fullscreen ? 'fixed inset-3 z-50 shadow-2xl' : ''
      }`}
    >
      {/* Rich Formatting Toolbar */}
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-1 bg-gray-50/70 dark:bg-gray-800/40">
        <select
          disabled={!editable}
          aria-label="Font family"
          onChange={(e) => {
            if (e.target.value) editor.chain().focus().setFontFamily(e.target.value).run();
          }}
          className="px-2 py-1 rounded-lg text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
        >
          <option value="Phetsarath OT">Phetsarath OT</option>
          <option value="Noto Sans Lao">Noto Sans Lao</option>
          <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
        </select>

        <select
          disabled={!editable}
          aria-label="Font size"
          onChange={(e) => {
            const val = e.target.value;
            if (val) {
              editor.chain().focus().setMark('textStyle', { fontSize: val }).run();
            }
          }}
          className="px-2 py-1 rounded-lg text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
        >
          <option value="14px">14px</option>
          <option value="12px">12px</option>
          <option value="16px">16px</option>
          <option value="18px">18px</option>
          <option value="20px">20px</option>
        </select>

        <select
          disabled={!editable}
          aria-label="Line spacing"
          onChange={(e) => {
            editor.chain().focus().updateAttributes('paragraph', { lineHeight: e.target.value }).run();
          }}
          className="px-2 py-1 rounded-lg text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
        >
          <option value="1.85">1.85x</option>
          <option value="1.4">1.4x</option>
          <option value="1.6">1.6x</option>
          <option value="2.1">2.1x</option>
        </select>

        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

        {toolbarBtn(editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), 'Bold', <Bold className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), 'Italic', <Italic className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), 'Underline', <UnderlineIcon className="w-4 h-4" />)}
        {toolbarBtn(
          editor.isActive('heading', { level: 2 }),
          () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
          'Heading 2',
          <Heading2 className="w-4 h-4" />
        )}
        {toolbarBtn(
          editor.isActive('heading', { level: 3 }),
          () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
          'Heading 3',
          <Heading3 className="w-4 h-4" />
        )}

        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

        {toolbarBtn(editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), 'Bullet List', <List className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), 'Ordered List', <ListOrdered className="w-4 h-4" />)}
        {toolbarBtn(false, () => adjustIndent(24), 'Increase Indent', <Indent className="w-4 h-4" />)}
        {toolbarBtn(false, () => adjustIndent(-24), 'Decrease Indent', <Outdent className="w-4 h-4" />)}

        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

        {toolbarBtn(editor.isActive({ textAlign: 'left' }), () => editor.chain().focus().setTextAlign('left').run(), 'Align Left', <AlignLeft className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive({ textAlign: 'center' }), () => editor.chain().focus().setTextAlign('center').run(), 'Align Center', <AlignCenter className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive({ textAlign: 'right' }), () => editor.chain().focus().setTextAlign('right').run(), 'Align Right', <AlignRight className="w-4 h-4" />)}
        {toolbarBtn(editor.isActive({ textAlign: 'justify' }), () => editor.chain().focus().setTextAlign('justify').run(), 'Justify', <AlignJustify className="w-4 h-4" />)}

        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

        {toolbarBtn(
          editor.isActive('table'),
          () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
          'Insert 3x3 Table',
          <TableIcon className="w-4 h-4" />
        )}
        <label
          title={language === 'lo' ? 'ແຊກຮູບພາບ (<= 450KB)' : 'Insert Image (<= 450KB)'}
          className={`min-w-[32px] min-h-[32px] p-1.5 rounded-lg flex items-center justify-center cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 ${
            !editable ? 'opacity-40 pointer-events-none' : ''
          }`}
        >
          <ImagePlus className="w-4 h-4" />
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImageFile} />
        </label>
        {toolbarBtn(
          false,
          () => editor.chain().focus().insertContent('<hr data-page-break="true" />').run(),
          'Insert Page Break',
          <SeparatorHorizontal className="w-4 h-4" />
        )}

        <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

        {toolbarBtn(false, () => editor.chain().focus().undo().run(), 'Undo', <Undo className="w-4 h-4" />)}
        {toolbarBtn(false, () => editor.chain().focus().redo().run(), 'Redo', <Redo className="w-4 h-4" />)}

        <div className="ml-auto flex items-center gap-1">
          {autosaveLabel && (
            <span className="text-[11px] text-gray-400 dark:text-gray-500 px-2 hidden sm:inline">
              {autosaveLabel}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowFindReplace((v) => !v)}
            title="Find & Replace"
            className="min-w-[32px] min-h-[32px] p-1.5 rounded-lg flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen Editor'}
            className="min-w-[32px] min-h-[32px] p-1.5 rounded-lg flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Find & Replace Strip */}
      {showFindReplace && editable && (
        <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2 bg-gray-50 dark:bg-gray-800/60 text-xs">
          <input
            type="text"
            value={findTerm}
            onChange={(e) => setFindTerm(e.target.value)}
            placeholder={language === 'lo' ? 'ຄົ້ນຫາຄຳ...' : 'Find text...'}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
          />
          <input
            type="text"
            value={replaceTerm}
            onChange={(e) => setReplaceTerm(e.target.value)}
            placeholder={language === 'lo' ? 'ແທນທີ່ດ້ວຍ...' : 'Replace with...'}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
          />
          <button
            type="button"
            onClick={handleReplaceAll}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white font-medium"
          >
            <Replace className="w-3.5 h-3.5" />
            <span>{language === 'lo' ? 'ແທນທີ່ທັງໝົດ' : 'Replace All'}</span>
          </button>
        </div>
      )}

      {/* Gemini AI Inline Assistance Strip */}
      {editable && onAiRefine && (
        <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2 overflow-x-auto bg-emerald-50/40 dark:bg-emerald-950/20">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)] dark:text-emerald-400 shrink-0 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5" />
            Gemini AI:
          </span>
          {aiActions.map((item) => {
            const disabledForNoSel = Boolean(item.requiresSelection && !selectedText);
            return (
              <button
                key={item.action}
                type="button"
                disabled={aiLoading || disabledForNoSel}
                title={
                  disabledForNoSel
                    ? language === 'lo'
                      ? 'ກະລຸນາທາສີເລືອກຂໍ້ຄວາມໃນເອກະສານກ່ອນ'
                      : 'Highlight text in the editor first to rewrite a selection'
                    : undefined
                }
                onClick={() =>
                  onAiRefine(
                    item.action,
                    item.requiresSelection ? selectedText : selectedText || undefined
                  )
                }
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                  item.requiresSelection && selectedText
                    ? 'bg-emerald-100 dark:bg-emerald-900/60 border-[var(--accent-primary)] text-[var(--accent-primary)] dark:text-emerald-300'
                    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Editor Area */}
      <div className={`p-4 md:p-6 text-sm md:text-base text-gray-900 dark:text-gray-100 font-official-doc overflow-y-auto ${fullscreen ? 'flex-1' : ''}`}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
