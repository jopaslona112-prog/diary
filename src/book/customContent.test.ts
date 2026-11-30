import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomLeafSpec,
  clampRating,
  validateCustomPageDraft,
  wrapTextParagraphs,
  type CustomPageDraft,
} from './customContent';

function makeEmptyDraft(): CustomPageDraft {
  return {
    title: '',
    subtitle: '',
    quote: '',
    noteBody: '',
    rating: 0,
    theme: 'grid-notebook',
    primaryPhotoUrl: null,
    secondaryPhotoUrl: null,
  };
}

test('validateCustomPageDraft rejects completely empty submissions', () => {
  const res = validateCustomPageDraft(makeEmptyDraft());
  assert.equal(res.valid, false);
  assert.ok(res.error && res.error.length > 0);
});

test('validateCustomPageDraft requires a photo for full-photo theme', () => {
  const draft = { ...makeEmptyDraft(), title: 'Только текст', theme: 'full-photo' as const };
  const res = validateCustomPageDraft(draft);
  assert.equal(res.valid, false);
});

test('validateCustomPageDraft accepts text-only note or photo+content', () => {
  const textOnly = { ...makeEmptyDraft(), title: 'Мысли об осени', noteBody: 'Тёплый вечер.' };
  assert.equal(validateCustomPageDraft(textOnly).valid, true);

  const photoDraft = { ...makeEmptyDraft(), primaryPhotoUrl: 'data:image/jpeg;base64,abc' };
  assert.equal(validateCustomPageDraft(photoDraft).valid, true);
});

test('clampRating bounds ratings to 0..10 integers', () => {
  assert.equal(clampRating(-4), 0);
  assert.equal(clampRating(7.6), 8);
  assert.equal(clampRating(15), 10);
});

test('wrapTextParagraphs wraps Cyrillic text cleanly across paragraphs', () => {
  const lines = wrapTextParagraphs('Первый длинный абзац текста\n\nВторой абзац', 15);
  assert.deepEqual(lines, ['Первый длинный', 'абзац текста', '', 'Второй абзац']);
});

test('buildCustomLeafSpec creates photo front and custom-note back when 1 photo uploaded', () => {
  const leaf = buildCustomLeafSpec(
    {
      title: 'Вечерний сеанс',
      subtitle: '29.11.2026',
      quote: 'Свет в окне',
      noteBody: 'Очень тёплый фильм и музыка.',
      rating: 9,
      theme: 'grid-notebook',
      primaryPhotoUrl: 'data:image/jpeg;base64,photo1',
      secondaryPhotoUrl: null,
    },
    'custom-1',
  );

  assert.equal(leaf.isCover, false);
  assert.equal(leaf.isCustom, true);
  assert.equal(leaf.front.kind, 'photo-collage');
  assert.equal(leaf.back.kind, 'custom-note');
  if (leaf.front.kind === 'photo-collage') {
    assert.equal(leaf.front.rating, 9);
    assert.equal(leaf.front.title, 'Вечерний сеанс');
  }
  if (leaf.back.kind === 'custom-note') {
    assert.equal(leaf.back.body, 'Очень тёплый фильм и музыка.');
    assert.equal(leaf.back.rating, 9);
  }
});

test('buildCustomLeafSpec puts second photo on back when 2 photos are uploaded', () => {
  const leaf = buildCustomLeafSpec(
    {
      title: 'Коллаж',
      subtitle: '2026',
      quote: '',
      noteBody: '',
      rating: 8,
      theme: 'dark-kraft',
      primaryPhotoUrl: 'data:image/jpeg;base64,p1',
      secondaryPhotoUrl: 'data:image/jpeg;base64,p2',
    },
    'custom-2',
  );

  assert.equal(leaf.front.kind, 'photo-collage');
  assert.equal(leaf.back.kind, 'photo-collage');
  if (leaf.back.kind === 'photo-collage') {
    assert.equal(leaf.back.imageUrl, 'data:image/jpeg;base64,p2');
    assert.equal(leaf.back.theme, 'dark-kraft');
  }
});
