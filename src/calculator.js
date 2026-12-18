// 이고다포장 원가 및 견적 계산 엔진

function round1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * 원단폭 테이블에서 정확히 일치하거나 인접한 두 폭으로 선형 보간하여 R/L 단가 산출
 */
export function lookupRollPrice(rows, thickness, targetFabricWidth) {
  const filtered = rows
    .filter((r) => Math.abs(r.thickness - thickness) < 0.001)
    .sort((a, b) => a.fabricWidth - b.fabricWidth);

  if (filtered.length === 0) return 0;

  const exact = filtered.find((r) => Math.abs(r.fabricWidth - targetFabricWidth) < 0.01);
  if (exact) return exact.rollPrice;

  if (targetFabricWidth <= filtered[0].fabricWidth) {
    return Math.round((filtered[0].rollPrice / filtered[0].fabricWidth) * targetFabricWidth);
  }
  const last = filtered[filtered.length - 1];
  if (targetFabricWidth >= last.fabricWidth) {
    return Math.round((last.rollPrice / last.fabricWidth) * targetFabricWidth);
  }

  for (let i = 0; i < filtered.length - 1; i++) {
    const a = filtered[i];
    const b = filtered[i + 1];
    if (targetFabricWidth >= a.fabricWidth && targetFabricWidth <= b.fabricWidth) {
      const ratio = (targetFabricWidth - a.fabricWidth) / (b.fabricWidth - a.fabricWidth);
      return Math.round(a.rollPrice + (b.rollPrice - a.rollPrice) * ratio);
    }
  }
  return last.rollPrice;
}

/**
 * 에어캡봉투 기본 가공비 구간 (시트 기준)
 */
export function getDefaultAircapProcessCost(width, isAdhesive) {
  if (isAdhesive) {
    if (width <= 15) return 20;
    if (width <= 25) return 25;
    if (width <= 34) return 26;
    if (width <= 38) return 27;
    return 35;
  }
  if (width < 20) return 20;
  if (width < 30) return 23;
  if (width < 35) return 26;
  if (width < 40) return 30;
  return 35;
}

/**
 * 에어캡봉투 원가 계산
 */
export function calculateAircap(input, data) {
  const {
    mode = 'preset',
    presetId,
    width = 20,
    height = 25,
    flap = 4,
    thickness = 0.04,
    isAdhesive = true,
    customProcessCost = null,
    customRollPrice = null,
  } = input;

  const rollLengthM = data.aircapConfig?.rollLengthM ?? 170;
  const lossRate = data.aircapConfig?.lossRate ?? 0.05;
  const usableCm = rollLengthM * 100 * (1 - lossRate);

  if (mode === 'preset' && presetId) {
    const preset = data.aircapPresets.find((p) => p.id === presetId);
    if (preset) {
      const rollPrice = customRollPrice !== null ? Number(customRollPrice) : preset.rollPrice;
      const fabricCost =
        customRollPrice !== null
          ? Math.ceil(rollPrice / preset.yieldPerRoll)
          : preset.fabricCost;
      const processCost =
        customProcessCost !== null ? Number(customProcessCost) : preset.processCost;
      const hotmeltCost = preset.type === 'adhesive' ? preset.hotmeltCost : 0;
      const totalCost = fabricCost + processCost + hotmeltCost;

      return {
        specLabel: `${preset.name} (${preset.spec}cm, ${preset.thickness}T)`,
        width: preset.width,
        height: preset.height,
        flap: preset.flap,
        thickness: preset.thickness,
        isAdhesive: preset.type === 'adhesive',
        fabricWidth: preset.fabricWidth,
        yieldPerRoll: preset.yieldPerRoll,
        rollPrice,
        fabricCost,
        processCost,
        hotmeltCost,
        totalCost,
        isPreset: true,
        warning:
          preset.rollPrice < 5000 && preset.fabricWidth > 50
            ? '시트 원본 단가(3,600원)가 낮게 입력된 행입니다. 필요 시 원단단가를 조정하세요.'
            : null,
      };
    }
  }

  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const f = isAdhesive ? Math.max(0, Number(flap) || 0) : 0;

  const fabricWidth = isAdhesive ? h * 2 + f + 1 : h * 2;
  const yieldPerRoll = Math.max(1, Math.round(usableCm / w));
  const rollPrice =
    customRollPrice !== null
      ? Number(customRollPrice)
      : lookupRollPrice(data.aircapRaw, thickness, fabricWidth);

  const fabricCost = Math.ceil(rollPrice / yieldPerRoll);
  const processCost =
    customProcessCost !== null
      ? Number(customProcessCost)
      : getDefaultAircapProcessCost(w, isAdhesive);

  const hotmeltItem =
    data.hotmelt.find((m) => m.name.includes('에어캡')) || data.hotmelt[0];
  const hotmeltCmPrice = hotmeltItem ? hotmeltItem.cmPrice : 0.176;
  const hotmeltCost = isAdhesive ? Math.ceil(hotmeltCmPrice * w) : 0;
  const totalCost = fabricCost + processCost + hotmeltCost;

  const specStr = isAdhesive ? `${w}×${h}+${f}` : `${w}×${h}`;
  const typeLabel = isAdhesive ? '접착식 에어캡봉투' : '비접착 에어캡봉투';

  return {
    specLabel: `${typeLabel} (${specStr}cm, ${thickness}T)`,
    width: w,
    height: h,
    flap: f,
    thickness,
    isAdhesive,
    fabricWidth,
    yieldPerRoll,
    rollPrice,
    fabricCost,
    processCost,
    hotmeltCost,
    totalCost,
    isPreset: false,
    warning: null,
  };
}

