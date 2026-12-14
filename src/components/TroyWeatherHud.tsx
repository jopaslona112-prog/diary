import React from 'react';
import { CloudRain, Snowflake, Sun } from 'lucide-react';
import type { WeatherOverlayMode } from '../book/BookScene';
import { WEATHER_LABELS } from './dockState';

interface TroyWeatherHudProps {
  weatherMode: WeatherOverlayMode;
  onWeatherMode: (mode: WeatherOverlayMode) => void;
}

const TROY_WEATHER_ORDER: readonly WeatherOverlayMode[] = ['none', 'snow', 'rain'];

export const TroyWeatherHud: React.FC<TroyWeatherHudProps> = ({
  weatherMode,
  onWeatherMode,
}) => {
  return (
    <section
      role="region"
      aria-label="Погода в Трое"
      data-testid="troy-weather-hud"
      className="fixed inset-x-0 bottom-[4.75rem] md:bottom-[5.15rem] z-20 pointer-events-none flex justify-center px-3"
    >
      <div
        className="hud-contextual-enter pointer-events-auto rounded-2xl bg-[#16100d]/95 border border-[#d8b878]/32 shadow-[0_14px_38px_rgba(5,3,2,0.78),inset_0_1px_0_rgba(245,228,196,0.08)] px-2.5 py-1.5 md:px-3 md:py-1.5 flex items-center gap-2 md:gap-2.5"
        style={{ width: 'min(374px, 94vw)' }}
      >
        <span className="text-[11px] font-medium text-[#b8a590] whitespace-nowrap shrink-0 pl-0.5">
          Погода в Трое
        </span>

        <div
          role="group"
          aria-label="Погода в диораме Трои"
          className="flex-1 grid grid-cols-3 gap-1"
        >
          {TROY_WEATHER_ORDER.map((mode) => {
            const active = weatherMode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => onWeatherMode(mode)}
                className={`inline-flex items-center justify-center gap-1.5 h-10 md:h-8 px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  active
                    ? mode === 'none'
                      ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/55'
                      : 'bg-[#25364a] text-[#edf6ff] border border-[#8fbce8]/50'
                    : 'bg-[#221914] text-[#cfc0ae] hover:bg-[#2c211a] hover:text-[#f7efe2] active:bg-[#32251d] border border-transparent'
                }`}
              >
                {mode === 'none' && (
                  <Sun
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#e3be72]' : 'text-[#9b8976]'}`}
                    aria-hidden="true"
                  />
                )}
                {mode === 'snow' && (
                  <Snowflake className="w-3.5 h-3.5 shrink-0 text-[#a9d0ff]" aria-hidden="true" />
                )}
                {mode === 'rain' && (
                  <CloudRain className="w-3.5 h-3.5 shrink-0 text-[#9bc4f5]" aria-hidden="true" />
                )}
                <span>{WEATHER_LABELS[mode]}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
