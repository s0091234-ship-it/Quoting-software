// 공식 견적서 인쇄/PDF 모달 및 텍스트 공유 생성기 (견적서양식/index.html 기반)

export const DEFAULT_SUPPLIER_INFO = {
  name: '주식회사 이고다',
  regNo: '896-86-01215',
  ceo: '김범진',
  address: '경기도 고양시 일산서구 송산로131번길 88-27(구산동)',
  contact: '이수민부장 : 010-6277-0108',
  email: 'igodashop@naver.com',
  bankName: '기업은행',
  accountNo: '211-107634-04-029',
  accountHolder: '주식회사 이고다',
};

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

export function buildShareText(cart, meta) {
  if (!cart.length) return '';
  const docDate = meta.docDate || new Date().toISOString().slice(0, 10);
  const lines = [
    `[이고다포장 견적 안내]`,
    meta.customerName ? `거래처: ${meta.customerName}` : null,
    `견적일: ${docDate}`,
    `────────────────────`,
  ].filter(Boolean);

  let supplySum = 0;
  cart.forEach((item, idx) => {
    supplySum += item.supplyTotal;
    lines.push(
      `${idx + 1}. ${item.specLabel}`,
      `   수량: ${fmt(item.quantity)}장 | 단가: ${fmt(item.unitPrice)}원 | 금액: ${fmt(item.supplyTotal)}원`
    );
  });

  const vat = meta.vatIncluded ? Math.round(supplySum * 0.1) : 0;
  const grand = supplySum + vat;

  lines.push(`────────────────────`);
  lines.push(`공급가액: ${fmt(supplySum)}원`);
  if (meta.vatIncluded) {
    lines.push(`부가세(10%): ${fmt(vat)}원`);
    lines.push(`총 합계(VAT 포함): ${fmt(grand)}원`);
  } else {
    lines.push(`총 합계(VAT 별도): ${fmt(grand)}원`);
  }
  if (meta.note) lines.push(`비고: ${meta.note}`);
  return lines.join('\n');
}

