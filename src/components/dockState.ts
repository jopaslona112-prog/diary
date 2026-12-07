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
  const fromDesktop = DESKTOP_CAMERA_PRESETS.find((opt) => opt.id === preset);
  if (fromDesktop) return fromDesktop.label;
  const fromMobile = MOBILE_CAMERA_PRESETS.find((opt) => opt.id === preset);
  return fromMobile?.label ?? 'Обзор';
}

/**
 * Builds a concise status label for the Atmosphere trigger button.
 */
export function getAtmosphereSummaryLabel(
  lighting: LightingMoodId,
  weather: WeatherOverlayMode,
): string {
  const moodLabel = LIGHTING_LABELS[lighting] ?? 'Лампа';
  if (weather === 'none') return moodLabel;
  return `${moodLabel} · ${WEATHER_LABELS[weather]}`;
}
