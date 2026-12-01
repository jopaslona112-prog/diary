import { resolvePublicAssetUrl } from './assetUrl';
import type { PhotoAdjust } from './photoLayout';
import type { SourceQuad } from './perspectiveWarp';

export type PageFaceSpec =
  | {
      kind: 'front-cover';
      title: string;
      subtitle: string;
    }
  | {
      kind: 'back-cover';
      colophon: string;
    }
  | {
      kind: 'endpaper-front';
      owner: string;
      year: string;
    }
  | {
      kind: 'endpaper-back';
      noteTitle: string;
      lines: string[];
    }
  | {
      kind: 'title-index';
      entries: Array<{ num: string; title: string; subtitle: string; date: string }>;
    }
  | {
      kind: 'photo-full';
      imageUrl: string;
      caption: string;
      spineSide: 'left' | 'right';
      photoAdjust?: PhotoAdjust;
      sourceQuad?: SourceQuad;
      detailOverlay?: {
        imageUrl: string;
        sourceQuad: SourceQuad;
        featherPx?: number;
      };
    }
  | {
      kind: 'photo-collage';
      imageUrl: string;
      title: string;
      subtitle: string;
      quote: string;
      rating?: number;
      spineSide: 'left' | 'right';
      theme: 'dark-kraft' | 'desk-archive';
    }
  | {
      kind: 'custom-note';
      title: string;
      subtitle: string;
      quote: string;
      body: string;
      rating?: number;
      spineSide: 'left' | 'right';
      paperStyle: 'grid' | 'dark-kraft';
    };

export interface BookLeafSpec {
  id: string;
  isCover: boolean;
  isCustom?: boolean;
  customLabel?: string;
  front: PageFaceSpec; // Visible on RIGHT before turning
  back: PageFaceSpec; // Visible on LEFT after turning
}

export interface SpreadMeta {
  spreadIndex: number;
  shortLabel: string;
  title: string;
  subtitle: string;
}

