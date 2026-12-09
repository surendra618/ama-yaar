const axios = require('axios');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Order = require('../order/order.model');
const User = require('../user/user.model');
const Product = require('../product/product.model');
const Setting = require('../setting/setting.model');
const Notification = require('../notification/notification.model');
const env = require('../../config/env');
const ApiError = require('../../utils/ApiError');

const SHIPROCKET_BASE_URL = 'https://apiv2.shiprocket.in/v1/external';

// In-memory token cache
let cachedToken = null;
let tokenExpiresAt = null;

/**
 * Retrieve Shiprocket configuration from DB settings with fallback to env
 */
async function getShiprocketConfig() {
  let setting = null;
  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      setting = await Setting.findOne({ key: 'delivery' }).lean();
    } catch {
      setting = null;
    }
  }

  const email = setting?.shiprocketEmail || env.shiprocket?.email || '';
  const password = setting?.shiprocketPassword || env.shiprocket?.password || '';
  const token = setting?.shiprocketToken || env.shiprocket?.token || '';
  const pickupLocation = setting?.shiprocketPickupLocation || env.shiprocket?.pickupLocation || 'Primary';
  const senderPincode = setting?.shiprocketSenderPincode || env.shiprocket?.senderPincode || '110001';
  const isEnabled = setting?.shiprocketEnabled || Boolean(token || (email && password));
  const autoCreateOrder = setting?.shiprocketAutoCreateOrder ?? Boolean(token || (email && password));
  const autoGenerateAwb = setting?.shiprocketAutoGenerateAwb ?? false;
  const defaultPackageWeight = setting?.defaultPackageWeight ?? 0.5;
  const defaultPackageLength = setting?.defaultPackageLength ?? 25;
  const defaultPackageBreadth = setting?.defaultPackageBreadth ?? 20;
  const defaultPackageHeight = setting?.defaultPackageHeight ?? 5;
  const webhookSecret = setting?.shiprocketWebhookSecret || '';

  return {
    email,
    password,
    token,
    pickupLocation,
    senderPincode,
    isEnabled,
    autoCreateOrder,
    autoGenerateAwb,
    defaultPackageWeight,
    defaultPackageLength,
    defaultPackageBreadth,
    defaultPackageHeight,
    webhookSecret,
  };
}

/**
 * Obtain valid Shiprocket JWT Auth Token
 */
async function getToken(forceRefresh = false) {
  const config = await getShiprocketConfig();

  // If a static/pre-generated token is configured, use it directly
  if (config.token) {
    return config.token;
  }

  // Check cached token
  if (!forceRefresh && cachedToken && tokenExpiresAt && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  if (!config.email || !config.password) {
    throw new ApiError(
      400,
      'Shiprocket credentials not configured. Please enter your Shiprocket Email & Password in Admin Settings > Delivery & Logistics.'
    );
  }

  try {
    const res = await axios.post(
      `${SHIPROCKET_BASE_URL}/auth/login`,
      {
        email: config.email,
        password: config.password,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 10000,
      }
    );

    if (res.data && res.data.token) {
      cachedToken = res.data.token;
      // Shiprocket token valid for 10 days; cache for 9 days
      tokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;
      return cachedToken;
    }

    throw new ApiError(401, res.data?.message || 'Failed to authenticate with Shiprocket');
  } catch (err) {
    cachedToken = null;
    tokenExpiresAt = null;
    const msg = err.response?.data?.message || err.message || 'Shiprocket authentication failed';
    if (msg.includes('blocked') || msg.includes('too many failed')) {
      throw new ApiError(
        403,
        'Shiprocket Auth Error: User blocked due to failed attempts. Create a fresh API user in Shiprocket -> Settings -> API -> Create API User, or wait 15 mins.'
      );
    }
    if (msg.includes('Invalid email and password')) {
      throw new ApiError(
        401,
        'Shiprocket Auth Error: Invalid email and password combination. Please check your credentials in Admin Settings > Delivery & Logistics. Note: Shiprocket requires an API User created in your Shiprocket Dashboard (Settings > API > Create API User) or a direct API Token.'
      );
    }
    throw new ApiError(err.response?.status || 500, `Shiprocket Auth Error: ${msg}`);
  }
}

/**
 * Execute an authenticated API request to Shiprocket
 */
async function makeShiprocketRequest(method, endpoint, data = null, params = null) {
  let token = await getToken();

  const execute = async (authToken) => {
    return axios({
      method,
      url: `${SHIPROCKET_BASE_URL}${endpoint}`,
      data,
      params,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      timeout: 15000,
    });
  };

  try {
    return await execute(token);
  } catch (err) {
    // If 401 Unauthorized, refresh token once and retry
    if (err.response?.status === 401) {
      token = await getToken(true);
      return await execute(token);
    }
    throw err;
  }
}

/**
 * Test Connection with provided credentials or stored settings
 */
async function testConnection(credentials = {}) {
  let email = credentials.email;
  let password = credentials.password;
  let token = credentials.token;

  if (!email && !password && !token) {
    const config = await getShiprocketConfig();
    email = config.email;
    password = config.password;
    token = config.token;
  }

  // If a direct token is provided, verify it directly
  if (token) {
    try {
      const res = await axios.get(`${SHIPROCKET_BASE_URL}/settings/company`, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        timeout: 10000,
      });

      cachedToken = token;
      tokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;

      return {
        success: true,
        message: 'Successfully connected to Shiprocket via API Token!',
        userData: {
          email: res.data?.data?.email || 'Shiprocket API User',
          companyId: res.data?.data?.id || 'N/A',
        },
      };
    } catch (err) {
      throw new ApiError(
        400,
        'Invalid Shiprocket API Token. Please check that you copied the complete token from Shiprocket.'
      );
    }
  }

  if (!email || !password) {
    throw new ApiError(400, 'Please provide Shiprocket Email & Password (or an API Token) to test connection');
  }

  try {
    const res = await axios.post(
      `${SHIPROCKET_BASE_URL}/auth/login`,
      { email, password },
      { headers: { 'Content-Type': 'application/json' }, timeout: 10000 }
    );

    if (res.data?.token) {
      cachedToken = res.data.token;
      tokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;

      return {
        success: true,
        message: 'Successfully connected to Shiprocket!',
        userData: {
          id: res.data.id,
          email: res.data.email,
          firstName: res.data.first_name,
          lastName: res.data.last_name,
          companyId: res.data.company_id,
        },
      };
    }

    throw new ApiError(400, res.data?.message || 'Shiprocket connection failed');
  } catch (err) {
    const msg = err.response?.data?.message || err.message || 'Shiprocket connection error';
    if (msg.includes('Invalid email and password')) {
      throw new ApiError(
        400,
        'Shiprocket Connection Failed: Invalid email and password combination. Note: In Shiprocket, external API authentication requires an API User created under Shiprocket Dashboard > Settings > API > Create API User (or paste an API Token directly).'
      );
    }
    throw new ApiError(err.response?.status || 400, `Shiprocket Connection Failed: ${msg}`);
  }
}

