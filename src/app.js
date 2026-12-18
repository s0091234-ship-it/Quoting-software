import { INITIAL_DATA } from './initialData.js';
import {
  calculateAircap,
  calculateCoolBag,
  calculateHdOrPp,
  calculateCustomProduct,
  calculatePricing,
} from './calculator.js';
import { syncFromGoogleSheets } from './sheets.js';
import {
  DEFAULT_SUPPLIER_INFO,
  renderQuoteModal,
  renderQuoteDoc,
  buildShareText,
} from './quoteModal.js';
import {
  renderEstimatePage,
  renderEstimateDashboardInner,
  renderEmailModal,
  buildDefaultEmailDraft,
  downloadQuotePdf,
  calcCartRow,
  runBusinessCertOCR,
} from './estimateView.js?v=20261207';
import { renderAdminView } from './adminView.js';

const STORAGE_KEY_CUSTOM = 'igoda_custom_products_v1';
const STORAGE_KEY_CART = 'igoda_quote_cart_v1';
const STORAGE_KEY_SUPPLIER = 'igoda_supplier_info_v1';

function loadSupplierInfo() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SUPPLIER);
    if (raw) return { ...DEFAULT_SUPPLIER_INFO, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_SUPPLIER_INFO };
}

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

function loadCustomProducts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((p) => p.id !== 'foam-bag') : [];
    }
  } catch {}
  return structuredClone(INITIAL_DATA.customProducts);
}

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CART);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

const state = {
  data: {
    ...INITIAL_DATA,
    customProducts: loadCustomProducts(),
  },
  activePage: 'quote', // 'quote' | 'admin'
  adminTab: 'custom',
  selectedCategory: 'aircap', // 'aircap' | 'hd' | 'pp' | custom product id
  syncStatus: '내장 단가표 로드됨',
  isSyncing: false,
  toastMsg: '',

  // 입력 폼 상태
  form: {
    // 에어캡
    aircapMode: 'preset', // 'preset' | 'custom'
    aircapTypeFilter: 'adhesive', // 'adhesive' | 'non-adhesive'
    aircapThicknessFilter: 0.04,
    aircapPresetId: INITIAL_DATA.aircapPresets.find((p) => p.type === 'adhesive')?.id || INITIAL_DATA.aircapPresets[0]?.id,
    // 보냉봉투
    coolMode: 'preset', // 'preset' | 'custom'
    coolPresetId: INITIAL_DATA.coolPresets?.[0]?.id,
    // HD / PP
    hdMode: 'preset',
    hdPresetId: INITIAL_DATA.hdPresets[0]?.id,
    hdColor: '은색',
    ppMode: 'preset',
    ppPresetId: INITIAL_DATA.ppPresets[0]?.id,
    // 공통 임의 사이즈
    width: 20,
    height: 30,
    flap: 4,
    isAdhesive: true,
    thickness: 0.04,
    customThickness: 0.5,
    customProcessCost: '',
    customRollPrice: '',
    // 판매가/수량
    marginRate: 25,
    overrideUnitPrice: '',
    quantity: 1000,
    vatIncluded: true,
  },

  cart: loadCart(),
  showQuoteModal: false,
  showEmailModal: false,
  emailDraft: null,
  estimateViewMode: 'input',
  showInternalCols: false,
  supplierInfo: loadSupplierInfo(),
  quoteMeta: {
    docNo: `EST-${getTodayStr().replace(/-/g, '')}-01`,
    docDate: getTodayStr(),
    customerName: '',
    clientRegNo: '',
    clientCeo: '',
    clientPhone: '',
    clientEmail: '',
    validUntil: '발행일로부터 30일간',
    docTerms: '입금 확인 후 출고 (배송비 별도)',
    note: '* 견적 유효기간: 발행일로부터 30일간\n* 발주 후 제작 및 출고가 진행됩니다.',
    remarksHtml:
      '<div>* 견적 유효기간: 발행일로부터 30일간</div><div>* <span style="background-color: #FEF08A; font-weight: bold;">입금확인 후 출고 됩니다</span></div>',
    vatIncluded: true,
  },
};

function fmt(n) {
  return Math.round(Number(n) || 0).toLocaleString('ko-KR');
}

function fmtDec(n) {
  const num = Number(n) || 0;
  return Number.isInteger(num) ? fmt(num) : num.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
}

function showToast(msg) {
  state.toastMsg = msg;
  render();
  setTimeout(() => {
    state.toastMsg = '';
    render();
  }, 2400);
}

function saveCustomProducts() {
  localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(state.data.customProducts));
}

function saveCart() {
  localStorage.setItem(STORAGE_KEY_CART, JSON.stringify(state.cart));
}

function getCurrentCostResult() {
  const f = state.form;
  const cat = state.selectedCategory;
  const customProcess = f.customProcessCost !== '' ? Number(f.customProcessCost) : null;
  const customRoll = f.customRollPrice !== '' ? Number(f.customRollPrice) : null;

  if (cat === 'aircap') {
    return calculateAircap(
      {
        mode: f.aircapMode,
        presetId: f.aircapPresetId,
        width: f.width,
        height: f.height,
        flap: f.flap,
        thickness: f.thickness,
        isAdhesive: f.isAdhesive,
        customProcessCost: customProcess,
        customRollPrice: customRoll,
      },
      state.data
    );
  }

  if (cat === 'cool') {
    return calculateCoolBag(
      {
        mode: f.coolMode,
        presetId: f.coolPresetId,
        width: f.width,
        height: f.height,
        flap: f.flap,
        customProcessCost: customProcess,
        customRollPrice: customRoll,
      },
      state.data
    );
  }

  if (cat === 'hd' || cat === 'pp') {
    return calculateHdOrPp(
      {
        category: cat,
        mode: cat === 'hd' ? f.hdMode : f.ppMode,
        presetId: cat === 'hd' ? f.hdPresetId : f.ppPresetId,
        width: f.width,
        height: f.height,
        flap: f.flap,
        color: f.hdColor,
        customProcessCost: customProcess,
      },
      state.data
    );
  }

  const customProd = (state.data.customProducts || []).find((p) => p.id === cat);
  if (customProd) {
    return calculateCustomProduct(customProd, {
      width: f.width,
      height: f.height,
      flap: f.flap,
      thickness: f.customThickness,
      isAdhesive: f.isAdhesive,
      customProcessCost: customProcess,
      customRollPrice: customRoll,
    });
  }

  return null;
}

