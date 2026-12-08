// 주요 행동 기록. PIN·비밀번호 같은 비밀값은 detail 에 넣지 않는다.
export function audit(db, { branchId = null, actorKind, actorId = null, action, target = '', detail = '' }) {
  return db.prepare(
    'INSERT INTO audit_log (branch_id, actor_kind, actor_id, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(branchId, actorKind, actorId, action, String(target), String(detail)).run();
}