/**
 * Fetch registered pickup locations from Shiprocket
 */
async function getPickupLocations() {
  try {
    const res = await makeShiprocketRequest('GET', '/settings/company/pickup');
    const locations = res.data?.data?.shipping_address || [];
    return locations.map((loc) => ({
      id: loc.id,
      pickupLocation: loc.pickup_location,
      name: loc.name || loc.pickup_location,
      address: loc.address,
      address2: loc.address_2,
      city: loc.city,
      state: loc.state,
      pincode: loc.pin_code,
      phone: loc.phone,
      email: loc.email,
      isPrimary: loc.pickup_location === 'Primary',
    }));
  } catch (err) {
    const config = await getShiprocketConfig();
    // Return graceful default if API fails or not yet connected
    return [
      {
        id: 1,
        pickupLocation: config.pickupLocation || 'Primary',
        name: 'Default Warehouse',
        address: 'Warehouse Hub',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: config.senderPincode || '110001',
        phone: '9876543210',
        isPrimary: true,
      },
    ];
  }
}

/**
 * Check delivery serviceability & courier rates by pincode
 */
async function checkServiceability({ deliveryPincode, pickupPincode, cod = 1, weight = 0.5 }) {
  if (!deliveryPincode || !/^[1-9][0-9]{5}$/.test(String(deliveryPincode).trim())) {
    throw new ApiError(400, 'Please enter a valid 6-digit Indian PIN code');
  }

  const config = await getShiprocketConfig();
  const origin = pickupPincode || config.senderPincode || '110001';
  const cleanDeliveryPin = String(deliveryPincode).trim();

  // Try live Shiprocket API if credentials or token exist
  if (config.isEnabled) {
    try {
      const res = await makeShiprocketRequest('GET', '/courier/serviceability/', null, {
        pickup_postcode: origin,
        delivery_postcode: cleanDeliveryPin,
        cod: cod ? 1 : 0,
        weight: Number(weight) || config.defaultPackageWeight || 0.5,
      });

      const data = res.data?.data;
      const companies = data?.available_courier_companies || data?.shipping_companies || [];

      if (companies.length > 0) {
        // Sort by rate and estimated delivery days
        const sortedByTime = [...companies].sort(
          (a, b) => Number(a.estimated_delivery_days || 4) - Number(b.estimated_delivery_days || 4)
        );
        const sortedByPrice = [...companies].sort((a, b) => Number(a.rate || 0) - Number(b.rate || 0));

        const fastest = sortedByTime[0];
        const cheapest = sortedByPrice[0];
        const isCodAvailable = companies.some((c) => c.cod === 1);

        const estDays = Number(fastest.estimated_delivery_days || 3);
        const estDate = new Date();
        estDate.setDate(estDate.getDate() + estDays);

        return {
          isServiceable: true,
          deliveryPincode: cleanDeliveryPin,
          pickupPincode: origin,
          codAvailable: isCodAvailable,
          estimatedDays: estDays,
          estimatedDeliveryDate: estDate.toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }),
          fastestCourier: {
            name: fastest.courier_name,
            days: estDays,
            rate: fastest.rate,
          },
          cheapestCourier: {
            name: cheapest.courier_name,
            rate: cheapest.rate,
          },
          couriers: companies.slice(0, 6).map((c) => ({
            id: c.courier_company_id || c.id,
            name: c.courier_name,
            rate: c.rate,
            etd: c.etd,
            days: c.estimated_delivery_days,
            cod: c.cod === 1,
            rating: c.rating,
          })),
          source: 'shiprocket_live',
        };
      }
    } catch (err) {
      // Fallback gracefully to offline estimate if Shiprocket is unreachable
      console.warn('Shiprocket live serviceability check failed, using heuristic fallback:', err.message);
    }
  }

  // Graceful offline heuristic for valid Indian pincodes
  // Metro and tier-1 pincode prefixes typically deliver in 2-3 days, others in 3-5 days
  const pinPrefix = parseInt(cleanDeliveryPin.slice(0, 2), 10);
  const isMetroOrNearby = [11, 12, 20, 40, 56, 60, 70].includes(pinPrefix);
  const estimatedDays = isMetroOrNearby ? 2 : 4;

  const estDate = new Date();
  estDate.setDate(estDate.getDate() + estimatedDays);

  return {
    isServiceable: true,
    deliveryPincode: cleanDeliveryPin,
    pickupPincode: origin,
    codAvailable: true,
    estimatedDays,
    estimatedDeliveryDate: estDate.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }),
    fastestCourier: {
      name: 'Delhivery Surface Express',
      days: estimatedDays,
      rate: 49,
    },
    cheapestCourier: {
      name: 'Blue Dart Ground',
      rate: 49,
    },
    couriers: [
      { id: 1, name: 'Delhivery Surface Express', rate: 49, days: estimatedDays, cod: true, rating: 4.6 },
      { id: 2, name: 'Blue Dart Ground', rate: 59, days: estimatedDays + 1, cod: true, rating: 4.8 },
      { id: 3, name: 'Shadowfax Express', rate: 45, days: estimatedDays + 1, cod: true, rating: 4.3 },
    ],
    source: 'fallback',
  };
}

