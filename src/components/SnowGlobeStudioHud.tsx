import { useState } from 'react';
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

const CHIP_BASE =
  'h-6.5 px-2 text-[11px] font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d4ad5a]';
const CHIP_ACTIVE = 'bg-[#d4ad5a] text-[#17120c]';
const CHIP_IDLE = 'bg-[#261f1a] text-[#e6dac9] hover:bg-[#342a23] border border-[#d4ad5a]/16';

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
  onExit,
}: SnowGlobeStudioHudProps) {
  const [trayCollapsed, setTrayCollapsed] = useState(false);

  const tree = state.tree;
  const snowman = state.snowman;

  return (
    <>
      {/* Top-Left Minimal Header & Exit Portal Action */}
      <header
        className="fixed top-0 left-0 right-0 z-20 pointer-events-none px-3.5 sm:px-5 pb-3 bg-gradient-to-b from-[#0b0e18]/88 via-[#0b0e18]/40 to-transparent flex items-start justify-between gap-3"
        style={{ paddingTop: 'max(0.65rem, env(safe-area-inset-top))' }}
      >
        <div className="min-w-0">
          <h1 className="font-editorial text-lg sm:text-2xl font-semibold tracking-tight text-[#f7eedf] leading-tight drop-shadow-[0_2px_10px_rgba(4,7,14,0.95)]">
            Снежный шар
          </h1>
          <p className="mt-0.5 text-[11px] sm:text-xs text-[#e3d2bc] tracking-wide drop-shadow-[0_1px_8px_rgba(4,7,14,0.95)]">
            {ornamentToolMode === 'remove'
              ? 'Режим снятия: нажмите на любую игрушку на ёлке, чтобы убрать её'
              : 'Нажмите на сугроб — слепить снеговика, или на ветви ёлки — повесить игрушку'}
          </p>
        </div>

        <button
          type="button"
          onClick={onExit}
          aria-label="Вернуться к столу"
          className="pointer-events-auto shrink-0 h-9 px-3.5 rounded-md bg-[#181310]/96 border border-[#d4ad5a]/45 text-[#f4ede2] hover:bg-[#2a221d] text-xs font-medium tracking-wide transition-colors cursor-pointer flex items-center gap-1.5 shadow-[0_8px_24px_rgba(4,6,12,0.55)] focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
        >
          <span aria-hidden="true">←</span>
          <span>К столу</span>
        </button>
      </header>

      {/* Compact Bottom Customization Workshop Dock (Zero backdrop-filter) */}
      <nav
        aria-label="Мастерская снежного шара"
        className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex flex-col items-center px-2.5 sm:px-4"
        style={{ paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))' }}
      >
        <div className="pointer-events-auto w-full max-w-[880px] rounded-md bg-[#17120f]/96 border border-[#d4ad5a]/28 shadow-[0_14px_38px_rgba(3,5,12,0.72)] overflow-hidden">
          {/* Header Strip: Mode Tabs + Click Mode + Collapse */}
          <div className="px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 border-b border-[#d4ad5a]/16 bg-[#1d1713]">
            <div className="flex items-center gap-1" role="tablist" aria-label="Объект настройки">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'tree'}
                onClick={() => {
                  onChangeTab('tree');
                  setTrayCollapsed(false);
                }}
                className={`h-7 px-3 rounded-sm text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                  activeTab === 'tree'
                    ? 'bg-[#d4ad5a] text-[#17120c]'
                    : 'text-[#e3d7c6] hover:bg-[#2a221c]'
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
                  setTrayCollapsed(false);
                }}
                className={`h-7 px-3 rounded-sm text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                  activeTab === 'snowman'
                    ? 'bg-[#d4ad5a] text-[#17120c]'
                    : 'text-[#e3d7c6] hover:bg-[#2a221c]'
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
                    className={`h-6.5 px-2.5 rounded-sm text-[11px] font-medium transition-colors cursor-pointer ${
                      ornamentToolMode === 'place'
                        ? 'bg-[#3b6e52] text-[#f7f1e6]'
                        : 'bg-[#261f1a] text-[#d9cbb7] hover:bg-[#332922]'
                    }`}
                  >
                    Вешать
                  </button>
                  <button
                    type="button"
                    aria-pressed={ornamentToolMode === 'remove'}
                    onClick={() => onChangeOrnamentToolMode('remove')}
                    className={`h-6.5 px-2.5 rounded-sm text-[11px] font-medium transition-colors cursor-pointer ${
                      ornamentToolMode === 'remove'
                        ? 'bg-[#a0343a] text-[#fdf4f0]'
                        : 'bg-[#261f1a] text-[#d9cbb7] hover:bg-[#332922]'
                    }`}
                  >
                    Убирать
                  </button>
                  <span className="hidden sm:inline text-[11px] text-[#c7b7a1] ml-1.5">
                    {tree.ornaments.length}/{MAX_TREE_ORNAMENTS}
                  </span>
                </div>
              ) : (
                <span className="hidden sm:inline text-[11px] text-[#c7b7a1]">
                  Комья: {snowman.stage}/3
                </span>
              )}

              <button
                type="button"
                onClick={() => setTrayCollapsed((v) => !v)}
                aria-expanded={!trayCollapsed}
                aria-label={trayCollapsed ? 'Развернуть панель' : 'Свернуть панель'}
                className="h-7 px-2 rounded-sm text-[11px] text-[#d9cbb7] hover:bg-[#2b231d] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
              >
                {trayCollapsed ? 'Открыть' : 'Скрыть'}
              </button>
            </div>
          </div>

          {/* Active Customization Controls */}
          {!trayCollapsed && activeTab === 'tree' && (
            <div className="px-2.5 sm:px-3.5 py-2 space-y-1.5 max-h-[34vh] overflow-y-auto">
              {/* Row 1: Tree Stage + Base Skirt + Topper */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Ёлка
                  </span>
                  {TREE_STAGES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetTreeStage(opt.id)}
                      className={`${CHIP_BASE} ${tree.stage === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Основание
                  </span>
                  {SKIRT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetTreeSkirt(opt.id)}
                      className={`${CHIP_BASE} ${tree.skirt === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Макушка
                  </span>
                  {TOPPER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetTopper(opt.id)}
                      className={`${CHIP_BASE} ${tree.topper === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 2: Lights Garland + Beads/Ribbon Garland + Snow & Gifts */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Огоньки
                  </span>
                  {GARLAND_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetGarland(opt.id)}
                      className={`${CHIP_BASE} ${tree.garland === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Бусы
                  </span>
                  {BEADS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetBeads(opt.id)}
                      className={`${CHIP_BASE} ${tree.beads === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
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
                    className={`${CHIP_BASE} ${tree.snowDusting ? CHIP_ACTIVE : CHIP_IDLE}`}
                  >
                    Иней
                  </button>
                  <button
                    type="button"
                    aria-pressed={tree.gifts}
                    onClick={onToggleGifts}
                    className={`${CHIP_BASE} ${tree.gifts ? CHIP_ACTIVE : CHIP_IDLE}`}
                  >
                    Подарки
                  </button>
                </div>
              </div>

              {/* Row 3: 9 Realistic Ornament Types + Color Palette + Place/Undo/Clear */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-1 border-t border-[#d4ad5a]/14">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Игрушки
                  </span>
                  {ORNAMENT_KINDS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeOrnamentToolMode('place');
                        onSelectOrnamentBrush(opt.id, selectedOrnamentColor);
                      }}
                      className={`${CHIP_BASE} ${
                        selectedOrnamentKind === opt.id && ornamentToolMode === 'place'
                          ? CHIP_ACTIVE
                          : CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5" role="group" aria-label="Цвет игрушки">
                  {ORNAMENT_PALETTE.map((swatch) => {
                    const active = selectedOrnamentColor.toLowerCase() === swatch.hex.toLowerCase();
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
                        className={`w-4.5 h-4.5 rounded-full cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                          active ? 'ring-2 ring-[#f5e7c8] scale-110' : 'ring-1 ring-white/25 hover:scale-105'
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
                    className="h-6.5 px-2.5 rounded-sm text-[11px] font-medium bg-[#3b6e52] text-[#f5f0e6] hover:bg-[#498262] disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
                  >
                    + Повесить
                  </button>
                  <button
                    type="button"
                    onClick={onUndoOrnament}
                    disabled={tree.ornaments.length === 0}
                    className={`${CHIP_BASE} ${CHIP_IDLE} disabled:opacity-40`}
                  >
                    Убрать последнюю
                  </button>
                  <button
                    type="button"
                    onClick={onClearOrnaments}
                    disabled={tree.ornaments.length === 0}
                    className={`${CHIP_BASE} ${CHIP_IDLE} disabled:opacity-40`}
                  >
                    Снять все
                  </button>
                </div>
              </div>
            </div>
          )}

          {!trayCollapsed && activeTab === 'snowman' && (
            <div className="px-2.5 sm:px-3.5 py-2 space-y-1.5 max-h-[34vh] overflow-y-auto">
              {/* Row 1: Build Snowballs + Hat + Hat Color */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Сборка
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSetSnowmanStage(Math.min(3, snowman.stage + 1) as SnowmanStage)
                    }
                    disabled={snowman.stage >= 3}
                    className="h-6.5 px-2.5 rounded-sm text-[11px] font-medium bg-[#d4ad5a] text-[#17120c] hover:bg-[#e2be6f] disabled:opacity-45 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
                  >
                    {snowman.stage < 3 ? `Слепить ком (${snowman.stage}/3)` : 'Снеговик собран'}
                  </button>
                  {snowman.stage > 0 && (
                    <button
                      type="button"
                      onClick={() => onSetSnowmanStage(0)}
                      className={`${CHIP_BASE} ${CHIP_IDLE}`}
                    >
                      Разобрать
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Шляпа
                  </span>
                  {HAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanHat(opt.id)}
                      className={`${CHIP_BASE} ${snowman.hat === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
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
                        className={`w-4.5 h-4.5 rounded-full cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                          active ? 'ring-2 ring-[#f5e7c8] scale-110' : 'ring-1 ring-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Scarf + Arms + Accessory */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Шарф
                  </span>
                  {SCARF_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanScarf(opt.id)}
                      className={`${CHIP_BASE} inline-flex items-center gap-1.5 ${
                        snowman.scarf === opt.id ? CHIP_ACTIVE : CHIP_IDLE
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
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Руки
                  </span>
                  {ARMS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanArms(opt.id)}
                      className={`${CHIP_BASE} ${snowman.arms === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 3: Face (Nose + Eyes) + Accessory + Buttons + Cheeks */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 border-t border-[#d4ad5a]/14">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Нос
                  </span>
                  {NOSE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanNose(opt.id)}
                      className={`${CHIP_BASE} ${snowman.nose === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Глаза
                  </span>
                  {EYES_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanEyes(opt.id)}
                      className={`${CHIP_BASE} ${snowman.eyes === opt.id ? CHIP_ACTIVE : CHIP_IDLE}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e] mr-0.5">
                    Деталь
                  </span>
                  {ACCESSORY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetSnowmanAccessory(opt.id)}
                      className={`${CHIP_BASE} ${
                        snowman.accessory === opt.id ? CHIP_ACTIVE : CHIP_IDLE
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5" role="group" aria-label="Цвет пуговиц">
                  <span className="text-[10px] uppercase tracking-wider text-[#b7a58e]">
                    Пуговицы
                  </span>
                  {BUTTON_COLOR_PALETTE.map((swatch) => {
                    const active = snowman.buttonColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={`Цвет пуговиц: ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() => onSetSnowmanButtonColor(swatch.hex)}
                        className={`w-4 h-4 rounded-full cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                          active ? 'ring-2 ring-[#f5e7c8] scale-110' : 'ring-1 ring-white/25 hover:scale-105'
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
                  className={`${CHIP_BASE} ${snowman.rosyCheeks ? CHIP_ACTIVE : CHIP_IDLE}`}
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
