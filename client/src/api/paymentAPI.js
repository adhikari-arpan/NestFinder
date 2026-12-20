// src/api/paymentAPI.js
// Data access layer for payments, screenshot proof uploads, and admin verification

import { apiGet, apiPost, apiPatch } from "./http";

const LOCAL_STORAGE_KEY = "nestfinder_payments_cache";

function getLocalPayments() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalPayments(payments) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payments));
  } catch (err) {
    console.error("Failed to save local payments cache:", err);
  }
}

// ------------------------------------------------------------
// Submit a payment proof (Tenant / User action)
// ------------------------------------------------------------
// The proof screenshot and fields go to the server as multipart/form-data.
// For logged-in users the server takes the user's id, name, email and phone
// from the token; userName/userEmail/userPhone are only used for guests.
export async function submitPaymentProof({
  userName,
  userEmail,
  userPhone,
  paymentType = "distance_radius",
  amount,
  targetLocation,
  targetRadius,
  proofFile,
  transactionCode = "",
}) {
  const body = new FormData();
  body.append("userName", userName || "");
  body.append("userEmail", userEmail || "");
  body.append("userPhone", userPhone || "");
  body.append("paymentType", paymentType);
  body.append("amount", amount);
  body.append("targetLocation", targetLocation ? JSON.stringify(targetLocation) : "");
  body.append("targetRadius", targetRadius || 1000);
  body.append("transactionCode", transactionCode);
  if (proofFile) body.append("proof", proofFile);

  const data = await apiPost("/api/payments", body);

  // Read-through cache for this tenant's own device (e.g. PaymentHistory)
  saveLocalPayments([data, ...getLocalPayments()]);
  return data;
}

// ------------------------------------------------------------
// Fetch all payments (Admin dashboard view)
// ------------------------------------------------------------
export async function fetchAllPayments() {
  return apiGet("/api/admin/payments");
}

// ------------------------------------------------------------
// Update Payment Status (Admin action: approve / reject)
// ------------------------------------------------------------
// Admin action: approve / reject. Returns the updated payment row so the
// dashboard can grant access with the real target_location/radius/user_id.
// The server also notifies the tenant.
export async function updatePaymentStatus(paymentId, status, adminNotes = "") {
  const data = await apiPatch(`/api/admin/payments/${encodeURIComponent(paymentId)}`, {
    status,
    adminNotes,
  });

  saveLocalPayments(getLocalPayments().map((p) => (p.id === paymentId ? data : p)));
  return data;
}

// ------------------------------------------------------------
// Fetch User Payment History
// ------------------------------------------------------------
export async function fetchUserPayments(userId) {
  if (!userId) return [];
  return apiGet("/api/payments/me");
}

// ------------------------------------------------------------
// Fetch the current user's most recent pending payment of a given type, if
// any — used to block resubmission while an earlier proof is still under
// admin review (submitting again would create a second competing request).
// ------------------------------------------------------------
// Used to block resubmission while an earlier proof is still under review.
export async function fetchPendingPayment(userId, paymentType) {
  if (!userId) return null;
  try {
    return await apiGet(`/api/payments/me/pending?type=${encodeURIComponent(paymentType)}`);
  } catch (err) {
    console.warn("Error checking for a pending payment:", err.message);
    return null;
  }
}

// ------------------------------------------------------------
// Fetch active approved payment for specific user (User-specific access gate)
// ------------------------------------------------------------
// The server works out whether an approved payment is still inside its
// 48-hour window. localStorage stays as a fallback for this device.
export async function fetchUserApprovedAccess(userId) {
  if (!userId) return null;

  try {
    const access = await apiGet("/api/payments/me/access");
    if (access) return access;
  } catch (err) {
    console.warn("Error fetching approved payment:", err.message);
  }

  try {
    const raw = localStorage.getItem(`nestfinder_paid_access_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.paidUntil && parsed.paidUntil > Date.now()) return parsed;
    }
  } catch (err) {
    console.error("Error reading local user paid access:", err);
  }

  return null;
}
