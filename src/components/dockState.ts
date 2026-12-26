import type { CameraPresetId, LightingMoodId, WeatherOverlayMode } from '../book/BookScene';

export type DockPopoverId = 'none' | 'spreads' | 'camera' | 'atmosphere';

export interface CameraPresetOption {
  id: CameraPresetId;
  label: string;
  group: 'book' | 'room';
}

export const DESKTOP_CAMERA_PRESETS: readonly CameraPresetOption[] = [
  { id: 'studio', label: 'Обзор', group: 'book' },
  { id: 'reading', label: 'Чтение', group: 'book' },
  { id: 'binding', label: 'Переплёт', group: 'book' },
  { id: 'window-right', label: 'Окно', group: 'room' },
  { id: 'owl', label: 'Сова', group: 'room' },
  { id: 'moon', label: 'Луна', group: 'room' },
  { id: 'troy', label: 'Троя', group: 'room' },
  { id: 'garden', label: 'Цветы', group: 'room' },
  { id: 'plush', label: 'Фигурка', group: 'room' },
  { id: 'snowglobe', label: 'Шар', group: 'room' },
  { id: 'frame', label: 'Рамка', group: 'room' },
];

export const MOBILE_CAMERA_PRESETS: readonly CameraPresetOption[] = [
  { id: 'reading-left', label: 'Левая', group: 'book' },
  { id: 'reading-right', label: 'Правая', group: 'book' },
  { id: 'studio', label: 'Обзор', group: 'book' },
  { id: 'window-right', label: 'Окно', group: 'room' },
  { id: 'owl', label: 'Сова', group: 'room' },
  { id: 'moon', label: 'Луна', group: 'room' },
  { id: 'troy', label: 'Троя', group: 'room' },
  { id: 'garden', label: 'Цветы', group: 'room' },
  { id: 'plush', label: 'Фигурка', group: 'room' },
  { id: 'snowglobe', label: 'Шар', group: 'room' },
  { id: 'frame', label: 'Рамка', group: 'room' },
];

export const LIGHTING_LABELS: Record<LightingMoodId, string> = {
  lamp: 'Лампа',
  daylight: 'День',
  twilight: 'Сумерки',
};

export const WEATHER_LABELS: Record<WeatherOverlayMode, string> = {
  none: 'Ясно',
  snow: 'Снег',
  rain: 'Дождь',
};

export const GRAPHICS_QUALITY_ORDER = ['auto', 'high', 'eco'] as const;
export type GraphicsQualityOption = (typeof GRAPHICS_QUALITY_ORDER)[number];

export const GRAPHICS_QUALITY_LABELS: Record<GraphicsQualityOption, string> = {
  auto: 'Авто',
  high: 'Высокое',
  eco: 'Эконом',
};

/**
 * Toggles a dock popover while guaranteeing at most one popover is open at any time.
 */
export function toggleDockPopover(
  current: DockPopoverId,
  requested: Exclude<DockPopoverId, 'none'>,
): DockPopoverId {
  return current === requested ? 'none' : requested;
}

/**
 * Resolves a short human-readable Russian label for any camera preset.
 */
export function getCameraPresetLabel(preset: CameraPresetId): string {
  if (preset === 'bird') return 'Птица';
  const fromDesktop = DESKTOP_CAMERA_PRESETS.find((opt) => opt.id === preset);
  if (fromDesktop) return fromDesktop.label;
  const fromMobile = MOBILE_CAMERA_PRESETS.find((opt) => opt.id === preset);
  return fromMobile?.label ?? 'Обзор';
}

export interface CameraViewHeading {
  title: string;
  subtitle: string;
  detail?: string;
  isBookView: boolean;
  transitionKey: string;
}

const BOOK_VIEW_PRESETS: ReadonlySet<CameraPresetId> = new Set([
  'studio',
  'reading',
  'reading-left',
  'reading-right',
  'binding',
]);

const ROOM_VIEW_HEADINGS: Record<
  Exclude<CameraPresetId, 'studio' | 'reading' | 'reading-left' | 'reading-right' | 'binding'>,
  { title: string; subtitle: string }
> = {
  'window-right': {
    title: 'Зимнее окно',
    subtitle: 'Вечерний двор и дорога за стеклом',
  },
  owl: {
    title: 'Ночная сова',
    subtitle: 'Фонарь во дворе за окном',
  },
  moon: {
    title: 'Полная луна',
    subtitle: 'Зимнее небо над двором',
  },
  troy: {
    title: 'Диорама Трои',
    subtitle: 'Миниатюра на письменном столе',
  },
  garden: {
    title: 'Уголок растений',
    subtitle: 'Бонсай и цветы на столе',
  },
  plush: {
    title: 'Плюшевая фигурка',
    subtitle: 'На краю письменного стола',
  },
  snowglobe: {
    title: 'Снежный шар',
    subtitle: 'Зимняя миниатюра под стеклом',
  },
  frame: {
    title: 'Фоторамка',
    subtitle: 'Портрет у письменного стола',
  },
  bird: {
    title: 'Птица у окна',
    subtitle: 'Клетка на подоконнике',
  },
};

/**
 * Resolves the editorial header title and subtitle for the active camera angle.
 * Book viewpoints display the diary title and active spread metadata; room viewpoints
 * display a dedicated poetic title for the inspected scene detail.
 */
export function getCameraViewHeading(
  preset: CameraPresetId,
  activeSpreadMeta?: { title?: string; subtitle?: string } | null,
): CameraViewHeading {
  if (BOOK_VIEW_PRESETS.has(preset)) {
    return {
      title: 'Дневник впечатлений',
      subtitle: activeSpreadMeta?.title ?? '',
      detail: activeSpreadMeta?.subtitle ?? '',
      isBookView: true,
      transitionKey: `book:${preset}`,
    };
  }

  const roomMeta =
    ROOM_VIEW_HEADINGS[
      preset as keyof typeof ROOM_VIEW_HEADINGS
    ] ?? {
      title: 'Дневник впечатлений',
      subtitle: activeSpreadMeta?.title ?? '',
    };

  return {
    title: roomMeta.title,
    subtitle: roomMeta.subtitle,
    isBookView: false,
    transitionKey: `view:${preset}`,
  };
}

/**
 * Builds a concise status label for the Room Lighting & Atmosphere trigger button.
 * (Troy diorama weather lives exclusively in the contextual Troy HUD, not room atmosphere.)
 */
export function getAtmosphereSummaryLabel(lighting: LightingMoodId): string {
  return LIGHTING_LABELS[lighting] ?? 'Лампа';
}