/**
 * Push an Order to Shiprocket (Create Adhoc Order)
 */
async function createShiprocketOrder(orderId, options = {}) {
  const order = await Order.findById(orderId).populate('user').populate('items.product');
  if (!order) throw new ApiError(404, 'Order not found');

  if (['cancelled', 'returned', 'refunded'].includes(order.status)) {
    throw new ApiError(400, `This order is ${order.status} and cannot be shipped.`);
  }
  if (order.paymentInfo?.provider !== 'cod' && !['paid'].includes(order.paymentInfo?.status)) {
    throw new ApiError(400, 'This order has not been paid yet, so it cannot be shipped.');
  }

  if (order.shiprocket?.orderId && !options.forceRecreate) {
    return {
      message: 'Order has already been created on Shiprocket',
      order,
      shiprocket: order.shiprocket,
    };
  }

  const config = await getShiprocketConfig();
  const pickupLocation = options.pickupLocation || (config.pickupLocation && config.pickupLocation !== 'Primary' ? config.pickupLocation : 'Home');

  // Format order date YYYY-MM-DD HH:mm
  const d = new Date(order.createdAt || Date.now());
  const formattedDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  // Customer names
  const nameParts = (order.shippingAddress?.fullName || order.user?.name || 'Customer').trim().split(' ');
  const firstName = nameParts[0] || 'Customer';
  const lastName = nameParts.slice(1).join(' ') || '';

  // Order items: Shiprocket expects GST-inclusive selling_price so
  // sub_total + shipping_charges + transaction_charges - total_discount === order.total.
  const rawItems = order.items || [];
  const orderSubtotal = Number(order.subtotal || 0);
  const orderGoodsTax = Number(order.goodsTax ?? order.tax ?? 0);
  const orderShipping = Number(order.deliveryCharge || 0);
  const orderDiscount = Number(order.couponDiscount || 0);
  const extraChargesTax = order.chargesInclusive === false ? Number(order.chargesTax || 0) : 0;
  const transactionCharges = Math.round((Number(order.platformFee || 0) + extraChargesTax) * 100) / 100;
  const isExclusiveGoods = order.gstInclusive === false;
  const fallbackTaxRate = orderSubtotal > 0 && orderGoodsTax > 0 ? Math.round((orderGoodsTax / orderSubtotal) * 100) : 0;
  const fallbackTaxRatio = orderSubtotal > 0 && orderGoodsTax > 0 ? orderGoodsTax / orderSubtotal : 0;
  const targetSubTotal = Math.max(
    0,
    Math.round((Number(order.total || 0) - orderShipping - transactionCharges + orderDiscount) * 100) / 100
  );

  const orderItems = rawItems.map((item, idx) => {
    const sku =
      (item.product?.sku || item.product?.slug || `AY-ITEM-${idx + 1}`) +
      (item.variant?.size ? `-${item.variant.size}` : '');
    const units = Number(item.quantity) || 1;
    const baseUnitPrice = Number(item.price) || 0;
    const extraTaxPerUnit = isExclusiveGoods
      ? Number(item.taxAmount) > 0
        ? Number(item.taxAmount) / units
        : baseUnitPrice * fallbackTaxRatio
      : 0;
    const sellingPrice = Math.round((baseUnitPrice + extraTaxPerUnit) * 100) / 100;
    const itemTaxRate = item.gstRate != null ? Number(item.gstRate) : fallbackTaxRate;
    const parsedHsn = parseInt(item.hsnCode, 10);

    return {
      name: (item.name || 'Apparel Item').slice(0, 50),
      sku: sku.slice(0, 50),
      units,
      selling_price: sellingPrice,
      discount: 0,
      tax: itemTaxRate,
      hsn: Number.isFinite(parsedHsn) && parsedHsn > 0 ? parsedHsn : 61091000,
    };
  });

  // Adjust any 1-rupee rounding diff onto a single-unit item so sum(selling_price * units) === targetSubTotal
  let itemsSubTotal = Math.round(orderItems.reduce((sum, it) => sum + it.selling_price * it.units, 0) * 100) / 100;
  const roundingDiff = Math.round((targetSubTotal - itemsSubTotal) * 100) / 100;
  if (roundingDiff !== 0) {
    const singleUnitIdx = orderItems.findIndex((it) => it.units === 1);
    if (singleUnitIdx !== -1 && orderItems[singleUnitIdx].selling_price + roundingDiff >= 0) {
      orderItems[singleUnitIdx].selling_price = Math.round((orderItems[singleUnitIdx].selling_price + roundingDiff) * 100) / 100;
      itemsSubTotal = Math.round((itemsSubTotal + roundingDiff) * 100) / 100;
    }
  }

  const isCod = order.paymentInfo?.provider === 'cod' || order.paymentInfo?.method?.toLowerCase().includes('cod');
  const paymentMethod = isCod ? 'COD' : 'Prepaid';

  // Total package weight & dimensions
  const totalUnits = order.items?.reduce((acc, i) => acc + (i.quantity || 1), 0) || 1;
  const packageWeight = (Number(options.weight) || config.defaultPackageWeight || 0.5) * totalUnits;
  const length = Number(options.length) || config.defaultPackageLength || 25;
  const breadth = Number(options.breadth) || config.defaultPackageBreadth || 20;
  const height = Number(options.height) || config.defaultPackageHeight || 5;

  const phone = (order.shippingAddress?.phone || order.user?.phone || '9999999999')
    .replace(/\D/g, '')
    .slice(-10);

  const payload = {
    order_id: order.orderNumber || `AY-${order._id}`,
    order_date: formattedDate,
    pickup_location: pickupLocation,
    channel_id: '',
    comment: 'AMA YAAR Streetwear order',
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: order.shippingAddress?.line1 || 'Street 1',
    billing_address_2: order.shippingAddress?.line2 || '',
    billing_city: order.shippingAddress?.city || 'City',
    billing_pincode: String(order.shippingAddress?.pincode || '110001'),
    billing_state: order.shippingAddress?.state || 'State',
    billing_country: order.shippingAddress?.country || 'India',
    billing_email: order.user?.email || order.shippingAddress?.email || 'customer@ama-yaar.com',
    billing_phone: phone,
    shipping_is_billing: true,
    order_items: orderItems,
    payment_method: paymentMethod,
    shipping_charges: orderShipping,
    giftwrap_charges: 0,
    transaction_charges: transactionCharges,
    total_discount: orderDiscount,
    sub_total: itemsSubTotal || targetSubTotal || Number(order.subtotal || order.total),
    length,
    breadth,
    height,
    weight: packageWeight,
  };

  try {
    const res = await makeShiprocketRequest('POST', '/orders/create/adhoc', payload);
    const data = res.data;

    if (!data.order_id) {
      const msg = data.message || (typeof data.data === 'string' ? data.data : 'Shiprocket rejected order creation');
      throw new ApiError(400, `Shiprocket Error: ${msg}`);
    }

    order.shiprocket = {
      orderId: data.order_id,
      shipmentId: data.shipment_id,
      status: data.status || 'NEW',
      statusCode: data.status_code,
      awbCode: data.awb_code || '',
      courierName: data.courier_name || '',
      courierId: data.courier_company_id || null,
      lastSyncedAt: new Date(),
      errorMessage: null,
    };

    if (data.awb_code) {
      order.trackingNumber = data.awb_code;
      order.shiprocket.trackingUrl = `https://shiprocket.co/tracking/${data.awb_code}`;
    }

    if (order.status === 'placed' || order.status === 'pending') {
      order.status = 'confirmed';
    }

    order.statusHistory.push({
      status: order.status,
      note: `Shiprocket Order Created (ID: ${data.order_id}, Shipment: ${data.shipment_id})`,
      at: new Date(),
    });

    await order.save();

    // Auto assign AWB if configured
    if ((config.autoGenerateAwb || options.autoAssignAwb) && data.shipment_id && !data.awb_code) {
      try {
        await assignAwb(order._id);
      } catch (awbErr) {
        console.warn('Auto AWB assignment note:', awbErr.message);
      }
    }

    return {
      success: true,
      message: 'Order pushed to Shiprocket successfully',
      order,
      shiprocketData: data,
    };
  } catch (err) {
    const errorMsg =
      err.response?.data?.message ||
      err.response?.data?.errors ||
      err.message ||
      'Failed to create order on Shiprocket';

    order.shiprocket = {
      ...order.shiprocket,
      errorMessage: typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg),
      lastSyncedAt: new Date(),
    };
    await order.save().catch(() => {});

    throw new ApiError(err.response?.status || 400, `Shiprocket Error: ${JSON.stringify(errorMsg)}`);
  }
}

