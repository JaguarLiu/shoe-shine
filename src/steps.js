export const STEPS = [
  {
    id: 'dry-brush',
    index: 0,
    shortName: '乾刷',
    toolLabel: '馬毛刷',
    svgIcon: `<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="5" rx="2.5"/><path d="M6 11v6M9 11v6M12 11v6M15 11v6M18 11v6"/></svg>`,
    title: '馬毛刷乾刷除塵',
    subtitle: 'Dry Brush',
    description: '在鞋面來回刷動，清除表面乾涸灰塵與車縫細縫髒污',
    toolType: 'dryBrush',
    requiresDip: null,
    brushRadius: 0.095,
    brushStrength: 0.44
  },
  {
    id: 'foam-scrub',
    index: 1,
    shortName: '泡沫',
    toolLabel: '泡沫刷',
    svgIcon: `<svg viewBox="0 0 24 24"><circle cx="9" cy="14" r="4"/><circle cx="15.5" cy="10" r="3"/><circle cx="14.5" cy="16.5" r="2"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>`,
    title: '清潔泡沫刷洗起泡',
    subtitle: 'Foam Scrub',
    description: '先沾右側泡沫碗再刷鞋！刷頭泡沫消耗完時需再重沾泡沫',
    toolType: 'foamBrush',
    requiresDip: 'foam',
    brushRadius: 0.095,
    brushStrength: 0.52
  },
  {
    id: 'blade-scrape',
    index: 2,
    shortName: '藍波刀',
    toolLabel: '藍波刀',
    svgIcon: `<svg viewBox="0 0 24 24"><path d="M4 19l4.5-4.5M7 13l4 4M10 14l8.5-8.5c1.2-1.2 2-2.5 1.5-3-1.2 1.2-2.5 1.3-3.5 1.3l-1-1-1 1-1-1-1 1-1-1-4 4"/><path d="M11 16l8-6c1-.8 1.5-2 1.2-4.5"/></svg>`,
    title: '藍波刀刮除泡沫',
    subtitle: 'Bowie Scrape',
    description: '用藍波刀刀鋒順著鞋面俐落滑過，刮除髒污泡沫與舊蠟',
    toolType: 'scraper',
    requiresDip: null,
    brushRadius: 0.105,
    brushStrength: 0.85
  },
  {
    id: 'hairdryer',
    index: 3,
    shortName: '吹風',
    toolLabel: '吹風機',
    svgIcon: `<svg viewBox="0 0 24 24"><path d="M4 9a4 4 0 0 1 4-4h7l4 2v4l-4 2H8a4 4 0 0 1-4-4z"/><path d="M8 13l-1 6h3l1-6"/><path d="M21 7.5h1.5M21 10.5h1.5"/></svg>`,
    title: '吹風機暖風烘乾',
    subtitle: 'Blow Dry',
    description: '移動吹風機均勻烘乾微濕皮革，恢復乾爽霧面準備上油',
    toolType: 'hairdryer',
    requiresDip: null,
    brushRadius: 0.125,
    brushStrength: 0.48
  },
  {
    id: 'apply-cream',
    index: 4,
    shortName: '上油',
    toolLabel: '鞋油刷',
    svgIcon: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="9" rx="7" ry="3.2"/><path d="M5 9v6c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2V9"/><path d="M9.5 9.2c1 .5 4 .5 5 0"/></svg>`,
    title: '塗抹干邑滋養鞋油',
    subtitle: 'Apply Cream',
    description: '先沾右側鞋油罐再塗鞋！鞋油用完時需再重沾才能繼續上色',
    toolType: 'creamDauber',
    requiresDip: 'cream',
    brushRadius: 0.092,
    brushStrength: 0.50
  },
  {
    id: 'buff-shine',
    index: 5,
    shortName: '拋光',
    toolLabel: '拋光布',
    svgIcon: `<svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7L12 3z"/><path d="M18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/></svg>`,
    title: '拋光布高速打亮',
    subtitle: 'Mirror Buff',
    description: '快速來回拋光鞋面釋放鏡面反光，滿意後點「完成驗收」看評分！',
    toolType: 'buffCloth',
    requiresDip: null,
    brushRadius: 0.105,
    brushStrength: 0.38
  }
];

/**
 * 4-tier evaluation based on overall completion score (0..100):
 * 1. <= 25: 門外漢
 * 2. 26-50: 擦鞋童
 * 3. 51-70: 店員
 * 4. 71-100: 職人
 */
export function getRatingTier(score) {
  if (score <= 25) {
    return {
      key: 'novice',
      title: '門外漢',
      comment: '好像只是隨手摸了幾下，灰塵跟刮痕都還在喔！記得泡沫與鞋油都要沾滿再細刷。'
    };
  }
  if (score <= 50) {
    return {
      key: 'apprentice',
      title: '擦鞋童',
      comment: '已經有模有樣了，但部分區域或步驟還有遺漏，用完泡沫和鞋油記得多沾幾次！'
    };
  }
  if (score <= 70) {
    return {
      key: 'clerk',
      title: '店員',
      comment: '相當俐落的門市水準！整雙鞋煥然一新，再把邊角細節打磨得更均勻就直逼職人了。'
    };
  }
  return {
    key: 'artisan',
    title: '職人',
    comment: '手藝爐火純青！每個步驟都紮實到位，皮革呈現深邃飽滿的頂級鏡面光澤！'
  };
}
