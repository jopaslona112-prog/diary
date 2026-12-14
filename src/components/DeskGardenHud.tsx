import { useEffect, useState } from 'react';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import {
  DESK_GARDEN_SLOTS,
  PLANT_SPECIES_CATALOG,
  POT_GLAZE_CATALOG,
  getPlantSpec,
  type DeskGardenState,
  type GardenSlotIndex,
  type PlantSpeciesId,
  type PotGlazeId,
} from '../book/deskGardenMath';
import {
  getMobileGardenTabLabels,
  resolveMobileGardenSlotTap,
  type GardenEditorTab,
} from './gardenHudState';

interface DeskGardenHudProps {
  open: boolean;
  state: DeskGardenState;
  selectedSlot: GardenSlotIndex;
  potClickSeq?: number;
  onSelectSlot: (slot: GardenSlotIndex) => void;
  onPlantChange: (slot: GardenSlotIndex, plant: PlantSpeciesId) => void;
  onGlazeChange: (slot: GardenSlotIndex, glaze: PotGlazeId) => void;
  onToggleStickBug: () => void;
  onOpen: () => void;
  onClose: () => void;
}

const FLOWER_OPTIONS = PLANT_SPECIES_CATALOG.filter(
  (item) => item.category === 'flower' || item.category === 'empty',
);
const BONSAI_OPTIONS = PLANT_SPECIES_CATALOG.filter((item) => item.category === 'bonsai');

