// Google Sheets 실시간 CSV/GViz 동기화 유틸리티

function parseCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCsv(text) {
  return text
    .split(/\r?\n/)
    .map((line) => parseCsvLine(line));
}

function toNum(v) {
  if (v === undefined || v === null || v === '') return 0;
  const n = Number(String(v).replace(/,/g, '').trim());
  return Number.isNaN(n) ? 0 : n;
}

function parseDim(str) {
  if (!str) return null;
  const clean = String(str).replace(/×/g, 'x').replace(/\*/g, 'x').replace(/\s+/g, '');
  const m = clean.match(/(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(?:\+(\d+(?:\.\d+)?))?/);
  if (!m) return null;
  return {
    width: Number(m[1]),
    height: Number(m[2]),
    flap: m[3] ? Number(m[3]) : 0,
  };
}

async function fetchSheetCsvByName(sheetId, sheetName) {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`시트(${sheetName}) 불러오기 실패: HTTP ${res.status}`);
  }
  const text = await res.text();
  return parseCsv(text);
}

/**
 * 구글 시트 5개 탭을 실시간으로 읽어 앱 데이터 구조로 변환
 */
export async function syncFromGoogleSheets(baseData) {
  const sheetId = baseData.sheetId;
  const [rawRows, sizeRows, hdRows, coolRawRows, coolSizeRows] = await Promise.all([
    fetchSheetCsvByName(sheetId, '에어캡봉투 원단가'),
    fetchSheetCsvByName(sheetId, '에어캡봉투 사이즈'),
    fetchSheetCsvByName(sheetId, 'HD택배봉투'),
    fetchSheetCsvByName(sheetId, '보냉봉투 원단가').catch(() => []),
    fetchSheetCsvByName(sheetId, '보냉봉투 사이즈').catch(() => []),
  ]);

  // 1. 에어캡봉투 원단가 & 핫멜트 파싱
  const aircapRaw = [];
  const hotmelt = [];
  let inHotmelt = false;

  for (const cols of rawRows) {
    const colB = cols[1] || '';
    const colC = cols[2] || '';
    if (colB === '핫멜트') {
      inHotmelt = true;
      continue;
    }
    if (!inHotmelt && colC === '에어캡원단') {
      const lengthM = toNum(cols[5]) || 170;
      const rollPrice = toNum(cols[8]);
      aircapRaw.push({
        name: colB,
        thickness: toNum(cols[3]),
        fabricWidth: toNum(cols[4]),
        lengthM,
        color: cols[6] || '투명',
        rollPrice,
        cmPrice: toNum(cols[9]) || (lengthM ? rollPrice / (lengthM * 100) : 0),
      });
    } else if (inHotmelt && colB && toNum(cols[3]) > 0) {
      const lengthM = toNum(cols[2]) || 750;
      const rollPrice = toNum(cols[3]);
      hotmelt.push({
        name: colB,
        lengthM,
        rollPrice,
        cmPrice: toNum(cols[4]) || rollPrice / (lengthM * 100),
      });
    }
  }

  // 2. 에어캡봉투 사이즈 파싱
  const aircapPresets = [];
  sizeRows.forEach((cols, idx) => {
    const name = cols[1] || '';
    if (!name || name === '품명') return;
    const dim = parseDim(cols[3]);
    if (!dim) return;
    const isAdhesive = name.includes('접착식');
    aircapPresets.push({
      id: `aircap-sync-${idx}`,
      name,
      type: isAdhesive ? 'adhesive' : 'non-adhesive',
      thickness: toNum(cols[2]),
      spec: cols[3],
      width: dim.width,
      height: dim.height,
      flap: dim.flap,
      fabricWidth: toNum(cols[4]),
      yieldPerRoll: toNum(cols[5]),
      rollPrice: toNum(cols[6]),
      fabricCost: toNum(cols[7]),
      processCost: toNum(cols[8]),
      hotmeltCost: isAdhesive ? toNum(cols[9]) : 0,
      totalCost: isAdhesive ? toNum(cols[10]) : toNum(cols[9]),
    });
  });

  // 3. HD택배봉투 & PP봉투 파싱
  const ppPresets = [];
  const hdPresets = [];
  hdRows.forEach((cols, idx) => {
    const colB = cols[1] || '';
    const colC = cols[2] || '';
    const colD = cols[3] || '';
    if (colB.includes('PP봉투') && parseDim(colC)) {
      const dim = parseDim(colC);
      ppPresets.push({
        id: `pp-sync-${idx}`,
        name: `${colB} (${colC})`,
        category: 'pp',
        spec: colC,
        width: dim.width,
        height: dim.height,
        flap: dim.flap,
        thickness: 0.04,
        fabricCost: Math.round(toNum(cols[3]) * 100) / 100,
        processCost: Math.round(toNum(cols[4]) * 100) / 100,
        totalCost: Math.round(toNum(cols[5]) * 100) / 100,
      });
    } else if (toNum(colC) >= 50 && parseDim(colD)) {
      const dim = parseDim(colD);
      hdPresets.push({
        id: `hd-sync-${idx}`,
        name: `HD택배봉투 (${colD})`,
        category: 'hd',
        spec: colD,
        width: dim.width,
        height: dim.height,
        flap: dim.flap,
        thickness: toNum(colC),
        fabricCost: Math.round(toNum(cols[4]) * 100) / 100,
        processCost: Math.round(toNum(cols[5]) * 100) / 100,
        totalCost: Math.round(toNum(cols[6]) * 100) / 100,
      });
    }
  });

  // 4. 보냉봉투 원단가 & 사이즈 파싱
  const coolRaw = [];
  for (const cols of coolRawRows) {
    const colB = cols[1] || '';
    const colC = cols[2] || '';
    if (colC.includes('보냉') && toNum(cols[4]) > 0) {
      const lengthM = toNum(cols[5]) || 300;
      const rollPrice = toNum(cols[8]);
      coolRaw.push({
        name: colB,
        thickness: 1.0,
        rawThickness: toNum(cols[3]),
        fabricWidth: toNum(cols[4]),
        lengthM,
        color: cols[6] || '은색',
        rollPrice,
        mPrice: toNum(cols[9]) || (lengthM ? rollPrice / lengthM : 0),
      });
    }
  }

  const coolPresets = [];
  coolSizeRows.forEach((cols, idx) => {
    const name = cols[0] || '';
    if (!name || name === '품명') return;
    const dim = parseDim(cols[2]);
    if (!dim) return;
    coolPresets.push({
      id: `cool-sync-${idx}`,
      name,
      thickness: toNum(cols[1]) || 1.0,
      spec: cols[2],
      width: dim.width,
      height: dim.height,
      flap: dim.flap,
      fabricWidth: toNum(cols[3]),
      yieldPerRoll: toNum(cols[4]),
      rollPrice: toNum(cols[5]),
      fabricCost: toNum(cols[6]),
      processCost: toNum(cols[7]),
      hotmeltCost: toNum(cols[8]),
      totalCost: toNum(cols[9]),
    });
  });

  return {
    ...baseData,
    aircapRaw: aircapRaw.length ? aircapRaw : baseData.aircapRaw,
    hotmelt: hotmelt.length ? hotmelt : baseData.hotmelt,
    aircapPresets: aircapPresets.length ? aircapPresets : baseData.aircapPresets,
    coolRaw: coolRaw.length ? coolRaw : baseData.coolRaw,
    coolPresets: coolPresets.length ? coolPresets : baseData.coolPresets,
    ppPresets: ppPresets.length ? ppPresets : baseData.ppPresets,
    hdPresets: hdPresets.length ? hdPresets : baseData.hdPresets,
    lastSyncedAt: new Date().toISOString(),
  };
}

