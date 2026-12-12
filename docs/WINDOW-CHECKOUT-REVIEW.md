# WoodenMax window checkout review

This change is an upload-and-review stage, not a checkout launch. The existing
mobile estimate and Request Order remain available. Mirror checkout uses its
existing payment pathway. The new review endpoint never starts a charge.

## GitHub to Cloudflare

The existing `jolly-field-be49` Worker is connected to this repository. Keep
**Disable builds** enabled while reviewing the pull request. Test changes in GitHub
with the **Payment Worker checks** workflow; no Cloudflare or Razorpay credentials
are needed for it.

When a controlled upload is desired, enter the following settings before
allowing any builds to run:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `node --test tools/test-window-checkout-stage.mjs tools/test-order-pipeline.mjs tools/test-estimate-order-review.cjs` |
| Deploy command | `npx wrangler versions upload` |
| Enable Preview builds | Off until the preview has isolated test credentials and data |

The upload command stores a Worker version but does not promote it to active
traffic. Verify that Cloudflare's displayed command is correct. Version URLs
can use the resources configured on that version: do not create payment orders,
write to D1, send test emails or enter card details on a version URL configured
with production bindings. Use a separate preview or local fixtures with test
bindings. Existing active deployments and their secrets are not changed by the
GitHub test workflow.

## Review contribution

`POST /api/window-checkout/review` is inert unless
`WINDOW_CHECKOUT_REVIEW_ENABLED` is set to `1`. The server rechecks exactly the
selected line with WEOS, totals in paise and adds GST on the goods subtotal.
The optional `WINDOW_DELIVERY_QUOTES_JSON` is a merchant-verified map of
destination PIN to `{"scope":"supply_installation","freightTotalPaise":...}`
where freight is the final amount including any applicable tax. There is no
default PIN, free delivery or freight price. Unavailable scope or freight,
indicative rates, export or any unverified configuration stays manual. No
customer identity is needed to review a price.

## Remaining go-live checks

- Confirm delivery/installation and freight rules with real fulfilment data.
- Persist a short-lived verified final quote and bind its immutable total,
  currency and version to the Razorpay order.
- Validate captured payments against that stored amount and payment reference;
  exercise on test credentials, isolated data, receipts and duplicate callbacks.
- Only after these checks, release the payment button through a controlled
  promotion. The review response always returns `canPay: false`.

