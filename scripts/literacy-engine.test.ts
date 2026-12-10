// 문해력 진단 엔진 테스트 (npx tsx --test scripts/literacy-engine.test.ts)
// 원본 프로그램(Korean Test)의 설계 규칙(레벨 컷, 영역 판정, 출제 수)이 그대로 이식되었는지 확인합니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import seed from '../lib/literacy-item-bank.json';
import {
  AREAS, FIXED_PLAN, PER_AREA, TOTAL_OF_BAND, bankCoverage, categorize, expectedChoiceCount, judgeArea, levelOf, parseGradeStep, publicItem, selectItems, summarize,
  type Band, type ItemBank, type ItemResponse, type LiteracyItem,
} from '../lib/literacy-engine';

const bank = { version: 'test', items: (seed as any).items as LiteracyItem[] } as ItemBank;

test('문항 수: 밴드0=15, 밴드1·2=35 (영역당 3/7문항), 전체 341문항·선정 256문항', () => {
  assert.equal(bank.items.length, 341);
  assert.equal(bank.items.filter((i) => i.status === '선정').length, 256);
  assert.equal(selectItems(bank, 0).length, 15);
  assert.equal(selectItems(bank, 1).length, 35);
  assert.equal(selectItems(bank, 2).length, 35);
  assert.deepEqual(TOTAL_OF_BAND, { 0: 15, 1: 35, 2: 35 });
});

test('"선정" 문항만(첫 응시 기준), 해당 밴드 문항만 출제된다', () => {
  for (const band of [0, 1, 2] as Band[]) {
    for (const it of selectItems(bank, band)) {
      assert.equal(it.status, '선정');
      assert.equal(it.band, band);
    }
  }
});

test('영역 순서(어휘→학습도구어→요약→비교→추론)대로 출제된다', () => {
  for (const band of [0, 1, 2] as Band[]) {
    const order = selectItems(bank, band).map((i) => AREAS.indexOf(i.area));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
  }
});

test('학습도구어 층화 추첨 및 고정 4영역 쉬움3+어려움4 구성이 지켜진다', () => {
  const a = selectItems(bank, 1, () => 0.1), b = selectItems(bank, 1, () => 0.9);
  const fixed = (l: LiteracyItem[]) => l.filter((i) => i.area !== '학습도구어').map((i) => i.id);
  assert.deepEqual(fixed(a), fixed(b));
  const tool = (l: LiteracyItem[]) => l.filter((i) => i.area === '학습도구어').map((i) => i.id);
  assert.notDeepEqual(tool(a), tool(b));

  // 밴드1 학습도구어: 1학년 2 + 2학년 3 + 3학년 2
  const strata1 = selectItems(bank, 1).filter((i) => i.area === '학습도구어').map((i) => i.stratum);
  assert.equal(strata1.filter((s) => s === '1').length, 2);
  assert.equal(strata1.filter((s) => s === '2').length, 3);
  assert.equal(strata1.filter((s) => s === '3').length, 2);

  // 밴드2 학습도구어: 3학년 2 + 4학년 3 + 5학년 2
  const strata2 = selectItems(bank, 2).filter((i) => i.area === '학습도구어').map((i) => i.stratum);
  assert.equal(strata2.filter((s) => s === '3').length, 2);
  assert.equal(strata2.filter((s) => s === '4').length, 3);
  assert.equal(strata2.filter((s) => s === '5').length, 2);

  // 밴드1·2 고정 4영역: 각 영역 쉬움 3 + 어려움 4
  for (const band of [1, 2] as Band[]) {
    const items = selectItems(bank, band);
    for (const area of AREAS.filter((x) => x !== '학습도구어')) {
      const group = items.filter((i) => i.area === area);
      assert.equal(group.length, 7);
      for (const [s, count] of FIXED_PLAN[band]!) {
        assert.equal(group.filter((i) => i.stratum === s).length, count, `${band}/${area}/${s}`);
      }
    }
  }
});

test('재응시(avoid) 시 밴드1·2는 전 문항(35/35)이 새 문항으로 교체되며 층 구성을 유지한다', () => {
  for (const band of [1, 2] as Band[]) {
    const first = selectItems(bank, band, () => 0.13);
    const avoid = new Set(first.map((i) => i.id));
    const second = selectItems(bank, band, () => 0.37, avoid);
    assert.equal(second.length, 35);
    const overlap = second.filter((i) => avoid.has(i.id));
    assert.equal(overlap.length, 0, `band ${band} overlap: ${overlap.map((x) => x.id).join(',')}`);
    for (const area of AREAS.filter((x) => x !== '학습도구어')) {
      const group = second.filter((i) => i.area === area);
      assert.equal(group.filter((i) => i.stratum === '쉬움').length, 3);
      assert.equal(group.filter((i) => i.stratum === '어려움').length, 4);
    }
  }
});

