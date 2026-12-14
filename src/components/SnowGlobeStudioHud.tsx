import { useState } from 'react';
import { ArrowLeft, ChevronDown, SlidersHorizontal, Snowflake } from 'lucide-react';
import {
  BUTTON_COLOR_PALETTE,
  HAT_COLOR_PALETTE,
  MAX_TREE_ORNAMENTS,
  ORNAMENT_PALETTE,
  type OrnamentKind,
  type SnowGlobeState,
  type SnowmanAccessoryId,
  type SnowmanArmsId,
  type SnowmanEyesId,
  type SnowmanHatId,
  type SnowmanNoseId,
  type SnowmanScarfId,
  type SnowmanStage,
  type TreeBeadsId,
  type TreeGarlandId,
  type TreeSkirtId,
  type TreeStage,
  type TreeTopperId,
} from '../book/snowGlobeMath';
import {
  SNOWMAN_STUDIO_SECTIONS,
  TREE_STUDIO_SECTIONS,
  getMobileStudioSummary,
  resolveMobileTabTap,
  type SnowmanSectionId,
  type TreeSectionId,
} from './snowGlobeHudState';

interface SnowGlobeStudioHudProps {
  state: SnowGlobeState;
  activeTab: 'tree' | 'snowman';
  ornamentToolMode: 'place' | 'remove';
  selectedOrnamentKind: OrnamentKind;
  selectedOrnamentColor: string;
  onChangeTab: (tab: 'tree' | 'snowman') => void;
  onChangeOrnamentToolMode: (mode: 'place' | 'remove') => void;
  onSelectOrnamentBrush: (kind: OrnamentKind, color: string) => void;
  onSetTreeStage: (stage: TreeStage) => void;
  onSetTreeSkirt: (skirt: TreeSkirtId) => void;
  onAddAutoOrnament: () => void;
  onUndoOrnament: () => void;
  onClearOrnaments: () => void;
  onSetTopper: (topper: TreeTopperId) => void;
  onSetGarland: (garland: TreeGarlandId) => void;
  onSetBeads: (beads: TreeBeadsId) => void;
  onToggleSnowDusting: () => void;
  onToggleGifts: () => void;
  onSetSnowmanStage: (stage: SnowmanStage) => void;
  onSetSnowmanHat: (hat: SnowmanHatId) => void;
  onSetSnowmanHatColor: (color: string) => void;
  onSetSnowmanScarf: (scarf: SnowmanScarfId) => void;
  onSetSnowmanNose: (nose: SnowmanNoseId) => void;
  onSetSnowmanEyes: (eyes: SnowmanEyesId) => void;
  onSetSnowmanArms: (arms: SnowmanArmsId) => void;
  onSetSnowmanAccessory: (accessory: SnowmanAccessoryId) => void;
  onSetSnowmanButtonColor: (color: string) => void;
  onToggleRosyCheeks: () => void;
  onToggleSnowfall: () => void;
  onExit: () => void;
}

const TREE_STAGES: ReadonlyArray<{ id: TreeStage; label: string }> = [
  { id: 0, label: 'Пень' },
  { id: 1, label: 'Малая' },
  { id: 2, label: 'Средняя' },
  { id: 3, label: 'Пышная' },
];

const SKIRT_OPTIONS: ReadonlyArray<{ id: TreeSkirtId; label: string }> = [
  { id: 'basket', label: 'Корзина' },
  { id: 'velvet', label: 'Юбка' },
  { id: 'stand', label: 'Крест' },
];

const ORNAMENT_KINDS: ReadonlyArray<{ id: OrnamentKind; label: string }> = [
  { id: 'bauble', label: 'Шар' },
  { id: 'star', label: 'Звезда' },
  { id: 'candy', label: 'Леденец' },
  { id: 'bell', label: 'Колокол' },
  { id: 'lantern', label: 'Фонарик' },
  { id: 'gingerbread', label: 'Пряник' },
  { id: 'bow', label: 'Бант' },
  { id: 'icicle', label: 'Сосулька' },
  { id: 'pinecone', label: 'Шишка' },
];

const TOPPER_OPTIONS: ReadonlyArray<{ id: TreeTopperId; label: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'star', label: 'Звезда' },
  { id: 'spire', label: 'Шпиль' },
  { id: 'snowflake', label: 'Снежинка' },
  { id: 'angel', label: 'Ангел' },
];

const GARLAND_OPTIONS: ReadonlyArray<{ id: TreeGarlandId; label: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'warm', label: 'Тёплые' },
  { id: 'candles', label: 'Свечи' },
  { id: 'multicolor', label: 'Цветные' },
  { id: 'ice', label: 'Лёд' },
];

