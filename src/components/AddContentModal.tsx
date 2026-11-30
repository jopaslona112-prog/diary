import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Star, Trash2, Upload, X } from 'lucide-react';
import type { BookLeafSpec } from '../book/bookData';
import {
  buildCustomLeafSpec,
  validateCustomPageDraft,
  type CustomPageDraft,
  type CustomPaperTheme,
} from '../book/customContent';
import { fileToOptimizedDataUrl } from '../book/customStorage';

interface AddContentModalProps {
  open: boolean;
  customLeaves: Array<{ spec: BookLeafSpec; spreadIndex: number }>;
  onClose: () => void;
  onCreateLeaf: (spec: BookLeafSpec) => void;
  onJumpToSpread: (spreadIndex: number) => void;
  onRemoveCustomLeaf: (id: string) => void;
}

const THEME_OPTIONS: Array<{ id: CustomPaperTheme; label: string }> = [
  { id: 'grid-notebook', label: 'Клетка' },
  { id: 'dark-kraft', label: 'Крафт' },
  { id: 'full-photo', label: 'Без полей' },
];

function getTodayFormatted(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export const AddContentModal: React.FC<AddContentModalProps> = ({
  open,
  customLeaves,
  onClose,
  onCreateLeaf,
  onJumpToSpread,
  onRemoveCustomLeaf,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState(getTodayFormatted);
  const [quote, setQuote] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [rating, setRating] = useState<number>(0);
  const [theme, setTheme] = useState<CustomPaperTheme>('grid-notebook');
  const [primaryPhotoUrl, setPrimaryPhotoUrl] = useState<string | null>(null);
  const [secondaryPhotoUrl, setSecondaryPhotoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);

  const primaryInputRef = useRef<HTMLInputElement | null>(null);
  const secondaryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resetForm = () => {
    setTitle('');
    setSubtitle(getTodayFormatted());
    setQuote('');
    setNoteBody('');
    setRating(0);
    setTheme('grid-notebook');
    setPrimaryPhotoUrl(null);
    setSecondaryPhotoUrl(null);
    setError(null);
  };

  const handlePrimaryFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setLoadingPhoto(true);
    try {
      const firstUrl = await fileToOptimizedDataUrl(files[0]);
      setPrimaryPhotoUrl(firstUrl);
      if (!title.trim()) {
        const inferred = files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (inferred && !/^IMG\s*\d+/i.test(inferred)) {
          setTitle(inferred.slice(0, 34));
        }
      }
      if (files.length > 1) {
        const secondUrl = await fileToOptimizedDataUrl(files[1]);
        setSecondaryPhotoUrl(secondUrl);
      }
    } catch {
      setError('Не удалось загрузить изображение. Попробуйте другой файл.');
    } finally {
      setLoadingPhoto(false);
    }
  };

  const handleSecondaryFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setLoadingPhoto(true);
    try {
      const url = await fileToOptimizedDataUrl(files[0]);
      setSecondaryPhotoUrl(url);
    } catch {
      setError('Не удалось загрузить второе изображение.');
    } finally {
      setLoadingPhoto(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const draft: CustomPageDraft = {
      title,
      subtitle,
      quote,
      noteBody,
      rating,
      theme,
      primaryPhotoUrl,
      secondaryPhotoUrl,
    };

    const validation = validateCustomPageDraft(draft);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    const leafSpec = buildCustomLeafSpec(draft, `custom-${Date.now()}`);
    onCreateLeaf(leafSpec);
    resetForm();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#0c0806]/82 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-page-dialog-title"
        className="w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[90vh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-[#1b1411] border-t sm:border border-[#e7dac7]/18 shadow-2xl text-[#f3ece2]"
      >
        {/* Mobile grab indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-[#e7dac7]/25" />
        </div>

        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4 border-b border-[#e7dac7]/12 shrink-0">
          <div className="min-w-0">
            <h2
              id="add-page-dialog-title"
              className="font-editorial text-xl sm:text-2xl font-semibold text-[#f5eee4] leading-tight"
            >
              Новая страница в дневнике
            </h2>
            <p className="text-[11px] sm:text-xs text-[#b7a896] mt-0.5">
              Загрузите 1–2 фото и добавьте подпись, цитату, заметку и оценку
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно добавления страницы"
            className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-xl sm:rounded-lg bg-[#281e19] hover:bg-[#352822] text-[#dfd3c3] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
            {/* Left Column: Photo Uploads */}
            <div className="md:col-span-5 space-y-3">
              <div>
                <span className="block text-xs font-medium text-[#d8cbb9] mb-1.5">
                  Фото на страницу
                </span>
                <input
                  ref={primaryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  aria-label="Выбрать основное фото для страницы"
                  onChange={(e) => {
                    void handlePrimaryFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {primaryPhotoUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#e7dac7]/18 bg-[#120d0a] aspect-[4/3]">
                    <img
                      src={primaryPhotoUrl}
                      alt="Предпросмотр основного фото"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent">
                      <button
                        type="button"
                        onClick={() => primaryInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-md bg-[#1b1411]/90 text-[11px] font-medium text-[#f3ece2] hover:bg-[#2a201b] transition-colors"
                      >
                        Заменить
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrimaryPhotoUrl(null)}
                        aria-label="Убрать основное фото"
                        className="px-2.5 py-1 rounded-md bg-[#1b1411]/90 text-[11px] font-medium text-[#e8a8a8] hover:bg-[#3a1f1f] transition-colors"
                      >
                        Убрать
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => primaryInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handlePrimaryFiles(e.dataTransfer.files);
                    }}
                    className="w-full aspect-[4/3] rounded-xl border border-dashed border-[#d4ad5a]/40 bg-[#140e0b] hover:bg-[#221914] hover:border-[#d4ad5a]/75 flex flex-col items-center justify-center gap-2 px-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
                  >
                    <Upload className="w-5 h-5 text-[#d4ad5a]" aria-hidden="true" />
                    <span className="text-xs font-medium text-[#ede3d5]">
                      {loadingPhoto ? 'Обработка фото...' : 'Выбрать 1 или 2 фото'}
                    </span>
                    <span className="text-[11px] text-[#9b8c7c]">
                      JPG, PNG или WebP · можно перетащить
                    </span>
                  </button>
                )}
              </div>

              {/* Optional Second Photo for Back Side of Leaf */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-[#d8cbb9]">
                    Второе фото на оборот
                  </span>
                  <span className="text-[11px] text-[#9b8c7c]">опционально</span>
                </div>
                <input
                  ref={secondaryInputRef}
                  type="file"
                  accept="image/*"
                  aria-label="Выбрать второе фото на оборот листа"
                  onChange={(e) => {
                    void handleSecondaryFile(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {secondaryPhotoUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#e7dac7]/18 bg-[#120d0a] h-24">
                    <img
                      src={secondaryPhotoUrl}
                      alt="Предпросмотр фото на оборот"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 flex items-end justify-between p-2 bg-gradient-to-t from-black/80 via-black/30 to-transparent">
                      <button
                        type="button"
                        onClick={() => secondaryInputRef.current?.click()}
                        className="px-2 py-1 rounded bg-[#1b1411]/90 text-[11px] font-medium text-[#f3ece2] hover:bg-[#2a201b]"
                      >
                        Заменить
                      </button>
                      <button
                        type="button"
                        onClick={() => setSecondaryPhotoUrl(null)}
                        aria-label="Убрать фото с оборота"
                        className="px-2 py-1 rounded bg-[#1b1411]/90 text-[11px] font-medium text-[#e8a8a8] hover:bg-[#3a1f1f]"
                      >
                        Убрать
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => secondaryInputRef.current?.click()}
                    className="w-full h-14 rounded-xl border border-[#e7dac7]/14 bg-[#140e0b] hover:bg-[#221914] px-3 flex items-center gap-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#d4ad5a]"
                  >
                    <ImagePlus className="w-4 h-4 text-[#95c623] shrink-0" aria-hidden="true" />
                    <span className="text-xs text-[#bfb1a0]">
                      Добавить фото на оборот (иначе там будет заметка)
                    </span>
                  </button>
                )}
              </div>

              {/* Paper Theme Selector */}
              <div>
                <span className="block text-xs font-medium text-[#d8cbb9] mb-1.5">
                  Оформление бумаги
                </span>
                <div
                  role="group"
                  aria-label="Оформление бумаги"
                  className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#140e0b] border border-[#e7dac7]/10"
                >
                  {THEME_OPTIONS.map((opt) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTheme(opt.id)}
                        className={`h-8 px-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                          active
                            ? 'bg-[#652a84] text-[#faf5ff]'
                            : 'text-[#bfb1a0] hover:text-[#f3ece2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Title, Subtitle, Quote, Note Body, Rating */}
            <div className="md:col-span-7 space-y-3.5">
              <div>
                <label htmlFor="custom-page-title" className="block text-xs font-medium text-[#d8cbb9] mb-1">
                  Заголовок страницы
                </label>
                <input
                  id="custom-page-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={48}
                  placeholder="Например: «Брат» или «Осенняя прогулка»"
                  className="w-full h-11 sm:h-10 px-3 rounded-lg bg-[#140e0b] border border-[#e7dac7]/16 text-base sm:text-sm text-[#f5eee4] placeholder:text-[#7c6e60] focus:outline-none focus:border-[#d4ad5a]"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-page-subtitle"
                  className="block text-xs font-medium text-[#d8cbb9] mb-1"
                >
                  Дата или подзаголовок
                </label>
                <input
                  id="custom-page-subtitle"
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  maxLength={60}
                  placeholder="29.11.2026 · Фильм / Музыка"
                  className="w-full h-11 sm:h-10 px-3 rounded-lg bg-[#140e0b] border border-[#e7dac7]/16 text-base sm:text-sm text-[#f5eee4] placeholder:text-[#7c6e60] focus:outline-none focus:border-[#d4ad5a]"
                />
              </div>

              <div>
                <label htmlFor="custom-page-quote" className="block text-xs font-medium text-[#d8cbb9] mb-1">
                  Цитата или короткая подпись
                </label>
                <input
                  id="custom-page-quote"
                  type="text"
                  value={quote}
                  onChange={(e) => {
                    setQuote(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={90}
                  placeholder="Запоминающаяся строка или настроение"
                  className="w-full h-11 sm:h-10 px-3 rounded-lg bg-[#140e0b] border border-[#e7dac7]/16 text-base sm:text-sm text-[#f5eee4] placeholder:text-[#7c6e60] focus:outline-none focus:border-[#d4ad5a]"
                />
              </div>

              <div>
                <label htmlFor="custom-page-note" className="block text-xs font-medium text-[#d8cbb9] mb-1">
                  Заметка на страницу / оборот
                </label>
                <textarea
                  id="custom-page-note"
                  rows={3}
                  value={noteBody}
                  onChange={(e) => {
                    setNoteBody(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={600}
                  placeholder="Ваши впечатления, мысли о фильме, треке или событии..."
                  className="w-full p-3 rounded-lg bg-[#140e0b] border border-[#e7dac7]/16 text-base sm:text-sm text-[#f5eee4] placeholder:text-[#7c6e60] resize-none focus:outline-none focus:border-[#d4ad5a]"
                />
              </div>

              {/* 10-Star Rating Selector matching user's journal aesthetic */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-[#d8cbb9]">
                    Оценка в звёздах
                  </span>
                  <span className="text-xs text-[#b7a896] tabular-nums">
                    {rating > 0 ? `${rating} / 10` : 'Без оценки'}
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:flex sm:items-center gap-1.5 sm:gap-1 sm:flex-wrap">
                  {Array.from({ length: 10 }, (_, i) => {
                    const value = i + 1;
                    const filled = value <= rating;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-label={`Поставить оценку ${value} из 10`}
                        aria-pressed={rating === value}
                        onClick={() => setRating(rating === value ? 0 : value)}
                        className={`h-9 sm:w-7 sm:h-7 rounded-lg sm:rounded-md inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#d4ad5a] ${
                          filled
                            ? 'bg-[#35281a] text-[#d4ad5a]'
                            : 'bg-[#140e0b] text-[#6d5f52] hover:text-[#bfb1a0]'
                        }`}
                      >
                        <Star
                          className="w-4 h-4 sm:w-3.5 sm:h-3.5"
                          fill={filled ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                  {rating > 0 && (
                    <button
                      type="button"
                      onClick={() => setRating(0)}
                      className="col-span-5 sm:col-span-1 sm:ml-1 px-2 h-8 sm:h-7 rounded-md text-xs sm:text-[11px] text-[#a79886] hover:text-[#f3ece2] hover:bg-[#281e19] transition-colors"
                    >
                      Сбросить оценку
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

            {/* Validation Error */}
            {error && (
              <p
                role="alert"
                className="rounded-lg bg-[#3a1c1c] border border-[#e07a7a]/35 px-3.5 py-2.5 text-xs text-[#f8d0d0]"
              >
                {error}
              </p>
            )}

            {/* Manage previously added custom leaves */}
            {customLeaves.length > 0 && (
              <div className="pt-3 border-t border-[#e7dac7]/10">
                <h3 className="text-xs font-medium text-[#b7a896] mb-2">
                  Добавленные вами страницы ({customLeaves.length})
                </h3>
                <ul className="space-y-1.5">
                  {customLeaves.map(({ spec, spreadIndex }) => {
                    const label = spec.customLabel || 'Новая страница';
                    return (
                      <li
                        key={spec.id}
                        className="flex items-center justify-between gap-3 rounded-lg bg-[#140e0b] px-3 py-2 border border-[#e7dac7]/10"
                      >
                        <span className="text-xs text-[#ede3d5] truncate">{label}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToSpread(spreadIndex);
                              onClose();
                            }}
                            className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded bg-[#281e19] hover:bg-[#352822] text-xs sm:text-[11px] font-medium text-[#e8dccb] transition-colors"
                          >
                            Открыть
                          </button>
                          <button
                            type="button"
                            aria-label={`Удалить страницу «${label}»`}
                            onClick={() => onRemoveCustomLeaf(spec.id)}
                            className="inline-flex items-center justify-center w-8 h-8 sm:w-7 sm:h-7 rounded bg-[#2a1919] hover:bg-[#412121] text-[#e5a2a2] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* Sticky Bottom Action Bar */}
          <div
            className="flex items-center justify-end gap-2.5 px-4 py-3 sm:px-6 sm:py-3.5 border-t border-[#e7dac7]/12 bg-[#1b1411] shrink-0"
            style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
          >
            <button
              type="button"
              onClick={onClose}
              className="h-11 sm:h-10 px-4 rounded-xl sm:rounded-lg bg-[#281e19] hover:bg-[#352822] text-xs font-medium text-[#ede3d5] transition-colors whitespace-nowrap"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={loadingPhoto}
              className="flex-1 sm:flex-none h-11 sm:h-10 px-5 rounded-xl sm:rounded-lg bg-[#d4ad5a] hover:bg-[#e1bc6c] disabled:opacity-50 text-xs font-semibold text-[#1a120d] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f5eee4]"
            >
              Добавить в книгу
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