test('레벨 컷: 2026-12-10 개편 35문항 컷과 일치', () => {
  assert.deepEqual([0, 5, 6, 9, 10, 12, 13, 15].map((c) => levelOf(0, c)), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual([0, 10, 11, 18, 19, 25, 26, 30, 31, 35].map((c) => levelOf(1, c)), [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  assert.deepEqual([0, 10, 11, 18, 19, 25, 26, 30, 31, 35].map((c) => levelOf(2, c)), [6, 6, 7, 7, 8, 8, 9, 9, 10, 10]);
});

test('영역 판정: 7문항 7/6/4~5/0~3, 3문항 3/2/0~1', () => {
  assert.deepEqual([7, 6, 5, 4, 3, 0].map((c) => judgeArea(1, c)), ['기대 이상', '도달', '근접', '근접', '보완 필요', '보완 필요']);
  assert.deepEqual([3, 2, 1, 0].map((c) => judgeArea(0, c)), ['도달', '근접', '보완 필요', '보완 필요']);
});

test('기대 구간 대비 총평', () => {
  assert.equal(categorize(7, 2), 'above');
  assert.equal(categorize(5, 2), 'at');
  assert.equal(categorize(4, 2), 'near');
  assert.equal(categorize(2, 2), 'needs-support');
});

function respond(items: LiteracyItem[], rightCount: number): ItemResponse[] {
  return items.map((it, i) => ({ itemId: it.id, area: it.area, choice: i < rightCount ? it.answer : (it.answer + 1) % it.choices.length, correct: i < rightCount, ms: 1000 }));
}

test('바닥/천장 보정 플래그 (35문항 경계)', () => {
  const items1 = selectItems(bank, 1);
  assert.equal(summarize(1, 1, respond(items1, 10), 35).floor, true);   // 28.6% ≤ 30%
  assert.equal(summarize(1, 1, respond(items1, 11), 35).floor, false);  // 31.4% > 30%
  assert.equal(summarize(1, 1, respond(items1, 32), 35).ceiling, true); // 91.4% ≥ 90%
  assert.equal(summarize(1, 1, respond(items1, 31), 35).ceiling, false); // 88.6% < 90%
  const items2 = selectItems(bank, 2);
  assert.equal(summarize(2, 4, respond(items2, 35), 35).ceiling, false); // 최상위 밴드는 천장 권장 없음
  assert.equal(summarize(0, 0, respond(selectItems(bank, 0), 0), 15).floor, false); // 7세는 바닥 권장 없음
});

test('요약 결과: 영역별 정답 수가 응답과 일치', () => {
  const items = selectItems(bank, 2);
  const result = summarize(2, 3, respond(items, 35), 35);
  assert.equal(result.correct, 35);
  assert.equal(result.level, 10);
  assert.ok(result.areas.every((a) => a.correct === PER_AREA[2] && a.judgement === '기대 이상'));
});

test('학생에게 내려가는 문항에는 정답과 출제 근거가 없다', () => {
  const pub = publicItem(selectItems(bank, 1)[0]) as any;
  assert.equal('answer' in pub, false);
  assert.equal('rationale' in pub, false);
});

test('학년 문자열 해석', () => {
  assert.equal(parseGradeStep('7세'), 0);
  assert.equal(parseGradeStep('유치'), 0);
  assert.equal(parseGradeStep('초1'), 1);
  assert.equal(parseGradeStep('초등 3학년'), 3);
  assert.equal(parseGradeStep('초4'), 4);
  assert.equal(parseGradeStep('초6'), 4); // 초5 이상은 4로 보정
  assert.equal(parseGradeStep(''), null);
  assert.equal(parseGradeStep('중1'), null);
});

test('기본 문항 은행은 모든 밴드·영역에서 규정 수 이상의 선정 문항을 가진다', () => {
  for (const row of bankCoverage(bank.items)) assert.ok(row.selected >= row.required, `${row.band}/${row.area}`);
});

test('모든 문항의 보기 수(밴드1 학습도구어 3층=4보기 포함)와 정답 번호가 규격에 맞는다', () => {
  for (const it of bank.items) {
    assert.equal(it.choices.length, expectedChoiceCount(it.band, it.area, it.stratum), it.id);
    assert.ok(it.answer >= 0 && it.answer < it.choices.length, it.id);
  }
});

