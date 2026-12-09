import { Droplets, Feather, Heart, Moon, Sun, Volume2, VolumeX, Wheat, X, ZoomIn } from 'lucide-react';
import {
  getWindowBirdMoodSummary,
  WINDOW_BIRD_CATALOG,
  type WindowBirdCareAction,
  type WindowBirdCareState,
  type WindowBirdSpeciesId,
} from '../book/windowBirdMath';

interface WindowBirdHudProps {
  open: boolean;
  species: WindowBirdSpeciesId;
  birdSongEnabled: boolean;
  cageCovered: boolean;
  careState: WindowBirdCareState;
  onSelectSpecies: (species: WindowBirdSpeciesId) => void;
  onToggleBirdSong: () => void;
  onToggleCageCover: () => void;
  onCareAction: (action: WindowBirdCareAction) => void;
  onTriggerFlight: () => void;
  onFocusBird: () => void;
  onClose: () => void;
}

export function WindowBirdHud({
  open,
  species,
  birdSongEnabled,
  cageCovered,
  careState,
  onSelectSpecies,
  onToggleBirdSong,
  onToggleCageCover,
  onCareAction,
  onTriggerFlight,
  onFocusBird,
  onClose,
}: WindowBirdHudProps) {
  if (!open) return null;

  const mood = getWindowBirdMoodSummary(careState, cageCovered);
  const songStatusLabel = cageCovered
    ? 'Спит'
    : birdSongEnabled
      ? 'Вкл'
      : 'Выкл';

  const careButtons: Array<{
    action: WindowBirdCareAction;
    label: string;
    metric: number;
    icon: typeof Wheat;
  }> = [
    { action: 'feed', label: 'Покормить', metric: careState.satiety, icon: Wheat },
    { action: 'pet', label: 'Погладить', metric: careState.affection, icon: Heart },
    { action: 'groom', label: 'Вода', metric: careState.freshness, icon: Droplets },
  ];

  return (
    <aside
      role="region"
      aria-label="Птица у окна"
      data-testid="window-bird-hud"
      className="fixed inset-x-0 bottom-[4.85rem] sm:inset-x-auto sm:right-6 sm:bottom-[5.25rem] z-20 pointer-events-none flex justify-center sm:block px-3 sm:px-0"
    >
      <div className="pointer-events-auto w-full max-w-[390px] sm:w-[292px] rounded-2xl bg-[#16100d]/95 border border-[#d8b878]/28 shadow-[0_14px_40px_rgba(5,3,2,0.82)] text-[#f3eadc] overflow-hidden">
        {/* Compact walnut-and-bronze header with live mood summary */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#d8b878]/16">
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
              className={`w-11 h-11 sm:w-8 sm:h-8 rounded-xl border inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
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
              className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl bg-[#241a15] hover:bg-[#31231b] active:bg-[#3b2a20] border border-[#d8b878]/20 text-[#e3bf68] hover:text-[#fff6e8] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062]"
            >
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть панель «Птица у окна»"
              data-testid="window-bird-close"
              className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl bg-[#241a15] hover:bg-[#31231b] active:bg-[#3b2a20] border border-[#d8b878]/20 text-[#dfd1bc] hover:text-[#fff6e8] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-2.5 flex flex-col gap-2">
          {/* Cozy care section: Feed / Pet / Fresh Water */}
          <div className="rounded-xl bg-[#1c1410] border border-[#d8b878]/16 p-2 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[10.5px] font-medium text-[#d7c6ae] tracking-wide">
                Уход за птичкой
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
              {careButtons.map(({ action, label, metric, icon: Icon }) => (
                <button
                  key={action}
                  type="button"
                  disabled={cageCovered}
                  data-testid={`window-bird-care-${action}`}
                  onClick={() => onCareAction(action)}
                  className={`min-h-[44px] px-1.5 py-1.5 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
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
                  <span className="text-[10.5px] font-medium leading-tight text-center">
                    {label}
                  </span>
                  <span className="text-[9.5px] text-[#aa9982] tabular-nums leading-none">
                    {metric}%
                  </span>
                </button>
              ))}
            </div>

            {cageCovered ? (
              <p className="text-[10px] text-[#aa9982] leading-snug px-0.5 pt-0.5">
                Нажмите на верхнее колечко клетки или снимите покрывало
              </p>
            ) : (
              <p className="text-[10px] text-[#aa9982] leading-snug px-0.5 pt-0.5">
                Птичку можно гладить прямо курсором или пальцем
              </p>
            )}
          </div>

          {/* Three species selector buttons */}
          <div className="flex flex-col gap-1.5">
            {WINDOW_BIRD_CATALOG.map((bird) => {
              const active = bird.id === species;
              return (
                <button
                  key={bird.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`window-bird-option-${bird.id}`}
                  onClick={() => onSelectSpecies(bird.id)}
                  className={`min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                    active
                      ? 'bg-[#32241a] border-[#d6b062]/75 text-[#fff6e6] shadow-[inset_0_1px_0_rgba(240,210,136,0.22)]'
                      : 'bg-[#1f1712] border-[#d8b878]/14 text-[#d8c9b4] hover:bg-[#291f18] hover:border-[#d8b878]/32'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-full shrink-0 border border-[#f5e7cf]/30 shadow-inner"
                      style={{
                        background: `linear-gradient(135deg, ${bird.swatchPrimary} 52%, ${bird.swatchAccent} 52%)`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium leading-tight truncate">
                        {bird.nameRu}
                      </div>
                      <div
                        className={`text-[10.5px] leading-tight mt-0.5 truncate ${
                          active ? 'text-[#e3cca1]' : 'text-[#9e8e7a]'
                        }`}
                      >
                        {bird.subtitleRu}
                      </div>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                      active ? 'bg-[#e3bf68]' : 'bg-[#4b3a2e]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Cover / sleep toggle & synchronized winter garden birdsong toggle */}
          <div className="pt-1.5 border-t border-[#d8b878]/14 flex flex-col gap-1.5">
            <button
              type="button"
              aria-pressed={cageCovered}
              data-testid="window-bird-cover-toggle"
              onClick={onToggleCageCover}
              className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                cageCovered
                  ? 'bg-[#2c1e27] border-[#d6b062]/65 text-[#fff4e4] hover:bg-[#372530]'
                  : 'bg-[#221914] border-[#d8b878]/24 text-[#e8dcc8] hover:bg-[#2c211a]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                {cageCovered ? (
                  <Sun className="w-3.5 h-3.5 text-[#e6c373] shrink-0" aria-hidden="true" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[#cfa862] shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">
                  {cageCovered ? 'Снять покрывало' : 'Накрыть клетку'}
                </span>
              </span>
              <span
                className={`text-[10.5px] shrink-0 ${
                  cageCovered ? 'text-[#e6c88e]' : 'text-[#a89884]'
                }`}
              >
                {cageCovered ? 'Спит' : 'Сон'}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={birdSongEnabled && !cageCovered}
              data-testid="window-bird-audio-toggle"
              onClick={onToggleBirdSong}
              className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                birdSongEnabled && !cageCovered
                  ? 'bg-[#261c15] border-[#d8b878]/35 text-[#f4e8d4] hover:bg-[#30231a]'
                  : 'bg-[#1a130f] border-[#d8b878]/14 text-[#9d8d79] hover:bg-[#231a14]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                {birdSongEnabled && !cageCovered ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#e3bf68] shrink-0" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-[#8a7a68] shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">Пение в зимнем саду</span>
              </span>
              <span
                className={`text-[10.5px] shrink-0 ${
                  birdSongEnabled && !cageCovered ? 'text-[#e3cca1]' : 'text-[#847463]'
                }`}
              >
                {songStatusLabel}
              </span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
