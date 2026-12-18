// 단가표 열람 & 발포지봉투/신규 품목 관리자 설정 뷰

function fmt(n) {
  return Number(n || 0).toLocaleString('ko-KR');
}

export function renderAdminView(state) {
  const { data, adminTab = 'custom' } = state;
  const customProducts = data.customProducts || [];

  return `
    <div>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:20px;">
        <div class="segmented">
          <button class="${adminTab === 'custom' ? 'active' : ''}" data-admin-tab="custom">신규 품목 관리</button>
          <button class="${adminTab === 'aircap' ? 'active' : ''}" data-admin-tab="aircap">에어캡봉투 단가표</button>
          <button class="${adminTab === 'cool' ? 'active' : ''}" data-admin-tab="cool">보냉봉투 단가표</button>
          <button class="${adminTab === 'hd' ? 'active' : ''}" data-admin-tab="hd">HD · PP봉투 단가표</button>
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn-pearl" id="btn-reset-custom">커스텀 설정 초기화</button>
        </div>
      </div>

      ${adminTab === 'custom' ? renderCustomProductsAdmin(customProducts) : ''}
      ${adminTab === 'aircap' ? renderAircapTable(data) : ''}
      ${adminTab === 'cool' ? renderCoolTable(data) : ''}
      ${adminTab === 'hd' ? renderHdTable(data) : ''}
    </div>
  `;
}