/**
 * Assign AWB & Courier partner to a shipment
 */
async function assignAwb(orderId, courierId = null) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  if (!order.shiprocket?.shipmentId) {
    throw new ApiError(400, 'Order must first be created on Shiprocket before assigning an AWB');
  }

  const payload = {
    shipment_id: order.shiprocket.shipmentId,
  };
  if (courierId) {
    payload.courier_id = courierId;
  }

  try {
    const res = await makeShiprocketRequest('POST', '/courier/assign/awb', payload);
    const awbData = res.data?.response?.data || res.data;

    const awbCode = awbData.awb_code || res.data?.awb_code;
    const courierName = awbData.courier_name || res.data?.courier_name || 'Assigned Courier';
    const courierCompanyId = awbData.courier_company_id || courierId;

    if (!awbCode) {
      throw new ApiError(400, res.data?.message || 'Shiprocket did not return an AWB code');
    }

    order.shiprocket.awbCode = awbCode;
    order.shiprocket.courierName = courierName;
    order.shiprocket.courierId = courierCompanyId;
    order.shiprocket.status = 'AWB ASSIGNED';
    order.shiprocket.trackingUrl = `https://shiprocket.co/tracking/${awbCode}`;
    order.shiprocket.lastSyncedAt = new Date();
    order.shiprocket.errorMessage = null;

    order.trackingNumber = awbCode;

    if (['placed', 'pending', 'confirmed'].includes(order.status)) {
      order.status = 'packed';
    }

    order.statusHistory.push({
      status: order.status,
      note: `AWB Generated via Shiprocket (${courierName}: ${awbCode})`,
      at: new Date(),
    });

    await order.save();

    // Notify user
    await Notification.create({
      user: order.user,
      type: 'order',
      title: 'Order Packed & AWB Assigned!',
      message: `Your order #${order.orderNumber} is assigned to ${courierName} with Tracking ID: ${awbCode}.`,
    }).catch(() => {});

    return {
      success: true,
      message: `AWB ${awbCode} assigned successfully via ${courierName}`,
      order,
      awbCode,
      courierName,
    };
  } catch (err) {
    const msg = err.response?.data?.message || err.message || 'Failed to assign AWB on Shiprocket';
    throw new ApiError(err.response?.status || 400, `AWB Assignment Failed: ${msg}`);
  }
}

