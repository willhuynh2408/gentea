export const criterionLabels = {
  tea_type: 'Loại trà', origin: 'Vùng nguyên liệu', moisture: 'Độ ẩm tối đa (%)',
  sensory: 'Cảm quan đạt', contaminants: 'Kiểm tra tạp chất đạt',
} as const;
export type CriterionField = keyof typeof criterionLabels;
export type Criterion = { field: CriterionField; expected: string | number | boolean };
export type CriterionResult = Criterion & { observed: Criterion['expected'] | null; status: 'PASS' | 'FAIL' | 'UNKNOWN'; evidence: string | null };
export type Evaluation = { outcome: 'MATCH' | 'MISMATCH' | 'UNKNOWN'; results: CriterionResult[] };
export type MatchLot = {
  id: string; code: string; tea_type: string; origin: string; received_on: string; available_grams: number; reserved_grams: number;
  managed: number; archived: number; release_status: string; qc_status: string; hold_reason: string;
  qc_id: string | null; release_id: string | null; moisture: number | null; sensory: number | null; contaminants: number | null;
};

export function compareLot(lot: MatchLot, criteria: Criterion[]): Evaluation {
  const results = criteria.map<CriterionResult>(criterion => {
    const { field, expected } = criterion;
    const origin = field === 'tea_type' || field === 'origin';
    const measured = origin || lot.qc_id ? lot[field] : null;
    const observed = field === 'sensory' || field === 'contaminants' ? measured === null ? null : measured === 1 : measured;
    let status: CriterionResult['status'] = 'UNKNOWN';
    if (observed !== null && observed !== '') {
      const pass = typeof observed === 'string' && typeof expected === 'string'
        ? observed.normalize('NFC').toLocaleLowerCase('vi') === expected.normalize('NFC').toLocaleLowerCase('vi')
        : field === 'moisture' && typeof observed === 'number' && typeof expected === 'number'
          ? observed <= expected : observed === expected;
      status = pass ? 'PASS' : 'FAIL';
    }
    return { ...criterion, observed, status, evidence: origin ? lot.id : lot.qc_id };
  });
  return { results, outcome: results.some(row => row.status === 'FAIL') ? 'MISMATCH' : results.some(row => row.status === 'UNKNOWN') ? 'UNKNOWN' : 'MATCH' };
}

export function matchBasis(lot: MatchLot) {
  return JSON.stringify([lot.tea_type, lot.origin, lot.qc_id, lot.release_id, lot.release_status, lot.qc_status, lot.managed, lot.archived]);
}

export function isReleased(lot: MatchLot) {
  return !!(lot.managed && !lot.archived && lot.release_status === 'RELEASED' && lot.qc_status === 'PASSED' && lot.release_id && lot.qc_id);
}
