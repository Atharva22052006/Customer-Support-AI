import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { formatPaise } from '../../format';

export function AdminRefundsPage() {
  const { token, user } = useAuth();
  const [refunds, setRefunds] = useState(null);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [pendingId, setPendingId] = useState(null);

  const canDecide = user?.role === 'admin'; // only admins decide; staff can view the queue

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch('/admin/refunds?limit=50', { token });
      setRefunds(data.refunds);
    } catch (err) {
      setError(err.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (refundId, decision) => {
    setActionError(null);
    setPendingId(refundId);
    try {
      await apiFetch(`/admin/refunds/${refundId}/decide`, { method: 'POST', token, body: { decision } });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setPendingId(null);
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!refunds) return <p>Loading…</p>;

  return (
    <div className="page">
      <h1>Admin: Pending refunds</h1>
      {!canDecide && <p className="muted">Staff can view the queue; only an admin can approve or reject.</p>}
      {actionError && <p className="error">{actionError}</p>}
      {refunds.length === 0 && <p>No pending refund requests.</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Refund</th>
            <th>Order</th>
            <th>Amount</th>
            <th>Reason</th>
            {canDecide && <th></th>}
          </tr>
        </thead>
        <tbody>
          {refunds.map((r) => (
            <tr key={r.id}>
              <td>#{r.id}</td>
              <td>
                <Link to={`/admin/orders/${r.order_id}`}>#{r.order_id}</Link>
              </td>
              <td>{formatPaise(r.amount_paise)}</td>
              <td>{r.reason || '—'}</td>
              {canDecide && (
                <td className="row">
                  <button disabled={pendingId === r.id} onClick={() => decide(r.id, 'approved')}>
                    Approve
                  </button>
                  <button disabled={pendingId === r.id} onClick={() => decide(r.id, 'rejected')}>
                    Reject
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