/**
 * Schedule a courier pickup for shipment
 */
async function requestPickup(orderId, pickupDate = null) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  if (!order.shiprocket?.shipmentId) {
    throw new ApiError(400, 'Order has not been created on Shiprocket');
  }

  const payload = {
    shipment_id: [order.shiprocket.shipmentId],
  };
  if (pickupDate) {
    payload.pickup_date = [pickupDate];
  }

  try {
    const res = await makeShiprocketRequest('POST', '/courier/generate/pickup', payload);
    const pickupData = res.data?.response || res.data;

    order.shiprocket.pickupScheduledDate = pickupData.pickup_scheduled_date || new Date();
    order.shiprocket.pickupTokenNumber = pickupData.pickup_token_number || '';
    order.shiprocket.status = 'PICKUP SCHEDULED';
    order.shiprocket.lastSyncedAt = new Date();

    order.statusHistory.push({
      status: order.status,
      note: `Courier Pickup Scheduled for ${order.shiprocket.pickupScheduledDate}`,
      at: new Date(),
    });

    await order.save();

    return {
      success: true,
      message: 'Pickup scheduled successfully',
      pickupData,
      order,
    };
  } catch (err) {
    const msg = err.response?.data?.message || err.message || 'Failed to schedule pickup';
    throw new ApiError(err.response?.status || 400, `Pickup Request Failed: ${msg}`);
  }
}

/**
 * Generate Shipping Label PDF link
 */
async function generateLabel(orderId) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  if (!order.shiprocket?.shipmentId) {
    throw new ApiError(400, 'Order has not been created on Shiprocket');
  }

  try {
    const res = await makeShiprocketRequest('POST', '/courier/generate/label', {
      shipment_id: [order.shiprocket.shipmentId],
    });

    const labelUrl = res.data?.label_url || res.data?.response?.label_url;
    if (labelUrl) {
      order.shiprocket.labelUrl = labelUrl;
      order.shiprocket.lastSyncedAt = new Date();
      await order.save();
    }

    return {
      success: true,
      labelUrl: labelUrl || order.shiprocket?.labelUrl,
      data: res.data,
    };
  } catch (err) {
    if (order.shiprocket?.labelUrl) {
      return { success: true, labelUrl: order.shiprocket.labelUrl };
    }
    const msg = err.response?.data?.message || err.message || 'Failed to generate shipping label';
    throw new ApiError(err.response?.status || 400, `Label Generation Failed: ${msg}`);
  }
}

/**
 * Generate Order Tax Invoice PDF link
 */
async function generateInvoice(orderId) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  if (!order.shiprocket?.orderId) {
    throw new ApiError(400, 'Order has not been created on Shiprocket');
  }

  try {
    const res = await makeShiprocketRequest('POST', '/orders/print/invoice', {
      ids: [order.shiprocket.orderId],
    });

    const invoiceUrl = res.data?.invoice_url;
    if (invoiceUrl) {
      order.shiprocket.invoiceUrl = invoiceUrl;
      order.shiprocket.lastSyncedAt = new Date();
      await order.save();
    }

    return {
      success: true,
      invoiceUrl: invoiceUrl || order.shiprocket?.invoiceUrl,
      data: res.data,
    };
  } catch (err) {
    if (order.shiprocket?.invoiceUrl) {
      return { success: true, invoiceUrl: order.shiprocket.invoiceUrl };
    }
    const msg = err.response?.data?.message || err.message || 'Failed to generate invoice';
    throw new ApiError(err.response?.status || 400, `Invoice Generation Failed: ${msg}`);
  }
}

/**
 * Generate Manifest PDF link
 */
async function generateManifest(orderId) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  if (!order.shiprocket?.shipmentId) {
    throw new ApiError(400, 'Order has not been created on Shiprocket');
  }

  try {
    const res = await makeShiprocketRequest('POST', '/manifests/generate', {
      shipment_id: [order.shiprocket.shipmentId],
    });

    const manifestUrl = res.data?.manifest_url;
    if (manifestUrl) {
      order.shiprocket.manifestUrl = manifestUrl;
      order.shiprocket.lastSyncedAt = new Date();
      await order.save();
    }

    return {
      success: true,
      manifestUrl: manifestUrl || order.shiprocket?.manifestUrl,
      data: res.data,
    };
  } catch (err) {
    if (order.shiprocket?.manifestUrl) {
      return { success: true, manifestUrl: order.shiprocket.manifestUrl };
    }
    const msg = err.response?.data?.message || err.message || 'Failed to generate manifest';
    throw new ApiError(err.response?.status || 400, `Manifest Generation Failed: ${msg}`);
  }
}

/**
 * Live Track by AWB Code or Shipment ID
 */