export const INITIAL_LEAVES: BookLeafSpec[] = [
  {
    id: 'cover-front',
    isCover: true,
    front: {
      kind: 'front-cover',
      title: 'Дневник впечатлений',
      subtitle: 'Кино · Музыка · Коллажи · 2026',
    },
    back: {
      kind: 'endpaper-front',
      owner: 'Личный артбук',
      year: '2026',
    },
  },
  {
    id: 'leaf-1',
    isCover: false,
    front: {
      kind: 'title-index',
      entries: [
        {
          num: '01',
          title: 'Мне не больно',
          subtitle: 'Алексей Балабанов · 2006',
          date: '01.09.2026',
        },
        {
          num: '02',
          title: 'Служебный роман',
          subtitle: 'Эльдар Рязанов · Мосфильм',
          date: '21.11.2026',
        },
        {
          num: '03',
          title: 'Ольга Арефьева — «Оборотень»',
          subtitle: 'Музыкальный коллаж на крафт-бумаге',
          date: 'Осень 2026',
        },
        {
          num: '04',
          title: 'Как Борис Виан',
          subtitle: 'Пятый океан · Музыкальный коллаж',
          date: '2026',
        },
        {
          num: '05',
          title: 'Через все многоточия · Я и ты',
          subtitle: 'Звёздный рассвет темноты · Коллаж',
          date: '2026',
        },
        {
          num: '06',
          title: 'Заметки и новые страницы',
          subtitle: 'Место для ваших фото, цитат и оценок',
          date: 'Открыто',
        },
      ],
    },
    back: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261129_205054_802_39a338ca.jpg'),
      caption: 'Мне не больно · 01.09.2026',
      spineSide: 'right',
      photoAdjust: {
        rotationDeg: -1.8,
        zoom: 1.055,
        offsetX: 0.014,
        offsetY: -0.006,
      },
    },
  },
  {
    id: 'leaf-2',
    isCover: false,
    front: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261129_205051_602_209a8a81.jpg'),
      caption: 'Служебный роман · 21.11.2026',
      spineSide: 'left',
      photoAdjust: {
        rotationDeg: 0.35,
        zoom: 1.024,
        offsetX: 0.008,
        offsetY: -0.002,
      },
    },
    back: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261129_205045_021_e7bbd1b4.jpg'),
      caption: 'Ольга Арефьева — «Оборотень»',
      spineSide: 'right',
      sourceQuad: {
        topLeft: { x: 0.048, y: 0.268 },
        topRight: { x: 0.422, y: 0.166 },
        bottomRight: { x: 0.592, y: 0.765 },
        bottomLeft: { x: 0.169, y: 0.938 },
      },
    },
  },
  {
    id: 'leaf-3',
    isCover: false,
    front: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261129_205045_021_e7bbd1b4.jpg'),
      caption: '«Я обнял бы твою тень»',
      spineSide: 'left',
      sourceQuad: {
        topLeft: { x: 0.422, y: 0.166 },
        topRight: { x: 0.753, y: 0.05 },
        bottomRight: { x: 0.925, y: 0.633 },
        bottomLeft: { x: 0.592, y: 0.765 },
      },
    },
    back: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261129_231248_148_f1e4ed99.jpg'),
      caption: 'Как Борис Виан · «Ярче тысячи огней»',
      spineSide: 'right',
      sourceQuad: {
        topLeft: { x: 0.123, y: 0.181 },
        topRight: { x: 0.466, y: 0.195 },
        bottomRight: { x: 0.518, y: 0.814 },
        bottomLeft: { x: 0.146, y: 0.884 },
      },
    },
  },
  {
    id: 'leaf-4',
    isCover: false,
    front: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261129_231248_148_f1e4ed99.jpg'),
      caption: '«Сияет пятый океан!»',
      spineSide: 'left',
      sourceQuad: {
        topLeft: { x: 0.466, y: 0.195 },
        topRight: { x: 0.781, y: 0.149 },
        bottomRight: { x: 0.857, y: 0.74 },
        bottomLeft: { x: 0.518, y: 0.814 },
      },
    },
    back: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261201_220028_614_b51fb40c.jpg'),
      caption: '«Знай через звёздный рассвет темноты»',
      spineSide: 'right',
      sourceQuad: {
        topLeft: { x: 0.112, y: 0.032 },
        topRight: { x: 0.501, y: 0.118 },
        bottomRight: { x: 0.502, y: 0.891 },
        bottomLeft: { x: 0.05, y: 0.913 },
      },
      detailOverlay: {
        imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261201_220029_101_bb2eb4b7.jpg'),
        sourceQuad: {
          topLeft: { x: 1.1223, y: -0.1787 },
          topRight: { x: 1.3618, y: 0.5621 },
          bottomRight: { x: 0.0902, y: 1.0621 },
          bottomLeft: { x: -0.4498, y: 0.2791 },
        },
        featherPx: 54,
      },
    },
  },
  {
    id: 'leaf-5',
    isCover: false,
    front: {
      kind: 'photo-full',
      imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261201_220028_614_b51fb40c.jpg'),
      caption: '«Через все многоточия · Я и ты»',
      spineSide: 'left',
      sourceQuad: {
        topLeft: { x: 0.501, y: 0.118 },
        topRight: { x: 0.847, y: 0.11 },
        bottomRight: { x: 0.937, y: 0.876 },
        bottomLeft: { x: 0.502, y: 0.891 },
      },
      detailOverlay: {
        imageUrl: resolvePublicAssetUrl('assets/aistudio/IMG_20261201_220028_661_2e9904ed.jpg'),
        sourceQuad: {
          topLeft: { x: 0.3374, y: 0.1066 },
          topRight: { x: 0.9925, y: 0.2504 },
          bottomRight: { x: 0.8482, y: 1.0546 },
          bottomLeft: { x: -0.0172, y: 0.9043 },
        },
        featherPx: 54,
      },
    },
    back: {
      kind: 'custom-note',
      title: 'Страница для новых историй',
      subtitle: 'Личный дневник впечатлений · 2026',
      quote: 'Каждая новая страница — ещё один фильм, песня или вечер, который хочется сохранить.',
      body:
        'Этот разворот оставлен свободным для продолжения дневника.\n\n' +
        'Здесь постепенно будут появляться новые фильмы, музыкальные находки, цитаты, фотографии и тёплые вечерние впечатления.',
      spineSide: 'right',
      paperStyle: 'grid',
    },
  },
  {
    id: 'cover-back',
    isCover: true,
    front: {
      kind: 'endpaper-back',
      noteTitle: 'Материалы и заметки',
      lines: [
        'Бумага в клетку, крафт, тушь и маркеры',
        'Вырезки из фильмов и музыкальных обложек',
        'Личные впечатления, цитаты и оценки',
        'Продолжение следует — дневник пополняется новыми историями.',
      ],
    },
    back: {
      kind: 'back-cover',
      colophon: 'РУЧНАЯ РАБОТА · 2026',
    },
  },
];