const BEADS_OPTIONS: ReadonlyArray<{ id: TreeBeadsId; label: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'gold-beads', label: 'Золото' },
  { id: 'pearl-beads', label: 'Жемчуг' },
  { id: 'red-ribbon', label: 'Лента' },
  { id: 'tinsel', label: 'Мишура' },
];

const HAT_OPTIONS: ReadonlyArray<{ id: SnowmanHatId; label: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'tophat', label: 'Цилиндр' },
  { id: 'bucket', label: 'Ведро' },
  { id: 'beanie', label: 'Шапка' },
  { id: 'santa', label: 'Колпак' },
  { id: 'ushanka', label: 'Ушанка' },
];

const SCARF_OPTIONS: ReadonlyArray<{ id: SnowmanScarfId; label: string; dot?: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'crimson', label: 'Алый', dot: '#b5242e' },
  { id: 'plaid', label: 'Клетка', dot: '#9e212a' },
  { id: 'emerald', label: 'Хвоя', dot: '#246848' },
  { id: 'gold', label: 'Золото', dot: '#c89430' },
  { id: 'sapphire', label: 'Сапфир', dot: '#2c568c' },
  { id: 'plum', label: 'Слива', dot: '#6c357a' },
];

const NOSE_OPTIONS: ReadonlyArray<{ id: SnowmanNoseId; label: string }> = [
  { id: 'carrot', label: 'Морковка' },
  { id: 'twig', label: 'Веточка' },
  { id: 'button', label: 'Пуговка' },
];

const EYES_OPTIONS: ReadonlyArray<{ id: SnowmanEyesId; label: string }> = [
  { id: 'coal', label: 'Угольки' },
  { id: 'buttons', label: 'Пуговки' },
  { id: 'cheerful', label: 'Весёлые' },
  { id: 'glasses', label: 'Очки' },
];

const ARMS_OPTIONS: ReadonlyArray<{ id: SnowmanArmsId; label: string }> = [
  { id: 'twigs', label: 'Веточки' },
  { id: 'mittens', label: 'Варежки' },
  { id: 'broom', label: 'Метла' },
  { id: 'lantern', label: 'Фонарь' },
];

const ACCESSORY_OPTIONS: ReadonlyArray<{ id: SnowmanAccessoryId; label: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'cocoa', label: 'Какао' },
  { id: 'bowtie', label: 'Бабочка' },
  { id: 'holly', label: 'Омела' },
];

const DESKTOP_CHIP_BASE =
  'h-7 px-2.5 text-[11px] font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062]';
const DESKTOP_CHIP_ACTIVE = 'bg-[#d6b062] text-[#17110c]';
const DESKTOP_CHIP_IDLE =
  'bg-[#241b16] text-[#dfd3c3] hover:bg-[#31251e] border border-[#e7d6b8]/10';

const MOBILE_OPTION_BASE =
  'h-9.5 px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#d6b062]';
const MOBILE_OPTION_ACTIVE = 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/55';
const MOBILE_OPTION_IDLE =
  'bg-[#221914] text-[#cfc0ae] active:bg-[#2e221b] border border-transparent';