async function trackShipment(orderId) {
  const cleanId = String(orderId).trim();
  const query = mongoose.Types.ObjectId.isValid(cleanId)
    ? { _id: cleanId }
    : {
        $or: [
          { orderNumber: cleanId },
          { 'shiprocket.awbCode': cleanId },
          { trackingNumber: cleanId },
        ],
      };

  const order = await Order.findOne(query);
  if (!order) throw new ApiError(404, 'Order not found');

  const awbCode = order.shiprocket?.awbCode || order.trackingNumber;
  const shipmentId = order.shiprocket?.shipmentId;

  if (!awbCode && !shipmentId) {
    throw new ApiError(400, 'No Shiprocket tracking ID or AWB found for this order');
  }

  let trackingData = null;
  let rawResponse = null;

  try {
    let res;
    if (awbCode) {
      res = await makeShiprocketRequest('GET', `/courier/track/awb/${awbCode}`);
    } else {
      res = await makeShiprocketRequest('GET', `/courier/track/shipment/${shipmentId}`);
    }

    rawResponse = res.data;
    const trackingObj = res.data?.tracking_data;

    if (trackingObj) {
      const trackHeader = trackingObj.shipment_track?.[0] || {};
      const activities = trackingObj.shipment_track_activities || [];

      trackingData = {
        awbCode: trackHeader.awb_code || awbCode,
        courierName: trackHeader.courier_name || order.shiprocket?.courierName || 'Courier Partner',
        currentStatus: trackHeader.current_status || order.shiprocket?.status || 'In Transit',
        origin: trackHeader.origin,
        destination: trackHeader.destination,
        edd: trackHeader.edd,
        pickupDate: trackHeader.pickup_date,
        trackUrl: trackingObj.track_url || `https://shiprocket.co/tracking/${awbCode}`,
        activities: activities.map((act) => ({
          date: act.date,
          status: act.status,
          activity: act.activity,
          location: act.location,
          srStatus: act['sr-status'],
        })),
      };

      // Sync status back to the order through the shared status change (stock, commission, notices).
      const syncedStatus = mapShiprocketStatus(trackingData.currentStatus);
      if (syncedStatus && syncedStatus !== order.status) {
        const { changeOrderStatus } = require('../order/orderStatus');
        await changeOrderStatus(order, syncedStatus, {
          note: `${trackingData.currentStatus} via ${trackingData.courierName || 'courier'} (AWB: ${trackingData.awbCode})`,
          source: 'shiprocket',
        }).catch((err) => console.warn('Shiprocket status sync:', err.message));
      }

      order.shiprocket.status = trackingData.currentStatus;
      order.shiprocket.lastSyncedAt = new Date();
      await order.save();
    }
  } catch (err) {
    console.warn('Shiprocket live track error:', err.message);
  }

  // If live track did not return activities or failed, create a structured response based on current order status
  if (!trackingData) {
    const defaultActivities = [
      {
        date: order.createdAt,
        status: 'Order Placed',
        activity: 'Order placed by customer',
        location: 'Online Store',
      },
    ];

    if (['packed', 'shipped', 'out_for_delivery', 'delivered'].includes(order.status)) {
      defaultActivities.push({
        date: order.shiprocket?.pickupScheduledDate || order.updatedAt,
        status: 'Manifest Generated',
        activity: `AWB ${awbCode || 'assigned'} with ${order.shiprocket?.courierName || 'Courier'}`,
        location: 'Origin Facility',
      });
    }

    if (['shipped', 'out_for_delivery', 'delivered'].includes(order.status)) {
      defaultActivities.push({
        date: order.updatedAt,
        status: 'In Transit',
        activity: 'Package received at sorting facility and in transit',
        location: 'Hub',
      });
    }

    if (['out_for_delivery', 'delivered'].includes(order.status)) {
      defaultActivities.push({
        date: order.updatedAt,
        status: 'Out for Delivery',
        activity: 'Courier executive assigned for doorstep delivery',
        location: order.shippingAddress?.city || 'Local Hub',
      });
    }

    if (order.status === 'delivered') {
      defaultActivities.push({
        date: order.updatedAt,
        status: 'Delivered',
        activity: 'Delivered to recipient',
        location: order.shippingAddress?.city || 'Delivery Address',
      });
    }

    trackingData = {
      awbCode: awbCode || 'Pending Assignment',
      courierName: order.shiprocket?.courierName || 'Shiprocket Delivery Partner',
      currentStatus: order.shiprocket?.status || order.status.replace(/_/g, ' ').toUpperCase(),
      origin: 'Warehouse Facility',
      destination: `${order.shippingAddress?.city || ''}, ${order.shippingAddress?.pincode || ''}`,
      edd: order.estimatedDeliveryDate,
      trackUrl: awbCode ? `https://shiprocket.co/tracking/${awbCode}` : null,
      activities: defaultActivities,
    };
  }

  return {
    orderId: order._id,
    orderNumber: order.orderNumber,
    status: order.status,
    tracking: trackingData,
    raw: rawResponse,
  };
}

/**
 * Public track by AWB code
 */
async function trackAwbCode(awbCode) {
  if (!awbCode) throw new ApiError(400, 'AWB Code is required');

  try {
    const res = await makeShiprocketRequest('GET', `/courier/track/awb/${awbCode}`);
    const trackingObj = res.data?.tracking_data;
    if (trackingObj) {
      const trackHeader = trackingObj.shipment_track?.[0] || {};
      const activities = trackingObj.shipment_track_activities || [];
      return {
        awbCode: trackHeader.awb_code || awbCode,
        courierName: trackHeader.courier_name || 'Courier Partner',
        currentStatus: trackHeader.current_status || 'In Transit',
        origin: trackHeader.origin,
        destination: trackHeader.destination,
        edd: trackHeader.edd,
        trackUrl: trackingObj.track_url || `https://shiprocket.co/tracking/${awbCode}`,
        activities,
      };
    }
  } catch (err) {
    console.warn('Track by AWB error:', err.message);
  }

  // Check if we have this order locally
  const order = await Order.findOne({
    $or: [{ 'shiprocket.awbCode': awbCode }, { trackingNumber: awbCode }],
  });

  if (order) {
    const res = await trackShipment(order._id);
    return res.tracking;
  }

  return {
    awbCode,
    courierName: 'Courier Partner',
    currentStatus: 'In Transit',
    trackUrl: `https://shiprocket.co/tracking/${awbCode}`,
    activities: [
      {
        date: new Date(),
        status: 'In Transit',
        activity: 'Shipment is moving towards destination hub',
        location: 'In Transit Hub',
      },
    ],
  };
}

