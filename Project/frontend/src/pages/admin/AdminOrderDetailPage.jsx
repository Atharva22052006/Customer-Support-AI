import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiFetch } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { formatPaise } from '../../format';

const STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'refund_requested', 'refunded'];

export function AdminOrderDetailPage() {
  const { id } = useParams();
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const [toStatus, setToStatus] = useState('');
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const result = await apiFetch(`/admin/orders/${id}`, { token });
      setData(result);
    } catch (err) {
      setError(err.message);
    }
  }, [id, token]);

  useEffect(() => {
    load();
  }, [load]);

  const advance = async (e) => {
    e.preventDefault();
    setActionError(null);
    setPending(true);
    try {
      // backend alone validates the transition — we just submit the requested target status
      await apiFetch(`/admin/orders/${id}/advance-status`, {
        method: 'POST',
        token,
        body: { toStatus, reason: reason || undefined },
      });
      setReason('');
      setToStatus('');
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setPending(false);
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p>Loading…</p>;

  const { order, items, history, shipment } = data;

  return (
    <div className="page">
      <Link to="/admin/orders">&larr; Back to orders</Link>
      <h1>Admin: Order #{order.id}</h1>
      <p>
        Customer: user #{order.user_id} · Status: <span className={`status status-${order.status}`}>{order.status}</span>
      </p>
      <p className="price">Total: {formatPaise(order.total_paise)}</p>

      <h2>Items</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            Product #{item.product_id} × {item.qty} — {formatPaise(item.price_paise * item.qty)}
          </li>
        ))}
      </ul>

      <h2>Status history</h2>
      <ol className="timeline">
        {history.map((h) => (
          <li key={h.id}>
            <strong>{h.status}</strong> — {new Date(h.created_at).toLocaleString()}
            {h.reason && <span className="muted"> ({h.reason})</span>}
          </li>
        ))}
      </ol>

      <h2>Shipment</h2>
      {shipment ? (
        <p>
          Status: {shipment.status}
          {shipment.carrier && ` · Carrier: ${shipment.carrier}`}
          {shipment.tracking_no && ` · Tracking: ${shipment.tracking_no}`}
        </p>
      ) : (
        <p className="muted">No shipment record.</p>
      )}

      <h2>Advance status</h2>
      {actionError && <p className="error">{actionError}</p>}
      <form onSubmit={advance} className="row">
        <select value={toStatus} onChange={(e) => setToStatus(e.target.value)} required>
          <option value="" disabled>
            Select new status
          </option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input type="text" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button type="submit" disabled={pending || !toStatus}>
          Apply
        </button>
      </form>
    </div>
  );
}