export function SnowGlobeStudioHud({
  state,
  activeTab,
  ornamentToolMode,
  selectedOrnamentKind,
  selectedOrnamentColor,
  onChangeTab,
  onChangeOrnamentToolMode,
  onSelectOrnamentBrush,
  onSetTreeStage,
  onSetTreeSkirt,
  onAddAutoOrnament,
  onUndoOrnament,
  onClearOrnaments,
  onSetTopper,
  onSetGarland,
  onSetBeads,
  onToggleSnowDusting,
  onToggleGifts,
  onSetSnowmanStage,
  onSetSnowmanHat,
  onSetSnowmanHatColor,
  onSetSnowmanScarf,
  onSetSnowmanNose,
  onSetSnowmanEyes,
  onSetSnowmanArms,
  onSetSnowmanAccessory,
  onSetSnowmanButtonColor,
  onToggleRosyCheeks,
  onToggleSnowfall,
  onExit,
}: SnowGlobeStudioHudProps) {
  const [desktopTrayCollapsed, setDesktopTrayCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileTreeSection, setMobileTreeSection] = useState<TreeSectionId>('form');
  const [mobileSnowmanSection, setMobileSnowmanSection] = useState<SnowmanSectionId>('build');

  const tree = state.tree;
  const snowman = state.snowman;

  const mobileSummary = getMobileStudioSummary({
    activeTab,
    ornamentCount: tree.ornaments.length,
    maxOrnaments: MAX_TREE_ORNAMENTS,
    snowmanStage: snowman.stage,
    ornamentToolMode,
  });

  const handleMobileTabClick = (targetTab: 'tree' | 'snowman') => {
    const result = resolveMobileTabTap(activeTab, targetTab, mobileDrawerOpen);
    onChangeTab(result.nextTab);
    setMobileDrawerOpen(result.nextDrawerOpen);
  };

  return (
    <>
      {/* Minimal Top Bar: Crisp 1-row on mobile so the 3D scene stays open */}
      <header
        className="fixed top-0 left-0 right-0 z-20 pointer-events-none px-3.5 md:px-5 pb-3 bg-gradient-to-b from-[#0b0e18]/86 via-[#0b0e18]/36 to-transparent flex items-center md:items-start justify-between gap-3"
        style={{ paddingTop: 'max(0.6rem, env(safe-area-inset-top))' }}
      >
        <div className="min-w-0">
          <h1 className="hud-heading-enter font-editorial text-lg md:text-2xl font-semibold tracking-tight text-[#f7eedf] leading-tight drop-shadow-[0_2px_10px_rgba(4,7,14,0.95)] truncate">
            Снежный шар
          </h1>
          {/* Concise unboxed metadata on mobile */}
          <p className="hud-subtitle-enter md:hidden mt-0.5 text-[11px] text-[#d9c9b4] tabular-nums tracking-wide drop-shadow-[0_1px_8px_rgba(4,7,14,0.95)] truncate">
            {mobileSummary}
          </p>
          {/* Helpful hint on wide screens */}
          <p className="hud-subtitle-enter hidden md:block mt-0.5 text-xs text-[#e3d2bc] tracking-wide drop-shadow-[0_1px_8px_rgba(4,7,14,0.95)]">
            {ornamentToolMode === 'remove'
              ? 'Режим снятия: нажмите на любую игрушку на ёлке, чтобы убрать её'
              : 'Нажмите на сугроб — слепить снеговика, или на ветви ёлки — повесить игрушку'}
          </p>
        </div>

        <button
          type="button"
          onClick={onExit}
          aria-label="Вернуться к столу"
          className="hud-heading-enter pointer-events-auto shrink-0 h-10 md:h-9 px-3.5 rounded-xl bg-[#16100d]/95 border border-[#d8b878]/40 text-[#f5ede0] hover:bg-[#271e19] active:bg-[#2e231c] text-xs font-medium tracking-wide transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-[0_8px_24px_rgba(4,6,12,0.55)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062]"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#d6b062] shrink-0" aria-hidden="true" />
          <span>К столу</span>
        </button>
      </header>

      {/* =================================================================== */}
      {/* MOBILE (< md): Categorized Bottom Sheet + Compact Single-Row Bar    */}
      {/* =================================================================== */}
      <div
        className="md:hidden fixed inset-x-0 bottom-0 z-20 pointer-events-none flex flex-col items-center px-3"
        style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}
        data-snowglobe-mobile-drawer={mobileDrawerOpen ? 'open' : 'closed'}
        data-snowglobe-mobile-section={
          activeTab === 'tree' ? mobileTreeSection : mobileSnowmanSection
        }
      >
        {/* Expandable Categorized Customization Sheet */}
        {mobileDrawerOpen && (
          <section
            aria-label={activeTab === 'tree' ? 'Настройка ёлочки' : 'Настройка снеговика'}
            className="hud-popover-enter pointer-events-auto mb-2 rounded-2xl bg-[#17110e]/93 border border-[#d8b878]/24 shadow-[0_20px_50px_rgba(4,2,1,0.8),inset_0_1px_0_rgba(245,228,196,0.08)] overflow-hidden"
            style={{ width: 'min(374px, 94vw)' }}
          >
            {/* Focused 3-Category Sub-Tab Strip */}
            <div className="p-1 bg-[#1d1612] border-b border-[#e7d6b8]/10">
              {activeTab === 'tree' ? (
                <div
                  className="grid grid-cols-3 gap-1"
                  role="tablist"
                  aria-label="Раздел настройки ёлочки"
                >
                  {TREE_STUDIO_SECTIONS.map((sec) => {
                    const selected = mobileTreeSection === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setMobileTreeSection(sec.id)}
                        className={`h-9 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                          selected
                            ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                            : 'text-[#bfb09d] active:bg-[#271d17] border border-transparent'
                        }`}
                      >
                        {sec.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="grid grid-cols-3 gap-1"
                  role="tablist"
                  aria-label="Раздел настройки снеговика"
                >
                  {SNOWMAN_STUDIO_SECTIONS.map((sec) => {
                    const selected = mobileSnowmanSection === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setMobileSnowmanSection(sec.id)}
                        className={`h-9 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                          selected
                            ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                            : 'text-[#bfb09d] active:bg-[#271d17] border border-transparent'
                        }`}
                      >
                        {sec.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Category Body (Lower-profile height keeps 3D tree & snowman visible above) */}
            <div className="p-3 max-h-[27vh] overflow-y-auto space-y-2.5">
              {activeTab === 'tree' && mobileTreeSection === 'form' && (
                <>
                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Размер ёлки</div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {TREE_STAGES.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetTreeStage(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            tree.stage === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Основание</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SKIRT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetTreeSkirt(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            tree.skirt === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Макушка</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {TOPPER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetTopper(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            tree.topper === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={tree.snowDusting}
                      onClick={onToggleSnowDusting}
                      className={`${MOBILE_OPTION_BASE} ${
                        tree.snowDusting ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                      }`}
                    >
                      Иней
                    </button>
                    <button
                      type="button"
                      aria-pressed={tree.gifts}
                      onClick={onToggleGifts}
                      className={`${MOBILE_OPTION_BASE} ${
                        tree.gifts ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                      }`}
                    >
                      Подарки
                    </button>
                  </div>
                </>
              )}

              {activeTab === 'tree' && mobileTreeSection === 'lights' && (
                <>
                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Огоньки</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {GARLAND_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetGarland(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            tree.garland === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Бусы и лента</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {BEADS_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetBeads(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            tree.beads === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'tree' && mobileTreeSection === 'ornaments' && (
                <>
                  {/* Mode Toggle & Quick Add */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={ornamentToolMode === 'place'}
                      onClick={() => onChangeOrnamentToolMode('place')}
                      className={`h-10 px-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        ornamentToolMode === 'place'
                          ? 'bg-[#28503b] text-[#effaf3] border border-[#65b889]/45'
                          : 'bg-[#221914] text-[#cfc0ae] border border-transparent'
                      }`}
                    >
                      Вешать
                    </button>
                    <button
                      type="button"
                      aria-pressed={ornamentToolMode === 'remove'}
                      onClick={() => onChangeOrnamentToolMode('remove')}
                      className={`h-10 px-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                        ornamentToolMode === 'remove'
                          ? 'bg-[#7a292e] text-[#fdf2f0] border border-[#e07a7f]/45'
                          : 'bg-[#221914] text-[#cfc0ae] border border-transparent'
                      }`}
                    >
                      Убирать
                    </button>
                    <button
                      type="button"
                      onClick={onAddAutoOrnament}
                      disabled={tree.stage === 0 || tree.ornaments.length >= MAX_TREE_ORNAMENTS}
                      className="h-10 px-2 rounded-xl text-xs font-medium bg-[#d6b062] text-[#17110d] active:bg-[#e5c273] disabled:opacity-40 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f5eee4]"
                    >
                      + Повесить
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-medium text-[#a3927f]">Вид игрушки</span>
                      <span className="text-[11px] text-[#9e8d7a] tabular-nums">
                        {tree.ornaments.length}/{MAX_TREE_ORNAMENTS}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {ORNAMENT_KINDS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onChangeOrnamentToolMode('place');
                            onSelectOrnamentBrush(opt.id, selectedOrnamentColor);
                          }}
                          className={`${MOBILE_OPTION_BASE} ${
                            selectedOrnamentKind === opt.id && ornamentToolMode === 'place'
                              ? MOBILE_OPTION_ACTIVE
                              : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Цвет</div>
                    <div
                      className="flex items-center justify-between gap-1"
                      role="group"
                      aria-label="Цвет игрушки"
                    >
                      {ORNAMENT_PALETTE.map((swatch) => {
                        const active =
                          selectedOrnamentColor.toLowerCase() === swatch.hex.toLowerCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            aria-label={`Цвет игрушки: ${swatch.label}`}
                            aria-pressed={active}
                            onClick={() => {
                              onChangeOrnamentToolMode('place');
                              onSelectOrnamentBrush(selectedOrnamentKind, swatch.hex);
                            }}
                            className="w-10 h-10 rounded-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#d6b062]"
                          >
                            <span
                              className={`w-6 h-6 rounded-full transition-transform ${
                                active
                                  ? 'ring-2 ring-[#f5e7c8] scale-110'
                                  : 'ring-1 ring-white/25'
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={onUndoOrnament}
                      disabled={tree.ornaments.length === 0}
                      className={`${MOBILE_OPTION_BASE} ${MOBILE_OPTION_IDLE} disabled:opacity-40`}
                    >
                      Убрать последнюю
                    </button>
                    <button
                      type="button"
                      onClick={onClearOrnaments}
                      disabled={tree.ornaments.length === 0}
                      className={`${MOBILE_OPTION_BASE} ${MOBILE_OPTION_IDLE} disabled:opacity-40`}
                    >
                      Снять все
                    </button>
                  </div>
                </>
              )}

              {activeTab === 'snowman' && mobileSnowmanSection === 'build' && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetSnowmanStage(Math.min(3, snowman.stage + 1) as SnowmanStage)
                    }
                    disabled={snowman.stage >= 3}
                    className="w-full h-11 px-4 rounded-xl text-xs font-medium bg-[#d6b062] text-[#17110d] active:bg-[#e5c273] disabled:opacity-45 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f5eee4]"
                  >
                    {snowman.stage < 3 ? `Слепить ком (${snowman.stage}/3)` : 'Снеговик собран'}
                  </button>

                  {snowman.stage > 0 && (
                    <button
                      type="button"
                      onClick={() => onSetSnowmanStage(0)}
                      className={`w-full ${MOBILE_OPTION_BASE} ${MOBILE_OPTION_IDLE}`}
                    >
                      Разобрать
                    </button>
                  )}

                  <p className="text-[11px] text-[#9e8d7a] text-center pt-0.5">
                    Можно также нажимать прямо на сугроб в сцене
                  </p>
                </div>
              )}

              {activeTab === 'snowman' && mobileSnowmanSection === 'outfit' && (
                <>
                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Головной убор</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {HAT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetSnowmanHat(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            snowman.hat === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Цвет убора</div>
                    <div
                      className="flex items-center justify-between gap-1"
                      role="group"
                      aria-label="Цвет шляпы"
                    >
                      {HAT_COLOR_PALETTE.map((swatch) => {
                        const active =
                          snowman.hatColor.toLowerCase() === swatch.hex.toLowerCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            aria-label={`Цвет шляпы: ${swatch.label}`}
                            aria-pressed={active}
                            onClick={() => onSetSnowmanHatColor(swatch.hex)}
                            className="w-10 h-10 rounded-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#d6b062]"
                          >
                            <span
                              className={`w-6 h-6 rounded-full transition-transform ${
                                active
                                  ? 'ring-2 ring-[#f5e7c8] scale-110'
                                  : 'ring-1 ring-white/25'
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Шарф</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SCARF_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetSnowmanScarf(opt.id)}
                          className={`${MOBILE_OPTION_BASE} gap-1.5 ${
                            snowman.scarf === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.dot && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                              style={{ backgroundColor: opt.dot }}
                              aria-hidden="true"
                            />
                          )}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'snowman' && mobileSnowmanSection === 'face' && (
                <>
                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Глаза</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {EYES_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetSnowmanEyes(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            snowman.eyes === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Нос</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {NOSE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetSnowmanNose(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            snowman.nose === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Руки</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ARMS_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetSnowmanArms(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            snowman.arms === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#a3927f] mb-2">Деталь</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ACCESSORY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetSnowmanAccessory(opt.id)}
                          className={`${MOBILE_OPTION_BASE} ${
                            snowman.accessory === opt.id ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="h-px bg-[#e7d6b8]/10" aria-hidden="true" />

                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex items-center gap-0.5"
                      role="group"
                      aria-label="Цвет пуговиц"
                    >
                      {BUTTON_COLOR_PALETTE.map((swatch) => {
                        const active =
                          snowman.buttonColor.toLowerCase() === swatch.hex.toLowerCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            aria-label={`Цвет пуговиц: ${swatch.label}`}
                            aria-pressed={active}
                            onClick={() => onSetSnowmanButtonColor(swatch.hex)}
                            className="w-9 h-10 rounded-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#d6b062]"
                          >
                            <span
                              className={`w-5 h-5 rounded-full transition-transform ${
                                active
                                  ? 'ring-2 ring-[#f5e7c8] scale-110'
                                  : 'ring-1 ring-white/25'
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      aria-pressed={snowman.rosyCheeks}
                      onClick={onToggleRosyCheeks}
                      className={`${MOBILE_OPTION_BASE} px-3.5 shrink-0 ${
                        snowman.rosyCheeks ? MOBILE_OPTION_ACTIVE : MOBILE_OPTION_IDLE
                      }`}
                    >
                      Румянец
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {/* Compact Single-Row Mobile Anchor Bar (<= 15% total viewport height with header) */}
        <nav
          aria-label="Мастерская снежного шара"
          className="hud-dock-enter pointer-events-auto rounded-2xl bg-[#16100d]/96 border border-[#d8b878]/22 shadow-[0_18px_48px_rgba(5,2,1,0.74),inset_0_1px_0_rgba(245,228,196,0.08)] p-1.5"
          style={{ width: 'min(374px, 94vw)' }}
        >
          <div className="flex items-center gap-1.5">
            <div
              className="flex-1 grid grid-cols-2 gap-1"
              role="tablist"
              aria-label="Объект настройки"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'tree'}
                onClick={() => handleMobileTabClick('tree')}
                className={`h-11 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  activeTab === 'tree' && mobileDrawerOpen
                    ? 'bg-[#d6b062] text-[#17110d]'
                    : activeTab === 'tree'
                      ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                      : 'bg-[#221914] text-[#dfd3c3] active:bg-[#2c211a]'
                }`}
              >
                Ёлочка
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'snowman'}
                onClick={() => handleMobileTabClick('snowman')}
                className={`h-11 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  activeTab === 'snowman' && mobileDrawerOpen
                    ? 'bg-[#d6b062] text-[#17110d]'
                    : activeTab === 'snowman'
                      ? 'bg-[#35261b] text-[#fbf0db] border border-[#d6b062]/45'
                      : 'bg-[#221914] text-[#dfd3c3] active:bg-[#2c211a]'
                }`}
              >
                Снеговик
              </button>
            </div>

            <div className="h-5 w-px bg-[#e7d6b8]/12 shrink-0" aria-hidden="true" />

            <button
              type="button"
              aria-pressed={state.snowfallEnabled}
              aria-label="Снегопад"
              onClick={onToggleSnowfall}
              className={`w-11 h-11 rounded-xl inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                state.snowfallEnabled
                  ? 'bg-[#25364a] text-[#a9d0ff] border border-[#8fbce8]/45'
                  : 'bg-[#221914] text-[#cfc0ae] active:bg-[#2c211a] border border-transparent'
              }`}
            >
              <Snowflake className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen((v) => !v)}
              aria-expanded={mobileDrawerOpen}
              aria-label={mobileDrawerOpen ? 'Скрыть настройки' : 'Открыть настройки'}
              className={`w-11 h-11 rounded-xl inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                mobileDrawerOpen
                  ? 'bg-[#3a2a1e] text-[#fbf0db] border border-[#d6b062]/45'
                  : 'bg-[#221914] text-[#d6b062] active:bg-[#2c211a] border border-transparent'
              }`}
            >
              {mobileDrawerOpen ? (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              ) : (
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </nav>
      </div>

      {/* =================================================================== */}
      {/* DESKTOP (>= md): Full Editorial Walnut-and-Brass Workshop Console   */}
      {/* =================================================================== */}
      <nav
        aria-label="Мастерская снежного шара"
        className="hidden md:flex fixed inset-x-0 bottom-0 z-20 pointer-events-none flex-col items-center px-4"
        style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
      >
        <div className="hud-dock-enter pointer-events-auto w-full max-w-[900px] rounded-2xl bg-[#16100d]/96 border border-[#d8b878]/24 shadow-[0_18px_48px_rgba(3,5,12,0.74),inset_0_1px_0_rgba(245,228,196,0.08)] overflow-hidden">
          {/* Header Strip: Mode Tabs + Click Mode + Snowfall + Collapse */}
          <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-[#e7d6b8]/10 bg-[#1d1612]">
            <div className="flex items-center gap-1" role="tablist" aria-label="Объект настройки">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'tree'}
                onClick={() => {
                  onChangeTab('tree');
                  setDesktopTrayCollapsed(false);
                }}
                className={`h-8 px-3.5 rounded-xl text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  activeTab === 'tree'
                    ? 'bg-[#d6b062] text-[#17110d]'
                    : 'text-[#e3d7c6] hover:bg-[#2a211b]'
                }`}
              >
                Ёлочка
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'snowman'}
                onClick={() => {
                  onChangeTab('snowman');
                  setDesktopTrayCollapsed(false);
                }}
                className={`h-8 px-3.5 rounded-xl text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  activeTab === 'snowman'
                    ? 'bg-[#d6b062] text-[#17110d]'
                    : 'text-[#e3d7c6] hover:bg-[#2a211b]'
                }`}
              >
                Снеговик
              </button>
            </div>

            <div className="flex items-center gap-2">
              {activeTab === 'tree' ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={ornamentToolMode === 'place'}
                    onClick={() => onChangeOrnamentToolMode('place')}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      ornamentToolMode === 'place'
                        ? 'bg-[#2e5b43] text-[#f5fbf7] border border-[#65b889]/40'
                        : 'bg-[#241b16] text-[#d9cbb7] hover:bg-[#31251e]'
                    }`}
                  >
                    Вешать
                  </button>
                  <button
                    type="button"
                    aria-pressed={ornamentToolMode === 'remove'}
                    onClick={() => onChangeOrnamentToolMode('remove')}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      ornamentToolMode === 'remove'
                        ? 'bg-[#8f2f35] text-[#fdf4f0] border border-[#e07a7f]/40'
                        : 'bg-[#241b16] text-[#d9cbb7] hover:bg-[#31251e]'
                    }`}
                  >
                    Убирать
                  </button>
                  <span className="text-[11px] text-[#b4a38f] tabular-nums ml-1">
                    {tree.ornaments.length}/{MAX_TREE_ORNAMENTS}
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-[#b4a38f] tabular-nums">
                  Комья: {snowman.stage}/3
                </span>
              )}

              <button
                type="button"
                aria-pressed={state.snowfallEnabled}
                onClick={onToggleSnowfall}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                  state.snowfallEnabled
                    ? 'bg-[#25364a] text-[#edf6ff] border border-[#8fbce8]/45 hover:bg-[#2d435c]'
                    : 'bg-[#241b16] text-[#cfc2af] border border-[#e7d6b8]/10 hover:bg-[#31251e]'
                }`}
              >
                <Snowflake
                  className={`w-3.5 h-3.5 shrink-0 ${
                    state.snowfallEnabled ? 'text-[#a9d0ff]' : 'text-[#9e8d7a]'
                  }`}
                  aria-hidden="true"
                />
                <span>Снегопад</span>
              </button>

              <button
                type="button"
                onClick={() => setDesktopTrayCollapsed((v) => !v)}
                aria-expanded={!desktopTrayCollapsed}
                aria-label={desktopTrayCollapsed ? 'Развернуть панель' : 'Свернуть панель'}
                className="h-7 px-2.5 rounded-lg text-[11px] text-[#d9cbb7] hover:bg-[#2b221c] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062]"
              >
                {desktopTrayCollapsed ? 'Открыть' : 'Скрыть'}
              </button>
            </div>
          </div>

          {/* Active Customization Controls (Desktop) */}
          {!desktopTrayCollapsed && activeTab === 'tree' && (
            <div className="px-3.5 py-2.5 space-y-2 max-h-[34vh] overflow-y-auto">
              {/* Row 1: Tree Stage + Base Skirt + Topper */}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Ёлка</span>
                  {TREE_STAGES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetTreeStage(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        tree.stage === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Основание</span>
                  {SKIRT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetTreeSkirt(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        tree.skirt === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Макушка</span>
                  {TOPPER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetTopper(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        tree.topper === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 2: Lights Garland + Beads/Ribbon Garland + Snow & Gifts */}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Огоньки</span>
                  {GARLAND_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetGarland(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        tree.garland === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Бусы</span>
                  {BEADS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetBeads(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        tree.beads === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={tree.snowDusting}
                    onClick={onToggleSnowDusting}
                    className={`${DESKTOP_CHIP_BASE} ${
                      tree.snowDusting ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                    }`}
                  >
                    Иней
                  </button>
                  <button
                    type="button"
                    aria-pressed={tree.gifts}
                    onClick={onToggleGifts}
                    className={`${DESKTOP_CHIP_BASE} ${
                      tree.gifts ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                    }`}
                  >
                    Подарки
                  </button>
                </div>
              </div>

              {/* Row 3: 9 Realistic Ornament Types + Color Palette + Place/Undo/Clear */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-2 border-t border-[#e7d6b8]/10">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Игрушки</span>
                  {ORNAMENT_KINDS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeOrnamentToolMode('place');
                        onSelectOrnamentBrush(opt.id, selectedOrnamentColor);
                      }}
                      className={`${DESKTOP_CHIP_BASE} ${
                        selectedOrnamentKind === opt.id && ornamentToolMode === 'place'
                          ? DESKTOP_CHIP_ACTIVE
                          : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5" role="group" aria-label="Цвет игрушки">
                  {ORNAMENT_PALETTE.map((swatch) => {
                    const active =
                      selectedOrnamentColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={`Цвет игрушки: ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() => {
                          onChangeOrnamentToolMode('place');
                          onSelectOrnamentBrush(selectedOrnamentKind, swatch.hex);
                        }}
                        className={`w-5 h-5 rounded-full cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                          active
                            ? 'ring-2 ring-[#f5e7c8] scale-110'
                            : 'ring-1 ring-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>

                <div className="flex items-center gap-1 ml-auto">
                  <button
                    type="button"
                    onClick={onAddAutoOrnament}
                    disabled={tree.stage === 0 || tree.ornaments.length >= MAX_TREE_ORNAMENTS}
                    className="h-7 px-2.5 rounded-lg text-[11px] font-medium bg-[#2e5b43] text-[#f5f0e6] hover:bg-[#3a7053] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062]"
                  >
                    + Повесить
                  </button>
                  <button
                    type="button"
                    onClick={onUndoOrnament}
                    disabled={tree.ornaments.length === 0}
                    className={`${DESKTOP_CHIP_BASE} ${DESKTOP_CHIP_IDLE} disabled:opacity-40`}
                  >
                    Убрать последнюю
                  </button>
                  <button
                    type="button"
                    onClick={onClearOrnaments}
                    disabled={tree.ornaments.length === 0}
                    className={`${DESKTOP_CHIP_BASE} ${DESKTOP_CHIP_IDLE} disabled:opacity-40`}
                  >
                    Снять все
                  </button>
                </div>
              </div>
            </div>
          )}

          {!desktopTrayCollapsed && activeTab === 'snowman' && (
            <div className="px-3.5 py-2.5 space-y-2 max-h-[34vh] overflow-y-auto">
              {/* Row 1: Build Snowballs + Hat + Hat Color */}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Сборка</span>
                  <button
                    type="button"
                    onClick={() =>
                      onSetSnowmanStage(Math.min(3, snowman.stage + 1) as SnowmanStage)
                    }
                    disabled={snowman.stage >= 3}
                    className="h-7 px-3 rounded-lg text-[11px] font-medium bg-[#d6b062] text-[#17110c] hover:bg-[#e3be72] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d6b062]"
                  >
                    {snowman.stage < 3 ? `Слепить ком (${snowman.stage}/3)` : 'Снеговик собран'}
                  </button>
                  {snowman.stage > 0 && (
                    <button
                      type="button"
                      onClick={() => onSetSnowmanStage(0)}
                      className={`${DESKTOP_CHIP_BASE} ${DESKTOP_CHIP_IDLE}`}
                    >
                      Разобрать
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Шляпа</span>
                  {HAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanHat(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        snowman.hat === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5" role="group" aria-label="Цвет шляпы">
                  {HAT_COLOR_PALETTE.map((swatch) => {
                    const active = snowman.hatColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={`Цвет шляпы: ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() => onSetSnowmanHatColor(swatch.hex)}
                        className={`w-5 h-5 rounded-full cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                          active
                            ? 'ring-2 ring-[#f5e7c8] scale-110'
                            : 'ring-1 ring-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Scarf + Arms */}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Шарф</span>
                  {SCARF_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanScarf(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} inline-flex items-center gap-1.5 ${
                        snowman.scarf === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.dot && (
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/30"
                          style={{ backgroundColor: opt.dot }}
                          aria-hidden="true"
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Руки</span>
                  {ARMS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanArms(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        snowman.arms === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 3: Face (Nose + Eyes) + Accessory + Buttons + Cheeks */}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 pt-2 border-t border-[#e7d6b8]/10">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Нос</span>
                  {NOSE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanNose(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        snowman.nose === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Глаза</span>
                  {EYES_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanEyes(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        snowman.eyes === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-[#a3927f] mr-1">Деталь</span>
                  {ACCESSORY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanAccessory(opt.id)}
                      className={`${DESKTOP_CHIP_BASE} ${
                        snowman.accessory === opt.id ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5" role="group" aria-label="Цвет пуговиц">
                  <span className="text-[11px] font-medium text-[#a3927f]">Пуговицы</span>
                  {BUTTON_COLOR_PALETTE.map((swatch) => {
                    const active = snowman.buttonColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={`Цвет пуговиц: ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() => onSetSnowmanButtonColor(swatch.hex)}
                        className={`w-4.5 h-4.5 rounded-full cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-[#d6b062] ${
                          active
                            ? 'ring-2 ring-[#f5e7c8] scale-110'
                            : 'ring-1 ring-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-pressed={snowman.rosyCheeks}
                  onClick={onToggleRosyCheeks}
                  className={`${DESKTOP_CHIP_BASE} ${
                    snowman.rosyCheeks ? DESKTOP_CHIP_ACTIVE : DESKTOP_CHIP_IDLE
                  }`}
                >
                  Румянец
                </button>
              </div>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}
