// 견적서양식/index.html 기반 공식 견적서 입력폼 & 결과물 페이지 모듈

import { DEFAULT_SUPPLIER_INFO, buildShareText } from './quoteModal.js';

function fmt(n) {
  return Math.round(Number(n) || 0).toLocaleString('ko-KR');
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function calcCartRow(row) {
  const qty = Math.max(1, Number(row.quantity) || 1);
  const unitCost = Math.max(0, Number(row.unitCost) || 0);
  const shipping = Math.max(0, Number(row.shipping) || 0);
  const outbox = Math.max(0, Number(row.outbox) || 0);
  const unitPrice = Math.max(0, Number(row.unitPrice) || 0);
  const supply = Math.round(qty * unitPrice);
  const totalCost = Math.round(qty * unitCost + shipping + outbox);
  const marginAmt = supply - totalCost;
  const marginPct = supply > 0 ? Math.round((marginAmt / supply) * 1000) / 10 : 0;
  return { qty, unitCost, shipping, outbox, unitPrice, supply, totalCost, marginAmt, marginPct };
}

export function calcDashboardStats(cart) {
  let supplyTotal = 0;
  let costTotal = 0;
  let shippingTotal = 0;
  cart.forEach((row) => {
    const c = calcCartRow(row);
    supplyTotal += c.supply;
    costTotal += c.qty * c.unitCost;
    shippingTotal += c.shipping + c.outbox;
  });
  const netMargin = supplyTotal - (costTotal + shippingTotal);
  const avgMarginRate = supplyTotal > 0 ? Math.round((netMargin / supplyTotal) * 1000) / 10 : 0;
  return { supplyTotal, costTotal, shippingTotal, netMargin, avgMarginRate };
}

function getMarginBadge(rate) {
  if (rate >= 25) return { text: '고마진', color: '#34d399' };
  if (rate >= 15) return { text: '양호', color: '#fbbf24' };
  if (rate >= 0) return { text: '저마진', color: '#fb923c' };
  return { text: '적자경고', color: '#f87171' };
}

export function renderEstimateDashboardInner(cart) {
  const s = calcDashboardStats(cart);
  const badge = getMarginBadge(s.avgMarginRate);
  return `
    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #334155; padding-bottom:10px; margin-bottom:12px;">
      <strong style="font-size:13px; color:#e2e8f0;">내부 원가 및 수익성 분석 대시보드 (입력자 전용)</strong>
      <span style="font-size:11px; background:rgba(16,185,129,0.18); color:#6ee7b7; border:1px solid rgba(16,185,129,0.35); padding:2px 10px; border-radius:999px;">
        고객용 인쇄 시 자동 숨김
      </span>
    </div>
    <div class="est-dash-grid">
      <div class="est-dash-card">
        <div class="est-dash-label">총 공급가액</div>
        <div class="est-dash-val" style="color:#60a5fa;">₩ ${fmt(s.supplyTotal)}</div>
      </div>
      <div class="est-dash-card">
        <div class="est-dash-label">총 매입 원가</div>
        <div class="est-dash-val" style="color:#cbd5e1;">₩ ${fmt(s.costTotal)}</div>
      </div>
      <div class="est-dash-card">
        <div class="est-dash-label">총 배송/아웃박스비</div>
        <div class="est-dash-val" style="color:#fcd34d;">₩ ${fmt(s.shippingTotal)}</div>
      </div>
      <div class="est-dash-card">
        <div class="est-dash-label">총 예상 순마진</div>
        <div class="est-dash-val" style="color:#34d399;">₩ ${fmt(s.netMargin)}</div>
      </div>
      <div class="est-dash-card">
        <div class="est-dash-label">평균 마진율</div>
        <div class="est-dash-val" style="display:flex; justify-content:space-between; align-items:center; color:${badge.color};">
          <span>${s.avgMarginRate}%</span>
          <span style="font-size:10px; border:1px solid ${badge.color}; padding:1px 6px; border-radius:6px;">${badge.text}</span>
        </div>
      </div>
    </div>
  `;
}

export function renderEstimatePage(state) {
  const {
    cart,
    quoteMeta,
    supplierInfo = DEFAULT_SUPPLIER_INFO,
    estimateViewMode = 'input', // 'input' | 'result'
    showInternalCols = false,
  } = state;

  if (estimateViewMode === 'result') {
    return renderEstimateResultView(cart, quoteMeta, supplierInfo, showInternalCols);
  }

  return `
    <div id="est-input-view">
      <!-- 상단 툴바 -->
      <div class="est-section" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <h2 class="card-title" style="margin:0;">공식 견적서 작성 및 원가/마진 관리</h2>
          <p style="margin:4px 0 0; font-size:13px; color:var(--color-ink-muted-48);">
            견적 산출기에서 담은 품목의 배송비·아웃박스비·마진율을 최종 조정하고 공식 견적서를 생성합니다.
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-pearl" id="btn-est-back-calc">← 견적 산출기로</button>
          <button class="btn-primary" id="btn-est-generate-top">견적서 결과물 생성 →</button>
        </div>
      </div>

      <!-- SECTION 1: 견적서 기본 정보 -->
      <div class="est-section est-section-soft">
        <div style="font-size:12px; font-weight:700; color:#334155; margin-bottom:12px;">견적서 기본 정보</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:12px;">
          <div class="form-group">
            <label class="form-label">견적 번호</label>
            <input class="input" id="est-doc-no" value="${esc(quoteMeta.docNo)}" />
          </div>
          <div class="form-group">
            <label class="form-label">견적 발행일자</label>
            <input class="input" type="date" id="est-doc-date" value="${esc(quoteMeta.docDate)}" />
          </div>
          <div class="form-group">
            <label class="form-label">견적 유효기간</label>
            <input class="input" id="est-doc-validity" value="${esc(quoteMeta.validUntil)}" />
          </div>
          <div class="form-group">
            <label class="form-label">납품/결제 조건</label>
            <input class="input" id="est-doc-terms" value="${esc(quoteMeta.docTerms || '입금 확인 후 출고 (배송비 별도)')}" />
          </div>
        </div>
      </div>

      <!-- SECTION 2: 공급받는 자 & 공급자 2단 카드 -->
      <div class="qdoc-grid-2" style="margin-bottom:18px;">
        <div class="est-section" style="margin-bottom:0;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:10px; margin-bottom:12px;">
            <strong style="font-size:13px; color:#334155;">공급받는 자 (고객 / 수신)</strong>
            <label class="btn-secondary-pill" style="padding:4px 10px; font-size:11px; cursor:pointer;">
              사업자등록증 OCR 추출
              <input type="file" accept="image/*" style="display:none;" id="ocr-client-file" />
            </label>
          </div>
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label">상호명 (고객회사)</label>
              <input class="input" id="est-client-name" value="${esc(quoteMeta.customerName)}" placeholder="예: (주)OOO물류" />
            </div>
            <div class="form-group">
              <label class="form-label">사업자 등록번호</label>
              <input class="input" id="est-client-reg" value="${esc(quoteMeta.clientRegNo)}" placeholder="123-45-67890" />
            </div>
            <div class="form-group">
              <label class="form-label">대표자 성명</label>
              <input class="input" id="est-client-ceo" value="${esc(quoteMeta.clientCeo)}" placeholder="홍길동" />
            </div>
            <div class="form-group">
              <label class="form-label">담당자 / 연락처</label>
              <input class="input" id="est-client-phone" value="${esc(quoteMeta.clientPhone)}" placeholder="홍길동 팀장 / 010-0000-0000" />
            </div>
            <div class="form-group">
              <label class="form-label">고객 이메일</label>
              <input class="input" type="email" id="est-client-email" value="${esc(quoteMeta.clientEmail || '')}" placeholder="client@company.com" />
            </div>
          </div>
        </div>

        <div class="est-section-blue">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #bfdbfe; padding-bottom:10px; margin-bottom:12px;">
            <strong style="font-size:13px; color:#1e3a8a;">공급자 (발행자 · 자동 저장)</strong>
            <label class="btn-secondary-pill" style="padding:4px 10px; font-size:11px; cursor:pointer; background:#fff;">
              사업자등록증 OCR 추출
              <input type="file" accept="image/*" style="display:none;" id="ocr-supplier-file" />
            </label>
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">상호명</label>
              <input class="input" id="est-sup-name" value="${esc(supplierInfo.name)}" />
            </div>
            <div class="form-group">
              <label class="form-label">사업자 등록번호</label>
              <input class="input" id="est-sup-reg" value="${esc(supplierInfo.regNo)}" />
            </div>
            <div class="form-group">
              <label class="form-label">대표자 성명</label>
              <input class="input" id="est-sup-ceo" value="${esc(supplierInfo.ceo)}" />
            </div>
            <div class="form-group">
              <label class="form-label">업태 / 종목</label>
              <input class="input" id="est-sup-type" value="${esc(supplierInfo.bizType || '도소매, 제조업 / 서적, 포장재')}" />
            </div>
            <div class="form-group full">
              <label class="form-label">사업장 주소</label>
              <input class="input" id="est-sup-address" value="${esc(supplierInfo.address)}" />
            </div>
            <div class="form-group">
              <label class="form-label">담당자</label>
              <input class="input" id="est-sup-contact" value="${esc(supplierInfo.contact)}" />
            </div>
            <div class="form-group">
              <label class="form-label">이메일</label>
              <input class="input" id="est-sup-email" value="${esc(supplierInfo.email)}" />
            </div>
          </div>
        </div>
      </div>

      <!-- SECTION 3: 내부 원가 및 수익성 분석 대시보드 -->
      <div class="est-dashboard" id="est-dashboard-slot">
        ${renderEstimateDashboardInner(cart)}
      </div>

      <!-- SECTION 4: 견적 품목 작성 및 원가 산출 테이블 -->
      <div class="est-section">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <div>
            <strong style="font-size:14px;">견적 품목 작성 및 원가 산출 (${cart.length}건)</strong>
            <span style="margin-left:8px; font-size:12px; color:var(--color-ink-muted-48);">
              원가·배송비·아웃박스비·마진율 수정 시 단가 및 마진이 실시간 계산됩니다.
            </span>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            <label style="font-size:13px; display:flex; align-items:center; gap:6px; cursor:pointer;">
              <input type="checkbox" id="est-vat-check" ${quoteMeta.vatIncluded ? 'checked' : ''} />
              부가세(10%) 포함
            </label>
            <button class="btn-secondary-pill" style="padding:6px 14px; font-size:12px;" id="btn-est-add-row">+ 직접 품목 추가</button>
          </div>
        </div>

        <div style="overflow-x:auto;">
          <table class="est-table">
            <thead>
              <tr>
                <th style="width:36px;">NO</th>
                <th style="width:86px;">규격/일자</th>
                <th style="min-width:190px;">품목명 및 상세규격</th>
                <th style="width:78px;">수량(EA)</th>
                <th style="width:82px; background:#fffbeb; color:#78350f;">원가(EA)</th>
                <th style="width:84px; background:#fffbeb; color:#78350f;">배송비</th>
                <th style="width:86px; background:#fffbeb; color:#78350f;">아웃박스비</th>
                <th style="width:74px; background:#ecfdf5; color:#065f46;">마진율%</th>
                <th style="width:90px;">견적단가</th>
                <th style="width:98px;">공급가액</th>
                <th style="width:94px; background:#eff6ff; color:#1e3a8a;">예상마진</th>
                <th style="width:52px;">삭제</th>
              </tr>
            </thead>
            <tbody id="est-input-tbody">
              ${
                cart.length === 0
                  ? `<tr><td colspan="12" style="text-align:center; padding:24px; color:var(--color-ink-muted-48);">
                      담긴 품목이 없습니다. '견적 산출' 탭에서 품목을 담거나 '+ 직접 품목 추가'를 눌러주세요.
                    </td></tr>`
                  : cart
                      .map((row, idx) => {
                        const c = calcCartRow(row);
                        const marginRateVal =
                          row.marginRate !== undefined ? row.marginRate : c.marginPct;
                        return `
                        <tr data-row-idx="${idx}">
                          <td style="text-align:center; color:#64748b;">${idx + 1}</td>
                          <td><input class="est-input-sm" style="text-align:center;" data-row-field="date" data-idx="${idx}" value="${esc(row.date || (quoteMeta.docDate || '').slice(5, 10))}" /></td>
                          <td><input class="est-input-sm" data-row-field="specLabel" data-idx="${idx}" value="${esc(row.specLabel)}" /></td>
                          <td><input class="est-input-sm" type="number" min="1" style="text-align:right;" data-row-field="quantity" data-idx="${idx}" value="${c.qty}" /></td>
                          <td style="background:rgba(254,243,199,0.28);"><input class="est-input-sm" type="number" min="0" step="0.1" style="text-align:right;" data-row-field="unitCost" data-idx="${idx}" value="${c.unitCost}" /></td>
                          <td style="background:rgba(254,243,199,0.28);"><input class="est-input-sm" type="number" min="0" step="500" style="text-align:right;" data-row-field="shipping" data-idx="${idx}" value="${c.shipping}" /></td>
                          <td style="background:rgba(254,243,199,0.28);"><input class="est-input-sm" type="number" min="0" step="500" style="text-align:right;" data-row-field="outbox" data-idx="${idx}" value="${c.outbox}" /></td>
                          <td style="background:rgba(209,250,229,0.28);"><input class="est-input-sm" type="number" step="0.1" style="text-align:center; font-weight:700;" data-row-field="marginRate" data-idx="${idx}" value="${marginRateVal}" /></td>
                          <td><input class="est-input-sm" type="number" min="0" style="text-align:right; font-weight:700; border-color:#60a5fa;" data-row-field="unitPrice" data-idx="${idx}" value="${c.unitPrice}" /></td>
                          <td style="text-align:right; font-weight:700;" id="est-row-supply-${idx}">${fmt(c.supply)}</td>
                          <td style="text-align:right; background:rgba(239,246,255,0.45);" id="est-row-margin-${idx}">
                            <div style="font-weight:700; color:${c.marginAmt >= 0 ? '#1d4ed8' : '#dc2626'};">${c.marginAmt >= 0 ? '+' : ''}${fmt(c.marginAmt)}</div>
                            <div style="font-size:10px; color:#64748b;">(${c.marginPct}%)</div>
                          </td>
                          <td style="text-align:center;">
                            <button class="btn-pearl" style="padding:3px 8px; font-size:11px; color:#c93400;" data-est-del="${idx}">삭제</button>
                          </td>
                        </tr>`;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- SECTION 5: 입금 계좌 안내 & 특이사항 리치 에디터 -->
      <div class="qdoc-grid-2">
        <div class="est-section-soft">
          <div style="font-size:13px; font-weight:700; color:#334155; margin-bottom:10px;">입금 계좌 안내</div>
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label">은행명</label>
              <input class="input" id="est-bank-name" value="${esc(supplierInfo.bankName)}" />
            </div>
            <div class="form-group full">
              <label class="form-label">계좌번호</label>
              <input class="input" id="est-account-no" value="${esc(supplierInfo.accountNo)}" />
            </div>
            <div class="form-group full">
              <label class="form-label">예금주</label>
              <input class="input" id="est-account-holder" value="${esc(supplierInfo.accountHolder)}" />
            </div>
          </div>
        </div>

        <div class="est-section-soft">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <strong style="font-size:13px; color:#334155;">특이사항 및 견적 조건</strong>
            <div class="est-toolbar">
              <button type="button" data-cmd="bold"><strong>B</strong></button>
              <button type="button" data-cmd="fontSize" data-val="5">A+</button>
              <button type="button" data-cmd="fontSize" data-val="3">A-</button>
              <button type="button" data-cmd="hiliteColor" data-val="#FEF08A" style="background:#fef08a;">형광펜</button>
              <button type="button" class="est-color-dot" data-cmd="foreColor" data-val="#1E293B" style="background:#1e293b;"></button>
              <button type="button" class="est-color-dot" data-cmd="foreColor" data-val="#EF4444" style="background:#ef4444;"></button>
              <button type="button" class="est-color-dot" data-cmd="foreColor" data-val="#2563EB" style="background:#2563eb;"></button>
              <button type="button" class="est-color-dot" data-cmd="foreColor" data-val="#10B981" style="background:#10b981;"></button>
              <div class="est-symbol-wrap">
                <button type="button" id="btn-est-symbol-toggle">특수기호 ▾</button>
                <div class="est-symbol-popover" id="est-symbol-popover">
                  <div style="font-size:11px; font-weight:600; color:#64748b; margin-bottom:6px;">클릭하여 커서 위치에 삽입</div>
                  <div class="est-symbol-grid">
                    ${['※', '•', '▪', '▶', '▷', '★', '☆', '✓', '✔', '→', '←', '↔', '⇒', '×', '±', '~', '·', '①', '②', '③', '④', '⑤', '▲', '▼', '◈', '■', '□', '○', '◎', '㎡', '℃', '₩']
                      .map((sym) => `<button type="button" class="est-symbol-btn" data-insert-symbol="${sym}">${sym}</button>`)
                      .join('')}
                  </div>
                </div>
              </div>
              <button type="button" data-cmd="removeFormat">서식제거</button>
            </div>
          </div>
          <div class="est-editor" id="est-remarks-editor" contenteditable="true">${
            quoteMeta.remarksHtml ||
            '<div>* 견적 유효기간: 발행일로부터 30일간</div><div>* <span style="background-color: #FEF08A; font-weight: bold;">입금확인 후 출고 됩니다</span></div>'
          }</div>
        </div>
      </div>

      <div style="text-align:center; margin-top:20px;">
        <button class="btn-primary" id="btn-est-generate-bottom" style="padding:13px 32px; font-size:15px;">
          견적서 결과물 페이지 생성하기 →
        </button>
      </div>
    </div>
  `;
}

function renderEstimateResultView(cart, quoteMeta, supplier, showInternalCols) {
  let totalQty = 0;
  let supplySum = 0;
  let vatSum = 0;
  let totalCostAll = 0;

  const rowsHtml = cart
    .map((row, idx) => {
      const c = calcCartRow(row);
      const itemVat = quoteMeta.vatIncluded ? Math.round(c.supply * 0.1) : 0;
      totalQty += c.qty;
      supplySum += c.supply;
      vatSum += itemVat;
      totalCostAll += c.totalCost;

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="text-align:center;">${esc(row.date || (quoteMeta.docDate || '').slice(5, 10))}</td>
          <td>${esc(row.specLabel)}</td>
          <td style="text-align:right;">${fmt(c.qty)}</td>
          <td style="text-align:right;">${fmt(c.unitPrice)}</td>
          <td style="text-align:right;"><strong>${fmt(c.supply)}</strong></td>
          <td style="text-align:right;">${quoteMeta.vatIncluded ? fmt(itemVat) : '-'}</td>
          ${
            showInternalCols
              ? `<td class="no-print" style="text-align:right; background:#fffbeb; color:#92400e; font-weight:600;">
                  <div>${c.marginAmt >= 0 ? '+' : ''}${fmt(c.marginAmt)}원</div>
                  <div style="font-size:10px;">(${c.marginPct}%)</div>
                </td>`
              : ''
          }
        </tr>
      `;
    })
    .join('');

  const grandTotal = supplySum + vatSum;
  const totalMarginAll = supplySum - totalCostAll;
  const docDate = quoteMeta.docDate || new Date().toISOString().slice(0, 10);
  const docNo = quoteMeta.docNo || `EST-${docDate.replace(/-/g, '')}-01`;

  return `
    <div>
      <div class="no-print est-section" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; max-width:860px; margin:0 auto 18px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-pearl" id="btn-est-edit-mode">← 데이터 수정</button>
          <button class="btn-pearl" id="btn-est-toggle-internal" style="background:${showInternalCols ? '#ecfdf5' : '#fffbeb'}; color:${showInternalCols ? '#065f46' : '#92400e'};">
            ${showInternalCols ? '고객 제출용 보기 (원가 숨김)' : '내부 마진 보기 (숨김 중)'}
          </button>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-secondary-pill" id="btn-est-copy-text">카톡/문자 복사</button>
          <button class="btn-secondary-pill" id="btn-est-email">이메일 보내기</button>
          <button class="btn-primary" id="btn-est-print">인쇄 / PDF 저장</button>
        </div>
      </div>

      <div class="qdoc" style="max-width:860px; margin:0 auto;">
        <div class="qdoc-header">
          <div>
            <div class="qdoc-kicker">OFFICIAL ESTIMATE / QUOTATION</div>
            <h1 class="qdoc-title">견 적 서</h1>
          </div>
          <div class="qdoc-meta-right">
            <div>견적번호: <strong>${esc(docNo)}</strong></div>
            <div>견적일자: <strong>${esc(docDate)}</strong></div>
            <div>유효기간: <strong>${esc(quoteMeta.validUntil || '발행일로부터 30일간')}</strong></div>
          </div>
        </div>

        <div class="qdoc-grid-2">
          <div class="qdoc-box">
            <div class="qdoc-box-title">
              <span>공급받는 자 (수신)</span>
              <span style="font-weight:400; color:#94a3b8;">귀하</span>
            </div>
            <table class="qdoc-info-table">
              <tr><td>상 호 명 :</td><td><strong>${esc(quoteMeta.customerName || '고객사 귀중')}</strong></td></tr>
              <tr><td>등록번호 :</td><td>${esc(quoteMeta.clientRegNo || '-')}</td></tr>
              <tr><td>대 표 자 :</td><td>${esc(quoteMeta.clientCeo || '-')}</td></tr>
              <tr><td>담 당 자 :</td><td>${esc(quoteMeta.clientPhone || '-')}</td></tr>
            </table>
          </div>

          <div class="qdoc-box supplier">
            <div class="qdoc-box-title"><span>공급자 (발행자)</span></div>
            <table class="qdoc-info-table">
              <tr><td>상 호 명 :</td><td><strong>${esc(supplier.name)}</strong></td></tr>
              <tr><td>등록번호 :</td><td>${esc(supplier.regNo)}</td></tr>
              <tr><td>대 표 자 :</td><td>${esc(supplier.ceo)}</td></tr>
              <tr><td>주 소 :</td><td>${esc(supplier.address)}</td></tr>
              <tr><td>담 당 자 :</td><td>${esc(supplier.contact)}</td></tr>
            </table>
            <div class="qdoc-stamp">직인생략</div>
          </div>
        </div>

        <div class="qdoc-total-banner">
          <div>
            <div style="font-size:11px; color:#94a3b8; margin-bottom:2px;">
              총 견적 금액 (${quoteMeta.vatIncluded ? '부가세 포함 합계' : '부가세 별도 합계'})
            </div>
            <div class="qdoc-total-amount">₩ ${fmt(grandTotal)}</div>
          </div>
          <div class="qdoc-total-sub">
            <div>
              <div style="color:#94a3b8;">공급가액</div>
              <div style="font-weight:600; color:#e2e8f0; margin-top:2px;">₩ ${fmt(supplySum)}</div>
            </div>
            <div class="sub-item">
              <div style="color:#94a3b8;">부가세 (VAT)</div>
              <div style="font-weight:600; color:#e2e8f0; margin-top:2px;">${quoteMeta.vatIncluded ? `₩ ${fmt(vatSum)}` : '별도'}</div>
            </div>
          </div>
        </div>

        <table class="qdoc-table">
          <thead>
            <tr>
              <th style="width:40px;">NO</th>
              <th style="width:74px;">규격/일자</th>
              <th>품목명 및 규격</th>
              <th style="width:76px;">수량(EA)</th>
              <th style="width:86px;">단가(원)</th>
              <th style="width:98px;">공급가액</th>
              <th style="width:86px;">세액(VAT)</th>
              ${showInternalCols ? `<th class="no-print" style="width:96px; background:#fef3c7; color:#78350f;">원가/마진</th>` : ''}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="3" style="text-align:center;">합 계 (Total)</td>
              <td style="text-align:right;">${fmt(totalQty)}</td>
              <td style="text-align:right;">-</td>
              <td style="text-align:right;">${fmt(supplySum)}</td>
              <td style="text-align:right;">${quoteMeta.vatIncluded ? fmt(vatSum) : '별도'}</td>
              ${showInternalCols ? `<td class="no-print" style="text-align:right; background:#fef3c7; color:#78350f;">${totalMarginAll >= 0 ? '+' : ''}${fmt(totalMarginAll)}원</td>` : ''}
            </tr>
          </tfoot>
        </table>

        <div class="qdoc-grid-2" style="margin-bottom:0;">
          <div class="qdoc-box">
            <div style="font-weight:700; color:#334155; margin-bottom:6px;">입금 계좌 안내</div>
            <div style="color:#475569; line-height:1.7;">
              <div>은행명: <strong style="color:#1e293b;">${esc(supplier.bankName)}</strong></div>
              <div>계좌번호: <strong style="color:#1e293b;">${esc(supplier.accountNo)}</strong></div>
              <div>예금주: <strong style="color:#1e293b;">${esc(supplier.accountHolder)}</strong></div>
            </div>
          </div>
          <div class="qdoc-box">
            <div style="font-weight:700; color:#334155; margin-bottom:6px;">특이사항 및 전달사항</div>
            <div style="color:#475569; line-height:1.6;">${
              quoteMeta.remarksHtml ||
              '<div>* 견적 유효기간: 발행일로부터 30일간</div><div>* 발주 후 제작 및 출고가 진행됩니다.</div>'
            }</div>
          </div>
        </div>

        <div class="qdoc-footer-sign">
          <img src="./logo.png" alt="IGODA Logo" style="height:34px; width:auto;" />
          <div>${esc(supplier.name)} | ${esc(supplier.contact)} | 이메일: ${esc(supplier.email)}</div>
        </div>
      </div>
    </div>
  `;
}

function preprocessImageForOCR(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scale = img.width < 1400 ? Math.min(2.5, 1600 / Math.max(1, img.width)) : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        // 그레이스케일 + 대비 강화로 한글 OCR 인식률 향상
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const enhanced = Math.min(255, Math.max(0, (gray - 128) * 1.45 + 128));
          d[i] = enhanced;
          d[i + 1] = enhanced;
          d[i + 2] = enhanced;
        }
        ctx.putImageData(imgData, 0, 0);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => resolve(blob || file), 'image/png');
      } catch {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

function cleanCompanyName(raw) {
  if (!raw) return '';
  let s = raw
    .replace(/^[:;=\-\s]+/, '')
    .replace(/^(법인명|단체명|상호명|상\s*호)\s*(\(단체명\))?\s*[:;=\-\s]*/i, '')
    .trim();
  // "(주)OOO" 또는 "주식회사 OOO"는 유지하고, "(단체명)" 같은 안내 괄호만 제거
  s = s.replace(/\((단체명|법인명)\)/g, '').trim();
  if (!s || s.includes('법인사업자') || s.includes('개인사업자') || s.includes('사업자등록증')) {
    return '';
  }
  return s;
}

export async function runBusinessCertOCR(file, onExtracted, showToast) {
  if (!file) return;
  if (!window.Tesseract) {
    showToast('OCR 엔진(Tesseract.js)을 불러오는 중입니다. 잠시 후 다시 시도해주세요.');
    return;
  }
  showToast('사업자등록증 이미지를 분석 중입니다... (약 5~10초)');
  try {
    const processedBlob = await preprocessImageForOCR(file);
    const result = await window.Tesseract.recognize(processedBlob, 'kor+eng');
    const text = result.data.text || '';
    console.debug('[OCR Raw Text]\n', text);

    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

    let foundRegNo = '';
    let foundName = '';
    let foundCeo = '';
    let foundAddress = '';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const noSpace = line.replace(/\s+/g, '');

      if (noSpace.includes('법인사업자') || noSpace.includes('개인사업자') || noSpace.includes('등록번호안내')) {
        continue;
      }

      // 1. 사업자 등록번호
      if (!foundRegNo) {
        const mReg = line.match(/([0-9]{3})\s*[-\s.]?\s*([0-9]{2})\s*[-\s.]?\s*([0-9]{5})/);
        if (mReg) {
          foundRegNo = `${mReg[1]}-${mReg[2]}-${mReg[3]}`;
        }
      }

      // 2. 상호명 / 법인명 (한글 OCR 공백 무시)
      if (!foundName) {
        if (/(법인명|상호명|상호|법언명|싱호)/.test(noSpace)) {
          let cand = '';
          const mLabel = line.match(/(?:법\s*인\s*명|단\s*체\s*명|상\s*호\s*명|상\s*호)\s*(?:\([^)]*\))?\s*[:;=\-]?\s*(.*)/);
          if (mLabel && mLabel[1]) cand = mLabel[1];
          let cleaned = cleanCompanyName(cand);
          if (!cleaned && lines[i + 1]) {
            cleaned = cleanCompanyName(lines[i + 1]);
          }
          if (cleaned.length >= 2) foundName = cleaned;
        }
      }

      // 3. 대표자 / 성명 (개인사업자는 '성명', 법인은 '대표자')
      if (!foundCeo) {
        if (/(대표자|대표지|성명)/.test(noSpace) && !noSpace.includes('세무서장')) {
          const mCeo = line.match(/(?:대\s*표\s*자|성\s*명)\s*[:;=\-]?\s*(.*)/);
          let cand = mCeo && mCeo[1] ? mCeo[1] : '';
          cand = cand.replace(/[^가-힣A-Za-z\s]/g, '').trim();
          // "김 범 진"처럼 이름 글자가 띄어써진 경우 합쳐서 체크
          const compactKor = cand.replace(/\s+/g, '');
          if (/^[가-힣]{2,5}$/.test(compactKor)) {
            foundCeo = compactKor;
          } else {
            const words = cand.split(/\s+/).filter((w) => w.length >= 2 && w.length <= 5);
            if (words.length > 0) foundCeo = words[0];
          }
          if (!foundCeo && lines[i + 1]) {
            const nextKor = lines[i + 1].replace(/[^가-힣]/g, '');
            if (/^[가-힣]{2,5}$/.test(nextKor)) foundCeo = nextKor;
          }
        }
      }

      // 4. 사업장 소재지 / 주소
      if (!foundAddress) {
        if (/(소재지|사업장소재지|주소)/.test(noSpace)) {
          const mAddr = line.match(/(?:사\s*업\s*장\s*소\s*재\s*지|소\s*재\s*지|주\s*소)\s*[:;=\-]?\s*(.*)/);
          const cand = (mAddr && mAddr[1] ? mAddr[1] : '').trim();
          if (cand.length >= 5) foundAddress = cand;
          else if (lines[i + 1] && lines[i + 1].length >= 5) foundAddress = lines[i + 1].trim();
        }
      }
    }

    // Fallback: 전체 텍스트에서 주식회사 / (주) 패턴 직접 검색
    if (!foundName) {
      const mCorp = text.match(/(?:주식회사\s*[가-힣A-Za-z0-9·&\-\s]{2,20}|\(주\)\s*[가-힣A-Za-z0-9·&\-\s]{2,20}|[가-힣A-Za-z0-9·&\-]{2,20}\s*\(주\))/);
      if (mCorp) {
        foundName = mCorp[0].replace(/\s+/g, ' ').trim();
      }
    }

    const foundLabels = [];
    if (foundName) foundLabels.push('상호명');
    if (foundRegNo) foundLabels.push('등록번호');
    if (foundCeo) foundLabels.push('대표자');
    if (foundAddress) foundLabels.push('주소');

    onExtracted({ foundRegNo, foundName, foundCeo, foundAddress });
    if (foundLabels.length > 0) {
      showToast(`OCR 추출 완료: ${foundLabels.join(', ')}`);
    } else {
      showToast('이미지에서 사업자 정보를 감지하지 못했습니다.');
    }
  } catch (err) {
    console.error(err);
    showToast('이미지 분석 중 오류가 발생했습니다.');
  }
}

export function getEstimateShareText(cart, quoteMeta) {
  return buildShareText(cart, quoteMeta);
}

export function buildDefaultEmailDraft(cart, quoteMeta, supplier = DEFAULT_SUPPLIER_INFO) {
  const customer = quoteMeta.customerName || '고객사';
  const docNo = quoteMeta.docNo || `EST-${(quoteMeta.docDate || '').replace(/-/g, '')}-01`;
  const subject = `[${supplier.name}] ${customer} 견적서 송부의 건 (${docNo})`;
  const summary = buildShareText(cart, quoteMeta);
  const body = [
    `안녕하세요, ${supplier.name} ${supplier.contact || ''} 입니다.`,
    `요청하신 품목의 견적서를 송부드립니다.`,
    ``,
    summary,
    ``,
    `자세한 내용은 첨부된 공식 견적서(PDF)를 확인 부탁드립니다.`,
    `감사합니다.`,
    ``,
    `${supplier.name} | ${supplier.contact} | ${supplier.email}`,
  ].join('\n');

  return {
    to: quoteMeta.clientEmail || '',
    subject,
    body,
  };
}

export function renderEmailModal(state) {
  if (!state.showEmailModal) return '';
  const draft = state.emailDraft || buildDefaultEmailDraft(state.cart, state.quoteMeta, state.supplierInfo);

  return `
    <div class="print-modal-backdrop" id="email-modal-backdrop">
      <div class="print-modal-content" style="max-width:640px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; padding-bottom:12px; border-bottom:1px solid var(--color-hairline);">
          <strong style="font-size:17px;">견적서 이메일 보내기</strong>
          <button class="btn-pearl" id="btn-close-email-modal">닫기</button>
        </div>

        <div class="form-grid" style="margin-bottom:16px;">
          <div class="form-group full">
            <label class="form-label">받는 사람 이메일</label>
            <input class="input" type="email" id="email-to" value="${esc(draft.to)}" placeholder="client@company.com" />
          </div>
          <div class="form-group full">
            <label class="form-label">메일 제목</label>
            <input class="input" id="email-subject" value="${esc(draft.subject)}" />
          </div>
          <div class="form-group full">
            <label class="form-label">메일 본문</label>
            <textarea class="input" id="email-body" style="height:190px; padding:10px 12px; line-height:1.5; resize:vertical;">${esc(draft.body)}</textarea>
          </div>
        </div>

        <div style="background:var(--color-canvas-parchment); padding:12px 14px; border-radius:10px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="font-size:13px; color:var(--color-ink-muted-80);">
            <strong>1단계:</strong> 견적서 PDF 파일을 먼저 저장해 메일에 첨부하세요.
          </div>
          <button class="btn-pearl" id="btn-email-download-pdf" style="font-weight:600;">견적서 PDF 다운로드</button>
        </div>

        <div style="font-size:13px; font-weight:600; color:var(--color-ink-muted-80); margin-bottom:8px;">
          2단계: 메일 프로그램으로 열기
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn-primary" id="btn-email-naver" style="background:#03c75a;">네이버 메일로 열기</button>
          <button class="btn-primary" id="btn-email-gmail" style="background:#ea4335;">Gmail로 열기</button>
          <button class="btn-secondary-pill" id="btn-email-mailto">기본 메일 앱 열기</button>
          <button class="btn-pearl" id="btn-email-copy-body">본문 복사</button>
        </div>
      </div>
    </div>
  `;
}

export async function downloadQuotePdf(quoteMeta, showToast) {
  const target = document.querySelector('.qdoc');
  if (!target) {
    showToast('견적서 영역을 찾을 수 없습니다.');
    return;
  }
  if (!window.html2canvas || !window.jspdf) {
    showToast('PDF 라이브러리를 불러오는 중입니다. 인쇄 / PDF 저장을 이용해 주세요.');
    return;
  }
  showToast('견적서 PDF 파일을 생성 중입니다...');
  try {
    const canvas = await window.html2canvas(target, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
    const imgData = canvas.toDataURL('image/png');
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageW = pdf.internal.pageSize.getWidth();
    const margin = 8;
    const imgW = pageW - margin * 2;
    const imgH = (canvas.height * imgW) / canvas.width;
    pdf.addImage(imgData, 'PNG', margin, margin, imgW, imgH);
    const name = (quoteMeta.customerName || '고객사').replace(/[\\/:*?"<>|]/g, '');
    const date = quoteMeta.docDate || new Date().toISOString().slice(0, 10);
    pdf.save(`이고다포장_견적서_${name}_${date}.pdf`);
    showToast('PDF 파일이 다운로드되었습니다.');
  } catch (err) {
    console.error(err);
    showToast('PDF 생성 중 오류가 발생했습니다. 인쇄 / PDF 저장을 이용해 주세요.');
  }
}