References:
- [Cloudflare build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
- [Cloudflare version URLs and resource sharing](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)
- [Razorpay Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)

## Run the isolated Razorpay sandbox path

Create a **separate test Worker** (or an independently configured Worker Preview).
Do not add these settings to the active payment Worker. Set
`WINDOW_CHECKOUT_SANDBOX=1`, `WINDOW_CHECKOUT_REVIEW_ENABLED=1`, and a supported
test delivery PIN in `WINDOW_DELIVERY_QUOTES_JSON`. Add test-only
`WINDOW_TEST_RAZORPAY_KEY_ID` and `WINDOW_TEST_RAZORPAY_KEY_SECRET`, and a random
`WINDOW_TEST_CHECKOUT_SIGNING_SECRET` with at least 32 characters, using
Cloudflare's secrets settings. Leave the old `RAZORPAY_KEY_ID` unset here. Never
place secret values in Git or chat.

Set `window.WOODENMAX_WINDOW_TEST_API` to this isolated HTTPS Worker origin in
the **Pages preview only**, before its estimate script runs. The preview cart
will show **Test window payment** for window-only carts. The buyer checks
subtotal, GST, freight and total before pressing the second, amount-labelled
button. The server signs the accepted amount, creates a test order for exactly
that amount, and verifies the captured test payment against it. Test responses
do not write to D1, schedule fulfilment or send emails. Existing live checkout
continues to ignore this test option, and the sandbox endpoints reject Workers
with live/legacy Razorpay keys.

Use a known verified WEOS configuration, or an isolated review fixture for
automated testing. An indicative configuration cannot be paid even here. Tests
exercise the official gateway contract with mocked responses; a successful
mock test is not a live or Razorpay-dashboard transaction.

### Git-integrated Worker preview

The `[previews.vars]` block intentionally enables smoke mode only. It sets no database,
email, Browser Rendering, or Razorpay bindings. `GET /health` reports
`mode: "preview-smoke"` and `paymentsEnabled: false`; order, payment, and write routes
are closed. A successful Git preview build does not enable checkout. Use a separately
configured sandbox Worker with test credentials for an end-to-end payment test.

### 75/25 terms and custom payment

The sandbox Place Order button checks the configured cart and delivery PIN, shows
the GST-inclusive final total and 75% / 25% split, then allows the buyer to choose
advance, full balance, or another amount before clicking Pay. The quote is sealed
on the server, and the server validates the selected amount before requesting a
Razorpay Test Mode order. Payment capture is verified before showing a test receipt.

Safe production release still requires binding payments to a verified, accepted
quote and its version with the final delivery and GST breakdown. Keep a durable
ledger of verified captures per quote, process provider events idempotently, and
reserve any pending payment amount to prevent concurrent overpayment. Confirm an
order only when captured funds reach the 75% advance. Show a below-advance payment
as received without confirming the order. Do not release delivery until the
outstanding balance is zero. Paid, outstanding and eligibility are computed by
the server, never by the customer's submitted amount. Sandbox capture writes
nothing to a production ledger and does not create a real order.

### No embedded checkout: Pay Estimate

The new test UI opens an exact-amount Razorpay Standard Payment Link instead of
loading an embedded Razorpay checkout. It shows the chosen 75% advance, full
amount, or custom amount before creating a link. It rechecks the link and captured
payment server-side, confirming the ID, amount and currency before showing a test
receipt summary. No live keys, email, or production database are used.

Production must preserve the exact estimate PDF snapshot and quote version
before creating a real link. Once a capture is reconciled, generate a separate
amount slip from the persisted payment (payment ID, paid now, paid to date, balance,
GST-inclusive quote total). Serve both documents to the authenticated buyer and
queue the same files for the buyer and the merchant, once per captured payment.
For estimate-only sharing, send only the estimate PDF when the customer explicitly
requests a copy; do not include a payment slip for an unpaid estimate or silently
email other recipients. No PDF or email is wired to the test preview.

### Estimate and payment documents

Migration `0002_window_estimate_payments.sql` and `worker/window-estimate-receipts.js`
provide a quote-version ledger and delivery jobs. The payment flow must:

1. Save an approved quote with immutable PDF bytes, a verified customer email,
   its version and the final GST-inclusive total. The module checks the PDF hash.
2. Register an amount-bound hosted link from the merchant's Razorpay account.
   Only one link stays open for an estimate at a time. Do not register a
   replacement until the previous link is confirmed cancelled in Razorpay.
3. Verify the Razorpay callback signature, fetch the link and the payment over
   the merchant API, then call the ledger. A capture and both delivery jobs are
   recorded atomically. A duplicate notification cannot duplicate a record.
4. Serve authorized customer downloads and deliver jobs with the original
   estimate plus one persisted receipt PDF. Estimate-only email sends no receipt.

The migration is not applied to production. No public payment or email routes are
enabled by this commit. Before live, connect the merchant approval and verified
provider callback, private PDF storage, worker renderer, and controlled mail
processing. Run the complete flow with sandbox capture and test inboxes. Check
provider idempotency limits before retrying an uncertain delivery outside the
provider's idempotency window, and reconcile cancellations/refunds outside this
capture-only ledger.

### Hosted payment notification and PDF delivery wiring

The draft Worker routes Razorpay Standard Payment Link capture notifications to
`POST /api/window-estimate/payment-webhook`. Enable only `payment_link.paid` for
that endpoint and configure its own webhook secret. It verifies the signature and
re-reads the registered link and captured payment from Razorpay before crediting
the estimate. Existing mirror webhook routing is not changed.

A separate email flag and private PDF binding control document delivery. The
system sends the same immutable approved PDF plus the same receipt to the two
verified addresses. Failed deliveries stay pending and cron retries within the
provider idempotency window. Before production, apply the database migration,
bind the private PDF bucket and rendering, provision one accepted quote and
verified delivery total, and run a complete Test Mode capture against test inboxes.
Do not enable the customer button for estimates without an approved payable quote.
