import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  ImagePlus,
  LampDesk,
  Moon,
  SlidersHorizontal,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CameraPresetId, LightingMoodId } from '../book/BookScene';
import type { SpreadMeta } from '../book/bookData';
import {
  DESKTOP_CAMERA_PRESETS,
  GRAPHICS_QUALITY_LABELS,
  GRAPHICS_QUALITY_ORDER,
  LIGHTING_LABELS,
  MOBILE_CAMERA_PRESETS,
  getAtmosphereSummaryLabel,
  getCameraPresetLabel,
  toggleDockPopover,
  type DockPopoverId,
  type GraphicsQualityOption,
} from './dockState';

interface ControlDockProps {
  currentSpread: number;
  spreadMetas: SpreadMeta[];
  cameraPreset: CameraPresetId;
  lightingMood: LightingMoodId;
  graphicsQuality: GraphicsQualityOption;
  curtainsClosed: boolean;
  audioEnabled: boolean;
  audioVolume: number;
  pageAlive: boolean;
  hasSpotifyOnSpread: boolean;
  spotifyEmbedUrl: string | null;
  spotifyEmbedOpen: boolean;
  collapsed: boolean;
  viewTransitionSeq?: number;
  showAddPage?: boolean;
  onSelectSpread: (spread: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePageAlive: () => void;
  onToggleSpotifyEmbed: () => void;
  onCameraPreset: (preset: CameraPresetId) => void;
  onLightingMood: (mood: LightingMoodId) => void;
  onGraphicsQualityChange: (mode: GraphicsQualityOption) => void;
  onToggleCurtains: () => void;
  onToggleAudio: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleCollapsed: () => void;
  onOpenAddModal: () => void;
}

const SoundwaveIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 10v4" />
    <path d="M8 6v12" />
    <path d="M12 3.5v17" />
    <path d="M16 7v10" />
    <path d="M20 9.5v5" />
  </svg>
);

const SpotifyMarkIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.58 14.42a.62.62 0 0 1-.86.2c-2.35-1.44-5.31-1.76-8.8-.96a.62.62 0 0 1-.28-1.21c3.82-.87 7.1-.5 9.74 1.11.3.18.39.57.2.86zm1.22-2.72a.78.78 0 0 1-1.07.26c-2.69-1.65-6.79-2.13-9.97-1.16a.78.78 0 0 1-.45-1.49c3.63-1.1 8.15-.57 11.23 1.32.37.23.49.71.26 1.07zm.1-2.83C14.68 8.95 9.36 8.78 6.28 9.71a.93.93 0 1 1-.54-1.79c3.53-1.07 9.41-.86 13.12 1.34a.93.93 0 0 1-.96 1.61z" />
  </svg>
);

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

const LIGHTING_ORDER: readonly LightingMoodId[] = ['lamp', 'daylight', 'twilight'];