/**
 * 보냉봉투 기본 가공비 구간 (시트 기준)
 */
export function getDefaultCoolProcessCost(width, height) {
  if (width >= 55) return 30;
  if (width >= 35 || (width >= 30 && height >= 40)) return 26;
  return 20;
}

/**
 * 보냉봉투 원가 계산 (1T 은색 PET라미원단, 300M 기준)
 */
export function calculateCoolBag(input, data) {
  const {
    mode = 'preset',
    presetId,
    width = 20,
    height = 25,
    flap = 4,
    customProcessCost = null,
    customRollPrice = null,
  } = input;

  const rollLengthM = data.coolConfig?.rollLengthM ?? 300;
  const lossRate = data.coolConfig?.lossRate ?? 0.05;
  const usableCm = rollLengthM * 100 * (1 - lossRate); // 28,500cm

  if (mode === 'preset' && presetId) {
    const preset = (data.coolPresets || []).find((p) => p.id === presetId);
    if (preset) {
      const rollPrice = customRollPrice !== null ? Number(customRollPrice) : preset.rollPrice;
      const fabricCost = Math.ceil(rollPrice / preset.yieldPerRoll);
      const processCost =
        customProcessCost !== null ? Number(customProcessCost) : preset.processCost;
      const hotmeltCost = preset.hotmeltCost;
      const totalCost = fabricCost + processCost + hotmeltCost;

      const rawMatch = (data.coolRaw || []).find(
        (r) => Math.abs(r.fabricWidth - preset.fabricWidth) < 0.1
      );
      const mismatchWarn =
        rawMatch && Math.abs(rawMatch.rollPrice - preset.rollPrice) > 1000 && customRollPrice === null
          ? `시트 원본 원단단가(${preset.rollPrice.toLocaleString('ko-KR')}원)가 ${preset.fabricWidth}cm 표준 단가(${rawMatch.rollPrice.toLocaleString('ko-KR')}원)와 다릅니다. 필요 시 원단단가를 조정하세요.`
          : null;

      return {
        specLabel: `${preset.name} (${preset.spec}cm, ${preset.thickness}T)`,
        width: preset.width,
        height: preset.height,
        flap: preset.flap,
        thickness: preset.thickness,
        fabricWidth: preset.fabricWidth,
        yieldPerRoll: preset.yieldPerRoll,
        rollPrice,
        fabricCost,
        processCost,
        hotmeltCost,
        totalCost,
        isPreset: true,
        warning: mismatchWarn,
      };
    }
  }

  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const f = Math.max(0, Number(flap) || 0);

  const fabricWidth = h * 2 + f + 1;
  const yieldPerRoll = Math.max(1, Math.round(usableCm / w));
  const rollPrice =
    customRollPrice !== null
      ? Number(customRollPrice)
      : lookupRollPrice(data.coolRaw || [], 1.0, fabricWidth);

  const fabricCost = Math.ceil(rollPrice / yieldPerRoll);
  const processCost =
    customProcessCost !== null
      ? Number(customProcessCost)
      : getDefaultCoolProcessCost(w, h);

  const hotmeltCmPrice = data.coolConfig?.hotmeltCmPrice ?? 0.2133333333;
  const hotmeltCost = Math.ceil(hotmeltCmPrice * w);
  const totalCost = fabricCost + processCost + hotmeltCost;

  return {
    specLabel: `보냉봉투 1T/은색 (${w}×${h}+${f}cm)`,
    width: w,
    height: h,
    flap: f,
    thickness: 1.0,
    fabricWidth,
    yieldPerRoll,
    rollPrice,
    fabricCost,
    processCost,
    hotmeltCost,
    totalCost,
    isPreset: false,
    warning: null,
  };
}

/**
 * HD택배봉투 / PP타공봉투 원가 계산
 */