function renderQuoteWorkspace() {
  const f = state.form;
  const cat = state.selectedCategory;
  const cost = getCurrentCostResult();
  const pricing = calculatePricing({
    unitCost: cost?.totalCost ?? 0,
    marginRate: f.marginRate,
    overrideUnitPrice: f.overrideUnitPrice,
    quantity: f.quantity,
    vatIncluded: f.vatIncluded,
  });

  const filteredAircapPresets = state.data.aircapPresets.filter((p) => {
    if (f.aircapTypeFilter === 'adhesive') return p.type === 'adhesive';
    return p.type === 'non-adhesive' && Math.abs(p.thickness - f.aircapThicknessFilter) < 0.001;
  });

  const customProd = (state.data.customProducts || []).find((p) => p.id === cat);
  const customThicknesses = customProd
    ? [...new Set((customProd.fabricTable || []).map((r) => r.thickness))]
    : [];

  return `
    <div class="category-strip">
      <button class="option-chip ${cat === 'aircap' ? 'selected' : ''}" data-cat="aircap">에어캡봉투</button>
      <button class="option-chip ${cat === 'cool' ? 'selected' : ''}" data-cat="cool">보냉봉투</button>
      <button class="option-chip ${cat === 'hd' ? 'selected' : ''}" data-cat="hd">HD택배봉투</button>
      <button class="option-chip ${cat === 'pp' ? 'selected' : ''}" data-cat="pp">PP타공봉투</button>
      ${(state.data.customProducts || [])
        .map(
          (p) => `<button class="option-chip ${cat === p.id ? 'selected' : ''}" data-cat="${p.id}">${p.name}</button>`
        )
        .join('')}
      <button class="option-chip" id="btn-go-add-product" style="color:var(--color-primary);">+ 품목 관리</button>
    </div>

    <div class="workspace-grid">
      <!-- 좌측: 규격 및 옵션 입력 -->
      <div class="card">
        <h2 class="card-title">규격 및 생산 옵션 입력</h2>

        ${
          cat === 'aircap'
            ? `
          <div style="margin-bottom:16px;">
            <div class="segmented">
              <button class="${f.aircapMode === 'preset' ? 'active' : ''}" data-aircap-mode="preset">기성 호수 선택</button>
              <button class="${f.aircapMode === 'custom' ? 'active' : ''}" data-aircap-mode="custom">임의 사이즈 직접 입력</button>
            </div>
          </div>

          ${
            f.aircapMode === 'preset'
              ? `
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">접착 방식</label>
                <select class="select" id="aircap-type-filter">
                  <option value="adhesive" ${f.aircapTypeFilter === 'adhesive' ? 'selected' : ''}>접착식 (4T)</option>
                  <option value="non-adhesive" ${f.aircapTypeFilter === 'non-adhesive' ? 'selected' : ''}>비접착</option>
                </select>
              </div>
              ${
                f.aircapTypeFilter === 'non-adhesive'
                  ? `<div class="form-group">
                      <label class="form-label">원단 두께</label>
                      <select class="select" id="aircap-thick-filter">
                        <option value="0.02" ${f.aircapThicknessFilter === 0.02 ? 'selected' : ''}>0.02T (2T)</option>
                        <option value="0.04" ${f.aircapThicknessFilter === 0.04 ? 'selected' : ''}>0.04T (4T)</option>
                      </select>
                    </div>`
                  : `<div class="form-group">
                      <label class="form-label">원단 두께</label>
                      <input class="input" value="0.04T (4T)" disabled />
                    </div>`
              }
              <div class="form-group full">
                <label class="form-label">기성 규격 (호수)</label>
                <select class="select" id="aircap-preset-select">
                  ${filteredAircapPresets
                    .map(
                      (p) =>
                        `<option value="${p.id}" ${f.aircapPresetId === p.id ? 'selected' : ''}>${p.name} — ${p.spec}cm (원가 ${fmt(p.totalCost)}원)</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>
          `
              : `
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">접착 방식</label>
                <select class="select" id="input-is-adhesive">
                  <option value="true" ${f.isAdhesive ? 'selected' : ''}>접착식 (핫멜트 포함)</option>
                  <option value="false" ${!f.isAdhesive ? 'selected' : ''}>비접착</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">원단 두께</label>
                <select class="select" id="input-thickness">
                  <option value="0.02" ${f.thickness === 0.02 ? 'selected' : ''}>0.02T (2T)</option>
                  <option value="0.04" ${f.thickness === 0.04 ? 'selected' : ''}>0.04T (4T)</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">가로 (cm)</label>
                <input class="input" type="number" step="0.5" min="1" id="input-width" value="${f.width}" />
              </div>
              <div class="form-group">
                <label class="form-label">세로 (cm)</label>
                <input class="input" type="number" step="0.5" min="1" id="input-height" value="${f.height}" />
              </div>
              ${
                f.isAdhesive
                  ? `<div class="form-group">
                      <label class="form-label">접착 날개 (cm)</label>
                      <input class="input" type="number" step="0.5" min="0" id="input-flap" value="${f.flap}" />
                    </div>`
                  : ''
              }
            </div>
          `
          }
        `
            : ''
        }

        ${
          cat === 'cool'
            ? `
          <div style="margin-bottom:16px;">
            <div class="segmented">
              <button class="${f.coolMode === 'preset' ? 'active' : ''}" data-cool-mode="preset">기성 호수 선택</button>
              <button class="${f.coolMode === 'custom' ? 'active' : ''}" data-cool-mode="custom">임의 사이즈 직접 입력</button>
            </div>
          </div>

          ${
            f.coolMode === 'preset'
              ? `
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">원단 / 색상</label>
                <input class="input" value="1T 은색 (보냉PET라미 300M)" disabled />
              </div>
              <div class="form-group">
                <label class="form-label">접착 방식</label>
                <input class="input" value="접착식 (핫멜트 포함)" disabled />
              </div>
              <div class="form-group full">
                <label class="form-label">기성 규격 (호수)</label>
                <select class="select" id="cool-preset-select">
                  ${(state.data.coolPresets || [])
                    .map((p) => {
                      const calcTotal =
                        Math.ceil(p.rollPrice / p.yieldPerRoll) + p.processCost + p.hotmeltCost;
                      return `<option value="${p.id}" ${f.coolPresetId === p.id ? 'selected' : ''}>${p.name} — ${p.spec}cm (원가 ${fmt(calcTotal)}원)</option>`;
                    })
                    .join('')}
                </select>
              </div>
            </div>
          `
              : `
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">가로 (cm)</label>
                <input class="input" type="number" step="0.5" min="1" id="input-width" value="${f.width}" />
              </div>
              <div class="form-group">
                <label class="form-label">세로 (cm)</label>
                <input class="input" type="number" step="0.5" min="1" id="input-height" value="${f.height}" />
              </div>
              <div class="form-group">
                <label class="form-label">접착 날개 (cm)</label>
                <input class="input" type="number" step="0.5" min="0" id="input-flap" value="${f.flap}" />
              </div>
              <div class="form-group">
                <label class="form-label">원단 사양</label>
                <input class="input" value="1T 은색 (300M 기준)" disabled />
              </div>
            </div>
          `
          }
        `
            : ''
        }

        ${
          cat === 'hd' || cat === 'pp'
            ? `
          <div style="margin-bottom:16px;">
            <div class="segmented">
              <button class="${(cat === 'hd' ? f.hdMode : f.ppMode) === 'preset' ? 'active' : ''}" data-hdpp-mode="preset">기성 규격 선택</button>
              <button class="${(cat === 'hd' ? f.hdMode : f.ppMode) === 'custom' ? 'active' : ''}" data-hdpp-mode="custom">임의 사이즈 직접 입력</button>
            </div>
          </div>
          <div class="form-grid">
            ${
              cat === 'hd'
                ? `<div class="form-group full">
                    <label class="form-label">색상 선택</label>
                    <select class="select" id="input-hd-color">
                      <option value="은색" ${f.hdColor === '은색' ? 'selected' : ''}>은색 (HD은색)</option>
                      <option value="진회색" ${f.hdColor === '진회색' ? 'selected' : ''}>진회색</option>
                      <option value="흑색" ${f.hdColor === '흑색' ? 'selected' : ''}>흑색</option>
                    </select>
                  </div>`
                : ''
            }
            ${
              (cat === 'hd' ? f.hdMode : f.ppMode) === 'preset'
                ? `<div class="form-group full">
                    <label class="form-label">기성 규격 선택</label>
                    <select class="select" id="hdpp-preset-select">
                      ${(cat === 'hd' ? state.data.hdPresets : state.data.ppPresets)
                        .map(
                          (p) =>
                            `<option value="${p.id}" ${(cat === 'hd' ? f.hdPresetId : f.ppPresetId) === p.id ? 'selected' : ''}>${p.spec}cm (원가 ${fmtDec(p.totalCost)}원)</option>`
                        )
                        .join('')}
                    </select>
                  </div>`
                : `
                <div class="form-group">
                  <label class="form-label">가로 (cm)</label>
                  <input class="input" type="number" step="0.5" min="1" id="input-width" value="${f.width}" />
                </div>
                <div class="form-group">
                  <label class="form-label">세로 (cm)</label>
                  <input class="input" type="number" step="0.5" min="1" id="input-height" value="${f.height}" />
                </div>
                <div class="form-group">
                  <label class="form-label">시접 / 접착날개 (cm)</label>
                  <input class="input" type="number" step="0.5" min="0" id="input-flap" value="${f.flap}" />
                </div>
              `
            }
          </div>
        `
            : ''
        }

        ${
          customProd
            ? `
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">접착 방식</label>
              <select class="select" id="input-is-adhesive">
                <option value="true" ${f.isAdhesive ? 'selected' : ''}>접착식 (핫멜트 포함)</option>
                <option value="false" ${!f.isAdhesive ? 'selected' : ''}>비접착</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">원단 두께 (T)</label>
              <select class="select" id="input-custom-thickness">
                ${customThicknesses
                  .map(
                    (t) => `<option value="${t}" ${Number(f.customThickness) === Number(t) ? 'selected' : ''}>${t}T</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">가로 (cm)</label>
              <input class="input" type="number" step="0.5" min="1" id="input-width" value="${f.width}" />
            </div>
            <div class="form-group">
              <label class="form-label">세로 (cm)</label>
              <input class="input" type="number" step="0.5" min="1" id="input-height" value="${f.height}" />
            </div>
            ${
              f.isAdhesive
                ? `<div class="form-group">
                    <label class="form-label">접착 날개 (cm)</label>
                    <input class="input" type="number" step="0.5" min="0" id="input-flap" value="${f.flap}" />
                  </div>`
                : ''
            }
          </div>
        `
            : ''
        }

        <hr style="border:none; border-top:1px solid var(--color-hairline); margin:20px 0;" />

        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">주문 수량 (장)</label>
            <input class="input" type="number" min="1" step="100" id="input-quantity" value="${f.quantity}" />
          </div>
          <div class="form-group">
            <label class="form-label">가공비 수동 조정 (선택, 원)</label>
            <input class="input" type="number" step="0.5" id="input-custom-process" value="${f.customProcessCost}" placeholder="기본 ${cost?.processCost ?? 0}원" />
          </div>
          ${
            cat === 'aircap' || cat === 'cool' || customProd
              ? `<div class="form-group full">
                  <label class="form-label">원단 R/L 단가 수동 조정 (선택, 원)</label>
                  <input class="input" type="number" id="input-custom-roll" value="${f.customRollPrice}" placeholder="시트 매칭 ${fmt(cost?.rollPrice ?? 0)}원" />
                </div>`
              : ''
          }
        </div>
      </div>

      <!-- 우측: 실시간 원가 & 견적 산출 결과 -->
      <div class="card-dark">
        <div id="result-hero-slot">
          ${renderResultHero(cost, pricing)}
        </div>

        <div id="result-breakdown-slot">
          ${renderResultBreakdown(cost)}
        </div>

        <div style="background:rgba(255,255,255,0.06); border-radius:12px; padding:16px; margin-bottom:18px;">
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label" style="color:var(--color-body-muted);">목표 마진율 (%)</label>
              <input class="input" type="number" min="0" max="95" step="1" id="input-margin" value="${f.marginRate}" />
            </div>
            <div class="form-group">
              <label class="form-label" style="color:var(--color-body-muted);">판매단가 직접 입력 (원)</label>
              <input class="input" type="number" min="0" id="input-override-price" value="${f.overrideUnitPrice}" placeholder="자동 ${fmt(pricing.unitPrice)}원" />
            </div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:14px; font-size:14px;">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
              <input type="checkbox" id="input-vat" ${f.vatIncluded ? 'checked' : ''} />
              <span>총액에 부가세(10%) 포함</span>
            </label>
            <span id="result-effective-margin" style="color:var(--color-body-muted);">실제 마진율: <strong style="color:#fff;">${pricing.effectiveMarginRate}%</strong></span>
          </div>
        </div>

        <div id="result-total-slot">
          ${renderResultTotal(pricing, f.vatIncluded)}
        </div>

        <button class="btn-primary" id="btn-add-to-cart" style="width:100%; height:46px; font-size:16px;">
          견적 리스트에 담기
        </button>
      </div>
    </div>

    <!-- 하단: 다품목 견적 리스트 -->
    <div class="card cart-section">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
        <h2 class="card-title" style="margin:0;">견적 리스트 (${state.cart.length}건)</h2>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn-pearl" id="btn-clear-cart" ${state.cart.length === 0 ? 'disabled' : ''}>전체 비우기</button>
          <button class="btn-secondary-pill" id="btn-copy-cart" ${state.cart.length === 0 ? 'disabled' : ''}>카톡/문자 복사</button>
          <button class="btn-primary" id="btn-open-quote-modal" ${state.cart.length === 0 ? 'disabled' : ''}>공식 견적서 출력 / PDF</button>
        </div>
      </div>

      ${
        state.cart.length === 0
          ? `<p style="color:var(--color-ink-muted-48); font-size:14px; margin:8px 0;">
              아직 담긴 품목이 없습니다. 위에서 규격과 수량을 확인한 뒤 <strong>'견적 리스트에 담기'</strong>를 눌러주세요.
            </p>`
          : `
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>품목 및 규격</th>
                <th class="num-col">수량</th>
                <th class="num-col">원가</th>
                <th class="num-col">판매단가</th>
                <th class="num-col">공급가액</th>
                <th class="num-col">예상마진</th>
                <th style="width:70px;"></th>
              </tr>
            </thead>
            <tbody>
              ${state.cart
                .map(
                  (item, idx) => `
                <tr>
                  <td>${item.specLabel}</td>
                  <td class="num-col">${fmt(item.quantity)}</td>
                  <td class="num-col">${fmtDec(item.unitCost)}원</td>
                  <td class="num-col">${fmt(item.unitPrice)}원</td>
                  <td class="num-col"><strong>${fmt(item.supplyTotal)}원</strong></td>
                  <td class="num-col" style="color:#1b7f37;">+${fmt(item.totalProfit)}원</td>
                  <td><button class="btn-pearl" style="padding:4px 10px; font-size:12px;" data-remove-cart="${idx}">삭제</button></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;
}

function render() {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <header class="global-nav">
      <div class="global-nav-inner">
        <div class="brand-mark">
          <span class="brand-logo-wrap"><img src="./logo.png" alt="이고다포장" /></span>
          <span>이고다포장 견적 시스템</span>
        </div>
        <nav class="nav-links">
          <button class="nav-link-btn ${state.activePage === 'quote' ? 'active' : ''}" data-nav="quote">견적 산출</button>
          <button class="nav-link-btn ${state.activePage === 'estimate' ? 'active' : ''}" data-nav="estimate">공식 견적서 작성 (${state.cart.length})</button>
          <button class="nav-link-btn ${state.activePage === 'admin' ? 'active' : ''}" data-nav="admin">단가표 · 품목 관리</button>
        </nav>
      </div>
    </header>

    <div class="sub-nav">
      <div class="sub-nav-inner">
        <div class="sub-nav-title">
          ${
            state.activePage === 'quote'
              ? '영업팀 원가 · 견적 산출기'
              : state.activePage === 'estimate'
              ? '공식 견적서 작성 및 원가/마진 관리'
              : '단가표 및 확장 품목 관리'
          }
        </div>
        <div class="sub-nav-actions">
          <span class="sync-meta">${state.syncStatus}</span>
          <button class="btn-primary" id="btn-sync-sheets" ${state.isSyncing ? 'disabled' : ''}>
            ${state.isSyncing ? '동기화 중...' : '구글 시트 동기화'}
          </button>
        </div>
      </div>
    </div>

    <main class="main-container">
      ${
        state.activePage === 'quote'
          ? renderQuoteWorkspace()
          : state.activePage === 'estimate'
          ? renderEstimatePage(state)
          : renderAdminView(state)
      }
    </main>

    ${renderQuoteModal(state)}
    ${renderEmailModal(state)}
    ${state.toastMsg ? `<div class="toast">${state.toastMsg}</div>` : ''}
  `;

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.onclick = () => {
      state.activePage = el.dataset.nav;
      render();
    };
  });

  const btnGoAdd = document.getElementById('btn-go-add-product');
  if (btnGoAdd) {
    btnGoAdd.onclick = () => {
      state.activePage = 'admin';
      state.adminTab = 'custom';
      render();
    };
  }

  document.querySelectorAll('[data-cat]').forEach((el) => {
    el.onclick = () => {
      state.selectedCategory = el.dataset.cat;
      state.form.customProcessCost = '';
      state.form.customRollPrice = '';
      render();
    };
  });

  // Sync Google Sheets
  const btnSync = document.getElementById('btn-sync-sheets');
  if (btnSync) {
    btnSync.onclick = async () => {
      state.isSyncing = true;
      render();
      try {
        state.data = await syncFromGoogleSheets(state.data);
        const t = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
        state.syncStatus = `시트 동기화 완료 (${t})`;
        showToast('구글 시트 최신 단가표를 반영했습니다.');
      } catch (err) {
        state.syncStatus = '동기화 실패 (내장 데이터 사용 중)';
        showToast('시트 동기화에 실패했습니다: ' + err.message);
      } finally {
        state.isSyncing = false;
        render();
      }
    };
  }

  // Aircap & Cool mode & filters
  document.querySelectorAll('[data-aircap-mode]').forEach((el) => {
    el.onclick = () => {
      state.form.aircapMode = el.dataset.aircapMode;
      render();
    };
  });

  document.querySelectorAll('[data-cool-mode]').forEach((el) => {
    el.onclick = () => {
      state.form.coolMode = el.dataset.coolMode;
      render();
    };
  });

  document.querySelectorAll('[data-hdpp-mode]').forEach((el) => {
    el.onclick = () => {
      if (state.selectedCategory === 'hd') state.form.hdMode = el.dataset.hdppMode;
      else state.form.ppMode = el.dataset.hdppMode;
      render();
    };
  });

  const bindSelect = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.onchange = (e) => fn(e.target.value);
  };

  bindSelect('aircap-type-filter', (val) => {
    state.form.aircapTypeFilter = val;
    const first = state.data.aircapPresets.find((p) =>
      val === 'adhesive'
        ? p.type === 'adhesive'
        : p.type === 'non-adhesive' && Math.abs(p.thickness - state.form.aircapThicknessFilter) < 0.001
    );
    if (first) state.form.aircapPresetId = first.id;
    render();
  });

  bindSelect('aircap-thick-filter', (val) => {
    state.form.aircapThicknessFilter = Number(val);
    const first = state.data.aircapPresets.find(
      (p) => p.type === 'non-adhesive' && Math.abs(p.thickness - Number(val)) < 0.001
    );
    if (first) state.form.aircapPresetId = first.id;
    render();
  });

  bindSelect('aircap-preset-select', (val) => {
    state.form.aircapPresetId = val;
    render();
  });

  bindSelect('cool-preset-select', (val) => {
    state.form.coolPresetId = val;
    render();
  });

  bindSelect('hdpp-preset-select', (val) => {
    if (state.selectedCategory === 'hd') state.form.hdPresetId = val;
    else state.form.ppPresetId = val;
    render();
  });

  bindSelect('input-hd-color', (val) => {
    state.form.hdColor = val;
    render();
  });

  bindSelect('input-is-adhesive', (val) => {
    state.form.isAdhesive = val === 'true';
    render();
  });

  bindSelect('input-thickness', (val) => {
    state.form.thickness = Number(val);
    render();
  });

  bindSelect('input-custom-thickness', (val) => {
    state.form.customThickness = Number(val);
    render();
  });

  const bindInput = (id, key, isNum = true) => {
    const el = document.getElementById(id);
    if (el) {
      el.oninput = (e) => {
        state.form[key] = isNum && e.target.value !== '' ? Number(e.target.value) : e.target.value;
        updateResultOutputs();
      };
    }
  };

  bindInput('input-width', 'width');
  bindInput('input-height', 'height');
  bindInput('input-flap', 'flap');
  bindInput('input-quantity', 'quantity');
  bindInput('input-custom-process', 'customProcessCost', false);
  bindInput('input-custom-roll', 'customRollPrice', false);
  bindInput('input-margin', 'marginRate');
  bindInput('input-override-price', 'overrideUnitPrice', false);

  const vatEl = document.getElementById('input-vat');
  if (vatEl) {
    vatEl.onchange = (e) => {
      state.form.vatIncluded = e.target.checked;
      state.quoteMeta.vatIncluded = e.target.checked;
      render();
    };
  }

  // Cart actions
  const btnAdd = document.getElementById('btn-add-to-cart');
  if (btnAdd) {
    btnAdd.onclick = () => {
      const cost = getCurrentCostResult();
      if (!cost) return;
      const pricing = calculatePricing({
        unitCost: cost.totalCost,
        marginRate: state.form.marginRate,
        overrideUnitPrice: state.form.overrideUnitPrice,
        quantity: state.form.quantity,
        vatIncluded: state.form.vatIncluded,
      });
      state.cart.push({
        date: getTodayStr().slice(5, 10),
        specLabel: cost.specLabel,
        quantity: pricing.quantity,
        unitCost: pricing.unitCost,
        shipping: 0,
        outbox: 0,
        marginRate: pricing.effectiveMarginRate,
        unitPrice: pricing.unitPrice,
        supplyTotal: pricing.supplyTotal,
        totalProfit: pricing.totalProfit,
      });
      saveCart();
      showToast('견적 리스트에 담겼습니다.');
    };
  }

  document.querySelectorAll('[data-remove-cart]').forEach((el) => {
    el.onclick = () => {
      state.cart.splice(Number(el.dataset.removeCart), 1);
      saveCart();
      render();
    };
  });

  const btnClear = document.getElementById('btn-clear-cart');
  if (btnClear) {
    btnClear.onclick = () => {
      state.cart = [];
      saveCart();
      render();
    };
  }

  const copyTextHandler = async () => {
    const txt = buildShareText(state.cart, state.quoteMeta);
    try {
      await navigator.clipboard.writeText(txt);
      showToast('견적 요약 텍스트가 클립보드에 복사되었습니다.');
    } catch {
      showToast('복사 권한이 없습니다. 인쇄/PDF를 이용해 주세요.');
    }
  };

  const btnCopyCart = document.getElementById('btn-copy-cart');
  if (btnCopyCart) btnCopyCart.onclick = copyTextHandler;

  const btnOpenModal = document.getElementById('btn-open-quote-modal');
  if (btnOpenModal) {
    btnOpenModal.onclick = () => {
      state.activePage = 'estimate';
      state.estimateViewMode = 'input';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }

  bindEstimateEvents(copyTextHandler);

  // Quote modal bindings
  const btnCloseModal = document.getElementById('btn-close-modal');
  if (btnCloseModal) {
    btnCloseModal.onclick = () => {
      state.showQuoteModal = false;
      render();
    };
  }

  const btnPrint = document.getElementById('btn-print-pdf');
  if (btnPrint) btnPrint.onclick = () => window.print();

  const btnCopyModal = document.getElementById('btn-copy-modal-text');
  if (btnCopyModal) btnCopyModal.onclick = copyTextHandler;

  const bindMeta = (id, key) => {
    const el = document.getElementById(id);
    if (el) {
      el.oninput = (e) => {
        state.quoteMeta[key] = e.target.value;
        const slot = document.getElementById('quote-doc-slot');
        if (slot) slot.innerHTML = renderQuoteDoc(state.cart, state.quoteMeta, state.supplierInfo);
      };
    }
  };
  bindMeta('meta-doc-no', 'docNo');
  bindMeta('meta-doc-date', 'docDate');
  bindMeta('meta-customer', 'customerName');
  bindMeta('meta-valid', 'validUntil');
  bindMeta('meta-client-reg', 'clientRegNo');
  bindMeta('meta-client-ceo', 'clientCeo');
  bindMeta('meta-client-phone', 'clientPhone');
  bindMeta('meta-note', 'note');

  const bindSupplier = (id, key) => {
    const el = document.getElementById(id);
    if (el) {
      el.oninput = (e) => {
        state.supplierInfo[key] = e.target.value;
        localStorage.setItem(STORAGE_KEY_SUPPLIER, JSON.stringify(state.supplierInfo));
        const slot = document.getElementById('quote-doc-slot');
        if (slot) slot.innerHTML = renderQuoteDoc(state.cart, state.quoteMeta, state.supplierInfo);
      };
    }
  };
  bindSupplier('sup-name', 'name');
  bindSupplier('sup-reg', 'regNo');
  bindSupplier('sup-ceo', 'ceo');
  bindSupplier('sup-contact', 'contact');
  bindSupplier('sup-address', 'address');
  bindSupplier('sup-email', 'email');
  bindSupplier('sup-bank', 'bankName');
  bindSupplier('sup-account', 'accountNo');
  bindSupplier('sup-holder', 'accountHolder');

  // Admin view bindings
  document.querySelectorAll('[data-admin-tab]').forEach((el) => {
    el.onclick = () => {
      state.adminTab = el.dataset.adminTab;
      render();
    };
  });

  const btnAddProd = document.getElementById('btn-add-custom-product');
  if (btnAddProd) {
    btnAddProd.onclick = () => {
      const id = 'custom-' + Date.now();
      state.data.customProducts.push({
        id,
        name: '신규 봉투 품목',
        rollLengthM: 150,
        lossRate: 0.05,
        defaultFlap: 4,
        hasHotmelt: true,
        hotmeltCmPrice: 0.176,
        processCostRules: [{ maxWidth: 999, cost: 25 }],
        fabricTable: [
          { thickness: 0.5, fabricWidth: 40, rollPrice: 24000 },
          { thickness: 0.5, fabricWidth: 60, rollPrice: 36000 },
        ],
      });
      saveCustomProducts();
      showToast('새 품목이 추가되었습니다.');
    };
  }

  const btnResetCustom = document.getElementById('btn-reset-custom');
  if (btnResetCustom) {
    btnResetCustom.onclick = () => {
      state.data.customProducts = structuredClone(INITIAL_DATA.customProducts);
      saveCustomProducts();
      showToast('커스텀 품목 설정을 초기화했습니다.');
    };
  }

  document.querySelectorAll('[data-delete-product]').forEach((el) => {
    el.onclick = () => {
      const pid = el.dataset.deleteProduct;
      state.data.customProducts = state.data.customProducts.filter((p) => p.id !== pid);
      if (state.selectedCategory === pid) state.selectedCategory = 'aircap';
      saveCustomProducts();
      render();
    };
  });

  document.querySelectorAll('[data-add-fabric-row]').forEach((el) => {
    el.onclick = () => {
      const prod = state.data.customProducts.find((p) => p.id === el.dataset.addFabricRow);
      if (prod) {
        prod.fabricTable.push({ thickness: 0.5, fabricWidth: 50, rollPrice: 30000 });
        saveCustomProducts();
        render();
      }
    };
  });

  document.querySelectorAll('[data-del-fabric-row]').forEach((el) => {
    el.onclick = () => {
      const [pid, idx] = el.dataset.delFabricRow.split(':');
      const prod = state.data.customProducts.find((p) => p.id === pid);
      if (prod) {
        prod.fabricTable.splice(Number(idx), 1);
        saveCustomProducts();
        render();
      }
    };
  });

  document.querySelectorAll('[data-prod-field]').forEach((el) => {
    el.onchange = (e) => {
      const prod = state.data.customProducts.find((p) => p.id === el.dataset.prodId);
      if (!prod) return;
      const field = el.dataset.prodField;
      if (field === 'name') prod.name = e.target.value;
      else if (field === 'lossRatePct') prod.lossRate = Number(e.target.value) / 100;
      else prod[field] = Number(e.target.value);
      saveCustomProducts();
      render();
    };
  });

  document.querySelectorAll('[data-fabric-field]').forEach((el) => {
    el.onchange = (e) => {
      const prod = state.data.customProducts.find((p) => p.id === el.dataset.prodId);
      if (!prod) return;
      const idx = Number(el.dataset.rowIdx);
      prod.fabricTable[idx][el.dataset.fabricField] = Number(e.target.value);
      saveCustomProducts();
      render();
    };
  });
}

function renderResultHero(cost, pricing) {
  return `
    <div class="price-hero">
      <div>
        <div class="price-hero-label">장당 판매 견적가 (VAT 별도)</div>
        <div class="price-hero-value">${fmt(pricing.unitPrice)}원</div>
      </div>
      <div style="text-align:right;">
        <div class="price-hero-label">장당 원가</div>
        <div style="font-size:20px; font-weight:600; color:var(--color-primary-on-dark);">${fmtDec(cost?.totalCost ?? 0)}원</div>
      </div>
    </div>
    ${cost?.warning ? `<div class="warning-banner">${cost.warning}</div>` : ''}
  `;
}

function renderResultBreakdown(cost) {
  return `
    <div class="breakdown-list">
      <div class="breakdown-row">
        <span>산출 규격</span>
        <strong>${cost?.specLabel || '-'}</strong>
      </div>
      ${
        cost?.fabricWidth
          ? `<div class="breakdown-row">
              <span>필요 원단폭 / R/L당 생산량</span>
              <strong>${cost.fabricWidth}cm ${cost.yieldPerRoll ? `/ ${fmt(cost.yieldPerRoll)}장` : ''}</strong>
            </div>`
          : ''
      }
      <div class="breakdown-row">
        <span>원단가 (장당)</span>
        <strong>${fmtDec(cost?.fabricCost ?? 0)}원</strong>
      </div>
      <div class="breakdown-row">
        <span>가공비 (장당)</span>
        <strong>${fmtDec(cost?.processCost ?? 0)}원</strong>
      </div>
      ${
        cost?.hotmeltCost > 0
          ? `<div class="breakdown-row">
              <span>핫멜트 (장당)</span>
              <strong>${fmtDec(cost.hotmeltCost)}원</strong>
            </div>`
          : ''
      }
    </div>
  `;
}

function renderResultTotal(pricing, vatIncluded) {
  return `
    <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:16px;">
      <div>
        <div style="font-size:13px; color:var(--color-body-muted);">
          총 견적금액 (${fmt(pricing.quantity)}장 · ${vatIncluded ? 'VAT 포함' : 'VAT 별도'})
        </div>
        <div style="font-size:26px; font-weight:600;">${fmt(pricing.grandTotal)}원</div>
      </div>
      <div style="text-align:right; font-size:13px; color:var(--color-body-muted);">
        예상 마진: <strong style="color:#30d158;">+${fmt(pricing.totalProfit)}원</strong>
      </div>
    </div>
  `;
}

function updateResultOutputs() {
  const f = state.form;
  const cost = getCurrentCostResult();
  const pricing = calculatePricing({
    unitCost: cost?.totalCost ?? 0,
    marginRate: f.marginRate,
    overrideUnitPrice: f.overrideUnitPrice,
    quantity: f.quantity,
    vatIncluded: f.vatIncluded,
  });

  const heroSlot = document.getElementById('result-hero-slot');
  if (heroSlot) heroSlot.innerHTML = renderResultHero(cost, pricing);

  const breakdownSlot = document.getElementById('result-breakdown-slot');
  if (breakdownSlot) breakdownSlot.innerHTML = renderResultBreakdown(cost);

  const effMargin = document.getElementById('result-effective-margin');
  if (effMargin) {
    effMargin.innerHTML = `실제 마진율: <strong style="color:#fff;">${pricing.effectiveMarginRate}%</strong>`;
  }

  const totalSlot = document.getElementById('result-total-slot');
  if (totalSlot) totalSlot.innerHTML = renderResultTotal(pricing, f.vatIncluded);

  const customProcEl = document.getElementById('input-custom-process');
  if (customProcEl) customProcEl.placeholder = `기본 ${cost?.processCost ?? 0}원`;

  const customRollEl = document.getElementById('input-custom-roll');
  if (customRollEl) customRollEl.placeholder = `시트 매칭 ${fmt(cost?.rollPrice ?? 0)}원`;

  const overridePriceEl = document.getElementById('input-override-price');
  if (overridePriceEl) overridePriceEl.placeholder = `자동 ${fmt(pricing.unitPrice)}원`;
}

function bindEstimateEvents(copyTextHandler) {
  const btnBackCalc = document.getElementById('btn-est-back-calc');
  if (btnBackCalc) {
    btnBackCalc.onclick = () => {
      state.activePage = 'quote';
      render();
    };
  }

  const goResult = () => {
    state.estimateViewMode = 'result';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const btnGenTop = document.getElementById('btn-est-generate-top');
  if (btnGenTop) btnGenTop.onclick = goResult;
  const btnGenBot = document.getElementById('btn-est-generate-bottom');
  if (btnGenBot) btnGenBot.onclick = goResult;

  const btnEditMode = document.getElementById('btn-est-edit-mode');
  if (btnEditMode) {
    btnEditMode.onclick = () => {
      state.estimateViewMode = 'input';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }

  const btnToggleInternal = document.getElementById('btn-est-toggle-internal');
  if (btnToggleInternal) {
    btnToggleInternal.onclick = () => {
      state.showInternalCols = !state.showInternalCols;
      render();
    };
  }

  const btnEstCopy = document.getElementById('btn-est-copy-text');
  if (btnEstCopy) btnEstCopy.onclick = copyTextHandler;

  const btnEstEmail = document.getElementById('btn-est-email');
  if (btnEstEmail) {
    btnEstEmail.onclick = () => {
      state.emailDraft = buildDefaultEmailDraft(state.cart, state.quoteMeta, state.supplierInfo);
      state.showEmailModal = true;
      render();
    };
  }

  const btnCloseEmail = document.getElementById('btn-close-email-modal');
  if (btnCloseEmail) {
    btnCloseEmail.onclick = () => {
      state.showEmailModal = false;
      render();
    };
  }

  const bindEmailField = (id, key) => {
    const el = document.getElementById(id);
    if (el) {
      el.oninput = (e) => {
        if (!state.emailDraft) {
          state.emailDraft = buildDefaultEmailDraft(state.cart, state.quoteMeta, state.supplierInfo);
        }
        state.emailDraft[key] = e.target.value;
      };
    }
  };
  bindEmailField('email-to', 'to');
  bindEmailField('email-subject', 'subject');
  bindEmailField('email-body', 'body');

  const btnEmailPdf = document.getElementById('btn-email-download-pdf');
  if (btnEmailPdf) {
    btnEmailPdf.onclick = () => downloadQuotePdf(state.quoteMeta, showToast);
  }

  const getDraft = () =>
    state.emailDraft || buildDefaultEmailDraft(state.cart, state.quoteMeta, state.supplierInfo);

  const btnEmailNaver = document.getElementById('btn-email-naver');
  if (btnEmailNaver) {
    btnEmailNaver.onclick = async () => {
      const d = getDraft();
      try { await navigator.clipboard.writeText(d.body); } catch {}
      const url = `https://mail.naver.com/v2/new?to=${encodeURIComponent(d.to)}&subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;
      window.open(url, '_blank');
      showToast('본문을 클립보드에 복사했습니다. 네이버 메일 창에서 붙여넣기 및 PDF 첨부하세요.');
    };
  }

  const btnEmailGmail = document.getElementById('btn-email-gmail');
  if (btnEmailGmail) {
    btnEmailGmail.onclick = () => {
      const d = getDraft();
      const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(d.to)}&su=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;
      window.open(url, '_blank');
    };
  }

  const btnEmailMailto = document.getElementById('btn-email-mailto');
  if (btnEmailMailto) {
    btnEmailMailto.onclick = () => {
      const d = getDraft();
      window.location.href = `mailto:${encodeURIComponent(d.to)}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;
    };
  }

  const btnEmailCopyBody = document.getElementById('btn-email-copy-body');
  if (btnEmailCopyBody) {
    btnEmailCopyBody.onclick = async () => {
      const d = getDraft();
      try {
        await navigator.clipboard.writeText(d.body);
        showToast('메일 본문이 복사되었습니다.');
      } catch {
        showToast('복사 권한이 없습니다.');
      }
    };
  }

  const btnEstPrint = document.getElementById('btn-est-print');
  if (btnEstPrint) btnEstPrint.onclick = () => window.print();

  // 기본정보 & 수신자
  const bindEstMeta = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.oninput = (e) => { state.quoteMeta[key] = e.target.value; };
  };
  bindEstMeta('est-doc-no', 'docNo');
  bindEstMeta('est-doc-date', 'docDate');
  bindEstMeta('est-doc-validity', 'validUntil');
  bindEstMeta('est-doc-terms', 'docTerms');
  bindEstMeta('est-client-name', 'customerName');
  bindEstMeta('est-client-reg', 'clientRegNo');
  bindEstMeta('est-client-ceo', 'clientCeo');
  bindEstMeta('est-client-phone', 'clientPhone');
  bindEstMeta('est-client-email', 'clientEmail');

  // 공급자 & 입금계좌 (자동 저장)
  const bindEstSup = (id, key) => {
    const el = document.getElementById(id);
    if (el) {
      el.oninput = (e) => {
        state.supplierInfo[key] = e.target.value;
        localStorage.setItem(STORAGE_KEY_SUPPLIER, JSON.stringify(state.supplierInfo));
      };
    }
  };
  bindEstSup('est-sup-name', 'name');
  bindEstSup('est-sup-reg', 'regNo');
  bindEstSup('est-sup-ceo', 'ceo');
  bindEstSup('est-sup-type', 'bizType');
  bindEstSup('est-sup-address', 'address');
  bindEstSup('est-sup-contact', 'contact');
  bindEstSup('est-sup-email', 'email');
  bindEstSup('est-bank-name', 'bankName');
  bindEstSup('est-account-no', 'accountNo');
  bindEstSup('est-account-holder', 'accountHolder');

  // 사업자등록증 OCR
  const ocrClient = document.getElementById('ocr-client-file');
  if (ocrClient) {
    ocrClient.onchange = (e) => {
      const file = e.target.files?.[0];
      runBusinessCertOCR(
        file,
        ({ foundRegNo, foundName, foundCeo }) => {
          if (foundRegNo) state.quoteMeta.clientRegNo = foundRegNo;
          if (foundName) state.quoteMeta.customerName = foundName;
          if (foundCeo) state.quoteMeta.clientCeo = foundCeo;
          render();
        },
        showToast
      );
    };
  }

  const ocrSupplier = document.getElementById('ocr-supplier-file');
  if (ocrSupplier) {
    ocrSupplier.onchange = (e) => {
      const file = e.target.files?.[0];
      runBusinessCertOCR(
        file,
        ({ foundRegNo, foundName, foundCeo, foundAddress }) => {
          if (foundRegNo) state.supplierInfo.regNo = foundRegNo;
          if (foundName) state.supplierInfo.name = foundName;
          if (foundCeo) state.supplierInfo.ceo = foundCeo;
          if (foundAddress) state.supplierInfo.address = foundAddress;
          localStorage.setItem(STORAGE_KEY_SUPPLIER, JSON.stringify(state.supplierInfo));
          render();
        },
        showToast
      );
    };
  }

  // 부가세 체크
  const vatCheck = document.getElementById('est-vat-check');
  if (vatCheck) {
    vatCheck.onchange = (e) => {
      state.quoteMeta.vatIncluded = e.target.checked;
      state.form.vatIncluded = e.target.checked;
    };
  }

  // 직접 품목 추가 / 삭제
  const btnAddRow = document.getElementById('btn-est-add-row');
  if (btnAddRow) {
    btnAddRow.onclick = () => {
      state.cart.push({
        date: (state.quoteMeta.docDate || getTodayStr()).slice(5, 10),
        specLabel: '',
        quantity: 1000,
        unitCost: 0,
        shipping: 0,
        outbox: 0,
        marginRate: 25,
        unitPrice: 0,
        supplyTotal: 0,
        totalProfit: 0,
      });
      saveCart();
      render();
    };
  }

  document.querySelectorAll('[data-est-del]').forEach((el) => {
    el.onclick = () => {
      state.cart.splice(Number(el.dataset.estDel), 1);
      saveCart();
      render();
    };
  });

  // 품목 테이블 실시간 계산 (부분 DOM 업데이트로 커서 튐 방지)
  document.querySelectorAll('[data-row-field]').forEach((el) => {
    el.oninput = (e) => {
      const idx = Number(el.dataset.idx);
      const field = el.dataset.rowField;
      const row = state.cart[idx];
      if (!row) return;

      if (field === 'date' || field === 'specLabel') {
        row[field] = e.target.value;
        saveCart();
        return;
      }

      const val = e.target.value === '' ? 0 : Number(e.target.value);
      row[field] = val;

      const qty = Math.max(1, Number(row.quantity) || 1);
      const unitCost = Math.max(0, Number(row.unitCost) || 0);
      const shipping = Math.max(0, Number(row.shipping) || 0);
      const outbox = Math.max(0, Number(row.outbox) || 0);
      const totalCost = qty * unitCost + shipping + outbox;

      if (field === 'unitCost' || field === 'marginRate') {
        const mRate = Math.min(95, Number(row.marginRate) || 0);
        const newPrice = unitCost > 0 ? Math.ceil(unitCost / (1 - mRate / 100)) : 0;
        row.unitPrice = newPrice;
        const priceInput = document.querySelector(`[data-row-field="unitPrice"][data-idx="${idx}"]`);
        if (priceInput) priceInput.value = newPrice;
      } else {
        // quantity, shipping, outbox, unitPrice 변경 시 견적단가는 유지하고 순마진율(%)을 재계산
        const supply = Math.round(qty * (Number(row.unitPrice) || 0));
        const marginAmt = supply - totalCost;
        const pct = supply > 0 ? Math.round((marginAmt / supply) * 1000) / 10 : 0;
        row.marginRate = pct;
        const marginInput = document.querySelector(`[data-row-field="marginRate"][data-idx="${idx}"]`);
        if (marginInput) marginInput.value = pct;
      }

      const c = calcCartRow(row);
      row.supplyTotal = c.supply;
      row.totalProfit = c.marginAmt;
      saveCart();

      const supCell = document.getElementById(`est-row-supply-${idx}`);
      if (supCell) supCell.textContent = fmt(c.supply);

      const marCell = document.getElementById(`est-row-margin-${idx}`);
      if (marCell) {
        marCell.innerHTML = `
          <div style="font-weight:700; color:${c.marginAmt >= 0 ? '#1d4ed8' : '#dc2626'};">${c.marginAmt >= 0 ? '+' : ''}${fmt(c.marginAmt)}</div>
          <div style="font-size:10px; color:#64748b;">(${c.marginPct}%)</div>
        `;
      }

      const dashSlot = document.getElementById('est-dashboard-slot');
      if (dashSlot) dashSlot.innerHTML = renderEstimateDashboardInner(state.cart);
    };
  });

  // 리치 에디터 툴바 & 본문 저장 + 특수기호 삽입
  const editor = document.getElementById('est-remarks-editor');
  let savedRange = null;
  const saveEditorRange = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editor && editor.contains(sel.anchorNode)) {
      savedRange = sel.getRangeAt(0).cloneRange();
    }
  };

  if (editor) {
    editor.oninput = () => {
      state.quoteMeta.remarksHtml = editor.innerHTML;
      saveEditorRange();
    };
    editor.onkeyup = saveEditorRange;
    editor.onmouseup = saveEditorRange;
  }

  document.querySelectorAll('.est-toolbar [data-cmd]').forEach((btn) => {
    btn.onclick = () => {
      if (!editor) return;
      editor.focus();
      const cmd = btn.dataset.cmd;
      const val = btn.dataset.val || null;
      if (cmd === 'hiliteColor') {
        if (!document.execCommand('hiliteColor', false, val)) {
          document.execCommand('backColor', false, val);
        }
      } else {
        document.execCommand(cmd, false, val);
      }
      state.quoteMeta.remarksHtml = editor.innerHTML;
    };
  });

  const btnSymToggle = document.getElementById('btn-est-symbol-toggle');
  const symPopover = document.getElementById('est-symbol-popover');
  if (btnSymToggle && symPopover) {
    btnSymToggle.onmousedown = (e) => e.preventDefault();
    btnSymToggle.onclick = (e) => {
      e.stopPropagation();
      saveEditorRange();
      symPopover.classList.toggle('open');
    };
    document.querySelectorAll('[data-insert-symbol]').forEach((symBtn) => {
      symBtn.onmousedown = (e) => e.preventDefault();
      symBtn.onclick = () => {
        if (!editor) return;
        const sym = symBtn.dataset.insertSymbol;
        editor.focus();
        if (savedRange) {
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(savedRange);
        }
        document.execCommand('insertText', false, sym);
        saveEditorRange();
        state.quoteMeta.remarksHtml = editor.innerHTML;
        symPopover.classList.remove('open');
      };
    });
    document.addEventListener(
      'click',
      (e) => {
        if (!symPopover.contains(e.target) && e.target !== btnSymToggle) {
          symPopover.classList.remove('open');
        }
      },
      { once: false }
    );
  }
}

render();

