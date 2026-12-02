import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { formatPaise } from '../format';

export function CartPage() {
  const { items, setQty, removeItem, totalPaise } = useCart();
  const navigate = useNavigate();

  if (items.length === 0) {
    return (
      <div className="page">
        <h1>Cart</h1>
        <p>
          Your cart is empty. <Link to="/products">Browse products</Link>.
        </p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Cart</h1>
      <table className="table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Qty</th>
            <th>Price</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.productId}>
              <td>{item.name}</td>
              <td>
                <input
                  type="number"
                  min={1}
                  value={item.qty}
                  onChange={(e) => setQty(item.productId, Number(e.target.value))}
                />
              </td>
              <td>{formatPaise(item.pricePaise * item.qty)}</td>
              <td>
                <button onClick={() => removeItem(item.productId)}>Remove</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="price">Total: {formatPaise(totalPaise)}</p>
      <button onClick={() => navigate('/checkout')}>Checkout</button>
    </div>
  );
}