export function calculateHdOrPp(input, data) {
  const {
    category = 'hd', // 'hd' | 'pp'
    mode = 'preset',
    presetId,
    width = 30,
    height = 40,
    flap = 4,
    color = '은색',
    customProcessCost = null,
  } = input;

  const presets = category === 'pp' ? data.ppPresets : data.hdPresets;

  if (mode === 'preset' && presetId) {
    const preset = presets.find((p) => p.id === presetId);
    if (preset) {
      const processCost =
        customProcessCost !== null ? Number(customProcessCost) : preset.processCost;
      const totalCost = round1(preset.fabricCost + processCost);
      return {
        specLabel:
          category === 'hd'
            ? `HD택배봉투 ${color} (${preset.spec}cm, ${preset.thickness}T)`
            : `${preset.name}`,
        width: preset.width,
        height: preset.height,
        flap: preset.flap,
        thickness: preset.thickness,
        fabricWidth: preset.height * 2 + preset.flap,
        yieldPerRoll: null,
        rollPrice: null,
        fabricCost: preset.fabricCost,
        processCost,
        hotmeltCost: 0,
        totalCost,
        isPreset: true,
        warning: null,
      };
    }
  }

  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const f = Math.max(0, Number(flap) || 0);
  const area = w * (h * 2 + f);

  // 시트 데이터 기반 면적 단가 계수 (HD 0.065mm ≈ 0.0161, PP 0.04T ≈ 0.01025)
  const areaFactor = category === 'pp' ? 0.01025 : 0.0161;
  const processFactor = category === 'pp' ? 0.25 : 0.35;

  const fabricCost = round1(area * areaFactor);
  const processCost =
    customProcessCost !== null ? Number(customProcessCost) : round1(w * processFactor);
  const totalCost = round1(fabricCost + processCost);

  return {
    specLabel:
      category === 'hd'
        ? `HD택배봉투 ${color} (${w}×${h}+${f}cm)`
        : `PP봉투 타공/0.04T (${w}×${h}+${f}cm)`,
    width: w,
    height: h,
    flap: f,
    thickness: category === 'pp' ? 0.04 : 65,
    fabricWidth: h * 2 + f,
    yieldPerRoll: null,
    rollPrice: null,
    fabricCost,
    processCost,
    hotmeltCost: 0,
    totalCost,
    isPreset: false,
    warning: null,
  };
}

/**
 * 발포지봉투 및 추후 등록 커스텀 품목 원가 계산
 */
export function calculateCustomProduct(product, input) {
  const {
    width = 20,
    height = 25,
    flap = product.defaultFlap ?? 4,
    thickness = product.fabricTable?.[0]?.thickness ?? 0.5,
    isAdhesive = product.hasHotmelt ?? true,
    customProcessCost = null,
    customRollPrice = null,
  } = input;

  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const f = isAdhesive ? Math.max(0, Number(flap) || 0) : 0;

  const rollLengthM = product.rollLengthM ?? 150;
  const lossRate = product.lossRate ?? 0.05;
  const usableCm = rollLengthM * 100 * (1 - lossRate);

  const fabricWidth = isAdhesive ? h * 2 + f + 1 : h * 2;
  const yieldPerRoll = Math.max(1, Math.round(usableCm / w));
  const rollPrice =
    customRollPrice !== null
      ? Number(customRollPrice)
      : lookupRollPrice(product.fabricTable || [], Number(thickness), fabricWidth);

  const fabricCost = Math.ceil(rollPrice / yieldPerRoll);

  let defaultProcess = 25;
  const rules = (product.processCostRules || []).slice().sort((a, b) => a.maxWidth - b.maxWidth);
  for (const r of rules) {
    if (w <= r.maxWidth) {
      defaultProcess = r.cost;
      break;
    }
  }
  const processCost = customProcessCost !== null ? Number(customProcessCost) : defaultProcess;
  const hotmeltCost = isAdhesive && product.hasHotmelt ? Math.ceil((product.hotmeltCmPrice ?? 0.176) * w) : 0;
  const totalCost = fabricCost + processCost + hotmeltCost;

  const specStr = isAdhesive ? `${w}×${h}+${f}` : `${w}×${h}`;
  return {
    specLabel: `${product.name} (${specStr}cm, ${thickness}T)`,
    width: w,
    height: h,
    flap: f,
    thickness,
    isAdhesive,
    fabricWidth,
    yieldPerRoll,
    rollPrice,
    fabricCost,
    processCost,
    hotmeltCost,
    totalCost,
    isPreset: false,
    warning: null,
  };
}

/**
 * 원가 -> 판매가, 수량 합계, VAT 계산
 */
export function calculatePricing({
  unitCost,
  marginRate = 25,
  overrideUnitPrice = null,
  quantity = 1000,
  vatIncluded = true,
}) {
  const safeCost = Math.max(0, Number(unitCost) || 0);
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const clampedMargin = Math.min(95, Math.max(0, Number(marginRate) || 0));

  let unitPrice;
  if (overrideUnitPrice !== null && overrideUnitPrice !== '' && !Number.isNaN(Number(overrideUnitPrice))) {
    unitPrice = Math.max(0, Number(overrideUnitPrice));
  } else {
    unitPrice = Math.ceil(safeCost / (1 - clampedMargin / 100));
  }

  const effectiveMarginRate =
    unitPrice > 0 ? round1(((unitPrice - safeCost) / unitPrice) * 100) : 0;

  const supplyTotal = Math.round(unitPrice * qty);
  const vatAmount = Math.round(supplyTotal * 0.1);
  const grandTotal = vatIncluded ? supplyTotal + vatAmount : supplyTotal;
  const totalProfit = Math.round((unitPrice - safeCost) * qty);

  return {
    unitCost: safeCost,
    unitPrice,
    effectiveMarginRate,
    quantity: qty,
    supplyTotal,
    vatAmount,
    grandTotal,
    vatIncluded,
    totalProfit,
  };
}

