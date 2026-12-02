import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { formatPaise } from '../../format';

const STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'refund_requested', 'refunded'];

export function AdminOrdersPage() {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const status = params.get('status') || '';
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setError(null);
    const query = new URLSearchParams({ page, limit: 15 });
    if (status) query.set('status', status);
    apiFetch(`/admin/orders?${query}`, { token })
      .then((data) => setOrders(data.orders))
      .catch((err) => setError(err.message));
  }, [page, status, token]);

  return (
    <div className="page">
      <h1>Admin: Orders</h1>
      <div className="row">
        <label>
          Filter by status
          <select value={status} onChange={(e) => setParams({ page: 1, status: e.target.value })}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      {!orders && !error && <p>Loading…</p>}
      {orders && (
        <table className="table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>#{o.id}</td>
                <td>user #{o.user_id}</td>
                <td>
                  <span className={`status status-${o.status}`}>{o.status}</span>
                </td>
                <td>{formatPaise(o.total_paise)}</td>
                <td>
                  <Link to={`/admin/orders/${o.id}`}>Manage</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="pagination">
        <button disabled={page <= 1} onClick={() => setParams({ page: page - 1, status })}>
          Previous
        </button>
        <span>Page {page}</span>
        <button disabled={!orders || orders.length < 15} onClick={() => setParams({ page: page + 1, status })}>
          Next
        </button>
      </div>
    </div>
  );
}
