export type SnowGlobeStudioTab = 'tree' | 'snowman';
export type TreeSectionId = 'form' | 'lights' | 'ornaments';
export type SnowmanSectionId = 'build' | 'outfit' | 'face';

export interface StudioSectionOption<T extends string> {
  readonly id: T;
  readonly label: string;
}

export const TREE_STUDIO_SECTIONS: readonly StudioSectionOption<TreeSectionId>[] = [
  { id: 'form', label: 'Силуэт' },
  { id: 'lights', label: 'Гирлянды' },
  { id: 'ornaments', label: 'Игрушки' },
];

export const SNOWMAN_STUDIO_SECTIONS: readonly StudioSectionOption<SnowmanSectionId>[] = [
  { id: 'build', label: 'Сборка' },
  { id: 'outfit', label: 'Одежда' },
  { id: 'face', label: 'Детали' },
];

export interface MobileTabInteractionResult {
  nextTab: SnowGlobeStudioTab;
  nextDrawerOpen: boolean;
}

/**
 * Mobile bottom-bar tab behavior:
 * - Tapping a tab while the sheet is closed switches to that tab and opens the sheet.
 * - Tapping the already-active tab while the sheet is open collapses the sheet so the 3D scene breathes.
 * - Tapping the inactive tab while the sheet is open switches tabs smoothly and keeps the sheet open.
 */
export function resolveMobileTabTap(
  currentTab: SnowGlobeStudioTab,
  targetTab: SnowGlobeStudioTab,
  drawerOpen: boolean,
): MobileTabInteractionResult {
  if (!drawerOpen) {
    return { nextTab: targetTab, nextDrawerOpen: true };
  }
  if (currentTab === targetTab) {
    return { nextTab: currentTab, nextDrawerOpen: false };
  }
  return { nextTab: targetTab, nextDrawerOpen: true };
}

/**
 * Concise summary caption shown on mobile when the drawer is collapsed or in header metadata.
 */
export function getMobileStudioSummary(params: {
  activeTab: SnowGlobeStudioTab;
  ornamentCount: number;
  maxOrnaments: number;
  snowmanStage: number;
  ornamentToolMode: 'place' | 'remove';
}): string {
  if (params.activeTab === 'tree') {
    if (params.ornamentToolMode === 'remove') {
      return `Снятие игрушек · ${params.ornamentCount}/${params.maxOrnaments}`;
    }
    return `Игрушки · ${params.ornamentCount}/${params.maxOrnaments}`;
  }
  return `Снеговик · ${params.snowmanStage}/3`;
}
