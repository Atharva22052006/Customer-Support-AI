import { createContext, useContext, useState } from 'react';

const CartContext = createContext(null);

function readStored() {
  try {
    return JSON.parse(localStorage.getItem('cart') || '[]');
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readStored);

  const persist = (next) => {
    localStorage.setItem('cart', JSON.stringify(next));
    setItems(next);
  };

  const addItem = (product, qty = 1) => {
    const existing = items.find((i) => i.productId === product.id);
    if (existing) {
      persist(items.map((i) => (i.productId === product.id ? { ...i, qty: i.qty + qty } : i)));
    } else {
      persist([...items, { productId: product.id, name: product.name, pricePaise: product.price_paise, qty }]);
    }
  };

  const setQty = (productId, qty) => {
    if (qty <= 0) return removeItem(productId);
    persist(items.map((i) => (i.productId === productId ? { ...i, qty } : i)));
  };

  const removeItem = (productId) => persist(items.filter((i) => i.productId !== productId));

  const clear = () => persist([]);

  const totalPaise = items.reduce((sum, i) => sum + i.pricePaise * i.qty, 0);

  return (
    <CartContext.Provider value={{ items, addItem, setQty, removeItem, clear, totalPaise }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