export function renderQuoteDoc(cart, quoteMeta, supplier = DEFAULT_SUPPLIER_INFO) {
  const totalQty = cart.reduce((acc, item) => acc + (Number(item.quantity) || 0), 0);
  const supplySum = cart.reduce((acc, item) => acc + (Number(item.supplyTotal) || 0), 0);
  const vatSum = quoteMeta.vatIncluded ? Math.round(supplySum * 0.1) : 0;
  const grandTotal = supplySum + vatSum;
  const docDate = quoteMeta.docDate || new Date().toISOString().slice(0, 10);
  const docNo = quoteMeta.docNo || `EST-${docDate.replace(/-/g, '')}-01`;

  return `
    <div class="qdoc">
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
            <tr>
              <td>상 호 명 :</td>
              <td><strong>${esc(quoteMeta.customerName || '고객사 귀중')}</strong></td>
            </tr>
            <tr>
              <td>등록번호 :</td>
              <td>${esc(quoteMeta.clientRegNo || '-')}</td>
            </tr>
            <tr>
              <td>대 표 자 :</td>
              <td>${esc(quoteMeta.clientCeo || '-')}</td>
            </tr>
            <tr>
              <td>담 당 자 :</td>
              <td>${esc(quoteMeta.clientPhone || '-')}</td>
            </tr>
          </table>
        </div>

        <div class="qdoc-box supplier">
          <div class="qdoc-box-title">
            <span>공급자 (발행자)</span>
          </div>
          <table class="qdoc-info-table">
            <tr>
              <td>상 호 명 :</td>
              <td><strong>${esc(supplier.name)}</strong></td>
            </tr>
            <tr>
              <td>등록번호 :</td>
              <td>${esc(supplier.regNo)}</td>
            </tr>
            <tr>
              <td>대 표 자 :</td>
              <td>${esc(supplier.ceo)}</td>
            </tr>
            <tr>
              <td>주 소 :</td>
              <td>${esc(supplier.address)}</td>
            </tr>
            <tr>
              <td>담 당 자 :</td>
              <td>${esc(supplier.contact)}</td>
            </tr>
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
            <div style="font-weight:600; color:#e2e8f0; margin-top:2px;">
              ${quoteMeta.vatIncluded ? `₩ ${fmt(vatSum)}` : '별도'}
            </div>
          </div>
        </div>
      </div>

      <table class="qdoc-table">
        <thead>
          <tr>
            <th style="width:40px;">NO</th>
            <th>품목명 및 규격</th>
            <th style="width:80px;">수량(EA)</th>
            <th style="width:90px;">단가(원)</th>
            <th style="width:105px;">공급가액</th>
            <th style="width:90px;">세액(VAT)</th>
          </tr>
        </thead>
        <tbody>
          ${cart
            .map((item, i) => {
              const itemVat = quoteMeta.vatIncluded ? Math.round(item.supplyTotal * 0.1) : 0;
              return `
              <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td>${esc(item.specLabel)}</td>
                <td style="text-align:right;">${fmt(item.quantity)}</td>
                <td style="text-align:right;">${fmt(item.unitPrice)}</td>
                <td style="text-align:right;"><strong>${fmt(item.supplyTotal)}</strong></td>
                <td style="text-align:right;">${quoteMeta.vatIncluded ? fmt(itemVat) : '-'}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" style="text-align:center;">합 계 (Total)</td>
            <td style="text-align:right;">${fmt(totalQty)}</td>
            <td style="text-align:right;">-</td>
            <td style="text-align:right;">${fmt(supplySum)}</td>
            <td style="text-align:right;">${quoteMeta.vatIncluded ? fmt(vatSum) : '별도'}</td>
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
          <div style="color:#475569; white-space:pre-wrap; line-height:1.6;">${esc(
            quoteMeta.note || '* 견적 유효기간: 발행일로부터 30일간\n* 발주 후 제작 및 출고가 진행됩니다.'
          )}</div>
        </div>
      </div>

      <div class="qdoc-footer-sign">
        <img src="./logo.png" alt="IGODA Logo" style="height:34px; width:auto;" />
        <div>${esc(supplier.name)} | ${esc(supplier.contact)} | 이메일: ${esc(supplier.email)}</div>
      </div>
    </div>
  `;
}

export function renderQuoteModal(state) {
  const { cart, quoteMeta, supplierInfo = DEFAULT_SUPPLIER_INFO, showQuoteModal } = state;
  if (!showQuoteModal) return '';

  return `
    <div class="print-modal-backdrop" id="quote-modal-backdrop">
      <div class="print-modal-content">
        <div class="no-print" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px; padding-bottom:14px; border-bottom:1px solid var(--color-hairline);">
          <strong style="font-size:17px;">공식 견적서 미리보기</strong>
          <div style="display:flex; gap:10px;">
            <button class="btn-secondary-pill" id="btn-copy-modal-text">카톡/문자 복사</button>
            <button class="btn-primary" id="btn-print-pdf">인쇄 / PDF 저장</button>
            <button class="btn-pearl" id="btn-close-modal">닫기</button>
          </div>
        </div>

        <div class="no-print" style="margin-bottom:22px; background:var(--color-canvas-parchment); padding:16px; border-radius:12px;">
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">견적 번호</label>
              <input class="input" id="meta-doc-no" value="${esc(quoteMeta.docNo)}" placeholder="EST-20261201-01" />
            </div>
            <div class="form-group">
              <label class="form-label">견적 일자</label>
              <input class="input" type="date" id="meta-doc-date" value="${esc(quoteMeta.docDate)}" />
            </div>
            <div class="form-group">
              <label class="form-label">수신 상호명 (고객사)</label>
              <input class="input" id="meta-customer" value="${esc(quoteMeta.customerName)}" placeholder="예: (주)OOO물류" />
            </div>
            <div class="form-group">
              <label class="form-label">유효기간</label>
              <input class="input" id="meta-valid" value="${esc(quoteMeta.validUntil)}" />
            </div>
            <div class="form-group">
              <label class="form-label">수신 사업자번호</label>
              <input class="input" id="meta-client-reg" value="${esc(quoteMeta.clientRegNo)}" placeholder="예: 123-45-67890" />
            </div>
            <div class="form-group">
              <label class="form-label">수신 대표자</label>
              <input class="input" id="meta-client-ceo" value="${esc(quoteMeta.clientCeo)}" placeholder="예: 홍길동" />
            </div>
            <div class="form-group">
              <label class="form-label">수신 담당자 / 연락처</label>
              <input class="input" id="meta-client-phone" value="${esc(quoteMeta.clientPhone)}" placeholder="예: 김담당 / 010-0000-0000" />
            </div>
            <div class="form-group">
              <label class="form-label">특이사항 / 전달사항</label>
              <input class="input" id="meta-note" value="${esc(quoteMeta.note)}" placeholder="발주 후 제작 및 출고가 진행됩니다." />
            </div>
          </div>

          <details class="qdoc-details">
            <summary>공급자(이고다) · 입금계좌 정보 수정 (자동 저장)</summary>
            <div class="form-grid" style="margin-top:12px;">
              <div class="form-group">
                <label class="form-label">공급자 상호명</label>
                <input class="input" id="sup-name" value="${esc(supplierInfo.name)}" />
              </div>
              <div class="form-group">
                <label class="form-label">공급자 등록번호</label>
                <input class="input" id="sup-reg" value="${esc(supplierInfo.regNo)}" />
              </div>
              <div class="form-group">
                <label class="form-label">공급자 대표자</label>
                <input class="input" id="sup-ceo" value="${esc(supplierInfo.ceo)}" />
              </div>
              <div class="form-group">
                <label class="form-label">공급자 담당자 / 연락처</label>
                <input class="input" id="sup-contact" value="${esc(supplierInfo.contact)}" />
              </div>
              <div class="form-group full">
                <label class="form-label">공급자 주소</label>
                <input class="input" id="sup-address" value="${esc(supplierInfo.address)}" />
              </div>
              <div class="form-group">
                <label class="form-label">이메일</label>
                <input class="input" id="sup-email" value="${esc(supplierInfo.email)}" />
              </div>
              <div class="form-group">
                <label class="form-label">은행명</label>
                <input class="input" id="sup-bank" value="${esc(supplierInfo.bankName)}" />
              </div>
              <div class="form-group">
                <label class="form-label">계좌번호</label>
                <input class="input" id="sup-account" value="${esc(supplierInfo.accountNo)}" />
              </div>
              <div class="form-group">
                <label class="form-label">예금주</label>
                <input class="input" id="sup-holder" value="${esc(supplierInfo.accountHolder)}" />
              </div>
            </div>
          </details>
        </div>

        <div id="quote-doc-slot">
          ${renderQuoteDoc(cart, quoteMeta, supplierInfo)}
        </div>
      </div>
    </div>
  `;
}
