import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatPaise } from '../format';

function newIdempotencyKey() {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

export function OrderDetailPage() {
  const { id } = useParams();
  const { token } = useAuth();
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [shipment, setShipment] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadError, setLoadError] = useState(null);

  const [actionError, setActionError] = useState(null);
  const [actionPending, setActionPending] = useState(false);
  const [refundReason, setRefundReason] = useState('');

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [detail, historyRes] = await Promise.all([
        apiFetch(`/orders/${id}`, { token }),
        apiFetch(`/orders/${id}/history`, { token }),
      ]);
      setOrder(detail.order);
      setItems(detail.items);
      setShipment(detail.shipment || null);
      setHistory(historyRes.history);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [id, token]);

  useEffect(() => {
    load();
  }, [load]);

  const cancelOrder = async () => {
    setActionError(null);
    setActionPending(true);
    try {
      // backend alone decides whether this is allowed — we just ask and show its reason if refused
      await apiFetch(`/orders/${id}/cancel`, { method: 'POST', token, idempotencyKey: newIdempotencyKey(), body: {} });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionPending(false);
    }
  };

  const requestRefund = async (e) => {
    e.preventDefault();
    setActionError(null);
    setActionPending(true);
    try {
      await apiFetch(`/orders/${id}/refund-request`, {
        method: 'POST',
        token,
        idempotencyKey: newIdempotencyKey(),
        body: { reason: refundReason || undefined },
      });
      setRefundReason('');
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionPending(false);
    }
  };

  if (loadError) return <p className="error">{loadError}</p>;
  if (!order) return <p>Loading…</p>;

  return (
    <div className="page">
      <h1>Order #{order.id}</h1>
      <p>
        Status: <span className={`status status-${order.status}`}>{order.status}</span>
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

      <h2>Status timeline</h2>
      <ol className="timeline">
        {history.map((h) => (
          <li key={h.id}>
            <strong>{h.status}</strong> — {new Date(h.created_at).toLocaleString()}
            {h.reason && <span className="muted"> ({h.reason})</span>}
          </li>
        ))}
      </ol>

      <h2>Shipment tracking</h2>
      {shipment ? (
        <p>
          Status: {shipment.status}
          {shipment.carrier && ` · Carrier: ${shipment.carrier}`}
          {shipment.tracking_no && ` · Tracking: ${shipment.tracking_no}`}
        </p>
      ) : (
        <p className="muted">No shipment information yet.</p>
      )}

      {actionError && <p className="error">{actionError}</p>}

      <div className="row">
        <button onClick={cancelOrder} disabled={actionPending}>
          Cancel order
        </button>
      </div>

      <h2>Request a refund</h2>
      <form onSubmit={requestRefund} className="row">
        <input
          type="text"
          placeholder="Reason (optional)"
          value={refundReason}
          onChange={(e) => setRefundReason(e.target.value)}
        />
        <button type="submit" disabled={actionPending}>
          Request refund
        </button>
      </form>
    </div>
  );
}