/**
 * Cancel Shiprocket Order / Shipment
 */
async function cancelShiprocketOrder(orderId) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  if (!order.shiprocket?.orderId) {
    return { success: true, message: 'Order was not pushed to Shiprocket' };
  }

  try {
    const res = await makeShiprocketRequest('POST', '/orders/cancel', {
      ids: [order.shiprocket.orderId],
    });

    order.shiprocket.status = 'CANCELLED';
    order.shiprocket.lastSyncedAt = new Date();
    order.statusHistory.push({
      status: order.status,
      note: `Shiprocket Order Cancelled (ID: ${order.shiprocket.orderId})`,
      at: new Date(),
    });

    await order.save();

    return {
      success: true,
      message: 'Shiprocket order cancelled successfully',
      response: res.data,
    };
  } catch (err) {
    const msg = err.response?.data?.message || err.message || 'Failed to cancel order on Shiprocket';
    throw new ApiError(err.response?.status || 400, `Shiprocket Cancellation Failed: ${msg}`);
  }
}

/**
 * Handle incoming Shiprocket webhook events
 */
// Read a Shiprocket / courier status text as an order status (or null when it says nothing new).
function mapShiprocketStatus(text) {
  return require('../order/orderStatus').mapShiprocketStatus(text);
}

function tokenMatches(expected, given) {
  const a = Buffer.from(String(expected || ''));
  const b = Buffer.from(String(given || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function handleWebhook(payload, token) {
  // Shiprocket sends the token set in its webhook settings as the x-api-key header.
  const config = await getShiprocketConfig();
  if (!config.webhookSecret) {
    console.warn('[shiprocket] Webhook received but no webhook token is set in settings; ignored.');
    return { received: true, ignored: 'Webhook token not configured' };
  }
  if (!tokenMatches(config.webhookSecret, token)) {
    throw new ApiError(401, 'Invalid webhook token');
  }

  if (!payload) return { received: true };

  const awb = payload.awb || payload.awb_code;
  const orderId = payload.order_id || payload.order_id_string;
  const currentStatus = String(payload.current_status || payload.status || '').toUpperCase();

  let order = null;
  if (awb) {
    order = await Order.findOne({
      $or: [{ 'shiprocket.awbCode': String(awb) }, { trackingNumber: String(awb) }],
    });
  }
  if (!order && orderId) {
    const numericId = Number(orderId);
    order = await Order.findOne({
      $or: [
        ...(Number.isFinite(numericId) ? [{ 'shiprocket.orderId': numericId }] : []),
        { orderNumber: String(orderId) },
      ],
    });
  }

  if (!order) {
    return { received: true, note: 'Order not matched' };
  }

  order.shiprocket = order.shiprocket || {};
  order.shiprocket.status = currentStatus || order.shiprocket.status;
  order.shiprocket.lastSyncedAt = new Date();
  await order.save();

  const newStatus = mapShiprocketStatus(currentStatus);
  if (newStatus && newStatus !== order.status) {
    const { changeOrderStatus } = require('../order/orderStatus');
    const result = await changeOrderStatus(order, newStatus, {
      note: `Shiprocket update: ${currentStatus}`,
      source: 'shiprocket',
    });
    if (result.ignored) return { received: true, orderNumber: order.orderNumber, status: order.status, ignored: result.ignored };
  }

  return { success: true, orderNumber: order.orderNumber, status: order.status };
}

/**
 * Clear last Shiprocket error on an order
 */
async function clearOrderError(orderId) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  if (order.shiprocket) {
    order.shiprocket.errorMessage = null;
    await order.save();
  }

  return { success: true, message: 'Shiprocket error cleared', order };
}

/**
 * Manually fulfill/ship order with custom courier details (fallback if Shiprocket is unavailable)
 */
async function manualShip(orderId, options = {}) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');

  const courierName = options.courierName?.trim() || 'Custom / Local Courier';
  const trackingNumber = options.trackingNumber?.trim() || order.trackingNumber || '';

  if (trackingNumber) {
    order.trackingNumber = trackingNumber;
  }

  order.shiprocket = {
    ...order.shiprocket,
    status: 'SHIPPED_MANUALLY',
    courierName,
    awbCode: trackingNumber,
    errorMessage: null,
    lastSyncedAt: new Date(),
  };

  await order.save();

  const { changeOrderStatus } = require('../order/orderStatus');
  await changeOrderStatus(order, 'shipped', {
    note: `Order marked as shipped manually via ${courierName}${trackingNumber ? ` (Tracking/AWB: ${trackingNumber})` : ''}`,
    trackingNumber,
    source: 'shiprocket',
  });
  return { success: true, message: 'Order marked as shipped manually', order };
}

/**
 * List orders with Shiprocket fulfillment status & summary counts for Admin Dashboard
 */
async function listShiprocketOrders({ filter = 'all', search = '', page = 1, limit = 25 } = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

  const baseNotCancelled = { status: { $nin: ['cancelled', 'returned', 'refunded'] } };
  const playableOrCod = {
    $or: [{ 'paymentInfo.provider': 'cod' }, { 'paymentInfo.status': 'paid' }],
  };

  const filterClauses = {
    all: {},
    ready: {
      ...baseNotCancelled,
      ...playableOrCod,
      $or: [{ 'shiprocket.orderId': { $exists: false } }, { 'shiprocket.orderId': null }],
    },
    pushed: {
      'shiprocket.orderId': { $ne: null },
      $or: [{ 'shiprocket.awbCode': { $exists: false } }, { 'shiprocket.awbCode': '' }, { 'shiprocket.awbCode': null }],
    },
    awb_assigned: {
      'shiprocket.awbCode': { $nin: ['', null] },
      status: { $in: ['placed', 'pending', 'confirmed', 'packed'] },
    },
    in_transit: {
      status: { $in: ['shipped', 'out_for_delivery'] },
    },
    delivered: {
      status: 'delivered',
    },
    error: {
      'shiprocket.errorMessage': { $nin: ['', null] },
    },
  };

  const query = { ...(filterClauses[filter] || {}) };
  const q = String(search || '').trim();
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$and = query.$and || [];
    query.$and.push({
      $or: [
        { orderNumber: regex },
        { 'shiprocket.awbCode': regex },
        { trackingNumber: regex },
        { 'shippingAddress.fullName': regex },
        { 'shippingAddress.phone': regex },
        { 'shippingAddress.pincode': regex },
      ],
    });
  }

  const [orders, total, readyCount, pushedCount, awbCount, transitCount, deliveredCount, errorCount] =
    await Promise.all([
      Order.find(query)
        .populate('user', 'name email phone')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Order.countDocuments(query),
      Order.countDocuments(filterClauses.ready),
      Order.countDocuments(filterClauses.pushed),
      Order.countDocuments(filterClauses.awb_assigned),
      Order.countDocuments(filterClauses.in_transit),
      Order.countDocuments(filterClauses.delivered),
      Order.countDocuments(filterClauses.error),
    ]);

  return {
    orders,
    counts: {
      ready: readyCount,
      pushed: pushedCount,
      awbAssigned: awbCount,
      inTransit: transitCount,
      delivered: deliveredCount,
      errors: errorCount,
    },
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.max(1, Math.ceil(total / limitNum)),
    },
  };
}

