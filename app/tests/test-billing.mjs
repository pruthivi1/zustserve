import Stripe from 'stripe';
import assert from 'node:assert/strict';
import { billingPage, resolveSubscription } from '../backend/billing.mjs';
const price = 'price_fixture',
  secret = 'whsec_fixture',
  customer = 'cus_fixture';
let status = 'active',
  actual = price;
const stripe = new Stripe('sk_test_fixture');
const client = {
  webhooks: stripe.webhooks,
  subscriptions: {
    list: async (args) => {
      assert.equal(args.customer, customer);
      return { data: [{ status, items: { data: [{ price: { id: actual } }] } }] };
    },
  },
  customers: { create: async () => ({ id: customer }) },
  checkout: {
    sessions: {
      create: async (input) => {
        assert.equal(input.customer, customer);
        assert.equal(input.line_items[0].price, price);
        return { url: 'checkout' };
      },
    },
  },
  billingPortal: {
    sessions: {
      create: async (input) => {
        assert.equal(input.customer, customer);
        return { url: 'manage' };
      },
    },
  },
};
const payload = JSON.stringify({
  type: 'customer.subscription.updated',
  data: { object: { customer } },
});
const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
const read = () => resolveSubscription(client, payload, header, { price, secret });
assert.deepEqual(await read(), { customer, paid: true });
await assert.rejects(() => resolveSubscription(client, payload + ' ', header, { price, secret }));
actual = 'different';
assert.equal((await read()).paid, false);
actual = price;
status = 'canceled';
assert.equal((await read()).paid, false);
const page = {
  workspace: 'fixture',
  origin: 'http://127.0.0.1:4173',
  price,
  email: 'fixture@example.com',
};
let remembered;
assert.equal((await billingPage(client, page, (c) => (remembered = c))).url, 'checkout');
assert.equal(remembered, customer);
status = 'active';
assert.equal((await billingPage(client, { ...page, customer })).url, 'manage');
console.log(
  'PASS signed event, rejected altered payload, plan matching, cancellation, checkout and subscription portal routing (mock Stripe transport)',
);
