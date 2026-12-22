// The browser never sets the subscription tier. Resolve current entitlements
// from the provider after a signed subscription notification.
export async function resolveSubscription(client, raw, signature, { secret, price }) {
  const event = client.webhooks.constructEvent(raw, signature, secret);
  if (!event.type.startsWith('customer.subscription.')) return null;
  const customer = event.data.object.customer;
  const list = await client.subscriptions.list({ customer, status: 'all', limit: 100 });
  const paid = list.data.some(
    (subscription) =>
      ['active', 'trialing'].includes(subscription.status) &&
      subscription.items.data.some((line) => line.price.id === price),
  );
  return { customer, paid };
}

export async function billingPage(
  client,
  { workspace, customer, email, paid, price, origin },
  remember,
) {
  if (!customer) {
    customer = (
      await client.customers.create({ email }, { idempotencyKey: 'customer-' + workspace })
    ).id;
    remember(customer);
  }
  const url = origin + '/#Settings';
  if (paid) return client.billingPortal.sessions.create({ customer, return_url: url });
  const current = await client.subscriptions.list({ customer, status: 'all', limit: 100 });
  const existing = current.data.some(
    (sub) =>
      !['canceled', 'incomplete_expired'].includes(sub.status) &&
      sub.items.data.some((item) => item.price.id === price),
  );
  if (existing) return client.billingPortal.sessions.create({ customer, return_url: url });
  // Coalesce repeated clicks while the hosted checkout is being opened.
  return client.checkout.sessions.create(
    {
      customer,
      mode: 'subscription',
      line_items: [{ price, quantity: 1 }],
      success_url: url,
      cancel_url: url,
    },
    {
      idempotencyKey: 'checkout-' + workspace + '-' + price + '-' + Math.floor(Date.now() / 300000),
    },
  );
}
