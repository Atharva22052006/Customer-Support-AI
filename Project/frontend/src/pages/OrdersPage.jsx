import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatPaise } from '../format';

export function OrdersPage() {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setError(null);
    apiFetch(`/orders?page=${page}&limit=10`, { token })
      .then((data) => setOrders(data.orders))
      .catch((err) => setError(err.message));
  }, [page, token]);

  if (error) return <p className="error">{error}</p>;
  if (!orders) return <p>Loading…</p>;

  return (
    <div className="page">
      <h1>My orders</h1>
      {orders.length === 0 && <p>No orders yet.</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Status</th>
            <th>Total</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>#{o.id}</td>
              <td>
                <span className={`status status-${o.status}`}>{o.status}</span>
              </td>
              <td>{formatPaise(o.total_paise)}</td>
              <td>
                <Link to={`/orders/${o.id}`}>View</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pagination">
        <button disabled={page <= 1} onClick={() => setParams({ page: page - 1 })}>
          Previous
        </button>
        <span>Page {page}</span>
        <button disabled={orders.length < 10} onClick={() => setParams({ page: page + 1 })}>
          Next
        </button>
      </div>
    </div>
  );
}
