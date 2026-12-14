import {
  Bell,
  DoorClosed,
  DoorOpen,
  Droplets,
  Feather,
  Heart,
  Moon,
  Music2,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wheat,
  Wind,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  BIRD_CAGE_STYLE_CATALOG,
  getWindowBirdMoodSummary,
  WINDOW_BIRD_CATALOG,
  type BirdCageStyleId,
  type WindowBirdCareAction,
  type WindowBirdCareState,
  type WindowBirdSpeciesId,
} from '../book/windowBirdMath';

interface WindowBirdHudProps {
  open: boolean;
  species: WindowBirdSpeciesId;
  cageStyle: BirdCageStyleId;
  birdSongEnabled: boolean;
  lullabyEnabled: boolean;
  cageCovered: boolean;
  doorOpen: boolean;
  careState: WindowBirdCareState;
  onSelectSpecies: (species: WindowBirdSpeciesId) => void;
  onSelectCageStyle: (style: BirdCageStyleId) => void;
  onToggleBirdSong: () => void;
  onToggleLullaby: () => void;
  onToggleCageCover: () => void;
  onToggleDoor: () => void;
  onRingBell: () => void;
  onPushSwing: () => void;
  onTriggerTreat: () => void;
  onTriggerBath: () => void;
  onCareAction: (action: WindowBirdCareAction) => void;
  onTriggerFlight: () => void;
  onFocusBird: () => void;
  onClose: () => void;
}

const SHORT_SPECIES_LABEL: Record<WindowBirdSpeciesId, string> = {
  robin: 'Зарянка',
  budgie: 'Попугай',
  cockatiel: 'Корелла',
};

const SHORT_CAGE_LABEL: Record<BirdCageStyleId, string> = {
  'brass-victorian': 'Латунь',
  'porcelain-conservatory': 'Фарфор',
  'walnut-pavilion': 'Орех',
};

