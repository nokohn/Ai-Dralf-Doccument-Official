import Swal from 'sweetalert2';

function isDarkMode(): boolean {
  return document.documentElement.classList.contains('dark');
}

function getThemeColors() {
  const dark = isDarkMode();
  const primary = getComputedStyle(document.documentElement)
    .getPropertyValue('--accent-primary')
    .trim() || '#087C60';

  return {
    background: dark ? '#1F2937' : '#FFFFFF',
    color: dark ? '#F3F4F6' : '#1F2937',
    confirmButtonColor: primary,
    cancelButtonColor: dark ? '#374151' : '#6B7280',
  };
}

export function showSuccessToast(title: string, text?: string) {
  const theme = getThemeColors();
  return Swal.fire({
    icon: 'success',
    title,
    text,
    timer: 2400,
    showConfirmButton: false,
    toast: true,
    position: 'top-end',
    background: theme.background,
    color: theme.color,
  });
}

export function showErrorAlert(title: string, text: string) {
  const theme = getThemeColors();
  return Swal.fire({
    icon: 'error',
    title,
    text,
    background: theme.background,
    color: theme.color,
    confirmButtonColor: '#DC2626',
  });
}

export async function showConfirmDialog(options: {
  title: string;
  text: string;
  confirmText: string;
  cancelText: string;
  icon?: 'question' | 'warning' | 'info';
}): Promise<boolean> {
  const theme = getThemeColors();
  const result = await Swal.fire({
    icon: options.icon ?? 'question',
    title: options.title,
    text: options.text,
    showCancelButton: true,
    confirmButtonText: options.confirmText,
    cancelButtonText: options.cancelText,
    background: theme.background,
    color: theme.color,
    confirmButtonColor: theme.confirmButtonColor,
    cancelButtonColor: theme.cancelButtonColor,
  });
  return result.isConfirmed;
}

export async function showCommentPrompt(options: {
  title: string;
  inputLabel: string;
  placeholder: string;
  confirmText: string;
  cancelText: string;
  required?: boolean;
}): Promise<string | null> {
  const theme = getThemeColors();
  const result = await Swal.fire({
    title: options.title,
    input: 'textarea',
    inputLabel: options.inputLabel,
    inputPlaceholder: options.placeholder,
    showCancelButton: true,
    confirmButtonText: options.confirmText,
    cancelButtonText: options.cancelText,
    background: theme.background,
    color: theme.color,
    confirmButtonColor: theme.confirmButtonColor,
    cancelButtonColor: theme.cancelButtonColor,
    inputValidator: (value) => {
      if (options.required && !value.trim()) {
        return options.placeholder;
      }
      return null;
    },
  });

  if (!result.isConfirmed) return null;
  return String(result.value ?? '').trim();
}
