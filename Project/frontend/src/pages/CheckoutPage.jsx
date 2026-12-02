import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../api';
import { formatPaise } from '../format';

export function CheckoutPage() {
  const { items, totalPaise, clear } = useCart();
  const { token } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  if (items.length === 0) {
    return (
      <div className="page">
        <h1>Checkout</h1>
        <p>
          Your cart is empty. <Link to="/products">Browse products</Link>.
        </p>
      </div>
    );
  }

  const placeOrder = async () => {
    setError(null);
    setLoading(true);
    try {
      const body = { items: items.map((i) => ({ productId: i.productId, qty: i.qty })) };
      const result = await apiFetch('/orders', { method: 'POST', body, token });
      clear();
      navigate(`/orders/${result.orderId}`);
    } catch (err) {
      // backend decides eligibility (e.g. insufficient stock) — show its reason verbatim
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page page-narrow">
      <h1>Checkout</h1>
      <ul>
        {items.map((i) => (
          <li key={i.productId}>
            {i.name} × {i.qty} — {formatPaise(i.pricePaise * i.qty)}
          </li>
        ))}
      </ul>
      <p className="price">Total: {formatPaise(totalPaise)}</p>
      {error && <p className="error">{error}</p>}
      <button onClick={placeOrder} disabled={loading}>
        {loading ? 'Placing order…' : 'Place order'}
      </button>
    </div>
  );
}