export function WindowBirdHud({
  open,
  species,
  cageStyle,
  birdSongEnabled,
  lullabyEnabled,
  cageCovered,
  doorOpen,
  careState,
  onSelectSpecies,
  onSelectCageStyle,
  onToggleBirdSong,
  onToggleLullaby,
  onToggleCageCover,
  onToggleDoor,
  onRingBell,
  onPushSwing,
  onTriggerTreat,
  onTriggerBath,
  onCareAction,
  onTriggerFlight,
  onFocusBird,
  onClose,
}: WindowBirdHudProps) {
  if (!open) return null;

  const mood = getWindowBirdMoodSummary(careState, cageCovered, lullabyEnabled);
  const songStatusLabel = cageCovered
    ? 'Спит'
    : lullabyEnabled
      ? 'Стихло'
      : birdSongEnabled
        ? 'Вкл'
        : 'Выкл';

  const careButtons: Array<{
    action: WindowBirdCareAction;
    label: string;
    metric: number;
    icon: typeof Wheat;
    onClick: () => void;
  }> = [
    {
      action: 'feed',
      label: 'Покормить',
      metric: careState.satiety,
      icon: Wheat,
      onClick: () => onCareAction('feed'),
    },
    {
      action: 'pet',
      label: 'Погладить',
      metric: careState.affection,
      icon: Heart,
      onClick: () => onCareAction('pet'),
    },
    {
      action: 'groom',
      label: 'Купание',
      metric: careState.freshness,
      icon: Droplets,
      onClick: onTriggerBath,
    },
  ];

  const cageActionButtons = [
    {
      id: 'bell',
      label: 'Звонок',
      icon: Bell,
      onClick: onRingBell,
      active: false,
    },
    {
      id: 'door',
      label: doorOpen ? 'Дверца' : 'Закрыта',
      icon: doorOpen ? DoorOpen : DoorClosed,
      onClick: onToggleDoor,
      active: doorOpen && !cageCovered,
    },
    {
      id: 'swing',
      label: 'Качели',
      icon: Wind,
      onClick: onPushSwing,
      active: false,
    },
    {
      id: 'treat',
      label: 'Просо',
      icon: Sparkles,
      onClick: onTriggerTreat,
      active: false,
    },
  ];

  return (
    <aside
      role="region"
      aria-label="Птица у окна"
      data-testid="window-bird-hud"
      className="fixed inset-x-0 bottom-[4.85rem] sm:inset-x-auto sm:right-6 sm:bottom-[5.25rem] z-20 pointer-events-none flex justify-center sm:block px-3 sm:px-0"
    >
      <div className="hud-contextual-enter pointer-events-auto w-full max-w-[390px] sm:w-[312px] max-h-[calc(100vh-8.5rem)] overflow-y-auto rounded-2xl bg-[#16100d]/95 border border-[#d8b878]/28 shadow-[0_14px_40px_rgba(5,3,2,0.82)] text-[#f3eadc]">
        {/* Compact walnut-and-bronze header with live mood summary */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[#d8b878]/16">
          <div className="min-w-0">
            <h2 className="font-editorial text-[15px] sm:text-base font-semibold tracking-tight text-[#f7eedf] leading-tight">
              Птица у окна
            </h2>
            <p
              data-testid="window-bird-mood-label"
              className="text-[11px] text-[#cbb89e] leading-snug mt-0.5 truncate"
            >
              {mood.labelRu}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={cageCovered}
              onClick={onTriggerFlight}
              aria-label="Перелететь по клетке"
              title="Перелететь по клетке"
              data-testid="window-bird-fly"
              className={`w-10 h-10 sm:w-8 sm:h-8 rounded-xl border inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                cageCovered
                  ? 'bg-[#1a130f] border-[#d8b878]/10 text-[#6e6051] cursor-not-allowed opacity-60'
                  : 'bg-[#241a15] hover:bg-[#31231b] active:bg-[#3b2a20] border border-[#d8b878]/20 text-[#e3bf68] hover:text-[#fff6e8] cursor-pointer'
              }`}
            >
              <Feather className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onFocusBird}
              aria-label="Приблизить камеру к птице"
              title="Приблизить птицу"
              data-testid="window-bird-focus"
              className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl bg-[#241a15] hover:bg-[#31231b] active:bg-[#3b2a20] border border-[#d8b878]/20 text-[#e3bf68] hover:text-[#fff6e8] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062]"
            >
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть панель «Птица у окна»"
              data-testid="window-bird-close"
              className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl bg-[#241a15] hover:bg-[#31231b] active:bg-[#3b2a20] border border-[#d8b878]/20 text-[#dfd1bc] hover:text-[#fff6e8] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-2.5 flex flex-col gap-2">
          {/* Care & Interactive Cage Actions */}
          <div className="rounded-xl bg-[#1c1410] border border-[#d8b878]/16 p-2 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[10.5px] font-medium text-[#d7c6ae] tracking-wide">
                Уход и клетка
              </span>
              <span className="text-[10.5px] text-[#e3bf68] tabular-nums">
                {mood.overallScore}%
              </span>
            </div>
            <div
              className="h-1.5 w-full rounded-full bg-[#2c2019] overflow-hidden"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#b5823b] via-[#d9ad59] to-[#ebd08a] transition-all duration-300"
                style={{ width: `${mood.overallScore}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              {careButtons.map(({ action, label, metric, icon: Icon, onClick }) => (
                <button
                  key={action}
                  type="button"
                  disabled={cageCovered}
                  data-testid={`window-bird-care-${action}`}
                  onClick={onClick}
                  className={`min-h-[40px] px-1.5 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                    cageCovered
                      ? 'bg-[#19120e] border-[#d8b878]/10 text-[#7d6f5f] cursor-not-allowed opacity-60'
                      : 'bg-[#261b14] border-[#d8b878]/26 text-[#f5ead8] hover:bg-[#33241a] hover:border-[#d6b062]/65 active:bg-[#3d2b1e] cursor-pointer'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      cageCovered ? 'text-[#7d6f5f]' : 'text-[#e3bf68]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-medium leading-tight text-center">{label}</span>
                  <span className="text-[9px] text-[#aa9982] tabular-nums leading-none">
                    {metric}%
                  </span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1 pt-0.5">
              {cageActionButtons.map(({ id, label, icon: Icon, onClick, active }) => (
                <button
                  key={id}
                  type="button"
                  disabled={cageCovered}
                  data-testid={`window-bird-action-${id}`}
                  onClick={onClick}
                  className={`min-h-[36px] px-1 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                    cageCovered
                      ? 'bg-[#19120e] border-[#d8b878]/10 text-[#7d6f5f] cursor-not-allowed opacity-60'
                      : active
                        ? 'bg-[#312318] border-[#d6b062]/65 text-[#fff4de] hover:bg-[#3b2a1d] cursor-pointer'
                        : 'bg-[#221812] border-[#d8b878]/20 text-[#e8dac4] hover:bg-[#2f2118] hover:border-[#d6b062]/55 cursor-pointer'
                  }`}
                >
                  <Icon
                    className={`w-3 h-3 shrink-0 ${
                      cageCovered ? 'text-[#7d6f5f]' : 'text-[#deb964]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-[9.5px] font-medium leading-none text-center truncate max-w-full">
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Species selector (3 compact cards) */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-[#ab9983] px-0.5">
              Птичка
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {WINDOW_BIRD_CATALOG.map((bird) => {
                const active = bird.id === species;
                return (
                  <button
                    key={bird.id}
                    type="button"
                    aria-pressed={active}
                    title={`${bird.nameRu} — ${bird.subtitleRu}`}
                    data-testid={`window-bird-option-${bird.id}`}
                    onClick={() => onSelectSpecies(bird.id)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                      active
                        ? 'bg-[#32241a] border-[#d6b062]/75 text-[#fff6e6] shadow-[inset_0_1px_0_rgba(240,210,136,0.22)]'
                        : 'bg-[#1f1712] border-[#d8b878]/14 text-[#d8c9b4] hover:bg-[#291f18] hover:border-[#d8b878]/32'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-[#f5e7cf]/30 shadow-inner"
                      style={{
                        background: `linear-gradient(135deg, ${bird.swatchPrimary} 52%, ${bird.swatchAccent} 52%)`,
                      }}
                    />
                    <span className="text-[10.5px] font-medium leading-none truncate max-w-full">
                      {SHORT_SPECIES_LABEL[bird.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cage architectural style selector (3 variants) */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-[#ab9983] px-0.5">
              Вариант клетки
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {BIRD_CAGE_STYLE_CATALOG.map((style) => {
                const active = style.id === cageStyle;
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={active}
                    title={`${style.nameRu} — ${style.subtitleRu}`}
                    data-testid={`window-bird-cage-${style.id}`}
                    onClick={() => onSelectCageStyle(style.id)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                      active
                        ? 'bg-[#32241a] border-[#d6b062]/75 text-[#fff6e6] shadow-[inset_0_1px_0_rgba(240,210,136,0.22)]'
                        : 'bg-[#1f1712] border-[#d8b878]/14 text-[#d8c9b4] hover:bg-[#291f18] hover:border-[#d8b878]/32'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-[#f5e7cf]/30 shadow-inner"
                      style={{
                        background: `linear-gradient(135deg, ${style.swatchPrimary} 52%, ${style.swatchAccent} 52%)`,
                      }}
                    />
                    <span className="text-[10.5px] font-medium leading-none truncate max-w-full">
                      {SHORT_CAGE_LABEL[style.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Evening Lullaby, Night Cover & Winter Garden Song toggles */}
          <div className="pt-1.5 border-t border-[#d8b878]/14 flex flex-col gap-1.5">
            <button
              type="button"
              aria-pressed={lullabyEnabled}
              data-testid="window-bird-lullaby-toggle"
              onClick={onToggleLullaby}
              className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                lullabyEnabled
                  ? 'bg-[#251f33] border-[#b7a5e8]/65 text-[#f7f2ff] hover:bg-[#2f2740]'
                  : 'bg-[#1e1714] border-[#d8b878]/20 text-[#e4d7c3] hover:bg-[#2a201b]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Music2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    lullabyEnabled ? 'text-[#c9b7ff]' : 'text-[#bfa26f]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">Вечерняя колыбельная</span>
              </span>
              <span
                className={`text-[10.5px] shrink-0 ${
                  lullabyEnabled ? 'text-[#d8caff]' : 'text-[#9d8d79]'
                }`}
              >
                {lullabyEnabled ? 'Ночь в саду' : 'Выкл'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={cageCovered}
                data-testid="window-bird-cover-toggle"
                onClick={onToggleCageCover}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-1.5 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  cageCovered
                    ? 'bg-[#2c1e27] border-[#d6b062]/65 text-[#fff4e4] hover:bg-[#372530]'
                    : 'bg-[#221914] border-[#d8b878]/22 text-[#e8dcc8] hover:bg-[#2c211a]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {cageCovered ? (
                    <Sun className="w-3.5 h-3.5 text-[#e6c373] shrink-0" aria-hidden="true" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-[#cfa862] shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{cageCovered ? 'Открыть' : 'Накрыть'}</span>
                </span>
              </button>

              <button
                type="button"
                aria-pressed={birdSongEnabled && !cageCovered && !lullabyEnabled}
                data-testid="window-bird-audio-toggle"
                onClick={onToggleBirdSong}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-1.5 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  birdSongEnabled && !cageCovered && !lullabyEnabled
                    ? 'bg-[#261c15] border-[#d8b878]/35 text-[#f4e8d4] hover:bg-[#30231a]'
                    : 'bg-[#1a130f] border-[#d8b878]/14 text-[#9d8d79] hover:bg-[#231a14]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {birdSongEnabled && !cageCovered && !lullabyEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#e3bf68] shrink-0" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[#8a7a68] shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">Пение</span>
                </span>
                <span
                  className={`text-[9.5px] shrink-0 ${
                    birdSongEnabled && !cageCovered && !lullabyEnabled
                      ? 'text-[#e3cca1]'
                      : 'text-[#847463]'
                  }`}
                >
                  {songStatusLabel}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
