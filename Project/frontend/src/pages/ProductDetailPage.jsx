import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { formatPaise } from '../format';
import { useCart } from '../context/CartContext';

export function ProductDetailPage() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState(null);
  const [qty, setQty] = useState(1);
  const { addItem } = useCart();

  useEffect(() => {
    setError(null);
    setProduct(null);
    apiFetch(`/products/${id}`)
      .then((data) => setProduct(data.product))
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!product) return <p>Loading…</p>;

  return (
    <div className="page page-narrow">
      <Link to="/products">&larr; Back to products</Link>
      <h1>{product.name}</h1>
      <p>{product.description}</p>
      <p className="price">{formatPaise(product.price_paise)}</p>
      <p className="muted">{product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}</p>
      <div className="row">
        <input
          type="number"
          min={1}
          max={Math.max(product.stock, 1)}
          value={qty}
          onChange={(e) => setQty(Number(e.target.value))}
          disabled={product.stock <= 0}
        />
        <button disabled={product.stock <= 0} onClick={() => addItem(product, qty)}>
          Add to cart
        </button>
      </div>
    </div>
  );
}
