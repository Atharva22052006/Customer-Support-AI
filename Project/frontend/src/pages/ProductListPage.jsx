import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api';
import { formatPaise } from '../format';
import { useCart } from '../context/CartContext';

export function ProductListPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);
  const { addItem } = useCart();

  useEffect(() => {
    setError(null);
    apiFetch(`/products?page=${page}&limit=12`)
      .then((data) => setProducts(data.products))
      .catch((err) => setError(err.message));
  }, [page]);

  if (error) return <p className="error">{error}</p>;
  if (!products) return <p>Loading…</p>;

  return (
    <div className="page">
      <h1>Products</h1>
      {products.length === 0 && <p>No products on this page.</p>}
      <div className="grid">
        {products.map((p) => (
          <div className="card" key={p.id}>
            <Link to={`/products/${p.id}`}>
              <h3>{p.name}</h3>
            </Link>
            <p>{formatPaise(p.price_paise)}</p>
            <p className="muted">{p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}</p>
            <button disabled={p.stock <= 0} onClick={() => addItem(p, 1)}>
              Add to cart
            </button>
          </div>
        ))}
      </div>
      <div className="pagination">
        <button disabled={page <= 1} onClick={() => setParams({ page: page - 1 })}>
          Previous
        </button>
        <span>Page {page}</span>
        <button disabled={products.length < 12} onClick={() => setParams({ page: page + 1 })}>
          Next
        </button>
      </div>
    </div>
  );
}
