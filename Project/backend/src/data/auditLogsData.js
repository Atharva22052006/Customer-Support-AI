// append-only: this module exposes no update or delete.

function append(trx, { actorId = null, action, entityType, entityId, payload = null }) {
  return trx('audit_logs').insert({
    actor_id: actorId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    payload_json: payload ? JSON.stringify(payload) : null,
  });
}

function listByEntity(db, entityType, entityId) {
  return db('audit_logs').where({ entity_type: entityType, entity_id: entityId }).orderBy('id');
}

module.exports = { append, listByEntity };
