function createMany(trx, orderId, items) {
  const rows = items.map((i) => ({
    order_id: orderId,
    product_id: i.productId,
    qty: i.qty,
    price_paise: i.pricePaise,
  }));
  return trx('order_items').insert(rows);
}

function listByOrder(db, orderId) {
  return db('order_items').where({ order_id: orderId });
}

module.exports = { createMany, listByOrder };