export function buildSpreadMetas(leaves: BookLeafSpec[]): SpreadMeta[] {
  const metas: SpreadMeta[] = [];
  const total = leaves.length;

  metas.push({
    spreadIndex: 0,
    shortLabel: 'Обложка',
    title: 'Дневник впечатлений',
    subtitle: 'Тканевый переплёт · Закрытая книга',
  });

  for (let s = 1; s < total; s++) {
    if (s === 1) {
      metas.push({
        spreadIndex: 1,
        shortLabel: 'Оглавление',
        title: 'Форзац и оглавление',
        subtitle: 'Список разворотов и кинодневник',
      });
    } else if (s === 2) {
      metas.push({
        spreadIndex: 2,
        shortLabel: 'Кинодневник',
        title: '«Мне не больно» и «Служебный роман»',
        subtitle: 'Рукописные развороты о кино · 2026',
      });
    } else if (s === 3) {
      metas.push({
        spreadIndex: 3,
        shortLabel: 'Оборотень',
        title: 'Ольга Арефьева — «Оборотень»',
        subtitle: 'Музыкальный коллаж на крафт-бумаге',
      });
    } else if (s === 4) {
      metas.push({
        spreadIndex: 4,
        shortLabel: 'Борис Виан',
        title: '«Как Борис Виан»',
        subtitle: 'Ярче тысячи огней сияет пятый океан',
      });
    } else if (s === 5) {
      metas.push({
        spreadIndex: 5,
        shortLabel: 'Я и ты',
        title: '«Через все многоточия · Я и ты»',
        subtitle: 'Звёздный рассвет темноты · Коллаж',
      });
    } else if (s === 6 && leaves[s]?.isCover) {
      metas.push({
        spreadIndex: 6,
        shortLabel: 'Заметки',
        title: 'Свободная страница и заметки',
        subtitle: 'Место для продолжения дневника',
      });
    } else if (s === 6) {
      const rightLeaf = leaves[s];
      const rightName = rightLeaf?.customLabel || 'Новая страница';
      metas.push({
        spreadIndex: 6,
        shortLabel: rightName.slice(0, 14),
        title: `Заметки · ${rightName}`,
        subtitle: 'Добавленная страница в артбуке',
      });
    } else if (s === total - 1) {
      const leftLeaf = leaves[s - 1];
      const leftName = leftLeaf?.customLabel || `Стр. ${s * 2 - 2}`;
      metas.push({
        spreadIndex: s,
        shortLabel: leftName.slice(0, 14),
        title: `${leftName} · Заметки и форзац`,
        subtitle: 'Оборот добавленной страницы',
      });
    } else {
      const leftLeaf = leaves[s - 1];
      const rightLeaf = leaves[s];
      const leftTitle = leftLeaf?.customLabel || `Стр. ${s * 2 - 2}`;
      const rightTitle = rightLeaf?.customLabel || `Стр. ${s * 2 - 1}`;
      metas.push({
        spreadIndex: s,
        shortLabel: rightTitle.slice(0, 14),
        title: `${leftTitle} · ${rightTitle}`,
        subtitle: 'Пользовательский разворот',
      });
    }
  }

  metas.push({
    spreadIndex: total,
    shortLabel: 'Оборот',
    title: 'Задняя обложка',
    subtitle: 'Конец артбука · Нажмите, чтобы вернуться',
  });

  return metas;
}
