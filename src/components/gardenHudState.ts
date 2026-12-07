import type { GardenSlotIndex } from '../book/deskGardenMath';

export type GardenEditorTab = 'plant' | 'glaze';

export interface MobileGardenTapResult {
  nextSlot: GardenSlotIndex;
  nextSheetOpen: boolean;
}

/**
 * Pure state transition for tapping one of the 3 pot buttons in the compact mobile garden bar:
 * - If the sheet is closed: selects the tapped pot and opens the customization sheet.
 * - If the sheet is open on a different pot: switches to the tapped pot and keeps the sheet open.
 * - If the sheet is open on the same pot: collapses the sheet so the user can admire the 3D scene.
 */
export function resolveMobileGardenSlotTap(
  currentSlot: GardenSlotIndex,
  tappedSlot: GardenSlotIndex,
  sheetOpen: boolean,
): MobileGardenTapResult {
  if (!sheetOpen) {
    return { nextSlot: tappedSlot, nextSheetOpen: true };
  }
  if (currentSlot !== tappedSlot) {
    return { nextSlot: tappedSlot, nextSheetOpen: true };
  }
  return { nextSlot: tappedSlot, nextSheetOpen: false };
}

export function getMobileGardenTabLabels(isCenterBonsai: boolean): {
  plantTab: string;
  glazeTab: string;
} {
  return isCenterBonsai
    ? { plantTab: 'Вид бонсай', glazeTab: 'Плошка' }
    : { plantTab: 'Цветы', glazeTab: 'Горшок' };
}
