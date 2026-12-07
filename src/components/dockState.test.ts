import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_CAMERA_PRESETS,
  MOBILE_CAMERA_PRESETS,
  getAtmosphereSummaryLabel,
  getCameraPresetLabel,
  toggleDockPopover,
} from './dockState';

test('toggleDockPopover enforces mutual exclusivity and clean toggle-off', () => {
  assert.equal(toggleDockPopover('none', 'camera'), 'camera');
  assert.equal(toggleDockPopover('camera', 'camera'), 'none');
  assert.equal(toggleDockPopover('camera', 'atmosphere'), 'atmosphere');
  assert.equal(toggleDockPopover('atmosphere', 'spreads'), 'spreads');
});

test('camera preset groups contain all 11 unique presets cleanly split into book and room categories', () => {
  for (const list of [DESKTOP_CAMERA_PRESETS, MOBILE_CAMERA_PRESETS]) {
    assert.equal(list.length, 11);
    const ids = new Set(list.map((p) => p.id));
    assert.equal(ids.size, 11);
    const bookGroup = list.filter((p) => p.group === 'book');
    const roomGroup = list.filter((p) => p.group === 'room');
    assert.equal(bookGroup.length, 3);
    assert.equal(roomGroup.length, 8);
  }
});

test('camera and atmosphere summary labels resolve concisely in Russian', () => {
  assert.equal(getCameraPresetLabel('reading'), 'Чтение');
  assert.equal(getCameraPresetLabel('reading-left'), 'Левая');
  assert.equal(getCameraPresetLabel('window-right'), 'Окно');
  assert.equal(getCameraPresetLabel('snowglobe'), 'Шар');
  assert.equal(getCameraPresetLabel('garden'), 'Цветы');

  assert.equal(getAtmosphereSummaryLabel('lamp', 'none'), 'Лампа');
  assert.equal(getAtmosphereSummaryLabel('twilight', 'snow'), 'Сумерки · Снег');
  assert.equal(getAtmosphereSummaryLabel('daylight', 'rain'), 'День · Дождь');
});
