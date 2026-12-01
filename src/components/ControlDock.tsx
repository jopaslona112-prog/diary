import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudRain,
  ImagePlus,
  SlidersHorizontal,
  Snowflake,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CameraPresetId, LightingMoodId, WeatherOverlayMode } from '../book/BookScene';
import type { SpreadMeta } from '../book/bookData';

interface ControlDockProps {
  currentSpread: number;
  spreadMetas: SpreadMeta[];
  cameraPreset: CameraPresetId;
  lightingMood: LightingMoodId;
  weatherMode: WeatherOverlayMode;
  curtainsClosed: boolean;
  audioEnabled: boolean;
  collapsed: boolean;
  showAddPage?: boolean;
  onSelectSpread: (spread: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onCameraPreset: (preset: CameraPresetId) => void;
  onLightingMood: (mood: LightingMoodId) => void;
  onWeatherMode: (mode: WeatherOverlayMode) => void;
  onToggleCurtains: () => void;
  onToggleAudio: () => void;
  onToggleCollapsed: () => void;
  onOpenAddModal: () => void;
}

const CurtainIcon: React.FC<{ closed: boolean; className?: string }> = ({ closed, className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 5h18" />
    {closed ? (
      <>
        <path d="M5 5v15" />
        <path d="M9.5 5v15" />
        <path d="M14.5 5v15" />
        <path d="M19 5v15" />
        <path d="M5 20h14" />
      </>
    ) : (
      <>
        <path d="M5 5c0 4.5 1.8 7.5 4.2 8.5C7 14.5 5.4 17 5 20" />
        <path d="M19 5c0 4.5-1.8 7.5-4.2 8.5C17 14.5 18.6 17 19 20" />
        <path d="M5 5v15" />
        <path d="M19 5v15" />
      </>
    )}
  </svg>
);

const DESKTOP_CAMERA_OPTIONS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'studio', label: 'Обзор' },
  { id: 'reading', label: 'Чтение' },
  { id: 'binding', label: 'Переплёт' },
  { id: 'plush', label: 'Фигурка' },
  { id: 'frame', label: 'Рамка' },
  { id: 'troy', label: 'Троя' },
  { id: 'window-right', label: 'Окно' },
  { id: 'owl', label: 'Сова' },
  { id: 'moon', label: 'Луна' },
];

const MOBILE_CAMERA_OPTIONS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'reading-left', label: 'Левая' },
  { id: 'reading-right', label: 'Правая' },
  { id: 'studio', label: 'Обзор' },
  { id: 'window-right', label: 'Окно' },
  { id: 'owl', label: 'Сова' },
  { id: 'moon', label: 'Луна' },
  { id: 'troy', label: 'Троя' },
  { id: 'plush', label: 'Фигурка' },
  { id: 'frame', label: 'Рамка' },
];

const LIGHTING_OPTIONS: Array<{ id: LightingMoodId; label: string }> = [
  { id: 'lamp', label: 'Лампа' },
  { id: 'daylight', label: 'День' },
  { id: 'twilight', label: 'Сумерки' },
];