/**
 * Add a new pickup location in Shiprocket
 */
async function addPickupLocation(payload = {}) {
  const required = ['pickup_location', 'name', 'email', 'phone', 'address', 'city', 'state', 'pin_code'];
  for (const field of required) {
    if (!String(payload[field] || '').trim()) {
      throw new ApiError(400, `Missing required pickup field: ${field}`);
    }
  }
  const body = {
    pickup_location: String(payload.pickup_location).trim(),
    name: String(payload.name).trim(),
    email: String(payload.email).trim(),
    phone: String(payload.phone).replace(/\D/g, '').slice(-10),
    address: String(payload.address).trim(),
    address_2: String(payload.address_2 || '').trim(),
    city: String(payload.city).trim(),
    state: String(payload.state).trim(),
    country: String(payload.country || 'India').trim(),
    pin_code: String(payload.pin_code).trim(),
  };

  try {
    const res = await makeShiprocketRequest('POST', '/settings/company/addpickup', body);
    return {
      success: true,
      message: 'Pickup location added on Shiprocket',
      data: res.data,
    };
  } catch (err) {
    const msg = err.response?.data?.message || err.message || 'Failed to add pickup location';
    throw new ApiError(err.response?.status || 400, `Add Pickup Failed: ${msg}`);
  }
}

/**
 * Fetch NDR (Non-Delivery Report) shipments from Shiprocket
 */
async function listNdrShipments() {
  try {
    const res = await makeShiprocketRequest('GET', '/ndr/all');
    return {
      shipments: res.data?.data || [],
      meta: res.data?.meta || null,
    };
  } catch (err) {
    const msg = err.response?.data?.message || err.message || 'Failed to load NDR shipments';
    throw new ApiError(err.response?.status || 400, `NDR Fetch Failed: ${msg}`);
  }
}

/**
 * Submit an NDR action (re-attempt or return) on Shiprocket
 */
async function submitNdrAction(awbCode, { action = 're-attempt', comments = '' } = {}) {
  if (!awbCode) throw new ApiError(400, 'AWB code is required');
  try {
    const res = await makeShiprocketRequest('POST', `/ndr/${encodeURIComponent(awbCode)}/action`, {
      action,
      comments: comments || `Admin requested ${action}`,
    });
    return {
      success: true,
      message: `NDR action "${action}" submitted for ${awbCode}`,
      data: res.data,
    };
  } catch (err) {
    const msg = err.response?.data?.message || err.message || 'Failed to submit NDR action';
    throw new ApiError(err.response?.status || 400, `NDR Action Failed: ${msg}`);
  }
}

/**
 * Bulk Shiprocket operations across multiple order IDs
 */
async function bulkAction({ action, orderIds = [] } = {}) {
  if (!Array.isArray(orderIds) || orderIds.length === 0) {
    throw new ApiError(400, 'Select at least one order');
  }

  const results = [];
  for (const id of orderIds.slice(0, 50)) {
    try {
      let res;
      if (action === 'create') res = await createShiprocketOrder(id);
      else if (action === 'assign-awb') res = await assignAwb(id);
      else if (action === 'pickup') res = await requestPickup(id);
      else if (action === 'label') res = await generateLabel(id);
      else if (action === 'manifest') res = await generateManifest(id);
      else throw new ApiError(400, `Unsupported bulk action: ${action}`);
      results.push({ orderId: id, success: true, data: res });
    } catch (err) {
      results.push({ orderId: id, success: false, error: err.message });
    }
  }

  const succeeded = results.filter((r) => r.success).length;
  return {
    total: results.length,
    succeeded,
    failed: results.length - succeeded,
    results,
  };
}

module.exports = {
  getShiprocketConfig,
  getToken,
  testConnection,
  getPickupLocations,
  addPickupLocation,
  checkServiceability,
  listShiprocketOrders,
  createShiprocketOrder,
  assignAwb,
  requestPickup,
  generateLabel,
  generateInvoice,
  generateManifest,
  trackShipment,
  trackAwbCode,
  cancelShiprocketOrder,
  handleWebhook,
  clearOrderError,
  manualShip,
  listNdrShipments,
  submitNdrAction,
  bulkAction,
};
