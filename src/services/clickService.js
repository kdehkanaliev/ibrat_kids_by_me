const crypto = require('crypto');

const CLICK_SECRET_KEY = process.env.CLICK_SECRET_KEY;
const CLICK_MERCHANT_ID = process.env.CLICK_MERCHANT_ID;
const CLICK_SERVICE_ID = process.env.CLICK_SERVICE_ID;
const CLICK_RETURN_URL = process.env.CLICK_RETURN_URL;

/**
 * Generate MD5 hash (Click Shop API signature algorithm).
 * Official Click docs: md5(click_trans_id + service_id + secret_key + merchant_trans_id + amount + action + sign_time)
 */
function md5(input) {
  return crypto.createHash('md5').update(input, 'utf8').digest('hex');
}

/**
 * Verify the signature of a Click Prepare request.
 * Official formula: md5(click_trans_id + service_id + secret_key + merchant_trans_id + amount + action + sign_time)
 */
function verifyPrepareSignature(params) {
  const { click_trans_id, service_id, merchant_trans_id, amount, action, sign_time, sign_string } = params;

  const data = String(click_trans_id) + service_id + CLICK_SECRET_KEY + merchant_trans_id + amount + action + sign_time;
  const expectedSign = md5(data);

  return expectedSign === sign_string;
}

/**
 * Verify the signature of a Click Complete request.
 * Official formula: md5(click_trans_id + service_id + secret_key + merchant_trans_id + merchant_prepare_id + amount + action + sign_time)
 */
function verifyCompleteSignature(params) {
  const { click_trans_id, service_id, merchant_trans_id, merchant_prepare_id, amount, action, sign_time, sign_string } = params;

  const data = String(click_trans_id) + service_id + CLICK_SECRET_KEY + merchant_trans_id + merchant_prepare_id + amount + action + sign_time;
  const expectedSign = md5(data);

  return expectedSign === sign_string;
}

/**
 * Generate the Click payment URL for redirecting the user.
 * Official format: https://my.click.uz/services/pay?service_id=X&merchant_id=Y&amount=Z&transaction_param=ORDER_ID&return_url=URL
 */
function generatePaymentUrl({ merchantTransId, amountUzs }) {
  const params = new URLSearchParams({
    service_id: CLICK_SERVICE_ID,
    merchant_id: CLICK_MERCHANT_ID,
    amount: String(amountUzs),
    transaction_param: merchantTransId,
    return_url: CLICK_RETURN_URL,
  });

  return `https://my.click.uz/services/pay?${params.toString()}`;
}

module.exports = {
  verifyPrepareSignature,
  verifyCompleteSignature,
  generatePaymentUrl,
};