function renderCustomProductsAdmin(customProducts) {
  return `
    <div style="display:grid; gap:20px;">
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <div>
            <h2 class="card-title" style="margin:0;">확장 품목 단가표 관리</h2>
            <p style="margin:4px 0 0; font-size:13px; color:var(--color-ink-muted-48);">
              추후 추가할 신규 품목의 원단폭별 R/L 단가·가공비를 등록하고 즉시 견적기에 반영합니다.
            </p>
          </div>
          <button class="btn-primary" id="btn-add-custom-product">+ 새 품목 추가</button>
        </div>

        ${customProducts
          .map(
            (prod) => `
          <div style="border:1px solid var(--color-hairline); border-radius:14px; padding:18px; margin-top:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
              <div>
                <strong style="font-size:17px;">${prod.name}</strong>
                <span style="margin-left:8px; font-size:12px; color:var(--color-ink-muted-48);">
                  롤 길이 ${prod.rollLengthM}M · LOSS ${Math.round((prod.lossRate || 0.05) * 100)}%
                </span>
              </div>
              <button class="btn-pearl" data-delete-product="${prod.id}" style="color:#c93400;">품목 삭제</button>
            </div>

            <div class="form-grid" style="margin-bottom:16px;">
              <div class="form-group">
                <label class="form-label">품목명</label>
                <input class="input" data-prod-field="name" data-prod-id="${prod.id}" value="${prod.name}" />
              </div>
              <div class="form-group">
                <label class="form-label">원단 롤 길이 (M)</label>
                <input class="input" type="number" data-prod-field="rollLengthM" data-prod-id="${prod.id}" value="${prod.rollLengthM}" />
              </div>
              <div class="form-group">
                <label class="form-label">LOSS율 (%)</label>
                <input class="input" type="number" step="0.5" data-prod-field="lossRatePct" data-prod-id="${prod.id}" value="${Math.round((prod.lossRate || 0.05) * 1000) / 10}" />
              </div>
              <div class="form-group">
                <label class="form-label">핫멜트 cm단가 (원)</label>
                <input class="input" type="number" step="0.001" data-prod-field="hotmeltCmPrice" data-prod-id="${prod.id}" value="${prod.hotmeltCmPrice ?? 0.176}" />
              </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong style="font-size:14px;">원단폭별 R/L 단가표</strong>
              <button class="btn-secondary-pill" style="padding:5px 12px; font-size:12px;" data-add-fabric-row="${prod.id}">+ 단가 행 추가</button>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>두께(T)</th>
                  <th>원단폭(cm)</th>
                  <th>R/L 단가(원)</th>
                  <th style="width:70px;"></th>
                </tr>
              </thead>
              <tbody>
                ${(prod.fabricTable || [])
                  .map(
                    (row, idx) => `
                  <tr>
                    <td><input class="input" style="height:34px;" type="number" step="0.1" data-fabric-field="thickness" data-prod-id="${prod.id}" data-row-idx="${idx}" value="${row.thickness}" /></td>
                    <td><input class="input" style="height:34px;" type="number" data-fabric-field="fabricWidth" data-prod-id="${prod.id}" data-row-idx="${idx}" value="${row.fabricWidth}" /></td>
                    <td><input class="input" style="height:34px;" type="number" data-fabric-field="rollPrice" data-prod-id="${prod.id}" data-row-idx="${idx}" value="${row.rollPrice}" /></td>
                    <td><button class="btn-pearl" style="padding:4px 10px; font-size:12px;" data-del-fabric-row="${prod.id}:${idx}">삭제</button></td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderAircapTable(data) {
  return `
    <div style="display:grid; gap:20px;">
      <div class="card">
        <h2 class="card-title">에어캡봉투 규격별 원가표 (${data.aircapPresets.length}종)</h2>
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>품명</th>
                <th>두께</th>
                <th>규격(cm)</th>
                <th class="num-col">원단폭</th>
                <th class="num-col">R/L생산</th>
                <th class="num-col">원단단가</th>
                <th class="num-col">원단가</th>
                <th class="num-col">가공비</th>
                <th class="num-col">핫멜트</th>
                <th class="num-col">원가</th>
              </tr>
            </thead>
            <tbody>
              ${data.aircapPresets
                .map(
                  (p) => `
                <tr>
                  <td>${p.name}</td>
                  <td>${p.thickness}T</td>
                  <td>${p.spec}</td>
                  <td class="num-col">${p.fabricWidth}</td>
                  <td class="num-col">${fmt(p.yieldPerRoll)}</td>
                  <td class="num-col">${fmt(p.rollPrice)}</td>
                  <td class="num-col">${fmt(p.fabricCost)}</td>
                  <td class="num-col">${fmt(p.processCost)}</td>
                  <td class="num-col">${fmt(p.hotmeltCost)}</td>
                  <td class="num-col"><strong>${fmt(p.totalCost)}</strong></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderCoolTable(data) {
  const presets = data.coolPresets || [];
  return `
    <div style="display:grid; gap:20px;">
      <div class="card">
        <h2 class="card-title">보냉봉투 규격별 원가표 (${presets.length}종)</h2>
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>품명</th>
                <th>두께</th>
                <th>규격(cm)</th>
                <th class="num-col">원단폭</th>
                <th class="num-col">R/L생산</th>
                <th class="num-col">원단단가</th>
                <th class="num-col">원단가</th>
                <th class="num-col">가공비</th>
                <th class="num-col">핫멜트</th>
                <th class="num-col">원가</th>
              </tr>
            </thead>
            <tbody>
              ${presets
                .map((p) => {
                  const fabricCost = Math.ceil(p.rollPrice / p.yieldPerRoll);
                  const totalCost = fabricCost + p.processCost + p.hotmeltCost;
                  return `
                <tr>
                  <td>${p.name}</td>
                  <td>${p.thickness}T</td>
                  <td>${p.spec}</td>
                  <td class="num-col">${p.fabricWidth}</td>
                  <td class="num-col">${fmt(p.yieldPerRoll)}</td>
                  <td class="num-col">${fmt(p.rollPrice)}</td>
                  <td class="num-col">${fmt(fabricCost)}</td>
                  <td class="num-col">${fmt(p.processCost)}</td>
                  <td class="num-col">${fmt(p.hotmeltCost)}</td>
                  <td class="num-col"><strong>${fmt(totalCost)}</strong></td>
                </tr>
              `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderHdTable(data) {
  return `
    <div style="display:grid; gap:20px;">
      <div class="card">
        <h2 class="card-title">HD택배봉투 규격별 원가표 (${data.hdPresets.length}종)</h2>
        <table class="data-table">
          <thead>
            <tr>
              <th>규격(cm)</th>
              <th class="num-col">두께</th>
              <th class="num-col">원단단가</th>
              <th class="num-col">가공비</th>
              <th class="num-col">원가 합계</th>
            </tr>
          </thead>
          <tbody>
            ${data.hdPresets
              .map(
                (p) => `
              <tr>
                <td>${p.spec}</td>
                <td class="num-col">${p.thickness}</td>
                <td class="num-col">${fmt(p.fabricCost)}</td>
                <td class="num-col">${fmt(p.processCost)}</td>
                <td class="num-col"><strong>${fmt(p.totalCost)}</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h2 class="card-title">PP봉투 타공/0.04T 원가표 (${data.ppPresets.length}종)</h2>
        <table class="data-table">
          <thead>
            <tr>
              <th>규격(cm)</th>
              <th class="num-col">원단단가</th>
              <th class="num-col">가공비</th>
              <th class="num-col">총합계</th>
            </tr>
          </thead>
          <tbody>
            ${data.ppPresets
              .map(
                (p) => `
              <tr>
                <td>${p.spec}</td>
                <td class="num-col">${fmt(p.fabricCost)}</td>
                <td class="num-col">${fmt(p.processCost)}</td>
                <td class="num-col"><strong>${fmt(p.totalCost)}</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

