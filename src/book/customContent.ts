import type { BookLeafSpec, PageFaceSpec } from './bookData';

export type CustomPaperTheme = 'grid-notebook' | 'dark-kraft' | 'full-photo';

export interface CustomPageDraft {
  title: string;
  subtitle: string;
  quote: string;
  noteBody: string;
  rating: number; // 0 = hidden, 1..10 = stars
  theme: CustomPaperTheme;
  primaryPhotoUrl: string | null;
  secondaryPhotoUrl: string | null;
}

export interface ValidationResult {
  valid: boolean;
  error: string | null;
}

export function clampRating(rating: number): number {
  if (!Number.isFinite(rating)) return 0;
  return Math.max(0, Math.min(10, Math.round(rating)));
}

export function validateCustomPageDraft(draft: CustomPageDraft): ValidationResult {
  const hasPhoto = Boolean(draft.primaryPhotoUrl || draft.secondaryPhotoUrl);
  const hasTitle = draft.title.trim().length > 0;
  const hasText = draft.quote.trim().length > 0 || draft.noteBody.trim().length > 0;

  if (!hasPhoto && !hasTitle && !hasText) {
    return {
      valid: false,
      error: 'Загрузите фотографию или добавьте заголовок и заметку для новой страницы.',
    };
  }

  if (draft.theme === 'full-photo' && !hasPhoto) {
    return {
      valid: false,
      error: 'Для оформления «Полное фото» необходимо выбрать изображение.',
    };
  }

  return { valid: true, error: null };
}

/**
 * Splits a multi-paragraph string into lines constrained by a maximum character budget
 * (or custom width measurement function) without breaking words mid-letter when avoidable.
 */
export function wrapTextParagraphs(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number = (s) => s.length,
): string[] {
  const result: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');

  for (const rawPara of paragraphs) {
    const trimmed = rawPara.trim();
    if (!trimmed) {
      if (result.length > 0 && result[result.length - 1] !== '') {
        result.push('');
      }
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureWidth(candidate) <= maxWidth || !current) {
        current = candidate;
      } else {
        result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }

  return result;
}

export function buildCustomLeafSpec(draft: CustomPageDraft, id: string): BookLeafSpec {
  const title = draft.title.trim() || 'Новая страница';
  const subtitle = draft.subtitle.trim() || new Date().toLocaleDateString('ru-RU');
  const quote = draft.quote.trim();
  const noteBody = draft.noteBody.trim();
  const rating = clampRating(draft.rating);
  const paperStyle: 'grid' | 'dark-kraft' = draft.theme === 'dark-kraft' ? 'dark-kraft' : 'grid';

  let front: PageFaceSpec;
  if (draft.primaryPhotoUrl) {
    if (draft.theme === 'full-photo') {
      front = {
        kind: 'photo-full',
        imageUrl: draft.primaryPhotoUrl,
        caption: title,
        spineSide: 'left',
      };
    } else {
      front = {
        kind: 'photo-collage',
        imageUrl: draft.primaryPhotoUrl,
        title,
        subtitle,
        quote,
        rating,
        spineSide: 'left',
        theme: draft.theme === 'dark-kraft' ? 'dark-kraft' : 'desk-archive',
      };
    }
  } else {
    front = {
      kind: 'custom-note',
      title,
      subtitle,
      quote,
      body: noteBody || 'Страница из личного дневника впечатлений.',
      rating,
      spineSide: 'left',
      paperStyle,
    };
  }

  let back: PageFaceSpec;
  if (draft.secondaryPhotoUrl) {
    if (draft.theme === 'full-photo') {
      back = {
        kind: 'photo-full',
        imageUrl: draft.secondaryPhotoUrl,
        caption: title,
        spineSide: 'right',
      };
    } else {
      back = {
        kind: 'photo-collage',
        imageUrl: draft.secondaryPhotoUrl,
        title,
        subtitle,
        quote: noteBody ? noteBody.slice(0, 72) : quote,
        rating,
        spineSide: 'right',
        theme: draft.theme === 'dark-kraft' ? 'dark-kraft' : 'desk-archive',
      };
    }
  } else {
    back = {
      kind: 'custom-note',
      title,
      subtitle,
      quote,
      body:
        noteBody ||
        'Личные впечатления, мысли и детали к этому развороту.',
      rating,
      spineSide: 'right',
      paperStyle,
    };
  }

  return {
    id,
    isCover: false,
    isCustom: true,
    customLabel: title,
    front,
    back,
  };
}