const WEATHER_OPTIONS: Array<{ id: WeatherOverlayMode; label: string }> = [
  { id: 'none', label: 'Ясно' },
  { id: 'snow', label: 'Снег' },
  { id: 'rain', label: 'Дождь' },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  currentSpread,
  spreadMetas,
  cameraPreset,
  lightingMood,
  weatherMode,
  curtainsClosed,
  audioEnabled,
  collapsed,
  showAddPage = false,
  onSelectSpread,
  onPrev,
  onNext,
  onCameraPreset,
  onLightingMood,
  onWeatherMode,
  onToggleCurtains,
  onToggleAudio,
  onToggleCollapsed,
  onOpenAddModal,
}) => {
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const maxSpread = spreadMetas.length - 1;
  const activeMeta = spreadMetas[currentSpread] ?? spreadMetas[0];
  const isOpenSpread = currentSpread > 0 && currentSpread < maxSpread;
  const isSinglePageMode = cameraPreset === 'reading-left' || cameraPreset === 'reading-right';
  const mobileSideTag = isOpenSpread && isSinglePageMode
    ? cameraPreset === 'reading-left'
      ? 'Лев.'
      : 'Прав.'
    : null;
  const mobilePrevDisabled = collapsed || currentSpread <= 0;
  const mobileNextDisabled = collapsed || currentSpread >= maxSpread;

  return (
    <div
      className="fixed bottom-0 md:bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center pointer-events-none px-2.5 md:px-0"
      style={{
        width: showAddPage ? 'min(1440px, 98vw)' : 'min(1360px, 98vw)',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Collapsible Zen-Mode Drawer Handle */}
      <button
        type="button"
        onClick={() => {
          setMobileToolsOpen(false);
          onToggleCollapsed();
        }}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Показать панель управления' : 'Скрыть панель управления'}
        className={`pointer-events-auto ${collapsed ? 'mb-0' : 'mb-1.5'} inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1310]/92 border border-[#e7dac7]/18 text-xs font-medium text-[#d8cbb9] hover:text-[#f7f0e6] hover:border-[#d4ad5a]/45 transition-[margin,color,border-color] duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]`}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Показать панель</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Скрыть панель</span>
          </>
        )}
      </button>

        {/* Mobile Expandable Lighting, Weather, Curtains & Audio Tray */}
        {!collapsed && mobileToolsOpen && (
          <div
            role="region"
            aria-label="Настройки света, погоды и звука"
            className="md:hidden pointer-events-auto w-full mb-1.5 rounded-2xl bg-[#1a1310]/96 border border-[#e7dac7]/18 shadow-2xl px-2.5 py-2.5 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Освещение"
                className="flex items-center gap-1 p-1 rounded-xl bg-[#251b16] flex-1"
              >
                {LIGHTING_OPTIONS.map((opt) => {
                  const active = lightingMood === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onLightingMood(opt.id)}
                      className={`flex-1 h-10 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                        active
                          ? 'bg-[#3b2d24] text-[#f5e7ce]'
                          : 'text-[#bfb1a0] hover:text-[#f3ece2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onToggleCurtains}
                aria-pressed={curtainsClosed}
                aria-label={curtainsClosed ? 'Открыть шторы' : 'Закрыть шторы'}
                className={`inline-flex items-center gap-1.5 h-11 px-3 rounded-xl text-xs font-medium transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                  curtainsClosed
                    ? 'bg-[#5c2c46] text-[#faeef4] border border-[#d4ad5a]/45'
                    : 'bg-[#281e19] active:bg-[#382922] text-[#ede3d5]'
                }`}
              >
                <CurtainIcon closed={curtainsClosed} className="w-4 h-4 text-[#d4ad5a]" />
                <span>Шторы</span>
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                aria-pressed={audioEnabled}
                aria-label={audioEnabled ? 'Выключить звук' : 'Включить звук'}
                className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#281e19] active:bg-[#382922] text-xs font-medium text-[#ede3d5] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
              >
                {audioEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#d4ad5a]" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#8c7b6a]" aria-hidden="true" />
                )}
              </button>
            </div>

            <div
              role="group"
              aria-label="Погода"
              className="flex items-center gap-1 p-1 rounded-xl bg-[#251b16] w-full"
            >
              {WEATHER_OPTIONS.map((opt) => {
                const active = weatherMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onWeatherMode(opt.id)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 h-10 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                      active
                        ? opt.id === 'none'
                          ? 'bg-[#3b2d24] text-[#f5e7ce]'
                          : 'bg-[#2c3c52] text-[#edf6ff]'
                        : 'text-[#bfb1a0] hover:text-[#f3ece2]'
                    }`}
                  >
                    {opt.id === 'snow' && <Snowflake className="w-3.5 h-3.5 text-[#a9d0ff]" aria-hidden="true" />}
                    {opt.id === 'rain' && <CloudRain className="w-3.5 h-3.5 text-[#9bc4f5]" aria-hidden="true" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Unified Bottom Control Dock (collapses height to 0 so handle sits flush at bottom edge) */}
        <div
          className={`w-full grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            collapsed
              ? 'grid-rows-[0fr] opacity-0 pointer-events-none invisible'
              : 'grid-rows-[1fr] opacity-100 visible'
          }`}
        >
          <div className="overflow-hidden min-h-0 flex justify-center">
            <nav
              aria-label="Управление 3D-книгой"
              aria-hidden={collapsed}
              className="pointer-events-auto w-full md:w-fit md:max-w-full rounded-2xl md:rounded-xl bg-[#18110e]/95 border border-[#e7dac7]/16 shadow-2xl px-2 py-2 md:px-2.5 md:py-2"
            >
          {/* Mobile Two-Tier Thumb Ergonomic Layout (< md, >= 44px primary targets) */}
          <div className="flex flex-col gap-2 md:hidden">
            {/* Row 1: Primary Reading Controls */}
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => onSelectSpread(currentSpread === 0 ? 2 : 0)}
                disabled={collapsed}
                aria-label={currentSpread === 0 ? 'Открыть книгу' : 'Закрыть на обложку'}
                className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#281e19] active:bg-[#382922] text-[#ede3d5] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
              >
                <BookOpen className="w-4 h-4 text-[#d4ad5a]" aria-hidden="true" />
              </button>

              <div className="flex items-center justify-center gap-1.5 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={onPrev}
                  disabled={mobilePrevDisabled}
                  aria-label={isSinglePageMode ? 'Предыдущая страница' : 'Предыдущий разворот'}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#281e19] active:bg-[#382922] disabled:opacity-35 disabled:cursor-not-allowed text-[#f3ece2] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>

                <div className="flex-1 min-w-0 h-11 px-2 rounded-xl bg-[#221915] text-xs text-[#d6c8b6] whitespace-nowrap tabular-nums inline-flex items-center justify-center gap-1">
                  <span className="font-medium text-[#f5eee4] truncate">{activeMeta?.shortLabel}</span>
                  <span className="text-[#8c7b6a] shrink-0" aria-hidden="true">
                    ·
                  </span>
                  {mobileSideTag ? (
                    <span className="text-[#d4ad5a] font-medium shrink-0">{mobileSideTag}</span>
                  ) : (
                    <span className="shrink-0">
                      {currentSpread}/{maxSpread}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onNext}
                  disabled={mobileNextDisabled}
                  aria-label={isSinglePageMode ? 'Следующая страница' : 'Следующий разворот'}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#d4ad5a] active:bg-[#e5c273] disabled:opacity-35 disabled:cursor-not-allowed text-[#1a120d] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#f5eee4]"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={collapsed}
                  onClick={() => setMobileToolsOpen((prev) => !prev)}
                  aria-expanded={mobileToolsOpen}
                  aria-label="Освещение и звук"
                  className={`inline-flex items-center justify-center w-11 h-11 rounded-xl transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                    mobileToolsOpen
                      ? 'bg-[#3b2d24] text-[#f5e7ce] border border-[#d4ad5a]/45'
                      : 'bg-[#281e19] active:bg-[#382922] text-[#dfd3c3]'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>

                {showAddPage && (
                  <button
                    type="button"
                    disabled={collapsed}
                    onClick={onOpenAddModal}
                    aria-label="Добавить страницу"
                    className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#281e19] active:bg-[#382922] text-[#ede3d5] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
                  >
                    <ImagePlus className="w-4 h-4 text-[#95c623]" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Camera Presets Strip */}
            <div
              role="group"
              aria-label="Ракурс камеры"
              className="flex items-center gap-1 p-1 rounded-xl bg-[#231915] overflow-x-auto no-scrollbar"
            >
              {MOBILE_CAMERA_OPTIONS.map((opt) => {
                const active = cameraPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={collapsed}
                    aria-pressed={active}
                    onClick={() => onCameraPreset(opt.id)}
                    className={`flex-1 min-w-[60px] h-9 px-2 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                      active
                        ? 'bg-[#652a84] text-[#faf5ff]'
                        : 'text-[#bfb1a0] active:text-[#f3ece2]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

        {/* Desktop Single-Row Layout (>= md) */}
        <div className="hidden md:flex items-center justify-between gap-1.5 2xl:gap-2 overflow-x-auto no-scrollbar">
          {/* Zone 1: Page Turning & Cover Jump */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSelectSpread(currentSpread === 0 ? 2 : 0)}
              disabled={collapsed}
              aria-label={currentSpread === 0 ? 'Открыть книгу' : 'Закрыть на обложку'}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#281e19] hover:bg-[#342620] text-xs font-medium text-[#ede3d5] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#d4ad5a]" aria-hidden="true" />
              <span>{currentSpread === 0 ? 'Открыть' : 'Обложка'}</span>
            </button>

            <button
              type="button"
              onClick={onPrev}
              disabled={collapsed || currentSpread <= 0}
              aria-label="Предыдущий разворот"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#281e19] hover:bg-[#342620] disabled:opacity-35 disabled:cursor-not-allowed text-[#f3ece2] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="px-1.5 text-xs text-[#d6c8b6] whitespace-nowrap shrink-0 tabular-nums text-center min-w-[92px]">
              <span className="font-medium text-[#f5eee4]">{activeMeta?.shortLabel}</span>
              <span className="mx-1 text-[#8c7b6a]" aria-hidden="true">
                ·
              </span>
              <span>
                {currentSpread}/{maxSpread}
              </span>
            </div>

            <button
              type="button"
              onClick={onNext}
              disabled={collapsed || currentSpread >= maxSpread}
              aria-label="Следующий разворот"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#d4ad5a] hover:bg-[#e0bb69] disabled:opacity-35 disabled:cursor-not-allowed text-[#1a120d] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#f5eee4]"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="h-5 w-px bg-[#e7dac7]/12 shrink-0" aria-hidden="true" />

          {/* Zone 2: Camera Presets */}
          <div
            role="group"
            aria-label="Ракурс камеры"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#231915] shrink-0"
          >
            {DESKTOP_CAMERA_OPTIONS.map((opt) => {
              const active = cameraPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={collapsed}
                  aria-pressed={active}
                  onClick={() => onCameraPreset(opt.id)}
                  className={`h-8 px-2 2xl:px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                    active
                      ? 'bg-[#652a84] text-[#faf5ff]'
                      : 'text-[#bfb1a0] hover:text-[#f3ece2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Zone 3: Lighting Moods */}
          <div
            role="group"
            aria-label="Освещение"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#231915] shrink-0"
          >
            {LIGHTING_OPTIONS.map((opt) => {
              const active = lightingMood === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={collapsed}
                  aria-pressed={active}
                  onClick={() => onLightingMood(opt.id)}
                  className={`h-8 px-2 2xl:px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                    active
                      ? 'bg-[#3b2d24] text-[#f5e7ce]'
                      : 'text-[#bfb1a0] hover:text-[#f3ece2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Zone 3b: Weather Overlay Selector */}
          <div
            role="group"
            aria-label="Погода"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#231915] shrink-0"
          >
            {WEATHER_OPTIONS.map((opt) => {
              const active = weatherMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={collapsed}
                  aria-pressed={active}
                  onClick={() => onWeatherMode(opt.id)}
                  className={`inline-flex items-center gap-1 h-8 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                    active
                      ? opt.id === 'none'
                        ? 'bg-[#3b2d24] text-[#f5e7ce]'
                        : 'bg-[#2c3c52] text-[#edf6ff]'
                      : 'text-[#bfb1a0] hover:text-[#f3ece2]'
                  }`}
                >
                  {opt.id === 'snow' && <Snowflake className="w-3 h-3 text-[#a9d0ff]" aria-hidden="true" />}
                  {opt.id === 'rain' && <CloudRain className="w-3 h-3 text-[#9bc4f5]" aria-hidden="true" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="h-5 w-px bg-[#e7dac7]/12 shrink-0" aria-hidden="true" />

          {/* Zone 4: Curtains, Audio & Add Custom Page Photo */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={collapsed}
              onClick={onToggleCurtains}
              aria-pressed={curtainsClosed}
              aria-label={curtainsClosed ? 'Открыть шторы' : 'Закрыть шторы'}
              className={`inline-flex items-center gap-1.5 h-8 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                curtainsClosed
                  ? 'bg-[#5c2c46] hover:bg-[#6b3452] text-[#faf0f5] border border-[#d4ad5a]/45'
                  : 'bg-[#281e19] hover:bg-[#342620] text-[#ede3d5]'
              }`}
            >
              <CurtainIcon closed={curtainsClosed} className="w-3.5 h-3.5 text-[#d4ad5a]" />
              <span>Шторы</span>
            </button>

            <button
              type="button"
              disabled={collapsed}
              onClick={onToggleAudio}
              aria-pressed={audioEnabled}
              aria-label={audioEnabled ? 'Выключить звук' : 'Включить звук'}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#281e19] hover:bg-[#342620] text-[#dfd3c3] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
            >
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-[#d4ad5a]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#8c7b6a]" aria-hidden="true" />
              )}
            </button>

            {showAddPage && (
              <button
                type="button"
                disabled={collapsed}
                onClick={onOpenAddModal}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#281e19] hover:bg-[#342620] text-xs font-medium text-[#ede3d5] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#95c623]" aria-hidden="true" />
                <span>Добавить страницу</span>
              </button>
            )}
          </div>
        </div>
            </nav>
          </div>
        </div>
    </div>
  );
};
