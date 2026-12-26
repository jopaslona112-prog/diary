import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_CAMERA_PRESETS,
  GRAPHICS_QUALITY_LABELS,
  GRAPHICS_QUALITY_ORDER,
  MOBILE_CAMERA_PRESETS,
  WEATHER_LABELS,
  getAtmosphereSummaryLabel,
  getCameraPresetLabel,
  getCameraViewHeading,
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

test('camera, room lighting, and Troy weather labels resolve concisely in Russian', () => {
  assert.equal(getCameraPresetLabel('reading'), 'Чтение');
  assert.equal(getCameraPresetLabel('reading-left'), 'Левая');
  assert.equal(getCameraPresetLabel('window-right'), 'Окно');
  assert.equal(getCameraPresetLabel('snowglobe'), 'Шар');
  assert.equal(getCameraPresetLabel('garden'), 'Цветы');
  assert.equal(getCameraPresetLabel('bird'), 'Птица');

  assert.equal(getAtmosphereSummaryLabel('lamp'), 'Лампа');
  assert.equal(getAtmosphereSummaryLabel('twilight'), 'Сумерки');
  assert.equal(getAtmosphereSummaryLabel('daylight'), 'День');

  assert.equal(WEATHER_LABELS.none, 'Ясно');
  assert.equal(WEATHER_LABELS.snow, 'Снег');
  assert.equal(WEATHER_LABELS.rain, 'Дождь');

  assert.deepEqual([...GRAPHICS_QUALITY_ORDER], ['auto', 'high', 'eco']);
  assert.equal(GRAPHICS_QUALITY_LABELS.auto, 'Авто');
  assert.equal(GRAPHICS_QUALITY_LABELS.high, 'Высокое');
  assert.equal(GRAPHICS_QUALITY_LABELS.eco, 'Эконом');
});

test('getCameraViewHeading switches smoothly between diary metadata on book views and focal headings on room views', () => {
  const spread = { title: '«Мне не больно»', subtitle: 'Рукописные развороты о кино' };

  const studio = getCameraViewHeading('studio', spread);
  assert.equal(studio.title, 'Дневник впечатлений');
  assert.equal(studio.subtitle, spread.title);
  assert.equal(studio.detail, spread.subtitle);
  assert.equal(studio.isBookView, true);

  const readingLeft = getCameraViewHeading('reading-left', spread);
  assert.equal(readingLeft.isBookView, true);
  assert.notEqual(readingLeft.transitionKey, studio.transitionKey);

  const win = getCameraViewHeading('window-right', spread);
  assert.equal(win.title, 'Зимнее окно');
  assert.equal(win.isBookView, false);
  assert.ok(win.subtitle.length > 0);

  const troy = getCameraViewHeading('troy', spread);
  assert.equal(troy.title, 'Диорама Трои');
  assert.equal(troy.isBookView, false);

  const bird = getCameraViewHeading('bird', spread);
  assert.equal(bird.title, 'Птица у окна');
  assert.equal(bird.isBookView, false);

  assert.notEqual(win.transitionKey, troy.transitionKey);
});