export const ControlDock: React.FC<ControlDockProps> = ({
  currentSpread,
  spreadMetas,
  cameraPreset,
  lightingMood,
  graphicsQuality,
  curtainsClosed,
  audioEnabled,
  audioVolume,
  pageAlive,
  hasSpotifyOnSpread,
  spotifyEmbedUrl,
  spotifyEmbedOpen,
  collapsed,
  viewTransitionSeq = 0,
  showAddPage = false,
  onSelectSpread,
  onPrev,
  onNext,
  onTogglePageAlive,
  onToggleSpotifyEmbed,
  onCameraPreset,
  onLightingMood,
  onGraphicsQualityChange,
  onToggleCurtains,
  onToggleAudio,
  onVolumeChange,
  onToggleCollapsed,
  onOpenAddModal,
}) => {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [activePopover, setActivePopover] = useState<DockPopoverId>('none');

  const maxSpread = spreadMetas.length - 1;
  const activeMeta = spreadMetas[currentSpread] ?? spreadMetas[0];
  const isOpenSpread = currentSpread > 0 && currentSpread < maxSpread;
  const isSinglePageMode = cameraPreset === 'reading-left' || cameraPreset === 'reading-right';
  const mobileSideTag =
    isOpenSpread && isSinglePageMode
      ? cameraPreset === 'reading-left'
        ? 'Лев.'
        : 'Прав.'
      : null;

  const showSpotifyButton = pageAlive && Boolean(spotifyEmbedUrl);
  const effectiveVolumePercent = audioEnabled ? Math.round(audioVolume * 100) : 0;
  const cameraLabel = getCameraPresetLabel(cameraPreset);
  const atmosphereLabel = getAtmosphereSummaryLabel(lightingMood);

  // Close popovers on collapse, camera angle change, outside click, or Escape
  useEffect(() => {
    if (collapsed) {
      setActivePopover('none');
    }
  }, [collapsed]);

  useEffect(() => {
    setActivePopover('none');
  }, [cameraPreset]);

  useEffect(() => {
    if (activePopover === 'none') return;

    const handlePointerDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setActivePopover('none');
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePopover('none');
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activePopover]);

  const handleTogglePopover = (target: Exclude<DockPopoverId, 'none'>) => {
    if (spotifyEmbedOpen) {
      onToggleSpotifyEmbed();
    }
    setActivePopover((prev) => toggleDockPopover(prev, target));
  };

  const handleSpotifyClick = () => {
    setActivePopover('none');
    onToggleSpotifyEmbed();
  };

  const renderVolumeIcon = (sizeClass: string) => {
    if (effectiveVolumePercent <= 0) {
      return <VolumeX className={`${sizeClass} text-[#8f7d6a]`} aria-hidden="true" />;
    }
    if (effectiveVolumePercent < 50) {
      return <Volume1 className={`${sizeClass} text-[#d6b062]`} aria-hidden="true" />;
    }
    return <Volume2 className={`${sizeClass} text-[#d6b062]`} aria-hidden="true" />;
  };

  const renderMoodIcon = (mood: LightingMoodId, className: string) => {
    if (mood === 'daylight') return <Sun className={className} aria-hidden="true" />;
    if (mood === 'twilight') return <Moon className={className} aria-hidden="true" />;
    return <LampDesk className={className} aria-hidden="true" />;
  };

  const desktopBookPresets = DESKTOP_CAMERA_PRESETS.filter((p) => p.group === 'book');
  const desktopRoomPresets = DESKTOP_CAMERA_PRESETS.filter((p) => p.group === 'room');
  const mobileBookPresets = MOBILE_CAMERA_PRESETS.filter((p) => p.group === 'book');
  const mobileRoomPresets = MOBILE_CAMERA_PRESETS.filter((p) => p.group === 'room');

  return (
    <div
      ref={dockRef}
      className="fixed bottom-0 md:bottom-5 left-1/2 z-[25] -translate-x-1/2 flex flex-col items-center pointer-events-none px-3 md:px-0 max-w-full"
      style={{
        paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Official Spotify Track Embed Popover */}
      {!collapsed && showSpotifyButton && spotifyEmbedOpen && spotifyEmbedUrl && (
        <div
          role="region"
          aria-label="Официальный плеер Spotify"
          className="hud-popover-enter pointer-events-auto mb-2.5 rounded-2xl bg-[#16100d]/97 border border-[#5fd48c]/35 shadow-[0_20px_54px_rgba(4,2,1,0.78)] p-2"
          style={{ width: 'min(372px, 92vw)' }}
        >
          <iframe
            title="Официальный плеер Spotify"
            src={spotifyEmbedUrl}
            width="100%"
            height="80"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="rounded-xl border-0 block"
          />
        </div>
      )}

      {/* Popover 1: Spreads Table of Contents («Содержание») */}
      {!collapsed && activePopover === 'spreads' && (
        <div
          role="region"
          aria-label="Содержание книги"
          className="hud-popover-enter pointer-events-auto mb-2.5 rounded-2xl bg-[#17110e]/97 border border-[#d8b878]/24 shadow-[0_22px_56px_rgba(5,2,1,0.8),inset_0_1px_0_rgba(245,228,196,0.08)] p-3.5"
          style={{ width: 'min(360px, 92vw)' }}
        >
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[#e7d6b8]/10">
            <span className="font-editorial text-lg font-semibold text-[#f6eee0] leading-none">
              Содержание
            </span>
            <span className="text-[11px] text-[#9e8d7a] tabular-nums">
              {currentSpread} / {maxSpread}
            </span>
          </div>

          <div className="flex flex-col gap-1 max-h-[260px] overflow-y-auto no-scrollbar">
            {spreadMetas.map((meta, idx) => {
              const active = idx === currentSpread;
              return (
                <button
                  key={`${meta.shortLabel}-${idx}`}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    onSelectSpread(idx);
                    setActivePopover('none');
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                    active
                      ? 'bg-[#35261b] text-[#fbf1df] border border-[#d6b062]/40'
                      : 'text-[#d8cbb9] hover:bg-[#241a15] hover:text-[#f7efe2] border border-transparent'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{meta.title}</div>
                    {meta.subtitle && (
                      <div className="text-[11px] text-[#9d8c79] truncate mt-0.5">
                        {meta.subtitle}
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-[11px] tabular-nums shrink-0 ${
                      active ? 'text-[#e3be72] font-medium' : 'text-[#8c7b6a]'
                    }`}
                  >
                    {idx === 0 ? 'Обл.' : idx === maxSpread ? 'Кон.' : `${idx}/${maxSpread}`}
                  </span>
                </button>
              );
            })}
          </div>

          {showAddPage && (
            <div className="pt-2.5 mt-2 border-t border-[#e7d6b8]/10">
              <button
                type="button"
                onClick={() => {
                  setActivePopover('none');
                  onOpenAddModal();
                }}
                className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-xl bg-[#261c16] hover:bg-[#33251d] text-xs font-medium text-[#ede2d2] transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062]"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#95c623]" aria-hidden="true" />
                <span>Добавить страницу</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Popover 2: Camera Viewpoints («Ракурс камеры») */}
      {!collapsed && activePopover === 'camera' && (
        <div
          role="region"
          aria-label="Выбор ракурса камеры"
          className="hud-popover-enter pointer-events-auto mb-2.5 rounded-2xl bg-[#17110e]/97 border border-[#d8b878]/24 shadow-[0_22px_56px_rgba(5,2,1,0.8),inset_0_1px_0_rgba(245,228,196,0.08)] p-4 flex flex-col gap-3.5"
          style={{ width: 'min(368px, 92vw)' }}
        >
          {/* Desktop Camera Grid */}
          <div className="hidden md:flex flex-col gap-3.5">
            <div>
              <div className="text-[11px] font-medium text-[#a3927f] mb-2">Книга</div>
              <div role="group" aria-label="Ракурс камеры" className="grid grid-cols-3 gap-1.5">
                {desktopBookPresets.map((opt) => {
                  const active = cameraPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onCameraPreset(opt.id);
                        setActivePopover('none');
                      }}
                      className={`h-9 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        active
                          ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                          : 'bg-[#221914] text-[#cfc0ae] hover:bg-[#2c211a] hover:text-[#f7efe2] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

            <div>
              <div className="text-[11px] font-medium text-[#a3927f] mb-2">Комната и окно</div>
              <div className="grid grid-cols-3 gap-1.5">
                {desktopRoomPresets.map((opt) => {
                  const active = cameraPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onCameraPreset(opt.id);
                        setActivePopover('none');
                      }}
                      className={`h-9 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        active
                          ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                          : 'bg-[#221914] text-[#cfc0ae] hover:bg-[#2c211a] hover:text-[#f7efe2] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mobile Camera Grid */}
          <div className="flex md:hidden flex-col gap-3.5">
            <div>
              <div className="text-[11px] font-medium text-[#a3927f] mb-2">Чтение книги</div>
              <div role="group" aria-label="Ракурс камеры" className="grid grid-cols-3 gap-1.5">
                {mobileBookPresets.map((opt) => {
                  const active = cameraPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onCameraPreset(opt.id);
                        setActivePopover('none');
                      }}
                      className={`h-11 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        active
                          ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                          : 'bg-[#221914] text-[#cfc0ae] active:bg-[#2c211a] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

            <div>
              <div className="text-[11px] font-medium text-[#a3927f] mb-2">Комната и окно</div>
              <div className="grid grid-cols-3 gap-1.5">
                {mobileRoomPresets.map((opt) => {
                  const active = cameraPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onCameraPreset(opt.id);
                        setActivePopover('none');
                      }}
                      className={`h-11 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        active
                          ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                          : 'bg-[#221914] text-[#cfc0ae] active:bg-[#2c211a] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Popover 3: Room Lighting, Curtains & (on Mobile) Volume («Освещение и комната») */}
      {!collapsed && activePopover === 'atmosphere' && (
        <div
          role="region"
          aria-label="Настройки освещения, штор и звука"
          className="hud-popover-enter pointer-events-auto mb-2.5 rounded-2xl bg-[#17110e]/97 border border-[#d8b878]/24 shadow-[0_22px_56px_rgba(5,2,1,0.8),inset_0_1px_0_rgba(245,228,196,0.08)] p-4 flex flex-col gap-3.5"
          style={{ width: 'min(368px, 92vw)' }}
        >
          {/* Lighting */}
          <div>
            <div className="text-[11px] font-medium text-[#a3927f] mb-2">Освещение</div>
            <div role="group" aria-label="Освещение" className="grid grid-cols-3 gap-1.5">
              {LIGHTING_ORDER.map((mood) => {
                const active = lightingMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onLightingMood(mood)}
                    className={`inline-flex items-center justify-center gap-1.5 h-10 md:h-9 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                      active
                        ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                        : 'bg-[#221914] text-[#cfc0ae] hover:bg-[#2c211a] hover:text-[#f7efe2] border border-transparent'
                    }`}
                  >
                    {renderMoodIcon(
                      mood,
                      `w-3.5 h-3.5 ${active ? 'text-[#e3be72]' : 'text-[#9b8976]'}`,
                    )}
                    <span>{LIGHTING_LABELS[mood]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

          {/* Room Curtains Toggle */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#dfd3c3]">
              <CurtainIcon closed={curtainsClosed} className="w-4 h-4 text-[#d6b062]" />
              <span>Шторы на окнах</span>
            </div>
            <button
              type="button"
              onClick={onToggleCurtains}
              aria-pressed={curtainsClosed}
              aria-label={curtainsClosed ? 'Открыть шторы' : 'Закрыть шторы'}
              className={`h-9 px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                curtainsClosed
                  ? 'bg-[#562841] hover:bg-[#66304d] text-[#faf0f5] border border-[#d6b062]/45'
                  : 'bg-[#261c16] hover:bg-[#33251d] text-[#ede2d2] border border-[#e7d6b8]/10'
              }`}
            >
              {curtainsClosed ? 'Закрыты' : 'Открыты'}
            </button>
          </div>

          <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

          {/* Graphics Quality Selector */}
          <div>
            <p className="text-[11px] font-medium text-[#b5a490] tracking-wide mb-2">
              Качество графики
            </p>
            <div role="group" aria-label="Качество графики" className="grid grid-cols-3 gap-1.5">
              {GRAPHICS_QUALITY_ORDER.map((mode) => {
                const active = graphicsQuality === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onGraphicsQualityChange(mode)}
                    className={`inline-flex items-center justify-center h-9 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                      active
                        ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                        : 'bg-[#221914] text-[#cfc0ae] hover:bg-[#2c211a] hover:text-[#f7efe2] border border-transparent'
                    }`}
                  >
                    {GRAPHICS_QUALITY_LABELS[mode]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Volume Control & Quick Collapse */}
          <div className="flex md:hidden flex-col gap-3 pt-3 border-t border-[#e7d6b8]/10">
            <div role="group" aria-label="Громкость звука" className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleAudio}
                aria-pressed={effectiveVolumePercent > 0}
                aria-label={effectiveVolumePercent > 0 ? 'Выключить звук' : 'Включить звук'}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#241b16] active:bg-[#34261e] text-[#ede3d5] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062]"
              >
                {renderVolumeIcon('w-4 h-4')}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={effectiveVolumePercent}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                aria-label="Громкость звука"
                aria-valuetext={`${effectiveVolumePercent}%`}
                className="volume-slider volume-slider-mobile flex-1 min-w-0"
                style={{ '--vol': `${effectiveVolumePercent}%` } as React.CSSProperties}
              />
              <span className="w-9 text-right text-xs font-medium text-[#d6c8b6] tabular-nums shrink-0">
                {effectiveVolumePercent}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setActivePopover('none');
                onToggleCollapsed();
              }}
              aria-label="Скрыть панель управления"
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-[#221914] active:bg-[#2f231c] text-xs font-medium text-[#bcae9c] transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062]"
            >
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скрыть панель</span>
            </button>
          </div>
        </div>
      )}

      {/* Collapsed Zen Handle (shown ONLY when panel is hidden) */}
      {collapsed ? (
        <button
          key={`collapsed-${viewTransitionSeq}`}
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={false}
          aria-label="Показать панель управления"
          className="hud-dock-initial pointer-events-auto inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#16100d]/94 border border-[#d8b878]/22 text-xs font-medium text-[#dfd2c0] hover:text-[#fbf3e6] hover:border-[#d6b062]/48 shadow-[0_12px_32px_rgba(4,2,1,0.65)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062]"
        >
          <ChevronUp className="w-3.5 h-3.5 text-[#d6b062]" aria-hidden="true" />
          <span>Показать панель</span>
        </button>
      ) : (
        /* Main Floating Editorial Walnut-and-Brass Dock */
        <nav
          key={`dock-${viewTransitionSeq}`}
          aria-label="Управление 3D-книгой"
          className={`${
            viewTransitionSeq > 0 ? 'hud-dock-enter' : 'hud-dock-initial'
          } pointer-events-auto rounded-2xl bg-[#16100d]/96 border border-[#d8b878]/22 shadow-[0_18px_48px_rgba(5,2,1,0.74),inset_0_1px_0_rgba(245,228,196,0.08)] p-1.5 md:px-2 md:py-1.5`}
        >
          {/* Mobile Single-Row Compact Bar (< md, 54px total height — well under 15% cap) */}
          <div className="flex md:hidden items-center gap-1" style={{ width: 'min(374px, 94vw)' }}>
            <button
              type="button"
              onClick={onPrev}
              disabled={currentSpread <= 0}
              aria-label={isSinglePageMode ? 'Предыдущая страница' : 'Предыдущий разворот'}
              className="inline-flex items-center justify-center w-9 h-10 rounded-xl bg-[#241b16] active:bg-[#34261e] disabled:opacity-35 disabled:cursor-not-allowed text-[#f3ece2] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062]"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleTogglePopover('spreads')}
              aria-expanded={activePopover === 'spreads'}
              aria-label="Открыть содержание книги"
              className={`flex-1 min-w-0 h-10 px-2 rounded-xl flex flex-col items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                activePopover === 'spreads'
                  ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                  : 'bg-[#201813] active:bg-[#2c211a] text-[#f4ebe0] border border-transparent'
              }`}
            >
              <span className="font-editorial text-[14px] font-semibold truncate max-w-full leading-tight">
                {activeMeta?.shortLabel}
              </span>
              <span className="text-[10px] text-[#9e8d7a] tabular-nums leading-none mt-0.5">
                {mobileSideTag ? `${currentSpread}/${maxSpread} · ${mobileSideTag}` : `${currentSpread}/${maxSpread}`}
              </span>
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={currentSpread >= maxSpread}
              aria-label={isSinglePageMode ? 'Следующая страница' : 'Следующий разворот'}
              className="inline-flex items-center justify-center w-9 h-10 rounded-xl bg-[#d6b062] active:bg-[#e5c273] disabled:opacity-35 disabled:cursor-not-allowed text-[#18110d] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#f5eee4]"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="h-5 w-px bg-[#e7d6b8]/12 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={onTogglePageAlive}
              aria-pressed={pageAlive}
              aria-label={pageAlive ? 'Остановить оживление страницы' : 'Оживить страницу'}
              className={`inline-flex items-center justify-center w-9 h-10 rounded-xl transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                pageAlive
                  ? 'bg-[#1f3d2f] text-[#ecfdf3] border border-[#5fd48c]/50'
                  : 'bg-[#241b16] active:bg-[#34261e] text-[#ede3d5]'
              }`}
            >
              <SoundwaveIcon
                className={`w-4 h-4 ${
                  pageAlive
                    ? 'text-[#6ee7a0]'
                    : hasSpotifyOnSpread
                      ? 'text-[#5fd48c]'
                      : 'text-[#d6b062]'
                }`}
              />
            </button>

            {showSpotifyButton && (
              <button
                type="button"
                onClick={handleSpotifyClick}
                aria-pressed={spotifyEmbedOpen}
                aria-label={
                  spotifyEmbedOpen
                    ? 'Скрыть официальный плеер Spotify'
                    : 'Открыть официальный плеер Spotify'
                }
                className={`inline-flex items-center justify-center w-9 h-10 rounded-xl transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#5fd48c] ${
                  spotifyEmbedOpen
                    ? 'bg-[#1db954] text-[#09140d]'
                    : 'bg-[#241b16] active:bg-[#34261e] text-[#6ee7a0]'
                }`}
              >
                <SpotifyMarkIcon className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => handleTogglePopover('camera')}
              aria-expanded={activePopover === 'camera'}
              aria-label="Ракурс камеры"
              className={`inline-flex items-center justify-center w-9 h-10 rounded-xl transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                activePopover === 'camera'
                  ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                  : 'bg-[#241b16] active:bg-[#34261e] text-[#dfd3c3]'
              }`}
            >
              <Compass className="w-4 h-4 text-[#d6b062]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleTogglePopover('atmosphere')}
              aria-expanded={activePopover === 'atmosphere'}
              aria-label="Освещение и звук"
              className={`inline-flex items-center justify-center w-9 h-10 rounded-xl transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                activePopover === 'atmosphere'
                  ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                  : 'bg-[#241b16] active:bg-[#34261e] text-[#dfd3c3]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 text-[#d6b062]" aria-hidden="true" />
            </button>
          </div>

          {/* Desktop Refined Compact Editorial Console (>= md) */}
          <div className="hidden md:flex items-center gap-1.5">
            {/* Group 1: Book Navigation & Spread Picker */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onPrev}
                disabled={currentSpread <= 0}
                aria-label="Предыдущий разворот"
                title="Предыдущий разворот (←)"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#241b16] hover:bg-[#32251d] disabled:opacity-35 disabled:cursor-not-allowed text-[#f3ece2] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062]"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => handleTogglePopover('spreads')}
                aria-expanded={activePopover === 'spreads'}
                aria-label="Открыть содержание книги"
                title="Содержание книги и обложка"
                className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  activePopover === 'spreads'
                    ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                    : 'bg-[#1f1713] hover:bg-[#2a201a] text-[#f5ede0] border border-transparent'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-[#d6b062] shrink-0" aria-hidden="true" />
                <span className="font-editorial text-[16px] font-semibold tracking-[0.01em] leading-none">
                  {activeMeta?.shortLabel}
                </span>
                <span className="text-[11px] text-[#9f8e7b] tabular-nums">
                  {currentSpread}/{maxSpread}
                </span>
                <ChevronUp
                  className={`w-3.5 h-3.5 text-[#9f8e7b] transition-transform duration-150 ${
                    activePopover === 'spreads' ? 'rotate-180 text-[#d6b062]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={onNext}
                disabled={currentSpread >= maxSpread}
                aria-label="Следующий разворот"
                title="Следующий разворот (→)"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#d6b062] hover:bg-[#e3be72] disabled:opacity-35 disabled:cursor-not-allowed text-[#18110d] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#f5eee4]"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="h-5 w-px bg-[#e7d6b8]/12 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Group 2: Living Page & Spotify */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onTogglePageAlive}
                aria-pressed={pageAlive}
                aria-label={pageAlive ? 'Остановить оживление страницы' : 'Оживить страницу'}
                title="Оживить разворот (L)"
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  pageAlive
                    ? 'bg-[#1f3d2f] hover:bg-[#264b3a] text-[#ecfdf3] border border-[#5fd48c]/50'
                    : 'bg-[#241b16] hover:bg-[#32251d] text-[#ede3d5] border border-transparent'
                }`}
              >
                <SoundwaveIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    pageAlive
                      ? 'text-[#6ee7a0]'
                      : hasSpotifyOnSpread
                        ? 'text-[#5fd48c]'
                        : 'text-[#d6b062]'
                  }`}
                />
                <span>Оживить</span>
              </button>

              {showSpotifyButton && (
                <button
                  type="button"
                  onClick={handleSpotifyClick}
                  aria-pressed={spotifyEmbedOpen}
                  aria-label={
                    spotifyEmbedOpen
                      ? 'Скрыть официальный плеер Spotify'
                      : 'Открыть официальный плеер Spotify'
                  }
                  title="Официальный плеер Spotify"
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-xl transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#5fd48c] ${
                    spotifyEmbedOpen
                      ? 'bg-[#1db954] hover:bg-[#22cc5e] text-[#09140d]'
                      : 'bg-[#241b16] hover:bg-[#32251d] text-[#7ef2a8]'
                  }`}
                >
                  <SpotifyMarkIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="h-5 w-px bg-[#e7d6b8]/12 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Group 3: Structured Popover Triggers (Camera & Atmosphere) */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleTogglePopover('camera')}
                aria-expanded={activePopover === 'camera'}
                aria-label={`Ракурс камеры: ${cameraLabel}`}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  activePopover === 'camera'
                    ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                    : 'bg-[#241b16] hover:bg-[#32251d] text-[#e8dccb] border border-transparent'
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-[#d6b062] shrink-0" aria-hidden="true" />
                <span key={cameraPreset} className="hud-label-swap">
                  {cameraLabel}
                </span>
                <ChevronUp
                  className={`w-3.5 h-3.5 text-[#9f8e7b] transition-transform duration-150 ${
                    activePopover === 'camera' ? 'rotate-180 text-[#d6b062]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => handleTogglePopover('atmosphere')}
                aria-expanded={activePopover === 'atmosphere'}
                aria-label={`Атмосфера и комната: ${atmosphereLabel}`}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  activePopover === 'atmosphere'
                    ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/50'
                    : 'bg-[#241b16] hover:bg-[#32251d] text-[#e8dccb] border border-transparent'
                }`}
              >
                {renderMoodIcon('lamp' === lightingMood ? 'lamp' : lightingMood, 'w-3.5 h-3.5 text-[#d6b062] shrink-0')}
                <span>{atmosphereLabel}</span>
                <ChevronUp
                  className={`w-3.5 h-3.5 text-[#9f8e7b] transition-transform duration-150 ${
                    activePopover === 'atmosphere' ? 'rotate-180 text-[#d6b062]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="h-5 w-px bg-[#e7d6b8]/12 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Group 4: Master Volume & Zen Collapse */}
            <div className="flex items-center gap-1 shrink-0">
              <div
                role="group"
                aria-label="Звук и громкость"
                className="inline-flex items-center gap-1.5 h-9 pl-1.5 pr-2.5 rounded-xl bg-[#241b16] shrink-0"
              >
                <button
                  type="button"
                  onClick={onToggleAudio}
                  aria-pressed={effectiveVolumePercent > 0}
                  aria-label={effectiveVolumePercent > 0 ? 'Выключить звук' : 'Включить звук'}
                  className="inline-flex items-center justify-center w-6 h-6 rounded-lg hover:bg-[#34261e] text-[#dfd3c3] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062]"
                >
                  {renderVolumeIcon('w-3.5 h-3.5')}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={effectiveVolumePercent}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                  aria-label="Громкость звука"
                  aria-valuetext={`${effectiveVolumePercent}%`}
                  title={`Громкость: ${effectiveVolumePercent}%`}
                  className="volume-slider w-[72px]"
                  style={{ '--vol': `${effectiveVolumePercent}%` } as React.CSSProperties}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setActivePopover('none');
                  onToggleCollapsed();
                }}
                aria-expanded={true}
                aria-label="Скрыть панель управления"
                title="Скрыть панель (H)"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#1f1713] hover:bg-[#2c211a] text-[#a59482] hover:text-[#f5ede0] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062]"
              >
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </nav>
      )}
    </div>
  );
};