export function DeskGardenHud({
  open,
  state,
  selectedSlot,
  potClickSeq = 0,
  onSelectSlot,
  onPlantChange,
  onGlazeChange,
  onToggleStickBug,
  onOpen,
  onClose,
}: DeskGardenHudProps) {
  const [activeTab, setActiveTab] = useState<GardenEditorTab>('plant');
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);

  // If the user explicitly taps a pot directly in the 3D scene on mobile, expand the sheet for that pot
  useEffect(() => {
    if (potClickSeq > 0) {
      setMobileSheetOpen(true);
    }
  }, [potClickSeq]);

  const activeSlotConfig = DESK_GARDEN_SLOTS[selectedSlot];
  const isBonsaiSlot = activeSlotConfig.isCenterBonsai;
  const activeSlotState = state.slots[selectedSlot];
  const tabLabels = getMobileGardenTabLabels(isBonsaiSlot);

  const handleMobileSlotTap = (slotIdx: GardenSlotIndex) => {
    const result = resolveMobileGardenSlotTap(selectedSlot, slotIdx, mobileSheetOpen);
    onSelectSlot(result.nextSlot);
    setMobileSheetOpen(result.nextSheetOpen);
  };

  if (!open) {
    return (
      <div className="fixed inset-x-0 bottom-[5.15rem] z-20 pointer-events-none flex justify-center px-4">
        <button
          type="button"
          onClick={onOpen}
          className="hud-contextual-enter pointer-events-auto h-11 md:h-9 px-4 rounded-xl bg-[#16100d]/95 border border-[#d8b878]/55 text-[#f7eedf] hover:bg-[#2a2018] active:bg-[#32251d] text-xs font-medium tracking-wide shadow-[0_10px_28px_rgba(6,4,3,0.68)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062]"
        >
          Посадить цветы и бонсай
        </button>
      </div>
    );
  }

  return (
    <>
      {/* =================================================================== */}
      {/* MOBILE (< md): Unobtrusive Single-Row Bar + Low-Profile Bottom Sheet */}
      {/* =================================================================== */}
      <div
        className="md:hidden fixed inset-x-0 bottom-[4.75rem] z-20 pointer-events-none flex flex-col items-center px-3"
        data-garden-mobile-sheet={mobileSheetOpen ? 'open' : 'closed'}
      >
        {/* Expandable Sleek Low-Profile Mobile Customization Sheet (keeps all 3 pots visible above) */}
        {mobileSheetOpen && (
          <section
            aria-label={`Настройка: ${activeSlotConfig.shortLabel}`}
            className="hud-popover-enter pointer-events-auto mb-2 rounded-2xl bg-[#16100d]/96 border border-[#d8b878]/32 shadow-[0_20px_52px_rgba(4,2,1,0.84),inset_0_1px_0_rgba(245,228,196,0.08)] overflow-hidden text-[#f4ede2]"
            style={{ width: 'min(374px, 94vw)' }}
          >
            {/* Compact 1-Row Sheet Header: Segmented Plant/Vessel Switch + Collapse (all >=44px touch targets) */}
            <div className="p-1.5 bg-[#1c1511] border-b border-[#e7d6b8]/12 flex items-center gap-1.5">
              <div
                className="flex-1 grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[#140e0b]"
                role="tablist"
                aria-label="Раздел настройки горшка"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'plant'}
                  onClick={() => setActiveTab('plant')}
                  className={`h-11 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                    activeTab === 'plant'
                      ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                      : 'text-[#bfb09d] active:bg-[#241b15] border border-transparent'
                  }`}
                >
                  {tabLabels.plantTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'glaze'}
                  onClick={() => setActiveTab('glaze')}
                  className={`h-11 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                    activeTab === 'glaze'
                      ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                      : 'text-[#bfb09d] active:bg-[#241b15] border border-transparent'
                  }`}
                >
                  {tabLabels.glazeTab}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Свернуть настройки цветов"
                className="w-11 h-11 rounded-xl bg-[#221914] text-[#cbb9a3] active:bg-[#2e221b] inline-flex items-center justify-center shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#d6b062]"
              >
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Compact Option Body: Keeps 3D Bonsai, Stick Bug & Side Flower Pots visible above */}
            <div className="p-2.5">
              {/* Side Flower Pot: 2-Row Horizontal Swipeable Rail (44px targets, zero truncated Russian names) */}
              {activeTab === 'plant' && !isBonsaiSlot && (
                <div className="grid grid-rows-2 grid-flow-col auto-cols-[132px] gap-1.5 overflow-x-auto pb-0.5">
                  {FLOWER_OPTIONS.map((spec) => {
                    const isSelected = activeSlotState.plant === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onPlantChange(selectedSlot, spec.id)}
                        className={`h-11 px-3 rounded-xl border text-[13px] flex items-center gap-2 min-w-0 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                          isSelected
                            ? 'bg-[#35261b] border-[#d8b878]/75 text-[#fff6e8] font-medium'
                            : 'bg-[#211914] border-[#d8b878]/14 text-[#dfd2c1] active:bg-[#2c211a]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                          style={{ backgroundColor: spec.accentHex }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{spec.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Center Bonsai: Crisp 4-Column Row + Dedicated Tactile Stick Bug Switch */}
              {activeTab === 'plant' && isBonsaiSlot && (
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {BONSAI_OPTIONS.map((spec) => {
                      const isSelected = activeSlotState.plant === spec.id;
                      return (
                        <button
                          key={spec.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => onPlantChange(selectedSlot, spec.id)}
                          className={`h-11 px-2 rounded-xl border text-xs flex items-center justify-center gap-1.5 min-w-0 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                            isSelected
                              ? 'bg-[#35261b] border-[#d8b878]/75 text-[#fff6e8] font-medium'
                              : 'bg-[#211914] border-[#d8b878]/14 text-[#dfd2c1] active:bg-[#2c211a]'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                            style={{ backgroundColor: spec.accentHex }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{spec.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.stickBugEnabled}
                    onClick={onToggleStickBug}
                    className={`w-full h-11 px-3 rounded-xl border flex items-center justify-between gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                      state.stickBugEnabled
                        ? 'bg-[#282018] border-[#d8b878]/45 text-[#fbf0db]'
                        : 'bg-[#1d1612] border-[#d8b878]/14 text-[#cbbba6]'
                    }`}
                  >
                    <span className="text-xs font-medium truncate">
                      Палочник на бонсае
                    </span>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-medium text-[#d8c4a6]">
                        {state.stickBugEnabled ? 'Вкл' : 'Выкл'}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                          state.stickBugEnabled
                            ? 'bg-[#d6b062] justify-end'
                            : 'bg-[#3b2f26] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-[#16100d] shadow-sm block" />
                      </span>
                    </div>
                  </button>
                </div>
              )}

              {/* Glaze Picker: 5-Column Tactile Ceramic Swatch Gallery */}
              {activeTab === 'glaze' && (
                <div className="grid grid-cols-5 gap-1.5">
                  {POT_GLAZE_CATALOG.map((glaze) => {
                    const isSelected = activeSlotState.glaze === glaze.id;
                    return (
                      <button
                        key={glaze.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onGlazeChange(selectedSlot, glaze.id)}
                        className={`min-h-[62px] px-1 py-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                          isSelected
                            ? 'bg-[#35261b] border-[#d8b878]/75 text-[#fff6e8]'
                            : 'bg-[#211914] border-[#d8b878]/14 text-[#cbbba6] active:bg-[#2c211a]'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-full shrink-0 transition-transform ${
                            isSelected
                              ? 'ring-2 ring-[#f5e7c8] scale-105'
                              : 'ring-1 ring-white/25'
                          }`}
                          style={{ backgroundColor: glaze.hex }}
                          aria-hidden="true"
                        />
                        <span className="text-[10px] font-medium leading-none truncate max-w-full">
                          {glaze.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Compact Single-Row Mobile Pot Anchor Bar (leaves >78% viewport open when sheet is closed) */}
        <nav
          aria-label="Уголок растений на столе"
          className="hud-contextual-enter pointer-events-auto rounded-2xl bg-[#16100d]/96 border border-[#d8b878]/30 shadow-[0_14px_38px_rgba(5,3,2,0.78),inset_0_1px_0_rgba(245,228,196,0.08)] p-1.5 text-[#f4ede2]"
          style={{ width: 'min(374px, 94vw)' }}
        >
          <div className="flex items-center gap-1.5">
            <div
              role="tablist"
              aria-label="Выбор горшка"
              className="grid grid-cols-3 gap-1 flex-1 min-w-0"
            >
              {DESK_GARDEN_SLOTS.map((slot) => {
                const isSelected = selectedSlot === slot.index;
                const currentPlant = getPlantSpec(state.slots[slot.index].plant);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleMobileSlotTap(slot.index)}
                    className={`h-11 px-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-center min-w-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                      isSelected && mobileSheetOpen
                        ? 'bg-[#d6b062] border-[#e7ca88] text-[#17110d]'
                        : isSelected
                          ? 'bg-[#312319] border-[#d8b878]/65 text-[#fff6e8]'
                          : 'bg-[#201813] border-transparent text-[#d3c4b1] active:bg-[#2b2019]'
                    }`}
                  >
                    <span className="text-[11px] font-semibold leading-tight truncate">
                      {slot.shortLabel}
                    </span>
                    <span
                      className={`text-[10px] leading-tight truncate flex items-center gap-1 mt-0.5 ${
                        isSelected && mobileSheetOpen ? 'text-[#2b1f14]' : 'text-[#b7a38a]'
                      }`}
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full shrink-0 border border-black/20"
                        style={{ backgroundColor: currentPlant.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{currentPlant.shortLabel}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setMobileSheetOpen((prev) => !prev)}
              aria-expanded={mobileSheetOpen}
              aria-label={mobileSheetOpen ? 'Свернуть настройки цветов' : 'Настроить цветы и бонсай'}
              className={`w-11 h-11 shrink-0 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                mobileSheetOpen
                  ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/50'
                  : 'bg-[#221914] text-[#d6b062] active:bg-[#2c211a] border border-transparent'
              }`}
            >
              {mobileSheetOpen ? (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              ) : (
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </nav>
      </div>

      {/* =================================================================== */}
      {/* DESKTOP (>= md): Sleek Walnut-and-Brass Botanical Studio Tray       */}
      {/* =================================================================== */}
      <section
        aria-label="Уголок растений на столе"
        className="hidden md:flex fixed inset-x-0 bottom-[4.95rem] z-20 pointer-events-none justify-center px-3"
      >
        <div className="hud-contextual-enter pointer-events-auto w-full max-w-[568px] rounded-2xl bg-[#16100d]/95 border border-[#d8b878]/35 shadow-[0_14px_38px_rgba(5,3,2,0.78)] p-3 text-[#f4ede2]">
          {/* Header row: 3 Pot Selector Tabs ordered strictly left-to-right + Close Button */}
          <div className="flex items-center gap-1.5">
            <div
              role="tablist"
              aria-label="Выбор горшка"
              className="grid grid-cols-3 gap-1.5 flex-1 min-w-0"
            >
              {DESK_GARDEN_SLOTS.map((slot) => {
                const isSelected = selectedSlot === slot.index;
                const currentPlant = getPlantSpec(state.slots[slot.index].plant);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onSelectSlot(slot.index)}
                    className={`h-9 px-2.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-center min-w-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                      isSelected
                        ? 'bg-[#2c2119] border-[#d8b878]/70 text-[#fff6e8]'
                        : 'bg-[#1c1511] border-[#d8b878]/15 text-[#c7b7a3] hover:bg-[#241b15] hover:text-[#f1e6d7]'
                    }`}
                  >
                    <span className="text-[11px] font-medium leading-tight truncate">
                      {slot.shortLabel}
                    </span>
                    <span className="text-[10px] leading-tight text-[#b9a58c] truncate flex items-center gap-1">
                      <span
                        className="inline-block w-2 h-2 rounded-full shrink-0 border border-white/25"
                        style={{ backgroundColor: currentPlant.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{currentPlant.shortLabel}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Скрыть панель растений"
              className="h-9 w-9 shrink-0 rounded-xl bg-[#1c1511] border border-[#d8b878]/20 text-[#cbb9a3] hover:text-[#fff5e6] hover:bg-[#2a2018] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Contextual Switcher: Цветы/Бонсай | Горшок/Плошка + Direct Stick Bug Toggle */}
          <div className="mt-2 flex items-center gap-1.5 border-b border-[#d8b878]/15 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('plant')}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                activeTab === 'plant'
                  ? 'bg-[#d8b878]/20 text-[#f9e7be] border border-[#d8b878]/45'
                  : 'text-[#bfb09b] hover:text-[#f4ede2] hover:bg-[#231a14] border border-transparent'
              }`}
            >
              {tabLabels.plantTab}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('glaze')}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                activeTab === 'glaze'
                  ? 'bg-[#d8b878]/20 text-[#f9e7be] border border-[#d8b878]/45'
                  : 'text-[#bfb09b] hover:text-[#f4ede2] hover:bg-[#231a14] border border-transparent'
              }`}
            >
              {tabLabels.glazeTab}
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={state.stickBugEnabled}
              onClick={onToggleStickBug}
              className={`ml-auto h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                state.stickBugEnabled
                  ? 'bg-[#2a2217] border-[#d8b878]/50 text-[#f9e7be] hover:bg-[#34291b]'
                  : 'bg-[#1c1511] border-[#d8b878]/15 text-[#a99883] hover:bg-[#241b15] hover:text-[#e3d5c3]'
              }`}
            >
              <span>Палочник</span>
              <span
                aria-hidden="true"
                className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                  state.stickBugEnabled
                    ? 'bg-[#d6b062] justify-end'
                    : 'bg-[#3c3027] justify-start'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-[#16100d] block" />
              </span>
              <span className="text-[10px] text-[#cbb89c]">
                {state.stickBugEnabled ? 'Вкл' : 'Выкл'}
              </span>
            </button>
          </div>

          {/* Picker Body */}
          <div className="mt-2 max-h-[156px] overflow-y-auto pr-0.5">
            {activeTab === 'plant' && !isBonsaiSlot && (
              <div className="grid grid-cols-4 gap-1.5">
                {FLOWER_OPTIONS.map((spec) => {
                  const isSelected = activeSlotState.plant === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onPlantChange(selectedSlot, spec.id)}
                      className={`h-8 px-2 rounded-lg border text-xs flex items-center gap-1.5 min-w-0 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        isSelected
                          ? 'bg-[#2f231a] border-[#d8b878]/75 text-[#fff6e8] font-medium'
                          : 'bg-[#1d1612] border-[#d8b878]/15 text-[#d7cab8] hover:bg-[#261d17]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                        style={{ backgroundColor: spec.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{spec.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'plant' && isBonsaiSlot && (
              <div className="grid grid-cols-4 gap-1.5">
                {BONSAI_OPTIONS.map((spec) => {
                  const isSelected = activeSlotState.plant === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onPlantChange(selectedSlot, spec.id)}
                      className={`h-9 px-2.5 rounded-lg border text-xs flex items-center gap-2 min-w-0 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        isSelected
                          ? 'bg-[#2f231a] border-[#d8b878]/75 text-[#fff6e8] font-medium'
                          : 'bg-[#1d1612] border-[#d8b878]/15 text-[#d7cab8] hover:bg-[#261d17]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                        style={{ backgroundColor: spec.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{spec.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'glaze' && (
              <div className="grid grid-cols-5 gap-1.5">
                {POT_GLAZE_CATALOG.map((glaze) => {
                  const isSelected = activeSlotState.glaze === glaze.id;
                  return (
                    <button
                      key={glaze.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onGlazeChange(selectedSlot, glaze.id)}
                      className={`h-9 px-2 rounded-lg border text-xs flex items-center gap-1.5 min-w-0 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        isSelected
                          ? 'bg-[#2f231a] border-[#d8b878]/75 text-[#fff6e8] font-medium'
                          : 'bg-[#1d1612] border-[#d8b878]/15 text-[#d7cab8] hover:bg-[#261d17]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: glaze.hex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{glaze.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
